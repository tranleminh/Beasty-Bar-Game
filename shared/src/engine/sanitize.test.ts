import { describe, expect, it } from "vitest";
import { createGame, sanitizeStateForPlayer } from "../index";

describe("Ticket 4.2: sanitizeStateForPlayer security", () => {
  it("hides opponent hand and both players' deck cards completely from serialized payload", () => {
    const state = createGame({
      gameId: "sec-test",
      player1Name: "An",
      player2Name: "Bình",
      rng: () => 0.42,
    });

    const p1View = sanitizeStateForPlayer(state, "p1");
    const serialized = JSON.stringify(p1View);

    // P1 thấy đúng 4 lá trên tay mình, không thấy mảng deck
    expect(p1View.viewerId).toBe("p1");
    expect(p1View.players.p1!.hand).toHaveLength(4);
    expect(p1View.players.p1!.handCount).toBe(4);
    expect(p1View.players.p1!.deckCount).toBe(8);
    expect("deck" in p1View.players.p1!).toBe(false);

    // P2 hoàn toàn không có trường hand hay deck trong payload
    expect(p1View.players.p2!.hand).toBeUndefined();
    expect("hand" in p1View.players.p2!).toBe(false);
    expect("deck" in p1View.players.p2!).toBe(false);
    expect(p1View.players.p2!.handCount).toBe(4);
    expect(p1View.players.p2!.deckCount).toBe(8);

    // Không có bất kỳ cardId nào của P2 (tay lẫn bộ) hay deck của P1 lọt vào JSON
    for (const card of [...state.players.p2!.hand, ...state.players.p2!.deck]) {
      expect(serialized).not.toContain(card.id);
    }
    for (const card of state.players.p1!.deck) {
      expect(serialized).not.toContain(card.id);
    }
  });
});
