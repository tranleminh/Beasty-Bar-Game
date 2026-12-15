import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const GRID = 16;
const SCALE = 3;
const FRAME_SIZE = GRID * SCALE; // 48px -> 4 frames = 192x48px

// Bảng màu Tết mở rộng (16 màu đồng nhất cho toàn bộ nhân vật & VFX)
const PALETTE = {
  ".": [0, 0, 0, 0], // Trong suốt
  K: [36, 16, 11, 255], // #24100B Viền nâu đen ấm
  D: [68, 42, 34, 255], // #442A22 Nâu tối / bóng / sọc
  B: [130, 74, 38, 255], // #824A26 Nâu đậm (Trâu, Khỉ)
  N: [176, 88, 36, 255], // #B05824 Nâu đỏ (Ngựa)
  O: [224, 140, 56, 255], // #E08C38 Cam nâu / vàng đất (Mèo, Chó)
  F: [249, 115, 22, 255], // #F97316 Cam lửa (Hổ, lửa)
  R: [204, 28, 28, 255], // #CC1C1C Đỏ Tết (bờm, pháo, mặt nạ, mào)
  G: [251, 191, 36, 255], // #FBBF24 Vàng kim (Rồng, áo Nam Tào, búa)
  Y: [254, 240, 138, 255], // #FEF08A Vàng sáng (tia sét, sóng âm, bụng)
  W: [255, 251, 235, 255], // #FFFBEB Trắng kem (Dê, Gà, mắt, bụi)
  C: [238, 214, 184, 255], // #EED6B8 Kem đậm (mặt Khỉ, bụng)
  E: [16, 185, 129, 255], // #10B981 Xanh ngọc (Rắn, đuôi Gà)
  T: [15, 118, 110, 255], // #0F766E Xanh ngọc đậm (bóng Rắn)
  S: [56, 189, 248, 255], // #38BDF8 Xanh lam sáng (Bắc Đẩu, tia phép)
  P: [244, 114, 182, 255], // #F472B6 Hồng đào (Lợn, tai Chuột)
  H: [219, 39, 119, 255], // #DB2777 Hồng đậm (mõm Lợn)
  V: [124, 58, 237, 255], // #7C3AED Tím (áo/bóng Chuột)
  L: [148, 163, 184, 255], // #94A3B8 Xám bạc (thân Chuột, khói, đầu búa)
};

// Lớp vẽ pixel 16x16 nhỏ gọn, tránh hoàn toàn lỗi lệch số ký tự
class PixelGrid {
  constructor() {
    this.cells = Array.from({ length: GRID }, () => Array(GRID).fill("."));
  }
  px(x, y, ch) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix >= 0 && ix < GRID && iy >= 0 && iy < GRID) {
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
  flipHorizontal() {
    for (let y = 0; y < GRID; y++) {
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
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        if (snap[y][x] !== ".") continue;
        const touchesSolid = dirs.some(([dx, dy]) => {
          const nx = x + dx;
          const ny = y + dy;
          return (
            nx >= 0 && nx < GRID && ny >= 0 && ny < GRID && snap[ny][nx] !== "."
          );
        });
        if (touchesSolid) this.cells[y][x] = ch;
      }
    }
    return this;
  }
}

function make4Frames(drawFrameFn, { autoOutline = true, flipX = false } = {}) {
  return [0, 1, 2, 3].map((f) => {
    const g = new PixelGrid();
    drawFrameFn(g, f);
    if (autoOutline) g.outline("K");
    if (flipX) g.flipHorizontal();
    return g;
  });
}

// ============================================================================
// 12 CON GIÁP (Quay mặt sang TRÁI, chân neo baseline y=13..14 ở Idle 0-1)
// ============================================================================
const ANIMAL_SPRITES = {
  // 12: Thìn (Rồng vàng bờm đỏ, phun lửa)
  "12_apex": make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const act = f >= 2;
    const lift = f === 2 ? -1 : f === 3 ? -2 : 0;
    // Sừng & bờm đỏ
    g.px(4, 2 + bob + lift, "Y").px(7, 2 + bob + lift, "Y");
    g.rect(8, 3 + bob + lift, 3, 2, "R").px(10, 4 + bob + lift, "R");
    // Đầu rồng
    g.rect(2, 4 + bob + lift, 7, 3, "G");
    g.px(4, 5 + bob + lift, "W").px(3, 5 + bob + lift, "K");
    if (act) g.rect(2, 6 + lift, 3, 1, "R");
    // Thân & bụng vàng sáng
    g.rect(5, 7 + bob + lift, 7, 5, "G");
    g.rect(5, 8 + bob + lift, 3, 4, "Y");
    // Đuôi cong
    g.rect(12, 9 + bob + lift, 2, 2, "G").px(13, 7 + bob + lift, "R");
    // Chân (cố định khi idle)
    const fy = act ? 12 + lift : 12;
    g.rect(5, fy, 2, 2, "G").rect(10, fy, 2, 2, "G");
    // Phun lửa ở Action
    if (f === 2) g.px(1, 6 + lift, "Y").px(0, 6 + lift, "F");
    if (f === 3) {
      g.rect(0, 5 + lift, 2, 2, "F")
        .px(1, 6 + lift, "Y")
        .px(0, 4 + lift, "R");
    }
  }),

  // 11: Sửu (Trâu nâu đậm đô con, sừng cong rộng, húc tới trước)
  "11_charger": make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const dx = f === 2 ? -1 : f === 3 ? -2 : 0;
    // Sừng cong trắng vàng
    g.px(2 + dx, 3 + bob, "Y").px(3 + dx, 4 + bob, "W");
    g.px(8 + dx, 3 + bob, "Y").px(7 + dx, 4 + bob, "W");
    // Đầu & mõm có khuyên vàng
    g.rect(3 + dx, 5 + bob, 5, 4, "D");
    g.px(4 + dx, 6 + bob, "W").px(3 + dx, 8 + bob, "G");
    // Thân vạm vỡ
    g.rect(6 + dx, 6 + bob, 7, 6, "B");
    g.rect(6 + dx, 6 + bob, 4, 2, "D");
    // Đuôi
    g.px(13 + dx, 8 + bob, "D").px(14 + dx, 9 + bob, "D");
    // Chân
    g.rect(5 + dx, 12, 2, 2, "D").rect(10 + dx, 12, 2, 2, "D");
    // Tia húc & bụi chân khi Action
    if (f === 2) g.px(13, 13, "W").px(14, 12, "W");
    if (f === 3) {
      g.px(1, 5, "Y").px(0, 6, "W").rect(12, 12, 2, 2, "W").px(14, 11, "Y");
    }
  }),

  // 10: Dần (Hổ cam vằn nâu đen, vồ cào)
  "10_predator": make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const dx = f === 2 ? -1 : f === 3 ? -1 : 0;
    const dy = f === 3 ? -1 : 0;
    // Tai
    g.px(4 + dx, 3 + bob + dy, "F").px(7 + dx, 3 + bob + dy, "F");
    // Đầu cam + má trắng + mắt
    g.rect(3 + dx, 4 + bob + dy, 6, 4, "F");
    g.rect(3 + dx, 6 + bob + dy, 3, 2, "W");
    g.px(4 + dx, 5 + bob + dy, "W").px(6 + dx, 4 + bob + dy, "D");
    // Thân cam + vằn
    g.rect(6 + dx, 7 + bob + dy, 7, 5, "F");
    g.rect(6 + dx, 10 + bob + dy, 5, 2, "W");
    g.line(8 + dx, 7 + bob + dy, 8 + dx, 9 + bob + dy, "D");
    g.line(10 + dx, 7 + bob + dy, 10 + dx, 9 + bob + dy, "D");
    // Đuôi
    g.px(13 + dx, 8 + bob + dy, "F").px(14 + dx, 7 + bob + dy, "D");
    // Chân
    g.rect(5 + dx, 12 + dy, 2, 2, "F").rect(10 + dx, 12 + dy, 2, 2, "F");
    // Vết cào sáng ở Action
    if (f === 2) g.line(1, 5, 2, 8, "Y");
    if (f === 3) {
      g.line(0, 4, 2, 7, "W").line(0, 7, 2, 10, "Y").line(1, 9, 3, 12, "W");
    }
  }),

  // 09: Tị (Rắn xanh ngọc cuộn chữ S, vươn đầu lè lưỡi)
  "09_sorter": make4Frames((g, f) => {
    const sway = f === 1 ? 1 : 0;
    const act = f >= 2;
    const hx = act ? 2 : 3;
    const hy = f === 3 ? 3 : 4 + sway;
    // Đầu rắn xanh ngọc + đốm vàng
    g.rect(hx, hy, 5, 3, "E");
    g.px(hx + 1, hy + 1, "Y").px(hx + 3, hy, "G");
    // Lưỡi đỏ
    if (f === 1 || act) g.px(hx - 1, hy + 2, "R");
    if (f === 3) g.px(hx - 2, hy + 1, "R").px(hx - 2, hy + 3, "R");
    // Cổ & thân cuộn
    g.rect(6, hy + 2, 3, 4, "E").px(7, hy + 3, "T");
    g.rect(4, 10, 9, 4, "E");
    g.rect(5, 11, 7, 2, "Y");
    g.rect(4, 13, 9, 1, "T");
    // Đuôi nhỏ
    g.px(13, 11 + sway, "E").px(14, 10 + sway, "G");
    // Tia sáng sắp xếp khi Action
    if (f === 3) g.px(11, 4, "Y").px(13, 6, "S").px(12, 8, "Y");
  }),

  // 08: Mùi (Dê trắng kem, sừng cong vàng, bật nhảy)
  "08_stepper": make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const jumpY = f === 2 ? -2 : f === 3 ? -3 : 0;
    // Sừng cong
    g.px(5, 2 + bob + jumpY, "O")
      .px(6, 3 + bob + jumpY, "O")
      .px(7, 2 + bob + jumpY, "O");
    // Đầu trắng kem + râu dê
    g.rect(3, 4 + bob + jumpY, 5, 4, "W");
    g.px(4, 5 + bob + jumpY, "K")
      .px(3, 8 + bob + jumpY, "C")
      .px(4, 8 + bob + jumpY, "C");
    // Thân bông trắng
    g.rect(6, 7 + bob + jumpY, 7, 5, "W");
    g.rect(7, 8 + bob + jumpY, 5, 3, "C");
    g.px(13, 8 + bob + jumpY, "W");
    // Chân guốc nâu
    const fy = jumpY !== 0 ? 12 + jumpY : 12;
    g.rect(6, fy, 2, 2, "B").rect(10, fy, 2, 2, "B");
    // Bụi nhảy ở dưới đất khi Action
    if (f >= 2) g.px(6, 14, "Y").px(9, 14, "W").px(12, 14, "Y");
  }),

  // 07: Ngọ (Ngựa nâu đỏ bờm đen, tung vó / chặn đứng)
  "07_blocker": make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const act = f >= 2;
    // Bờm đen dựng
    g.rect(6, 3 + bob, 2, 5, "D");
    // Đầu dài + đốm trắng trán
    g.rect(2, 4 + bob, 5, 3, "N");
    g.px(2, 5 + bob, "W").px(4, 5 + bob, "K");
    g.px(5, 2 + bob, "N"); // Tai
    // Cổ & thân nâu đỏ
    g.rect(5, 7 + bob, 7, 5, "N");
    // Đuôi đen
    g.rect(12, 8 + bob, 2, 3, "D");
    // Chân (khi Action giơ chân trước lên phòng thủ)
    if (act) {
      g.rect(3, 10, 2, 2, "D").rect(10, 12, 2, 2, "D");
      // Hiệu ứng khiên/tia chặn màu vàng-lam trước mặt
      g.line(1, 4, 1, 11, f === 3 ? "Y" : "S");
      if (f === 3) g.px(0, 6, "W").px(0, 9, "W");
    } else {
      g.rect(5, 12, 2, 2, "D").rect(10, 12, 2, 2, "D");
    }
  }),

  // 06: Hợi (Lợn hồng đào tròn mập, cuộn tròn lăn đảo hàng)
  "06_reverser": make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    if (f === 3) {
      // Frame 4: Cuộn thành quả cầu hồng đang lăn
      g.rect(4, 5, 8, 8, "P");
      g.rect(5, 6, 6, 6, "H");
      g.rect(6, 7, 4, 4, "P");
      g.px(2, 7, "Y").px(2, 10, "W").px(13, 6, "W").px(13, 10, "Y");
      return;
    }
    const shift = f === 2 ? -1 : 0;
    // Tai hồng
    g.rect(4 + shift, 4 + bob, 2, 2, "H");
    // Thân tròn mập
    g.rect(3 + shift, 6 + bob, 10, 6, "P");
    g.rect(2 + shift, 8 + bob, 2, 2, "H"); // Mõm
    g.px(4 + shift, 7 + bob, "K"); // Mắt
    g.px(13 + shift, 8 + bob, "H"); // Đuôi xoắn
    // Chân nhỏ
    g.rect(4 + shift, 12, 2, 2, "H").rect(10 + shift, 12, 2, 2, "H");
    if (f === 2) g.px(1, 5, "Y").px(14, 5, "Y");
  }),

  // 05: Mão (Mèo cam nhạt/trắng, Action đeo mặt nạ Tết đỏ-vàng)
  "05_mimic": make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const act = f >= 2;
    // Tai mèo nhọn
    g.px(4, 3 + bob, "O").px(8, 3 + bob, "O");
    // Đầu mèo
    g.rect(3, 4 + bob, 6, 4, "O");
    g.rect(3, 6 + bob, 4, 2, "W");
    g.px(4, 5 + bob, "K").px(7, 5 + bob, "K");
    // Thân & đuôi cong dựng
    g.rect(5, 8 + bob, 6, 4, "O");
    g.rect(5, 9 + bob, 3, 3, "W");
    g.rect(11, 6 + bob, 2, 5, "O").px(12, 5 + bob, "W");
    // Chân
    g.rect(5, 12, 2, 2, "W").rect(9, 12, 2, 2, "W");
    // Action: Đeo mặt nạ Tết đỏ-vàng + tia phép xanh lam
    if (act) {
      g.rect(2, 4 + bob, 5, 4, "R");
      g.px(3, 5 + bob, "Y").px(5, 5 + bob, "Y");
      g.rect(3, 7 + bob, 3, 1, "G");
      if (f === 3) g.px(1, 3, "S").px(9, 2, "Y").px(1, 8, "S");
    }
  }),

  // 04: Thân (Khỉ nâu mặt kem đuôi dài, nhảy đại náo)
  "04_swarm": make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const jump = f === 3 ? -2 : f === 2 ? -1 : 0;
    // Tai tròn + đầu nâu + mặt kem
    g.px(3, 5 + bob + jump, "C").px(9, 5 + bob + jump, "C");
    g.rect(4, 3 + bob + jump, 5, 5, "B");
    g.rect(4, 5 + bob + jump, 4, 3, "C");
    g.px(5, 5 + bob + jump, "K");
    // Thân + bụng kem
    g.rect(5, 8 + bob + jump, 5, 4, "B");
    g.rect(5, 9 + bob + jump, 3, 3, "C");
    // Đuôi cong cao
    g.line(10, 10 + bob + jump, 13, 7 + bob + jump, "B");
    g.px(12, 6 + bob + jump, "B");
    // Tay giơ lên khi Action (cầm gậy đỏ vàng)
    if (f >= 2) {
      g.rect(3, 7 + jump, 2, 2, "B");
      g.line(2, 2 + jump, 2, 10 + jump, "R");
      g.px(2, 2 + jump, "G").px(2, 10 + jump, "G");
    }
    // Chân
    const fy = jump !== 0 ? 12 + jump : 12;
    g.rect(5, fy, 2, 2, "B").rect(8, fy, 2, 2, "B");
  }),

  // 03: Tuất (Chó vàng nâu vòng cổ đỏ, phóng nhảy vọt)
  "03_jumper": make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const jumpY = f === 2 ? -2 : f === 3 ? -3 : 0;
    const dx = f === 3 ? -1 : 0;
    // Đầu vàng + tai cụp nâu
    g.rect(3 + dx, 4 + bob + jumpY, 5, 4, "O");
    g.rect(6 + dx, 5 + bob + jumpY, 2, 3, "B"); // Tai cụp
    g.px(4 + dx, 5 + bob + jumpY, "K").px(2 + dx, 6 + bob + jumpY, "D"); // Mũi
    // Vòng cổ đỏ Tết + chuông vàng
    g.rect(4 + dx, 8 + bob + jumpY, 4, 1, "R").px(4 + dx, 9 + bob + jumpY, "Y");
    // Thân & đuôi vẫy
    g.rect(5 + dx, 9 + bob + jumpY, 7, 3, "O");
    g.px(12 + dx, (f === 1 ? 7 : 8) + jumpY, "O").px(
      13 + dx,
      (f === 1 ? 6 : 7) + jumpY,
      "W",
    );
    // Chân
    const fy = jumpY !== 0 ? 12 + jumpY : 12;
    g.rect(5 + dx, fy, 2, 2, "O").rect(10 + dx, fy, 2, 2, "O");
    // Vệt gió nhảy vọt
    if (f >= 2) g.line(12, 12, 14, 12, "W").line(11, 14, 14, 14, "Y");
  }),

  // 02: Dậu (Gà trống trắng mào đỏ đuôi xanh-đỏ, gáy vang sóng âm)
  "02_banisher": make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const act = f >= 2;
    // Mào đỏ rực
    g.rect(4, 2 + bob, 3, 2, "R");
    // Đầu trắng + mỏ vàng + yếm đỏ
    g.rect(4, 4 + bob, 4, 4, "W");
    g.px(5, 5 + bob, "K");
    g.px(3, 5 + bob, "G");
    if (act) g.px(2, 4 + bob, "G").px(2, 6 + bob, "G"); // Há mỏ gáy
    g.px(4, 7 + bob, "R");
    // Thân trắng + cánh vàng
    g.rect(5, 8 + bob, 6, 4, "W");
    g.rect(6, 9 + bob, 4, 2, "Y");
    // Đuôi lông cong xanh ngọc & đỏ
    g.rect(11, 6 + bob, 2, 4, "E")
      .px(13, 5 + bob, "R")
      .px(13, 7 + bob, "E");
    // Chân gà vàng
    g.rect(6, 12, 1, 2, "G").rect(9, 12, 1, 2, "G");
    // Sóng âm gáy vang ở Action
    if (f === 2) g.px(1, 5, "Y").px(0, 4, "W");
    if (f === 3) {
      g.line(1, 3, 1, 7, "Y").px(0, 2, "W").px(0, 5, "R").px(0, 8, "W");
    }
  }),

  // 01: Tí (Chuột xám tím tai hồng to, cầm & ném pháo tép đỏ)
  "01_disruptor": make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    // Tai tròn to có lòng hồng
    g.rect(5, 4 + bob, 3, 3, "L").px(6, 5 + bob, "P");
    // Đầu & thân chuột nhỏ gọn
    g.rect(3, 7 + bob, 5, 4, "L");
    g.px(4, 8 + bob, "K").px(2, 9 + bob, "P"); // Mắt & mũi hồng
    g.rect(6, 8 + bob, 5, 4, "V");
    g.rect(7, 9 + bob, 3, 3, "L");
    // Đuôi dài hồng
    g.line(11, 11 + bob, 14, 9 + bob, "P");
    // Chân
    g.rect(5, 12, 2, 2, "P").rect(9, 12, 2, 2, "P");
    // Action: Pháo tép đỏ + tia lửa nổ
    if (f === 2) {
      g.rect(2, 5, 2, 3, "R").px(2, 4, "Y");
    }
    if (f === 3) {
      g.rect(1, 4, 2, 3, "R");
      g.px(0, 3, "Y").px(2, 2, "F").px(0, 6, "F").px(3, 3, "W");
    }
  }),
};

// ============================================================================
// 3 NPC SÂN KHẤU (Nam Tào, Bắc Đẩu, Thiên Lôi)
// ============================================================================
const NPC_SPRITES = {
  // Nam Tào: Quay mặt sang TRÁI (đón hàng chờ), áo bào vàng, cầm sổ công đức đỏ phía trước
  npc_gate_left: make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const act = f >= 2;
    // Mũ quan cánh chuồn (ngọc vàng ở phía trước bên trái)
    g.rect(5, 2 + bob, 8, 1, "D")
      .rect(6, 1 + bob, 4, 2, "D")
      .px(6, 2 + bob, "G");
    // Mặt hướng trái + tóc gáy bên phải
    g.rect(5, 3 + bob, 5, 3, "C");
    g.rect(10, 3 + bob, 1, 3, "D");
    g.px(6, 4 + bob, "K").px(8, 4 + bob, "K");
    // Áo bào vàng kim + vạt đỏ lệch trái
    g.rect(5, 6 + bob, 8, 7, "G");
    g.rect(6, 6 + bob, 2, 7, "R");
    g.rect(6, 13, 6, 1, "D");
    // Sổ công đức đỏ đưa ra phía TRÁI (hướng về hàng chờ)
    if (act) {
      g.rect(2, 5, 3, 4, "R").px(3, 6, "Y");
      if (f === 3) g.px(1, 4, "Y").px(2, 3, "W").px(1, 8, "Y");
    } else {
      g.rect(3, 8 + bob, 2, 3, "R").px(3, 9 + bob, "Y");
    }
  }),

  // Bắc Đẩu: Quay mặt sang TRÁI (đón hàng chờ), áo bào xanh lam, vung bút lông phía trước
  npc_gate_right: make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const act = f >= 2;
    // Mũ quan cánh chuồn (ngọc xanh ở phía trước bên trái)
    g.rect(5, 2 + bob, 8, 1, "D")
      .rect(6, 1 + bob, 4, 2, "D")
      .px(6, 2 + bob, "S");
    // Mặt hướng trái + tóc gáy bên phải
    g.rect(5, 3 + bob, 5, 3, "C");
    g.rect(10, 3 + bob, 1, 3, "D");
    g.px(6, 4 + bob, "K").px(8, 4 + bob, "K");
    // Áo bào xanh lam + vạt xanh ngọc lệch trái
    g.rect(5, 6 + bob, 8, 7, "S");
    g.rect(6, 6 + bob, 2, 7, "E");
    g.rect(6, 13, 6, 1, "D");
    // Bút lông trắng đưa ra phía TRÁI (hướng về hàng chờ)
    if (act) {
      g.line(4, 4, 2, 9, "W").px(4, 3, "Y");
      if (f === 3) g.px(2, 2, "S").px(1, 4, "Y").px(1, 7, "S");
    } else {
      g.line(4, 7 + bob, 3, 11 + bob, "W").px(4, 7 + bob, "Y");
    }
  }),

  // Thiên Lôi: Giáp đỏ đen uy nghiêm, vung búa sấm sét
  npc_enforcer: make4Frames((g, f) => {
    const bob = f === 1 ? 1 : 0;
    const act = f >= 2;
    // Đầu giáp + mỏ nhọn vàng
    g.rect(5, 2 + bob, 6, 4, "R");
    g.px(4, 4 + bob, "G")
      .px(6, 4 + bob, "Y")
      .px(9, 4 + bob, "Y");
    // Thân giáp đỏ-đen
    g.rect(4, 6 + bob, 8, 6, "D");
    g.rect(5, 7 + bob, 6, 3, "R");
    g.rect(6, 8 + bob, 4, 1, "G");
    g.rect(5, 12, 2, 2, "D").rect(9, 12, 2, 2, "D");
    // Búa Thiên Lôi + tia sét vàng khi giáng búa
    if (f === 2) {
      // Giơ búa lên cao
      g.line(3, 2, 3, 8, "B");
      g.rect(1, 1, 5, 3, "L").px(3, 2, "Y");
    } else if (f === 3) {
      // Giáng búa xuống + sét đánh
      g.line(3, 6, 3, 12, "B");
      g.rect(1, 9, 4, 3, "L");
      g.line(2, 1, 1, 5, "Y")
        .line(1, 5, 3, 8, "Y")
        .px(0, 12, "S")
        .px(4, 13, "Y");
    } else {
      g.line(2, 6 + bob, 2, 12, "B");
      g.rect(1, 5 + bob, 3, 3, "L");
    }
  }),
};

// ============================================================================
// 4 HIỆU ỨNG VFX (192x48 px, 4 frame nối tiếp)
// ============================================================================
const VFX_SPRITES = {
  // Khói & tia lửa pháo nổ (Tí - 01_disruptor)
  vfx_firecracker: make4Frames(
    (g, f) => {
      if (f === 0) {
        g.rect(6, 6, 4, 4, "R").rect(7, 7, 2, 2, "Y");
      } else if (f === 1) {
        g.rect(5, 5, 6, 6, "F").rect(6, 6, 4, 4, "Y");
        g.px(3, 4, "R").px(12, 4, "R").px(4, 12, "R").px(12, 11, "R");
      } else if (f === 2) {
        g.rect(4, 4, 8, 8, "W").rect(6, 6, 4, 4, "L");
        g.px(2, 3, "Y").px(13, 3, "F").px(2, 13, "F").px(13, 13, "Y");
        g.px(8, 1, "R").px(8, 14, "R").px(1, 8, "R").px(14, 8, "R");
      } else {
        g.rect(3, 5, 4, 4, "L").rect(9, 4, 4, 4, "W").rect(6, 9, 5, 4, "L");
        g.px(2, 2, "Y").px(13, 12, "Y");
      }
    },
    { autoOutline: true },
  ),

  // Tia sét / bụi chạy (Sửu, Tuất, Mùi, Thiên Lôi)
  vfx_dust_spark: make4Frames(
    (g, f) => {
      const offset = f * 2;
      // Luồng bụi cuộn phía dưới
      g.rect(Math.max(1, 9 - offset), 10, 4, 3, "W");
      g.rect(Math.max(1, 11 - offset), 11, 3, 2, "C");
      // Tia sét vàng xẹt chéo phía trên
      if (f % 2 === 0) {
        g.line(10, 2, 6, 6, "Y").line(6, 6, 10, 7, "Y").line(10, 7, 5, 11, "S");
      } else {
        g.line(11, 3, 5, 6, "W").line(5, 6, 9, 8, "Y").line(9, 8, 4, 12, "Y");
      }
    },
    { autoOutline: true },
  ),

  // Dấu X bị chặn (Ngọ - 07_blocker)
  vfx_blocked: make4Frames(
    (g, f) => {
      const pad = f % 2 === 0 ? 3 : 4;
      const end = 15 - pad;
      g.line(pad, pad, end, end, "R");
      g.line(pad + 1, pad, end, end - 1, "R");
      g.line(pad, pad + 1, end - 1, end, "R");
      g.line(end, pad, pad, end, "R");
      g.line(end - 1, pad, pad, end - 1, "R");
      g.line(end, pad + 1, pad + 1, end, "R");
      // Tia lửa va chạm ở 4 góc
      if (f >= 1) {
        g.px(2, 8, "Y").px(13, 8, "Y").px(8, 2, "W").px(8, 13, "W");
      }
    },
    { autoOutline: true },
  ),

  // Khung mặt nạ Tết (Mão - 05_mimic)
  vfx_mask: make4Frames(
    (g, f) => {
      const dy = f === 1 || f === 3 ? -1 : 0;
      g.rect(4, 4 + dy, 8, 8, "R");
      g.rect(5, 5 + dy, 6, 6, "G");
      g.rect(5, 6 + dy, 6, 4, "R");
      // Hai mắt mặt nạ
      g.rect(5, 7 + dy, 2, 2, "Y").rect(9, 7 + dy, 2, 2, "Y");
      // Miệng cười Tết
      g.rect(6, 10 + dy, 4, 1, "W");
      // Tia phép chuyển hóa xung quanh
      const c = f % 2 === 0 ? "S" : "Y";
      g.px(2, 4, c).px(13, 4, c).px(2, 12, c).px(13, 12, c);
    },
    { autoOutline: true },
  ),
};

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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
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

function writeSpriteSheet(outPath, frames) {
  const width = FRAME_SIZE * frames.length;
  const height = FRAME_SIZE;
  const rgba = Buffer.alloc(width * height * 4, 0);

  for (let f = 0; f < frames.length; f++) {
    const cells = frames[f].cells;
    for (let gy = 0; gy < GRID; gy++) {
      for (let gx = 0; gx < GRID; gx++) {
        const ch = cells[gy][gx];
        const color = PALETTE[ch];
        if (!color)
          throw new Error(`Ký tự màu không hợp lệ "${ch}" tại ${outPath}`);
        for (let sy = 0; sy < SCALE; sy++) {
          for (let sx = 0; sx < SCALE; sx++) {
            const px = f * FRAME_SIZE + gx * SCALE + sx;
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
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, encodePng(width, height, rgba));
}

const baseDir = path.resolve("client/public/themes/tet_zodiac");
let count = 0;

for (const [id, frames] of Object.entries(ANIMAL_SPRITES)) {
  frames.forEach((f) => f.flipHorizontal());
  writeSpriteSheet(path.join(baseDir, "sprites", `${id}.png`), frames);
  count++;
}
for (const [id, frames] of Object.entries(NPC_SPRITES)) {
  if (id === "npc_enforcer") {
    frames.forEach((f) => f.flipHorizontal());
  }
  writeSpriteSheet(path.join(baseDir, "sprites", "npcs", `${id}.png`), frames);
  count++;
}
for (const [id, frames] of Object.entries(VFX_SPRITES)) {
  if (id === "vfx_dust_spark") {
    frames.forEach((f) => f.flipHorizontal());
  }
  writeSpriteSheet(path.join(baseDir, "vfx", `${id}.png`), frames);
  count++;
}

console.log(
  `Hoàn tất! Đã xuất ${count} file sprite sheet (192x48 px) vào ${baseDir}`,
);
