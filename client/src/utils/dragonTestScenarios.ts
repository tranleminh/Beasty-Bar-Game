import {
  calculateScores,
  type AnimalRoleId,
  type CardInstance,
  type GameState,
  type PlayerId,
} from "@game/shared";

export type DragonScenarioId =
  | "dragon_move"
  | "dragon_dash"
  | "dragon_vs_monkey"
  | "dragon_vs_dragon"
  | "dragon_flee_effect"
  | "dragon_flee_full";

export interface DragonScenarioMeta {
  id: DragonScenarioId;
  shortLabel: string;
  title: string;
  hint: string;
}

export const DRAGON_SCENARIOS: readonly DragonScenarioMeta[] = [
  {
    id: "dragon_move",
    shortLabel: "1. Move",
    title: "1. Dragon Move (Tiến & Lùi)",
    hint: "Lượt 1 (P1): Đánh Thìn (move từ Spawn Box → dash #1). Lượt 2 (P2): Đánh Tuất chọn nhảy qua 1 con để ép Thìn flip → move lùi → flip lại.",
  },
  {
    id: "dragon_dash",
    shortLabel: "2. Dash",
    title: "2. Dragon Dash (Không có Khỉ)",
    hint: "Đánh Thìn: Spawn Box (opacity 0 → 1) → move vào #5 → dash thẳng lên #1 (hoa đào tóc/lưng/đuôi), thú khác flip move lùi 1 ô.",
  },
  {
    id: "dragon_vs_monkey",
    shortLabel: "3. vs Khỉ",
    title: "3. Dragon vs Monkey (Roar Front + Dash)",
    hint: "Đánh Thìn: move vào #5 → roar_front (13f) → frame 4–5 Khỉ đồng loạt flip flee vào Spawn Box → Thìn dash lên #1.",
  },
  {
    id: "dragon_vs_dragon",
    shortLabel: "4. vs Rồng",
    title: "4. Dragon vs Dragon (Roar Rear + Flee)",
    hint: "Đánh Thìn 2: tiến ra khỏi Spawn Box → Thìn 1 phát roar_rear (13f) → nhịp gầm Thìn 2 khựng tại chỗ, flip flee về Spawn Box.",
  },
  {
    id: "dragon_flee_effect",
    shortLabel: "5. Bị đuổi",
    title: "5. Dragon Flee (Effect đuổi)",
    hint: "Đánh Gà (chọn Thìn) hoặc Chuột (pháo tép) → Thìn flip quay lưng → chạy flee vào Spawn Box (fade 1 → 0).",
  },
  {
    id: "dragon_flee_full",
    shortLabel: "6. Full #5",
    title: "6. Dragon Flee (Đứng #5 khi Full)",
    hint: "Đánh Tuất → chọn nhảy qua 1 con (đẩy Thìn xuống #5) → hàng đủ 5/5 → Thìn flee vào Spawn Box (fade 1 → 0).",
  },
];

function makeTestCard(
  nonce: number,
  tag: string,
  ownerId: PlayerId,
  roleId: AnimalRoleId,
  playedOnTurn: number | null,
): CardInstance {
  return {
    id: `dragon-test-${nonce}-${tag}-${ownerId}-${roleId}`,
    ownerId,
    roleId,
    playedOnTurn,
  };
}

export function createDragonScenarioState(
  scenarioId: DragonScenarioId,
  nonce = Date.now(),
): GameState {
  const mk = (tag: string, owner: PlayerId, role: AnimalRoleId, turn: number | null = null) =>
    makeTestCard(nonce, tag, owner, role, turn);

  let queue: CardInstance[] = [];
  let p1Hand: CardInstance[] = [];
  let p2Hand: CardInstance[] = [];

  switch (scenarioId) {
    case "dragon_move":
      queue = [mk("q0", "p2", "07_blocker", 1)];
      p1Hand = [
        mk("h0", "p1", "12_apex"),
        mk("h1", "p1", "03_jumper"),
        mk("h2", "p1", "09_sorter"),
        mk("h3", "p1", "06_reverser"),
      ];
      p2Hand = [
        mk("p2h0", "p2", "03_jumper"),
        mk("p2h1", "p2", "09_sorter"),
        mk("p2h2", "p2", "11_charger"),
        mk("p2h3", "p2", "06_reverser"),
      ];
      break;

    case "dragon_dash":
      queue = [
        mk("q0", "p2", "07_blocker", 1),
        mk("q1", "p2", "02_banisher", 2),
      ];
      p1Hand = [
        mk("h0", "p1", "12_apex"),
        mk("h1", "p1", "07_blocker"),
        mk("h2", "p1", "08_stepper"),
        mk("h3", "p1", "11_charger"),
      ];
      p2Hand = [
        mk("p2h0", "p2", "08_stepper"),
        mk("p2h1", "p2", "07_blocker"),
        mk("p2h2", "p2", "03_jumper"),
        mk("p2h3", "p2", "06_reverser"),
      ];
      break;

    case "dragon_vs_monkey":
      queue = [
        mk("q0", "p2", "07_blocker", 1),
        mk("q1", "p2", "04_swarm", 2),
        mk("q2", "p2", "04_swarm", 3),
      ];
      p1Hand = [
        mk("h0", "p1", "12_apex"),
        mk("h1", "p1", "07_blocker"),
        mk("h2", "p1", "08_stepper"),
        mk("h3", "p1", "11_charger"),
      ];
      p2Hand = [
        mk("p2h0", "p2", "08_stepper"),
        mk("p2h1", "p2", "07_blocker"),
        mk("p2h2", "p2", "03_jumper"),
        mk("p2h3", "p2", "06_reverser"),
      ];
      break;

    case "dragon_vs_dragon":
      queue = [
        mk("q0", "p2", "12_apex", 1),
        mk("q1", "p2", "07_blocker", 2),
      ];
      p1Hand = [
        mk("h0", "p1", "12_apex"),
        mk("h1", "p1", "07_blocker"),
        mk("h2", "p1", "08_stepper"),
        mk("h3", "p1", "11_charger"),
      ];
      p2Hand = [
        mk("p2h0", "p2", "08_stepper"),
        mk("p2h1", "p2", "07_blocker"),
        mk("p2h2", "p2", "03_jumper"),
        mk("p2h3", "p2", "06_reverser"),
      ];
      break;

    case "dragon_flee_effect":
      queue = [
        mk("q0", "p2", "12_apex", 1),
        mk("q1", "p2", "07_blocker", 2),
      ];
      p1Hand = [
        mk("h0", "p1", "02_banisher"),
        mk("h1", "p1", "01_disruptor"),
        mk("h2", "p1", "07_blocker"),
        mk("h3", "p1", "08_stepper"),
      ];
      p2Hand = [
        mk("p2h0", "p2", "08_stepper"),
        mk("p2h1", "p2", "07_blocker"),
        mk("p2h2", "p2", "03_jumper"),
        mk("p2h3", "p2", "06_reverser"),
      ];
      break;

    case "dragon_flee_full":
      queue = [
        mk("q0", "p2", "07_blocker", 1),
        mk("q1", "p2", "10_predator", 2),
        mk("q2", "p2", "11_charger", 3),
        mk("q3", "p2", "12_apex", 4),
      ];
      p1Hand = [
        mk("h0", "p1", "03_jumper"),
        mk("h1", "p1", "07_blocker"),
        mk("h2", "p1", "08_stepper"),
        mk("h3", "p1", "02_banisher"),
      ];
      p2Hand = [
        mk("p2h0", "p2", "08_stepper"),
        mk("p2h1", "p2", "07_blocker"),
        mk("p2h2", "p2", "03_jumper"),
        mk("p2h3", "p2", "06_reverser"),
      ];
      break;
  }

  return {
    gameId: `local-dragon-${scenarioId}-${nonce}`,
    status: "playing",
    playerOrder: ["p1", "p2"],
    currentTurn: "p1",
    turnNumber: 1,
    players: {
      p1: {
        id: "p1",
        name: "Người chơi 1",
        deck: [mk("d1", "p1", "08_stepper"), mk("d2", "p1", "07_blocker")],
        hand: p1Hand,
      },
      p2: {
        id: "p2",
        name: "Người chơi 2",
        deck: [mk("p2d1", "p2", "08_stepper"), mk("p2d2", "p2", "07_blocker")],
        hand: p2Hand,
      },
    },
    queue,
    gateZone: [],
    banishedZone: [],
    stageReversed: false,
    scores: calculateScores([], ["p1", "p2"]),
    winner: null,
    winners: [],
  };
}
