import { useCallback, useEffect, useRef, useState } from "react";
import {
  calculateScores,
  type CardInstance,
  type GameEvent,
  type GameState,
  type NpcRoleId,
} from "@game/shared";
import type { SfxId, ThemeConfig, VfxId } from "../../theme/types";
import type { PlaybackSpeed } from "./TopBar";

export interface AnimationFxState {
  activeEventType: GameEvent["type"] | null;
  bannerText: string | null;
  actingCardIds: string[];
  jumpingCardIds: string[];
  banishingCardIds: string[];
  enteringGateCardIds: string[];
  screenShake: boolean;
  cardVfx: Record<string, VfxId>;
  activeNpcIds: NpcRoleId[];
  enforcerVfx: boolean;
}

export const EMPTY_ANIM_FX: AnimationFxState = {
  activeEventType: null,
  bannerText: null,
  actingCardIds: [],
  jumpingCardIds: [],
  banishingCardIds: [],
  enteringGateCardIds: [],
  screenShake: false,
  cardVfx: {},
  activeNpcIds: [],
  enforcerVfx: false,
};

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function getCardDisplayName(
  card: CardInstance | undefined,
  theme: ThemeConfig | null,
): string {
  if (!card) return "Linh thú";
  return theme?.animals[card.roleId]?.name ?? card.roleId;
}

function findCardInQueue(
  state: GameState,
  cardId: string,
): CardInstance | undefined {
  return state.queue.find((c) => c.id === cardId);
}

interface UseAnimationPlayerOptions {
  initialState: GameState;
  speed: PlaybackSpeed;
  theme: ThemeConfig | null;
  playSfx: (id: SfxId) => boolean;
}

export function useAnimationPlayer({
  initialState,
  speed,
  theme,
  playSfx,
}: UseAnimationPlayerOptions) {
  const [displayState, setDisplayState] = useState<GameState>(initialState);
  const [isAnimating, setIsAnimating] = useState(false);
  const [animFx, setAnimFx] = useState<AnimationFxState>(EMPTY_ANIM_FX);

  const speedRef = useRef<PlaybackSpeed>(speed);
  speedRef.current = speed;

  const themeRef = useRef<ThemeConfig | null>(theme);
  themeRef.current = theme;

  const playSfxRef = useRef(playSfx);
  playSfxRef.current = playSfx;

  const runIdRef = useRef(0);
  const timersRef = useRef<Set<number>>(new Set());

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current.clear();
  }, []);

  const wait = useCallback((baseMs: number) => {
    const scaledMs = Math.max(60, Math.round(baseMs / speedRef.current));
    return new Promise<void>((resolve) => {
      const id = window.setTimeout(() => {
        timersRef.current.delete(id);
        resolve();
      }, scaledMs);
      timersRef.current.add(id);
    });
  }, []);

  const cancelAnimation = useCallback(
    (snapState?: GameState) => {
      runIdRef.current += 1;
      clearAllTimers();
      setAnimFx(EMPTY_ANIM_FX);
      setIsAnimating(false);
      if (snapState) {
        setDisplayState(snapState);
      }
    },
    [clearAllTimers],
  );

  // Dọn timer khi unmount để tránh memory leak
  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const playTurnSequence = useCallback(
    async (
      prevState: GameState,
      nextState: GameState,
      events: readonly GameEvent[],
      onComplete?: () => void,
    ) => {
      const runId = ++runIdRef.current;
      clearAllTimers();

      const isCancelled = () => runIdRef.current !== runId;
      const working = cloneState(prevState);

      setIsAnimating(true);
      setDisplayState(cloneState(working));
      setAnimFx(EMPTY_ANIM_FX);

      try {
        for (const event of events) {
          if (isCancelled()) return;
          const currentTheme = themeRef.current;
          const sfx = playSfxRef.current;

          switch (event.type) {
            case "CARD_PLAYED": {
              const hand = working.players[event.playerId].hand;
              const idx = hand.findIndex((c) => c.id === event.card.id);
              if (idx !== -1) {
                hand.splice(idx, 1);
              } else if (hand.length > 0) {
                hand.pop();
              }
              working.queue.push({ ...event.card });

              sfx("card_play");
              setDisplayState(cloneState(working));
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "CARD_PLAYED",
                bannerText: `${getCardDisplayName(event.card, currentTheme)} vào hàng chờ`,
              });
              await wait(380);
              break;
            }

            case "MIMIC_TRANSFORM": {
              const mimicCard = findCardInQueue(working, event.mimicCardId);
              const targetCard = findCardInQueue(working, event.targetCardId);

              sfx("jump");
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "MIMIC_TRANSFORM",
                actingCardIds: [event.mimicCardId],
                cardVfx: {
                  [event.targetCardId]: "mask",
                  [event.mimicCardId]: "mask",
                },
                bannerText: `${getCardDisplayName(mimicCard, currentTheme)} mượn chiêu ${getCardDisplayName(targetCard, currentTheme)}!`,
              });
              await wait(600);
              break;
            }

            case "MOVE_POSITION": {
              const actor = findCardInQueue(working, event.cardId);
              const isCharge = event.style === "charge";

              // Pha lấy đà + đổi sprite sang action
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "MOVE_POSITION",
                actingCardIds: [event.cardId],
                screenShake: isCharge,
                cardVfx: { [event.cardId]: "dust_spark" },
                bannerText: `${getCardDisplayName(actor, currentTheme)} ${
                  isCharge
                    ? "húc mạnh tiến lên!"
                    : event.style === "fly"
                      ? "bay thẳng lên đầu hàng!"
                      : "tiến lên vị trí mới!"
                }`,
              });
              sfx(isCharge ? "impact" : "jump");
              await wait(240);
              if (isCancelled()) return;

              // Cập nhật thứ tự queue -> Framer Motion layoutId tự trượt mượt
              const curIdx = working.queue.findIndex(
                (c) => c.id === event.cardId,
              );
              if (curIdx !== -1) {
                const [moved] = working.queue.splice(curIdx, 1);
                working.queue.splice(event.toIndex, 0, moved);
              }
              setAnimFx((prev) => ({ ...prev, screenShake: false }));
              setDisplayState(cloneState(working));
              await wait(440);
              break;
            }

            case "SKIP_OVER": {
              const actor = findCardInQueue(working, event.cardId);
              sfx("jump");

              const curIdx = working.queue.findIndex(
                (c) => c.id === event.cardId,
              );
              if (curIdx !== -1) {
                const [jumper] = working.queue.splice(curIdx, 1);
                working.queue.splice(event.toIndex, 0, jumper);
              }

              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "SKIP_OVER",
                actingCardIds: [event.cardId],
                jumpingCardIds: [event.cardId],
                cardVfx: { [event.cardId]: "dust_spark" },
                bannerText: `${getCardDisplayName(actor, currentTheme)} nhảy vọt qua ${event.skippedCardIds.length} con!`,
              });
              setDisplayState(cloneState(working));
              await wait(560);
              break;
            }

            case "SORT_QUEUE": {
              const actor = findCardInQueue(working, event.actorCardId);
              sfx("jump");
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "SORT_QUEUE",
                actingCardIds: [event.actorCardId],
                bannerText: `${getCardDisplayName(actor, currentTheme)} sắp xếp lại toàn bộ hàng chờ!`,
              });
              await wait(280);
              if (isCancelled()) return;

              const byId = new Map(working.queue.map((c) => [c.id, c]));
              working.queue = event.newQueueOrder
                .map((id) => byId.get(id))
                .filter((c): c is CardInstance => Boolean(c));

              setDisplayState(cloneState(working));
              await wait(560);
              break;
            }

            case "REVERSE_QUEUE": {
              const actor = findCardInQueue(working, event.actorCardId);
              sfx("impact");
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "REVERSE_QUEUE",
                actingCardIds: [event.actorCardId],
                screenShake: true,
                bannerText: `${getCardDisplayName(actor, currentTheme)} đảo ngược hoàn toàn đầu - đuôi hàng chờ!`,
              });
              await wait(280);
              if (isCancelled()) return;

              const byId = new Map(working.queue.map((c) => [c.id, c]));
              working.queue = event.newQueueOrder
                .map((id) => byId.get(id))
                .filter((c): c is CardInstance => Boolean(c));

              setAnimFx((prev) => ({ ...prev, screenShake: false }));
              setDisplayState(cloneState(working));
              await wait(520);
              break;
            }

            case "BLOCKED": {
              const actor = findCardInQueue(working, event.actorCardId);
              const blocker = findCardInQueue(working, event.blockerCardId);

              sfx("impact");
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "BLOCKED",
                actingCardIds: [event.actorCardId, event.blockerCardId],
                screenShake: true,
                cardVfx: { [event.blockerCardId]: "blocked" },
                bannerText: `${getCardDisplayName(blocker, currentTheme)} chặn đứng ${getCardDisplayName(actor, currentTheme)}!`,
              });
              await wait(560);
              break;
            }

            case "BANISH": {
              const actor = findCardInQueue(working, event.actorCardId);
              const vfxType: VfxId =
                event.style === "firecracker" ? "firecracker" : "dust_spark";
              const targetVfx: Record<string, VfxId> = {};
              event.targetCardIds.forEach((id) => {
                targetVfx[id] = vfxType;
              });

              if (event.style === "firecracker") {
                sfx("firecracker");
              } else if (event.style === "crow") {
                sfx("rooster_banish");
              } else {
                sfx("impact");
              }

              // Pha 1: Ra chiêu + nổ VFX + các mục tiêu bắt đầu rơi xuống
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "BANISH",
                actingCardIds: [event.actorCardId],
                banishingCardIds: [...event.targetCardIds],
                screenShake:
                  event.style === "firecracker" || event.style === "chase",
                cardVfx: targetVfx,
                bannerText:
                  event.style === "apex_clash"
                    ? `${getCardDisplayName(actor, currentTheme)} gặp đồng loại nên tự rút lui!`
                    : `${getCardDisplayName(actor, currentTheme)} đuổi ${event.targetCardIds.length} con khỏi hàng!`,
              });
              await wait(560);
              if (isCancelled()) return;

              // Pha 2: Rút khỏi queue vào banishedZone -> các con còn lại trượt khít
              const removedSet = new Set(event.targetCardIds);
              const removedCards = working.queue.filter((c) =>
                removedSet.has(c.id),
              );
              working.queue = working.queue.filter(
                (c) => !removedSet.has(c.id),
              );
              working.banishedZone.push(...removedCards);

              setAnimFx((prev) => ({
                ...prev,
                actingCardIds: [],
                banishingCardIds: [],
                cardVfx: {},
                screenShake: false,
              }));
              setDisplayState(cloneState(working));
              await wait(340);
              break;
            }

            case "ENTER_GATE": {
              const gateName = currentTheme?.zones.gate ?? "Cổng";
              sfx("enter_gate");

              // Pha 1: Nam Tào & Bắc Đẩu ra chiêu đón, 2 con đầu phát sáng bay lên cổng
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "ENTER_GATE",
                activeNpcIds: [...event.npcIds],
                enteringGateCardIds: [...event.cardIds],
                bannerText: `Đủ 5 con! 2 linh thú đầu hàng tiến vào ${gateName}!`,
              });
              await wait(620);
              if (isCancelled()) return;

              // Pha 2: Ghi nhận vào gateZone và cập nhật điểm
              const enterSet = new Set(event.cardIds);
              const enteringCards = working.queue.filter((c) =>
                enterSet.has(c.id),
              );
              working.queue = working.queue.filter((c) => !enterSet.has(c.id));
              working.gateZone.push(...enteringCards);
              working.scores = calculateScores(working.gateZone);

              setAnimFx((prev) => ({
                ...prev,
                activeNpcIds: [],
                enteringGateCardIds: [],
              }));
              setDisplayState(cloneState(working));
              await wait(360);
              break;
            }

            case "KICK": {
              const kickedCard = findCardInQueue(working, event.cardId);
              const enforcerName =
                currentTheme?.npcs[event.npcId]?.name ?? "Enforcer";
              const banishedZoneName =
                currentTheme?.zones.banished ?? "Hạ Giới";

              sfx("kick_thunder");

              // Pha 1: Thiên Lôi giáng búa + rung màn hình + con thứ 5 rơi xuống vực
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "KICK",
                activeNpcIds: [event.npcId],
                enforcerVfx: true,
                banishingCardIds: [event.cardId],
                cardVfx: { [event.cardId]: "dust_spark" },
                screenShake: true,
                bannerText: `${enforcerName} bế ${getCardDisplayName(kickedCard, currentTheme)} xuống ${banishedZoneName}!`,
              });
              await wait(620);
              if (isCancelled()) return;

              // Pha 2: Chuyển vào banishedZone
              const kickedIdx = working.queue.findIndex(
                (c) => c.id === event.cardId,
              );
              if (kickedIdx !== -1) {
                const [removed] = working.queue.splice(kickedIdx, 1);
                working.banishedZone.push(removed);
              }

              setAnimFx((prev) => ({
                ...prev,
                activeNpcIds: [],
                enforcerVfx: false,
                banishingCardIds: [],
                cardVfx: {},
                screenShake: false,
              }));
              setDisplayState(cloneState(working));
              await wait(360);
              break;
            }

            case "DRAW_CARD": {
              const p = working.players[event.playerId];
              if (p.deck.length > 0) {
                p.deck.shift();
              }
              const existingIds = new Set(p.hand.map((c) => c.id));
              const newlyDrawn = nextState.players[event.playerId].hand.find(
                (c) => !existingIds.has(c.id),
              );
              if (newlyDrawn) {
                p.hand.push({ ...newlyDrawn });
              }
              setDisplayState(cloneState(working));
              await wait(180);
              break;
            }

            case "GAME_OVER": {
              sfx("victory");
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "GAME_OVER",
                bannerText: "Ván đấu đã kết thúc!",
              });
              await wait(500);
              break;
            }
          }
        }
      } finally {
        if (!isCancelled()) {
          setAnimFx(EMPTY_ANIM_FX);
          setDisplayState(nextState);
          setIsAnimating(false);
          onComplete?.();
        }
      }
    },
    [clearAllTimers, wait],
  );

  return {
    displayState,
    isAnimating,
    animFx,
    playTurnSequence,
    cancelAnimation,
  };
}
