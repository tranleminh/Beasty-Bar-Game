import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
import { LayoutGroup, motion } from "framer-motion";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type CardInstance,
  type GameState,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { useThemeAsset } from "../../theme/useThemeAsset";
import type { SpriteAnimClip, VfxId } from "../../theme/types";
import { getPlayerColor } from "../../utils/playerColors";
import { AnimalSprite, NpcSprite } from "../AnimalSprite";
import { VfxSprite } from "../VfxSprite";
import { AbilityDescription } from "./AbilityDescription";
import type { PlaybackSpeed } from "./TopBar";
import type { InspectableZone } from "./ZoneCardsModal";
import {
  EMPTY_ANIM_FX,
  type AnimationFxState,
  type CardChoreography,
} from "./useAnimationPlayer";

interface QueueStageProps {
  state: GameState;
  spriteSize: number;
  speed?: PlaybackSpeed;
  animFx?: AnimationFxState;
  isAnimating?: boolean;
  hoveredRoleId: AnimalRoleId | null;
  targetSelectionActive?: boolean;
  validTargetIds?: readonly string[];
  selectedTargetId?: string | null;
  mimicSourceId?: string | null;
  showSpawnBoxDebug?: boolean;
  onSelectTarget?: (card: CardInstance) => void;
  onInspect: (roleId: AnimalRoleId, ownerId?: PlayerId) => void;
  onHoverRole: (roleId: AnimalRoleId | null) => void;
  stageBoxRef?: RefObject<HTMLDivElement | null>;
  debugMode?: boolean;
  onInspectZone?: (zone: InspectableZone) => void;
}

const VISUAL_SLOTS = [
  { queueIndex: 4, slotPos: 5, isDanger: true, isGate: false },
  { queueIndex: 3, slotPos: 4, isDanger: false, isGate: false },
  { queueIndex: 2, slotPos: 3, isDanger: false, isGate: false },
  { queueIndex: 1, slotPos: 2, isDanger: false, isGate: true },
  { queueIndex: 0, slotPos: 1, isDanger: false, isGate: true },
] as const;

const REVERSED_VISUAL_SLOTS = [
  VISUAL_SLOTS[4],
  VISUAL_SLOTS[3],
  VISUAL_SLOTS[2],
  VISUAL_SLOTS[1],
  VISUAL_SLOTS[0],
] as const;

const LONG_PRESS_MS = 360;
const MOVE_CANCEL_PX = 12;

const QueueSlotCard = memo(function QueueSlotCard({
  card,
  spriteSize,
  speed,
  isAnimating,
  isActing,
  isJumping,
  isBanishing,
  isEnteringGate,
  vfxId,
  targetSelectionActive,
  isValidTarget,
  isSelectedTarget,
  isMimicSource,
  stageReversed = false,
  clip,
  cardFlipX = false,
  replayNonce = 0,
  choreography,
  slotStepPx = 120,
  dashVfx = false,
  onSelectTarget,
  onInspect,
  onHoverRole,
}: {
  card: CardInstance;
  spriteSize: number;
  speed: PlaybackSpeed;
  isAnimating: boolean;
  isActing: boolean;
  isJumping: boolean;
  isBanishing: boolean;
  isEnteringGate: boolean;
  vfxId?: VfxId;
  targetSelectionActive: boolean;
  isValidTarget: boolean;
  isSelectedTarget: boolean;
  isMimicSource: boolean;
  stageReversed?: boolean;
  clip?: SpriteAnimClip;
  cardFlipX?: boolean;
  replayNonce?: number;
  choreography?: CardChoreography;
  slotStepPx?: number;
  dashVfx?: boolean;
  onSelectTarget?: (card: CardInstance) => void;
  onInspect: (roleId: AnimalRoleId, ownerId?: PlayerId) => void;
  onHoverRole: (roleId: AnimalRoleId | null) => void;
  stageBoxRef?: RefObject<HTMLDivElement | null>;
  debugMode?: boolean;
  onInspectZone?: (zone: InspectableZone) => void;
}) {
  const { theme, t, getRoleText, getSpriteAsset, resolveSpriteClip } = useTheme();
  const holdTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  if (!theme) return null;

  const spec = ANIMAL_ROLE_SPECS[card.roleId];
  const roleText = getRoleText(card.roleId);
  const playerColor = getPlayerColor(card.ownerId);
  const spriteAsset = getSpriteAsset(card.roleId, card.ownerId);
  const isFrameless32Bit =
    spriteAsset.variant === "portrait-32bit" && spriteAsset.isPlayerColored;
  // Sprite 32-bit không viền hộp chiếm trọn 100% khung width × height (không bị bóp bởi padding hay +4px thừa)
  const slotWidth = isFrameless32Bit ? spriteSize : spriteSize + 4;
  const slotHeight = Math.round((spriteSize * 4) / 3);

  const isDisabledInTargetMode =
    isAnimating || (targetSelectionActive && !isValidTarget);

  const clearHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleClick = () => {
    if (isAnimating) return;
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    if (targetSelectionActive) {
      if (isValidTarget && onSelectTarget) {
        onSelectTarget(card);
      }
      return;
    }
    onInspect(card.roleId, card.ownerId);
  };

  // Trạng thái chuyển động đặc trưng cho từng loại event & chọn mục tiêu
  // Hướng về phía Cổng #1: bình thường = +X (phải), Đảo Cổng Hợi = -X (trái)
  const towardGateSign = stageReversed ? -1 : 1;
  const fxDuration = speed === 0.5 ? 0.72 : speed === 1 ? 0.48 : 0.34 / speed;
  const layoutDuration =
    choreography !== undefined
      ? 0
      : speed === 0.5
        ? 0.56
        : speed === 1
          ? 0.38
          : 0.24 / speed;

  const choreoEase: "linear" | "easeIn" | "easeOut" | "easeInOut" | [number, number, number, number] =
    choreography?.ease === "accelerate"
      ? [0.36, 0.14, 0.72, 0.56]
      : choreography?.ease === "linear"
        ? "linear"
        : choreography?.ease === "easeIn"
          ? "easeIn"
          : choreography?.ease === "easeInOut"
            ? "easeInOut"
            : "easeOut";

  const motionAnimate = choreography
    ? {
        x: (choreography.slotShift ?? 0) * slotStepPx * towardGateSign,
        y: choreography.y ?? 0,
        scale: choreography.scale ?? 1,
        opacity: choreography.opacity ?? 1,
        rotate: 0,
      }
    : isEnteringGate
      ? { x: 34 * towardGateSign, y: -32, scale: 1.15, opacity: 0.15, rotate: 0 }
      : isBanishing
        ? { x: -12 * towardGateSign, y: 42, scale: 0.72, opacity: 0.15, rotate: -22 * towardGateSign }
        : isJumping
          ? { x: 0, y: [0, -28, 0], scale: 1.06, opacity: 1, rotate: 0 }
          : isValidTarget
            ? { x: 0, y: -6, scale: 1.05, opacity: 1, rotate: 0 }
            : isSelectedTarget
              ? { x: 0, y: -6, scale: 1, opacity: 1, rotate: 0 }
              : { x: 0, y: 0, scale: 1, opacity: 1, rotate: 0 };

  const motionTransition = choreography
    ? choreography.instant
      ? { duration: 0 }
      : {
          duration: (choreography.durationMs ?? Math.round(fxDuration * 1000)) / 1000,
          ease: choreoEase,
        }
    : { duration: fxDuration, ease: "easeOut" as const };

  const elevatedZ =
    isActing || dashVfx || clip === "roar_front" || clip === "roar_rear" || clip === "flee"
      ? "z-30"
      : choreography
        ? "z-20"
        : "z-10";

  return (
    <motion.div
      layout="position"
      layoutId={`queue-card-${card.id}`}
      transition={{ layout: { duration: layoutDuration, ease: "easeOut" } }}
      className={`relative flex flex-col items-center select-none ${elevatedZ}`}
    >
      <motion.div
        initial={false}
        animate={motionAnimate}
        transition={motionTransition}
        role="button"
        tabIndex={isDisabledInTargetMode ? -1 : 0}
        aria-disabled={isDisabledInTargetMode}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleClick();
          }
        }}
        onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
          if (isAnimating) return;
          longPressedRef.current = false;
          startPosRef.current = { x: e.clientX, y: e.clientY };
          clearHold();
          holdTimerRef.current = window.setTimeout(() => {
            longPressedRef.current = true;
            if (typeof navigator !== "undefined" && "vibrate" in navigator) {
              navigator.vibrate?.(15);
            }
            onInspect(card.roleId, card.ownerId);
          }, LONG_PRESS_MS);
        }}
        onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
          if (!startPosRef.current || holdTimerRef.current === null) return;
          const dx = Math.abs(e.clientX - startPosRef.current.x);
          const dy = Math.abs(e.clientY - startPosRef.current.y);
          if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) {
            clearHold();
          }
        }}
        onPointerUp={clearHold}
        onPointerLeave={() => {
          clearHold();
          onHoverRole(null);
        }}
        onPointerCancel={clearHold}
        onMouseEnter={() => onHoverRole(card.roleId)}
        onContextMenu={(e) => e.preventDefault()}
        className={`touch-card relative flex flex-col items-center select-none ${
          targetSelectionActive && !isValidTarget
            ? "cursor-not-allowed opacity-35 grayscale"
            : isAnimating
              ? "cursor-default"
              : "cursor-pointer"
        }`}
        title={
          targetSelectionActive
            ? isValidTarget
              ? `Bấm để chọn ${roleText.name}`
              : `${roleText.name} không phải mục tiêu hợp lệ`
            : `${roleText.name} (Sức mạnh ${spec.rank}) — Bấm để xem chiêu`
        }
      >
      {/* Nhãn nổi cố định vị trí (absolute) để không đẩy khung hàng chờ */}
      {isValidTarget && (
        <span className="pointer-events-none absolute -top-5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap border-2 border-black bg-cyan-300 px-1.5 text-[11px] leading-tight font-bold text-black shadow-[1px_1px_0_#000]">
          CHỌN
        </span>
      )}
      {!isValidTarget && isSelectedTarget && (
        <span className="pointer-events-none absolute -top-5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap border border-black bg-amber-300 px-1 text-[11px] leading-tight font-bold text-black">
          ĐÃ CHỌN
        </span>
      )}
      {!isValidTarget && !isSelectedTarget && isMimicSource && (
        <span className="pointer-events-none absolute -top-5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap border border-black bg-sky-400 px-1 text-[11px] leading-tight font-bold text-black">
          MƯỢN
        </span>
      )}

      {/* Vùng đứng chuẩn 3:4 neo sát đáy để cả 5 ô cùng đứng trên 1 đường sàn */}
      <div
        style={{ width: slotWidth, height: slotHeight }}
        className={`relative flex aspect-[3/4] items-end justify-center ${
          isFrameless32Bit
            ? isEnteringGate
              ? "ring-2 ring-yellow-200 shadow-[0_0_12px_rgba(254,240,138,0.75)]"
              : isBanishing
                ? "ring-2 ring-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.75)]"
                : isValidTarget
                  ? "ring-2 ring-cyan-300"
                  : isSelectedTarget
                    ? "ring-2 ring-amber-300"
                    : isMimicSource
                      ? "ring-2 ring-sky-400"
                      : ""
            : ""
        }`}
      >
        {isFrameless32Bit && (
          <>
            {/* Góc trên-trái: huy hiệu số sức mạnh gọn cho sprite 32-bit không hộp viền */}
            <span
              style={{
                backgroundColor: playerColor.badgeBg,
                borderColor: "#F5C451",
                color: playerColor.badgeText,
                boxShadow: "1px 1px 0 #000",
              }}
              className="pointer-events-none absolute -top-1 -left-1 z-30 border-2 px-1 text-[11px] leading-none font-bold tabular-nums sm:px-1.5 sm:text-sm"
            >
              {spec.rank}
            </span>

            {/* Góc trên-phải: icon Recurring ↻ */}
            {spec.timing === "recurring" && (
              <span
                title={t("ui.timingRecurring")}
                aria-label={t("ui.timingRecurring")}
                className="pointer-events-none absolute top-0 right-0 z-30 inline-flex h-4 min-w-[16px] items-center justify-center border border-black bg-amber-300 px-0.5 text-[11px] leading-none font-bold text-black shadow-[1px_1px_0_#000] sm:h-[18px] sm:min-w-[18px] sm:text-xs"
              >
                ↻
              </span>
            )}
          </>
        )}

        {/* Lớp VFX sóng âm `crow_hit` bám đúng khung `frameWidth × frameHeight` của clip hiện tại (idle vs flee) & lật theo `flipX` */}
        {vfxId === "crow_hit" && (() => {
          const requestedClip: SpriteAnimClip =
            clip ??
            (isActing || isSelectedTarget || isMimicSource ? "skill" : "idle");
          const resolvedClip = resolveSpriteClip(
            card.roleId,
            card.ownerId,
            requestedClip,
          );
          const is32Bit =
            resolvedClip.variant === "portrait-32bit" &&
            resolvedClip.resolvedClip !== null;
          const renderW = is32Bit
            ? Math.round(
                (spriteSize * resolvedClip.frameWidth) /
                  resolvedClip.baseFrameWidth,
              )
            : spriteSize;
          const renderH = is32Bit
            ? Math.round(
                (spriteSize * resolvedClip.frameHeight) /
                  resolvedClip.baseFrameWidth,
              )
            : spriteSize;

          const animalMeta = theme?.animals[card.roleId];
          const isFleePose =
            clip === "flee" ||
            resolvedClip.resolvedClip === "flee" ||
            isBanishing;
          const anchor =
            isFleePose && animalMeta?.fleeHeadAnchor
              ? animalMeta.fleeHeadAnchor
              : animalMeta?.headAnchor;
          const baseX = anchor?.xPct ?? 50;
          const baseY = anchor?.yPct ?? 22;
          const effectiveFlip =
            Boolean(stageReversed !== cardFlipX) !==
            Boolean(is32Bit && resolvedClip.flipX);
          const effectiveXPct = effectiveFlip ? 100 - baseX : baseX;

          return (
            <div
              style={{ width: renderW, height: renderH }}
              className="pointer-events-none absolute bottom-0 left-1/2 z-0 -translate-x-1/2 overflow-visible"
            >
              <div
                style={{ left: `${effectiveXPct}%`, top: `${baseY}%` }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              >
                <VfxSprite
                  vfxId={vfxId}
                  size={Math.max(40, Math.round(spriteSize * 0.56))}
                  playbackSpeed={speed}
                  bare
                />
              </div>
            </div>
          );
        })()}

        <div
          className={`relative z-10 flex items-end justify-center ${
            vfxId === "crow_hit" ? "animate-crow-hit-shake" : ""
          } ${
            !isFrameless32Bit
              ? isEnteringGate
                ? "ring-2 ring-yellow-200 shadow-[0_0_12px_rgba(254,240,138,0.75)]"
                : isBanishing
                  ? "ring-2 ring-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.75)]"
                  : isActing
                    ? "ring-2 ring-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.7)]"
                    : isValidTarget
                      ? "ring-2 ring-cyan-300"
                      : isSelectedTarget
                        ? "ring-2 ring-amber-300"
                        : isMimicSource
                          ? "ring-2 ring-sky-400"
                          : ""
              : ""
          }`}
        >
          {!isFrameless32Bit && (
            <span
              style={{
                backgroundColor: playerColor.badgeBg,
                borderColor: playerColor.border,
                color: playerColor.badgeText,
                boxShadow: "1px 1px 0 #000",
              }}
              className="pointer-events-none absolute -top-2.5 left-1/2 z-20 -translate-x-1/2 border-2 px-1.5 text-xs leading-none font-bold tabular-nums sm:text-sm"
            >
              {spec.rank}
            </span>
          )}

          <AnimalSprite
            roleId={card.roleId}
            ownerId={card.ownerId}
            clip={
              clip ??
              (isActing || isSelectedTarget || isMimicSource ? "skill" : "idle")
            }
            replayNonce={replayNonce}
            playbackSpeed={speed}
            dashVfx={dashVfx}
            flipX={stageReversed !== cardFlipX}
            mode={
              isActing || isSelectedTarget || isMimicSource ? "action" : "idle"
            }
            size={spriteSize}
          />

          {!isFrameless32Bit && spec.timing === "recurring" && (
            <span
              title={t("ui.timingRecurring")}
              aria-label={t("ui.timingRecurring")}
              className="pointer-events-none absolute -bottom-2 -left-2 z-20 inline-flex h-4 min-w-[16px] items-center justify-center border border-black bg-amber-300 px-0.5 text-[11px] leading-none font-bold text-black shadow-[1px_1px_0_#000] sm:h-[18px] sm:min-w-[18px] sm:text-xs"
            >
              ↻
            </span>
          )}
        </div>

        {/* Lớp phủ VFX pixel art phía trước (pháo nổ / bụi sét / dấu X chặn / mặt nạ) */}
        {vfxId && vfxId !== "crow_hit" && (
          <div
            className={`pointer-events-none absolute inset-0 z-30 flex justify-center ${
              theme?.vfx?.[vfxId]?.centered
                ? "items-center"
                : "items-end pb-1"
            }`}
          >
            <VfxSprite
              vfxId={vfxId}
              size={spriteSize}
              intervalMs={speed === 1 ? 160 : Math.round(115 / speed)}
              playbackSpeed={speed}
              bare
            />
          </div>
        )}
      </div>

      {/* Tên ngắn dưới chân trên màn hình vừa/lớn */}
      <span className="mt-1 hidden max-w-[76px] truncate bg-black/65 px-1 text-xs leading-tight sm:inline-block lg:max-w-[96px] lg:text-sm">
        {roleText.shortName}
      </span>
      </motion.div>
    </motion.div>
  );
});

export function QueueStage({
  state,
  spriteSize,
  speed = 1,
  animFx = EMPTY_ANIM_FX,
  isAnimating = false,
  hoveredRoleId,
  targetSelectionActive = false,
  validTargetIds = [],
  selectedTargetId = null,
  mimicSourceId = null,
  showSpawnBoxDebug = false,
  onSelectTarget,
  onInspect,
  onHoverRole,
  stageBoxRef,
  debugMode = false,
  onInspectZone,
}: QueueStageProps) {
  const { theme, t, getRoleText } = useTheme();
  const gateUrl = useThemeAsset(theme?.boardAssets?.gate);
  const queuePathUrl = useThemeAsset(theme?.boardAssets?.queuePath);
  const banishedUrl = useThemeAsset(theme?.boardAssets?.banished);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const [slotStepPx, setSlotStepPx] = useState<number>(Math.max(spriteSize + 8, 80));

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const update = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setSlotStepPx(w / 5);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [spriteSize]);

  const validSet = useMemo(() => new Set(validTargetIds), [validTargetIds]);
  const actingSet = useMemo(
    () => new Set(animFx.actingCardIds),
    [animFx.actingCardIds],
  );
  const jumpingSet = useMemo(
    () => new Set(animFx.jumpingCardIds),
    [animFx.jumpingCardIds],
  );
  const banishingSet = useMemo(
    () => new Set(animFx.banishingCardIds),
    [animFx.banishingCardIds],
  );
  const enteringGateSet = useMemo(
    () => new Set(animFx.enteringGateCardIds),
    [animFx.enteringGateCardIds],
  );
  const hiddenSet = useMemo(
    () => new Set(animFx.hiddenCardIds ?? []),
    [animFx.hiddenCardIds],
  );
  const activeNpcSet = useMemo(
    () => new Set(animFx.activeNpcIds),
    [animFx.activeNpcIds],
  );
  const dashVfxSet = useMemo(
    () => new Set(animFx.dashVfxCardIds ?? []),
    [animFx.dashVfxCardIds],
  );
  const visibleQueueCount = useMemo(
    () => state.queue.filter((c) => !hiddenSet.has(c.id)).length,
    [state.queue, hiddenSet],
  );
  const isReversed = Boolean(state.stageReversed);
  const displaySlots = isReversed ? REVERSED_VISUAL_SLOTS : VISUAL_SLOTS;

  if (!theme) return null;

  const hoveredRoleText = hoveredRoleId ? getRoleText(hoveredRoleId) : null;
  const hoveredSpec = hoveredRoleId ? ANIMAL_ROLE_SPECS[hoveredRoleId] : null;
  const gateTitle = t("zones.gateTitle");
  const banishedTitle = t("zones.banishedTitle");
  const queueTitle = t("zones.queueTitle");
  const unitSingular = t("zones.unitSingular");

  const gateGlowing = animFx.enteringGateCardIds.length > 0;
  const enforcerActive = activeNpcSet.has("npc_enforcer");

  // Tự động khớp tỷ lệ sân khấu theo kích thước ô linh thú thực tế (216x288 trên 2K, 180x240 trên Full HD, 135/114 trên laptop, 62 trên mobile)
  const is2kScale = spriteSize >= 216;
  const isFullScale180 = spriteSize >= 180;
  const pathBoxHeight = is2kScale
    ? 472
    : spriteSize >= 180
      ? 392
      : spriteSize >= 144
        ? 290
        : spriteSize >= 130
          ? 246
          : spriteSize >= 100
            ? 210
            : spriteSize >= 80
              ? 200
              : 148;
  const pathImgHeight = pathBoxHeight - 8;
  const sideColWidthClass = is2kScale
    ? "w-[280px]"
    : isFullScale180
      ? "w-[228px]"
      : "w-[140px] lg:w-[175px]";
  const sideArtHeightClass = is2kScale
    ? "h-[192px]"
    : isFullScale180
      ? "h-[156px]"
      : "h-[96px] lg:h-[112px]";
  const sideNpcSize = is2kScale ? 80 : isFullScale180 ? 64 : 48;

  return (
    <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-1 py-1 sm:px-4 md:gap-3">
      {/* === Dải Cổng & Vực gọn phía trên dành riêng cho MOBILE (< 768px) === */}
      <div className="flex w-full max-w-md items-center justify-between gap-2 md:hidden">
        <div
          role={debugMode ? "button" : undefined}
          tabIndex={debugMode ? 0 : undefined}
          onClick={debugMode ? () => onInspectZone?.("banished") : undefined}
          onKeyDown={
            debugMode
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onInspectZone?.("banished");
                  }
                }
              : undefined
          }
          title={
            debugMode
              ? `Debug: Bấm để xem các lá trong ${banishedTitle}`
              : undefined
          }
          style={{ backgroundColor: theme.palette.panelBg }}
          className={`relative flex items-center gap-1.5 border-2 px-2 py-1 transition-shadow ${
            isReversed ? "order-3" : "order-1"
          } ${
            enforcerActive
              ? "border-rose-400 shadow-[0_0_14px_rgba(244,63,94,0.85)]"
              : debugMode
                ? "cursor-pointer border-rose-400 hover:brightness-115"
                : "border-rose-500/70"
          }`}
        >
          <NpcSprite
            roleId="npc_enforcer"
            state={enforcerActive ? "action" : "idle"}
            size={36}
          />
          <div className="text-left leading-tight">
            <div className="text-sm text-rose-300">
              {banishedTitle}
              {debugMode ? " 🔍" : ""}
            </div>
            <div className="text-xs opacity-80">
              Đã loại: <strong>{state.banishedZone.length}</strong>
            </div>
          </div>
        </div>

        <div className="order-2 text-center text-xs tracking-wider text-amber-300/90">
          {isAnimating
            ? "ĐANG DIỄN HOẠT"
            : targetSelectionActive
              ? "CHỌN MỤC TIÊU"
              : isReversed
                ? "← TIẾN"
                : "TIẾN →"}
        </div>

        <div
          role={debugMode ? "button" : undefined}
          tabIndex={debugMode ? 0 : undefined}
          onClick={debugMode ? () => onInspectZone?.("gate") : undefined}
          onKeyDown={
            debugMode
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onInspectZone?.("gate");
                  }
                }
              : undefined
          }
          title={
            debugMode
              ? `Debug: Bấm để xem các lá trong ${gateTitle}`
              : undefined
          }
          style={{ backgroundColor: theme.palette.panelBg }}
          className={`flex items-center gap-1.5 border-2 px-2 py-1 transition-shadow ${
            isReversed ? "order-1" : "order-3"
          } ${
            gateGlowing
              ? "border-yellow-200 shadow-[0_0_16px_rgba(254,240,138,0.9)]"
              : debugMode
                ? "cursor-pointer border-amber-300 hover:brightness-115"
                : "border-amber-400/80"
          }`}
        >
          <div className="text-right leading-tight">
            <div className="text-sm text-amber-300">
              {debugMode ? "🔍 " : ""}
              {gateTitle}
            </div>
            <div className="text-xs opacity-80">
              Đã vào: <strong>{state.gateZone.length}</strong>
            </div>
          </div>
          <div className="flex -space-x-2">
            <NpcSprite
              roleId="npc_gate_left"
              state={activeNpcSet.has("npc_gate_left") ? "action" : "idle"}
              size={36}
            />
            <NpcSprite
              roleId="npc_gate_right"
              state={activeNpcSet.has("npc_gate_right") ? "action" : "idle"}
              size={36}
            />
          </div>
        </div>
      </div>

      {/* === SÂN KHẤU CHÍNH (có hiệu ứng rung màn hình khi chiêu mạnh / NPC đẩy khỏi hàng) === */}
      <motion.div
        ref={stageBoxRef}
        animate={
          animFx.screenShake ? { x: [0, -4, 4, -2, 2, 0] } : { x: 0 }
        }
        transition={{
          duration: speed === 1 ? 0.24 : 0.2 / speed,
          ease: "easeInOut",
        }}
        style={{
          maxWidth: is2kScale
            ? "min(92vw, 2080px)"
            : isFullScale180
              ? "min(92vw, 1720px)"
              : "1360px",
          backgroundColor: `${theme.palette.panelBg}cc`,
          borderColor: targetSelectionActive
            ? "#22d3ee"
            : theme.palette.boardBorder,
        }}
        className="flex w-full items-end justify-between gap-1.5 border-2 p-1 shadow-[4px_4px_0_0_#000] transition-colors sm:gap-2 sm:p-3 md:gap-3 md:border-4 md:p-4 lg:gap-4"
      >
        {/* Cột Trái (Desktop): Khu bị loại + NPC giữ cửa sau */}
        <div
          role={debugMode ? "button" : undefined}
          tabIndex={debugMode ? 0 : undefined}
          onClick={debugMode ? () => onInspectZone?.("banished") : undefined}
          onKeyDown={
            debugMode
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onInspectZone?.("banished");
                  }
                }
              : undefined
          }
          title={
            debugMode
              ? `Debug: Bấm để xem các lá trong ${banishedTitle}`
              : undefined
          }
          className={`hidden ${sideColWidthClass} shrink-0 flex-col items-center md:flex ${
            isReversed ? "order-3" : "order-1"
          } ${
            debugMode
              ? "cursor-pointer border border-dashed border-rose-400/60 bg-rose-950/20 p-1 transition-colors hover:border-rose-300 hover:bg-rose-950/40"
              : ""
          }`}
        >
          <div
            className={`mb-1 text-center leading-none text-rose-300 ${
              is2kScale ? "text-3xl" : isFullScale180 ? "text-2xl" : "text-lg"
            }`}
          >
            {banishedTitle} ({state.banishedZone.length})
            {debugMode ? " 🔍" : ""}
          </div>
          <div
            className={`relative flex ${sideArtHeightClass} w-full items-end justify-center`}
          >
            {banishedUrl ? (
              <img
                src={banishedUrl}
                alt={banishedTitle}
                decoding="async"
                className={`pixelated h-full w-full object-contain ${
                  enforcerActive ? "brightness-115" : ""
                }`}
              />
            ) : (
              <div className="flex h-[84px] w-[124px] items-center justify-center border-2 border-dashed border-rose-400/70 bg-black/40 text-sm">
                {banishedTitle}
              </div>
            )}
          </div>
          <div className="relative -mt-4">
            <NpcSprite
              roleId="npc_enforcer"
              state={enforcerActive ? "action" : "idle"}
              size={sideNpcSize}
            />
            {animFx.enforcerVfx && (
              <div className="pointer-events-none absolute -top-2 -right-3 z-30">
                <VfxSprite
                  vfxId="dust_spark"
                  size={48}
                  intervalMs={Math.round(105 / speed)}
                  bare
                />
              </div>
            )}
          </div>
        </div>

        {/* Cột Giữa: Hàng chờ 5 ô (Framer Motion LayoutGroup) */}
        <div className="order-2 flex min-w-0 flex-1 flex-col items-center">
          <div
            className={`mb-1 hidden w-full items-center justify-between opacity-85 md:flex ${
              isFullScale180 ? "text-xl" : "text-base"
            }`}
          >
            {isReversed ? (
              <span className="text-emerald-300">
                ← #1–#2 Vào Cổng
              </span>
            ) : (
              <span className="text-rose-300">
                {t("zones.banishedRuleHint")}
              </span>
            )}
            <span
              style={{
                color: targetSelectionActive ? "#22d3ee" : theme.palette.accent,
              }}
            >
              {targetSelectionActive
                ? `Bấm vào 1 ${unitSingular} đang phát sáng để chọn mục tiêu`
                : `${queueTitle} (${visibleQueueCount}/5)${isReversed ? " · ĐẢO CHIỀU" : ""}`}
            </span>
            {isReversed ? (
              <span className="text-rose-300">#5 Bị loại →</span>
            ) : (
              <span className="text-emerald-300">
                {t("zones.gateRuleHint")}
              </span>
            )}
          </div>

          <div
            style={{ height: pathBoxHeight }}
            className="relative flex w-full items-end justify-center"
          >
            {queuePathUrl ? (
              <img
                src={queuePathUrl}
                alt={queueTitle}
                decoding="async"
                style={{ height: pathImgHeight }}
                className={`pixelated pointer-events-none absolute inset-x-0 bottom-0 w-full object-fill ${
                  isReversed ? "-scale-x-100" : ""
                }`}
              />
            ) : (
              <div
                style={{ height: Math.max(100, pathBoxHeight - 36) }}
                className="pointer-events-none absolute inset-x-0 bottom-0 grid w-full grid-cols-5 gap-1 border-2 border-dashed border-white/25 bg-black/30 p-1.5"
              />
            )}

            {/* Dải mũi tên chỉ hướng xếp hàng dọc mặt sân luôn trỏ về phía Cổng Nam Thiên Môn */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 bottom-[3px] z-10 flex items-center justify-between text-[11px] leading-none font-bold text-amber-300/75 select-none"
            >
              {Array.from({ length: 4 }).map((_, i) => (
                <span key={i}>{isReversed ? "◀" : "▶"}</span>
              ))}
            </div>

            <LayoutGroup id={`queue-stage-${state.gameId}`}>
              <div
                ref={gridRef}
                className="relative z-10 grid w-full grid-cols-5 items-end gap-0.5 px-0.5 pt-5 pb-1.5 sm:gap-2 sm:px-2 sm:pt-6 sm:pb-2"
              >
                {/* Invisible Spawn Box đặt ngay sát phía sau ô #5 (tự đảo đầu khi Đảo Cổng Hợi) */}
                <div
                  aria-hidden="true"
                  style={{
                    width: Math.max(spriteSize + 4, Math.round(slotStepPx)),
                    height: Math.round((spriteSize * 4) / 3),
                    ...(isReversed
                      ? { right: -Math.round(slotStepPx) }
                      : { left: -Math.round(slotStepPx) }),
                  }}
                  className={`pointer-events-none absolute bottom-7 z-20 flex flex-col items-center justify-center transition-opacity ${
                    showSpawnBoxDebug
                      ? "border-2 border-dashed border-cyan-300 bg-cyan-400/15 opacity-100"
                      : "opacity-0"
                  }`}
                >
                  {showSpawnBoxDebug && (
                    <span className="bg-black/80 px-1 py-0.5 text-center text-[10px] leading-tight font-bold tracking-wider text-cyan-200">
                      SPAWN BOX
                      <br />
                      {isReversed ? "← VÀO" : "VÀO →"}
                    </span>
                  )}
                </div>

                {displaySlots.map(({ queueIndex, slotPos, isDanger, isGate }) => {
                  const rawCard = state.queue[queueIndex];
                  const card =
                    rawCard && !hiddenSet.has(rawCard.id) ? rawCard : undefined;
                  const slotLabel = isDanger
                    ? t("zones.slotKickLabel", { pos: slotPos })
                    : isGate
                      ? t("zones.slotEnterLabel", { pos: slotPos })
                      : t("zones.slotNeutralLabel", { pos: slotPos });
                  return (
                    <div
                      key={queueIndex}
                      className="flex flex-col items-center justify-end"
                    >
                      {card ? (
                        <QueueSlotCard
                          key={card.id}
                          card={card}
                          spriteSize={spriteSize}
                          speed={speed}
                          isAnimating={isAnimating}
                          isActing={actingSet.has(card.id)}
                          isJumping={jumpingSet.has(card.id)}
                          isBanishing={banishingSet.has(card.id)}
                          isEnteringGate={enteringGateSet.has(card.id)}
                          vfxId={animFx.cardVfx[card.id]}
                          targetSelectionActive={targetSelectionActive}
                          isValidTarget={
                            targetSelectionActive && validSet.has(card.id)
                          }
                          isSelectedTarget={selectedTargetId === card.id}
                          isMimicSource={mimicSourceId === card.id}
                          stageReversed={isReversed}
                          clip={animFx.cardClips?.[card.id]}
                          cardFlipX={Boolean(animFx.cardFlipX?.[card.id])}
                          replayNonce={animFx.cardReplayNonce?.[card.id] ?? 0}
                          choreography={animFx.cardMotion?.[card.id]}
                          slotStepPx={slotStepPx}
                          dashVfx={dashVfxSet.has(card.id)}
                          onSelectTarget={onSelectTarget}
                          onInspect={onInspect}
                          onHoverRole={onHoverRole}
                        />
                      ) : (
                        <div className="flex flex-col items-center">
                          <div
                            style={{
                              width: spriteSize + 4,
                              height: Math.round((spriteSize * 4) / 3),
                            }}
                            className={`flex aspect-[3/4] items-center justify-center border-2 border-dashed text-xs sm:text-sm ${
                              isDanger
                                ? "border-rose-400/60 bg-rose-950/35 text-rose-200/80"
                                : isGate
                                  ? "border-amber-300/60 bg-amber-950/30 text-amber-200/80"
                                  : "border-white/30 bg-black/30 text-white/55"
                            }`}
                          >
                            {t("zones.slotEmptyLabel")}
                          </div>
                          {/* Chừa đúng dòng đệm chiều cao bằng tên ngắn ở QueueSlotCard để 5 ô luôn thẳng hàng */}
                          <span
                            aria-hidden="true"
                            className="mt-1 hidden px-1 text-xs leading-tight opacity-0 select-none sm:inline-block lg:text-sm"
                          >
                            &nbsp;
                          </span>
                        </div>
                      )}

                      <span
                        className={`mt-1 inline-block border px-1.5 py-0.5 text-center text-xs leading-none shadow-[1px_1px_0_#000] sm:text-sm ${
                          isDanger
                            ? "border-rose-400/75 bg-[#24100B]/90 font-bold text-rose-300"
                            : isGate
                              ? "border-amber-300/75 bg-[#24100B]/90 font-bold text-amber-300"
                              : "border-white/25 bg-[#24100B]/85 font-semibold text-amber-100"
                        }`}
                      >
                        {slotLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </LayoutGroup>
          </div>
        </div>

        {/* Cột Phải (Desktop): Cổng ghi điểm + 2 NPC canh cổng */}
        <div
          role={debugMode ? "button" : undefined}
          tabIndex={debugMode ? 0 : undefined}
          onClick={debugMode ? () => onInspectZone?.("gate") : undefined}
          onKeyDown={
            debugMode
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onInspectZone?.("gate");
                  }
                }
              : undefined
          }
          title={
            debugMode
              ? `Debug: Bấm để xem các lá trong ${gateTitle}`
              : undefined
          }
          className={`hidden ${sideColWidthClass} shrink-0 flex-col items-center md:flex ${
            isReversed ? "order-1" : "order-3"
          } ${
            debugMode
              ? "cursor-pointer border border-dashed border-amber-300/60 bg-amber-950/20 p-1 transition-colors hover:border-amber-200 hover:bg-amber-950/40"
              : ""
          }`}
        >
          <div
            className={`mb-1 text-center leading-none text-amber-300 ${
              is2kScale ? "text-3xl" : isFullScale180 ? "text-2xl" : "text-lg"
            }`}
          >
            {gateTitle} ({state.gateZone.length})
            {debugMode ? " 🔍" : ""}
          </div>
          <div
            className={`relative flex ${sideArtHeightClass} w-full items-end justify-center`}
          >
            {gateUrl ? (
              <img
                src={gateUrl}
                alt={gateTitle}
                decoding="async"
                className={`pixelated h-full w-full object-contain ${
                  gateGlowing ? "brightness-115" : ""
                }`}
              />
            ) : (
              <div
                style={{ borderColor: theme.palette.accent }}
                className="flex h-[84px] w-[124px] items-center justify-center border-2 border-dashed bg-black/40 text-sm"
              >
                {gateTitle}
              </div>
            )}
          </div>
          <div className="-mt-4 flex items-center gap-1.5">
            <NpcSprite
              roleId="npc_gate_left"
              state={activeNpcSet.has("npc_gate_left") ? "action" : "idle"}
              size={sideNpcSize}
            />
            <NpcSprite
              roleId="npc_gate_right"
              state={activeNpcSet.has("npc_gate_right") ? "action" : "idle"}
              size={sideNpcSize}
            />
          </div>
        </div>
      </motion.div>

      {/* Thanh xem nhanh mô tả chiêu khi di chuột trên PC */}
      <div
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: hoveredRoleText
            ? theme.palette.accent
            : `${theme.palette.boardBorder}66`,
        }}
        className="hidden min-h-9 w-full max-w-3xl items-center justify-center border px-3 py-1.5 text-center text-lg leading-snug md:flex"
      >
        {hoveredRoleText && hoveredSpec ? (
          <span className="truncate">
            <strong style={{ color: theme.palette.accent }}>
              [{hoveredSpec.rank}] {hoveredRoleText.name}:
            </strong>{" "}
            <AbilityDescription
              abilityName={hoveredRoleText.abilityName}
              description={hoveredRoleText.shortDesc}
            />
          </span>
        ) : (
          <span className="opacity-70">
            {t("zones.stageHint", { unit: unitSingular })}
          </span>
        )}
      </div>
    </section>
  );
}
