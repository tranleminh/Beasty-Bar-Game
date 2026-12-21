import { describe, expect, it } from "vitest";
import {
  createGame,
  getValidActionsForCard,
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
    gameId: "interactive-test",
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

// Seeded PRNG (Mulberry32) giúp giả lập 100 ván hoàn toàn tái lập được nếu gặp lỗi
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("Ticket 1.5: Interactive Targeted Abilities (03_jumper, 02_banisher, 05_mimic)", () => {
  describe("03_jumper (Tuất)", () => {
    it("jumps 1 or 2 steps over any animal regardless of rank or 07_blocker", () => {
      const jumper = makeCard("p1", "03_jumper", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "09_sorter", 1),
          makeCard("p2", "12_apex", 1),
          makeCard("p2", "07_blocker", 2),
        ],
        p1Hand: [jumper],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: jumper.id,
        action: { kind: "jump", steps: 2 },
      });

      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_09_sorter",
        "p1_03_jumper",
        "p2_12_apex",
        "p2_07_blocker",
      ]);
      expect(events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 3 }),
        {
          type: "SKIP_OVER",
          cardId: "p1_03_jumper",
          fromIndex: 3,
          toIndex: 1,
          skippedCardIds: ["p2_12_apex", "p2_07_blocker"],
          style: "jump",
        },
      ]);
    });

    it("plays without action on empty queue and rejects invalid jump steps", () => {
      const jumper = makeCard("p1", "03_jumper", null);

      const emptyState = makeScenarioState({ queue: [], p1Hand: [jumper] });
      expect(getValidActionsForCard(emptyState, jumper)).toEqual([]);
      const ok = playTurn(emptyState, { playerId: "p1", cardId: jumper.id });
      expect(ok.nextState.queue.map((c) => c.id)).toEqual(["p1_03_jumper"]);

      const oneCardState = makeScenarioState({
        queue: [makeCard("p2", "07_blocker", 1)],
        p1Hand: [jumper],
      });
      expect(() =>
        playTurn(oneCardState, { playerId: "p1", cardId: jumper.id }),
      ).toThrow(/requires an action/);
      expect(() =>
        playTurn(oneCardState, {
          playerId: "p1",
          cardId: jumper.id,
          action: { kind: "jump", steps: 2 },
        }),
      ).toThrow(/cannot jump 2 steps/);
    });
  });

  describe("02_banisher (Dậu)", () => {
    it("banishes any chosen target card in the queue", () => {
      const banisher = makeCard("p1", "02_banisher", null);
      const state = makeScenarioState({
        queue: [makeCard("p2", "12_apex", 1), makeCard("p1", "07_blocker", 2)],
        p1Hand: [banisher],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: banisher.id,
        action: { kind: "banish_target", targetCardId: "p2_12_apex" },
      });

      expect(nextState.banishedZone.map((c) => c.id)).toEqual(["p2_12_apex"]);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p1_07_blocker",
        "p1_02_banisher",
      ]);
      expect(events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 2 }),
        {
          type: "BANISH",
          actorCardId: "p1_02_banisher",
          targetCardIds: ["p2_12_apex"],
          style: "crow",
        },
      ]);
    });

    it("plays without action on empty queue and rejects missing/self/invalid target", () => {
      const banisher = makeCard("p1", "02_banisher", null);

      const emptyState = makeScenarioState({ queue: [], p1Hand: [banisher] });
      expect(getValidActionsForCard(emptyState, banisher)).toEqual([]);
      expect(
        playTurn(emptyState, { playerId: "p1", cardId: banisher.id }).nextState
          .queue,
      ).toHaveLength(1);

      const nonEmptyState = makeScenarioState({
        queue: [makeCard("p2", "07_blocker", 1)],
        p1Hand: [banisher],
      });
      expect(() =>
        playTurn(nonEmptyState, { playerId: "p1", cardId: banisher.id }),
      ).toThrow(/requires an action/);
      expect(() =>
        playTurn(nonEmptyState, {
          playerId: "p1",
          cardId: banisher.id,
          action: { kind: "banish_target", targetCardId: banisher.id },
        }),
      ).toThrow(/cannot banish itself/);
      expect(() =>
        playTurn(nonEmptyState, {
          playerId: "p1",
          cardId: banisher.id,
          action: { kind: "banish_target", targetCardId: "ghost_card" },
        }),
      ).toThrow(/not found/);
    });
  });

  describe("05_mimic (Mão)", () => {
    it("mimics 12_apex (Thìn) -> clashes with existing 12_apex and banishes itself", () => {
      const mimic = makeCard("p1", "05_mimic", null);
      const state = makeScenarioState({
        queue: [makeCard("p2", "12_apex", 1), makeCard("p2", "04_swarm", 2)],
        p1Hand: [mimic],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: mimic.id,
        action: { kind: "mimic", targetCardId: "p2_12_apex" },
      });

      expect(nextState.banishedZone.map((c) => c.id)).toEqual(["p1_05_mimic"]);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_12_apex",
        "p2_04_swarm",
      ]);
      expect(events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 2 }),
        {
          type: "MIMIC_TRANSFORM",
          mimicCardId: "p1_05_mimic",
          targetCardId: "p2_12_apex",
          copiedRoleId: "12_apex",
        },
        {
          type: "BANISH",
          actorCardId: "p1_05_mimic",
          targetCardIds: ["p1_05_mimic"],
          style: "apex_clash",
        },
      ]);
    });

    it("BUG-04: mimics 10_predator (Dần) -> uses Mão base rank 5 (banishes < 5, stops at >= 5), and does NOT recur later", () => {
      const mimic = makeCard("p1", "05_mimic", null);
      const p2Card = makeCard("p2", "04_swarm", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "10_predator", 1),
          makeCard("p2", "06_reverser", 1), // rank 6 (> 5 -> chặn Mão!)
          makeCard("p1", "03_jumper", 2), // rank 3 (< 5 -> bị Mão đuổi!)
        ],
        p1Hand: [mimic, makeCard("p1", "07_blocker", null)],
        p2Hand: [p2Card],
        currentTurn: "p1",
        turnNumber: 3,
      });

      const turn1 = playTurn(state, {
        playerId: "p1",
        cardId: mimic.id,
        action: { kind: "mimic", targetCardId: "p2_10_predator" },
      });

      expect(turn1.nextState.banishedZone.map((c) => c.id)).toEqual([
        "p1_03_jumper",
      ]);
      expect(turn1.nextState.queue.map((c) => c.id)).toEqual([
        "p2_10_predator",
        "p2_06_reverser",
        "p1_05_mimic",
      ]);
      expect(turn1.events.map((e) => e.type)).toEqual([
        "CARD_PLAYED",
        "MIMIC_TRANSFORM",
        "BANISH",
      ]);

      // Lượt tiếp theo: p2 đánh 06_reverser đảo ngược để kiểm tra Mão KHÔNG lặp lại chiêu Dần nữa
      const reverser = makeCard("p2", "06_reverser", null);
      reverser.id = "p2_06_reverser_new";
      const reverserState: GameState = {
        ...turn1.nextState,
        players: {
          ...turn1.nextState.players,
          p2: {
            ...turn1.nextState.players.p2!,
            hand: [reverser],
          },
        },
      };
      const turn2 = playTurn(reverserState, {
        playerId: "p2",
        cardId: reverser.id,
      });

      // Sau khi đảo ngược: [p2_06_reverser_new, p1_05_mimic, p2_06_reverser, p2_10_predator]
      // Pha 2: p1_05_mimic không lặp chiêu Dần; p2_10_predator phía sau đuổi hết rank < 10 (kể cả Mão rank 5)
      expect(turn2.nextState.banishedZone.map((c) => c.id)).toContain(
        "p1_05_mimic",
      );
      expect(turn2.nextState.queue.map((c) => c.id)).toEqual([
        "p2_10_predator",
      ]);
    });

    it("BUG-04: mimics 08_stepper (Mùi) -> steps using Mão base rank 5 (over < 5, blocked by >= 5) and does not recur later", () => {
      const mimic = makeCard("p1", "05_mimic", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "08_stepper", 1),
          makeCard("p2", "04_swarm", 2), // rank 4 < 5 -> bị Mão vượt
        ],
        p1Hand: [mimic],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: mimic.id,
        action: { kind: "mimic", targetCardId: "p2_08_stepper" },
      });

      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_08_stepper",
        "p1_05_mimic",
        "p2_04_swarm",
      ]);
      expect(events).toEqual([
        expect.objectContaining({ type: "CARD_PLAYED", toIndex: 2 }),
        {
          type: "MIMIC_TRANSFORM",
          mimicCardId: "p1_05_mimic",
          targetCardId: "p2_08_stepper",
          copiedRoleId: "08_stepper",
        },
        {
          type: "SKIP_OVER",
          cardId: "p1_05_mimic",
          fromIndex: 2,
          toIndex: 1,
          skippedCardIds: ["p2_04_swarm"],
          style: "step",
        },
      ]);

      // Nếu đứng sau rank 7 (>= 5) thì Mão giữ rank 5 nên KHÔNG nhảy qua được
      const mimic2 = makeCard("p1", "05_mimic", null);
      mimic2.id = "p1_05_mimic_blocked";
      const blockedState = makeScenarioState({
        queue: [
          makeCard("p2", "08_stepper", 1),
          makeCard("p2", "07_blocker", 2),
        ],
        p1Hand: [mimic2],
      });
      const blockedTurn = playTurn(blockedState, {
        playerId: "p1",
        cardId: mimic2.id,
        action: { kind: "mimic", targetCardId: "p2_08_stepper" },
      });
      expect(blockedTurn.nextState.queue.map((c) => c.id)).toEqual([
        "p2_08_stepper",
        "p2_07_blocker",
        "p1_05_mimic_blocked",
      ]);
    });

    it("BUG-04: mimics 09_sorter (Tị) -> sorts queue while Mão keeps base rank 5", () => {
      const mimic = makeCard("p1", "05_mimic", null);
      const state = makeScenarioState({
        queue: [
          makeCard("p2", "02_banisher", 1), // rank 2
          makeCard("p2", "07_blocker", 1), // rank 7
          makeCard("p2", "09_sorter", 2), // rank 9
        ],
        p1Hand: [mimic],
      });

      const { nextState } = playTurn(state, {
        playerId: "p1",
        cardId: mimic.id,
        action: { kind: "mimic", targetCardId: "p2_09_sorter" },
      });

      // Mão rank 5 phải đứng sau 09_sorter (9) và 07_blocker (7), trước 02_banisher (2)
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_09_sorter",
        "p2_07_blocker",
        "p1_05_mimic",
        "p2_02_banisher",
      ]);
    });

    it("mimics 02_banisher (Dậu) -> requires subAction and banishes chosen target", () => {
      const mimic = makeCard("p1", "05_mimic", null);
      const state = makeScenarioState({
        queue: [makeCard("p2", "12_apex", 1), makeCard("p2", "02_banisher", 2)],
        p1Hand: [mimic],
      });

      // Thiếu subAction phải báo lỗi
      expect(() =>
        playTurn(state, {
          playerId: "p1",
          cardId: mimic.id,
          action: { kind: "mimic", targetCardId: "p2_02_banisher" },
        }),
      ).toThrow(/banish_target/);

      // Có subAction -> đuổi chính con 12_apex
      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: mimic.id,
        action: {
          kind: "mimic",
          targetCardId: "p2_02_banisher",
          subAction: { kind: "banish_target", targetCardId: "p2_12_apex" },
        },
      });

      expect(nextState.banishedZone.map((c) => c.id)).toEqual(["p2_12_apex"]);
      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p2_02_banisher",
        "p1_05_mimic",
      ]);
      expect(events.map((e) => e.type)).toEqual([
        "CARD_PLAYED",
        "MIMIC_TRANSFORM",
        "BANISH",
      ]);
    });

    it("mimics 03_jumper (Tuất) -> uses jump subAction", () => {
      const mimic = makeCard("p1", "05_mimic", null);
      const state = makeScenarioState({
        queue: [makeCard("p2", "12_apex", 1), makeCard("p2", "03_jumper", 2)],
        p1Hand: [mimic],
      });

      const { nextState, events } = playTurn(state, {
        playerId: "p1",
        cardId: mimic.id,
        action: {
          kind: "mimic",
          targetCardId: "p2_03_jumper",
          subAction: { kind: "jump", steps: 2 },
        },
      });

      expect(nextState.queue.map((c) => c.id)).toEqual([
        "p1_05_mimic",
        "p2_12_apex",
        "p2_03_jumper",
      ]);
      expect(events.map((e) => e.type)).toEqual([
        "CARD_PLAYED",
        "MIMIC_TRANSFORM",
        "SKIP_OVER",
      ]);
    });

    it("plays without action if queue is empty or only contains another 05_mimic, and forbids mimicking another 05_mimic", () => {
      const mimic = makeCard("p1", "05_mimic", null);

      const onlyOtherMimicState = makeScenarioState({
        queue: [makeCard("p2", "05_mimic", 1)],
        p1Hand: [mimic],
      });
      expect(getValidActionsForCard(onlyOtherMimicState, mimic)).toEqual([]);
      const ok = playTurn(onlyOtherMimicState, {
        playerId: "p1",
        cardId: mimic.id,
      });
      expect(ok.nextState.queue.map((c) => c.id)).toEqual([
        "p2_05_mimic",
        "p1_05_mimic",
      ]);

      // Nếu hàng có thêm con hợp lệ khác nhưng cố tình chọn 05_mimic -> phải từ chối
      const mixedState = makeScenarioState({
        queue: [makeCard("p2", "05_mimic", 1), makeCard("p2", "07_blocker", 2)],
        p1Hand: [mimic],
      });
      expect(() =>
        playTurn(mixedState, {
          playerId: "p1",
          cardId: mimic.id,
          action: { kind: "mimic", targetCardId: "p2_05_mimic" },
        }),
      ).toThrow(/cannot mimic another 05_mimic/);
    });
  });

  describe("Fuzz Simulation: 100 Full Random Games", () => {
    it("runs 100 complete 24-turn random games without crashing or violating invariants", () => {
      for (let seed = 1; seed <= 100; seed++) {
        const rng = createSeededRng(seed);
        let state = createGame({ gameId: `sim-${seed}`, rng });
        let turns = 0;

        while (state.status === "playing") {
          const pid = state.currentTurn;
          const hand = state.players[pid]!.hand;
          const card = hand[Math.floor(rng() * hand.length)];
          const validActions = getValidActionsForCard(state, card);
          const chosenAction =
            validActions.length > 0
              ? validActions[Math.floor(rng() * validActions.length)]
              : undefined;

          const { nextState, events } = playTurn(state, {
            playerId: pid,
            cardId: card.id,
            action: chosenAction,
          });

          state = nextState;
          turns += 1;

          // Kiểm tra bất biến sau MỖI lượt đi
          expect(turns).toBeLessThanOrEqual(24);
          expect(state.queue.length).toBeLessThan(5);
          expect(events.length).toBeGreaterThanOrEqual(1);
          expect(events[0].type).toBe("CARD_PLAYED");

          const allCardIds = [
            ...state.players.p1!.hand,
            ...state.players.p1!.deck,
            ...state.players.p2!.hand,
            ...state.players.p2!.deck,
            ...state.queue,
            ...state.gateZone,
            ...state.banishedZone,
          ].map((c) => c.id);

          expect(allCardIds).toHaveLength(24);
          expect(new Set(allCardIds).size).toBe(24);
        }

        expect(turns).toBe(24);
        expect(state.status).toBe("finished");
        expect(["p1", "p2", "draw"]).toContain(state.winner);
        expect(
          state.gateZone.length +
            state.banishedZone.length +
            state.queue.length,
        ).toBe(24);
      }
    });
  });
});
