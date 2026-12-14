import type { ActionPayload, CardInstance, GameState } from "../types/game";
import type { GameEvent } from "../types/events";

/**
 * Pha 1 (sau khi đặt bài): Kích hoạt năng lực tức thời của lá vừa đánh.
 * Sẽ được cài đặt chi tiết ở Ticket 1.3 và Ticket 1.5.
 */
export function resolveImmediateAbility(
  _state: GameState,
  _playedCard: CardInstance,
  _action: ActionPayload | undefined,
  _events: GameEvent[],
): void {
  // Stub cho Ticket 1.2
}

/**
 * Pha 2: Quét từ đầu hàng -> cuối hàng để kích hoạt năng lực lặp lại (Recurring).
 * Sẽ được cài đặt chi tiết ở Ticket 1.4.
 */
export function resolveRecurringAbilities(
  _state: GameState,
  _events: GameEvent[],
): void {
  // Stub cho Ticket 1.2
}
