#!/usr/bin/env python3
"""Reusable 32-bit retro SFX converter (PS1 / Mega Man X4-X6 & SNES SPC700 styles)
for all 12 zodiac characters.

Pure Python (wave + numpy + scipy) with optional ffmpeg encoding when available on PATH
for .ogg/.mp3 outputs.

Pipeline:
  1. Read uncompressed PCM WAV (any sample rate, mono/stereo, 16/24/32-bit) -> Mono float64.
  2. Trim leading silence below --trim-db (default -45 dB) + short 8 ms anti-click fade-in.
  3. Cap dry body at --max-dry-ms (NO atempo time-stretching -> zero voice distortion!)
     with smooth exponential fade-out (--dry-fade-ms, default 250 ms).
  4. Append --tail-pad-ms silence (default 300 ms) for natural reverb decay.
  5. 32-bit hardware coloration:
       - Zero-phase band-pass filter (PS1: 130-7500 Hz | SNES: 180-5800 Hz)
       - Soft tanh saturation for arcade punch
       - Short room reverb (~260 ms decay, --reverb-wet 0.22)
       - High-quality polyphase resample (PS1: 22,050 Hz | SNES: 16,000 Hz)
       - Gentle 12-bit quantization (authentic ADPCM grit, NOT harsh 8-bit fuzz)
  6. Final 80 ms tail fade-out & loudness normalization (-14 LUFS K-weighted, peak <= -1.0 dBFS).

Example:
  python scripts/retroize_sfx_32bit.py \
    --input scratch/sfx/12_roar_front_raw.wav \
    --output client/public/themes/tet_zodiac/audio/12_roar_front.wav \
    --style ps1 --max-dry-ms 1100 --dry-fade-ms 250 --tail-pad-ms 300 --reverb-wet 0.22
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import wave
from fractions import Fraction
from pathlib import Path

import numpy as np
from scipy import signal

STYLE_PRESETS = {
    "ps1": {
        "target_sr": 22050,
        "bp_low": 130.0,
        "bp_high": 7500.0,
        "drive": 1.65,
        "reverb_decay_ms": 260.0,
        "reverb_lpf_hz": 4800.0,
        "bits": 12,
    },
    "snes": {
        "target_sr": 16000,
        "bp_low": 180.0,
        "bp_high": 5800.0,
        "drive": 1.45,
        "reverb_decay_ms": 220.0,
        "reverb_lpf_hz": 3600.0,
        "bits": 12,
    },
}


def read_wav_mono(path: Path) -> tuple[np.ndarray, int, int, int]:
    """Read uncompressed PCM WAV -> (mono float64 [-1..1], sample_rate, channels, bit_depth)."""
    with wave.open(str(path), "rb") as wf:
        ch = wf.getnchannels()
        sr = wf.getframerate()
        sw = wf.getsampwidth()
        nf = wf.getnframes()
        raw = wf.readframes(nf)

    if sw == 2:
        data = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
    elif sw == 3:
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3)
        s = (
            b[:, 0].astype(np.int32)
            | (b[:, 1].astype(np.int32) << 8)
            | (b[:, 2].astype(np.int32) << 16)
        )
        s = np.where(s >= (1 << 23), s - (1 << 24), s)
        data = s.astype(np.float64) / float(1 << 23)
    elif sw == 4:
        data = np.frombuffer(raw, dtype=np.int32).astype(np.float64) / float(1 << 31)
    elif sw == 1:
        data = (np.frombuffer(raw, dtype=np.uint8).astype(np.float64) - 128.0) / 128.0
    else:
        raise ValueError(f"Unsupported WAV sample width: {sw} bytes")

    mono = data.reshape(-1, ch).mean(axis=1)
    return mono, sr, ch, sw * 8


def write_wav_pcm16(path: Path, mono: np.ndarray, sr: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(mono, -1.0, 1.0)
    pcm = np.round(clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def make_ps1_room_ir(sr: int, decay_ms: float, lpf_hz: float) -> np.ndarray:
    """Create a deterministic, lush short room impulse response modeled after PS1 SPU reverb."""
    n = max(16, int(round(sr * (decay_ms / 1000.0) * 1.45)))
    t = np.arange(n, dtype=np.float64) / sr
    tau = max(0.03, (decay_ms / 1000.0) / 4.6)  # ~-40 dB at decay_ms
    env = np.exp(-t / tau)

    # Deterministic seeded noise + early reflection taps for tight hardware space
    rng = np.random.default_rng(12042026)
    ir = rng.standard_normal(n) * env * 0.25
    taps_ms = [(11, 0.72), (19, -0.58), (29, 0.48), (43, -0.38), (61, 0.28), (83, -0.22)]
    for ms, amp in taps_ms:
        idx = int(round(sr * ms / 1000.0))
        if idx < n:
            ir[idx] += amp

    # Warm low-pass damping on reverb tail
    nyq = sr * 0.5
    if lpf_hz < nyq * 0.95:
        sos = signal.butter(2, lpf_hz / nyq, btype="lowpass", output="sos")
        ir = signal.sosfilt(sos, ir)

    # Zero-out ultra-short direct spike (dry stays pure!) & normalize energy
    pre = min(n, int(round(sr * 0.008)))
    ir[:pre] = 0.0
    norm = np.sqrt(np.sum(ir * ir))
    if norm > 1e-9:
        ir /= norm
    return ir


def estimate_lufs_mono(x: np.ndarray, sr: int) -> float:
    """Approximate ITU-R BS.1770 integrated loudness (K-weighted gated RMS) for mono signal."""
    nyq = sr * 0.5
    # High-pass pre-filter (~60 Hz) + mild presence weighting approximating K-weighting shelf
    hp_fc = min(60.0, nyq * 0.2)
    sos_hp = signal.butter(2, hp_fc / nyq, btype="highpass", output="sos")
    y = signal.sosfilt(sos_hp, x)

    # 100 ms blocks for simple absolute gating (-70 LUFS)
    blk = max(1, int(round(sr * 0.1)))
    if len(y) < blk:
        ms = float(np.mean(y * y))
    else:
        n_blk = len(y) // blk
        blocks = y[:n_blk * blk].reshape(n_blk, blk)
        ms_blocks = np.mean(blocks * blocks, axis=1)
        gate = 10.0 ** ((-70.0 + 0.691) / 10.0)
        valid = ms_blocks[ms_blocks > gate]
        ms = float(np.mean(valid)) if len(valid) > 0 else float(np.mean(ms_blocks))
    return -0.691 + 10.0 * np.log10(max(ms, 1e-12))


def process_sfx(
    raw_mono: np.ndarray,
    src_sr: int,
    style: str,
    max_dry_ms: float,
    dry_fade_ms: float,
    tail_pad_ms: float,
    reverb_wet: float,
    trim_db: float = -45.0,
    target_lufs: float = -14.0,
    peak_ceiling_db: float = -1.0,
) -> tuple[np.ndarray, dict[str, float | int]]:
    preset = STYLE_PRESETS[style]
    orig_dur_ms = len(raw_mono) / src_sr * 1000.0

    # 1. Trim leading silence below trim_db
    thr = 10.0 ** (trim_db / 20.0)
    nz = np.where(np.abs(raw_mono) >= thr)[0]
    start_idx = int(nz[0]) if len(nz) > 0 else 0
    lead_trim_ms = start_idx / src_sr * 1000.0
    dry = raw_mono[start_idx:].copy()
    after_trim_ms = len(dry) / src_sr * 1000.0

    # 2. Cap dry body at max_dry_ms (no time-stretch) + smooth exponential fade-out + 8 ms fade-in
    max_dry_n = max(1, int(round(src_sr * (max_dry_ms / 1000.0))))
    if len(dry) > max_dry_n:
        dry = dry[:max_dry_n]

    fade_in_n = min(len(dry), int(round(src_sr * 0.008)))
    if fade_in_n > 1:
        dry[:fade_in_n] *= np.linspace(0.0, 1.0, fade_in_n, dtype=np.float64)

    dry_fade_n = min(len(dry), int(round(src_sr * (dry_fade_ms / 1000.0))))
    if dry_fade_n > 1:
        # Smooth exponential curve reaching ~0.001 (-60 dB) cleanly at cut edge
        t_norm = np.linspace(0.0, 1.0, dry_fade_n, dtype=np.float64)
        exp_env = np.exp(-5.5 * t_norm) * (1.0 - t_norm ** 4)
        dry[-dry_fade_n:] *= exp_env

    # 3. Append silence padding so reverb blooms smoothly without truncating
    pad_n = max(0, int(round(src_sr * (tail_pad_ms / 1000.0))))
    padded = np.concatenate([dry, np.zeros(pad_n, dtype=np.float64)])

    # 4. Band-pass filter (130 Hz - 7,500 Hz for PS1; 180 Hz - 5,800 Hz for SNES)
    nyq = src_sr * 0.5
    bp_lo = preset["bp_low"] / nyq
    bp_hi = min(preset["bp_high"], nyq * 0.96) / nyq
    sos_bp = signal.butter(4, [bp_lo, bp_hi], btype="bandpass", output="sos")
    sig = signal.sosfiltfilt(sos_bp, padded)

    # 5. Soft saturation (warm retro thickness)
    drive = float(preset["drive"])
    sig = np.tanh(sig * drive) / np.tanh(drive)

    # 6. Short PS1 room reverb
    if reverb_wet > 0.0:
        ir = make_ps1_room_ir(
            src_sr,
            decay_ms=float(preset["reverb_decay_ms"]),
            lpf_hz=float(preset["reverb_lpf_hz"]),
        )
        wet = signal.fftconvolve(sig, ir, mode="full")[: len(sig)]
        sig = sig * (1.0 - reverb_wet * 0.45) + wet * reverb_wet

    # 7. High-quality polyphase resample -> target_sr (22,050 Hz PS1 / 16,000 Hz SNES)
    target_sr = int(preset["target_sr"])
    if src_sr != target_sr:
        frac = Fraction(target_sr, src_sr).limit_denominator(1000)
        sig = signal.resample_poly(sig, frac.numerator, frac.denominator)

    # 8. Gentle 12-bit quantization (authentic PS1 ADPCM crispness, NOT harsh 8-bit fizz)
    bits = int(preset["bits"])
    levels = float(1 << (bits - 1)) - 1.0
    peak_pre = max(float(np.abs(sig).max()), 1e-9)
    sig_norm = sig / peak_pre * 0.92
    sig_q = np.round(sig_norm * levels) / levels

    # 9. Final 80 ms soft fade-out at end of total file
    end_fade_n = min(len(sig_q), int(round(target_sr * 0.080)))
    if end_fade_n > 1:
        sig_q[-end_fade_n:] *= np.linspace(1.0, 0.0, end_fade_n, dtype=np.float64) ** 1.5

    # 10. Loudness normalize to -14 LUFS with strict peak ceiling <= -1.0 dBFS
    cur_lufs = estimate_lufs_mono(sig_q, target_sr)
    gain_db = target_lufs - cur_lufs
    sig_out = sig_q * (10.0 ** (gain_db / 20.0))

    peak_lin = float(np.abs(sig_out).max())
    ceil_lin = 10.0 ** (peak_ceiling_db / 20.0)
    if peak_lin > ceil_lin:
        sig_out *= ceil_lin / peak_lin

    final_peak_db = 20.0 * np.log10(max(float(np.abs(sig_out).max()), 1e-12))
    final_lufs = estimate_lufs_mono(sig_out, target_sr)
    final_dur_ms = len(sig_out) / target_sr * 1000.0

    return sig_out, {
        "orig_dur_ms": round(orig_dur_ms, 1),
        "lead_trim_ms": round(lead_trim_ms, 1),
        "after_trim_ms": round(after_trim_ms, 1),
        "final_dur_ms": round(final_dur_ms, 1),
        "target_sr": target_sr,
        "bits": bits,
        "final_peak_db": round(final_peak_db, 2),
        "final_lufs": round(final_lufs, 2),
    }


def save_output(path: Path, mono: np.ndarray, sr: int) -> None:
    ext = path.suffix.lower()
    if ext == ".wav":
        write_wav_pcm16(path, mono, sr)
        return
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg is None:
        # Fallback safely to .wav when ffmpeg is unavailable
        wav_path = path.with_suffix(".wav")
        write_wav_pcm16(wav_path, mono, sr)
        print(f"[WARN] ffmpeg not found; wrote WAV instead: {wav_path}")
        return
    tmp_wav = path.with_suffix(".tmp.wav")
    write_wav_pcm16(tmp_wav, mono, sr)
    try:
        cmd = [ffmpeg, "-y", "-i", str(tmp_wav), "-ar", str(sr), "-ac", "1"]
        if ext == ".ogg":
            cmd += ["-c:a", "libvorbis", "-q:a", "5"]
        elif ext == ".mp3":
            cmd += ["-c:a", "libmp3lame", "-b:a", "96k"]
        cmd.append(str(path))
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(res.stderr)
    finally:
        if tmp_wav.exists():
            tmp_wav.unlink()


def main() -> int:
    parser = argparse.ArgumentParser(description="Convert raw SFX WAV into 32-bit retro PS1/SNES audio.")
    parser.add_argument("--input", required=True, help="Input raw WAV path")
    parser.add_argument("--output", required=True, help="Output file path (.wav/.ogg/.mp3)")
    parser.add_argument("--style", choices=["ps1", "snes"], default="ps1", help="Retro hardware style (default: ps1)")
    parser.add_argument("--max-dry-ms", type=float, default=1100.0, help="Max dry body duration in ms (default: 1100)")
    parser.add_argument("--dry-fade-ms", type=float, default=250.0, help="Exponential dry fade-out in ms (default: 250)")
    parser.add_argument("--tail-pad-ms", type=float, default=300.0, help="Silence padding for reverb tail in ms (default: 300)")
    parser.add_argument("--reverb-wet", type=float, default=0.22, help="Reverb wet mix 0..1 (default: 0.22)")
    parser.add_argument("--trim-db", type=float, default=-45.0, help="Leading silence trim threshold in dB (default: -45)")
    args = parser.parse_args()

    in_path = Path(args.input)
    out_path = Path(args.output)
    if not in_path.is_file():
        print(f"ERROR: Input file not found: {in_path}", file=sys.stderr)
        return 1

    mono, src_sr, ch, bit_depth = read_wav_mono(in_path)
    processed, stats = process_sfx(
        mono,
        src_sr=src_sr,
        style=args.style,
        max_dry_ms=args.max_dry_ms,
        dry_fade_ms=args.dry_fade_ms,
        tail_pad_ms=args.tail_pad_ms,
        reverb_wet=args.reverb_wet,
        trim_db=args.trim_db,
    )
    save_output(out_path, processed, int(stats["target_sr"]))
    size_kb = out_path.stat().st_size / 1024.0 if out_path.exists() else 0.0
    print(
        f"[{args.style.upper()}] {in_path.name} ({src_sr}Hz {ch}ch {bit_depth}b) -> {out_path.name} "
        f"({stats['target_sr']}Hz 1ch {stats['bits']}b-q, {size_kb:.1f} KB) | "
        f"dur={stats['orig_dur_ms']}ms -> trim(-{stats['lead_trim_ms']}ms)={stats['after_trim_ms']}ms -> final={stats['final_dur_ms']}ms | "
        f"peak={stats['final_peak_db']} dBFS, lufs~={stats['final_lufs']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
