import type { GameState } from "@game/shared";

export type GameStage = "early" | "mid" | "late";

export const STAGE_ORDER: Record<GameStage, number> = {
  early: 0,
  mid: 1,
  late: 2,
};

/**
 * Tính giai đoạn ván đấu dựa theo tỷ lệ tổng số bài đầu ván:
 * - Late Game: số lá còn lại trên tay + bộ bài <= 1/3 tổng số bài
 * - Mid Game:  số lá còn lại trên tay + bộ bài <= 2/3 tổng số bài
 * - Early Game: phần còn lại
 *
 * Dùng phép nhân số nguyên để tránh sai số dấu phẩy động (VD: 16/24, 32/48).
 */
export function getGameStage(state: GameState): GameStage {
  const players = Object.values(state.players).filter(
    (p): p is NonNullable<typeof p> => Boolean(p),
  );
  const remainingCards = players.reduce(
    (sum, p) => sum + p.hand.length + p.deck.length,
    0,
  );

  const totalCards =
    remainingCards +
    state.queue.length +
    state.gateZone.length +
    state.banishedZone.length;

  if (totalCards === 0) return "early";

  if (remainingCards * 3 <= totalCards) {
    return "late";
  }
  if (remainingCards * 3 <= totalCards * 2) {
    return "mid";
  }
  return "early";
}
