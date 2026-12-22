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
  | "dragon_vs_monkey_all"
  | "dragon_vs_dragon_with_others"
  | "dragon_vs_dragon_alone"
  | "dragon_vs_dragon_with_monkey"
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
    title: "1. Dragon Move (Hàng trống & Đẩy lùi)",
    hint: "Hàng trống 0/5 — Lượt 1 (P1): Đánh Thìn chỉ MOVE thẳng lên #1 (không dash). Lượt 2 (P2): Đánh Tuất chọn nhảy qua 1 con để ép Thìn flip → move lùi → flip lại.",
  },
  {
    id: "dragon_dash",
    shortLabel: "2. Dash",
    title: "2. Dragon Dash (Bắt đầu sau thú cuối)",
    hint: "Hàng có #1 Ngọ, #2 Dậu — Đánh Thìn: move từ Spawn Box thẳng tới #3 rồi mới DASH lên #1 (Ngọ & Dậu flip move lùi).",
  },
  {
    id: "dragon_vs_monkey",
    shortLabel: "3a. vs Khỉ+",
    title: "3a. Dragon vs Monkey (Còn thú thường)",
    hint: "Hàng có #1 Khỉ, #2 Ngọ — Đánh Thìn vào #5 roar_front đuổi Khỉ → Ngọ dồn lên #1 → Thìn move từ #5 lên #2 rồi DASH lên #1.",
  },
  {
    id: "dragon_vs_monkey_all",
    shortLabel: "3b. Toàn Khỉ",
    title: "3b. Dragon vs Monkey (Toàn Khỉ → Không Dash)",
    hint: "Hàng chỉ có #1–#2 Khỉ — Đánh Thìn vào #5 roar_front đuổi sạch Khỉ → hàng trống → Thìn chỉ MOVE từ #5 lên #1 (KHÔNG dash).",
  },
  {
    id: "dragon_vs_dragon_with_others",
    shortLabel: "4a. Rồng+Thú",
    title: "4a. Dragon vs Dragon (Có thú sau lưng Thìn 1)",
    hint: "Hàng #1 Thìn 1, #2 Ngọ, #3 Sửu — Đánh Thìn 2 move tới #4 → dash chen #2 (đẩy tạm Ngọ & Sửu sang #3–#4) → Thìn 1 roar_rear → Thìn 2 flee → Ngọ & Sửu move về #2–#3.",
  },
  {
    id: "dragon_vs_dragon_alone",
    shortLabel: "4b. Rồng 1 mình",
    title: "4b. Dragon vs Dragon (Không thú sau lưng Thìn 1)",
    hint: "Hàng chỉ có #1 Thìn 1 — Đánh Thìn 2 chỉ MOVE thẳng về #2 (không dash) → Thìn 1 gối đầu roar_rear → Frame 4 ngắt đà, Thìn 2 flip flee.",
  },
  {
    id: "dragon_vs_dragon_with_monkey",
    shortLabel: "4c. Rồng+Khỉ",
    title: "4c. Dragon vs Dragon + Monkey (Khỉ không bị đuổi)",
    hint: "Hàng #1 Thìn 1, #2 Khỉ, #3 Ngọ — Đánh Thìn 2: KHÔNG có roar_front, Khỉ đứng yên → dash chen #2 (đẩy tạm) → Thìn 1 roar_rear → Thìn 2 flee → Khỉ & Ngọ tự về #2–#3.",
  },
  {
    id: "dragon_flee_effect",
    shortLabel: "5. Bị đuổi",
    title: "5. Dragon Flee (Bị đuổi bởi Effect thú khác)",
    hint: "Đánh Gà (chọn Thìn) hoặc Chuột (pháo tép) → Thìn flip quay lưng → chạy flee vào Spawn Box (fade 1 → 0).",
  },
  {
    id: "dragon_flee_full",
    shortLabel: "6. Full #5",
    title: "6. Dragon Flee (Đứng #5 khi hàng Full)",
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
  const mk = (
    tag: string,
    owner: PlayerId,
    role: AnimalRoleId,
    turn: number | null = null,
  ) => makeTestCard(nonce, tag, owner, role, turn);

  let queue: CardInstance[] = [];
  let p1Hand: CardInstance[] = [];
  let p2Hand: CardInstance[] = [];

  switch (scenarioId) {
    case "dragon_move":
      queue = [];
      p1Hand = [
        mk("h0", "p1", "12_apex"),
        mk("h1", "p1", "11_charger"),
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
        mk("q0", "p2", "04_swarm", 1),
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

    case "dragon_vs_monkey_all":
      queue = [
        mk("q0", "p2", "04_swarm", 1),
        mk("q1", "p2", "04_swarm", 2),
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

    case "dragon_vs_dragon_with_others":
      queue = [
        mk("q0", "p2", "12_apex", 1),
        mk("q1", "p2", "07_blocker", 2),
        mk("q2", "p2", "11_charger", 3),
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

    case "dragon_vs_dragon_alone":
      queue = [mk("q0", "p2", "12_apex", 1)];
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

    case "dragon_vs_dragon_with_monkey":
      queue = [
        mk("q0", "p2", "12_apex", 1),
        mk("q1", "p2", "04_swarm", 2),
        mk("q2", "p2", "07_blocker", 3),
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
