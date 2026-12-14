import { describe, expect, it } from "vitest";
import {
  calculateScores,
  createGame,
  determineWinner,
  playTurn,
  type CardInstance,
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
    expect(state.players.p1.hand).toHaveLength(4);
    expect(state.players.p1.deck).toHaveLength(8);
    expect(state.players.p2.hand).toHaveLength(4);
    expect(state.players.p2.deck).toHaveLength(8);

    // Kiểm tra đủ 12 lá không trùng lặp cho mỗi người
    const p1Roles = new Set([
      ...state.players.p1.hand.map((c) => c.roleId),
      ...state.players.p1.deck.map((c) => c.roleId),
    ]);
    expect(p1Roles.size).toBe(12);
  });

  it("plays 1 card, draws 1 card, switches turn, and does not mutate old state", () => {
    const initial = createGame({ gameId: "test-2", rng: fixedRng });
    const cardToPlay = initial.players.p1.hand[0];

    const { nextState, events } = playTurn(initial, {
      playerId: "p1",
      cardId: cardToPlay.id,
    });

    // State cũ phải giữ nguyên (pure function)
    expect(initial.queue).toHaveLength(0);
    expect(initial.players.p1.deck).toHaveLength(8);

    // State mới đã cập nhật
    expect(nextState.queue).toHaveLength(1);
    expect(nextState.queue[0].id).toBe(cardToPlay.id);
    expect(nextState.queue[0].playedOnTurn).toBe(1);
    expect(nextState.players.p1.hand).toHaveLength(4);
    expect(nextState.players.p1.deck).toHaveLength(7);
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
        cardId: state.players.p2.hand[0].id,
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
    let state = createGame({ gameId: "test-4", rng: fixedRng });
    const playedIds: string[] = [];
    let lastEvents: ReturnType<typeof playTurn>["events"] = [];

    // Đánh 5 lượt liên tiếp (p1 -> p2 -> p1 -> p2 -> p1)
    for (let i = 0; i < 5; i++) {
      const pid = state.currentTurn;
      const card = state.players[pid].hand[0];
      playedIds.push(card.id);

      const res = playTurn(state, { playerId: pid, cardId: card.id });
      state = res.nextState;
      lastEvents = res.events;
    }

    // Sau lượt thứ 5: 2 đầu vào gateZone, 2 giữa ở lại queue, con thứ 5 ra banishedZone
    expect(state.gateZone.map((c) => c.id)).toEqual([
      playedIds[0],
      playedIds[1],
    ]);
    expect(state.queue.map((c) => c.id)).toEqual([playedIds[2], playedIds[3]]);
    expect(state.banishedZone.map((c) => c.id)).toEqual([playedIds[4]]);

    // Kiểm tra events ở lượt thứ 5
    expect(lastEvents.map((e) => e.type)).toEqual([
      "CARD_PLAYED",
      "ENTER_GATE",
      "KICK",
      "DRAW_CARD",
    ]);

    const enterEvent = lastEvents.find((e) => e.type === "ENTER_GATE");
    const kickEvent = lastEvents.find((e) => e.type === "KICK");
    expect(enterEvent).toMatchObject({
      type: "ENTER_GATE",
      cardIds: [playedIds[0], playedIds[1]],
      npcIds: ["npc_gate_left", "npc_gate_right"],
    });
    expect(kickEvent).toMatchObject({
      type: "KICK",
      cardId: playedIds[4],
      npcId: "npc_enforcer",
    });

    // Điểm phải được cộng đúng cho 2 con đầu hàng (lượt 1 = p1, lượt 2 = p2)
    expect(state.scores.p1.animalCount).toBe(1);
    expect(state.scores.p2.animalCount).toBe(1);
  });

  it("finishes the game after all 24 cards are played and emits GAME_OVER", () => {
    let state = createGame({ gameId: "test-5", rng: fixedRng });
    let turnCount = 0;
    let finalEvents: ReturnType<typeof playTurn>["events"] = [];

    while (state.status === "playing") {
      const pid = state.currentTurn;
      const card = state.players[pid].hand[0];
      const res = playTurn(state, { playerId: pid, cardId: card.id });
      state = res.nextState;
      finalEvents = res.events;
      turnCount += 1;
      if (turnCount > 30) throw new Error("Infinite loop detected");
    }

    expect(turnCount).toBe(24);
    expect(state.status).toBe("finished");
    expect(state.players.p1.hand).toHaveLength(0);
    expect(state.players.p1.deck).toHaveLength(0);
    expect(state.players.p2.hand).toHaveLength(0);
    expect(state.players.p2.deck).toHaveLength(0);

    // 24 lá không có năng lực loại: kích hoạt mốc 5 con đúng 7 lần
    // -> 14 con vào cổng, 7 con bị kick, 3 con còn lại trong hàng chờ
    expect(state.gateZone).toHaveLength(14);
    expect(state.banishedZone).toHaveLength(7);
    expect(state.queue).toHaveLength(3);
    expect(state.winner).not.toBeNull();

    // Lượt cuối cùng phải phát GAME_OVER (và không phát DRAW_CARD vì hết bộ bài)
    expect(finalEvents.some((e) => e.type === "GAME_OVER")).toBe(true);
    expect(finalEvents.some((e) => e.type === "DRAW_CARD")).toBe(false);

    // Đánh tiếp sau khi hết ván phải báo lỗi
    expect(() =>
      playTurn(state, { playerId: "p1", cardId: "p1_12_apex" }),
    ).toThrow(/finished/);
  });

  it("calculates winner by animalCount first, then totalPoints tie-breaker, then draw", () => {
    const makeCard = (
      ownerId: "p1" | "p2",
      roleId: CardInstance["roleId"],
    ): CardInstance => ({
      id: `${ownerId}_${roleId}`,
      ownerId,
      roleId,
      playedOnTurn: 1,
    });

    // Case 1: p1 nhiều con hơn (2 con 2đ = 4đ) vẫn thắng p2 (1 con 4đ = 4đ)
    const scoresCountWin = calculateScores([
      makeCard("p1", "12_apex"), // 2 pts
      makeCard("p1", "11_charger"), // 2 pts
      makeCard("p2", "01_disruptor"), // 4 pts
    ]);
    expect(determineWinner(scoresCountWin)).toBe("p1");

    // Case 2: Cùng số con (1 vs 1), p2 có điểm phụ cao hơn (4đ > 2đ) -> p2 thắng
    const scoresTieBreak = calculateScores([
      makeCard("p1", "12_apex"), // 2 pts
      makeCard("p2", "01_disruptor"), // 4 pts
    ]);
    expect(determineWinner(scoresTieBreak)).toBe("p2");

    // Case 3: Bằng cả số con lẫn điểm phụ -> hòa
    const scoresDraw = calculateScores([
      makeCard("p1", "12_apex"), // 2 pts
      makeCard("p2", "11_charger"), // 2 pts
    ]);
    expect(determineWinner(scoresDraw)).toBe("draw");
  });
});
