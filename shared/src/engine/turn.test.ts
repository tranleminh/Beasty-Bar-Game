import { describe, expect, it } from "vitest";
import {
  calculateScores,
  createGame,
  determineWinner,
  playTurn,
  type CardInstance,
  getValidActionsForCard,
} from "../index";

// RNG cố định để thứ tự bài luôn giống nhau khi chạy test
const fixedRng = () => 0.5;

describe("Ticket 1.2: Core Turn Flow & 5-Slot Queue Check", () => {
  it("initializes a 2-player game with 4 cards in hand and 8 in deck each", () => {
    const state = createGame({
      gameId: "test-1",
      player1Name: "Minh",
      player2Name: "Lan",
      rng: fixedRng,
    });

    expect(state.status).toBe("playing");
    expect(state.turnNumber).toBe(1);
    expect(state.currentTurn).toBe("p1");
    expect(state.queue).toHaveLength(0);
    expect(state.players.p1!.hand).toHaveLength(4);
    expect(state.players.p1!.deck).toHaveLength(8);
    expect(state.players.p2!.hand).toHaveLength(4);
    expect(state.players.p2!.deck).toHaveLength(8);

    // Kiểm tra đủ 12 lá không trùng lặp cho mỗi người
    const p1Roles = new Set([
      ...state.players.p1!.hand.map((c) => c.roleId),
      ...state.players.p1!.deck.map((c) => c.roleId),
    ]);
    expect(p1Roles.size).toBe(12);
  });

  it("plays 1 card, draws 1 card, switches turn, and does not mutate old state", () => {
    const initial = createGame({ gameId: "test-2", rng: fixedRng });
    const cardToPlay = initial.players.p1!.hand[0];

    const { nextState, events } = playTurn(initial, {
      playerId: "p1",
      cardId: cardToPlay.id,
    });

    // State cũ phải giữ nguyên (pure function)
    expect(initial.queue).toHaveLength(0);
    expect(initial.players.p1!.deck).toHaveLength(8);

    // State mới đã cập nhật
    expect(nextState.queue).toHaveLength(1);
    expect(nextState.queue[0].id).toBe(cardToPlay.id);
    expect(nextState.queue[0].playedOnTurn).toBe(1);
    expect(nextState.players.p1!.hand).toHaveLength(4);
    expect(nextState.players.p1!.deck).toHaveLength(7);
    expect(nextState.currentTurn).toBe("p2");
    expect(nextState.turnNumber).toBe(2);

    // Events đúng thứ tự
    expect(events.map((e) => e.type)).toEqual(["CARD_PLAYED", "DRAW_CARD"]);
  });

  it("rejects invalid moves (wrong turn or card not in hand)", () => {
    const state = createGame({ gameId: "test-3", rng: fixedRng });

    expect(() =>
      playTurn(state, {
        playerId: "p2",
        cardId: state.players.p2!.hand[0].id,
      }),
    ).toThrow(/Not p2's turn/);

    expect(() =>
      playTurn(state, {
        playerId: "p1",
        cardId: "non_existent_card",
      }),
    ).toThrow(/not found/);
  });

  it("moves 2 front cards to gateZone and kicks 5th card when queue reaches 5", () => {
    const makeCard = (
      ownerId: "p1" | "p2",
      roleId: CardInstance["roleId"],
      playedOnTurn: number | null = 1,
    ): CardInstance => ({
      id: `${ownerId}_${roleId}`,
      ownerId,
      roleId,
      playedOnTurn,
    });

    // Hàng chờ đã có sẵn 4 con không kích hoạt năng lực lặp lại;
    // p1 đánh 07_blocker (nội tại, không biến đổi hàng chờ) để cô lập kiểm thử Pha 3
    const baseState = createGame({ gameId: "test-4", rng: fixedRng });
    const q0 = makeCard("p1", "04_swarm", 1);
    const q1 = makeCard("p2", "06_reverser", 2);
    const q2 = makeCard("p1", "09_sorter", 3);
    const q3 = makeCard("p2", "07_blocker", 4);
    const fifthCard = makeCard("p1", "07_blocker", null);

    baseState.queue = [q0, q1, q2, q3];
    baseState.players.p1!.hand = [fifthCard];
    baseState.players.p1!.deck = [makeCard("p1", "01_disruptor", null)];
    baseState.currentTurn = "p1";

    const { nextState, events } = playTurn(baseState, {
      playerId: "p1",
      cardId: fifthCard.id,
    });

    expect(nextState.gateZone.map((c) => c.id)).toEqual([q0.id, q1.id]);
    expect(nextState.queue.map((c) => c.id)).toEqual([q2.id, q3.id]);
    expect(nextState.banishedZone.map((c) => c.id)).toEqual([fifthCard.id]);

    expect(events.map((e) => e.type)).toEqual([
      "CARD_PLAYED",
      "ENTER_GATE",
      "KICK",
      "DRAW_CARD",
    ]);

    expect(events[1]).toMatchObject({
      type: "ENTER_GATE",
      cardIds: [q0.id, q1.id],
      npcIds: ["npc_gate_left", "npc_gate_right"],
    });
    expect(events[2]).toMatchObject({
      type: "KICK",
      cardId: fifthCard.id,
      npcId: "npc_enforcer",
    });

    expect(nextState.scores.p1!.animalCount).toBe(1);
    expect(nextState.scores.p2!.animalCount).toBe(1);
  });

  it("finishes the game after all 24 cards are played and preserves card conservation", () => {
    let state = createGame({ gameId: "test-5", rng: fixedRng });
    let turnCount = 0;
    let finalEvents: ReturnType<typeof playTurn>["events"] = [];

    while (state.status === "playing") {
      const pid = state.currentTurn;
      const card = state.players[pid]!.hand[0];
      const validActions = getValidActionsForCard(state, card);
      const res = playTurn(state, {
        playerId: pid,
        cardId: card.id,
        action: validActions[0],
      });
      state = res.nextState;
      finalEvents = res.events;
      turnCount += 1;
      if (turnCount > 30) throw new Error("Infinite loop detected");
    }

    expect(turnCount).toBe(24);
    expect(state.status).toBe("finished");
    expect(state.players.p1!.hand).toHaveLength(0);
    expect(state.players.p1!.deck).toHaveLength(0);
    expect(state.players.p2!.hand).toHaveLength(0);
    expect(state.players.p2!.deck).toHaveLength(0);

    // Định luật bảo toàn: tổng số lá ở 3 khu vực luôn đúng 24 lá, hàng chờ < 5
    expect(
      state.gateZone.length + state.banishedZone.length + state.queue.length,
    ).toBe(24);
    expect(state.queue.length).toBeLessThan(5);
    expect(state.winner).not.toBeNull();

    expect(finalEvents.some((e) => e.type === "GAME_OVER")).toBe(true);
    expect(finalEvents.some((e) => e.type === "DRAW_CARD")).toBe(false);

    expect(() =>
      playTurn(state, { playerId: "p1", cardId: "p1_12_apex" }),
    ).toThrow(/finished/);
  });
});
