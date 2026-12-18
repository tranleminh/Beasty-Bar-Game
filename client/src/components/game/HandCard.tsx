import { memo, useRef, type PointerEvent } from "react";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type CardInstance,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { getPlayerColor } from "../../utils/playerColors";
import { AnimalSprite } from "../AnimalSprite";

interface HandCardProps {
  card: CardInstance;
  selected?: boolean;
  disabled?: boolean;
  spriteSize?: number;
  onSelect?: (card: CardInstance) => void;
  onInspect: (roleId: AnimalRoleId, ownerId?: PlayerId) => void;
  onHoverRole?: (roleId: AnimalRoleId | null) => void;
}

const LONG_PRESS_MS = 360;
const MOVE_CANCEL_PX = 12;

export const HandCard = memo(function HandCard({
  card,
  selected = false,
  disabled = false,
  spriteSize = 48,
  onSelect,
  onInspect,
  onHoverRole,
}: HandCardProps) {
  const { theme, t, getRoleText } = useTheme();
  const holdTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  if (!theme) return null;

  const spec = ANIMAL_ROLE_SPECS[card.roleId];
  const roleText = getRoleText(card.roleId);
  const playerColor = getPlayerColor(card.ownerId);

  const clearHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    longPressedRef.current = false;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    clearHold();
    holdTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      // Rung phản hồi nhẹ trên Android hỗ trợ Vibration API
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate?.(15);
      }
      onInspect(card.roleId, card.ownerId);
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!startPosRef.current || holdTimerRef.current === null) return;
    const dx = Math.abs(e.clientX - startPosRef.current.x);
    const dy = Math.abs(e.clientY - startPosRef.current.y);
    if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) {
      clearHold();
    }
  };

  const handleClick = () => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    if (!disabled && onSelect) {
      onSelect(card);
    }
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      onClick={handleClick}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !disabled && onSelect) {
          e.preventDefault();
          onSelect(card);
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={clearHold}
      onPointerLeave={() => {
        clearHold();
        onHoverRole?.(null);
      }}
      onPointerCancel={clearHold}
      onMouseEnter={() => onHoverRole?.(card.roleId)}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        backgroundColor: theme.palette.panelBg,
        borderColor: selected ? "#fef08a" : playerColor.border,
      }}
      className={`touch-card relative flex h-full cursor-pointer flex-col items-center justify-between border-2 p-1 text-center shadow-[3px_3px_0_0_#000] select-none transition-transform sm:p-2 ${
        selected
          ? "-translate-y-2 ring-2 ring-amber-300"
          : "hover:-translate-y-1"
      } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
    >
      {/* Hàng trên: Số sức mạnh 1-12 đồng bộ màu phe + nút ? xem chi tiết */}
      <div className="flex w-full items-center justify-between gap-0.5">
        <span
          style={{
            backgroundColor: playerColor.badgeBg,
            borderColor: playerColor.border,
            color: playerColor.badgeText,
            boxShadow: "1px 1px 0 #000",
          }}
          className="inline-flex min-w-[24px] items-center justify-center border-2 px-1 text-lg leading-none font-bold sm:min-w-[30px] sm:text-2xl"
        >
          {spec.rank}
        </span>

        <div className="flex items-center gap-0.5">
          <span className="hidden text-xs text-amber-300 sm:inline sm:text-sm">
            ★{spec.points}
          </span>
          <button
            type="button"
            aria-label={`Xem chi tiết ${roleText.name}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onInspect(card.roleId, card.ownerId);
            }}
            className="flex h-5 w-5 cursor-pointer items-center justify-center border border-amber-300/80 bg-black/70 text-xs leading-none font-bold text-amber-200 hover:bg-amber-400 hover:text-black sm:h-6 sm:w-6 sm:text-base"
          >
            ?
          </button>
        </div>
      </div>

      {/* Giữa: Sprite nhân vật */}
      <div className="my-1 flex items-center justify-center">
        <AnimalSprite
          roleId={card.roleId}
          ownerId={card.ownerId}
          size={spriteSize}
        />
      </div>

      {/* Dưới: Tên thẻ + ký hiệu nhanh loại chiêu */}
      <div className="w-full">
        <div className="truncate text-sm leading-tight font-bold sm:text-lg">
          <span className="sm:hidden">{roleText.shortName}</span>
          <span className="hidden sm:inline">{roleText.name}</span>
        </div>
        <div className="mt-0.5 flex items-center justify-center gap-1 text-[11px] leading-none opacity-80 sm:text-xs">
          {spec.isRecurring && (
            <span className="text-amber-300" title={t("ui.timingRecurring")}>
              ↻ {t("ui.timingRecurring")}
            </span>
          )}
          {spec.requiresTarget && (
            <span className="text-cyan-300" title={t("ui.requiresTargetTag")}>
              ◎ {t("ui.requiresTargetTag")}
            </span>
          )}
          {!spec.isRecurring && !spec.requiresTarget && (
            <span className="opacity-70">⚡ {t("ui.timingInstant")}</span>
          )}
        </div>
      </div>
    </div>
  );
});
