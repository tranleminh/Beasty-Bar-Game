import { ANIMAL_ROLE_SPECS, type AnimalRoleId } from "../types/roles";
import type { ActionPayload, CardInstance, GameState } from "../types/game";
import type { BanishStyle, GameEvent, MoveStyle } from "../types/events";

/**
 * Helper dùng chung cho Ticket 1.4:
 * Kiểm tra xem lá bài có phải Ngọ (07_blocker) đang chặn đường hay không.
 */
export function isBlocker(card: CardInstance): boolean {
  return card.roleId === "07_blocker";
}

function getEffectiveRank(
  card: CardInstance,
  actorCardId?: string,
  effectiveRoleId?: AnimalRoleId,
): number {
  if (actorCardId && effectiveRoleId && card.id === actorCardId) {
    return ANIMAL_ROLE_SPECS[effectiveRoleId].rank;
  }
  return ANIMAL_ROLE_SPECS[card.roleId].rank;
}

function moveCardInQueue(
  state: GameState,
  cardId: string,
  toIndex: number,
  style: MoveStyle,
  events: GameEvent[],
): void {
  const fromIndex = state.queue.findIndex((c) => c.id === cardId);
  if (fromIndex === -1 || fromIndex === toIndex) {
    return;
  }

  const [card] = state.queue.splice(fromIndex, 1);
  state.queue.splice(toIndex, 0, card);

  events.push({
    type: "MOVE_POSITION",
    cardId,
    fromIndex,
    toIndex,
    style,
  });
}

function banishCardsFromQueue(
  state: GameState,
  actorCardId: string,
  targetIds: readonly string[],
  style: BanishStyle,
  events: GameEvent[],
): void {
  if (targetIds.length === 0) {
    return;
  }

  const targetSet = new Set(targetIds);
  const removed: CardInstance[] = [];

  state.queue = state.queue.filter((card) => {
    if (targetSet.has(card.id)) {
      removed.push(card);
      return false;
    }
    return true;
  });

  if (removed.length > 0) {
    state.banishedZone.push(...removed);
    events.push({
      type: "BANISH",
      actorCardId,
      targetCardIds: removed.map((c) => c.id),
      style,
    });
  }
}

/**
 * 12_apex (Thìn / Rồng):
 * - Nếu đã có 12_apex khác trong hàng -> tự rút lui (banish chính nó).
 * - Ngược lại: đuổi hết 04_swarm (Khỉ) rồi bay thẳng lên vị trí đầu hàng (index 0).
 */
function resolveApex(
  state: GameState,
  actorCard: CardInstance,
  events: GameEvent[],
): void {
  const hasOtherApex = state.queue.some(
    (c) => c.id !== actorCard.id && c.roleId === "12_apex",
  );

  if (hasOtherApex) {
    banishCardsFromQueue(
      state,
      actorCard.id,
      [actorCard.id],
      "apex_clash",
      events,
    );
    return;
  }

  const swarmIds = state.queue
    .filter((c) => c.id !== actorCard.id && c.roleId === "04_swarm")
    .map((c) => c.id);

  banishCardsFromQueue(state, actorCard.id, swarmIds, "apex_scare", events);
  moveCardInQueue(state, actorCard.id, 0, "fly", events);
}

/**
 * 09_sorter (Tị / Rắn):
 * Sắp xếp toàn bộ hàng chờ theo sức mạnh giảm dần.
 * Các con cùng sức mạnh giữ nguyên thứ tự tương đối ban đầu (stable sort).
 */
function resolveSorter(
  state: GameState,
  actorCard: CardInstance,
  effectiveRoleId: AnimalRoleId,
  events: GameEvent[],
): void {
  if (state.queue.length <= 1) {
    return;
  }

  const beforeOrder = state.queue.map((c) => c.id);

  state.queue.sort(
    (a, b) =>
      getEffectiveRank(b, actorCard.id, effectiveRoleId) -
      getEffectiveRank(a, actorCard.id, effectiveRoleId),
  );

  const afterOrder = state.queue.map((c) => c.id);
  const hasChanged = beforeOrder.some((id, idx) => id !== afterOrder[idx]);

  if (hasChanged) {
    events.push({
      type: "SORT_QUEUE",
      actorCardId: actorCard.id,
      newQueueOrder: afterOrder,
    });
  }
}

/**
 * 06_reverser (Hợi / Lợn):
 * Đảo ngược hoàn toàn đầu - đuôi hàng chờ.
 */
function resolveReverser(
  state: GameState,
  actorCard: CardInstance,
  events: GameEvent[],
): void {
  if (state.queue.length <= 1) {
    return;
  }

  state.queue.reverse();

  events.push({
    type: "REVERSE_QUEUE",
    actorCardId: actorCard.id,
    newQueueOrder: state.queue.map((c) => c.id),
  });
}

/**
 * 04_swarm (Thân / Khỉ):
 * - Nếu chỉ có 1 mình -> không làm gì.
 * - Nếu có >= 2 con 04_swarm trong hàng -> đuổi hết 12_apex & 11_charger,
 *   rồi tất cả 04_swarm kéo lên đầu hàng (con mới đánh đứng đầu nhất).
 */
function resolveSwarm(
  state: GameState,
  actorCard: CardInstance,
  events: GameEvent[],
): void {
  const otherSwarmIds = state.queue
    .filter((c) => c.id !== actorCard.id && c.roleId === "04_swarm")
    .map((c) => c.id);

  if (otherSwarmIds.length === 0) {
    return;
  }

  const scaredIds = state.queue
    .filter((c) => c.roleId === "12_apex" || c.roleId === "11_charger")
    .map((c) => c.id);

  banishCardsFromQueue(state, actorCard.id, scaredIds, "swarm_scare", events);

  // Con mới đánh lên index 0; các con Khỉ cũ xếp ngay sau theo thứ tự trước đó
  moveCardInQueue(state, actorCard.id, 0, "swarm", events);
  otherSwarmIds.forEach((swarmId, idx) => {
    moveCardInQueue(state, swarmId, idx + 1, "swarm", events);
  });
}

/**
 * 01_disruptor (Tí / Chuột):
 * Loại tất cả các con thuộc 2 mức sức mạnh cao nhất hiện có trong hàng.
 * Không tự loại 01_disruptor (và không tự loại bản thân actor nếu Mão mượn chiêu).
 */
function resolveDisruptor(
  state: GameState,
  actorCard: CardInstance,
  events: GameEvent[],
): void {
  const candidates = state.queue.filter(
    (c) => c.id !== actorCard.id && c.roleId !== "01_disruptor",
  );

  if (candidates.length === 0) {
    return;
  }

  const distinctRanks = Array.from(
    new Set(candidates.map((c) => ANIMAL_ROLE_SPECS[c.roleId].rank)),
  ).sort((a, b) => b - a);

  const topTwoRanks = new Set(distinctRanks.slice(0, 2));

  const targetIds = candidates
    .filter((c) => topTwoRanks.has(ANIMAL_ROLE_SPECS[c.roleId].rank))
    .map((c) => c.id);

  banishCardsFromQueue(state, actorCard.id, targetIds, "firecracker", events);
}

/**
 * Thực thi năng lực tức thời theo vai trò `effectiveRoleId`.
 * Tách riêng hàm này để Ticket 1.5 (05_mimic) có thể gọi lại trực tiếp.
 */
export function executeImmediateRoleAbility(
  state: GameState,
  actorCard: CardInstance,
  effectiveRoleId: AnimalRoleId,
  _action: ActionPayload | undefined,
  events: GameEvent[],
): void {
  switch (effectiveRoleId) {
    case "12_apex":
      resolveApex(state, actorCard, events);
      break;
    case "09_sorter":
      resolveSorter(state, actorCard, effectiveRoleId, events);
      break;
    case "06_reverser":
      resolveReverser(state, actorCard, events);
      break;
    case "04_swarm":
      resolveSwarm(state, actorCard, events);
      break;
    case "01_disruptor":
      resolveDisruptor(state, actorCard, events);
      break;
    case "07_blocker":
      // Nội tại đứng chặn 11_charger & 10_predator (xử lý ở Ticket 1.4)
      break;
    default:
      // Các vai trò còn lại sẽ được bổ sung ở Ticket 1.4 và Ticket 1.5
      break;
  }
}

/**
 * Pha 1 (sau khi đặt bài): Kích hoạt năng lực tức thời của lá vừa đánh.
 */
export function resolveImmediateAbility(
  state: GameState,
  playedCard: CardInstance,
  action: ActionPayload | undefined,
  events: GameEvent[],
): void {
  executeImmediateRoleAbility(
    state,
    playedCard,
    playedCard.roleId,
    action,
    events,
  );
}

/**
 * Pha 2: Quét từ đầu hàng -> cuối hàng để kích hoạt năng lực lặp lại (Recurring).
 * Sẽ được cài đặt chi tiết ở Ticket 1.4.
 */
export function resolveRecurringAbilities(
  _state: GameState,
  _events: GameEvent[],
): void {
  // Stub cho Ticket 1.4
}
