import type {
  CardInstance,
  GameState,
  PlayerId,
  PlayerScore,
} from "../types/game";
import type { SanitizedGameState, SanitizedPlayerState } from "../types/room";

function cloneCards(cards: readonly CardInstance[]): CardInstance[] {
  return cards.map((card) => ({ ...card }));
}

/**
 * Tạo bản sao trạng thái ván đấu đã lọc bảo mật cho riêng `viewerId` (hỗ trợ 2–4 người chơi):
 * - Ẩn hoàn toàn bài trên tay tất cả đối thủ (chỉ trả `handCount`).
 * - Ẩn hoàn toàn thứ tự bộ bài (`deck`) của cả chính mình lẫn mọi đối thủ (chỉ trả `deckCount`).
 */
export function sanitizeStateForPlayer(
  gameState: GameState,
  viewerId: PlayerId,
): SanitizedGameState {
  if (!gameState.playerOrder.includes(viewerId)) {
    throw new Error(`viewerId "${viewerId}" không thuộc ván chơi này.`);
  }

  const playersSummary: Partial<Record<PlayerId, SanitizedPlayerState>> = {};
  const clonedScores: Partial<Record<PlayerId, PlayerScore>> = {};

  for (const pid of gameState.playerOrder) {
    const p = gameState.players[pid];
    if (p) {
      if (pid === viewerId) {
        playersSummary[pid] = {
          id: p.id,
          name: p.name,
          hand: cloneCards(p.hand),
          handCount: p.hand.length,
          deckCount: p.deck.length,
        };
      } else {
        // Đối thủ: tuyệt đối không đính kèm trường `hand` hay `deck`
        playersSummary[pid] = {
          id: p.id,
          name: p.name,
          handCount: p.hand.length,
          deckCount: p.deck.length,
        };
      }
    }

    const s = gameState.scores[pid];
    if (s) {
      clonedScores[pid] = { ...s };
    }
  }

  return {
    gameId: gameState.gameId,
    status: gameState.status,
    playerOrder: [...gameState.playerOrder],
    turnNumber: gameState.turnNumber,
    currentTurn: gameState.currentTurn,
    viewerId,
    players: playersSummary,
    queue: cloneCards(gameState.queue),
    gateZone: cloneCards(gameState.gateZone),
    banishedZone: cloneCards(gameState.banishedZone),
    stageReversed: Boolean(gameState.stageReversed),
    winner: gameState.winner,
    winners: [...gameState.winners],
    scores: clonedScores,
  };
}
