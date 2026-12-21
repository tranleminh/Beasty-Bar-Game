import type { AnimalRoleId } from "@game/shared";

export type TimingSymbol = "instant" | "recurring" | "passive";

export type GlyphToken =
  | "arrow"
  | "banish" // ❌ Đuổi khỏi hàng
  | "top2_strong" // 2 bậc sức mạnh cao nhất (Tí)
  | "target" // 🎯 Chọn mục tiêu
  | "jump_1_2" // ⬆1-2 Nhảy vượt 1–2 ô (Tuất)
  | "monkey" // 🐵 Khỉ (Thân)
  | "monkey_pair" // 🐵×2 Có Thân khác
  | "ox_tiger" // 🐂🐯 Sửu & Dần
  | "rank_1" // #1 Đầu hàng
  | "copy" // 🎭 Copy chiêu (Mão)
  | "reverse" // ⇄ Đảo ngược hàng (Hợi)
  | "shield" // 🛡️ Miễn nhiễm (Ngọ)
  | "jump_1" // ⬆1 Vượt 1 ô (Mùi)
  | "lt_8" // <8 Yếu hơn 8
  | "sort_desc" // 📶 Xếp giảm dần (Tị)
  | "weaker_front" // <⚡ Thú yếu hơn phía trước
  | "stop_horse" // 🚫🐴 Trừ Ngọ
  | "dragon_dup"; // 🐉×2 Trùng Thìn

export interface SkillClause {
  tokens: GlyphToken[];
  /** Phiên bản rút gọn (nếu cần) cho lõi thẻ hẹp trên Mobile */
  compactTokens?: GlyphToken[];
}

export interface RoleSymbolSpec {
  timing: TimingSymbol;
  /** Tối đa 2–3 cụm hành động ngắn, phân tách bằng vạch đứng | */
  clauses: SkillClause[];
}

export const ROLE_SKILL_SYMBOLS: Record<AnimalRoleId, RoleSymbolSpec> = {
  "01_disruptor": {
    timing: "instant",
    clauses: [
      {
        tokens: ["top2_strong", "arrow", "banish"],
        compactTokens: ["top2_strong", "banish"],
      },
    ],
  },
  "02_banisher": {
    timing: "instant",
    clauses: [
      {
        tokens: ["target", "arrow", "banish"],
        compactTokens: ["target", "banish"],
      },
    ],
  },
  "03_jumper": {
    timing: "instant",
    clauses: [{ tokens: ["target", "jump_1_2"] }],
  },
  "04_swarm": {
    timing: "instant",
    clauses: [
      {
        tokens: ["monkey_pair", "arrow", "banish"],
        compactTokens: ["monkey_pair", "banish"],
      },
      {
        tokens: ["arrow", "rank_1"],
        compactTokens: ["rank_1"],
      },
    ],
  },
  "05_mimic": {
    timing: "instant",
    clauses: [{ tokens: ["target", "copy"] }],
  },
  "06_reverser": {
    timing: "instant",
    clauses: [{ tokens: ["reverse"] }],
  },
  "07_blocker": {
    timing: "passive",
    clauses: [{ tokens: ["shield", "ox_tiger"] }],
  },
  "08_stepper": {
    timing: "recurring",
    clauses: [
      {
        tokens: ["lt_8", "arrow", "jump_1"],
        compactTokens: ["lt_8", "jump_1"],
      },
    ],
  },
  "09_sorter": {
    timing: "instant",
    clauses: [{ tokens: ["sort_desc"] }],
  },
  "10_predator": {
    timing: "recurring",
    clauses: [
      {
        tokens: ["weaker_front", "arrow", "banish"],
        compactTokens: ["weaker_front", "banish"],
      },
      { tokens: ["stop_horse"] },
    ],
  },
  "11_charger": {
    timing: "recurring",
    clauses: [
      {
        tokens: ["weaker_front", "arrow", "jump_1"],
        compactTokens: ["weaker_front", "jump_1"],
      },
      { tokens: ["stop_horse"] },
    ],
  },
  "12_apex": {
    timing: "instant",
    clauses: [
      {
        tokens: ["monkey", "arrow", "banish"],
        compactTokens: ["monkey", "banish"],
      },
      {
        tokens: ["arrow", "rank_1"],
        compactTokens: ["rank_1"],
      },
      {
        tokens: ["dragon_dup", "arrow", "banish"],
        compactTokens: ["dragon_dup", "banish"],
      },
    ],
  },
};
