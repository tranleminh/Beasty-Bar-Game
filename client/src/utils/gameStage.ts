import { ANIMAL_ROLE_IDS, type GameState } from "@game/shared";

export type GameStage = "early" | "mid" | "late";

export const STAGE_ORDER: Record<GameStage, number> = {
  early: 0,
  mid: 1,
  late: 2,
};

/**
 * Khóa chiều tiến giai đoạn (chỉ cho phép early -> mid -> late, không bao giờ lùi lại).
 */
export function clampStageForward(
  previous: GameStage,
  candidate: GameStage,
): GameStage {
  return STAGE_ORDER[candidate] > STAGE_ORDER[previous] ? candidate : previous;
}

/**
 * Tính giai đoạn ván đấu dựa theo tỷ lệ tổng số bài đầu ván:
 * - Late Game: số lá còn lại trên tay + bộ bài <= 1/3 tổng số bài
 * - Mid Game:  số lá còn lại trên tay + bộ bài <= 2/3 tổng số bài
 * - Early Game: phần còn lại
 *
 * Với trận đấu chuẩn (không phải Sandbox), tổng số bài cố định theo `playerOrder.length * 12`
 * để tránh bị lệch tạm thời trong lúc diễn hoạt ENTER_GATE/KICK hoặc hydrate state.
 */
export function getGameStage(state: GameState): GameStage {
  const players = Object.values(state.players).filter(
    (p): p is NonNullable<typeof p> => Boolean(p),
  );
  const remainingCards = players.reduce(
    (sum, p) => sum + p.hand.length + p.deck.length,
    0,
  );

  const isSandbox = state.gameId.startsWith("sandbox-");
  const totalCards = isSandbox
    ? remainingCards +
      new Set([
        ...state.queue.map((c) => c.id),
        ...state.gateZone.map((c) => c.id),
        ...state.banishedZone.map((c) => c.id),
      ]).size
    : state.playerOrder.length * ANIMAL_ROLE_IDS.length;

  if (totalCards === 0) return "early";

  if (remainingCards * 3 <= totalCards) {
    return "late";
  }
  if (remainingCards * 3 <= totalCards * 2) {
    return "mid";
  }
  return "early";
}
