import { memo, useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type CardInstance,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import type { RoleDisplayText } from "../../theme/types";
import { getPlayerColor } from "../../utils/playerColors";
import { AnimalAvatar } from "../AnimalAvatar";
import { SkillSymbolBar } from "./SkillSymbolBar";

interface HandCardProps {
  card: CardInstance;
  selected?: boolean;
  disabled?: boolean;
  spriteSize?: number;
  compact?: boolean;
  onSelect?: (card: CardInstance) => void;
  onInspect: (roleId: AnimalRoleId, ownerId?: PlayerId) => void;
  onHoverRole?: (roleId: AnimalRoleId | null) => void;
  onArtStatusChange?: (cardId: string, isFullArt: boolean) => void;
}

const LONG_PRESS_MS = 360;
const MOVE_CANCEL_PX = 12;
const SWALLOWTAIL_CLIP = "polygon(0 0, 100% 0, 100% 82%, 50% 100%, 0 82%)";

function resolveCardLabels(roleText: RoleDisplayText): {
  displayShortName: string;
  displaySkillName: string;
} {
  const displayShortName =
    roleText.shortName?.trim() || roleText.name.split("(")[0].trim();

  let displaySkillName = roleText.abilityName?.trim() || "";
  if (!displaySkillName && roleText.detailDesc.includes(":")) {
    const beforeColon = roleText.detailDesc.split(":")[0].trim();
    if (beforeColon.length <= 28) {
      displaySkillName = beforeColon;
    }
  }

  return { displayShortName, displaySkillName };
}

export const HandCard = memo(function HandCard({
  card,
  selected = false,
  disabled = false,
  spriteSize = 48,
  compact = false,
  onSelect,
  onInspect,
  onHoverRole,
  onArtStatusChange,
}: HandCardProps) {
  const { theme, getRoleText, getCardFrameUrl, resolveCardArt } = useTheme();
  const cardArt = resolveCardArt(card.roleId, card.ownerId);
  const cardArtUrl = cardArt.url;
  const cardFrameUrl = getCardFrameUrl();
  const [imgFailed, setImgFailed] = useState(false);
  const [frameError, setFrameError] = useState(false);

  const holdTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setImgFailed(false);
  }, [cardArtUrl]);

  useEffect(() => {
    setFrameError(false);
  }, [cardFrameUrl]);

  const hasCardArt = Boolean(cardArtUrl && !imgFailed);
  const isFullBaked = hasCardArt && cardArt.mode === "full-baked";
  const isArtOnly = hasCardArt && cardArt.mode === "art-only";

  useEffect(() => {
    onArtStatusChange?.(card.id, hasCardArt);
  }, [card.id, hasCardArt, onArtStatusChange]);

  if (!theme) return null;

  const spec = ANIMAL_ROLE_SPECS[card.roleId];
  const roleText = getRoleText(card.roleId);
  const { displayShortName, displaySkillName } = resolveCardLabels(roleText);
  const playerColor = getPlayerColor(card.ownerId);
  const hasFrameOverlay = Boolean(cardFrameUrl && !frameError);
  const tooltipText = roleText.abilityName
    ? `[${spec.rank}] ${roleText.name} — ${roleText.abilityName}: ${roleText.shortDesc}`
    : `[${spec.rank}] ${roleText.name} — ${roleText.shortDesc}`;

  const avatarFallbackSize = compact
    ? Math.max(48, Math.min(58, spriteSize))
    : Math.max(76, Math.min(112, spriteSize));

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

  if (isFullBaked && cardArtUrl) {
    return (
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        title={tooltipText}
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
          transform: selected ? "translateY(-6px)" : undefined,
        }}
        className={`touch-card relative flex h-full w-full cursor-pointer items-center justify-center overflow-visible rounded-[8px] select-none transition-all duration-150 ease-out ${
          selected
            ? "z-10 ring-2 ring-[#FDE047] shadow-[0_0_14px_rgba(253,224,71,0.55),3px_3px_0_0_#000]"
            : disabled
              ? "cursor-not-allowed opacity-60 grayscale-[20%] drop-shadow-[2px_3px_0_rgba(0,0,0,0.85)]"
              : "drop-shadow-[2px_3px_0_rgba(0,0,0,0.85)] hover:-translate-y-1 hover:ring-1 hover:ring-amber-300/80 hover:shadow-[0_0_10px_rgba(251,191,36,0.4)]"
        }`}
      >
        <img
          src={cardArtUrl}
          alt={roleText.name}
          decoding="async"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="pointer-events-none h-full w-full object-contain select-none"
        />

        {/* Vùng bấm ? tương tác khớp chính xác biểu tượng ? vẽ sẵn ở góc trên-phải ảnh full-baked */}
        <button
          type="button"
          aria-label={`Xem chi tiết ${roleText.name}`}
          title="Xem chi tiết kỹ năng"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onInspect(card.roleId, card.ownerId);
          }}
          className="absolute top-[5%] right-[5%] z-20 h-[14%] w-[20%] cursor-pointer rounded-sm border border-transparent bg-transparent transition-colors hover:border-[#FDE047]/80 hover:bg-[#FDE047]/15"
        />
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      title={tooltipText}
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
        background: "linear-gradient(180deg, #9B231D 0%, #6E1615 100%)",
        borderColor: selected ? "#FDE047" : "#C8963E",
        transform: selected ? "translateY(-6px)" : undefined,
      }}
      className={`touch-card relative flex h-full w-full cursor-pointer flex-col items-center justify-between overflow-visible border-2 text-center shadow-[3px_3px_0_0_#000] select-none transition-transform duration-150 ease-out ${
        compact ? "p-[4px]" : "p-1.5"
      } ${selected ? "z-10" : "hover:-translate-y-1"} ${
        disabled ? "cursor-not-allowed opacity-60" : ""
      }`}
    >
      {/* Chế độ art-only: dùng ảnh pre-baked làm tranh nền, giữ lớp thông số sắc nét của React phía trên */}
      {isArtOnly && cardArtUrl && (
        <img
          src={cardArtUrl}
          alt=""
          aria-hidden="true"
          decoding="async"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover select-none"
        />
      )}
      {/* Khung hoa văn tùy chọn từ theme.json (cardFrameFile), tự ẩn khi chưa có file */}
      {hasFrameOverlay && cardFrameUrl ? (
        <img
          src={cardFrameUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          onError={() => setFrameError(true)}
          className="pointer-events-none absolute inset-0 z-10 h-full w-full object-fill"
        />
      ) : (
        <div
          aria-hidden="true"
          style={{
            borderColor: selected
              ? "rgba(253, 224, 71, 0.8)"
              : "rgba(232, 185, 84, 0.5)",
          }}
          className="pointer-events-none absolute inset-[2px] border"
        />
      )}

      {/* Góc trên-trái: Cờ đuôi nheo số Sức mạnh (1–12), viền vàng sáng tách khỏi nền đỏ */}
      <div
        style={{
          backgroundColor: selected ? "#FEF08A" : "#F5C451",
          clipPath: SWALLOWTAIL_CLIP,
          padding: compact ? "1.5px" : "2px",
          paddingTop: 0,
        }}
        className={`pointer-events-none absolute top-0 z-20 ${
          compact ? "left-1 h-[31px] w-[26px]" : "left-1.5 h-[44px] w-[36px]"
        }`}
      >
        <div
          style={{
            backgroundColor: playerColor.badgeBg,
            color: playerColor.badgeText,
            clipPath: SWALLOWTAIL_CLIP,
          }}
          className={`flex h-full w-full items-center justify-center pb-1 leading-none font-extrabold tabular-nums ${
            compact ? "text-base" : "text-2xl"
          }`}
        >
          {spec.rank}
        </div>
      </div>

      {/* Góc trên-phải: Nút ? mở chi tiết (có vùng chạm mở rộng cho mobile) */}
      <button
        type="button"
        aria-label={`Xem chi tiết ${roleText.name}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onInspect(card.roleId, card.ownerId);
        }}
        className={`absolute top-1 right-1 z-20 flex cursor-pointer items-center justify-center border border-[#E0AC44] bg-[#3A0E0E] leading-none font-bold text-[#FDE047] transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:bg-[#FDE047] hover:text-[#2B110E] ${
          compact
            ? "h-[18px] w-[18px] text-[11px]"
            : "h-[24px] w-[24px] text-base"
        }`}
      >
        ?
      </button>

      {/* Giữa trên: Khung tròn Medallion lớn nền kem mây ấm + Avatar + Huy hiệu điểm phụ ★ */}
      <div
        className={`relative z-10 flex aspect-square shrink-0 items-center justify-center ${
          compact ? "mt-0.5 w-[68%]" : "mt-1.5 w-[72%] md:w-[70%] lg:w-[72%]"
        } ${isArtOnly ? "opacity-0 pointer-events-none" : ""}`}
      >
        <div
          style={{
            backgroundColor: "#F5E6C4",
            borderColor: "#E0AC44",
            boxShadow:
              "inset 0 2px 4px rgba(43, 24, 16, 0.24), 0 1px 0 #000",
          }}
          className="relative flex h-full w-full items-center justify-center rounded-full border-2 p-0.5"
        >
          <AnimalAvatar
            roleId={card.roleId}
            fallbackSize={avatarFallbackSize}
          />
        </div>

        {/* Huy hiệu điểm phụ ★2 / ★3 / ★4 luôn hiển thị rõ trên cả PC lẫn Mobile */}
        <span
          style={{
            backgroundColor: "#3A0E0E",
            borderColor: "#F5C451",
            color: "#FDE047",
            boxShadow: "1px 1px 0 #000",
          }}
          className={`absolute -right-1.5 bottom-0 z-20 inline-flex items-center justify-center rounded-full border leading-none font-bold tabular-nums ${
            compact ? "px-1 py-[2px] text-[9px]" : "px-1.5 py-[2px] text-xs"
          }`}
        >
          ★{spec.points}
        </span>
      </div>

      {/* Dưới Medallion: Tên ngắn 1 chữ + tên chiêu (ẩn trên mobile) + thanh Symbol */}
      <div className="relative z-10 flex w-full shrink-0 flex-col items-center justify-end gap-0.5">
        <div
          style={{
            color: "#FFF3C4",
            textShadow: "0 1.5px 0 #1C0605, 0 2px 3px rgba(0, 0, 0, 0.45)",
          }}
          className={`w-full truncate font-extrabold tracking-wide ${
            compact
              ? "text-[15px] leading-none"
              : "text-xl leading-none sm:text-2xl"
          }`}
        >
          {displayShortName}
        </div>

        {!compact && displaySkillName && (
          <div
            style={{ color: "#F3D9A4" }}
            className="hidden w-full truncate text-xs leading-tight md:block"
          >
            {displaySkillName}
          </div>
        )}

        {/* Đáy thẻ: Thanh biểu tượng kỹ năng */}
        <SkillSymbolBar
          roleId={card.roleId}
          compact={compact}
          className="mt-0.5"
        />
      </div>
    </div>
  );
});
