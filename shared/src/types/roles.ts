export const ANIMAL_ROLE_IDS = [
  "12_apex",
  "11_charger",
  "10_predator",
  "09_sorter",
  "08_stepper",
  "07_blocker",
  "06_reverser",
  "05_mimic",
  "04_swarm",
  "03_jumper",
  "02_banisher",
  "01_disruptor",
] as const;

export type AnimalRoleId = (typeof ANIMAL_ROLE_IDS)[number];

export const NPC_ROLE_IDS = [
  "npc_gate_left", // Guard left of goal zone
  "npc_gate_right", // Guard right of goal zone
  "npc_enforcer", // Enforcer at banished edge
] as const;

export type NpcRoleId = (typeof NPC_ROLE_IDS)[number];

export interface AnimalRoleDisplayKeys {
  name: `roles.${AnimalRoleId}.name`;
  shortName: `roles.${AnimalRoleId}.shortName`;
  abilityName: `roles.${AnimalRoleId}.abilityName`;
  shortDesc: `roles.${AnimalRoleId}.shortDesc`;
  detailDesc: `roles.${AnimalRoleId}.detailDesc`;
}

export interface AnimalRoleSpec {
  roleId: AnimalRoleId;
  codeName: string;
  rank: number; // Sức mạnh 1..12
  strength: number; // Alias chuẩn hóa của rank (1..12)
  points: number; // Điểm phụ chuẩn Beasty Bar (2, 3 hoặc 4)
  timing: "instant" | "recurring";
  isRecurring: boolean; // Có kích hoạt lại ở Pha 2 mỗi lượt không
  triggersOnPlayTurn: boolean; // Có kích hoạt ở lượt vừa đánh xuống không
  requiresTarget: boolean; // Có cần người chơi chọn mục tiêu/lựa chọn khi đánh không
  /** Nhóm khóa hiển thị tiêu chuẩn để tầng UI tra cứu trong theme */
  displayKeys: AnimalRoleDisplayKeys;
}

function makeRoleSpec(params: {
  roleId: AnimalRoleId;
  codeName: string;
  rank: number;
  points: number;
  isRecurring: boolean;
  triggersOnPlayTurn: boolean;
  requiresTarget: boolean;
}): AnimalRoleSpec {
  return {
    ...params,
    strength: params.rank,
    timing: params.isRecurring ? "recurring" : "instant",
    displayKeys: {
      name: `roles.${params.roleId}.name`,
      shortName: `roles.${params.roleId}.shortName`,
      abilityName: `roles.${params.roleId}.abilityName`,
      shortDesc: `roles.${params.roleId}.shortDesc`,
      detailDesc: `roles.${params.roleId}.detailDesc`,
    },
  };
}

export const ANIMAL_ROLE_SPECS: Record<AnimalRoleId, AnimalRoleSpec> = {
  "12_apex": makeRoleSpec({
    roleId: "12_apex",
    codeName: "role_12_apex",
    rank: 12,
    points: 2,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  }),
  "11_charger": makeRoleSpec({
    roleId: "11_charger",
    codeName: "role_11_charger",
    rank: 11,
    points: 2,
    isRecurring: true,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  }),
  "10_predator": makeRoleSpec({
    roleId: "10_predator",
    codeName: "role_10_predator",
    rank: 10,
    points: 2,
    isRecurring: true,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  }),
  "09_sorter": makeRoleSpec({
    roleId: "09_sorter",
    codeName: "role_09_sorter",
    rank: 9,
    points: 2,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  }),
  "08_stepper": makeRoleSpec({
    roleId: "08_stepper",
    codeName: "role_08_stepper",
    rank: 8,
    points: 3,
    isRecurring: true,
    triggersOnPlayTurn: true, // Kích hoạt ngay ở lượt vừa đánh xuống và lặp lại các lượt sau
    requiresTarget: false,
  }),
  "07_blocker": makeRoleSpec({
    roleId: "07_blocker",
    codeName: "role_07_blocker",
    rank: 7,
    points: 3,
    isRecurring: false,
    triggersOnPlayTurn: false, // Nội tại chặn rank 11 và rank 10
    requiresTarget: false,
  }),
  "06_reverser": makeRoleSpec({
    roleId: "06_reverser",
    codeName: "role_06_reverser",
    rank: 6,
    points: 3,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  }),
  "05_mimic": makeRoleSpec({
    roleId: "05_mimic",
    codeName: "role_05_mimic",
    rank: 5,
    points: 3,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: true,
  }),
  "04_swarm": makeRoleSpec({
    roleId: "04_swarm",
    codeName: "role_04_swarm",
    rank: 4,
    points: 4,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  }),
  "03_jumper": makeRoleSpec({
    roleId: "03_jumper",
    codeName: "role_03_jumper",
    rank: 3,
    points: 4,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: true,
  }),
  "02_banisher": makeRoleSpec({
    roleId: "02_banisher",
    codeName: "role_02_banisher",
    rank: 2,
    points: 4,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: true,
  }),
  "01_disruptor": makeRoleSpec({
    roleId: "01_disruptor",
    codeName: "role_01_disruptor",
    rank: 1,
    points: 4,
    isRecurring: false,
    triggersOnPlayTurn: true,
    requiresTarget: false,
  }),
};
