import { useCallback, useEffect, useRef, useState } from "react";
import {
  calculateScores,
  type AnimalRoleId,
  type CardInstance,
  type GameEvent,
  type GameState,
  type NpcRoleId,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import type {
  RoleDisplayText,
  SfxId,
  SpriteAnimClip,
  ThemeConfig,
  VfxId,
} from "../../theme/types";
import type { PlaybackSpeed } from "./TopBar";

export interface AnimationFxState {
  activeEventType: GameEvent["type"] | null;
  bannerText: string | null;
  actingCardIds: string[];
  jumpingCardIds: string[];
  banishingCardIds: string[];
  enteringGateCardIds: string[];
  hiddenCardIds: string[];
  screenShake: boolean;
  cardVfx: Record<string, VfxId>;
  cardClips: Record<string, SpriteAnimClip>;
  cardFlipX: Record<string, boolean>;
  dashVfxCardIds: string[];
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
  hiddenCardIds: [],
  screenShake: false,
  cardVfx: {},
  cardClips: {},
  cardFlipX: {},
  dashVfxCardIds: [],
  activeNpcIds: [],
  enforcerVfx: false,
};

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function getCardDisplayName(
  card: CardInstance | undefined,
  getRoleText: (roleId: AnimalRoleId) => RoleDisplayText,
  unitFallback: string,
): string {
  if (!card) return unitFallback;
  return getRoleText(card.roleId).name;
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
  const { t, getRoleText } = useTheme();
  const [displayState, setDisplayState] = useState<GameState>(initialState);
  const [isAnimating, setIsAnimating] = useState(false);
  const [animFx, setAnimFx] = useState<AnimationFxState>(EMPTY_ANIM_FX);

  const speedRef = useRef<PlaybackSpeed>(speed);
  speedRef.current = speed;

  const themeRef = useRef<ThemeConfig | null>(theme);
  themeRef.current = theme;

  const tRef = useRef(t);
  tRef.current = t;

  const getRoleTextRef = useRef(getRoleText);
  getRoleTextRef.current = getRoleText;

  const playSfxRef = useRef(playSfx);
  playSfxRef.current = playSfx;

  const runIdRef = useRef(0);
  const timersRef = useRef<Set<number>>(new Set());

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current.clear();
  }, []);

  const wait = useCallback((baseMs: number) => {
    // UX-01: Làm chậm nhịp mặc định 1x (hệ số 1.40) để dễ quan sát diễn biến; giữ nguyên tốc độ 1.5x cho người chơi nhanh
    const factor = speedRef.current === 1 ? 1.4 : 1 / speedRef.current;
    const scaledMs = Math.max(60, Math.round(baseMs * factor));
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

      const pendingRemoveIds: string[] = [];
      const hasUpcomingKick = (startIndex: number): boolean => {
        for (let j = startIndex + 1; j < events.length; j++) {
          const t = events[j].type;
          if (t === "KICK") return true;
          if (t !== "ENTER_GATE") return false;
        }
        return false;
      };

      try {
        for (let i = 0; i < events.length; i++) {
          if (isCancelled()) return;
          const event = events[i];
          const tr = tRef.current;
          const roleText = getRoleTextRef.current;
          const unitName = tr("zones.unitSingular");
          const sfx = playSfxRef.current;

          switch (event.type) {
            case "CARD_PLAYED": {
              const hand = working.players[event.playerId]?.hand;
              if (hand) {
                const idx = hand.findIndex((c) => c.id === event.card.id);
                if (idx !== -1) {
                  hand.splice(idx, 1);
                } else if (hand.length > 0) {
                  hand.pop();
                }
              }
              working.queue.push({ ...event.card });

              const playerName =
                working.players[event.playerId]?.name ??
                event.playerId.toUpperCase();

              sfx("card_play");
              setDisplayState(cloneState(working));
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "CARD_PLAYED",
                bannerText: tr("events.cardPlayed", {
                  player: playerName,
                  animal: getCardDisplayName(event.card, roleText, unitName),
                  abilityName: roleText(event.card.roleId).abilityName,
                }),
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
                bannerText: tr("events.copyAbility", {
                  actor: getCardDisplayName(mimicCard, roleText, unitName),
                  target: getCardDisplayName(targetCard, roleText, unitName),
                  abilityName: roleText(event.copiedRoleId).abilityName,
                }),
              });
              await wait(600);
              break;
            }

            case "MOVE_POSITION": {
              const actor = findCardInQueue(working, event.cardId);
              const isCharge = event.style === "charge";
              const isApexDash = actor?.roleId === "12_apex";

              // Pha lấy đà + đổi sprite sang dash (Thìn) hoặc move
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "MOVE_POSITION",
                actingCardIds: [event.cardId],
                cardClips: {
                  [event.cardId]: isApexDash ? "dash" : "move",
                },
                dashVfxCardIds: isApexDash ? [event.cardId] : [],
                screenShake: isCharge,
                cardVfx: { [event.cardId]: "dust_spark" },
                bannerText: tr("events.advance", {
                  actor: getCardDisplayName(actor, roleText, unitName),
                  abilityName: actor ? roleText(actor.roleId).abilityName : "",
                }),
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
                bannerText: tr("events.advance", {
                  actor: getCardDisplayName(actor, roleText, unitName),
                  abilityName: actor ? roleText(actor.roleId).abilityName : "",
                }),
              });
              setDisplayState(cloneState(working));
              await wait(560);
              break;
            }

            case "SORT_QUEUE": {
              const actor = findCardInQueue(working, event.actorCardId);
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "SORT_QUEUE",
                actingCardIds: [event.actorCardId],
                bannerText: tr("events.sortQueue", {
                  actor: getCardDisplayName(actor, roleText, unitName),
                  abilityName: actor ? roleText(actor.roleId).abilityName : "",
                }),
              });
              await wait(280);
              if (isCancelled()) return;

              const byId = new Map(working.queue.map((c) => [c.id, c]));
              working.queue = event.newQueueOrder
                .map((id) => byId.get(id))
                .filter((c): c is CardInstance => Boolean(c));

              // Phát tiếng jump đúng thời điểm các thẻ bắt đầu đổi vị trí sắp xếp
              sfx("jump");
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
                bannerText: tr("events.reverseQueue", {
                  actor: getCardDisplayName(actor, roleText, unitName),
                  abilityName: actor ? roleText(actor.roleId).abilityName : "",
                }),
              });
              await wait(280);
              if (isCancelled()) return;

              const byId = new Map(working.queue.map((c) => [c.id, c]));
              working.queue = event.newQueueOrder
                .map((id) => byId.get(id))
                .filter((c): c is CardInstance => Boolean(c));
              working.stageReversed = !working.stageReversed;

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
                bannerText: tr("events.blocked", {
                  blocker: getCardDisplayName(blocker, roleText, unitName),
                  actor: getCardDisplayName(actor, roleText, unitName),
                  abilityName: blocker ? roleText(blocker.roleId).abilityName : "",
                }),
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

              const banishedTargets =
                event.targetCardIds.length > 0
                  ? event.targetCardIds
                      .map((id) =>
                        getCardDisplayName(
                          findCardInQueue(working, id),
                          roleText,
                          unitName,
                        ),
                      )
                      .join(", ")
                  : unitName;

              // Ánh xạ clip đa trạng thái cho Thìn (roar_front / roar_rear / flee) và các thú bị đuổi
              const nextClips: Record<string, SpriteAnimClip> = {};
              const nextFlipX: Record<string, boolean> = {};

              if (event.style === "apex_scare") {
                nextClips[event.actorCardId] = "roar_front";
                event.targetCardIds.forEach((id) => {
                  nextClips[id] = "flee";
                  nextFlipX[id] = true;
                });
              } else if (event.style === "apex_clash") {
                const standingApex = working.queue.find(
                  (c) =>
                    c.id !== event.actorCardId && c.roleId === "12_apex",
                );
                if (standingApex) {
                  nextClips[standingApex.id] = "roar_rear";
                }
                nextClips[event.actorCardId] = "flee";
                nextFlipX[event.actorCardId] = true;
              } else if (event.style === "crow") {
                nextClips[event.actorCardId] = "crow";
                event.targetCardIds.forEach((id) => {
                  nextClips[id] = "flee";
                  nextFlipX[id] = true;
                });
              } else {
                event.targetCardIds.forEach((id) => {
                  nextClips[id] = "flee";
                  nextFlipX[id] = true;
                });
              }

              // Pha 1: Ra chiêu + nổ VFX + các mục tiêu bắt đầu rơi xuống
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "BANISH",
                actingCardIds: [event.actorCardId],
                banishingCardIds: [...event.targetCardIds],
                cardClips: nextClips,
                cardFlipX: nextFlipX,
                screenShake:
                  event.style === "firecracker" || event.style === "chase",
                cardVfx: targetVfx,
                bannerText:
                  event.style === "apex_clash"
                    ? tr("events.apexClash", {
                        actor: getCardDisplayName(actor, roleText, unitName),
                        abilityName: actor ? roleText(actor.roleId).abilityName : "",
                      })
                    : tr("events.banishCard", {
                        actor: getCardDisplayName(actor, roleText, unitName),
                        target: banishedTargets,
                        count: event.targetCardIds.length,
                        abilityName: actor ? roleText(actor.roleId).abilityName : "",
                      }),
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
                cardClips: {},
                cardFlipX: {},
                cardVfx: {},
                screenShake: false,
              }));
              setDisplayState(cloneState(working));
              await wait(340);
              break;
            }

            case "ENTER_GATE": {
              const gateName = tr("zones.gateTitle");
              const gateIds = [...event.cardIds];

              // Pha 1: 2 con đầu (#1, #2) bay vào Cổng
              sfx("enter_gate");
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "ENTER_GATE",
                activeNpcIds: [...event.npcIds],
                enteringGateCardIds: gateIds,
                hiddenCardIds: [...pendingRemoveIds],
                bannerText: tr("events.enterGate", {
                  gateTitle: gateName,
                  unit: unitName,
                }),
              });
              await wait(420);
              if (isCancelled()) return;

              // Cập nhật gateZone & điểm ngay, nhưng chưa cắt queue nếu ngay sau đó có KICK
              const enterSet = new Set(gateIds);
              const enteringCards = working.queue.filter((c) =>
                enterSet.has(c.id),
              );
              working.gateZone.push(...enteringCards);
              working.scores = calculateScores(
                working.gateZone,
                working.playerOrder,
              );

              if (hasUpcomingKick(i)) {
                // Giữ nguyên vị trí #3, #4, #5 bằng cách ẩn #1, #2 thay vì cắt mảng ngay
                pendingRemoveIds.push(...gateIds);
                setAnimFx((prev) => ({
                  ...prev,
                  activeNpcIds: [],
                  enteringGateCardIds: [],
                  hiddenCardIds: [...pendingRemoveIds],
                }));
                setDisplayState(cloneState(working));
                await wait(180);
                if (isCancelled()) return;
              } else {
                // Không có KICK đi kèm: dồn hàng luôn
                const removeSet = new Set([...pendingRemoveIds, ...gateIds]);
                working.queue = working.queue.filter(
                  (c) => !removeSet.has(c.id),
                );
                pendingRemoveIds.length = 0;
                setAnimFx((prev) => ({
                  ...prev,
                  activeNpcIds: [],
                  enteringGateCardIds: [],
                  hiddenCardIds: [],
                  screenShake: false,
                }));
                setDisplayState(cloneState(working));
                await wait(360);
                if (isCancelled()) return;
              }
              break;
            }

            case "KICK": {
              const kickedId = event.cardId;
              const kickedCard = findCardInQueue(working, kickedId);
              const enforcerName = tr("npcs.banishName");
              const banishedZoneName = tr("zones.banishedTitle");

              // Pha 2: NPC cửa sau đẩy con #5 ngay tại ô #5 (khi #3, #4 vẫn đứng yên)
              sfx("kick_thunder");
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "KICK",
                activeNpcIds: [event.npcId],
                enforcerVfx: true,
                banishingCardIds: [kickedId],
                cardClips: { [kickedId]: "flee" },
                cardFlipX: { [kickedId]: true },
                cardVfx: { [kickedId]: "dust_spark" },
                screenShake: true,
                hiddenCardIds: [...pendingRemoveIds],
                bannerText: tr("events.kick", {
                  banishNpc: enforcerName,
                  animal: getCardDisplayName(kickedCard, roleText, unitName),
                  banishedTitle: banishedZoneName,
                }),
              });
              await wait(440);
              if (isCancelled()) return;

              // Chuyển con #5 sang banishedZone & ẩn nó đi, đồng thời TẮT screenShake trước khi trượt
              if (kickedCard) {
                working.banishedZone.push(kickedCard);
              }
              pendingRemoveIds.push(kickedId);

              setAnimFx((prev) => ({
                ...prev,
                activeNpcIds: [],
                enforcerVfx: false,
                banishingCardIds: [],
                cardVfx: {},
                screenShake: false,
                hiddenCardIds: [...pendingRemoveIds],
              }));
              setDisplayState(cloneState(working));
              await wait(140);
              if (isCancelled()) return;

              // Pha 3: Dồn mảng queue 1 lần duy nhất -> #3, #4 trượt mượt cùng lúc lên #1, #2
              const removeSet = new Set(pendingRemoveIds);
              working.queue = working.queue.filter(
                (c) => !removeSet.has(c.id),
              );
              pendingRemoveIds.length = 0;

              setAnimFx((prev) => ({
                ...prev,
                hiddenCardIds: [],
                screenShake: false,
                bannerText: tr("events.queueSlide"),
              }));
              setDisplayState(cloneState(working));
              await wait(380);
              break;
            }

            case "DRAW_CARD": {
              const p = working.players[event.playerId];
              if (p) {
                if (p.deck.length > 0) {
                  p.deck.shift();
                }
                const existingIds = new Set(p.hand.map((c) => c.id));
                const newlyDrawn = nextState.players[event.playerId]?.hand.find(
                  (c) => !existingIds.has(c.id),
                );
                if (newlyDrawn) {
                  p.hand.push({ ...newlyDrawn });
                }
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
                bannerText: tr("events.gameOver"),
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
