import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const FRAME_GRID = 16; // Lưới pixel 16x16 phóng chuẩn 3x -> 48x48 px/frame
const PIXEL_SCALE = 3;
const FRAME_SIZE = FRAME_GRID * PIXEL_SCALE; // 48

// Bảng màu Tết chuẩn (hex -> [R, G, B, A])
const PALETTE = {
  ".": [0, 0, 0, 0], // Trong suốt
  K: [36, 16, 11, 255], // #24100B Viền nâu đen ấm
  R: [200, 30, 30, 255], // #C81E1E Đỏ son (bờm/lửa)
  G: [251, 191, 36, 255], // #FBBF24 Vàng kim (thân Rồng)
  Y: [254, 240, 138, 255], // #FEF08A Vàng sáng (bụng/sừng/tia lửa)
  W: [255, 251, 235, 255], // #FFFBEB Trắng kem (mắt)
  F: [249, 115, 22, 255], // #F97316 Cam lửa (phun lửa)
};

// 4 frame: Idle 1, Idle 2 (chân giữ nguyên dòng 14-15), Action 1, Action 2
const FRAMES = [
  [
    "................",
    "....KK..KK......",
    "...KYK.KYK..KK..",
    "..KKKKKKKK.KRRK.",
    ".KGGGGGGGGKRRK..",
    "KGGWKGGGGGGKRK..",
    "KGGGGGGGGGGKK...",
    ".KKKKKKKKGGK.KK.",
    "....KRRKGGGK.KRK",
    "...KGGGYYYYGK.KK",
    "...KGGYYYYGGKKGK",
    "...KGGYYYYGGGGGK",
    "....KGGGGGGGGGKK",
    "....KKK...KKK...",
    "...KGGK..KGGK...",
    "...KKKK..KKKK...",
  ],
  [
    "................",
    "................",
    "....KK..KK......",
    "...KYK.KYK..KK..",
    "..KKKKKKKK.KRRK.",
    ".KGGGGGGGGKRRK..",
    "KGGWKGGGGGGKRK..",
    "KGGGGGGGGGGKK.KK",
    ".KKKKKKKKGGK.KRK",
    "....KRRKGGGK..KK",
    "...KGGGYYYYGKKGK",
    "...KGGYYYYGGGGGK",
    "...KGGYYYYGGGGGK",
    "....KGGGGGGGGGKK",
    "...KGGK..KGGK...",
    "...KKKK..KKKK...",
  ],
  [
    "....KK..KK......",
    "...KYK.KYK..KK..",
    "..KKKKKKKK.KRRK.",
    ".KGGGGGGGGKRRK..",
    "KGGWKGGGGGGKRK..",
    "KGGKKKKGGGGKK...",
    "FYK....KGGGK.KK.",
    ".KKKKKKKGGGK.KRK",
    "....KRRKGGGK..KK",
    "...KGGGYYYYGKKGK",
    "...KGGYYYYGGGGGK",
    "....KGGGGGGGGGKK",
    "....KKK...KKK...",
    "...KGGK..KGGK...",
    "...KKKK..KKKK...",
    "................",
  ],
  [
    "...KYK.KYK..KK..",
    "..KKKKKKKK.KRRK.",
    ".KGGGGGGGGKRRK..",
    "KGGWKGGGGGGKRK..",
    "YFKGGGGGGGGKK...",
    "RFYK...KGGGK.KK.",
    "FYKKKKKKGGGK.KRK",
    "....KRRKGGGK..KK",
    "...KGGGYYYYGKKGK",
    "...KGGYYYYGGGGGK",
    "....KGGGGGGGGGKK",
    "...KGGK..KGGK...",
    "...KKKK..KKKK...",
    "................",
    "................",
    "................",
  ],
];

// Kiểm tra chặt kích thước 16x16 của từng frame
for (const [fIdx, frame] of FRAMES.entries()) {
  if (frame.length !== FRAME_GRID) {
    throw new Error(`Frame ${fIdx} phải có đúng ${FRAME_GRID} dòng`);
  }
  for (const [rIdx, row] of frame.entries()) {
    if (row.length !== FRAME_GRID) {
      throw new Error(
        `Frame ${fIdx} dòng ${rIdx} có ${row.length} ký tự (cần ${FRAME_GRID})`,
      );
    }
  }
}

const width = FRAME_SIZE * FRAMES.length; // 192
const height = FRAME_SIZE; // 48
const rgba = Buffer.alloc(width * height * 4, 0);

for (let f = 0; f < FRAMES.length; f++) {
  const frame = FRAMES[f];
  for (let gy = 0; gy < FRAME_GRID; gy++) {
    for (let gx = 0; gx < FRAME_GRID; gx++) {
      const ch = frame[gy][gx];
      const color = PALETTE[ch];
      if (!color) throw new Error(`Ký tự màu không hợp lệ: ${ch}`);

      for (let sy = 0; sy < PIXEL_SCALE; sy++) {
        for (let sx = 0; sx < PIXEL_SCALE; sx++) {
          const px = f * FRAME_SIZE + gx * PIXEL_SCALE + sx;
          const py = gy * PIXEL_SCALE + sy;
          const idx = (py * width + px) * 4;
          rgba[idx] = color[0];
          rgba[idx + 1] = color[1];
          rgba[idx + 2] = color[2];
          rgba[idx + 3] = color[3];
        }
      }
    }
  }
}

// Bộ mã hóa PNG thuần (dùng zlib có sẵn của Node.js)
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(w, h, rgbaBuf) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    const rowStart = y * (w * 4 + 1);
    raw[rowStart] = 0; // filter: None
    rgbaBuf.copy(raw, rowStart + 1, y * w * 4, (y + 1) * w * 4);
  }

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

const outPath = path.resolve(
  "client/public/themes/tet_zodiac/sprites/12_apex.png",
);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, encodePng(width, height, rgba));
console.log(`Đã tạo sprite sheet mẫu ${width}x${height} px tại: ${outPath}`);
