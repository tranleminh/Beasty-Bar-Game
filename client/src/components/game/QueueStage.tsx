import { useRef, type PointerEvent } from "react";
import { LayoutGroup, motion } from "framer-motion";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type CardInstance,
  type GameState,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { useThemeAsset } from "../../theme/useThemeAsset";
import type { VfxId } from "../../theme/types";
import { AnimalSprite, NpcSprite } from "../AnimalSprite";
import { VfxSprite } from "../VfxSprite";
import type { PlaybackSpeed } from "./TopBar";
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
  onInspect: (roleId: AnimalRoleId) => void;
  onHoverRole: (roleId: AnimalRoleId | null) => void;
}

const VISUAL_SLOTS = [
  { queueIndex: 4, label: "#5 Loại", isDanger: true, isGate: false },
  { queueIndex: 3, label: "#4", isDanger: false, isGate: false },
  { queueIndex: 2, label: "#3", isDanger: false, isGate: false },
  { queueIndex: 1, label: "#2 Vào", isDanger: false, isGate: true },
  { queueIndex: 0, label: "#1 Vào", isDanger: false, isGate: true },
] as const;

const LONG_PRESS_MS = 360;
const MOVE_CANCEL_PX = 12;

function QueueSlotCard({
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
  onInspect: (roleId: AnimalRoleId) => void;
  onHoverRole: (roleId: AnimalRoleId | null) => void;
}) {
  const { theme } = useTheme();
  const holdTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  if (!theme) return null;

  const spec = ANIMAL_ROLE_SPECS[card.roleId];
  const meta = theme.animals[card.roleId];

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
    onInspect(card.roleId);
  };

  // Trạng thái chuyển động đặc trưng cho từng loại event & chọn mục tiêu
  const motionAnimate = isEnteringGate
    ? { x: 34, y: -32, scale: 1.15, opacity: 0.15, rotate: 0 }
    : isBanishing
      ? { x: -12, y: 42, scale: 0.72, opacity: 0.15, rotate: -22 }
      : isJumping
        ? { x: 0, y: [0, -34, 0], scale: 1.08, opacity: 1, rotate: 0 }
        : isValidTarget
          ? { x: 0, y: -6, scale: 1.05, opacity: 1, rotate: 0 }
          : isSelectedTarget
            ? { x: 0, y: -6, scale: 1, opacity: 1, rotate: 0 }
            : { x: 0, y: 0, scale: 1, opacity: 1, rotate: 0 };

  const fxDuration = 0.34 / speed;
  const layoutDuration = 0.24 / speed;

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
            onInspect(card.roleId);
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
              ? `Bấm để chọn ${meta.name}`
              : `${meta.name} không phải mục tiêu hợp lệ`
            : `${meta.name} (Sức mạnh ${spec.rank}) — Bấm để xem chiêu`
        }
      >
      {/* Nhãn nổi cố định vị trí (absolute) để không đẩy khung hàng chờ */}
      {isValidTarget && (
        <span className="pointer-events-none absolute -top-5 left-1/2 z-30 -translate-x-1/2 animate-bounce whitespace-nowrap border border-[#1E3A8A] bg-sky-200 px-1.5 text-xs leading-tight font-extrabold text-[#1E3A8A] shadow-[0_1px_0_rgba(43,24,16,0.2)]">
          CHỌN
        </span>
      )}
      {!isValidTarget && isSelectedTarget && (
        <span className="pointer-events-none absolute -top-5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap border border-[#2B1810] bg-amber-200 px-1.5 text-xs leading-tight font-extrabold text-[#2B1810] shadow-[0_1px_0_rgba(43,24,16,0.2)]">
          ĐÃ CHỌN
        </span>
      )}
      {!isValidTarget && !isSelectedTarget && isMimicSource && (
        <span className="pointer-events-none absolute -top-5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap border border-[#1E3A8A] bg-sky-100 px-1.5 text-xs leading-tight font-extrabold text-[#1E3A8A] shadow-[0_1px_0_rgba(43,24,16,0.2)]">
          MƯỢN
        </span>
      )}

      {/* Huy hiệu số sức mạnh 1-12 */}
      <span className="font-num z-20 -mb-1.5 border border-[#FFFDF8] bg-[#2B1810] px-1.5 py-0.5 text-xl leading-none font-bold text-[#FDE68A] shadow-[0_1px_0_rgba(43,24,16,0.25)] sm:text-2xl">
        {spec.rank}
      </span>

      <div
        className={`relative ${
          isEnteringGate
            ? "ring-2 ring-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.7)]"
            : isBanishing
              ? "ring-2 ring-red-600 shadow-[0_0_14px_rgba(220,38,38,0.7)]"
              : isActing
                ? "ring-2 ring-amber-500 shadow-[0_0_14px_rgba(217,119,6,0.65)]"
                : isValidTarget
                  ? "ring-2 ring-blue-600 shadow-[0_0_14px_rgba(37,99,235,0.6)]"
                  : isSelectedTarget
                    ? "ring-2 ring-[#B8332A] shadow-[0_0_14px_rgba(184,51,42,0.65)]"
                    : isMimicSource
                      ? "ring-2 ring-sky-600"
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

        {/* Lớp phủ VFX pixel art (pháo nổ / bụi sét / dấu X chặn / mặt nạ) */}
        {vfxId && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
            <VfxSprite
              vfxId={vfxId}
              size={spriteSize}
              intervalMs={Math.round(115 / speed)}
              bare
            />
          </div>
        )}
      </div>

      {/* Tên ngắn dưới chân trên màn hình vừa/lớn */}
      <span
        className={`mt-1 hidden max-w-[84px] truncate border px-1.5 py-0.5 text-base leading-none font-bold sm:inline-block lg:max-w-[104px] lg:text-lg ${
          theme.palette.isLight
            ? "border-[#C48A28]/60 bg-[#FFFDF8]/90 text-[#2B1810] shadow-[0_1px_0_rgba(43,24,16,0.18)]"
            : "dark-text-shadow border-[#E0AC44]/55 bg-[#3B0D0D]/85 text-[#FFF5DC] shadow-[0_1px_0_rgba(12,27,46,0.45)]"
        }`}
      >
        {meta.shortLabel}
      </span>
      </motion.div>
    </motion.div>
  );
}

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
}: QueueStageProps) {
  const { theme } = useTheme();
  const gateUrl = useThemeAsset(theme?.boardAssets?.gate);
  const queuePathUrl = useThemeAsset(theme?.boardAssets?.queuePath);
  const banishedUrl = useThemeAsset(theme?.boardAssets?.banished);

  if (!theme) return null;

  const hoveredMeta = hoveredRoleId ? theme.animals[hoveredRoleId] : null;
  const hoveredSpec = hoveredRoleId ? ANIMAL_ROLE_SPECS[hoveredRoleId] : null;

  const validSet = new Set(validTargetIds);
  const actingSet = new Set(animFx.actingCardIds);
  const jumpingSet = new Set(animFx.jumpingCardIds);
  const banishingSet = new Set(animFx.banishingCardIds);
  const enteringGateSet = new Set(animFx.enteringGateCardIds);
  const hiddenSet = new Set(animFx.hiddenCardIds ?? []);
  const activeNpcSet = new Set(animFx.activeNpcIds);
  const visibleQueueCount = state.queue.filter(
    (c) => !hiddenSet.has(c.id),
  ).length;

  const gateGlowing = animFx.enteringGateCardIds.length > 0;
  const enforcerActive = activeNpcSet.has("npc_enforcer");
  const isLight = Boolean(theme.palette.isLight);
  const stageBackground =
    theme.palette.stageBg && theme.palette.stageBgBottom
      ? theme.palette.stageBgMid
        ? `linear-gradient(180deg, ${theme.palette.stageBg} 0%, ${theme.palette.stageBgMid} 52%, ${theme.palette.stageBgBottom} 100%)`
        : `linear-gradient(180deg, ${theme.palette.stageBg} 0%, ${theme.palette.stageBgBottom} 100%)`
      : `${theme.palette.panelBg}cc`;

  return (
    <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-2 py-1 sm:px-4 md:gap-3">
      {/* === Dải Cổng & Vực gọn phía trên dành riêng cho MOBILE (< 768px) === */}
      <div className="flex w-full max-w-md items-center justify-between gap-2 md:hidden">
        <div
          style={{
            backgroundColor: theme.palette.panelBg,
            color: theme.palette.textPrimary,
          }}
          className={`relative flex items-center gap-1.5 border-2 px-2 py-1 shadow-[0_2px_0_rgba(43,24,16,0.18)] transition-shadow ${
            enforcerActive
              ? "border-red-600 shadow-[0_0_12px_rgba(220,38,38,0.6)]"
              : isLight
                ? "border-[#B91C1C]/75"
                : "border-rose-500/70"
          }`}
        >
          <NpcSprite
            roleId="npc_enforcer"
            state={enforcerActive ? "action" : "idle"}
            size={36}
          />
          <div className="text-left leading-tight">
            <div
              style={!isLight ? { color: theme.palette.danger ?? "#FDA4AF" } : undefined}
              className={`text-base font-bold ${
                isLight ? "text-[#991B1B]" : "dark-text-shadow"
              }`}
            >
              {theme.zones.banished}
            </div>
            <div className="text-sm font-semibold opacity-90">
              Đã loại:{" "}
              <strong className="font-num">{state.banishedZone.length}</strong>
            </div>
          </div>
        </div>

        <div
          className={`px-2 py-0.5 text-center text-sm font-bold tracking-wide ${
            isLight
              ? "border border-[#C48A28] bg-[#FFFDF8]/90 text-[#9E2A22]"
              : "sky-text-shadow text-[#F5C451]"
          }`}
        >
          {isAnimating
            ? "ĐANG DIỄN HOẠT"
            : targetSelectionActive
              ? "CHỌN MỤC TIÊU"
              : "TIẾN →"}
        </div>

        <div
          style={{
            backgroundColor: theme.palette.panelBg,
            color: theme.palette.textPrimary,
          }}
          className={`flex items-center gap-1.5 border-2 px-2 py-1 shadow-[0_2px_0_rgba(43,24,16,0.18)] transition-shadow ${
            gateGlowing
              ? "border-amber-500 shadow-[0_0_14px_rgba(245,158,11,0.7)]"
              : isLight
                ? "border-[#C48A28]"
                : "border-[#E0AC44]/80"
          }`}
        >
          <div className="text-right leading-tight">
            <div
              style={!isLight ? { color: theme.palette.accent } : undefined}
              className={`text-base font-bold ${
                isLight ? "text-[#157347]" : "dark-text-shadow"
              }`}
            >
              {theme.zones.gate}
            </div>
            <div className="text-sm font-semibold opacity-90">
              Đã vào:{" "}
              <strong className="font-num">{state.gateZone.length}</strong>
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

      {/* === SÂN KHẤU CHÍNH (nền gradient trời xuân dịu mắt, giảm rung nhẹ) === */}
      <motion.div
        animate={
          animFx.screenShake ? { x: [0, -3, 3, -2, 2, 0] } : { x: 0 }
        }
        transition={{ duration: 0.2 / speed, ease: "easeInOut" }}
        style={{
          background: stageBackground,
          borderColor: targetSelectionActive
            ? (theme.palette.info ?? "#1D4ED8")
            : theme.palette.boardBorder,
          boxShadow: "0 4px 0 rgba(43, 24, 16, 0.22)",
        }}
        className="flex w-full max-w-6xl items-end justify-between gap-2 border-2 p-2 transition-colors sm:p-3 md:gap-4 md:border-4 md:p-4"
      >
        {/* Cột Trái (Desktop): Vực Hạ Giới + Thiên Lôi */}
        <div className="hidden w-[140px] shrink-0 flex-col items-center md:flex lg:w-[175px]">
          <div
            style={!isLight ? { color: theme.palette.danger ?? "#FDA4AF" } : undefined}
            className={`mb-1 px-2 py-0.5 text-center text-base leading-none font-bold lg:text-lg ${
              isLight
                ? "border border-[#C48A28]/60 bg-[#FFFDF8]/85 text-[#991B1B]"
                : "sky-text-shadow"
            }`}
          >
            {theme.zones.banished}{" "}
            <span className="font-num">({state.banishedZone.length})</span>
          </div>
          <div className="relative flex h-[96px] w-full items-end justify-center lg:h-[112px]">
            {banishedUrl ? (
              <img
                src={banishedUrl}
                alt={theme.zones.banished}
                className={`pixelated h-full w-full object-contain transition-all ${
                  enforcerActive
                    ? "brightness-115 drop-shadow-[0_0_12px_rgba(220,38,38,0.75)]"
                    : ""
                }`}
              />
            ) : (
              <div
                className={`flex h-[84px] w-[124px] items-center justify-center border-2 border-dashed text-sm font-semibold ${
                  isLight
                    ? "border-red-500 bg-[#EFE5D1]/80 text-[#991B1B]"
                    : "border-rose-400/70 bg-black/40 text-rose-200"
                }`}
              >
                {theme.zones.banished}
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

        {/* Cột Giữa: Con Đường Mây & 5 Ô Hàng Chờ (Framer Motion LayoutGroup) */}
        <div className="flex min-w-0 flex-1 flex-col items-center">
          <div className="mb-1 hidden w-full items-center justify-between gap-2 text-base font-bold md:flex lg:text-lg">
            <span
              style={!isLight ? { color: theme.palette.danger ?? "#FDA4AF" } : undefined}
              className={`px-2 py-0.5 ${
                isLight
                  ? "border border-[#C48A28]/50 bg-[#FFFDF8]/85 text-[#991B1B]"
                  : "sky-text-shadow"
              }`}
            >
              ← #5 Bị loại
            </span>
            <span
              style={{
                color: targetSelectionActive
                  ? (theme.palette.info ?? "#7DD3FC")
                  : theme.palette.textPrimary,
              }}
              className={`px-2.5 py-0.5 ${
                isLight
                  ? "border border-[#C48A28]/60 bg-[#FFFDF8]/90 shadow-[0_1px_0_rgba(43,24,16,0.16)]"
                  : "sky-text-shadow"
              }`}
            >
              {targetSelectionActive
                ? "Bấm vào 1 linh thú đang phát sáng để chọn mục tiêu"
                : `${theme.zones.queue} (${visibleQueueCount}/5)`}
            </span>
            <span
              style={!isLight ? { color: theme.palette.success ?? "#6EE7B7" } : undefined}
              className={`px-2 py-0.5 ${
                isLight
                  ? "border border-[#C48A28]/50 bg-[#FFFDF8]/85 text-[#157347]"
                  : "sky-text-shadow"
              }`}
            >
              #1–#2 Vào Cổng →
            </span>
          </div>

          <div className="relative flex h-[132px] w-full items-end justify-center sm:h-[154px] lg:h-[190px]">
            {queuePathUrl ? (
              <img
                src={queuePathUrl}
                alt={theme.zones.queue}
                className="pixelated pointer-events-none absolute inset-x-0 bottom-0 h-[108px] w-full object-fill sm:h-[126px] lg:h-[154px]"
              />
            ) : (
              <div
                className={`pointer-events-none absolute inset-x-0 bottom-0 grid h-[96px] w-full grid-cols-5 gap-1 border-2 border-dashed p-1.5 sm:h-[114px] ${
                  isLight
                    ? "border-[#C48A28]/60 bg-[#EFE5D1]/60"
                    : "border-white/25 bg-black/30"
                }`}
              />
            )}

            <LayoutGroup id={`queue-stage-${state.gameId}`}>
              <div className="relative z-10 grid w-full grid-cols-5 items-end gap-1 px-0.5 pb-2 sm:gap-2 sm:px-2 sm:pb-3">
                {VISUAL_SLOTS.map(({ queueIndex, label, isDanger, isGate }) => {
                  const rawCard = state.queue[queueIndex];
                  const card =
                    rawCard && !hiddenSet.has(rawCard.id) ? rawCard : undefined;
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
                        <div
                          style={{
                            width: spriteSize + 4,
                            height: spriteSize + 4,
                          }}
                          className={`flex items-center justify-center border-2 border-dashed text-xs font-semibold sm:text-sm ${
                            isLight
                              ? isDanger
                                ? "border-red-400 bg-red-100/75 text-[#991B1B]"
                                : isGate
                                  ? "border-[#C48A28] bg-[#FFFDF8]/80 text-[#9E2A22]"
                                  : "border-[#C48A28]/55 bg-[#FFFDF8]/65 text-[#634636]"
                              : isDanger
                                ? "border-rose-400/60 bg-rose-950/35 text-rose-200/80"
                                : isGate
                                  ? "border-amber-300/60 bg-amber-950/30 text-amber-200/80"
                                  : "border-white/30 bg-black/30 text-white/55"
                          }`}
                        >
                          Trống
                        </div>
                      )}

                      <span
                        className={`mt-1 px-1.5 py-0.5 text-center text-base leading-none font-bold sm:text-lg ${
                          queuePathUrl || isLight
                            ? isDanger
                              ? "text-[#991B1B]"
                              : isGate
                                ? "text-[#0F6A47]"
                                : "text-[#2B1810]"
                            : isDanger
                              ? "sky-text-shadow text-[#FDA4AF]"
                              : isGate
                                ? "sky-text-shadow text-[#6EE7B7]"
                                : "sky-text-shadow text-[#FFF5DC]"
                        }`}
                      >
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </LayoutGroup>
          </div>
        </div>

        {/* Cột Phải (Desktop): Cổng Nam Thiên Môn + Nam Tào & Bắc Đẩu */}
        <div className="hidden w-[140px] shrink-0 flex-col items-center md:flex lg:w-[175px]">
          <div
            style={!isLight ? { color: theme.palette.accent } : undefined}
            className={`mb-1 px-2 py-0.5 text-center text-base leading-none font-bold lg:text-lg ${
              isLight
                ? "border border-[#C48A28]/60 bg-[#FFFDF8]/85 text-[#157347]"
                : "sky-text-shadow"
            }`}
          >
            {theme.zones.gate}{" "}
            <span className="font-num">({state.gateZone.length})</span>
          </div>
          <div className="relative flex h-[96px] w-full items-end justify-center lg:h-[112px]">
            {gateUrl ? (
              <img
                src={gateUrl}
                alt={theme.zones.gate}
                className={`pixelated h-full w-full object-contain transition-all ${
                  gateGlowing
                    ? "scale-105 brightness-115 drop-shadow-[0_0_16px_rgba(245,158,11,0.8)]"
                    : ""
                }`}
              />
            ) : (
              <div
                style={{ borderColor: theme.palette.boardBorder }}
                className={`flex h-[84px] w-[124px] items-center justify-center border-2 border-dashed text-sm font-semibold ${
                  isLight
                    ? "bg-[#EFE5D1]/80 text-[#9E2A22]"
                    : "bg-black/40 text-amber-200"
                }`}
              >
                {theme.zones.gate}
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

      {/* Thanh xem nhanh mô tả chiêu */}
      <div
        style={
          isLight
            ? {
                backgroundColor: theme.palette.panelBg,
                borderColor: hoveredMeta ? theme.palette.accent : "#D4C3A3",
                color: theme.palette.textPrimary,
              }
            : {
                borderColor: hoveredMeta
                  ? theme.palette.accent
                  : `${theme.palette.boardBorder}8C`,
              }
        }
        className={`flex min-h-8 w-full max-w-2xl items-center justify-center border px-4 py-1.5 text-center text-base leading-snug sm:text-lg ${
          isLight
            ? "shadow-[0_2px_0_rgba(43,24,16,0.16)]"
            : "dark-text-shadow bg-[#3B0D0D]/80 text-[#F3D9A4] shadow-[0_2px_0_rgba(0,0,0,0.28)]"
        }`}
      >
        {hoveredMeta && hoveredSpec ? (
          <span className="line-clamp-2">
            <strong style={{ color: theme.palette.accent }}>
              [{hoveredSpec.rank}] {hoveredMeta.name}:
            </strong>{" "}
            <span style={!isLight ? { color: theme.palette.textPrimary } : undefined}>
              {hoveredMeta.abilitySummary}
            </span>
          </span>
        ) : (
          <span
            style={{
              color: isLight ? theme.palette.textMuted : "#F3D9A4",
            }}
          >
            Di chuột lên bài để xem nhanh chiêu · Bấm &ldquo;?&rdquo; hoặc
            chạm thú để xem chi tiết
          </span>
        )}
      </div>
    </section>
  );
}
