import { describe, expect, it } from "vitest";
import {
  playTurn,
  type AnimalRoleId,
  type CardInstance,
  type GameState,
  type PlayerId,
} from "../index";

function makeCard(
  ownerId: PlayerId,
  roleId: AnimalRoleId,
  playedOnTurn: number | null = 1,
): CardInstance {
  return {
    id: `${ownerId}_${roleId}`,
    ownerId,
    roleId,
    playedOnTurn,
  };
}

function makeScenarioState(options: {
  queue: CardInstance[];
  p1Hand?: CardInstance[];
  p2Hand?: CardInstance[];
  currentTurn?: PlayerId;
  turnNumber?: number;
}): GameState {
  const {
    queue,
    p1Hand = [makeCard("p1", "07_blocker", null)],
    p2Hand = [makeCard("p2", "07_blocker", null)],
    currentTurn = "p1",
    turnNumber = 3,
  } = options;

  return {
    gameId: "recurring-test",
    status: "playing",
    playerOrder: ["p1", "p2"],
    turnNumber,
    currentTurn,
    players: {
      p1: { id: "p1", name: "P1", hand: p1Hand, deck: [] },
      p2: { id: "p2", name: "P2", hand: p2Hand, deck: [] },
    },
    queue,
    gateZone: [],
    banishedZone: [],
    stageReversed: false,
    winner: null,
    winners: [],
    scores: {
      p1: { animalCount: 0, totalPoints: 0 },
      p2: { animalCount: 0, totalPoints: 0 },
    },
  };
}

describe("Ticket 1.4: Recurring Abilities (11_charger, 10_predator, 08_stepper)", () => {
  describe("11_charger (Sửu)", () => {
    it("charges past weaker animals on play turn and stops at equal/stronger rank", () => {
      const charger = makeCard("p1", "11_charger", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "12_apex", 1),
          makeCard("p2", "04_swarm", 1),
          makeCard("p1", "09_sorter", 2),
        ],
        p1Hand: [charger],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: charger.id,
      });

      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_12_apex",
        "p1_11_charger",
        "p2_04_swarm",
        "p1_09_sorter",
      ]);
      expect(events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 3 }),
        {
          type: "MOVE_POSITION",
          cardId: "p1_11_charger",
          fromIndex: 3,
          toIndex: 1,
          style: "charge",
        },
      ]);
    });

    it("stops behind 07_blocker and emits BLOCKED only once on play turn", () => {
      const charger = makeCard("p1", "11_charger", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "02_banisher", 1),
          makeCard("p2", "07_blocker", 1),
          makeCard("p1", "04_swarm", 2),
        ],
        p1Hand: [charger],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: charger.id,
      });

      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_02_banisher",
        "p2_07_blocker",
        "p1_11_charger",
        "p1_04_swarm",
      ]);
      // Không được lặp lại BLOCKED lần 2 trong Pha 2 ở chính lượt ra sân
      expect(events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 3 }),
        {
          type: "MOVE_POSITION",
          cardId: "p1_11_charger",
          fromIndex: 3,
          toIndex: 2,
          style: "charge",
        },
        {
          type: "BLOCKED",
          actorCardId: "p1_11_charger",
          blockerCardId: "p2_07_blocker",
        },
      ]);
    });

    it("triggers again in Phase 2 on subsequent turns (e.g. after 06_reverser)", () => {
      const reverser = makeCard("p2", "06_reverser", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p1", "11_charger", 1),
          makeCard("p1", "09_sorter", 2),
        ],
        p2Hand: [reverser],
        currentTurn: "p2",
        turnNumber: 4,
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p2",
        cardId: reverser.id,
      });

      // Pha 1: reverser đảo hàng thành [p2_06_reverser, p1_09_sorter, p1_11_charger]
      // Pha 2: p1_11_charger (đánh từ lượt 1) ủi thẳng lên lại index 0
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p1_11_charger",
        "p2_06_reverser",
        "p1_09_sorter",
      ]);
      expect(events.map((e) => e.type)).toEqual([
        "CARD_PLAYED",
        "REVERSE_QUEUE",
        "MOVE_POSITION",
      ]);
    });
  });

  describe("10_predator (Dần)", () => {
    it("banishes consecutive weaker animals in front and stops at 07_blocker", () => {
      const predator = makeCard("p1", "10_predator", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "02_banisher", 1), // Được Ngọ bảo vệ phía sau
          makeCard("p2", "07_blocker", 1),
          makeCard("p2", "04_swarm", 2),
          makeCard("p1", "06_reverser", 2),
        ],
        p1Hand: [predator],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: predator.id,
      });

      // Đuổi 2 con yếu hơn ở giữa nên hàng giảm còn 3 con -> không kích hoạt Pha 3
      expect(nextState.banishedZone.map((c) => c.id)).toEqual([
        "p2_04_swarm",
        "p1_06_reverser",
      ]);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_02_banisher",
        "p2_07_blocker",
        "p1_10_predator",
      ]);
      expect(nextState.gateZone).toHaveLength(0);
      expect(events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 4 }),
        {
          type: "BANISH",
          actorCardId: "p1_10_predator",
          targetCardIds: ["p2_04_swarm", "p1_06_reverser"],
          style: "chase",
        },
        {
          type: "BLOCKED",
          actorCardId: "p1_10_predator",
          blockerCardId: "p2_07_blocker",
        },
      ]);
    });

    it("stops at equal or stronger rank without emitting BLOCKED", () => {
      const predator = makeCard("p1", "10_predator", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "10_predator", 1), // rank 10 == 10
          makeCard("p2", "09_sorter", 2), // rank 9 < 10
        ],
        p1Hand: [predator],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: predator.id,
      });

      expect(nextState.banishedZone.map((c) => c.id)).toEqual(["p2_09_sorter"]);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_10_predator",
        "p1_10_predator",
      ]);
      expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED", "BANISH"]);
    });

    it("banishes newly placed weaker animals in front during Phase 2 before Phase 3 gate check", () => {
      // Hàng đang có 4 con; p2 đánh 06_reverser làm 10_predator (từ lượt 1) rơi xuống cuối
      const reverser = makeCard("p2", "06_reverser", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p1", "10_predator", 1),
          makeCard("p1", "07_blocker", 1),
          makeCard("p2", "04_swarm", 2),
          makeCard("p1", "09_sorter", 2),
        ],
        p2Hand: [reverser],
        currentTurn: "p2",
        turnNumber: 5,
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p2",
        cardId: reverser.id,
      });

      // Sau Pha 1 đảo ngược: [p2_06_reverser, p1_09_sorter, p2_04_swarm, p1_07_blocker, p1_10_predator]
      // Pha 2: p1_10_predator gặp ngay p1_07_blocker nên bị chặn -> vẫn còn đủ 5 con -> Pha 3 chạy!
      expect(nextState.gateZone.map((c) => c.id)).toEqual([
        "p2_06_reverser",
        "p1_09_sorter",
      ]);
      expect(nextState.banishedZone.map((c) => c.id)).toEqual([
        "p1_10_predator",
      ]);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_04_swarm",
        "p1_07_blocker",
      ]);
      expect(events.map((e) => e.type)).toEqual([
        "CARD_PLAYED",
        "REVERSE_QUEUE",
        "BLOCKED",
        "ENTER_GATE",
        "KICK",
      ]);
    });
  });

  describe("08_stepper (Mùi)", () => {
    it("BUG-05: steps 1 slot immediately on its play turn (once, not twice in Phase 2), then steps again on opponent's next turn", () => {
      const stepper = makeCard("p1", "08_stepper", null);
      const opponentCard = makeCard("p2", "04_swarm", null);

      const state = makeScenarioState({
        queue: [
          makeCard("p2", "02_banisher", 1), // rank 2 < 8
          makeCard("p2", "07_blocker", 2), // rank 7 < 8
        ],
        p1Hand: [stepper, makeCard("p1", "04_swarm", null)],
        p2Hand: [opponentCard],
        currentTurn: "p1",
        turnNumber: 3,
      });

      // Lượt 3 (p1 đánh Mùi): nhảy 1 bậc ngay qua 07_blocker trong Pha 1, không nhảy thêm lần nữa ở Pha 2
      const turn1 = playTurn(state, { playerId: "p1", cardId: stepper.id });
      expect(turn1.nextState.queue.map((c) => c.id)).toEqual([
        "p2_02_banisher",
        "p1_08_stepper",
        "p2_07_blocker",
      ]);
      expect(turn1.events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 2 }),
        {
          type: "SKIP_OVER",
          cardId: "p1_08_stepper",
          fromIndex: 2,
          toIndex: 1,
          skippedCardIds: ["p2_07_blocker"],
          style: "step",
        },
      ]);

      // Lượt 4 (p2 đánh bài): Mùi kích hoạt tiếp ở Pha 2, nhảy 1 bậc qua 02_banisher
      const turn2 = playTurn(turn1.nextState, {
        playerId: "p2",
        cardId: opponentCard.id,
      });
      expect(turn2.nextState.queue.map((c) => c.id)).toEqual([
        "p1_08_stepper",
        "p2_02_banisher",
        "p2_07_blocker",
        "p2_04_swarm",
      ]);
      expect(turn2.events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 3 }),
        {
          type: "SKIP_OVER",
          cardId: "p1_08_stepper",
          fromIndex: 1,
          toIndex: 0,
          skippedCardIds: ["p2_02_banisher"],
          style: "step",
        },
      ]);
    });

    it("does not step if the animal directly in front has equal or higher rank", () => {
      const blocker = makeCard("p2", "07_blocker", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p1", "09_sorter", 1), // rank 9 > 8
          makeCard("p1", "08_stepper", 2),
        ],
        p2Hand: [blocker],
        currentTurn: "p2",
        turnNumber: 4,
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p2",
        cardId: blocker.id,
      });

      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p1_09_sorter",
        "p1_08_stepper",
        "p2_07_blocker",
      ]);
      expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED"]);
    });
  });

  describe("Phase 2 Front-to-Back Order & Termination", () => {
    it("resolves recurring cards strictly front-to-back and max once each", () => {
      // Hàng chờ: [p1_02_banisher, p2_08_stepper, p1_10_predator, p2_11_charger] (đều từ lượt cũ)
      // p1 đánh 07_blocker vào cuối hàng -> kiểm tra thứ tự Pha 2:
      // 1) p2_08_stepper nhảy qua p1_02_banisher -> [p2_08_stepper, p1_02_banisher, p1_10_predator, p2_11_charger, p1_07_blocker]
      // 2) p1_10_predator đuổi p1_02_banisher & p2_08_stepper -> [p1_10_predator, p2_11_charger, p1_07_blocker]
      // 3) p2_11_charger ủi vượt p1_10_predator -> [p2_11_charger, p1_10_predator, p1_07_blocker]
      const blocker = makeCard("p1", "07_blocker", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p1", "02_banisher", 1),
          makeCard("p2", "08_stepper", 1),
          makeCard("p1", "10_predator", 2),
          makeCard("p2", "11_charger", 2),
        ],
        p1Hand: [blocker],
        currentTurn: "p1",
        turnNumber: 5,
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: blocker.id,
      });

      expect(nextState.banishedZone.map((c) => c.id)).toEqual([
        "p2_08_stepper",
        "p1_02_banisher",
      ]);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_11_charger",
        "p1_10_predator",
        "p1_07_blocker",
      ]);
      expect(events.map((e) => e.type)).toEqual([
        "CARD_PLAYED",
        "SKIP_OVER",
        "BANISH",
        "MOVE_POSITION",
      ]);
    });

    it("handles two 08_stepper cards back-to-back cleanly without infinite loop", () => {
      const blocker = makeCard("p1", "07_blocker", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "02_banisher", 1),
          makeCard("p1", "08_stepper", 1),
          makeCard("p2", "08_stepper", 2),
        ],
        p1Hand: [blocker],
        currentTurn: "p1",
        turnNumber: 4,
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: blocker.id,
      });

      // p1_08_stepper vượt 02_banisher trước -> sau đó p2_08_stepper gặp ngay 02_banisher nên vượt tiếp
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p1_08_stepper",
        "p2_08_stepper",
        "p2_02_banisher",
        "p1_07_blocker",
      ]);
      expect(events.map((e) => e.type)).toEqual([
        "CARD_PLAYED",
        "SKIP_OVER",
        "SKIP_OVER",
      ]);
    });
  });
});
