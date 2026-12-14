import { ANIMAL_ROLE_SPECS, type AnimalRoleId } from "../types/roles";
import type { ActionPayload, CardInstance, GameState } from "../types/game";
import type { BanishStyle, GameEvent, MoveStyle } from "../types/events";

/**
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
 * 11_charger (Sửu / Trâu):
 * Đẩy lên phía trước vượt qua mọi con yếu hơn `effectiveRank`,
 * chỉ dừng lại khi gặp con bằng/mạnh hơn hoặc gặp 07_blocker (Ngọ).
 */
function resolveCharger(
  state: GameState,
  actorCard: CardInstance,
  effectiveRank: number,
  events: GameEvent[],
): void {
  const startIndex = state.queue.findIndex((c) => c.id === actorCard.id);
  if (startIndex <= 0) {
    return;
  }

  let targetIndex = startIndex;
  let blockerCardId: string | null = null;

  for (let i = startIndex - 1; i >= 0; i--) {
    const frontCard = state.queue[i];
    if (isBlocker(frontCard)) {
      blockerCardId = frontCard.id;
      break;
    }

    const frontRank = ANIMAL_ROLE_SPECS[frontCard.roleId].rank;
    if (frontRank < effectiveRank) {
      targetIndex = i;
    } else {
      break;
    }
  }

  if (targetIndex < startIndex) {
    moveCardInQueue(state, actorCard.id, targetIndex, "charge", events);
  }

  if (blockerCardId) {
    events.push({
      type: "BLOCKED",
      actorCardId: actorCard.id,
      blockerCardId,
    });
  }
}

/**
 * 10_predator (Dần / Hổ):
 * Loại bỏ mọi con yếu hơn `effectiveRank` đứng liên tiếp phía trước nó,
 * dừng lại khi gặp con bằng/mạnh hơn hoặc gặp 07_blocker (Ngọ).
 */
function resolvePredator(
  state: GameState,
  actorCard: CardInstance,
  effectiveRank: number,
  events: GameEvent[],
): void {
  const actorIndex = state.queue.findIndex((c) => c.id === actorCard.id);
  if (actorIndex <= 0) {
    return;
  }

  const targetIds: string[] = [];
  let blockerCardId: string | null = null;

  for (let i = actorIndex - 1; i >= 0; i--) {
    const frontCard = state.queue[i];
    if (isBlocker(frontCard)) {
      blockerCardId = frontCard.id;
      break;
    }

    const frontRank = ANIMAL_ROLE_SPECS[frontCard.roleId].rank;
    if (frontRank < effectiveRank) {
      targetIds.push(frontCard.id);
    } else {
      break;
    }
  }

  if (targetIds.length > 0) {
    banishCardsFromQueue(state, actorCard.id, targetIds, "chase", events);
  }

  if (blockerCardId) {
    events.push({
      type: "BLOCKED",
      actorCardId: actorCard.id,
      blockerCardId,
    });
  }
}

/**
 * 09_sorter (Tị / Rắn):
 * Sắp xếp toàn bộ hàng chờ theo sức mạnh giảm dần (stable sort).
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
 * 08_stepper (Mùi / Dê):
 * Nhảy vượt qua đúng 1 con đứng ngay trước mặt nếu con đó yếu hơn `effectiveRank`.
 * Lưu ý: KHÔNG bị 07_blocker (Ngọ) chặn (rank 7 < 8 vẫn vượt bình thường).
 */
function resolveStepper(
  state: GameState,
  actorCard: CardInstance,
  effectiveRank: number,
  events: GameEvent[],
): void {
  const actorIndex = state.queue.findIndex((c) => c.id === actorCard.id);
  if (actorIndex <= 0) {
    return;
  }

  const frontCard = state.queue[actorIndex - 1];
  const frontRank = ANIMAL_ROLE_SPECS[frontCard.roleId].rank;

  if (frontRank < effectiveRank) {
    const [card] = state.queue.splice(actorIndex, 1);
    state.queue.splice(actorIndex - 1, 0, card);

    events.push({
      type: "SKIP_OVER",
      cardId: actorCard.id,
      fromIndex: actorIndex,
      toIndex: actorIndex - 1,
      skippedCardIds: [frontCard.id],
      style: "step",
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
 * Nếu có >= 2 con 04_swarm -> đuổi hết 12_apex & 11_charger,
 * rồi các con 04_swarm kéo lên đầu hàng (con mới đánh đứng đầu nhất).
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

  moveCardInQueue(state, actorCard.id, 0, "swarm", events);
  otherSwarmIds.forEach((swarmId, idx) => {
    moveCardInQueue(state, swarmId, idx + 1, "swarm", events);
  });
}

/**
 * 01_disruptor (Tí / Chuột):
 * Loại tất cả các con thuộc 2 mức sức mạnh cao nhất hiện có trong hàng
 * (không tự loại 01_disruptor).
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
 * Thực thi 1 trong 3 năng lực lặp lại theo `effectiveRoleId`.
 * Export để Ticket 1.5 (05_mimic) có thể gọi trực tiếp.
 */
export function executeRecurringRoleAbility(
  state: GameState,
  actorCard: CardInstance,
  effectiveRoleId: AnimalRoleId,
  events: GameEvent[],
): void {
  const effectiveRank = ANIMAL_ROLE_SPECS[effectiveRoleId].rank;

  switch (effectiveRoleId) {
    case "11_charger":
      resolveCharger(state, actorCard, effectiveRank, events);
      break;
    case "10_predator":
      resolvePredator(state, actorCard, effectiveRank, events);
      break;
    case "08_stepper":
      resolveStepper(state, actorCard, effectiveRank, events);
      break;
    default:
      break;
  }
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
    case "11_charger":
    case "10_predator":
      executeRecurringRoleAbility(state, actorCard, effectiveRoleId, events);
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
    case "08_stepper":
      // 07_blocker là nội tại; 08_stepper không kích hoạt ở lượt vừa đánh xuống
      break;
    default:
      // Các vai trò còn lại sẽ được bổ sung ở Ticket 1.5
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
 * Mỗi lá kích hoạt tối đa 1 lần mỗi lượt và bỏ qua lá vừa đánh ở lượt hiện tại.
 */
export function resolveRecurringAbilities(
  state: GameState,
  events: GameEvent[],
): void {
  const processedIds = new Set<string>();

  while (true) {
    const nextCard = state.queue.find((card) => {
      if (processedIds.has(card.id)) {
        return false;
      }
      if (!ANIMAL_ROLE_SPECS[card.roleId].isRecurring) {
        return false;
      }
      return card.playedOnTurn !== state.turnNumber;
    });

    if (!nextCard) {
      break;
    }

    processedIds.add(nextCard.id);
    executeRecurringRoleAbility(state, nextCard, nextCard.roleId, events);
  }
}

