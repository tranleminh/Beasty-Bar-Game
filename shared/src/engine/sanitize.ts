import type { CardInstance, GameState, PlayerId } from "../types/game";
import type { SanitizedGameState, SanitizedPlayerState } from "../types/room";

function cloneCards(cards: readonly CardInstance[]): CardInstance[] {
  return cards.map((card) => ({ ...card }));
}

/**
 * Tạo bản sao trạng thái ván đấu đã lọc bảo mật cho riêng `viewerId`:
 * - Ẩn hoàn toàn bài trên tay đối thủ (chỉ trả `handCount`).
 * - Ẩn hoàn toàn thứ tự bộ bài (`deck`) của cả hai bên (chỉ trả `deckCount`).
 */
export function sanitizeStateForPlayer(
  gameState: GameState,
  viewerId: PlayerId,
): SanitizedGameState {
  const buildPlayer = (pid: PlayerId): SanitizedPlayerState => {
    const p = gameState.players[pid];
    if (pid === viewerId) {
      return {
        id: p.id,
        name: p.name,
        hand: cloneCards(p.hand),
        handCount: p.hand.length,
        deckCount: p.deck.length,
      };
    }

    // Đối thủ: tuyệt đối không đính kèm trường `hand` hay `deck`
    return {
      id: p.id,
      name: p.name,
      handCount: p.hand.length,
      deckCount: p.deck.length,
    };
  };

  return {
    gameId: gameState.gameId,
    status: gameState.status,
    turnNumber: gameState.turnNumber,
    currentTurn: gameState.currentTurn,
    viewerId,
    players: {
      p1: buildPlayer("p1"),
      p2: buildPlayer("p2"),
    },
    queue: cloneCards(gameState.queue),
    gateZone: cloneCards(gameState.gateZone),
    banishedZone: cloneCards(gameState.banishedZone),
    winner: gameState.winner,
    scores: {
      p1: { ...gameState.scores.p1 },
      p2: { ...gameState.scores.p2 },
    },
  };
}
