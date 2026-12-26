#!/usr/bin/env python3
"""Arcade / 16-32bit Retro SFX Converter (SNES / CPS2 / PS1) for Zodiac Bar.

Processes raw WAV roars (and future zodiac SFX) using pure Python (numpy + scipy)
with optional ffmpeg encoding when available on PATH for .ogg/.mp3 outputs.

DSP Chain (at 44,100 Hz internal):
  1. Mono conversion, trim leading silence (-45 dB) + 6 ms fade-in, pitch-shift via
     resampling to differentiate roar_front (-1.25 st) vs roar_rear (+1.75 st), cap dry body.
  2. Smooth Closing Sweep over the final 320 ms of dry body: simultaneous cosine/exp
     fade-out + dynamic State-Variable Low-Pass sweep (5,000 Hz -> 1,400 Hz).
  3. Retro Synth Glue Layer: pitch-drop saw/square growl following the raw amplitude
     envelope with ~34-37 Hz vibrato/tremolo + short 0-90 ms retro noise burst, then
     Mid-range Arcade EQ (HP 160 Hz, +3 dB @ 2 kHz, preset LPF) + Compressor / Soft-Clip.
  4. Arcade Tail (+850 ms pad): darkening Multi-Tap Arcade Delay + warm PS1/SNES
     convolutional Reverb (LPF 3.2 kHz).
  5. True Retro Degradation (AFTER Echo/Reverb so the tail stays retro):
       - Zero-Order Hold (Sample-and-Hold) downsampling to preset SR then nearest/repeat
         upsampling back to 44,100 Hz + gentle 6.5 kHz anti-harsh LPF
       - Nonlinear quantization (mu-law 8.5b / pure-Python IMA-ADPCM roundtrip / mu-law 9.5b)
     Final 120 ms tail fade-out to exact 0.0 and loudness normalize to -13.5 LUFS (peak -1 dBFS).

Usage:
  # Build all 6 previews into scratch/sfx/preview/ AND apply arcade_cps2 to the game
  python scripts/retroize_sfx_32bit.py

  # Switch active in-game preset in one command
  python scripts/retroize_sfx_32bit.py --preset snes_16bit --apply
  python scripts/retroize_sfx_32bit.py --preset arcade_cps2 --apply
  python scripts/retroize_sfx_32bit.py --preset ps1_heavy --apply

  # Build / switch Dau (Rooster crow) previews & apply to rooster_banish.wav
  python scripts/retroize_sfx_32bit.py --target dau
  python scripts/retroize_sfx_32bit.py --target dau --preset snes_16bit --apply

  # Single-file mode (reusable for other zodiac animals)
  python scripts/retroize_sfx_32bit.py --input raw.wav --output out.wav --preset arcade_cps2 --profile crow
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import wave
from fractions import Fraction
from pathlib import Path
from typing import Any

import numpy as np
from scipy import signal

INTERNAL_SR = 44100
DEFAULT_TARGET_LUFS = -13.5
DEFAULT_PEAK_CEIL_DB = -1.0
DEFAULT_TAIL_PAD_MS = 850.0
DEFAULT_CLOSING_SWEEP_MS = 320.0
DEFAULT_END_FADE_MS = 120.0

REPO_ROOT = Path(__file__).resolve().parent.parent
PREVIEW_DIR = REPO_ROOT / "scratch" / "sfx" / "preview"
GAME_AUDIO_DIR = REPO_ROOT / "client" / "public" / "themes" / "tet_zodiac" / "audio"

PRESETS: dict[str, dict[str, Any]] = {
    "snes_16bit": {
        "label": "SNES 16-bit (SPC700)",
        "crush_sr": 11025,
        "synth_mix": 0.20,
        "eq_high_cut_hz": 4500.0,
        "drive": 1.95,
        "reverb_decay_s": 0.72,
        "reverb_wet": 0.40,
        "quant_mode": "mulaw",
        "quant_bits": 8.5,
        # High-register crow profile overrides
        "crow_synth_mix": 0.10,
        "crow_eq_high_cut_hz": 4800.0,
        "crow_drive": 1.55,
    },
    "arcade_cps2": {
        "label": "Arcade CPS2 (Capcom QSound)",
        "crush_sr": 14000,
        "synth_mix": 0.14,
        "eq_high_cut_hz": 5000.0,
        "drive": 1.75,
        "reverb_decay_s": 0.62,
        "reverb_wet": 0.36,
        "quant_mode": "ima_adpcm",
        "quant_bits": 9.0,
        # High-register crow profile overrides
        "crow_synth_mix": 0.06,
        "crow_eq_high_cut_hz": 5400.0,
        "crow_drive": 1.45,
    },
    "ps1_heavy": {
        "label": "PS1 Heavy (Mega Man X4-X6)",
        "crush_sr": 16000,
        "synth_mix": 0.08,
        "eq_high_cut_hz": 5500.0,
        "drive": 1.60,
        "reverb_decay_s": 0.56,
        "reverb_wet": 0.34,
        "quant_mode": "mulaw",
        "quant_bits": 9.5,
        # High-register crow profile overrides
        "crow_synth_mix": 0.03,
        "crow_eq_high_cut_hz": 6000.0,
        "crow_drive": 1.35,
    },
}

VARIANTS: dict[str, dict[str, Any]] = {
    "roar_front": {
        "raw_candidates": [
            REPO_ROOT / "scratch" / "sfx" / "raw" / "12_roar_front_raw.wav",
            REPO_ROOT / "scratch" / "sfx" / "12_roar_front_raw.wav",
        ],
        "base_name": "12_roar_front",
        "game_name": "12_roar_front",
        "profile": "roar",
        "target": "dragon",
        "pitch_semitones": -1.25,
        "max_dry_ms": 1050.0,
        "synth_f0_start": 140.0,
        "synth_f0_end": 75.0,
        "vibrato_hz": 34.0,
        "delay_taps": [
            (105.0, 0.42, 4200.0),
            (215.0, 0.26, 3300.0),
            (330.0, 0.15, 2500.0),
            (450.0, 0.08, 1900.0),
        ],
        "seed": 1201,
    },
    "roar_rear": {
        "raw_candidates": [
            REPO_ROOT / "scratch" / "sfx" / "raw" / "12_roar_rear_raw.wav",
            REPO_ROOT / "scratch" / "sfx" / "12_roar_rear_raw.wav",
        ],
        "base_name": "12_roar_rear",
        "game_name": "12_roar_rear",
        "profile": "roar",
        "target": "dragon",
        "pitch_semitones": 1.75,
        "max_dry_ms": 950.0,
        "synth_f0_start": 190.0,
        "synth_f0_end": 115.0,
        "vibrato_hz": 37.0,
        "delay_taps": [
            (85.0, 0.38, 4400.0),
            (175.0, 0.21, 3300.0),
            (270.0, 0.10, 2400.0),
        ],
        "seed": 1202,
    },
    "crow": {
        "raw_candidates": [
            REPO_ROOT / "scratch" / "sfx" / "raw" / "2_crow_raw.wav",
            REPO_ROOT / "scratch" / "sfx" / "2_crow_raw.wav",
        ],
        "base_name": "2_crow",
        "game_name": "rooster_banish",
        "profile": "crow",
        "target": "dau",
        "pitch_semitones": 0.0,
        "max_keep_ms": 1250.0,
        "target_dry_ms": 1140.0,
        "delay_taps": [
            (95.0, 0.36, 4600.0),
            (195.0, 0.22, 3600.0),
            (300.0, 0.12, 2700.0),
            (410.0, 0.06, 2000.0),
        ],
        "seed": 2001,
    },
}

# Standard IMA ADPCM tables (identical to ffmpeg adpcm_ima_wav)
_IMA_INDEX_TABLE = np.array(
    [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8], dtype=np.int32
)
_IMA_STEP_TABLE = np.array(
    [
        7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31,
        34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143,
        157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544,
        598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878,
        2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894,
        6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818,
        18500, 20350, 22385, 24623, 27086, 29794, 32767,
    ],
    dtype=np.int32,
)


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


def resample_to_rate(x: np.ndarray, src_sr: int, dst_sr: int) -> np.ndarray:
    if src_sr == dst_sr:
        return x.copy()
    frac = Fraction(dst_sr, src_sr).limit_denominator(1000)
    return signal.resample_poly(x, frac.numerator, frac.denominator).astype(np.float64)


def pitch_shift_by_resample(x: np.ndarray, semitones: float) -> np.ndarray:
    """Classic sampler pitch-shift (changes speed & formants slightly for arcade punch)."""
    if abs(semitones) < 1e-4:
        return x.copy()
    ratio = 2.0 ** (semitones / 12.0)  # >1 = higher/faster, <1 = lower/slower
    new_len = max(16, int(round(len(x) / ratio)))
    pos = np.linspace(0.0, len(x) - 1.0, new_len, dtype=np.float64)
    return np.interp(pos, np.arange(len(x), dtype=np.float64), x)


def dynamic_lpf_closing_sweep(
    x: np.ndarray,
    sr: int,
    sweep_ms: float = DEFAULT_CLOSING_SWEEP_MS,
    start_hz: float = 5000.0,
    end_hz: float = 1400.0,
) -> np.ndarray:
    """Apply smooth cosine/exp fade-out + dynamic 2-pole SVF low-pass closing sweep on tail."""
    out = x.copy()
    n_sweep = min(len(out), max(16, int(round(sr * (sweep_ms / 1000.0)))))
    start_idx = len(out) - n_sweep

    # Exponential cutoff glide from 5,000 Hz down to 1,400 Hz
    t_norm = np.linspace(0.0, 1.0, n_sweep, dtype=np.float64)
    cutoffs = start_hz * ((end_hz / start_hz) ** t_norm)

    # Filter the full tail segment with Chamberlin SVF (warm, stable, zero zipper clicks)
    # Pre-warm filter state on up to 64 ms prior audio so there is no step discontinuity
    warm_n = min(start_idx, int(round(sr * 0.064)))
    low = 0.0
    band = 0.0
    q_damp = 0.85  # Slight musical warmth without ringing

    if warm_n > 0:
        f_warm = 2.0 * np.sin(np.pi * min(start_hz, sr * 0.22) / sr)
        for sample in out[start_idx - warm_n : start_idx]:
            low = low + f_warm * band
            high = sample - low - q_damp * band
            band = band + f_warm * high

    filtered = np.empty(n_sweep, dtype=np.float64)
    for i in range(n_sweep):
        fc = min(cutoffs[i], sr * 0.22)
        f = 2.0 * np.sin(np.pi * fc / sr)
        sample = out[start_idx + i]
        low = low + f * band
        high = sample - low - q_damp * band
        band = band + f * high
        filtered[i] = low

    # Crossfade smoothly into filtered tail during the first 25 ms of the sweep
    xfade_n = min(n_sweep, int(round(sr * 0.025)))
    if xfade_n > 1:
        w = np.linspace(0.0, 1.0, xfade_n, dtype=np.float64)
        filtered[:xfade_n] = out[start_idx : start_idx + xfade_n] * (1.0 - w) + filtered[:xfade_n] * w

    # Cosine * exponential envelope down cleanly to exact 0.0
    cos_env = 0.5 * (1.0 + np.cos(np.pi * t_norm))
    exp_env = np.exp(-2.8 * t_norm)
    env = cos_env * (0.45 + 0.55 * exp_env)
    env[-1] = 0.0
    out[start_idx:] = filtered * env
    return out


def build_retro_synth_glue(
    dry_ref: np.ndarray,
    sr: int,
    f0_start: float,
    f0_end: float,
    vibrato_hz: float,
    seed: int,
) -> np.ndarray:
    """Synthesize a pitch-drop saw/square growl tracking the raw roar envelope + 0-90 ms noise burst."""
    n = len(dry_ref)
    t = np.arange(n, dtype=np.float64) / sr
    t_norm = t / max(t[-1], 1e-9)

    # Extract smooth amplitude envelope from raw roar
    abs_ref = np.abs(dry_ref)
    nyq = sr * 0.5
    sos_env = signal.butter(2, 26.0 / nyq, btype="lowpass", output="sos")
    env = signal.sosfiltfilt(sos_env, abs_ref)
    env = np.clip(env, 0.0, None)
    env_max = float(env.max())
    if env_max > 1e-9:
        env /= env_max

    # Pitch-drop growl with ~32-38 Hz vibrato/tremolo matching pixel shockwave rings
    base_freq = f0_start * ((f0_end / f0_start) ** (t_norm ** 0.72))
    vib_pitch = 1.0 + 0.032 * np.sin(2.0 * np.pi * vibrato_hz * t)
    inst_freq = base_freq * vib_pitch
    phase = np.cumsum(inst_freq / sr) % 1.0

    saw = 2.0 * phase - 1.0
    sq = np.where(phase < 0.5, 1.0, -1.0)
    osc = 0.62 * saw + 0.38 * sq

    trem = 0.66 + 0.34 * np.sin(2.0 * np.pi * vibrato_hz * t)
    growl = osc * env * trem

    # Soften extreme harshness of pure digital saw/square above 4.2 kHz
    sos_growl = signal.butter(2, 4200.0 / nyq, btype="lowpass", output="sos")
    growl = signal.sosfiltfilt(sos_growl, growl)

    # Short 0-90 ms retro noise burst at mouth-open attack for crisp arcade bite
    rng = np.random.default_rng(seed)
    burst_n = min(n, int(round(sr * 0.090)))
    burst = np.zeros(n, dtype=np.float64)
    if burst_n > 8:
        tb = np.linspace(0.0, 1.0, burst_n, dtype=np.float64)
        noise = rng.standard_normal(burst_n)
        sos_nb = signal.butter(2, [650.0 / nyq, 4800.0 / nyq], btype="bandpass", output="sos")
        noise = signal.sosfilt(sos_nb, noise)
        noise /= max(float(np.abs(noise).max()), 1e-9)
        burst_env = (1.0 - tb) ** 2.2
        fade_in_b = min(burst_n, int(round(sr * 0.004)))
        if fade_in_b > 1:
            burst_env[:fade_in_b] *= np.linspace(0.0, 1.0, fade_in_b)
        burst[:burst_n] = noise * burst_env * 0.68

    glue = growl * 0.85 + burst
    # Match RMS scale cleanly to dry_ref so synth_mix behaves intuitively
    ref_rms = float(np.sqrt(np.mean(dry_ref * dry_ref)))
    glue_rms = float(np.sqrt(np.mean(glue * glue)))
    if glue_rms > 1e-9 and ref_rms > 1e-9:
        glue *= ref_rms / glue_rms
    return glue


def tighten_internal_gaps(
    x: np.ndarray,
    sr: int,
    low_db: float = -26.0,
    min_gap_ms: float = 70.0,
    keep_gap_ms: float = 32.0,
    xfade_ms: float = 12.0,
) -> tuple[np.ndarray, int]:
    """Shorten quiet dead-air gaps between rooster syllables with raised-cosine crossfades.

    Preserves every syllable peak and natural pitch/timbre completely untouched.
    """
    blk = max(1, int(round(sr * 0.010)))  # 10 ms RMS analysis blocks
    n_blk = len(x) // blk
    if n_blk < 10:
        return x.copy(), 0

    thr = 10.0 ** (low_db / 20.0)
    rms = np.sqrt(np.mean(x[: n_blk * blk].reshape(n_blk, blk) ** 2, axis=1))
    is_low = rms < thr

    min_gap_blk = max(1, int(round(min_gap_ms / 10.0)))
    keep_half = max(1, int(round((keep_gap_ms * 0.5 / 1000.0) * sr)))
    xfade_n = max(4, int(round((xfade_ms / 1000.0) * sr)))

    # Collect strictly internal low runs (neither touching start nor end)
    cuts: list[tuple[int, int]] = []
    i = 0
    while i < n_blk:
        if not is_low[i]:
            i += 1
            continue
        j = i
        while j < n_blk and is_low[j]:
            j += 1
        if i > 0 and j < n_blk and (j - i) >= min_gap_blk:
            s_idx = i * blk + keep_half
            e_idx = j * blk - keep_half
            if e_idx > s_idx + xfade_n:
                cuts.append((s_idx, e_idx))
        i = j

    if not cuts:
        return x.copy(), 0

    # Stitch kept segments with smooth raised-cosine overlap crossfade
    pieces: list[np.ndarray] = []
    prev_end = 0
    for s_idx, e_idx in cuts:
        pieces.append(x[prev_end : s_idx + xfade_n])
        prev_end = e_idx
    pieces.append(x[prev_end:])

    out = pieces[0].copy()
    t = np.linspace(0.0, 1.0, xfade_n, dtype=np.float64)
    w_out = 0.5 * (1.0 + np.cos(np.pi * t))
    w_in = 1.0 - w_out
    for nxt in pieces[1:]:
        if len(out) >= xfade_n and len(nxt) >= xfade_n:
            overlap = out[-xfade_n:] * w_out + nxt[:xfade_n] * w_in
            out = np.concatenate([out[:-xfade_n], overlap, nxt[xfade_n:]])
        else:
            out = np.concatenate([out, nxt])

    return out, len(cuts)


def wsola_time_compress(
    x: np.ndarray,
    sr: int,
    ratio: float,
    win_ms: float = 28.0,
    search_ms: float = 12.0,
) -> np.ndarray:
    """Pure-Python pitch-preserving WSOLA time compression (ratio > 1.0 = faster/shorter)."""
    if ratio <= 1.01 or len(x) < int(sr * 0.08):
        return x.copy()

    win_n = max(128, int(round(sr * (win_ms / 1000.0))))
    if win_n % 2 != 0:
        win_n += 1
    syn_hop = win_n // 2
    ana_hop = syn_hop * ratio
    search_n = max(16, int(round(sr * (search_ms / 1000.0))))

    window = np.hanning(win_n)
    out_len = max(win_n, int(round(len(x) / ratio)))
    out = np.zeros(out_len + win_n, dtype=np.float64)
    norm = np.zeros_like(out)

    # First frame verbatim
    out[:win_n] += x[:win_n] * window
    norm[:win_n] += window

    syn_pos = syn_hop
    frame_idx = 1
    # Reference tail (expected continuation of previous chosen grain)
    prev_end = win_n
    while syn_pos + win_n < out_len + win_n:
        nom_pos = int(round(frame_idx * ana_hop))
        if nom_pos + win_n > len(x):
            break

        # Match overlap region against continuation of previous grain using normalized correlation
        ref_start = max(0, min(prev_end - syn_hop, len(x) - syn_hop))
        ref = x[ref_start : ref_start + syn_hop]
        ref_norm = float(np.sqrt(np.sum(ref * ref)))

        lo = max(0, nom_pos - search_n)
        hi = min(len(x) - win_n, nom_pos + search_n)
        best_pos = nom_pos
        if ref_norm > 1e-6 and hi > lo:
            best_score = -1e18
            # Step by 2 samples for speed while remaining phase-accurate at 44.1 kHz
            for cand in range(lo, hi + 1, 2):
                seg = x[cand : cand + syn_hop]
                seg_norm = float(np.sqrt(np.sum(seg * seg)))
                if seg_norm > 1e-6:
                    score = float(np.dot(ref, seg)) / (ref_norm * seg_norm)
                    if score > best_score:
                        best_score = score
                        best_pos = cand

        grain = x[best_pos : best_pos + win_n]
        out[syn_pos : syn_pos + win_n] += grain * window
        norm[syn_pos : syn_pos + win_n] += window
        prev_end = best_pos + win_n
        syn_pos += syn_hop
        frame_idx += 1

    valid_len = min(out_len, syn_pos + syn_hop)
    out = out[:valid_len]
    norm = norm[:valid_len]
    out = np.where(norm > 1e-4, out / np.maximum(norm, 1e-4), out)
    return out


def build_crow_synth_glue(dry_ref: np.ndarray, sr: int, seed: int) -> np.ndarray:
    """Subtle high-register retro synth glue for rooster crow (NO bass sawtooth!).

    Layers:
      - Short 0-45 ms band-passed retro noise transient at beak-open attack.
      - Soft 25%-duty pulse wave tracking the crow's amplitude envelope in its natural
        high register (~920 -> 890 Hz, filtered warm at 3.8 kHz) so it glues into bit BGM.
    """
    n = len(dry_ref)
    t = np.arange(n, dtype=np.float64) / sr
    t_norm = t / max(t[-1], 1e-9)
    nyq = sr * 0.5

    # Amplitude envelope following the 4 rooster syllables
    sos_env = signal.butter(2, 28.0 / nyq, btype="lowpass", output="sos")
    env = np.clip(signal.sosfiltfilt(sos_env, np.abs(dry_ref)), 0.0, None)
    env_max = float(env.max())
    if env_max > 1e-9:
        env /= env_max

    # Gentle high-register 25% duty pulse wave (matches rooster ~873-941 Hz pitch contour)
    f_curve = 910.0 + 35.0 * np.sin(np.pi * np.clip(t_norm * 1.15, 0.0, 1.0)) - 25.0 * t_norm
    vib = 1.0 + 0.018 * np.sin(2.0 * np.pi * 24.0 * t)
    phase = np.cumsum((f_curve * vib) / sr) % 1.0
    pulse_25 = np.where(phase < 0.25, 1.0, -0.3333)
    sos_lp = signal.butter(3, 3800.0 / nyq, btype="lowpass", output="sos")
    pulse_layer = signal.sosfiltfilt(sos_lp, pulse_25) * env

    # Crisp 0-45 ms retro noise burst at mouth-open onset
    rng = np.random.default_rng(seed)
    burst_n = min(n, int(round(sr * 0.045)))
    burst = np.zeros(n, dtype=np.float64)
    if burst_n > 8:
        tb = np.linspace(0.0, 1.0, burst_n, dtype=np.float64)
        noise = rng.standard_normal(burst_n)
        sos_nb = signal.butter(2, [1200.0 / nyq, 5200.0 / nyq], btype="bandpass", output="sos")
        noise = signal.sosfilt(sos_nb, noise)
        noise /= max(float(np.abs(noise).max()), 1e-9)
        burst_env = (1.0 - tb) ** 2.4
        fi = min(burst_n, int(round(sr * 0.003)))
        if fi > 1:
            burst_env[:fi] *= np.linspace(0.0, 1.0, fi)
        burst[:burst_n] = noise * burst_env * 0.85

    glue = pulse_layer * 0.80 + burst
    ref_rms = float(np.sqrt(np.mean(dry_ref * dry_ref)))
    glue_rms = float(np.sqrt(np.mean(glue * glue)))
    if glue_rms > 1e-9 and ref_rms > 1e-9:
        glue *= ref_rms / glue_rms
    return glue


def peaking_eq_biquad(x: np.ndarray, sr: int, fc: float, gain_db: float, q: float = 0.9) -> np.ndarray:
    """Audio EQ Cookbook peaking filter via second-order section."""
    a = 10.0 ** (gain_db / 40.0)
    w0 = 2.0 * np.pi * fc / sr
    alpha = np.sin(w0) / (2.0 * q)
    cos_w0 = np.cos(w0)

    b0 = 1.0 + alpha * a
    b1 = -2.0 * cos_w0
    b2 = 1.0 - alpha * a
    a0 = 1.0 + alpha / a
    a1 = -2.0 * cos_w0
    a2 = 1.0 - alpha / a
    sos = np.array([[b0 / a0, b1 / a0, b2 / a0, 1.0, a1 / a0, a2 / a0]], dtype=np.float64)
    return signal.sosfiltfilt(sos, x)


def arcade_compressor(x: np.ndarray, sr: int, threshold_db: float = -16.0, ratio: float = 3.5) -> np.ndarray:
    """Lightweight feed-forward RMS-ish compressor so roar sits boldly above bit-BGM."""
    nyq = sr * 0.5
    sos_env = signal.butter(1, 35.0 / nyq, btype="lowpass", output="sos")
    env = np.maximum(signal.sosfilt(sos_env, np.abs(x)), 1e-6)
    env_db = 20.0 * np.log10(env)
    over_db = np.maximum(env_db - threshold_db, 0.0)
    gain_db = -over_db * (1.0 - 1.0 / ratio)
    gain = 10.0 ** (gain_db / 20.0)
    # Mild makeup gain to restore punch
    return x * gain * 1.45


def apply_multitap_delay(
    x: np.ndarray, sr: int, taps: list[tuple[float, float, float]]
) -> np.ndarray:
    """Progressive darkening multi-tap arcade delay."""
    out = x.copy()
    nyq = sr * 0.5
    for delay_ms, gain, lpf_hz in taps:
        shift = int(round(sr * (delay_ms / 1000.0)))
        if shift <= 0 or shift >= len(out):
            continue
        tap_sig = np.zeros_like(x)
        tap_sig[shift:] = x[:-shift]
        sos = signal.butter(2, min(lpf_hz, nyq * 0.92) / nyq, btype="lowpass", output="sos")
        tap_sig = signal.sosfilt(sos, tap_sig)
        out += tap_sig * gain
    return out


def make_retro_reverb_ir(sr: int, decay_s: float, lpf_hz: float = 3200.0, seed: int = 9001) -> np.ndarray:
    """Warm PS1/SNES-style diffused plate/hall IR (LPF 3.2 kHz for smooth non-harsh tail)."""
    n = max(64, int(round(sr * decay_s * 1.35)))
    t = np.arange(n, dtype=np.float64) / sr
    tau = max(0.06, decay_s / 5.2)  # ~-45 dB at decay_s
    env = np.exp(-t / tau)
    # Gentle pre-attack build so tail feels plush instead of metallic
    build_n = min(n, int(round(sr * 0.018)))
    if build_n > 1:
        env[:build_n] *= np.linspace(0.25, 1.0, build_n)

    rng = np.random.default_rng(seed)
    ir = rng.standard_normal(n) * env * 0.34
    # Sparse early reflections for unmistakable 90s arcade hall feel
    early = [
        (13, 0.72), (23, -0.58), (37, 0.52), (53, -0.44),
        (71, 0.34), (97, -0.26), (127, 0.20), (163, -0.15),
    ]
    for ms, amp in early:
        idx = int(round(sr * ms / 1000.0))
        if idx < n:
            ir[idx] += amp

    nyq = sr * 0.5
    sos = signal.butter(3, min(lpf_hz, nyq * 0.92) / nyq, btype="lowpass", output="sos")
    ir = signal.sosfilt(sos, ir)

    pre = min(n, int(round(sr * 0.009)))
    ir[:pre] = 0.0
    norm = float(np.sqrt(np.sum(ir * ir)))
    if norm > 1e-9:
        ir /= norm
    return ir


def zero_order_hold_crush(x: np.ndarray, src_sr: int, crush_sr: int) -> np.ndarray:
    """True arcade Sample-and-Hold downsampling + nearest-neighbor staircase upsampling back to src_sr."""
    # Downsample to crush_sr with gentle band-limit so fundamentals stay intact
    low = resample_to_rate(x, src_sr, crush_sr)
    # Upsample back via zero-order hold (repeat/nearest index) -> crisp aliasing shimmer!
    idx = np.floor(np.arange(len(x), dtype=np.float64) * (len(low) / len(x))).astype(np.int64)
    idx = np.clip(idx, 0, len(low) - 1)
    held = low[idx]

    # Only light anti-harsh LPF at 6.5 kHz so arcade crunch stays sparkling without piercing
    nyq = src_sr * 0.5
    sos_ah = signal.butter(2, min(6500.0, nyq * 0.92) / nyq, btype="lowpass", output="sos")
    return signal.sosfiltfilt(sos_ah, held)


def mulaw_quantize(x: np.ndarray, bits: float) -> np.ndarray:
    """Nonlinear mu-law bit quantization (smooth retro grit without linear 8-bit buzz)."""
    peak = max(float(np.abs(x).max()), 1e-9)
    xn = np.clip(x / peak * 0.96, -1.0, 1.0)
    mu = 255.0
    comp = np.sign(xn) * np.log1p(mu * np.abs(xn)) / np.log1p(mu)
    half_levels = max(16.0, (2.0 ** bits) * 0.5 - 1.0)
    comp_q = np.round(comp * half_levels) / half_levels
    exp_q = np.sign(comp_q) * (1.0 / mu) * ((1.0 + mu) ** np.abs(comp_q) - 1.0)
    return exp_q * peak / 0.96


def ima_adpcm_roundtrip_python(x: np.ndarray) -> np.ndarray:
    """Pure-Python 4-bit IMA ADPCM encode+decode roundtrip (Capcom CPS2 / arcade grit)."""
    peak = max(float(np.abs(x).max()), 1e-9)
    scale = peak / 0.94
    pcm = np.clip(np.round((x / scale) * 32767.0), -32768, 32767).astype(np.int32)

    out = np.empty_like(pcm)
    predictor = 0
    step_index = 0
    step = int(_IMA_STEP_TABLE[0])

    for i in range(len(pcm)):
        diff = int(pcm[i]) - predictor
        nibble = 0
        if diff < 0:
            nibble = 8
            diff = -diff
        vpdiff = step >> 3
        if diff >= step:
            nibble |= 4
            diff -= step
            vpdiff += step
        if diff >= (step >> 1):
            nibble |= 2
            diff -= step >> 1
            vpdiff += step >> 1
        if diff >= (step >> 2):
            nibble |= 1
            vpdiff += step >> 2
        if nibble & 8:
            predictor -= vpdiff
        else:
            predictor += vpdiff
        if predictor > 32767:
            predictor = 32767
        elif predictor < -32768:
            predictor = -32768
        step_index += int(_IMA_INDEX_TABLE[nibble])
        if step_index < 0:
            step_index = 0
        elif step_index > 88:
            step_index = 88
        step = int(_IMA_STEP_TABLE[step_index])
        out[i] = predictor

    return (out.astype(np.float64) / 32767.0) * scale


def ima_adpcm_roundtrip(x: np.ndarray, sr: int) -> np.ndarray:
    """Use ffmpeg adpcm_ima_wav roundtrip when on PATH, else exact pure-Python IMA ADPCM."""
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg is None:
        return ima_adpcm_roundtrip_python(x)
    import tempfile

    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        in_wav = td_path / "in.wav"
        adp_wav = td_path / "adp.wav"
        out_wav = td_path / "out.wav"
        peak = max(float(np.abs(x).max()), 1e-9)
        scale = peak / 0.94
        write_wav_pcm16(in_wav, x / scale, sr)
        r1 = subprocess.run(
            [ffmpeg, "-y", "-i", str(in_wav), "-c:a", "adpcm_ima_wav", str(adp_wav)],
            capture_output=True,
        )
        r2 = subprocess.run(
            [ffmpeg, "-y", "-i", str(adp_wav), "-c:a", "pcm_s16le", str(out_wav)],
            capture_output=True,
        )
        if r1.returncode != 0 or r2.returncode != 0 or not out_wav.is_file():
            return ima_adpcm_roundtrip_python(x)
        dec, _, _, _ = read_wav_mono(out_wav)
        if len(dec) > len(x):
            dec = dec[: len(x)]
        elif len(dec) < len(x):
            dec = np.pad(dec, (0, len(x) - len(dec)))
        return dec * scale


def estimate_lufs_mono(x: np.ndarray, sr: int) -> float:
    """Approximate ITU-R BS.1770 K-weighted integrated loudness (gated RMS) for mono signal."""
    nyq = sr * 0.5
    sos_hp = signal.butter(2, min(60.0, nyq * 0.2) / nyq, btype="highpass", output="sos")
    y = signal.sosfilt(sos_hp, x)

    # Mild high-shelf approximation (+4 dB above 1.5 kHz) matching K-weighting curve
    sos_shelf = signal.butter(1, min(1500.0, nyq * 0.85) / nyq, btype="highpass", output="sos")
    y = y + 0.58 * signal.sosfilt(sos_shelf, y)

    blk = max(1, int(round(sr * 0.1)))
    if len(y) < blk:
        ms = float(np.mean(y * y))
    else:
        n_blk = len(y) // blk
        blocks = y[: n_blk * blk].reshape(n_blk, blk)
        ms_blocks = np.mean(blocks * blocks, axis=1)
        gate_abs = 10.0 ** ((-70.0 + 0.691) / 10.0)
        valid = ms_blocks[ms_blocks > gate_abs]
        if len(valid) > 0:
            # Relative gate -10 LU below ungated average
            rel_gate = float(np.mean(valid)) * (10.0 ** (-10.0 / 10.0))
            rel_valid = valid[valid > rel_gate]
            ms = float(np.mean(rel_valid)) if len(rel_valid) > 0 else float(np.mean(valid))
        else:
            ms = float(np.mean(ms_blocks))
    return -0.691 + 10.0 * np.log10(max(ms, 1e-12))


def process_sfx(
    raw_mono: np.ndarray,
    src_sr: int,
    preset_name: str,
    variant_name: str,
    trim_db: float = -45.0,
    target_lufs: float = DEFAULT_TARGET_LUFS,
    peak_ceiling_db: float = DEFAULT_PEAK_CEIL_DB,
    profile_override: str | None = None,
) -> tuple[np.ndarray, dict[str, Any]]:
    preset = PRESETS[preset_name]
    var = VARIANTS[variant_name]
    profile = profile_override or str(var.get("profile", "roar"))
    sr = INTERNAL_SR
    orig_dur_ms = len(raw_mono) / src_sr * 1000.0

    # Work internally at 44,100 Hz
    x = resample_to_rate(raw_mono, src_sr, sr)

    # Leading trim (-45 dB)
    thr = 10.0 ** (trim_db / 20.0)
    nz = np.where(np.abs(x) >= thr)[0]
    start_idx = int(nz[0]) if len(nz) > 0 else 0
    lead_trim_ms = start_idx / sr * 1000.0
    end_nz = int(nz[-1]) + 1 if len(nz) > 0 else len(x)
    raw_trimmed_ms = (end_nz - start_idx) / sr * 1000.0

    nyq = sr * 0.5
    tempo_ratio = 1.0
    gaps_tightened = 0

    if profile == "crow":
        dry = x[start_idx:end_nz].copy()
        max_keep_ms = float(var.get("max_keep_ms", 1250.0))
        target_dry_ms = float(var.get("target_dry_ms", 1140.0))

        # Preserve full crow verbatim when <= 1.25s; otherwise tighten quiet dips + gentle WSOLA
        if (len(dry) / sr * 1000.0) > max_keep_ms:
            # Trim excess trailing decay below -28 dB (keep 25 ms cushion)
            tail_thr = 10.0 ** (-28.0 / 20.0)
            nz_t = np.where(np.abs(dry) >= tail_thr)[0]
            if len(nz_t) > 0:
                cushion = int(round(sr * 0.025))
                dry = dry[: min(len(dry), int(nz_t[-1]) + cushion)]

            # Tighten silent inter-syllable dips without altering pitch/timbre
            dry, gaps_tightened = tighten_internal_gaps(
                dry, sr, low_db=-26.0, min_gap_ms=70.0, keep_gap_ms=32.0, xfade_ms=12.0
            )

            cur_ms = len(dry) / sr * 1000.0
            if cur_ms > target_dry_ms:
                # Pitch-preserving time compression (capped at 1.38x so crow stays natural & crisp)
                tempo_ratio = min(1.38, cur_ms / target_dry_ms)
                dry = wsola_time_compress(dry, sr, ratio=tempo_ratio)

        # 6 ms fade-in anti-click
        fade_in_n = min(len(dry), int(round(sr * 0.006)))
        if fade_in_n > 1:
            dry[:fade_in_n] *= np.linspace(0.0, 1.0, fade_in_n, dtype=np.float64)

        dry_dur_ms = len(dry) / sr * 1000.0

        # Smooth closing sweep over final 250 ms: LPF 5,500 Hz -> 1,800 Hz + cosine/exp fade
        dry_swept = dynamic_lpf_closing_sweep(
            dry, sr, sweep_ms=250.0, start_hz=5500.0, end_hz=1800.0
        )

        # High-register retro synth glue (NO bass sawtooth!)
        synth_mix = float(preset["crow_synth_mix"])
        glue = build_crow_synth_glue(dry_swept, sr=sr, seed=int(var["seed"]))
        blended = dry_swept * (1.0 - synth_mix * 0.35) + glue * synth_mix

        # Arcade Vocal EQ: HP 300 Hz, +2.5 dB across 1.5-4.0 kHz, steep preset LPF (4.8-6.0 kHz)
        sos_hp = signal.butter(4, 300.0 / nyq, btype="highpass", output="sos")
        sig = signal.sosfiltfilt(sos_hp, blended)
        sig = peaking_eq_biquad(sig, sr, fc=2500.0, gain_db=2.5, q=0.72)
        sos_lp = signal.butter(
            4, min(float(preset["crow_eq_high_cut_hz"]), nyq * 0.92) / nyq, btype="lowpass", output="sos"
        )
        sig = signal.sosfiltfilt(sos_lp, sig)

        sig = arcade_compressor(sig, sr, threshold_db=-16.0, ratio=3.0)
        drive = float(preset["crow_drive"])
        peak_pre = max(float(np.abs(sig).max()), 1e-9)
        sig = np.tanh((sig / peak_pre) * drive) / np.tanh(drive)

        # Append 750 ms pad -> Multi-Tap Arcade Echo -> Warm PS1/SNES Reverb (decay 0.55s, wet 30%, LPF 3.4 kHz)
        pad_n = int(round(sr * 0.750))
        padded = np.concatenate([sig, np.zeros(pad_n, dtype=np.float64)])
        delayed = apply_multitap_delay(padded, sr, list(var["delay_taps"]))

        ir = make_retro_reverb_ir(sr, decay_s=0.55, lpf_hz=3400.0, seed=int(var["seed"]) + 50)
        reverb_wet = 0.30
        wet_tail = signal.fftconvolve(delayed, ir, mode="full")[: len(delayed)]
        sig_tail = delayed * (1.0 - reverb_wet * 0.38) + wet_tail * reverb_wet
        end_fade_ms = 100.0
    else:
        # Original dragon roar chain (100% preserved)
        dry = x[start_idx:].copy()
        dry = pitch_shift_by_resample(dry, float(var["pitch_semitones"]))
        max_dry_n = max(16, int(round(sr * (float(var["max_dry_ms"]) / 1000.0))))
        if len(dry) > max_dry_n:
            dry = dry[:max_dry_n]

        fade_in_n = min(len(dry), int(round(sr * 0.006)))
        if fade_in_n > 1:
            dry[:fade_in_n] *= np.linspace(0.0, 1.0, fade_in_n, dtype=np.float64)

        dry_dur_ms = len(dry) / sr * 1000.0

        # 2. Smooth closing sweep (last 320 ms): cosine/exp fade + LPF 5,000 Hz -> 1,400 Hz
        dry_swept = dynamic_lpf_closing_sweep(
            dry, sr, sweep_ms=DEFAULT_CLOSING_SWEEP_MS, start_hz=5000.0, end_hz=1400.0
        )

        # 3. Retro Synth Glue Layer + Arcade EQ + Compressor / Soft-Clip
        synth_mix = float(preset["synth_mix"])
        glue = build_retro_synth_glue(
            dry_swept,
            sr=sr,
            f0_start=float(var["synth_f0_start"]),
            f0_end=float(var["synth_f0_end"]),
            vibrato_hz=float(var["vibrato_hz"]),
            seed=int(var["seed"]),
        )
        blended = dry_swept * (1.0 - synth_mix * 0.45) + glue * synth_mix

        # Mid-range Arcade EQ: cut hard <160 Hz, boost +3 dB @ 2.0 kHz (1.2-3.0 kHz), steep preset LPF
        sos_hp = signal.butter(4, 160.0 / nyq, btype="highpass", output="sos")
        sig = signal.sosfiltfilt(sos_hp, blended)
        sig = peaking_eq_biquad(sig, sr, fc=2000.0, gain_db=3.0, q=0.9)
        sos_lp = signal.butter(4, min(float(preset["eq_high_cut_hz"]), nyq * 0.92) / nyq, btype="lowpass", output="sos")
        sig = signal.sosfiltfilt(sos_lp, sig)

        # Compressor + Soft-Clip for arcade presence over bit-style BGM
        sig = arcade_compressor(sig, sr)
        drive = float(preset["drive"])
        peak_pre = max(float(np.abs(sig).max()), 1e-9)
        sig = np.tanh((sig / peak_pre) * drive) / np.tanh(drive)

        # 4. Append 850 ms reverb/echo pad -> Multi-Tap Arcade Delay -> Lush Reverb (LPF 3.2 kHz)
        pad_n = int(round(sr * (DEFAULT_TAIL_PAD_MS / 1000.0)))
        padded = np.concatenate([sig, np.zeros(pad_n, dtype=np.float64)])
        delayed = apply_multitap_delay(padded, sr, list(var["delay_taps"]))

        ir = make_retro_reverb_ir(
            sr,
            decay_s=float(preset["reverb_decay_s"]),
            lpf_hz=3200.0,
            seed=int(var["seed"]) + 50,
        )
        reverb_wet = float(preset["reverb_wet"])
        wet_tail = signal.fftconvolve(delayed, ir, mode="full")[: len(delayed)]
        sig_tail = delayed * (1.0 - reverb_wet * 0.38) + wet_tail * reverb_wet
        end_fade_ms = DEFAULT_END_FADE_MS

    # 5. True Retro Degradation AFTER Echo/Reverb so the tail carries arcade grit!
    crush_sr = int(preset["crush_sr"])
    sig_crushed = zero_order_hold_crush(sig_tail, src_sr=sr, crush_sr=crush_sr)

    quant_mode = str(preset["quant_mode"])
    if quant_mode == "ima_adpcm":
        sig_q = ima_adpcm_roundtrip(sig_crushed, sr)
        quant_desc = "ima_adpcm_4b"
    else:
        bits = float(preset["quant_bits"])
        sig_q = mulaw_quantize(sig_crushed, bits=bits)
        quant_desc = f"mulaw_{bits}b"

    # Final ultra-soft fade-out at exact end -> guaranteed clean 0.0
    end_fade_n = min(len(sig_q), int(round(sr * (end_fade_ms / 1000.0))))
    if end_fade_n > 1:
        tf = np.linspace(0.0, 1.0, end_fade_n, dtype=np.float64)
        fade_curve = 0.5 * (1.0 + np.cos(np.pi * tf))
        fade_curve[-1] = 0.0
        sig_q[-end_fade_n:] *= fade_curve

    # Normalize loudness to -13.5 LUFS with strict peak ceiling -1.0 dBFS
    cur_lufs = estimate_lufs_mono(sig_q, sr)
    sig_out = sig_q * (10.0 ** ((target_lufs - cur_lufs) / 20.0))

    peak_lin = float(np.abs(sig_out).max())
    ceil_lin = 10.0 ** (peak_ceiling_db / 20.0)
    if peak_lin > ceil_lin:
        sig_out *= ceil_lin / peak_lin

    final_peak_db = 20.0 * np.log10(max(float(np.abs(sig_out).max()), 1e-12))
    final_lufs = estimate_lufs_mono(sig_out, sr)
    final_dur_ms = len(sig_out) / sr * 1000.0

    return sig_out, {
        "preset": preset_name,
        "variant": variant_name,
        "profile": profile,
        "orig_dur_ms": round(orig_dur_ms, 1),
        "lead_trim_ms": round(lead_trim_ms, 1),
        "raw_trimmed_ms": round(raw_trimmed_ms, 1),
        "gaps_tightened": gaps_tightened,
        "tempo_ratio": round(tempo_ratio, 3),
        "dry_dur_ms": round(dry_dur_ms, 1),
        "final_dur_ms": round(final_dur_ms, 1),
        "out_sr": sr,
        "crush_sr": crush_sr,
        "quant_desc": quant_desc,
        "synth_mix": synth_mix,
        "final_peak_db": round(final_peak_db, 2),
        "final_lufs": round(final_lufs, 2),
        "end_sample": round(float(sig_out[-1]), 6),
    }


def save_output(path: Path, mono: np.ndarray, sr: int) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    ext = path.suffix.lower()
    if ext == ".wav":
        write_wav_pcm16(path, mono, sr)
        return path
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg is None:
        wav_path = path.with_suffix(".wav")
        write_wav_pcm16(wav_path, mono, sr)
        print(f"[WARN] ffmpeg not found; wrote WAV instead: {wav_path}")
        return wav_path
    tmp_wav = path.with_suffix(".tmp.wav")
    write_wav_pcm16(tmp_wav, mono, sr)
    try:
        cmd = [ffmpeg, "-y", "-i", str(tmp_wav), "-ar", str(sr), "-ac", "1"]
        if ext == ".ogg":
            cmd += ["-c:a", "libvorbis", "-q:a", "5"]
        elif ext == ".mp3":
            cmd += ["-c:a", "libmp3lame", "-b:a", "112k"]
        cmd.append(str(path))
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(res.stderr)
    finally:
        if tmp_wav.exists():
            tmp_wav.unlink()
    return path


def resolve_raw_path(variant_name: str) -> Path:
    for cand in VARIANTS[variant_name]["raw_candidates"]:
        if cand.is_file():
            return cand
    searched = ", ".join(str(p) for p in VARIANTS[variant_name]["raw_candidates"])
    raise FileNotFoundError(f"Raw WAV for '{variant_name}' not found. Checked: {searched}")


def run_one(
    in_path: Path,
    out_path: Path,
    preset_name: str,
    variant_name: str,
    profile_override: str | None = None,
) -> dict[str, Any]:
    mono, src_sr, ch, bits = read_wav_mono(in_path)
    processed, stats = process_sfx(
        mono,
        src_sr=src_sr,
        preset_name=preset_name,
        variant_name=variant_name,
        profile_override=profile_override,
    )
    saved_path = save_output(out_path, processed, int(stats["out_sr"]))
    size_kb = saved_path.stat().st_size / 1024.0
    extra = (
        f", tempo={stats['tempo_ratio']:.2f}x, gaps={stats['gaps_tightened']}"
        if stats["profile"] == "crow"
        else ""
    )
    print(
        f"[{preset_name:11s}] {variant_name:10s} | {in_path.name} ({src_sr}Hz {ch}ch {bits}b) -> {saved_path.name} "
        f"({stats['crush_sr']}Hz ZOH->{stats['out_sr']}Hz, {stats['quant_desc']}, synth={int(stats['synth_mix']*100)}%{extra}, {size_kb:.1f} KB) | "
        f"orig={stats['orig_dur_ms']:.0f}ms trim={stats['raw_trimmed_ms']:.0f}ms dry={stats['dry_dur_ms']:.0f}ms -> total={stats['final_dur_ms']:.0f}ms | "
        f"peak={stats['final_peak_db']} dBFS, lufs~={stats['final_lufs']}, end={stats['end_sample']}"
    )
    return stats


def select_variants_for_target(target: str) -> list[str]:
    if target == "all":
        return list(VARIANTS.keys())
    return [name for name, cfg in VARIANTS.items() if cfg.get("target") == target]


def main() -> int:
    parser = argparse.ArgumentParser(description="Arcade 16/32-bit retro SFX converter (SNES / CPS2 / PS1).")
    parser.add_argument("--target", choices=["dragon", "dau", "all"], default="dragon", help="Character batch target (default: dragon)")
    parser.add_argument("--preset", choices=list(PRESETS.keys()), help="Preset name (snes_16bit, arcade_cps2, ps1_heavy)")
    parser.add_argument("--apply", action="store_true", help="Copy/write the selected preset directly into the game audio folder")
    parser.add_argument("--no-apply", action="store_true", help="Only generate previews without touching the game audio folder")
    parser.add_argument("--input", help="Optional single-file input WAV path")
    parser.add_argument("--output", help="Optional single-file output path (.wav/.ogg/.mp3)")
    parser.add_argument("--variant", choices=list(VARIANTS.keys()), default="roar_front", help="Variant profile for single-file mode")
    parser.add_argument("--profile", choices=["roar", "crow"], help="Optional DSP profile override for single-file mode")
    args = parser.parse_args()

    # Single-file reusable mode
    if args.input and args.output:
        preset_name = args.preset or "arcade_cps2"
        in_path = Path(args.input)
        if not in_path.is_file():
            print(f"ERROR: Input file not found: {in_path}", file=sys.stderr)
            return 1
        var_name = "crow" if args.profile == "crow" and args.variant == "roar_front" else args.variant
        run_one(in_path, Path(args.output), preset_name=preset_name, variant_name=var_name, profile_override=args.profile)
        return 0

    selected_variants = select_variants_for_target(args.target)

    # Quick switch mode: --preset <name> --apply
    if args.preset and args.apply:
        print(f"=== Applying preset '{args.preset}' ({PRESETS[args.preset]['label']}) for target='{args.target}' -> {GAME_AUDIO_DIR} ===")
        for var_name in selected_variants:
            var = VARIANTS[var_name]
            raw_path = resolve_raw_path(var_name)
            out_path = GAME_AUDIO_DIR / f"{var.get('game_name', var['base_name'])}.wav"
            run_one(raw_path, out_path, preset_name=args.preset, variant_name=var_name)
        return 0

    # Default / preview batch mode: generate previews + apply arcade_cps2 unless --no-apply
    selected_presets = [args.preset] if args.preset else list(PRESETS.keys())
    print(f"=== Generating previews for target='{args.target}' -> {PREVIEW_DIR} ===")
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    for preset_name in selected_presets:
        for var_name in selected_variants:
            var = VARIANTS[var_name]
            raw_path = resolve_raw_path(var_name)
            preview_path = PREVIEW_DIR / f"{var['base_name']}_{preset_name}.wav"
            run_one(raw_path, preview_path, preset_name=preset_name, variant_name=var_name)

    if not args.no_apply:
        default_apply = args.preset or "arcade_cps2"
        print(f"\n=== Applying default preset '{default_apply}' for target='{args.target}' -> {GAME_AUDIO_DIR} ===")
        for var_name in selected_variants:
            var = VARIANTS[var_name]
            src_preview = PREVIEW_DIR / f"{var['base_name']}_{default_apply}.wav"
            dst_game = GAME_AUDIO_DIR / f"{var.get('game_name', var['base_name'])}.wav"
            dst_game.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_preview, dst_game)
            print(f"  Copied {src_preview.name} -> {dst_game} ({dst_game.stat().st_size / 1024.0:.1f} KB)")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
