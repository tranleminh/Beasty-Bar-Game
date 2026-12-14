export const ANIMAL_ROLE_IDS = [
  "12_apex", // Thìn (Rồng)   | Sư tử
  "11_charger", // Sửu (Trâu)    | Hà mã
  "10_predator", // Dần (Hổ)      | Cá sấu
  "09_sorter", // Tị (Rắn)      | Rắn
  "08_stepper", // Mùi (Dê)      | Hươu cao cổ
  "07_blocker", // Ngọ (Ngựa)    | Ngựa vằn
  "06_reverser", // Hợi (Lợn)     | Hải cẩu
  "05_mimic", // Mão (Mèo)     | Tắc kè
  "04_swarm", // Thân (Khỉ)    | Khỉ
  "03_jumper", // Tuất (Chó)    | Kangaroo
  "02_banisher", // Dậu (Gà)      | Vẹt
  "01_disruptor", // Tí (Chuột)    | Chồn hôi
] as const;

export type AnimalRoleId = (typeof ANIMAL_ROLE_IDS)[number];

export const NPC_ROLE_IDS = [
  "npc_gate_left", // Nam Tào   | Bảo vệ trái
  "npc_gate_right", // Bắc Đẩu   | Bảo vệ phải
  "npc_enforcer", // Thiên Lôi | Bảo vệ cuối hàng
] as const;

export type NpcRoleId = (typeof NPC_ROLE_IDS)[number];

export interface AnimalRoleSpec {
  roleId: AnimalRoleId;
  rank: number; // Sức mạnh 1..12
  points: number; // Điểm phụ chuẩn Beasty Bar (2, 3 hoặc 4)
  isRecurring: boolean; // Có kích hoạt lại ở Pha 2 mỗi lượt không
  triggersOnPlayTurn: boolean; // Có kích hoạt ở lượt vừa đánh xuống không
  requiresTarget: boolean; // Có cần người chơi chọn mục tiêu/lựa chọn khi đánh không
}

export const ANIMAL_ROLE_SPECS: Record<AnimalRoleId, AnimalRoleSpec> = {
  "12_apex": {
    roleId: "12_apex",
    rank: 12,
    points: 2,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  },
  "11_charger": {
    roleId: "11_charger",
    rank: 11,
    points: 2,
    isRecurring: true,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  },
  "10_predator": {
    roleId: "10_predator",
    rank: 10,
    points: 2,
    isRecurring: true,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  },
  "09_sorter": {
    roleId: "09_sorter",
    rank: 9,
    points: 2,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  },
  "08_stepper": {
    roleId: "08_stepper",
    rank: 8,
    points: 3,
    isRecurring: true,
    triggersOnPlayTurn: false, // Luật gốc: không nhảy ở lượt vừa đánh xuống
    requiresTarget: false,
  },
  "07_blocker": {
    roleId: "07_blocker",
    rank: 7,
    points: 3,
    isRecurring: false,
    triggersOnPlayTurn: false, // Nội tại chặn Sửu (11) và Dần (10)
    requiresTarget: false,
  },
  "06_reverser": {
    roleId: "06_reverser",
    rank: 6,
    points: 3,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  },
  "05_mimic": {
    roleId: "05_mimic",
    rank: 5,
    points: 3,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: true,
  },
  "04_swarm": {
    roleId: "04_swarm",
    rank: 4,
    points: 4,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  },
  "03_jumper": {
    roleId: "03_jumper",
    rank: 3,
    points: 4,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: true,
  },
  "02_banisher": {
    roleId: "02_banisher",
    rank: 2,
    points: 4,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: true,
  },
  "01_disruptor": {
    roleId: "01_disruptor",
    rank: 1,
    points: 4,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  },
};
