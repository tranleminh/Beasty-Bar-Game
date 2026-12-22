import { describe, expect, it } from "vitest";
import {
  isBlocker,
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
}): GameState {
  const {
    queue,
    p1Hand = [],
    p2Hand = [makeCard("p2", "07_blocker", null)],
    currentTurn = "p1",
  } = options;

  return {
    gameId: "ability-test",
    status: "playing",
    playerOrder: ["p1", "p2"],
    turnNumber: 3,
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

describe("Ticket 1.3: Immediate Non-Targeted Abilities (6 Roles)", () => {
  describe("12_apex (Thìn)", () => {
    it("banishes all 04_swarm and flies to index 0 when no other 12_apex exists", () => {
      const apex = makeCard("p1", "12_apex", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "07_blocker"),
          makeCard("p2", "04_swarm"),
          makeCard("p1", "02_banisher"),
        ],
        p1Hand: [apex],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: apex.id,
      });

      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p1_12_apex",
        "p2_07_blocker",
        "p1_02_banisher",
      ]);
      expect(nextState.banishedZone.map((c) => c.id)).toEqual(["p2_04_swarm"]);
      expect(events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 3 }),
        {
          type: "BANISH",
          actorCardId: "p1_12_apex",
          targetCardIds: ["p2_04_swarm"],
          style: "apex_scare",
        },
        {
          type: "MOVE_POSITION",
          cardId: "p1_12_apex",
          fromIndex: 2,
          toIndex: 0,
          style: "fly",
        },
      ]);
    });

    it("banishes itself without scaring 04_swarm if another 12_apex is already in queue", () => {
      const newApex = makeCard("p2", "12_apex", null);
      const state = makeScenarioState({
        queue: [makeCard("p1", "12_apex"), makeCard("p1", "04_swarm")],
        p1Hand: [makeCard("p1", "07_blocker", null)],
        p2Hand: [newApex],
        currentTurn: "p2",
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p2",
        cardId: newApex.id,
      });

      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p1_12_apex",
        "p1_04_swarm",
      ]);
      expect(nextState.banishedZone.map((c) => c.id)).toEqual(["p2_12_apex"]);
      expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED", "BANISH"]);
      expect(events[1]).toEqual({
        type: "BANISH",
        actorCardId: "p2_12_apex",
        targetCardIds: ["p2_12_apex"],
        style: "apex_clash",
      });
    });

    it("emits no extra ability events when played into an empty queue", () => {
      const apex = makeCard("p1", "12_apex", null);
      const state = makeScenarioState({ queue: [], p1Hand: [apex] });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: apex.id,
      });

      expect(nextState.queue.map((c) => c.id)).toEqual(["p1_12_apex"]);
      expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED"]);
    });
  });

  describe("09_sorter (Tị)", () => {
    it("sorts queue descending by rank and preserves relative order of equal ranks", () => {
      const sorter = makeCard("p2", "09_sorter", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p1", "02_banisher"), // rank 2
          makeCard("p1", "07_blocker"), // rank 7 (đứng trước)
          makeCard("p2", "07_blocker"), // rank 7 (đứng sau)
        ],
        p1Hand: [makeCard("p1", "06_reverser", null)],
        p2Hand: [sorter],
        currentTurn: "p2",
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p2",
        cardId: sorter.id,
      });

      const expectedOrder = [
        "p2_09_sorter",
        "p1_07_blocker",
        "p2_07_blocker",
        "p1_02_banisher",
      ];
      expect(nextState.queue.map((c) => c.id)).toEqual(expectedOrder);
      expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED", "SORT_QUEUE"]);
      expect(events[1]).toEqual({
        type: "SORT_QUEUE",
        actorCardId: "p2_09_sorter",
        newQueueOrder: expectedOrder,
      });
    });

    it("sorts BEFORE Phase 3 gate check when played as the 5th card", () => {
      const sorter = makeCard("p1", "09_sorter", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "02_banisher"), // rank 2 -> sẽ bị đẩy xuống cuối và bị KICK
          makeCard("p1", "07_blocker"), // rank 7
          makeCard("p2", "12_apex"), // rank 12 -> lên đầu vào cổng
          makeCard("p1", "04_swarm"), // rank 4
        ],
        p1Hand: [sorter],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: sorter.id,
      });

      // Sau khi sort: [12_apex, 09_sorter, 07_blocker, 04_swarm, 02_banisher]
      // Pha 3: 12_apex & 09_sorter vào cổng; 02_banisher bị kick; còn [07_blocker, 04_swarm]
      expect(nextState.gateZone.map((c) => c.id)).toEqual([
        "p2_12_apex",
        "p1_09_sorter",
      ]);
      expect(nextState.banishedZone.map((c) => c.id)).toEqual([
        "p2_02_banisher",
      ]);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p1_07_blocker",
        "p1_04_swarm",
      ]);
      expect(events.map((e) => e.type)).toEqual([
        "CARD_PLAYED",
        "SORT_QUEUE",
        "ENTER_GATE",
        "KICK",
      ]);
    });

    it("does not emit SORT_QUEUE if queue has 1 card or is already sorted", () => {
      const sorter = makeCard("p1", "09_sorter", null);
      const state = makeScenarioState({
        queue: [makeCard("p2", "12_apex"), makeCard("p2", "10_predator")],
        p1Hand: [sorter],
      });

      const { events } = playTurn(state, {
        playerId: "p1",
        cardId: sorter.id,
      });

      expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED"]);
    });
  });

  describe("06_reverser (Hợi)", () => {
    it("reverses the entire queue order", () => {
      const reverser = makeCard("p1", "06_reverser", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "12_apex"),
          makeCard("p1", "07_blocker"),
          makeCard("p2", "02_banisher"),
        ],
        p1Hand: [reverser],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: reverser.id,
      });

      const expectedOrder = [
        "p1_06_reverser",
        "p2_02_banisher",
        "p1_07_blocker",
        "p2_12_apex",
      ];
      expect(nextState.queue.map((c) => c.id)).toEqual(expectedOrder);
      expect(events[1]).toEqual({
        type: "REVERSE_QUEUE",
        actorCardId: "p1_06_reverser",
        newQueueOrder: expectedOrder,
      });
    });

    it("does not emit REVERSE_QUEUE when played into an empty queue", () => {
      const reverser = makeCard("p1", "06_reverser", null);
      const state = makeScenarioState({ queue: [], p1Hand: [reverser] });

      const { events } = playTurn(state, {
        playerId: "p1",
        cardId: reverser.id,
      });

      expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED"]);
    });
  });

  describe("04_swarm (Thân)", () => {
    it("does nothing when it is the only 04_swarm in queue", () => {
      const swarm = makeCard("p1", "04_swarm", null);
      const state = makeScenarioState({
        queue: [makeCard("p2", "12_apex"), makeCard("p2", "11_charger")],
        p1Hand: [swarm],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: swarm.id,
      });

      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_12_apex",
        "p2_11_charger",
        "p1_04_swarm",
      ]);
      expect(nextState.banishedZone).toHaveLength(0);
      expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED"]);
    });

    it("banishes 11_charger & 10_predator (12_apex is immune) and moves all 04_swarm to front (newest first)", () => {
      const newSwarm = makeCard("p2", "04_swarm", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p1", "12_apex"),
          makeCard("p1", "10_predator"),
          makeCard("p1", "04_swarm"),
          makeCard("p2", "11_charger"),
        ],
        p1Hand: [makeCard("p1", "02_banisher", null)],
        p2Hand: [newSwarm],
        currentTurn: "p2",
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p2",
        cardId: newSwarm.id,
      });

      // Đuổi 10_predator & 11_charger (12_apex miễn nhiễm!), hàng giảm xuống 3 -> không kích hoạt Pha 3
      expect(nextState.banishedZone.map((c) => c.id)).toEqual([
        "p1_10_predator",
        "p2_11_charger",
      ]);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_04_swarm",
        "p1_04_swarm",
        "p1_12_apex",
      ]);
      expect(nextState.gateZone).toHaveLength(0);

      expect(events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 4 }),
        {
          type: "BANISH",
          actorCardId: "p2_04_swarm",
          targetCardIds: ["p1_10_predator", "p2_11_charger"],
          style: "swarm_scare",
        },
        {
          type: "MOVE_POSITION",
          cardId: "p2_04_swarm",
          fromIndex: 2,
          toIndex: 0,
          style: "swarm",
        },
        {
          type: "MOVE_POSITION",
          cardId: "p1_04_swarm",
          fromIndex: 2,
          toIndex: 1,
          style: "swarm",
        },
      ]);
    });

    it("BUG-03: reverses existing monkeys behind the newly played monkey when 3+ monkeys swarm", () => {
      // Hàng đang có [B, A, Ngọ]; khi C vào -> [C, A, B, Ngọ]
      const monkeyA = makeCard("p1", "04_swarm", 1);
      monkeyA.id = "monkey_A";
      const monkeyB = makeCard("p2", "04_swarm", 2);
      monkeyB.id = "monkey_B";
      const monkeyC = makeCard("p1", "04_swarm", null);
      monkeyC.id = "monkey_C";
      const monkeyD = makeCard("p2", "04_swarm", null);
      monkeyD.id = "monkey_D";
      const blocker = makeCard("p2", "07_blocker", 2);

      const stateAfterB = makeScenarioState({
        queue: [monkeyB, monkeyA, blocker],
        p1Hand: [monkeyC],
        p2Hand: [monkeyD],
        currentTurn: "p1",
      });

      const turnC = playTurn(stateAfterB, {
        playerId: "p1",
        cardId: monkeyC.id,
      });

      expect(turnC.nextState.queue.map((c) => c.id)).toEqual([
        "monkey_C",
        "monkey_A",
        "monkey_B",
        blocker.id,
      ]);

      // Thêm Khỉ D -> 4 con đảo ngược [C, A, B] thành [D, B, A, C] (hàng 5 con -> Pha 3 chạy: D & B vào cổng, blocker bị loại, còn [A, C])
      const turnD = playTurn(turnC.nextState, {
        playerId: "p2",
        cardId: monkeyD.id,
      });

      expect(turnD.nextState.gateZone.map((c) => c.id)).toEqual([
        "monkey_D",
        "monkey_B",
      ]);
      expect(turnD.nextState.banishedZone.map((c) => c.id)).toEqual([
        blocker.id,
      ]);
      expect(turnD.nextState.queue.map((c) => c.id)).toEqual([
        "monkey_A",
        "monkey_C",
      ]);
    });
  });

  describe("01_disruptor (Tí)", () => {
    it("banishes ALL cards belonging to the top 2 distinct ranks (including ties)", () => {
      const disruptor = makeCard("p2", "01_disruptor", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p1", "10_predator"), // rank 10 (cao #1 - đồng hạng)
          makeCard("p2", "10_predator"), // rank 10 (cao #1 - đồng hạng)
          makeCard("p1", "07_blocker"), // rank 7  (cao #2)
          makeCard("p1", "02_banisher"), // rank 2  (sống sót)
        ],
        p1Hand: [makeCard("p1", "06_reverser", null)],
        p2Hand: [disruptor],
        currentTurn: "p2",
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p2",
        cardId: disruptor.id,
      });

      expect(nextState.banishedZone.map((c) => c.id)).toEqual([
        "p1_10_predator",
        "p2_10_predator",
        "p1_07_blocker",
      ]);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p1_02_banisher",
        "p2_01_disruptor",
      ]);
      expect(events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 4 }),
        {
          type: "BANISH",
          actorCardId: "p2_01_disruptor",
          targetCardIds: ["p1_10_predator", "p2_10_predator", "p1_07_blocker"],
          style: "firecracker",
        },
      ]);
    });

    it("handles queue with only 1 non-disruptor rank and never banishes 01_disruptor", () => {
      const disruptor = makeCard("p2", "01_disruptor", null);
      const state = makeScenarioState({
        queue: [makeCard("p1", "01_disruptor"), makeCard("p1", "09_sorter")],
        p1Hand: [makeCard("p1", "07_blocker", null)],
        p2Hand: [disruptor],
        currentTurn: "p2",
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p2",
        cardId: disruptor.id,
      });

      expect(nextState.banishedZone.map((c) => c.id)).toEqual(["p1_09_sorter"]);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p1_01_disruptor",
        "p2_01_disruptor",
      ]);
      expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED", "BANISH"]);
    });

    it("does nothing when queue only contains another 01_disruptor or is empty", () => {
      const disruptor = makeCard("p2", "01_disruptor", null);
      const state = makeScenarioState({
        queue: [makeCard("p1", "01_disruptor")],
        p1Hand: [makeCard("p1", "07_blocker", null)],
        p2Hand: [disruptor],
        currentTurn: "p2",
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p2",
        cardId: disruptor.id,
      });

      expect(nextState.banishedZone).toHaveLength(0);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p1_01_disruptor",
        "p2_01_disruptor",
      ]);
      expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED"]);
    });
  });

  describe("07_blocker (Ngọ)", () => {
    it("is passive on play turn and identified correctly by isBlocker helper", () => {
      const blocker = makeCard("p1", "07_blocker", null);
      const state = makeScenarioState({
        queue: [makeCard("p2", "11_charger"), makeCard("p2", "10_predator")],
        p1Hand: [blocker],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: blocker.id,
      });

      expect(isBlocker(blocker)).toBe(true);
      expect(isBlocker(makeCard("p2", "11_charger"))).toBe(false);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_11_charger",
        "p2_10_predator",
        "p1_07_blocker",
      ]);
      expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED"]);
    });
  });
});
