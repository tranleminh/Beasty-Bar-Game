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

export interface CardChoreography {
  /** Dịch ngang theo đơn vị ô hàng chờ (+1 = tiến 1 ô về phía Cổng #1, -1 = lùi 1 ô về phía #5 / Spawn Box) */
  slotShift?: number;
  y?: number;
  opacity?: number;
  scale?: number;
  /** Thời lượng transition (ms) riêng cho bước này */
  durationMs?: number;
  ease?: "linear" | "easeIn" | "easeOut" | "easeInOut";
  /** Tắt transition (VD đặt vị trí khởi tạo trong Spawn Box ngay frame 0) */
  instant?: boolean;
}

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
  cardReplayNonce: Record<string, number>;
  cardMotion: Record<string, CardChoreography>;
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
  cardReplayNonce: {},
  cardMotion: {},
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

/** Tọa độ ô Spawn Box ngay sát sau ô #5 (index 4). */
const SPAWN_BOX_OUTSIDE_SLOT = 5.15;
/** Biên giữa Spawn Box và rìa phải ô #5 (điểm bắt đầu hiện rõ opacity=1 khi ra / opacity=0 khi vào). */
const SPAWN_EDGE_SLOT = 4.25;
/** Ô #5 (vị trí vào hàng phía sau cùng). */
const ENTRY_QUEUE_SLOT = 4.0;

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
  const replaySeqRef = useRef(1);
  const timersRef = useRef<Set<number>>(new Set());

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current.clear();
  }, []);

  const scaleMs = useCallback((baseMs: number) => {
    const s = speedRef.current;
    // 0.5x = slow-mo soi từng frame, 1x = 1.40 dễ quan sát (UX-01), 1.5x = nhanh
    const factor = s === 0.5 ? 2.0 : s === 1 ? 1.4 : 1 / s;
    return Math.max(40, Math.round(baseMs * factor));
  }, []);

  const scaleClipMs = useCallback((baseMs: number) => {
    // Khớp chính xác thời lượng CSS của sprite clip ở 0.5x / 1x / 1.5x
    const s = speedRef.current;
    return Math.max(40, Math.round(baseMs / Math.max(0.25, s)));
  }, []);

  const rawWait = useCallback((ms: number) => {
    return new Promise<void>((resolve) => {
      const id = window.setTimeout(() => {
        timersRef.current.delete(id);
        resolve();
      }, Math.max(16, Math.round(ms)));
      timersRef.current.add(id);
    });
  }, []);

  const wait = useCallback(
    (baseMs: number) => rawWait(scaleMs(baseMs)),
    [rawWait, scaleMs],
  );

  const waitClip = useCallback(
    (baseMs: number) => rawWait(scaleClipMs(baseMs)),
    [rawWait, scaleClipMs],
  );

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

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const nextReplayNonce = useCallback(() => {
    replaySeqRef.current += 1;
    return replaySeqRef.current;
  }, []);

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
          const type = events[j].type;
          if (type === "KICK") return true;
          if (type !== "ENTER_GATE") return false;
        }
        return false;
      };

      /**
       * Đưa lá bài vừa đánh ra đi từ Invisible Spawn Box (opacity 0 -> 1) bằng clip `move`
       * vào ô #5 (nếu `stopAtEntry = true`) hoặc thẳng vào ô `toIndex`.
       */
      const spawnFromBoxToSlot = async (
        card: CardInstance,
        playerId: CardInstance["ownerId"],
        toIndex: number,
        options?: { stopAtEntry?: boolean; stopAtMidEntry?: boolean; bannerText?: string },
      ): Promise<boolean> => {
        const hand = working.players[playerId]?.hand;
        if (hand) {
          const idx = hand.findIndex((c) => c.id === card.id);
          if (idx !== -1) hand.splice(idx, 1);
          else if (hand.length > 0) hand.pop();
        }
        working.queue.splice(toIndex, 0, { ...card });
        const curIdx = toIndex;

        const spawnShift = -(SPAWN_BOX_OUTSIDE_SLOT - curIdx);
        const edgeShift = -(SPAWN_EDGE_SLOT - curIdx);
        const entryShift = -(ENTRY_QUEUE_SLOT - curIdx);

        // Frame 0: Đặt nhân vật ẩn hoàn toàn bên trong Spawn Box
        setDisplayState(cloneState(working));
        setAnimFx({
          ...EMPTY_ANIM_FX,
          activeEventType: "CARD_PLAYED",
          bannerText: options?.bannerText ?? null,
          cardClips: { [card.id]: "move" },
          cardFlipX: { [card.id]: false },
          cardMotion: {
            [card.id]: {
              slotShift: spawnShift,
              opacity: 0,
              instant: true,
            },
          },
        });
        await rawWait(36);
        if (isCancelled()) return false;

        // Pha A: Bước ra khỏi Spawn Box qua biên ô #5 -> fade opacity 0 -> 1
        const exitMs = scaleMs(280);
        setAnimFx((prev) => ({
          ...prev,
          cardMotion: {
            ...prev.cardMotion,
            [card.id]: {
              slotShift: edgeShift,
              opacity: 1,
              durationMs: exitMs,
              ease: "linear",
            },
          },
        }));
        await rawWait(exitMs);
        if (isCancelled()) return false;

        if (options?.stopAtMidEntry) {
          // Dừng giữa đường tiến vào để nhánh 3 (Thìn 2 vs Thìn 1) bị roar_rear ngắt ngang
          const midShift = edgeShift + Math.min(0.65, Math.abs(edgeShift) * 0.45);
          const midMs = scaleMs(220);
          setAnimFx((prev) => ({
            ...prev,
            cardMotion: {
              ...prev.cardMotion,
              [card.id]: {
                slotShift: midShift,
                opacity: 1,
                durationMs: midMs,
                ease: "linear",
              },
            },
          }));
          await rawWait(midMs);
          return !isCancelled();
        }

        // Pha B: Nếu dừng ở #5 (chuẩn bị roar_front / dash của Thìn) thì chỉ bước nhẹ vào giữa ô #5
        const targetShift = options?.stopAtEntry ? entryShift : 0;
        const distSlots = Math.abs(targetShift - edgeShift);
        if (distSlots > 0.05) {
          const walkMs = scaleMs(Math.round(180 + distSlots * 145));
          setAnimFx((prev) => ({
            ...prev,
            cardMotion: {
              ...prev.cardMotion,
              [card.id]: {
                slotShift: targetShift,
                opacity: 1,
                durationMs: walkMs,
                ease: "easeOut",
              },
            },
          }));
          await rawWait(walkMs);
          if (isCancelled()) return false;
        }

        // Chuyển về idle nếu dừng hẳn tại ô đích (không chuyển nếu chuẩn bị roar_front/dash ngay lập tức)
        if (!options?.stopAtEntry) {
          setAnimFx((prev) => {
            const nextClips = { ...prev.cardClips };
            delete nextClips[card.id];
            const nextMotion = { ...prev.cardMotion };
            delete nextMotion[card.id];
            return {
              ...prev,
              cardClips: nextClips,
              cardMotion: nextMotion,
            };
          });
          await wait(120);
        }
        return !isCancelled();
      };

      /**
       * Quy tắc chung: Mọi con thú bị đẩy lùi (newIdx > oldIdx) sẽ:
       *   Flip quay lưng -> phát `move` lùi về ô mới -> Flip trở lại hướng Cổng -> `idle`.
       */
      const animateQueueMoveWithDirectionalFlips = async (
        nextOrderIds: string[],
        options: {
          actorId?: string;
          actorClip?: SpriteAnimClip;
          actorDashVfx?: boolean;
          screenShake?: boolean;
          actorVfx?: VfxId;
          bannerText?: string | null;
          moveBaseMs?: number;
          initialActorShift?: number;
        },
      ): Promise<boolean> => {
        const prevIdxMap = new Map<string, number>();
        working.queue.forEach((c, idx) => prevIdxMap.set(c.id, idx));

        const nextIdxMap = new Map<string, number>();
        nextOrderIds.forEach((id, idx) => nextIdxMap.set(id, idx));

        const clips: Record<string, SpriteAnimClip> = {};
        const flips: Record<string, boolean> = {};
        const motion: Record<string, CardChoreography> = {};
        const pushedBackIds: string[] = [];

        for (const c of working.queue) {
          const oldI = prevIdxMap.get(c.id) ?? 0;
          const newI = nextIdxMap.get(c.id) ?? oldI;
          if (c.id === options.actorId) {
            clips[c.id] = options.actorClip ?? (newI > oldI ? "move" : "move");
            flips[c.id] = newI > oldI;
          } else if (newI > oldI) {
            // Bị ép di chuyển lùi về phía sau (#5): flip quay lưng + move
            clips[c.id] = "move";
            flips[c.id] = true;
            pushedBackIds.push(c.id);
          } else if (newI < oldI) {
            // Được dồn tiến lên về phía Cổng (#1): giữ hướng mặt + move
            clips[c.id] = "move";
            flips[c.id] = false;
          }
          // Giữ đúng vị trí cũ trong 1 nhịp nếu có initialActorShift (VD Thìn dash từ #5 lên #1)
          motion[c.id] = {
            slotShift:
              c.id === options.actorId && options.initialActorShift !== undefined
                ? -(newI - (ENTRY_QUEUE_SLOT))
                : 0,
            opacity: 1,
            instant: true,
          };
        }

        const actorId = options.actorId;
        const moveMs = scaleMs(options.moveBaseMs ?? 480);

        // Nếu actor bắt đầu ở ô #5 (dash từ #5 lên #1), đặt vị trí xuất phát trước rồi lao đi
        const byId = new Map(working.queue.map((c) => [c.id, c]));
        const nextQueue = nextOrderIds
          .map((id) => byId.get(id))
          .filter((c): c is CardInstance => Boolean(c));

        // Tính lại độ dịch chuyển từng thẻ từ vị trí TRƯỚC reorder sang vị trí SAU reorder
        const preMoveMotion: Record<string, CardChoreography> = {};
        nextQueue.forEach((c, newI) => {
          const oldI = prevIdxMap.get(c.id) ?? newI;
          const startSlot =
            c.id === actorId && options.initialActorShift !== undefined
              ? options.initialActorShift
              : oldI;
          const startShift = -(startSlot - newI);
          preMoveMotion[c.id] = {
            slotShift: startShift,
            opacity: 1,
            instant: true,
          };
        });

        working.queue = nextQueue;
        setDisplayState(cloneState(working));
        setAnimFx({
          ...EMPTY_ANIM_FX,
          activeEventType: "MOVE_POSITION",
          actingCardIds: actorId ? [actorId] : [],
          dashVfxCardIds: options.actorDashVfx && actorId ? [actorId] : [],
          cardVfx:
            options.actorVfx && actorId ? { [actorId]: options.actorVfx } : {},
          cardClips: clips,
          cardFlipX: flips,
          cardMotion: preMoveMotion,
          screenShake: Boolean(options.screenShake),
          bannerText: options.bannerText ?? null,
        });
        await rawWait(36);
        if (isCancelled()) return false;

        // Trượt tất cả các thẻ về vị trí mới (slotShift -> 0)
        const targetMotion: Record<string, CardChoreography> = {};
        for (const c of working.queue) {
          targetMotion[c.id] = {
            slotShift: 0,
            opacity: 1,
            durationMs: moveMs,
            ease:
              c.id === actorId && options.actorDashVfx ? "easeOut" : "easeInOut",
          };
        }
        setAnimFx((prev) => ({
          ...prev,
          screenShake: false,
          cardMotion: targetMotion,
        }));
        await rawWait(moveMs);
        if (isCancelled()) return false;

        // Tới ô đích -> flip những con bị đẩy lùi trở lại hướng Cổng & đưa về idle
        if (pushedBackIds.length > 0 || actorId) {
          setAnimFx((prev) => ({
            ...prev,
            dashVfxCardIds: [],
            cardVfx: {},
            cardClips: {},
            cardFlipX: {},
            cardMotion: {},
            actingCardIds: [],
          }));
          await wait(120);
        }
        return !isCancelled();
      };

      /**
       * Quy tắc chung: Chạy `flee` ngược hướng Cổng thẳng vào Invisible Spawn Box -> fade opacity 1 -> 0.
       * Hỗ trợ giữ nguyên các animation đang phát song song (VD Thìn đang chạy `roar_front` / `roar_rear`).
       */
      const fleeCardsToSpawnBox = async (
        targetIds: string[],
        options?: {
          startShiftById?: Record<string, number>;
          keepActorClip?: {
            actorId: string;
            clip: SpriteAnimClip;
            replayNonce: number;
          };
          vfxById?: Record<string, VfxId>;
          bannerText?: string | null;
          activeEventType?: GameEvent["type"];
          activeNpcIds?: NpcRoleId[];
          enforcerVfx?: boolean;
          screenShake?: boolean;
        },
      ): Promise<boolean> => {
        const validTargets = targetIds.filter((id) =>
          working.queue.some((c) => c.id === id),
        );
        if (validTargets.length === 0) return true;

        const clips: Record<string, SpriteAnimClip> = {};
        const flips: Record<string, boolean> = {};
        const nonces: Record<string, number> = {};
        const phaseAMotion: Record<string, CardChoreography> = {};
        const phaseBMotion: Record<string, CardChoreography> = {};

        let maxDist = 0;
        for (const id of validTargets) {
          const curIdx = working.queue.findIndex((c) => c.id === id);
          const startShift = options?.startShiftById?.[id] ?? 0;
          const visualSlot = curIdx - startShift;
          const edgeShift = -(SPAWN_EDGE_SLOT - curIdx);
          const outsideShift = -(SPAWN_BOX_OUTSIDE_SLOT - curIdx);
          const dist = Math.max(0.25, Math.abs(SPAWN_EDGE_SLOT - visualSlot));
          if (dist > maxDist) maxDist = dist;

          clips[id] = "flee";
          flips[id] = true;
          phaseAMotion[id] = {
            slotShift: edgeShift,
            opacity: 1,
            ease: "easeIn",
          };
          phaseBMotion[id] = {
            slotShift: outsideShift,
            opacity: 0,
            ease: "linear",
          };
        }

        if (options?.keepActorClip) {
          clips[options.keepActorClip.actorId] = options.keepActorClip.clip;
          nonces[options.keepActorClip.actorId] =
            options.keepActorClip.replayNonce;
        }

        const runMs = scaleMs(Math.round(240 + maxDist * 130));
        Object.keys(phaseAMotion).forEach((id) => {
          phaseAMotion[id].durationMs = runMs;
        });

        // Pha A: Flip quay lưng -> chạy flee về tới biên Spawn Box
        setAnimFx((prev) => ({
          ...prev,
          activeEventType: options?.activeEventType ?? "BANISH",
          bannerText:
            options?.bannerText !== undefined
              ? options.bannerText
              : prev.bannerText,
          actingCardIds: options?.keepActorClip
            ? [options.keepActorClip.actorId]
            : prev.actingCardIds,
          activeNpcIds: options?.activeNpcIds ?? prev.activeNpcIds,
          enforcerVfx: Boolean(options?.enforcerVfx),
          screenShake: Boolean(options?.screenShake),
          cardVfx: options?.vfxById ?? prev.cardVfx,
          cardClips: { ...prev.cardClips, ...clips },
          cardFlipX: { ...prev.cardFlipX, ...flips },
          cardReplayNonce: { ...prev.cardReplayNonce, ...nonces },
          cardMotion: { ...prev.cardMotion, ...phaseAMotion },
        }));
        await rawWait(runMs);
        if (isCancelled()) return false;

        // Pha B: Chạm biên Spawn Box -> chạy nốt vào trong hộp & fade opacity 1 -> 0
        const fadeMs = scaleMs(240);
        Object.keys(phaseBMotion).forEach((id) => {
          phaseBMotion[id].durationMs = fadeMs;
        });
        setAnimFx((prev) => ({
          ...prev,
          screenShake: false,
          cardMotion: { ...prev.cardMotion, ...phaseBMotion },
        }));
        await rawWait(fadeMs);
        return !isCancelled();
      };

      try {
        for (let i = 0; i < events.length; i++) {
          if (isCancelled()) return;
          const event = events[i];
          const tr = tRef.current;
          const roleText = getRoleTextRef.current;
          const unitName = tr("zones.unitSingular");
          const sfx = playSfxRef.current;

          // =================================================================
          // CHOREOGRAPHY RIÊNG CỦA THÌN (roleId: 12_apex) — ĐỦ 3 NHÁNH
          // =================================================================
          if (
            event.type === "CARD_PLAYED" &&
            event.card.roleId === "12_apex"
          ) {
            const nextEv = events[i + 1];
            const afterEv = events[i + 2];
            const playerName =
              working.players[event.playerId]?.name ??
              event.playerId.toUpperCase();
            const cardLabel = getCardDisplayName(
              event.card,
              roleText,
              unitName,
            );
            const apexAbility = roleText("12_apex").abilityName;

            // --- NHÁNH 1: Có Khỉ (apex_scare) + chưa có Thìn ---
            if (
              nextEv?.type === "BANISH" &&
              nextEv.style === "apex_scare" &&
              nextEv.actorCardId === event.card.id
            ) {
              sfx("card_play");
              const okSpawn = await spawnFromBoxToSlot(
                event.card,
                event.playerId,
                event.toIndex,
                {
                  stopAtEntry: true,
                  bannerText: tr("events.cardPlayed", {
                    player: playerName,
                    animal: cardLabel,
                    abilityName: apexAbility,
                  }),
                },
              );
              if (!okSpawn) return;

              // Bước 2: Đứng tại #5 phát roar_front (13 frame @ 10 fps ≈ 1200ms)
              const roarNonce = nextReplayNonce();
              const monkeyIds = [...nextEv.targetCardIds];
              const monkeyNames = monkeyIds
                .map((id) =>
                  getCardDisplayName(
                    findCardInQueue(working, id),
                    roleText,
                    unitName,
                  ),
                )
                .join(", ");
              const apexId = event.card.id;
              const entryShift = -(ENTRY_QUEUE_SLOT - event.toIndex);

              // Phát roar_front từ frame 0 (F1); SFX nổ đúng Frame 4 (index 3, +300ms @ 10 fps)
              let roarFrontSfxFired = false;
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "BANISH",
                actingCardIds: [apexId],
                cardClips: { [apexId]: "roar_front" },
                cardFlipX: { [apexId]: false },
                cardReplayNonce: { [apexId]: roarNonce },
                cardMotion: {
                  [apexId]: { slotShift: entryShift, opacity: 1, instant: true },
                },
                bannerText: tr("events.banishCard", {
                  actor: cardLabel,
                  target: monkeyNames,
                  count: monkeyIds.length,
                  abilityName: apexAbility,
                }),
              });

              const roarTotalMs = scaleClipMs(1250);
              const roarCueFrame4Ms = scaleClipMs(300); // Frame 4 (index 3): há miệng gầm
              const roarAfterCueToWaveMs = scaleClipMs(120); // Frame 4 -> 5 (+420ms tổng): sóng âm & Khỉ chạy
              const roarStart = Date.now();
              await rawWait(roarCueFrame4Ms);
              if (isCancelled()) return;

              if (!roarFrontSfxFired) {
                roarFrontSfxFired = true;
                sfx("dragon_roar_front");
              }

              await rawWait(roarAfterCueToWaveMs);
              if (isCancelled()) return;

              // Bước 3: Đúng frame 4-5, đồng loạt Khỉ flip & flee vào Spawn Box trong khi Thìn tiếp tục gầm
              const okFlee = await fleeCardsToSpawnBox(monkeyIds, {
                keepActorClip: {
                  actorId: apexId,
                  clip: "roar_front",
                  replayNonce: roarNonce,
                },
                activeEventType: "BANISH",
                vfxById: Object.fromEntries(
                  monkeyIds.map((id) => [id, "dust_spark" as VfxId]),
                ),
                bannerText: tr("events.banishCard", {
                  actor: cardLabel,
                  target: monkeyNames,
                  count: monkeyIds.length,
                  abilityName: apexAbility,
                }),
              });
              if (!okFlee) return;

              // Xóa Khỉ khỏi hàng chờ (vẫn giữ Thìn đứng tại #5 phát hết roar_front)
              const removedSet = new Set(monkeyIds);
              working.banishedZone.push(
                ...working.queue.filter((c) => removedSet.has(c.id)),
              );
              working.queue = working.queue.filter(
                (c) => !removedSet.has(c.id),
              );
              const updatedApexIdx = working.queue.findIndex(
                (c) => c.id === apexId,
              );
              const updatedEntryShift = -(ENTRY_QUEUE_SLOT - updatedApexIdx);

              setDisplayState(cloneState(working));
              setAnimFx((prev) => ({
                ...prev,
                cardVfx: {},
                cardClips: { [apexId]: "roar_front" },
                cardFlipX: { [apexId]: false },
                cardReplayNonce: { [apexId]: roarNonce },
                cardMotion: {
                  [apexId]: {
                    slotShift: updatedEntryShift,
                    opacity: 1,
                    instant: true,
                  },
                },
              }));

              const elapsed = Date.now() - roarStart;
              if (elapsed < roarTotalMs) {
                await rawWait(roarTotalMs - elapsed);
                if (isCancelled()) return;
              }

              // Bước 4: Sau khi roar_front kết thúc, Thìn dash từ #5 thẳng lên #1; thú khác flip -> move lùi -> flip lại
              if (
                afterEv?.type === "MOVE_POSITION" &&
                afterEv.cardId === apexId
              ) {
                const order = working.queue.map((c) => c.id);
                const curPos = order.indexOf(apexId);
                if (curPos !== -1) {
                  order.splice(curPos, 1);
                  order.splice(afterEv.toIndex, 0, apexId);
                }
                sfx("jump");
                const okDash = await animateQueueMoveWithDirectionalFlips(
                  order,
                  {
                    actorId: apexId,
                    actorClip: "dash",
                    actorDashVfx: true,
                    initialActorShift: ENTRY_QUEUE_SLOT,
                    moveBaseMs: 620,
                    bannerText: tr("events.advance", {
                      actor: cardLabel,
                      abilityName: apexAbility,
                    }),
                  },
                );
                if (!okDash) return;
                i += 2; // Đã xử lý BANISH(apex_scare) + MOVE_POSITION(fly)
              } else {
                setAnimFx(EMPTY_ANIM_FX);
                i += 1;
              }
              continue;
            }

            // --- NHÁNH 3: Đã có sẵn Thìn 1 trong hàng (apex_clash) ---
            if (
              nextEv?.type === "BANISH" &&
              nextEv.style === "apex_clash" &&
              nextEv.actorCardId === event.card.id
            ) {
              const apex2Id = event.card.id;
              const standingApex = working.queue.find(
                (c) => c.id !== apex2Id && c.roleId === "12_apex",
              );
              const toIdx = event.toIndex;

              // Thêm Thìn 2 vào ô trống đầu tiên (`toIdx`) và đặt ẩn trong Spawn Box
              const hand = working.players[event.playerId]?.hand;
              if (hand) {
                const idx = hand.findIndex((c) => c.id === event.card.id);
                if (idx !== -1) hand.splice(idx, 1);
                else if (hand.length > 0) hand.pop();
              }
              working.queue.splice(toIdx, 0, { ...event.card });

              const spawnShift = -(SPAWN_BOX_OUTSIDE_SLOT - toIdx);
              const edgeShift = -(SPAWN_EDGE_SLOT - toIdx);
              const isNearSlot5 = toIdx >= 4;
              // Tốc độ đi bộ đều (linear) xuyên suốt từ lúc rời hộp tới ô trống đầu tiên
              const msPerSlot = scaleMs(340);
              const exitDist = Math.abs(edgeShift - spawnShift);
              const exitMs = Math.max(80, Math.round(exitDist * msPerSlot));

              sfx("card_play");
              setDisplayState(cloneState(working));
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "CARD_PLAYED",
                bannerText: tr("events.cardPlayed", {
                  player: playerName,
                  animal: cardLabel,
                  abilityName: apexAbility,
                }),
                cardClips: { [apex2Id]: "move" },
                cardFlipX: { [apex2Id]: false },
                cardMotion: {
                  [apex2Id]: {
                    slotShift: spawnShift,
                    opacity: 0,
                    instant: true,
                  },
                },
              });
              await rawWait(36);
              if (isCancelled()) return;

              // Bước 1: Thìn 2 bước ra khỏi Spawn Box (đạt opacity=0.35 nếu #5 quá gần, ngược lại opacity=1)
              const triggerOpacity = isNearSlot5 ? 0.35 : 1.0;
              const triggerShift =
                spawnShift + (edgeShift - spawnShift) * triggerOpacity;
              const phaseExitMs = Math.max(
                40,
                Math.round(exitMs * triggerOpacity),
              );

              setAnimFx((prev) => ({
                ...prev,
                cardMotion: {
                  ...prev.cardMotion,
                  [apex2Id]: {
                    slotShift: triggerShift,
                    opacity: triggerOpacity,
                    durationMs: phaseExitMs,
                    ease: "linear",
                  },
                },
              }));
              await rawWait(phaseExitMs);
              if (isCancelled()) return;

              // Bước 2: Kích hoạt roar_rear trên Thìn 1 SONG SONG trong lúc Thìn 2 tiếp tục tiến thẳng tới ô trống `toIdx`
              const roarRearNonce = nextReplayNonce();
              const roarStart = Date.now();
              const roarTotalMs = scaleClipMs(1250);
              const roarCueFrame4Ms = scaleClipMs(300); // Frame 4 (index 3): mắt trắng há miệng -> phát SFX
              const roarAfterCueMs = scaleClipMs(40); // Ngay nhịp gầm (+340ms): ngắt Thìn 2 & chạy flee
              const remainingDist = Math.abs(0 - triggerShift);
              const walkForwardMs = Math.max(
                80,
                Math.round(remainingDist * msPerSlot),
              );
              // Khi còn opacity < 1 (trường hợp #5 rất gần), vẫn fade nốt lên 1.0 trong khi tiến tới ô đích
              const walkStart = Date.now();
              let apex2Arrived = false;
              let roarRearSfxFired = false;

              setAnimFx((prev) => ({
                ...prev,
                activeEventType: "BANISH",
                actingCardIds: standingApex ? [standingApex.id] : [],
                cardClips: {
                  [apex2Id]: "move",
                  ...(standingApex ? { [standingApex.id]: "roar_rear" } : {}),
                },
                cardFlipX: {
                  [apex2Id]: false,
                  ...(standingApex ? { [standingApex.id]: false } : {}),
                },
                cardReplayNonce: standingApex
                  ? { [standingApex.id]: roarRearNonce }
                  : {},
                cardMotion: {
                  [apex2Id]: {
                    slotShift: 0,
                    opacity: 1,
                    durationMs: walkForwardMs,
                    ease: "linear",
                  },
                },
                bannerText: tr("events.apexClash", {
                  actor: cardLabel,
                  abilityName: apexAbility,
                }),
              }));

              // Helper chống dậm chân tại chỗ: nếu Thìn 2 chạm ô đích trước Frame 4 thì lập tức đổi sang idle
              const waitWithAntiTreadmill = async (waitMs: number): Promise<boolean> => {
                if (waitMs <= 0) return true;
                const elapsed = Date.now() - walkStart;
                const remWalk = walkForwardMs - elapsed;
                if (!apex2Arrived && remWalk > 0 && remWalk < waitMs) {
                  await rawWait(remWalk);
                  if (isCancelled()) return false;
                  apex2Arrived = true;
                  setAnimFx((prev) => ({
                    ...prev,
                    cardClips: {
                      ...prev.cardClips,
                      [apex2Id]: "idle",
                    },
                  }));
                  await rawWait(waitMs - remWalk);
                  return !isCancelled();
                }
                await rawWait(waitMs);
                if (isCancelled()) return false;
                if (!apex2Arrived && Date.now() - walkStart >= walkForwardMs) {
                  apex2Arrived = true;
                  setAnimFx((prev) => ({
                    ...prev,
                    cardClips: {
                      ...prev.cardClips,
                      [apex2Id]: "idle",
                    },
                  }));
                }
                return true;
              };

              if (!(await waitWithAntiTreadmill(roarCueFrame4Ms))) return;

              if (!roarRearSfxFired) {
                roarRearSfxFired = true;
                sfx("dragon_roar_rear");
              }

              if (!(await waitWithAntiTreadmill(roarAfterCueMs))) return;

              // Bước 3: Tính đúng tọa độ thực tế theo frame hiện tại (KHÔNG snap về #5!) -> flip 180° -> flee
              const elapsedWalk = Date.now() - walkStart;
              const progress = Math.min(
                1,
                Math.max(0, elapsedWalk / Math.max(1, walkForwardMs)),
              );
              const interruptedShift = triggerShift * (1 - progress);

              const okFlee = await fleeCardsToSpawnBox([apex2Id], {
                startShiftById: { [apex2Id]: interruptedShift },
                keepActorClip: standingApex
                  ? {
                      actorId: standingApex.id,
                      clip: "roar_rear",
                      replayNonce: roarRearNonce,
                    }
                  : undefined,
                activeEventType: "BANISH",
                bannerText: tr("events.apexClash", {
                  actor: cardLabel,
                  abilityName: apexAbility,
                }),
              });
              if (!okFlee) return;

              // Gỡ Thìn 2 khỏi queue -> banishedZone
              const removedApex2 = working.queue.find((c) => c.id === apex2Id);
              if (removedApex2) working.banishedZone.push(removedApex2);
              working.queue = working.queue.filter((c) => c.id !== apex2Id);
              setDisplayState(cloneState(working));

              // Bước 4: Đợi Thìn 1 chạy hết phần thu đầu (3 -> 2 -> 1) của roar_rear rồi về idle
              if (standingApex) {
                setAnimFx((prev) => ({
                  ...prev,
                  actingCardIds: [standingApex.id],
                  cardClips: { [standingApex.id]: "roar_rear" },
                  cardFlipX: { [standingApex.id]: false },
                  cardReplayNonce: { [standingApex.id]: roarRearNonce },
                  cardMotion: {},
                }));
              }
              const elapsed = Date.now() - roarStart;
              if (elapsed < roarTotalMs) {
                await rawWait(roarTotalMs - elapsed);
                if (isCancelled()) return;
              }
              setAnimFx(EMPTY_ANIM_FX);
              i += 1; // Đã xử lý BANISH(apex_clash)
              continue;
            }

            // --- NHÁNH 2: KHÔNG có Khỉ & chưa có Thìn ---
            if (
              nextEv?.type === "MOVE_POSITION" &&
              nextEv.cardId === event.card.id &&
              nextEv.style === "fly"
            ) {
              sfx("card_play");
              const okSpawn = await spawnFromBoxToSlot(
                event.card,
                event.playerId,
                event.toIndex,
                {
                  stopAtEntry: true,
                  bannerText: tr("events.cardPlayed", {
                    player: playerName,
                    animal: cardLabel,
                    abilityName: apexAbility,
                  }),
                },
              );
              if (!okSpawn) return;

              const order = working.queue.map((c) => c.id);
              const curPos = order.indexOf(event.card.id);
              if (curPos !== -1) {
                order.splice(curPos, 1);
                order.splice(nextEv.toIndex, 0, event.card.id);
              }
              sfx("jump");
              const okDash = await animateQueueMoveWithDirectionalFlips(order, {
                actorId: event.card.id,
                actorClip: "dash",
                actorDashVfx: true,
                initialActorShift: ENTRY_QUEUE_SLOT,
                moveBaseMs: 620,
                bannerText: tr("events.advance", {
                  actor: cardLabel,
                  abilityName: apexAbility,
                }),
              });
              if (!okDash) return;
              i += 1; // Đã xử lý MOVE_POSITION(fly)
              continue;
            }

            // Trường hợp hàng đang trống hoàn toàn: Thìn đi từ Spawn Box tới #5 rồi dash lên #1
            if (working.queue.length === 0) {
              sfx("card_play");
              const okSpawn = await spawnFromBoxToSlot(
                event.card,
                event.playerId,
                event.toIndex,
                {
                  stopAtEntry: true,
                  bannerText: tr("events.cardPlayed", {
                    player: playerName,
                    animal: cardLabel,
                    abilityName: apexAbility,
                  }),
                },
              );
              if (!okSpawn) return;

              sfx("jump");
              const okDash = await animateQueueMoveWithDirectionalFlips(
                [event.card.id],
                {
                  actorId: event.card.id,
                  actorClip: "dash",
                  actorDashVfx: true,
                  initialActorShift: ENTRY_QUEUE_SLOT,
                  moveBaseMs: 620,
                  bannerText: tr("events.advance", {
                    actor: cardLabel,
                    abilityName: apexAbility,
                  }),
                },
              );
              if (!okDash) return;
              continue;
            }
          }

          // =================================================================
          // CÁC EVENT CHUNG CHO MỌI CON THÚ
          // =================================================================
          switch (event.type) {
            case "CARD_PLAYED": {
              const playerName =
                working.players[event.playerId]?.name ??
                event.playerId.toUpperCase();
              sfx("card_play");
              const okSpawn = await spawnFromBoxToSlot(
                event.card,
                event.playerId,
                event.toIndex,
                {
                  bannerText: tr("events.cardPlayed", {
                    player: playerName,
                    animal: getCardDisplayName(event.card, roleText, unitName),
                    abilityName: roleText(event.card.roleId).abilityName,
                  }),
                },
              );
              if (!okSpawn) return;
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
              const isApexDash =
                actor?.roleId === "12_apex" && event.style === "fly";

              const order = working.queue.map((c) => c.id);
              const curIdx = order.indexOf(event.cardId);
              if (curIdx !== -1) {
                const [moved] = order.splice(curIdx, 1);
                order.splice(event.toIndex, 0, moved);
              }

              sfx(isCharge ? "impact" : "jump");
              const okMove = await animateQueueMoveWithDirectionalFlips(order, {
                actorId: event.cardId,
                actorClip: isApexDash ? "dash" : "move",
                actorDashVfx: isApexDash,
                actorVfx: isApexDash ? undefined : "dust_spark",
                screenShake: isCharge,
                moveBaseMs: isApexDash ? 620 : 480,
                bannerText: tr("events.advance", {
                  actor: getCardDisplayName(actor, roleText, unitName),
                  abilityName: actor ? roleText(actor.roleId).abilityName : "",
                }),
              });
              if (!okMove) return;
              break;
            }

            case "SKIP_OVER": {
              const actor = findCardInQueue(working, event.cardId);
              const order = working.queue.map((c) => c.id);
              const curIdx = order.indexOf(event.cardId);
              if (curIdx !== -1) {
                const [jumper] = order.splice(curIdx, 1);
                order.splice(event.toIndex, 0, jumper);
              }
              sfx("jump");
              const okSkip = await animateQueueMoveWithDirectionalFlips(order, {
                actorId: event.cardId,
                actorClip: "move",
                actorVfx: "dust_spark",
                moveBaseMs: 500,
                bannerText: tr("events.advance", {
                  actor: getCardDisplayName(actor, roleText, unitName),
                  abilityName: actor ? roleText(actor.roleId).abilityName : "",
                }),
              });
              if (!okSkip) return;
              break;
            }

            case "SORT_QUEUE": {
              const actor = findCardInQueue(working, event.actorCardId);
              sfx("jump");
              const okSort = await animateQueueMoveWithDirectionalFlips(
                [...event.newQueueOrder],
                {
                  actorId: event.actorCardId,
                  actorClip: "move",
                  moveBaseMs: 540,
                  bannerText: tr("events.sortQueue", {
                    actor: getCardDisplayName(actor, roleText, unitName),
                    abilityName: actor ? roleText(actor.roleId).abilityName : "",
                  }),
                },
              );
              if (!okSort) return;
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
              await wait(240);
              if (isCancelled()) return;

              const oldRev = Boolean(working.stageReversed);
              const newRev = !oldRev;
              const visualCol = (idx: number, rev: boolean) =>
                rev ? idx : 4 - idx;

              const oldIdxMap = new Map<string, number>();
              working.queue.forEach((c, idx) => oldIdxMap.set(c.id, idx));

              const byId = new Map(working.queue.map((c) => [c.id, c]));
              const nextQueue = event.newQueueOrder
                .map((id) => byId.get(id))
                .filter((c): c is CardInstance => Boolean(c));

              const preMotion: Record<string, CardChoreography> = {};
              const moveClips: Record<string, SpriteAnimClip> = {};
              const moveFlips: Record<string, boolean> = {};
              const targetMotion: Record<string, CardChoreography> = {};
              const slideMs = scaleMs(540);
              let anyMoved = false;

              nextQueue.forEach((c, newIdx) => {
                const oldIdx = oldIdxMap.get(c.id) ?? newIdx;
                const dxCols =
                  visualCol(oldIdx, oldRev) - visualCol(newIdx, newRev);
                if (dxCols !== 0) {
                  anyMoved = true;
                  const newTowardGateSign = newRev ? -1 : 1;
                  const startShift = dxCols * newTowardGateSign;
                  moveClips[c.id] = "move";
                  // Hướng mặt về phía Cổng mới (chiều di chuyển)
                  moveFlips[c.id] = false;
                  preMotion[c.id] = {
                    slotShift: startShift,
                    opacity: 1,
                    instant: true,
                  };
                  targetMotion[c.id] = {
                    slotShift: 0,
                    opacity: 1,
                    durationMs: slideMs,
                    ease: "easeInOut",
                  };
                }
              });

              working.queue = nextQueue;
              working.stageReversed = newRev;
              setDisplayState(cloneState(working));

              if (anyMoved) {
                setAnimFx((prev) => ({
                  ...prev,
                  screenShake: false,
                  cardClips: moveClips,
                  cardFlipX: moveFlips,
                  cardMotion: preMotion,
                }));
                await rawWait(36);
                if (isCancelled()) return;

                sfx("jump");
                setAnimFx((prev) => ({
                  ...prev,
                  cardMotion: targetMotion,
                }));
                await rawWait(slideMs);
                if (isCancelled()) return;

                setAnimFx((prev) => ({
                  ...prev,
                  actingCardIds: [],
                  cardClips: {},
                  cardFlipX: {},
                  cardMotion: {},
                }));
                await wait(100);
              } else {
                setAnimFx((prev) => ({ ...prev, screenShake: false }));
                await wait(260);
              }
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

              if (event.style === "firecracker") sfx("firecracker");
              else if (event.style === "crow") sfx("rooster_banish");
              else sfx("impact");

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

              const actorClip: SpriteAnimClip | undefined =
                event.style === "crow"
                  ? "crow"
                  : event.style === "apex_scare"
                    ? "roar_front"
                    : undefined;

              const okFlee = await fleeCardsToSpawnBox(
                [...event.targetCardIds],
                {
                  keepActorClip: actorClip
                    ? {
                        actorId: event.actorCardId,
                        clip: actorClip,
                        replayNonce: nextReplayNonce(),
                      }
                    : undefined,
                  activeEventType: "BANISH",
                  vfxById: targetVfx,
                  screenShake:
                    event.style === "firecracker" || event.style === "chase",
                  bannerText: tr("events.banishCard", {
                    actor: getCardDisplayName(actor, roleText, unitName),
                    target: banishedTargets,
                    count: event.targetCardIds.length,
                    abilityName: actor ? roleText(actor.roleId).abilityName : "",
                  }),
                },
              );
              if (!okFlee) return;

              const removedSet = new Set(event.targetCardIds);
              working.banishedZone.push(
                ...working.queue.filter((c) => removedSet.has(c.id)),
              );
              working.queue = working.queue.filter(
                (c) => !removedSet.has(c.id),
              );

              setAnimFx(EMPTY_ANIM_FX);
              setDisplayState(cloneState(working));
              await wait(240);
              break;
            }

            case "ENTER_GATE": {
              const gateName = tr("zones.gateTitle");
              const gateIds = [...event.cardIds];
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
                pendingRemoveIds.push(...gateIds);
                setAnimFx((prev) => ({
                  ...prev,
                  activeNpcIds: [],
                  enteringGateCardIds: [],
                  hiddenCardIds: [...pendingRemoveIds],
                }));
                setDisplayState(cloneState(working));
                await wait(160);
                if (isCancelled()) return;
              } else {
                const removeSet = new Set([...pendingRemoveIds, ...gateIds]);
                const oldIdxMap = new Map<string, number>();
                working.queue.forEach((c, idx) => oldIdxMap.set(c.id, idx));
                working.queue = working.queue.filter(
                  (c) => !removeSet.has(c.id),
                );
                pendingRemoveIds.length = 0;

                const slideClips: Record<string, SpriteAnimClip> = {};
                const preMotion: Record<string, CardChoreography> = {};
                const targetMotion: Record<string, CardChoreography> = {};
                const slideMs = scaleMs(400);
                let anySlide = false;
                working.queue.forEach((c, newIdx) => {
                  const oldIdx = oldIdxMap.get(c.id) ?? newIdx;
                  if (newIdx !== oldIdx) {
                    anySlide = true;
                    slideClips[c.id] = "move";
                    preMotion[c.id] = {
                      slotShift: -(oldIdx - newIdx),
                      opacity: 1,
                      instant: true,
                    };
                    targetMotion[c.id] = {
                      slotShift: 0,
                      opacity: 1,
                      durationMs: slideMs,
                      ease: "easeOut",
                    };
                  }
                });

                setDisplayState(cloneState(working));
                if (anySlide) {
                  setAnimFx({
                    ...EMPTY_ANIM_FX,
                    cardClips: slideClips,
                    cardMotion: preMotion,
                  });
                  await rawWait(36);
                  if (isCancelled()) return;
                  setAnimFx((prev) => ({
                    ...prev,
                    cardMotion: targetMotion,
                  }));
                  await rawWait(slideMs);
                  if (isCancelled()) return;
                }
                setAnimFx(EMPTY_ANIM_FX);
                await wait(120);
                if (isCancelled()) return;
              }
              break;
            }

            case "KICK": {
              const kickedId = event.cardId;
              const kickedCard = findCardInQueue(working, kickedId);
              const enforcerName = tr("npcs.banishName");
              const banishedZoneName = tr("zones.banishedTitle");

              sfx("kick_thunder");
              // Quy tắc chung mục 4: bị đuổi do đứng cuối hàng (#5) khi full -> flip -> flee vào Spawn Box -> fade 1 -> 0
              const okKick = await fleeCardsToSpawnBox([kickedId], {
                activeEventType: "KICK",
                activeNpcIds: [event.npcId],
                enforcerVfx: true,
                screenShake: true,
                vfxById: { [kickedId]: "dust_spark" },
                bannerText: tr("events.kick", {
                  banishNpc: enforcerName,
                  animal: getCardDisplayName(kickedCard, roleText, unitName),
                  banishedTitle: banishedZoneName,
                }),
              });
              if (!okKick) return;

              if (kickedCard) {
                working.banishedZone.push(kickedCard);
              }
              pendingRemoveIds.push(kickedId);

              // Dồn toàn bộ #3, #4 trượt mượt lên #1, #2 kèm animation move
              const removeSet = new Set(pendingRemoveIds);
              const oldIdxMap = new Map<string, number>();
              working.queue.forEach((c, idx) => oldIdxMap.set(c.id, idx));
              working.queue = working.queue.filter(
                (c) => !removeSet.has(c.id),
              );
              pendingRemoveIds.length = 0;

              const slideClips: Record<string, SpriteAnimClip> = {};
              const preMotion: Record<string, CardChoreography> = {};
              const targetMotion: Record<string, CardChoreography> = {};
              const slideMs = scaleMs(420);
              let anySlide = false;
              working.queue.forEach((c, newIdx) => {
                const oldIdx = oldIdxMap.get(c.id) ?? newIdx;
                if (newIdx !== oldIdx) {
                  anySlide = true;
                  slideClips[c.id] = "move";
                  preMotion[c.id] = {
                    slotShift: -(oldIdx - newIdx),
                    opacity: 1,
                    instant: true,
                  };
                  targetMotion[c.id] = {
                    slotShift: 0,
                    opacity: 1,
                    durationMs: slideMs,
                    ease: "easeOut",
                  };
                }
              });

              setDisplayState(cloneState(working));
              if (anySlide) {
                setAnimFx({
                  ...EMPTY_ANIM_FX,
                  bannerText: tr("events.queueSlide"),
                  cardClips: slideClips,
                  cardMotion: preMotion,
                });
                await rawWait(36);
                if (isCancelled()) return;
                setAnimFx((prev) => ({
                  ...prev,
                  cardMotion: targetMotion,
                }));
                await rawWait(slideMs);
                if (isCancelled()) return;
              }
              setAnimFx({
                ...EMPTY_ANIM_FX,
                bannerText: tr("events.queueSlide"),
              });
              await wait(120);
              break;
            }

            case "DRAW_CARD": {
              const p = working.players[event.playerId];
              if (p) {
                if (p.deck.length > 0) p.deck.shift();
                const existingIds = new Set(p.hand.map((c) => c.id));
                const newlyDrawn = nextState.players[event.playerId]?.hand.find(
                  (c) => !existingIds.has(c.id),
                );
                if (newlyDrawn) p.hand.push({ ...newlyDrawn });
              }
              setDisplayState(cloneState(working));
              await wait(160);
              break;
            }

            case "GAME_OVER": {
              sfx("victory");
              setAnimFx({
                ...EMPTY_ANIM_FX,
                activeEventType: "GAME_OVER",
                bannerText: tr("events.gameOver"),
              });
              await wait(480);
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
    [clearAllTimers, nextReplayNonce, rawWait, scaleClipMs, scaleMs, wait],
  );

  return {
    displayState,
    isAnimating,
    animFx,
    playTurnSequence,
    cancelAnimation,
  };
}
