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
  ease?: "linear" | "easeIn" | "easeOut" | "easeInOut" | "accelerate";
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
/** Tốc độ di chuyển đều (ms/ô, trước scaleMs) khi đi từ Spawn Box vào ô trống & các pha move của Rồng. */
const MOVE_MS_PER_SLOT = 196; // ~275ms/ô ở tốc độ 1x (factor 1.4)
/** Thời lượng chính xác clip 13 frame @ 10fps của roar_front / roar_rear (trước scaleClipMs). */
const ROAR_CLIP_BASE_MS = 1200;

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

        // Tốc độ di chuyển hằng số (linear) xuyên suốt từ Spawn Box đến ô đích cho MỌI linh thú
        const msPerSlot = scaleMs(MOVE_MS_PER_SLOT);
        const exitDist = Math.abs(edgeShift - spawnShift);
        const exitMs = Math.max(40, Math.round(exitDist * msPerSlot));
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
          const midDist = Math.abs(midShift - edgeShift);
          const midMs = Math.max(40, Math.round(midDist * msPerSlot));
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

        // Pha B: Tiếp tục đi thẳng cùng 1 tốc độ hằng số (`msPerSlot`, linear) vào đúng ô đích
        const targetShift = options?.stopAtEntry ? entryShift : 0;
        const distSlots = Math.abs(targetShift - edgeShift);
        if (distSlots > 0.05) {
          const walkMs = Math.max(40, Math.round(distSlots * msPerSlot));
          setAnimFx((prev) => ({
            ...prev,
            cardMotion: {
              ...prev.cardMotion,
              [card.id]: {
                slotShift: targetShift,
                opacity: 1,
                durationMs: walkMs,
                ease: "linear",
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

      const calcFleeTiming = (distSlots: number) => {
        const safeDist = Math.max(0.4, distSlots);
        // Tăng tốc dần rõ rệt & nhanh hơn hẳn MOVE (179 -> ~251 ms/ô @ 1x)
        const runMs = scaleMs(Math.round(90 + safeDist * 105));
        const fadeDist = Math.max(0.1, SPAWN_BOX_OUTSIDE_SLOT - SPAWN_EDGE_SLOT);
        // Pha biến mất giữ tốc độ cuối pha A (mượt hơn, không gắt)
        const fadeMs = Math.max(
          scaleMs(105),
          Math.round(runMs * (fadeDist / Math.max(0.9, safeDist)) * 0.78),
        );
        return { runMs, fadeMs };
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
            ease: "accelerate",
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

        const { runMs, fadeMs } = calcFleeTiming(maxDist);
        Object.keys(phaseAMotion).forEach((id) => {
          phaseAMotion[id].durationMs = runMs;
        });

        // Pha A: Flip quay lưng -> chạy flee tăng tốc về tới biên Spawn Box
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

        // Pha B: Chạm biên Spawn Box -> lao nốt ở tốc độ đỉnh vào trong hộp & fade opacity 1 -> 0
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
          // CHOREOGRAPHY RIÊNG CỦA THÌN (roleId: 12_apex) — ƯU TIÊN 3 NHÁNH:
          //   1. Đã có Thìn 1 trong hàng (apex_clash) — KỂ CẢ KHI CÓ KHỈ (1A / 1B)
          //   2. Chưa có Thìn 1, CÓ Khỉ (apex_scare)
          //   3. Chưa có Thìn 1, KHÔNG có Khỉ (fly hoặc hàng trống)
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

            // --- NHÁNH 1: ĐÃ có sẵn Thìn 1 trong hàng (LUÔN ưu tiên TRƯỚC nhánh Có Khỉ!) ---
            if (
              nextEv?.type === "BANISH" &&
              nextEv.style === "apex_clash" &&
              nextEv.actorCardId === event.card.id
            ) {
              const apex2Id = event.card.id;
              const d1Idx = working.queue.findIndex(
                (c) => c.roleId === "12_apex",
              );
              const standingApex =
                d1Idx !== -1 ? working.queue[d1Idx] : undefined;
              const behindD1Idx = d1Idx !== -1 ? d1Idx + 1 : event.toIndex;
              // Mọi thú đứng sau lưng Thìn 1 (kể cả Khỉ — KHÔNG kích hoạt roar_front!)
              const trailingIds =
                d1Idx !== -1
                  ? working.queue.slice(d1Idx + 1).map((c) => c.id)
                  : [];
              const toIdx = event.toIndex;

              // Thêm Thìn 2 vào ô trống đầu tiên (`toIdx`) trong hàng chờ và đặt ẩn trong Spawn Box
              const hand = working.players[event.playerId]?.hand;
              if (hand) {
                const idx = hand.findIndex((c) => c.id === event.card.id);
                if (idx !== -1) hand.splice(idx, 1);
                else if (hand.length > 0) hand.pop();
              }
              working.queue.splice(toIdx, 0, { ...event.card });

              const spawnShift = -(SPAWN_BOX_OUTSIDE_SLOT - toIdx);
              const edgeShift = -(SPAWN_EDGE_SLOT - toIdx);
              const msPerSlot = scaleMs(MOVE_MS_PER_SLOT);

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

              // === TRƯỜNG HỢP 1A: CÓ ít nhất 1 thú đứng sau lưng Thìn 1 (bao gồm cả Khỉ!) ===
              if (trailingIds.length > 0 && standingApex) {
                const lastOccupiedIdx = d1Idx + trailingIds.length;
                const approachSlot = Math.min(4, lastOccupiedIdx + 1);
                const approachShift = -(approachSlot - toIdx);
                const exitMs = Math.max(
                  80,
                  Math.round(Math.abs(edgeShift - spawnShift) * msPerSlot),
                );
                const walkApproachDist = Math.abs(approachShift - edgeShift);
                const walkApproachMs =
                  walkApproachDist > 0.05
                    ? Math.max(80, Math.round(walkApproachDist * msPerSlot))
                    : 0;

                // Bước 1: Rời Spawn Box (opacity 0 -> 1) và move tới `approachSlot` (= lastOccupied + 1, tối đa #5)
                setAnimFx((prev) => ({
                  ...prev,
                  cardMotion: {
                    ...prev.cardMotion,
                    [apex2Id]: {
                      slotShift: edgeShift,
                      opacity: 1,
                      durationMs: exitMs,
                      ease: "linear",
                    },
                  },
                }));
                await rawWait(exitMs);
                if (isCancelled()) return;

                if (walkApproachMs > 0) {
                  setAnimFx((prev) => ({
                    ...prev,
                    cardMotion: {
                      ...prev.cardMotion,
                      [apex2Id]: {
                        slotShift: approachShift,
                        opacity: 1,
                        durationMs: walkApproachMs,
                        ease: "linear",
                      },
                    },
                  }));
                  await rawWait(walkApproachMs);
                  if (isCancelled()) return;
                }

                // Bước 2 + 3 + 4: Dash chen vào `behindD1Idx` + visual-only shift (không đổi state, không kick #5!)
                //                 + gối đầu `roar_rear` sớm ~300ms để Frame 4 khớp đúng lúc Thìn 2 áp sát!
                const behindShift = -(behindD1Idx - toIdx);
                const dashTotalMs = Math.max(
                  scaleClipMs(380),
                  scaleMs(520),
                );
                const roarLeadMs = scaleClipMs(300); // F1 -> F4 của roar_rear
                const preRoarDashMs = Math.max(40, dashTotalMs - roarLeadMs);
                const trailingShiftMs = Math.max(
                  120,
                  Math.min(preRoarDashMs, Math.round(dashTotalMs * 0.72)),
                );
                const roarRearNonce = nextReplayNonce();
                const roarTotalMs = scaleClipMs(1250);
                let roarRearSfxFired = false;

                const dashClips: Record<string, SpriteAnimClip> = {
                  [apex2Id]: "dash",
                };
                const dashFlips: Record<string, boolean> = {
                  [apex2Id]: false,
                };
                const dashMotion: Record<string, CardChoreography> = {
                  [apex2Id]: {
                    slotShift: behindShift,
                    opacity: 1,
                    durationMs: dashTotalMs,
                    ease: "easeOut",
                  },
                };
                // Xô dịch tạm thời: các thú từ `behindD1Idx`..`lastOccupied` (kể cả Khỉ!) flip -> move lùi 1 ô
                // Đảm bảo hoàn tất trượt trước khi `preRoarDashMs` kết thúc để không chuyển `idle` giữa đường
                for (const tid of trailingIds) {
                  dashClips[tid] = "move";
                  dashFlips[tid] = true;
                  dashMotion[tid] = {
                    slotShift: -1,
                    opacity: 1,
                    durationMs: trailingShiftMs,
                    ease: "easeOut",
                  };
                }

                sfx("jump");
                setAnimFx({
                  ...EMPTY_ANIM_FX,
                  activeEventType: "BANISH",
                  actingCardIds: [standingApex.id, apex2Id],
                  dashVfxCardIds: [apex2Id],
                  cardClips: dashClips,
                  cardFlipX: dashFlips,
                  cardMotion: dashMotion,
                  bannerText: tr("events.apexClash", {
                    actor: cardLabel,
                    abilityName: apexAbility,
                  }),
                });
                await rawWait(preRoarDashMs);
                if (isCancelled()) return;

                // Gối đầu: Thìn 1 bắt đầu roar_rear sớm ~300ms trước khi Thìn 2 chạm `behindD1Idx`
                const roarStart = Date.now();
                const settledTrailClips: Record<string, SpriteAnimClip> = {};
                const settledTrailFlips: Record<string, boolean> = {};
                for (const tid of trailingIds) {
                  settledTrailClips[tid] = "idle";
                  settledTrailFlips[tid] = false;
                }
                setAnimFx((prev) => ({
                  ...prev,
                  cardClips: {
                    ...prev.cardClips,
                    ...settledTrailClips,
                    [standingApex.id]: "roar_rear",
                  },
                  cardFlipX: {
                    ...prev.cardFlipX,
                    ...settledTrailFlips,
                    [standingApex.id]: false,
                  },
                  cardReplayNonce: {
                    ...prev.cardReplayNonce,
                    [standingApex.id]: roarRearNonce,
                  },
                }));
                await rawWait(roarLeadMs);
                if (isCancelled()) return;

                // Bước 5: Đúng Frame 4 của roar_rear (mắt trắng há miệng + SFX) -> Thìn 2 flip 180° flee vào Spawn Box
                if (!roarRearSfxFired) {
                  roarRearSfxFired = true;
                  sfx("dragon_roar_rear");
                }

                const edgeBackShift = -(SPAWN_EDGE_SLOT - toIdx);
                const outsideBackShift = -(SPAWN_BOX_OUTSIDE_SLOT - toIdx);
                const fleeDist = Math.max(
                  0.4,
                  Math.abs(SPAWN_EDGE_SLOT - behindD1Idx),
                );
                const { runMs: fleeRunMs, fadeMs: fleeFadeMs } =
                  calcFleeTiming(fleeDist);
                const returnDelayMs = Math.min(fleeRunMs, scaleMs(120));
                const returnMs = scaleMs(280);

                // Tắt dashVfx, bật flee tăng tốc cho Thìn 2 & vẫn giữ roar_rear cho Thìn 1
                setAnimFx((prev) => ({
                  ...prev,
                  dashVfxCardIds: [],
                  cardClips: {
                    ...prev.cardClips,
                    [apex2Id]: "flee",
                    [standingApex.id]: "roar_rear",
                  },
                  cardFlipX: {
                    ...prev.cardFlipX,
                    [apex2Id]: true,
                    [standingApex.id]: false,
                  },
                  cardReplayNonce: {
                    ...prev.cardReplayNonce,
                    [standingApex.id]: roarRearNonce,
                  },
                  cardMotion: {
                    ...prev.cardMotion,
                    [apex2Id]: {
                      slotShift: edgeBackShift,
                      opacity: 1,
                      durationMs: fleeRunMs,
                      ease: "accelerate",
                    },
                  },
                }));

                await rawWait(returnDelayMs);
                if (isCancelled()) return;

                // Ngay khi Thìn 2 rời khỏi vùng `behindD1Idx`, toàn bộ thú bị đẩy tạm (kể cả Khỉ)
                // move tiến lên 1 ô (KHÔNG flip, hướng mặt về Cổng!) trở về đúng vị trí ban đầu
                const returnClips: Record<string, SpriteAnimClip> = {};
                const returnFlips: Record<string, boolean> = {};
                const returnMotion: Record<string, CardChoreography> = {};
                for (const tid of trailingIds) {
                  returnClips[tid] = "move";
                  returnFlips[tid] = false;
                  returnMotion[tid] = {
                    slotShift: 0,
                    opacity: 1,
                    durationMs: returnMs,
                    ease: "easeOut",
                  };
                }
                setAnimFx((prev) => ({
                  ...prev,
                  cardClips: { ...prev.cardClips, ...returnClips },
                  cardFlipX: { ...prev.cardFlipX, ...returnFlips },
                  cardMotion: { ...prev.cardMotion, ...returnMotion },
                }));

                const remRunMs = Math.max(0, fleeRunMs - returnDelayMs);
                if (remRunMs > 0) {
                  await rawWait(remRunMs);
                  if (isCancelled()) return;
                }

                // Tới biên Spawn Box -> fade Thìn 2 opacity 1 -> 0
                setAnimFx((prev) => ({
                  ...prev,
                  cardMotion: {
                    ...prev.cardMotion,
                    [apex2Id]: {
                      slotShift: outsideBackShift,
                      opacity: 0,
                      durationMs: fleeFadeMs,
                      ease: "linear",
                    },
                  },
                }));
                await rawWait(fleeFadeMs);
                if (isCancelled()) return;

                // Gỡ Thìn 2 khỏi queue -> banishedZone, các thú đã về chỗ -> idle
                const removedApex2 = working.queue.find(
                  (c) => c.id === apex2Id,
                );
                if (removedApex2) working.banishedZone.push(removedApex2);
                working.queue = working.queue.filter((c) => c.id !== apex2Id);
                setDisplayState(cloneState(working));

                setAnimFx((prev) => ({
                  ...prev,
                  actingCardIds: [standingApex.id],
                  dashVfxCardIds: [],
                  cardClips: { [standingApex.id]: "roar_rear" },
                  cardFlipX: { [standingApex.id]: false },
                  cardReplayNonce: { [standingApex.id]: roarRearNonce },
                  cardMotion: {},
                }));

                const elapsed = Date.now() - roarStart;
                if (elapsed < roarTotalMs) {
                  await rawWait(roarTotalMs - elapsed);
                  if (isCancelled()) return;
                }
                setAnimFx(EMPTY_ANIM_FX);
                i += 1;
                continue;
              }

              // === TRƯỜNG HỢP 1B: KHÔNG có thú nào đứng sau lưng Thìn 1 ===
              const exitDist = Math.abs(edgeShift - spawnShift);
              const exitMs = Math.max(80, Math.round(exitDist * msPerSlot));
              const roarLeadMs = scaleClipMs(300); // F1 -> F4 của roar_rear
              const isNearSlot5 = toIdx >= 4;
              const triggerOpacity = isNearSlot5 ? 0.35 : 1.0;
              const totalWalkToBehind = Math.abs(0 - spawnShift);
              const startShiftAfterExit =
                spawnShift + (edgeShift - spawnShift) * triggerOpacity;
              const walkRemainingDist = Math.abs(0 - startShiftAfterExit);
              const walkRemainingMs = Math.max(
                80,
                Math.round(walkRemainingDist * msPerSlot),
              );

              // Nếu quãng đường còn lại dài hơn roarLeadMs, đợi Thìn 2 đi tới đúng cách `behindD1Slot` ~300ms mới gầm
              const phaseExitMs = Math.max(
                40,
                Math.round(exitMs * triggerOpacity),
              );
              setAnimFx((prev) => ({
                ...prev,
                cardMotion: {
                  ...prev.cardMotion,
                  [apex2Id]: {
                    slotShift: startShiftAfterExit,
                    opacity: triggerOpacity,
                    durationMs: phaseExitMs,
                    ease: "linear",
                  },
                },
              }));
              await rawWait(phaseExitMs);
              if (isCancelled()) return;

              const walkStart = Date.now();
              let apex2Arrived = false;
              let roarRearSfxFired = false;
              const roarRearNonce = nextReplayNonce();
              const roarTotalMs = scaleClipMs(1250);
              const preRoarWalkMs = Math.max(0, walkRemainingMs - roarLeadMs);

              // Bắt đầu đi thẳng mạch (linear, KHÔNG dash!) hướng về `behindD1Slot`
              setAnimFx((prev) => ({
                ...prev,
                cardMotion: {
                  ...prev.cardMotion,
                  [apex2Id]: {
                    slotShift: 0,
                    opacity: 1,
                    durationMs: walkRemainingMs,
                    ease: "linear",
                  },
                },
              }));

              if (preRoarWalkMs > 40) {
                await rawWait(preRoarWalkMs);
                if (isCancelled()) return;
              }

              // Kích hoạt roar_rear song song khi Thìn 2 còn cách `behindD1Slot` ~300ms (hoặc ngay khi ra hộp nếu #5 quá gần)
              const roarStart = Date.now();
              setAnimFx((prev) => ({
                ...prev,
                activeEventType: "BANISH",
                actingCardIds: standingApex ? [standingApex.id] : [],
                cardClips: {
                  ...prev.cardClips,
                  [apex2Id]: apex2Arrived ? "idle" : "move",
                  ...(standingApex ? { [standingApex.id]: "roar_rear" } : {}),
                },
                cardFlipX: {
                  ...prev.cardFlipX,
                  [apex2Id]: false,
                  ...(standingApex ? { [standingApex.id]: false } : {}),
                },
                cardReplayNonce: standingApex
                  ? { [standingApex.id]: roarRearNonce }
                  : {},
                bannerText: tr("events.apexClash", {
                  actor: cardLabel,
                  abilityName: apexAbility,
                }),
              }));

              const waitWithAntiTreadmill = async (
                waitMs: number,
              ): Promise<boolean> => {
                if (waitMs <= 0) return true;
                const elapsedW = Date.now() - walkStart;
                const remW = walkRemainingMs - elapsedW;
                if (!apex2Arrived && remW > 0 && remW < waitMs) {
                  await rawWait(remW);
                  if (isCancelled()) return false;
                  apex2Arrived = true;
                  setAnimFx((prev) => ({
                    ...prev,
                    cardClips: { ...prev.cardClips, [apex2Id]: "idle" },
                  }));
                  await rawWait(waitMs - remW);
                  return !isCancelled();
                }
                await rawWait(waitMs);
                if (isCancelled()) return false;
                if (!apex2Arrived && Date.now() - walkStart >= walkRemainingMs) {
                  apex2Arrived = true;
                  setAnimFx((prev) => ({
                    ...prev,
                    cardClips: { ...prev.cardClips, [apex2Id]: "idle" },
                  }));
                }
                return true;
              };

              if (!(await waitWithAntiTreadmill(roarLeadMs))) return;

              // Đúng Frame 4: nổ SFX & ngắt chuyển động tiến tại đúng tọa độ x thực tế -> flip 180° -> flee
              if (!roarRearSfxFired) {
                roarRearSfxFired = true;
                sfx("dragon_roar_rear");
              }

              const elapsedWalk = Date.now() - walkStart;
              const progress = Math.min(
                1,
                Math.max(0, elapsedWalk / Math.max(1, walkRemainingMs)),
              );
              const interruptedShift = startShiftAfterExit * (1 - progress);
              void totalWalkToBehind;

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

              const removedApex2 = working.queue.find((c) => c.id === apex2Id);
              if (removedApex2) working.banishedZone.push(removedApex2);
              working.queue = working.queue.filter((c) => c.id !== apex2Id);
              setDisplayState(cloneState(working));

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
              i += 1;
              continue;
            }

            // --- NHÁNH 2: Chưa có Thìn 1, CÓ Khỉ (apex_scare) ---
            if (
              nextEv?.type === "BANISH" &&
              nextEv.style === "apex_scare" &&
              nextEv.actorCardId === event.card.id
            ) {
              sfx("card_play");
              // Giữ nguyên roar_front tại ô #5 (làm tín hiệu đuổi Khỉ phía trước)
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

              const roarTotalMs = scaleClipMs(ROAR_CLIP_BASE_MS);
              const roarCueFrame4Ms = scaleClipMs(300); // Frame 4 (index 3): há miệng + SFX
              const roarAfterCueToWaveMs = scaleClipMs(120); // Frame 4 -> 5 (+420ms): sóng âm & Khỉ flee
              const roarStart = Date.now();
              // Hết đúng 13 frame roar_front -> tự chuyển sang `idle` chờ (không đóng băng ở frame cuối!)
              const roarIdleTimerId = window.setTimeout(() => {
                timersRef.current.delete(roarIdleTimerId);
                if (isCancelled()) return;
                setAnimFx((prev) =>
                  prev.cardClips[apexId] === "roar_front"
                    ? {
                        ...prev,
                        cardClips: { ...prev.cardClips, [apexId]: "idle" },
                      }
                    : prev,
                );
              }, roarTotalMs);
              timersRef.current.add(roarIdleTimerId);

              await rawWait(roarCueFrame4Ms);
              if (isCancelled()) return;

              if (!roarFrontSfxFired) {
                roarFrontSfxFired = true;
                sfx("dragon_roar_front");
              }

              await rawWait(roarAfterCueToWaveMs);
              if (isCancelled()) return;

              // Khỉ flip & flee vào Spawn Box trong khi Thìn tiếp tục gầm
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

              // Xóa Khỉ khỏi hàng chờ & cho các thú sống sót (nếu từng bị Khỉ chắn) move dồn lên lấp trống
              const removedSet = new Set(monkeyIds);
              const oldIdxMap = new Map<string, number>();
              working.queue.forEach((c, idx) => oldIdxMap.set(c.id, idx));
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

              // Luôn chuyển về `idle` trước khi remount `queueIndex` mới để KHÔNG bao giờ replay lại roar_front!
              window.clearTimeout(roarIdleTimerId);
              timersRef.current.delete(roarIdleTimerId);

              const gapClips: Record<string, SpriteAnimClip> = {
                [apexId]: "idle",
              };
              const gapFlips: Record<string, boolean> = { [apexId]: false };
              const gapPreMotion: Record<string, CardChoreography> = {
                [apexId]: {
                  slotShift: updatedEntryShift,
                  opacity: 1,
                  instant: true,
                },
              };
              const gapTargetMotion: Record<string, CardChoreography> = {};
              const gapMs = scaleMs(320);
              let anyGapClose = false;

              working.queue.forEach((c, newIdx) => {
                if (c.id === apexId) return;
                const oldIdx = oldIdxMap.get(c.id) ?? newIdx;
                if (newIdx !== oldIdx) {
                  anyGapClose = true;
                  gapClips[c.id] = "move";
                  gapFlips[c.id] = false;
                  gapPreMotion[c.id] = {
                    slotShift: -(oldIdx - newIdx),
                    opacity: 1,
                    instant: true,
                  };
                  gapTargetMotion[c.id] = {
                    slotShift: 0,
                    opacity: 1,
                    durationMs: gapMs,
                    ease: "easeOut",
                  };
                }
              });

              // Chốt vị trí ban đầu tại #5 sau khi remount (cả khi 3b không có thú sống sót -> tránh teleport lên #1!)
              setDisplayState(cloneState(working));
              setAnimFx((prev) => ({
                ...prev,
                cardVfx: {},
                cardClips: gapClips,
                cardFlipX: gapFlips,
                cardReplayNonce: {},
                cardMotion: gapPreMotion,
              }));
              await rawWait(36);
              if (isCancelled()) return;

              if (anyGapClose) {
                setAnimFx((prev) => ({
                  ...prev,
                  cardMotion: { ...prev.cardMotion, ...gapTargetMotion },
                }));
                await rawWait(gapMs);
                if (isCancelled()) return;
                // Trả các thú đã dồn hàng về idle, giữ Thìn đứng `idle` tại #5
                setAnimFx((prev) => ({
                  ...prev,
                  cardClips: { [apexId]: "idle" },
                  cardMotion: {
                    [apexId]: {
                      slotShift: updatedEntryShift,
                      opacity: 1,
                      instant: true,
                    },
                  },
                }));
              }

              const elapsed = Date.now() - roarStart;
              if (elapsed < roarTotalMs) {
                await rawWait(roarTotalMs - elapsed);
                if (isCancelled()) return;
              }

              // Kiểm tra số thú còn lại trong hàng (không tính Thìn)
              const remainingCount = working.queue.filter(
                (c) => c.id !== apexId,
              ).length;

              if (remainingCount === 0) {
                // Toàn Khỉ -> hàng trống trơn: MOVE đều tốc độ hằng số từ #5 thẳng lên #1 (KHÔNG dash, KHÔNG teleport!)
                const moveMs = Math.max(
                  80,
                  scaleMs(Math.round(ENTRY_QUEUE_SLOT * MOVE_MS_PER_SLOT)),
                );
                setAnimFx({
                  ...EMPTY_ANIM_FX,
                  activeEventType: "MOVE_POSITION",
                  cardClips: { [apexId]: "move" },
                  cardFlipX: { [apexId]: false },
                  cardMotion: {
                    [apexId]: {
                      slotShift: 0,
                      opacity: 1,
                      durationMs: moveMs,
                      ease: "linear",
                    },
                  },
                  bannerText: tr("events.advance", {
                    actor: cardLabel,
                    abilityName: apexAbility,
                  }),
                });
                await rawWait(moveMs);
                if (isCancelled()) return;
                setAnimFx(EMPTY_ANIM_FX);
                i += afterEv?.type === "MOVE_POSITION" && afterEv.cardId === apexId ? 2 : 1;
                continue;
              }

              // Còn thú thường -> move đều tốc độ hằng số lên approachSlot (= remainingCount) trước, rồi mới dash lên #1!
              const approachSlot = Math.min(ENTRY_QUEUE_SLOT, remainingCount);
              if (approachSlot < ENTRY_QUEUE_SLOT) {
                const approachShift = -(approachSlot - updatedApexIdx);
                const approachDist = ENTRY_QUEUE_SLOT - approachSlot;
                const approachMs = Math.max(
                  80,
                  scaleMs(Math.round(approachDist * MOVE_MS_PER_SLOT)),
                );
                setAnimFx({
                  ...EMPTY_ANIM_FX,
                  activeEventType: "MOVE_POSITION",
                  cardClips: { [apexId]: "move" },
                  cardFlipX: { [apexId]: false },
                  cardMotion: {
                    [apexId]: {
                      slotShift: approachShift,
                      opacity: 1,
                      durationMs: approachMs,
                      ease: "linear",
                    },
                  },
                  bannerText: tr("events.advance", {
                    actor: cardLabel,
                    abilityName: apexAbility,
                  }),
                });
                await rawWait(approachMs);
                if (isCancelled()) return;
              }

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
                const dashDist = Math.max(
                  1,
                  Math.abs(approachSlot - afterEv.toIndex),
                );
                const okDash = await animateQueueMoveWithDirectionalFlips(
                  order,
                  {
                    actorId: apexId,
                    actorClip: "dash",
                    actorDashVfx: true,
                    initialActorShift: approachSlot,
                    moveBaseMs: Math.round(180 + dashDist * 110),
                    bannerText: tr("events.advance", {
                      actor: cardLabel,
                      abilityName: apexAbility,
                    }),
                  },
                );
                if (!okDash) return;
                i += 2;
              } else {
                setAnimFx(EMPTY_ANIM_FX);
                i += 1;
              }
              continue;
            }

            // --- NHÁNH 3: Chưa có Thìn 1, KHÔNG có Khỉ ---
            if (
              nextEv?.type === "MOVE_POSITION" &&
              nextEv.cardId === event.card.id &&
              nextEv.style === "fly"
            ) {
              // Hàng có 1-4 thú: Thìn rời Spawn Box move thẳng tới đúng lastOccupied + 1 (event.toIndex), rồi mới dash lên #1!
              sfx("card_play");
              const okSpawn = await spawnFromBoxToSlot(
                event.card,
                event.playerId,
                event.toIndex,
                {
                  stopAtEntry: false,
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
              const startSlot = Math.min(ENTRY_QUEUE_SLOT, event.toIndex);
              const dashDist = Math.max(
                1,
                Math.abs(startSlot - nextEv.toIndex),
              );
              const okDash = await animateQueueMoveWithDirectionalFlips(order, {
                actorId: event.card.id,
                actorClip: "dash",
                actorDashVfx: true,
                initialActorShift: startSlot,
                moveBaseMs: Math.round(180 + dashDist * 110),
                bannerText: tr("events.advance", {
                  actor: cardLabel,
                  abilityName: apexAbility,
                }),
              });
              if (!okDash) return;
              i += 1;
              continue;
            }

            // Hàng trống hoàn toàn (0/5): Thìn chỉ MOVE thẳng từ Spawn Box lên #1 -> idle (KHÔNG dash!)
            if (working.queue.length === 0) {
              sfx("card_play");
              const okSpawn = await spawnFromBoxToSlot(
                event.card,
                event.playerId,
                event.toIndex,
                {
                  stopAtEntry: false,
                  bannerText: tr("events.cardPlayed", {
                    player: playerName,
                    animal: cardLabel,
                    abilityName: apexAbility,
                  }),
                },
              );
              if (!okSpawn) return;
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
              const isCrow = event.style === "crow";
              const vfxType: VfxId =
                event.style === "firecracker"
                  ? "firecracker"
                  : isCrow
                    ? "crow_hit"
                    : "dust_spark";
              const targetVfx: Record<string, VfxId> = {};
              event.targetCardIds.forEach((id) => {
                targetVfx[id] = vfxType;
              });

              const actorClip: SpriteAnimClip | undefined = isCrow
                ? "crow"
                : event.style === "apex_scare"
                  ? "roar_front"
                  : undefined;
              const actorReplayNonce = actorClip ? nextReplayNonce() : 0;
              const actorClipStart = Date.now();
              const actorClipMeta =
                actor && actorClip
                  ? themeRef.current?.animals[actor.roleId]?.clips?.[actorClip]
                  : undefined;
              const hasCrowClip = isCrow && Boolean(actorClipMeta);

              // Chỉ phát ngay tại t=0 cho firecracker/impact, hoặc fallback khi theme (VD placeholder)
              // chưa có clip `crow` 32-bit. Với Dậu có clip `crow`, âm gáy nổ theo cue point step index 2!
              if (event.style === "firecracker") sfx("firecracker");
              else if (isCrow && !hasCrowClip) sfx("rooster_banish");
              else if (!isCrow) sfx("impact");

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

              const actorClipHoldMs = isCrow
                ? scaleClipMs(
                    Math.round(
                      (Math.max(1, (actorClipMeta?.frames ?? 12) - 1) /
                        Math.max(1, actorClipMeta?.fps ?? 10)) *
                        1000,
                    ),
                  )
                : 0;
              const banishBanner = tr("events.banishCard", {
                actor: getCardDisplayName(actor, roleText, unitName),
                target: banishedTargets,
                count: event.targetCardIds.length,
                abilityName: actor ? roleText(actor.roleId).abilityName : "",
              });

              // Riêng chiêu gáy của Dậu (`crow`):
              //   - Step index 2 (f02, mở mỏ vung cánh chữ V, t=+200ms @ 10fps): phát `rooster_banish` 32-bit (chống lặp).
              //   - Step index 3 (f03, t=+300ms @ 10fps): bật VFX `crow_hit` 2 đợt + rung lắc mục tiêu trước khi `flee`!
              if (isCrow) {
                setAnimFx({
                  ...EMPTY_ANIM_FX,
                  activeEventType: "BANISH",
                  actingCardIds: [event.actorCardId],
                  cardClips: { [event.actorCardId]: "crow" },
                  cardReplayNonce: { [event.actorCardId]: actorReplayNonce },
                  bannerText: banishBanner,
                });
                const crowFps = Math.max(1, actorClipMeta?.fps ?? 10);
                const crowSfxCueMs = scaleClipMs(Math.round((2 / crowFps) * 1000));
                const crowWave1Ms = scaleClipMs(Math.round((3 / crowFps) * 1000));
                let crowSfxFired = !hasCrowClip;

                await rawWait(crowSfxCueMs);
                if (isCancelled()) return;

                if (!crowSfxFired) {
                  crowSfxFired = true;
                  sfx("rooster_banish");
                }

                await rawWait(Math.max(0, crowWave1Ms - crowSfxCueMs));
                if (isCancelled()) return;

                // Bật VFX `crow_hit` (2 đợt @ 11fps ≈ 545ms) + rung ngang mục tiêu
                setAnimFx((prev) => ({
                  ...prev,
                  cardVfx: targetVfx,
                }));
                const crowHitPreFleeMs = scaleClipMs(280); // Giữ trúng đòn tới sát đợt sóng 2
                await rawWait(crowHitPreFleeMs);
                if (isCancelled()) return;
              }

              const okFlee = await fleeCardsToSpawnBox(
                [...event.targetCardIds],
                {
                  keepActorClip: actorClip
                    ? {
                        actorId: event.actorCardId,
                        clip: actorClip,
                        replayNonce: actorReplayNonce,
                      }
                    : undefined,
                  activeEventType: "BANISH",
                  vfxById: targetVfx,
                  screenShake:
                    event.style === "firecracker" || event.style === "chase",
                  bannerText: banishBanner,
                },
              );
              if (!okFlee) return;

              // Giữ nguyên queueIndex (chưa xóa target đã mờ hẳn) để `crow` phát trọn 12 bước
              // mà không bị cắt sớm hoặc bị remount replay từ frame 0!
              if (actorClipHoldMs > 0) {
                const elapsed = Date.now() - actorClipStart;
                if (elapsed < actorClipHoldMs) {
                  await rawWait(actorClipHoldMs - elapsed);
                  if (isCancelled()) return;
                }
              }

              const removedSet = new Set(event.targetCardIds);
              const oldIdxMap = new Map<string, number>();
              working.queue.forEach((c, idx) => oldIdxMap.set(c.id, idx));
              working.banishedZone.push(
                ...working.queue.filter((c) => removedSet.has(c.id)),
              );
              working.queue = working.queue.filter(
                (c) => !removedSet.has(c.id),
              );

              // Cho mọi linh thú đứng sau chỗ trống (newIdx < oldIdx) phát clip `move` dồn lên
              const slideClips: Record<string, SpriteAnimClip> = {};
              const preMotion: Record<string, CardChoreography> = {};
              const targetMotion: Record<string, CardChoreography> = {};
              const slideMs = scaleMs(340);
              let anySlide = false;
              working.queue.forEach((c, newIdx) => {
                const oldIdx = oldIdxMap.get(c.id) ?? newIdx;
                if (newIdx < oldIdx) {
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
                setAnimFx(EMPTY_ANIM_FX);
                await wait(120);
              } else {
                setAnimFx(EMPTY_ANIM_FX);
                await wait(240);
              }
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
