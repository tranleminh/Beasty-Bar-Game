import { useRef, type PointerEvent } from "react";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type CardInstance,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { AnimalSprite } from "../AnimalSprite";

interface HandCardProps {
  card: CardInstance;
  selected?: boolean;
  disabled?: boolean;
  spriteSize?: number;
  onSelect?: (card: CardInstance) => void;
  onInspect: (roleId: AnimalRoleId) => void;
  onHoverRole?: (roleId: AnimalRoleId | null) => void;
}

const LONG_PRESS_MS = 360;
const MOVE_CANCEL_PX = 12;

export function HandCard({
  card,
  selected = false,
  disabled = false,
  spriteSize = 48,
  onSelect,
  onInspect,
  onHoverRole,
}: HandCardProps) {
  const { theme } = useTheme();
  const holdTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  if (!theme) return null;

  const spec = ANIMAL_ROLE_SPECS[card.roleId];
  const meta = theme.animals[card.roleId];
  const isLight = Boolean(theme.palette.isLight);
  const isLacquerCard = theme.id === "tet_zodiac" || !isLight;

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
      onInspect(card.roleId);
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
      aria-disabled={disabled}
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
        ...(isLacquerCard
          ? undefined
          : {
              backgroundColor: theme.palette.panelBg,
              borderColor: selected ? theme.palette.accent : "#D4C3A3",
              color: theme.palette.textPrimary,
            }),
        boxShadow: selected
          ? "0 4px 0 rgba(0, 0, 0, 0.45)"
          : "0 3px 0 rgba(20, 4, 4, 0.4)",
      }}
      className={`touch-card relative flex h-full cursor-pointer flex-col items-center justify-between border-2 p-1.5 text-center select-none transition-transform sm:p-2 ${
        isLacquerCard
          ? `hand-card-lacquer dark-text-shadow text-[#FFF5DC] ${
              selected ? "hand-card-lacquer-selected" : ""
            }`
          : ""
      } ${
        selected ? "-translate-y-2 ring-2 ring-[#FDE047]" : "hover:-translate-y-1"
      } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
    >
      {/* Hàng trên: Số sức mạnh 1-12 + điểm ★ & nút ? */}
      <div className="flex w-full items-center justify-between gap-0.5">
        <span className="font-num inline-flex min-w-[28px] items-center justify-center border border-[#C8963E] bg-[#3A0E0E] px-1.5 py-0.5 text-xl leading-none font-bold text-[#FDE047] shadow-[0_1px_0_rgba(0,0,0,0.45)] sm:min-w-[34px] sm:text-2xl">
          {spec.rank}
        </span>

        <div className="flex items-center gap-1">
          <span
            className={`font-num hidden px-1 py-0.5 text-sm leading-none font-bold sm:inline sm:text-base ${
              isLacquerCard
                ? "border border-[#C8963E]/65 bg-[#3A0E0E] text-[#FDE047]"
                : "text-[#9E2A22]"
            }`}
          >
            ★{spec.points}
          </span>
          <button
            type="button"
            aria-label={`Xem chi tiết ${meta.name}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onInspect(card.roleId);
            }}
            className={`flex h-5 w-5 cursor-pointer items-center justify-center border text-sm leading-none font-bold sm:h-6 sm:w-6 sm:text-base ${
              isLacquerCard
                ? "border-[#C8963E] bg-[#3A0E0E] text-[#FDE047] hover:bg-[#FDE047] hover:text-[#2B110E]"
                : "border-[#C48A28] bg-[#EFE5D1] text-[#2B1810] hover:bg-[#B8332A] hover:text-[#FFFDF8]"
            }`}
          >
            ?
          </button>
        </div>
      </div>

      {/* Giữa: Sprite con thú đặt trên nền đỏ trầm #3A0E0E viền vàng mảnh */}
      <div className="my-0.5 flex items-center justify-center">
        <AnimalSprite
          roleId={card.roleId}
          ownerId={card.ownerId}
          size={spriteSize}
          frameBg={isLacquerCard ? "#3A0E0E" : undefined}
          frameBorderColor={isLacquerCard ? "#C8963E" : undefined}
          thinBorder={isLacquerCard}
        />
      </div>

      {/* Dưới: Tên con giáp #FFF5DC + nhãn loại chiêu đồng bộ nền sơn mài */}
      <div className="w-full">
        <div
          className={`truncate text-lg leading-none font-bold sm:text-xl ${
            isLacquerCard ? "text-[#FFF5DC]" : "text-[#2B1810]"
          }`}
        >
          <span className="sm:hidden">{meta.shortLabel}</span>
          <span className="hidden sm:inline">{meta.name}</span>
        </div>
        <div className="mt-1 flex items-center justify-center text-sm leading-none font-bold">
          {spec.isRecurring && (
            <span
              className={`rounded-sm border px-1.5 py-0.5 ${
                isLacquerCard
                  ? "border-[#FDE047]/65 bg-[#3A0E0E] text-[#FDE047]"
                  : "border-amber-300 bg-amber-100 text-amber-900"
              }`}
              title="Lặp lại mỗi lượt"
            >
              ↻ Lặp
            </span>
          )}
          {spec.requiresTarget && (
            <span
              className={`rounded-sm border px-1.5 py-0.5 ${
                isLacquerCard
                  ? "border-sky-300/65 bg-[#0F2942] text-sky-200"
                  : "border-sky-300 bg-sky-100 text-sky-900"
              }`}
              title="Cần chọn mục tiêu"
            >
              ◎ Chọn
            </span>
          )}
          {!spec.isRecurring && !spec.requiresTarget && (
            <span
              className={`rounded-sm border px-1.5 py-0.5 ${
                isLacquerCard
                  ? "border-[#C8963E]/60 bg-[#3A0E0E] text-[#F3D9A4]"
                  : "border-[#D4C3A3] bg-[#EFE5D1] text-[#634636]"
              }`}
            >
              ⚡ Tức thì
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
