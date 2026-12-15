import fs from "node:fs";
import path from "node:path";

const SAMPLE_RATE = 22050;

// Các bộ dao động sóng 8-bit cơ bản (Square, Triangle, Noise)
function squareWave(phase, duty = 0.5) {
  return phase % 1 < duty ? 1 : -1;
}

function triangleWave(phase) {
  const p = phase % 1;
  return p < 0.5 ? 4 * p - 1 : 3 - 4 * p;
}

// Bộ sinh nhiễu trắng cố định hạt giống để mỗi lần chạy ra âm thanh giống hệt nhau
function createNoise(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

function renderSamples(durationSec, fn) {
  const total = Math.floor(durationSec * SAMPLE_RATE);
  const samples = new Float32Array(total);
  fn(samples, total);
  return samples;
}

function mixNotes(notes, waveFn = squareWave, masterGain = 0.35) {
  const totalSec = Math.max(...notes.map((n) => n.start + n.dur)) + 0.04;
  return renderSamples(totalSec, (out) => {
    for (const note of notes) {
      const startIdx = Math.floor(note.start * SAMPLE_RATE);
      const len = Math.floor(note.dur * SAMPLE_RATE);
      let phase = 0;
      for (let i = 0; i < len && startIdx + i < out.length; i++) {
        const progress = i / len;
        const freq = note.freqEnd
          ? note.freq + (note.freqEnd - note.freq) * progress
          : note.freq;
        phase += freq / SAMPLE_RATE;
        // Envelope mượt nhanh: tránh tiếng "tách" ở đầu/cuối nốt
        const attack = Math.min(1, i / (SAMPLE_RATE * 0.008));
        const decay = Math.pow(1 - progress, note.decayPower ?? 1.4);
        const gain = (note.gain ?? 1) * masterGain * attack * decay;
        out[startIdx + i] += waveFn(phase, note.duty ?? 0.5) * gain;
      }
    }
  });
}

// ============================================================================
// 8 HIỆU ỨNG ÂM THANH 8-BIT
// ============================================================================
const SFX_BUILDERS = {
  // 1. Tiếng đặt bài xuống bàn (gọn, giòn)
  card_play: () => {
    const noise = createNoise(101);
    let phase = 0;
    return renderSamples(0.13, (out, total) => {
      for (let i = 0; i < total; i++) {
        const t = i / SAMPLE_RATE;
        const p = i / total;
        const freq = 220 + 260 * p;
        phase += freq / SAMPLE_RATE;
        const pop = triangleWave(phase) * Math.pow(1 - p, 2.2) * 0.45;
        const snap = t < 0.03 ? noise() * (1 - t / 0.03) * 0.28 : 0;
        out[i] = pop + snap;
      }
    });
  },

  // 2. Tiếng bước nhảy (Tuất / Mùi — quét tần số đi lên cổ điển)
  jump: () => {
    let phase = 0;
    return renderSamples(0.2, (out, total) => {
      for (let i = 0; i < total; i++) {
        const p = i / total;
        const freq = 260 + 580 * Math.pow(p, 0.85);
        phase += freq / SAMPLE_RATE;
        const env = Math.min(1, i / 120) * Math.pow(1 - p, 1.1);
        out[i] = squareWave(phase, 0.25) * env * 0.34;
      }
    });
  },

  // 3. Tiếng húc / va chạm (Sửu húc / Ngọ chặn / Hợi lăn)
  impact: () => {
    const noise = createNoise(303);
    let phase = 0;
    return renderSamples(0.24, (out, total) => {
      for (let i = 0; i < total; i++) {
        const p = i / total;
        const freq = 155 * Math.pow(0.32, p);
        phase += freq / SAMPLE_RATE;
        const thud = triangleWave(phase) * Math.pow(1 - p, 1.6) * 0.6;
        const crunch =
          (i % 3 === 0 ? noise() : noise() * 0.6) * Math.pow(1 - p, 2.5) * 0.35;
        out[i] = thud + crunch;
      }
    });
  },

  // 4. Tiếng pháo tép Tết nổ lách tách (Tí - 01_disruptor)
  firecracker: () => {
    const noise = createNoise(404);
    const bursts = [
      { start: 0.0, dur: 0.09, amp: 0.55 },
      { start: 0.08, dur: 0.08, amp: 0.45 },
      { start: 0.16, dur: 0.1, amp: 0.5 },
      { start: 0.25, dur: 0.22, amp: 0.72 }, // Quả cuối nổ to nhất
    ];
    let phase = 0;
    return renderSamples(0.5, (out, total) => {
      for (const b of bursts) {
        const sIdx = Math.floor(b.start * SAMPLE_RATE);
        const len = Math.floor(b.dur * SAMPLE_RATE);
        let heldNoise = 0;
        for (let i = 0; i < len && sIdx + i < total; i++) {
          const p = i / len;
          // Giảm tần số lấy mẫu nhiễu nhẹ để ra chất nổ 8-bit (NES noise channel)
          if (i % 4 === 0) heldNoise = noise();
          const env = Math.pow(1 - p, 2.2);
          phase += (140 * (1 - p * 0.6)) / SAMPLE_RATE;
          const boom = squareWave(phase, 0.5) * env * 0.18;
          out[sIdx + i] += heldNoise * env * b.amp + boom;
        }
      }
    });
  },

  // 5. Tiếng gà gáy / đuổi (Dậu - 02_banisher: mô phỏng nhịp 4 âm "ò - ó - o - o")
  rooster_banish: () =>
    mixNotes(
      [
        {
          start: 0.0,
          dur: 0.08,
          freq: 520,
          freqEnd: 680,
          duty: 0.25,
          gain: 0.9,
        },
        {
          start: 0.09,
          dur: 0.1,
          freq: 720,
          freqEnd: 940,
          duty: 0.25,
          gain: 1.0,
        },
        {
          start: 0.2,
          dur: 0.1,
          freq: 880,
          freqEnd: 740,
          duty: 0.25,
          gain: 0.9,
        },
        {
          start: 0.31,
          dur: 0.22,
          freq: 980,
          freqEnd: 560,
          duty: 0.3,
          gain: 1.0,
          decayPower: 1.2,
        },
      ],
      squareWave,
      0.32,
    ),

  // 6. Tiếng búa sấm Thiên Lôi bế con #5 xuống Hạ Giới (npc_enforcer)
  kick_thunder: () => {
    const noise = createNoise(606);
    let phase = 0;
    return renderSamples(0.44, (out, total) => {
      let held = 0;
      for (let i = 0; i < total; i++) {
        const p = i / total;
        if (i % 5 === 0) held = noise();
        const crack =
          p < 0.25 ? held * (1 - p / 0.25) * 0.55 : held * (1 - p) * 0.25;
        const dropFreq = 460 * Math.pow(0.18, p);
        phase += dropFreq / SAMPLE_RATE;
        const whoosh = squareWave(phase, 0.35) * Math.pow(1 - p, 1.3) * 0.28;
        out[i] = crack + whoosh;
      }
    });
  },

  // 7. Tiếng vào Cổng Nam Thiên Môn (hợp âm ngũ cung tươi sáng)
  enter_gate: () =>
    mixNotes(
      [
        { start: 0.0, dur: 0.12, freq: 523.25, duty: 0.5 }, // C5
        { start: 0.09, dur: 0.12, freq: 659.25, duty: 0.5 }, // E5
        { start: 0.18, dur: 0.12, freq: 783.99, duty: 0.5 }, // G5
        { start: 0.27, dur: 0.28, freq: 1046.5, duty: 0.25, decayPower: 1.1 }, // C6
      ],
      squareWave,
      0.32,
    ),

  // 8. Tiếng chiến thắng (Fanfare 8-bit không khí Tết)
  victory: () =>
    mixNotes(
      [
        { start: 0.0, dur: 0.11, freq: 523.25, duty: 0.25 }, // C5
        { start: 0.11, dur: 0.11, freq: 587.33, duty: 0.25 }, // D5
        { start: 0.22, dur: 0.11, freq: 659.25, duty: 0.25 }, // E5
        { start: 0.33, dur: 0.16, freq: 783.99, duty: 0.25 }, // G5
        { start: 0.5, dur: 0.12, freq: 659.25, duty: 0.25 }, // E5
        { start: 0.62, dur: 0.12, freq: 880.0, duty: 0.25 }, // A5
        { start: 0.74, dur: 0.42, freq: 1046.5, duty: 0.35, decayPower: 1.0 }, // C6
        // Nốt bè trầm chốt hợp âm cuối
        {
          start: 0.74,
          dur: 0.42,
          freq: 523.25,
          duty: 0.5,
          gain: 0.5,
          decayPower: 1.1,
        },
      ],
      squareWave,
      0.3,
    ),
};

// Lọc thông thấp nhẹ (~2600 Hz) làm tròn cạnh sóng vuông & nhiễu trắng cho đỡ chói tai
function softenLowPass(samples, cutoffHz = 2600) {
  const out = new Float32Array(samples.length);
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / SAMPLE_RATE;
  const alpha = dt / (rc + dt);
  let prev = 0;
  for (let i = 0; i < samples.length; i++) {
    prev = prev + alpha * (samples[i] - prev);
    out[i] = prev;
  }
  return out;
}

// ============================================================================
// BỘ MÃ HÓA WAV 16-BIT MONO THUẦN NODE.JS
// ============================================================================
function encodeWav(samples) {
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const dataSize = samples.length * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8, "ascii");

  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * numChannels * bytesPerSample, 28);
  buffer.writeUInt16LE(numChannels * bytesPerSample, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);

  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 30000), 44 + i * 2);
  }
  return buffer;
}

const outDir = path.resolve("client/public/themes/tet_zodiac/audio");
fs.mkdirSync(outDir, { recursive: true });

let count = 0;
for (const [id, builder] of Object.entries(SFX_BUILDERS)) {
  const wav = encodeWav(softenLowPass(builder(), 2600));
  const outPath = path.join(outDir, `${id}.wav`);
  fs.writeFileSync(outPath, wav);
  console.log(`Đã xuất ${id}.wav (${(wav.length / 1024).toFixed(1)} KB)`);
  count++;
}

console.log(`Hoàn tất! Đã tạo ${count} hiệu ứng âm thanh 8-bit tại: ${outDir}`);
