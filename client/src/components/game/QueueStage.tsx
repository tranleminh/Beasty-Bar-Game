import { memo, useMemo, useRef, type PointerEvent, type RefObject } from "react";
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
import type { VfxId } from "../../theme/types";
import { getPlayerColor } from "../../utils/playerColors";
import { AnimalSprite, NpcSprite } from "../AnimalSprite";
import { VfxSprite } from "../VfxSprite";
import { AbilityDescription } from "./AbilityDescription";
import type { PlaybackSpeed } from "./TopBar";
import type { InspectableZone } from "./ZoneCardsModal";
import { EMPTY_ANIM_FX, type AnimationFxState } from "./useAnimationPlayer";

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
  onSelectTarget?: (card: CardInstance) => void;
  onInspect: (roleId: AnimalRoleId, ownerId?: PlayerId) => void;
  onHoverRole: (roleId: AnimalRoleId | null) => void;
  stageBoxRef?: RefObject<HTMLDivElement | null>;
  debugMode?: boolean;
  onInspectZone?: (zone: InspectableZone) => void;
}) {
  const { theme, t, getRoleText } = useTheme();
  const holdTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  if (!theme) return null;

  const spec = ANIMAL_ROLE_SPECS[card.roleId];
  const roleText = getRoleText(card.roleId);
  const playerColor = getPlayerColor(card.ownerId);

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
  const motionAnimate = isEnteringGate
    ? { x: 34, y: -32, scale: 1.15, opacity: 0.15, rotate: 0 }
    : isBanishing
      ? { x: -12, y: 42, scale: 0.72, opacity: 0.15, rotate: -22 }
      : isJumping
        ? { x: 0, y: [0, -28, 0], scale: 1.06, opacity: 1, rotate: 0 }
        : isValidTarget
          ? { x: 0, y: -6, scale: 1.05, opacity: 1, rotate: 0 }
          : isSelectedTarget
            ? { x: 0, y: -6, scale: 1, opacity: 1, rotate: 0 }
            : { x: 0, y: 0, scale: 1, opacity: 1, rotate: 0 };

  // UX-01: Làm mượt tốc độ chuyển động ở mốc 1x để đỡ chóng mặt, giữ nguyên độ nhanh ở 1.5x
  const fxDuration = speed === 1 ? 0.48 : 0.34 / speed;
  const layoutDuration = speed === 1 ? 0.38 : 0.24 / speed;

  return (
    <motion.div
      layout="position"
      layoutId={`queue-card-${card.id}`}
      transition={{ layout: { duration: layoutDuration, ease: "easeOut" } }}
      className="relative flex flex-col items-center select-none"
    >
      <motion.div
        initial={false}
        animate={motionAnimate}
        transition={{ duration: fxDuration, ease: "easeOut" }}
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

      {/* Huy hiệu số sức mạnh 1-12 đồng bộ theo màu phe người chơi */}
      <span
        style={{
          backgroundColor: playerColor.badgeBg,
          borderColor: playerColor.border,
          color: playerColor.badgeText,
          boxShadow: "1px 1px 0 #000",
        }}
        className="z-20 -mb-1.5 border-2 px-1.5 text-sm leading-none font-bold sm:text-base"
      >
        {spec.rank}
      </span>

      <div
        className={`relative ${
          isEnteringGate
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
        }`}
      >
        <AnimalSprite
          roleId={card.roleId}
          ownerId={card.ownerId}
          state={
            isActing || isSelectedTarget || isMimicSource ? "action" : "idle"
          }
          size={spriteSize}
        />

        {/* Biểu tượng kỹ năng lặp mỗi lượt (Sửu, Dần, Mùi) */}
        {spec.timing === "recurring" && (
          <span
            title={t("ui.timingRecurring")}
            aria-label={t("ui.timingRecurring")}
            className="pointer-events-none absolute -bottom-2 -left-2 z-20 inline-flex h-4 min-w-[16px] items-center justify-center border border-black bg-amber-300 px-0.5 text-[11px] leading-none font-bold text-black shadow-[1px_1px_0_#000] sm:h-[18px] sm:min-w-[18px] sm:text-xs"
          >
            ↻
          </span>
        )}

        {/* Lớp phủ VFX pixel art (pháo nổ / bụi sét / dấu X chặn / mặt nạ) */}
        {vfxId && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
            <VfxSprite
              vfxId={vfxId}
              size={spriteSize}
              intervalMs={speed === 1 ? 160 : Math.round(115 / speed)}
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
  const visibleQueueCount = useMemo(
    () => state.queue.filter((c) => !hiddenSet.has(c.id)).length,
    [state.queue, hiddenSet],
  );

  if (!theme) return null;

  const hoveredRoleText = hoveredRoleId ? getRoleText(hoveredRoleId) : null;
  const hoveredSpec = hoveredRoleId ? ANIMAL_ROLE_SPECS[hoveredRoleId] : null;
  const gateTitle = t("zones.gateTitle");
  const banishedTitle = t("zones.banishedTitle");
  const queueTitle = t("zones.queueTitle");
  const unitSingular = t("zones.unitSingular");

  const gateGlowing = animFx.enteringGateCardIds.length > 0;
  const enforcerActive = activeNpcSet.has("npc_enforcer");

  return (
    <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-2 py-1 sm:px-4 md:gap-3">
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

        <div className="text-center text-xs tracking-wider text-amber-300/90">
          {isAnimating
            ? "ĐANG DIỄN HOẠT"
            : targetSelectionActive
              ? "CHỌN MỤC TIÊU"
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
          backgroundColor: `${theme.palette.panelBg}cc`,
          borderColor: targetSelectionActive
            ? "#22d3ee"
            : theme.palette.boardBorder,
        }}
        className="flex w-full max-w-6xl items-end justify-between gap-2 border-2 p-2 shadow-[4px_4px_0_0_#000] transition-colors sm:p-3 md:gap-4 md:border-4 md:p-4"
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
          className={`hidden w-[140px] shrink-0 flex-col items-center md:flex lg:w-[175px] ${
            debugMode
              ? "cursor-pointer border border-dashed border-rose-400/60 bg-rose-950/20 p-1 transition-colors hover:border-rose-300 hover:bg-rose-950/40"
              : ""
          }`}
        >
          <div className="mb-1 text-center text-lg leading-none text-rose-300">
            {banishedTitle} ({state.banishedZone.length})
            {debugMode ? " 🔍" : ""}
          </div>
          <div className="relative flex h-[96px] w-full items-end justify-center lg:h-[112px]">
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
              size={48}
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
        <div className="flex min-w-0 flex-1 flex-col items-center">
          <div className="mb-1 hidden w-full items-center justify-between text-base opacity-85 md:flex">
            <span className="text-rose-300">{t("zones.banishedRuleHint")}</span>
            <span
              style={{
                color: targetSelectionActive ? "#22d3ee" : theme.palette.accent,
              }}
            >
              {targetSelectionActive
                ? `Bấm vào 1 ${unitSingular} đang phát sáng để chọn mục tiêu`
                : `${queueTitle} (${visibleQueueCount}/5)`}
            </span>
            <span className="text-emerald-300">{t("zones.gateRuleHint")}</span>
          </div>

          <div className="relative flex h-[140px] w-full items-end justify-center sm:h-[172px] md:h-[196px] lg:h-[204px] xl:h-[248px]">
            {queuePathUrl ? (
              <img
                src={queuePathUrl}
                alt={queueTitle}
                decoding="async"
                className="pixelated pointer-events-none absolute inset-x-0 bottom-0 h-[132px] w-full object-fill sm:h-[164px] md:h-[188px] lg:h-[196px] xl:h-[240px]"
              />
            ) : (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 grid h-[108px] w-full grid-cols-5 gap-1 border-2 border-dashed border-white/25 bg-black/30 p-1.5 sm:h-[132px] xl:h-[168px]" />
            )}

            <LayoutGroup id={`queue-stage-${state.gameId}`}>
              <div className="relative z-10 grid w-full grid-cols-5 items-end gap-1 px-0.5 pb-1.5 sm:gap-2 sm:px-2 sm:pb-2">
                {VISUAL_SLOTS.map(({ queueIndex, slotPos, isDanger, isGate }) => {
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
                          onSelectTarget={onSelectTarget}
                          onInspect={onInspect}
                          onHoverRole={onHoverRole}
                        />
                      ) : (
                        <div className="flex flex-col items-center">
                          <div
                            style={{
                              width: spriteSize + 4,
                              height: spriteSize + 4,
                            }}
                            className={`flex items-center justify-center border-2 border-dashed text-xs sm:text-sm ${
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
          className={`hidden w-[140px] shrink-0 flex-col items-center md:flex lg:w-[175px] ${
            debugMode
              ? "cursor-pointer border border-dashed border-amber-300/60 bg-amber-950/20 p-1 transition-colors hover:border-amber-200 hover:bg-amber-950/40"
              : ""
          }`}
        >
          <div className="mb-1 text-center text-lg leading-none text-amber-300">
            {gateTitle} ({state.gateZone.length})
            {debugMode ? " 🔍" : ""}
          </div>
          <div className="relative flex h-[96px] w-full items-end justify-center lg:h-[112px]">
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
              size={48}
            />
            <NpcSprite
              roleId="npc_gate_right"
              state={activeNpcSet.has("npc_gate_right") ? "action" : "idle"}
              size={48}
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
