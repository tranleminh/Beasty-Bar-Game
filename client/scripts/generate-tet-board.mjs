import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const SCALE = 3; // Đồng bộ đúng mật độ pixel 3x với bộ sprite 48x48 (16x16 * 3)

const PALETTE = {
  ".": [0, 0, 0, 0], // Trong suốt
  K: [36, 16, 11, 255], // #24100B Viền nâu đen ấm
  Q: [122, 16, 16, 255], // #7A1010 Đỏ thẫm (nền trong lá bài / bóng cột)
  R: [204, 28, 28, 255], // #CC1C1C Đỏ son Tết
  F: [249, 115, 22, 255], // #F97316 Cam rực (ánh đèn lồng)
  O: [217, 119, 6, 255], // #D97706 Vàng cam (bóng mái ngói)
  G: [251, 191, 36, 255], // #FBBF24 Vàng kim
  Y: [254, 240, 138, 255], // #FEF08A Vàng sáng (ánh sáng cổng / hoa mai / sét)
  W: [255, 251, 235, 255], // #FFFBEB Trắng kem (mây sáng)
  C: [238, 214, 184, 255], // #EED6B8 Kem đậm (bóng mây ấm)
  L: [148, 163, 184, 255], // #94A3B8 Xám bạc (mây vực sâu)
  S: [56, 189, 248, 255], // #38BDF8 Xanh lam (ánh hào quang thiên đình / sét)
  E: [16, 185, 129, 255], // #10B981 Xanh ngọc (chấm trang trí cổ điển)
  V: [124, 58, 237, 255], // #7C3AED Tím xoáy (vực Hạ Giới)
  M: [76, 29, 149, 255], // #4C1D95 Tím đậm (bóng vực)
  U: [30, 27, 75, 255], // #1E1B4B Chàm tối (đáy vực)
  D: [68, 42, 34, 255], // #442A22 Nâu đậm (xà gỗ / chân cột)
};

class PixelCanvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.cells = Array.from({ length: h }, () => Array(w).fill("."));
  }
  px(x, y, ch) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix >= 0 && ix < this.w && iy >= 0 && iy < this.h) {
      this.cells[iy][ix] = ch;
    }
    return this;
  }
  rect(x, y, w, h, ch) {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        this.px(xx, yy, ch);
      }
    }
    return this;
  }
  line(x0, y0, x1, y1, ch) {
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    let sx = x0 < x1 ? 1 : -1;
    let sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0;
    let y = y0;
    while (true) {
      this.px(x, y, ch);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
    }
    return this;
  }
  cloudPuff(cx, cy, r, mainCh = "W", shadeCh = "C") {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r - 1; dx <= r + 1; dx++) {
        const dist = (dx * dx) / ((r + 1.1) * (r + 1.1)) + (dy * dy) / (r * r);
        if (dist <= 1) {
          this.px(cx + dx, cy + dy, dy >= r - 1 ? shadeCh : mainCh);
        }
      }
    }
    return this;
  }
  flipHorizontal() {
    for (let y = 0; y < this.h; y++) {
      this.cells[y].reverse();
    }
    return this;
  }
  outline(ch = "K") {
    const snap = this.cells.map((r) => [...r]);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (snap[y][x] !== ".") continue;
        const touches = dirs.some(([dx, dy]) => {
          const nx = x + dx;
          const ny = y + dy;
          return (
            nx >= 0 &&
            nx < this.w &&
            ny >= 0 &&
            ny < this.h &&
            snap[ny][nx] !== "."
          );
        });
        if (touches) this.cells[y][x] = ch;
      }
    }
    return this;
  }
}

// ============================================================================
// 1. CỔNG NAM THIÊN MÔN (48x32 -> 144x96 px)
// ============================================================================
function drawHeavenGate() {
  const g = new PixelCanvas(48, 32);

  // Hào quang dịu phía sau vòm cổng chính
  g.rect(17, 14, 14, 13, "S");
  g.rect(19, 15, 10, 12, "Y");
  g.rect(21, 17, 6, 10, "W");

  // Đỉnh châu trên nóc cổng
  g.rect(22, 1, 4, 2, "Y").px(23, 0, "W").px(24, 0, "W");

  // Mái ngói tầng trên (uốn cong 2 đầu)
  g.rect(14, 3, 20, 2, "G");
  g.rect(11, 5, 26, 2, "G");
  g.rect(12, 6, 24, 1, "O");
  g.px(10, 4, "Y").px(37, 4, "Y"); // Đầu đao cong
  g.px(9, 4, "G").px(38, 4, "G");
  // Sọc ngói tầng trên
  for (let x = 14; x <= 34; x += 4) {
    g.px(x, 4, "O").px(x, 5, "Y");
  }

  // Biển hoành phi "Nam Thiên Môn" ở giữa 2 tầng mái
  g.rect(16, 7, 16, 4, "Q");
  g.rect(17, 7, 14, 1, "G").rect(17, 10, 14, 1, "G");
  // 3 cụm nét chữ vàng cách điệu trên biển
  g.rect(19, 8, 2, 2, "Y").rect(23, 8, 2, 2, "Y").rect(27, 8, 2, 2, "Y");

  // Mái ngói tầng dưới (rộng ra 2 bên tam quan)
  g.rect(6, 10, 36, 2, "G");
  g.rect(4, 12, 40, 2, "G");
  g.rect(5, 13, 38, 1, "O");
  g.px(3, 11, "Y").px(44, 11, "Y");
  g.px(2, 10, "G").px(45, 10, "G");
  for (let x = 7; x <= 40; x += 4) {
    g.px(x, 11, "O").px(x, 12, "Y");
  }

  // Xà ngang đỏ dưới mái
  g.rect(7, 14, 34, 2, "R");
  g.rect(8, 15, 32, 1, "Q");
  g.rect(19, 14, 10, 1, "G");

  // 4 cột trụ đỏ son (đối xứng qua tâm 23.5)
  const pillarXs = [8, 15, 30, 37];
  for (const px of pillarXs) {
    g.rect(px, 15, 3, 12, "R");
    g.rect(px + 2, 15, 1, 12, "Q"); // Bóng cột
    g.rect(px, 16, 3, 1, "G"); // Đai vàng trên
    g.rect(px, 25, 3, 2, "D"); // Chân đế đá
  }

  // Hai đèn lồng đỏ treo 2 bên cánh cổng
  for (const lx of [5, 41]) {
    g.px(lx, 14, "G");
    g.rect(lx - 1, 15, 3, 3, "R");
    g.px(lx, 16, "Y");
    g.px(lx, 18, "G");
  }

  // Bậc thềm vàng chính giữa
  g.rect(14, 26, 20, 2, "G");
  g.rect(12, 28, 24, 2, "O");

  // Mây lành bồng bềnh dưới chân Cổng Thiên Đình
  g.cloudPuff(6, 28, 3, "W", "C");
  g.cloudPuff(12, 29, 3, "W", "C");
  g.cloudPuff(24, 30, 3, "W", "C");
  g.cloudPuff(36, 29, 3, "W", "C");
  g.cloudPuff(42, 28, 3, "W", "C");

  g.outline("K");
  return g;
}

// ============================================================================
// 2. CON ĐƯỜNG MÂY & ĐÈN LỒNG — 5 Ô HÀNG CHỜ (120x32 -> 360x96 px)
// ============================================================================
function drawQueuePath() {
  const g = new PixelCanvas(120, 32);

  // Dây treo đèn lồng uốn nhẹ ngang 5 khoang (mỗi khoang 24px)
  for (let i = 0; i < 5; i++) {
    const base = i * 24;
    // Dây võng vàng-nâu
    for (let dx = 0; dx < 24; dx++) {
      const sag = Math.round(Math.sin((dx / 23) * Math.PI) * 2.2);
      g.px(base + dx, 1 + sag, "G");
    }
    // Đèn lồng đỏ treo giữa từng khoang
    const cx = base + 12;
    g.px(cx, 4, "G");
    g.rect(cx - 2, 5, 5, 4, "R");
    g.rect(cx - 1, 6, 3, 2, "F");
    g.px(cx, 6, "Y");
    g.rect(cx - 1, 5, 3, 1, "G");
    g.rect(cx - 1, 9, 3, 1, "G");
    g.px(cx, 10, "R").px(cx, 11, "Y"); // Tua rua đèn lồng
  }

  // Hoa mai rơi lác đác giữa không trung tạo chiều sâu
  const petals = [
    [5, 13, "Y"],
    [22, 10, "G"],
    [45, 14, "Y"],
    [68, 11, "Y"],
    [94, 13, "G"],
    [114, 11, "Y"],
  ];
  for (const [x, y, ch] of petals) {
    g.px(x, y, ch);
  }

  // Dải mây trắng chạy dọc nâng đỡ toàn bộ 5 ô
  for (let cx = 4; cx < 118; cx += 9) {
    g.cloudPuff(cx, 28, 3, "W", "C");
  }
  g.rect(2, 24, 116, 4, "W");
  g.rect(2, 28, 116, 2, "C");

  // 5 bệ thảm đỏ viền vàng cho 5 ô hàng chờ
  for (let i = 0; i < 5; i++) {
    const x0 = i * 24 + 2;
    // Khung bệ vàng-đỏ
    g.rect(x0, 20, 20, 6, "G");
    g.rect(x0 + 1, 21, 18, 4, "R");
    g.rect(x0 + 2, 22, 16, 2, "Q");
    // Chấm vàng đánh dấu tâm đứng của nhân vật
    g.rect(x0 + 9, 22, 2, 2, "Y");

    // Mũi tên vàng nhỏ chỉ hướng sang PHẢI (về phía Cổng Nam Thiên Môn) giữa các ô
    if (i > 0) {
      const ax = i * 24 - 1;
      g.px(ax + 1, 22, "Y");
      g.px(ax, 21, "G").px(ax, 22, "Y").px(ax, 23, "G");
    }
  }

  g.outline("K");
  return g;
}

// ============================================================================
// 3. VỰC HẠ GIỚI (48x32 -> 144x96 px)
// ============================================================================
function drawBanishedAbyss() {
  const g = new PixelCanvas(48, 32);

  // Mép con đường mây đứt đoạn ở cạnh trái (nối tiếp từ ô thứ 5)
  g.rect(1, 20, 10, 5, "G");
  g.rect(1, 21, 8, 3, "R");
  g.cloudPuff(4, 26, 3, "W", "C");
  g.cloudPuff(9, 27, 2, "C", "L");

  // Đám mây giông tối phía trên vực
  g.cloudPuff(25, 6, 4, "M", "U");
  g.cloudPuff(33, 5, 4, "V", "M");
  g.cloudPuff(40, 7, 3, "M", "U");

  // Vòng xoáy Vực Hạ Giới (chàm -> tím đậm -> tím sáng)
  for (let y = 14; y <= 30; y++) {
    for (let x = 13; x <= 45; x++) {
      const nx = (x - 29) / 15.5;
      const ny = (y - 23) / 7.5;
      const d = nx * nx + ny * ny;
      if (d <= 0.18) {
        g.px(x, y, "K");
      } else if (d <= 0.45) {
        g.px(x, y, "U");
      } else if (d <= 0.75) {
        g.px(x, y, "M");
      } else if (d <= 1.0) {
        g.px(x, y, (x + y) % 3 === 0 ? "L" : "V");
      }
    }
  }

  // Vệt xoáy sáng bên trong vực
  g.line(18, 22, 23, 19, "L");
  g.line(35, 25, 41, 22, "L");
  g.line(23, 27, 32, 28, "V");

  // Tia sét vàng của Thiên Lôi đánh thẳng xuống miệng vực
  g.line(31, 3, 27, 9, "Y");
  g.line(27, 9, 32, 10, "W");
  g.line(32, 10, 26, 17, "Y");
  g.line(26, 17, 29, 21, "S");
  // Tia lửa quanh điểm sét đánh
  g.px(24, 16, "W").px(31, 15, "Y").px(25, 21, "Y").px(33, 19, "S");

  g.outline("K");
  g.flipHorizontal();
  return g;
}

// ============================================================================
// 4. LƯNG LÁ BÀI HỌA TIẾT TẾT (24x34 -> 72x102 px)
// ============================================================================
function drawCardBack() {
  const g = new PixelCanvas(24, 34);

  // Nền lá bài đỏ son viền ngoài vàng kim
  g.rect(1, 1, 22, 32, "R");
  g.rect(2, 2, 20, 30, "G");
  g.rect(3, 3, 18, 28, "Q");
  g.rect(4, 4, 16, 26, "R");

  // Hoa văn góc cổ điển đối xứng 4 góc (chữ Công / góc Tết)
  const corners = [
    [4, 4, 1, 1],
    [19, 4, -1, 1],
    [4, 29, 1, -1],
    [19, 29, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    g.px(cx, cy, "G");
    g.px(cx + sx, cy, "G").px(cx + 2 * sx, cy, "G");
    g.px(cx, cy + sy, "G").px(cx, cy + 2 * sy, "G");
    g.px(cx + 2 * sx, cy + sy, "Y").px(cx + sx, cy + 2 * sy, "Y");
  }

  // Viền chấm phụ trên & dưới
  g.rect(9, 5, 6, 1, "G");
  g.rect(9, 28, 6, 1, "G");
  g.px(11, 6, "Y").px(12, 6, "Y");
  g.px(11, 27, "Y").px(12, 27, "Y");

  // Hình thoi trung tâm màu đỏ thẫm viền vàng
  for (let dy = -7; dy <= 7; dy++) {
    const halfW = 7 - Math.abs(dy);
    for (let dx = -halfW; dx <= halfW; dx++) {
      const x1 = 11 + dx;
      const x2 = 12 + dx;
      const y = 16 + dy;
      const isEdge = Math.abs(dx) === halfW;
      const ch = isEdge ? "G" : "Q";
      if (dx <= 0) g.px(x1, y, ch);
      if (dx >= 0) g.px(x2, y, ch);
    }
  }
  // Nối tâm thoi cho đối xứng trục y = 16..17
  g.rect(10, 11, 4, 12, "Q");
  g.px(11, 9, "G").px(12, 9, "G");
  g.px(11, 24, "G").px(12, 24, "G");

  // Hoa mai vàng 5 cánh / Đồng xu phúc lộc ở giữa tâm
  g.rect(10, 15, 4, 4, "G");
  g.rect(11, 16, 2, 2, "R"); // Lỗ vuông đồng xu / nhụy đỏ
  // 4 cánh sáng tỏa ra
  g.rect(11, 13, 2, 2, "Y");
  g.rect(11, 19, 2, 2, "Y");
  g.rect(8, 16, 2, 2, "Y");
  g.rect(14, 16, 2, 2, "Y");
  // Chấm trắng điểm sáng
  g.px(11, 13, "W").px(8, 16, "W");

  g.outline("K");
  return g;
}

// ============================================================================
// BỘ MÃ HÓA PNG THUẦN NODE.JS (zlib)
// ============================================================================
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
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    const rowStart = y * (w * 4 + 1);
    raw[rowStart] = 0;
    rgbaBuf.copy(raw, rowStart + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", zlib.deflateSync(raw)),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function writeCanvasPng(outPath, canvas) {
  const width = canvas.w * SCALE;
  const height = canvas.h * SCALE;
  const rgba = Buffer.alloc(width * height * 4, 0);

  for (let gy = 0; gy < canvas.h; gy++) {
    for (let gx = 0; gx < canvas.w; gx++) {
      const ch = canvas.cells[gy][gx];
      const color = PALETTE[ch];
      if (!color)
        throw new Error(`Ký tự màu không hợp lệ "${ch}" tại ${outPath}`);
      for (let sy = 0; sy < SCALE; sy++) {
        for (let sx = 0; sx < SCALE; sx++) {
          const px = gx * SCALE + sx;
          const py = gy * SCALE + sy;
          const idx = (py * width + px) * 4;
          rgba[idx] = color[0];
          rgba[idx + 1] = color[1];
          rgba[idx + 2] = color[2];
          rgba[idx + 3] = color[3];
        }
      }
    }
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, encodePng(width, height, rgba));
  console.log(`Đã xuất ${path.basename(outPath)} (${width}x${height} px)`);
}

const outDir = path.resolve("client/public/themes/tet_zodiac/board");
writeCanvasPng(path.join(outDir, "gate_heaven.png"), drawHeavenGate());
writeCanvasPng(path.join(outDir, "queue_path.png"), drawQueuePath());
writeCanvasPng(path.join(outDir, "banished_abyss.png"), drawBanishedAbyss());
writeCanvasPng(path.join(outDir, "card_back.png"), drawCardBack());
console.log(`Hoàn tất xuất 4 asset bàn chơi tại: ${outDir}`);
