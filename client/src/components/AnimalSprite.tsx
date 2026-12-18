import { memo, useEffect, useState } from "react";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type NpcRoleId,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import { getPlayerColor } from "../utils/playerColors";

export type SpriteState = "idle" | "action";

interface AnimalSpriteProps {
  roleId: AnimalRoleId;
  state?: SpriteState;
  ownerId?: PlayerId;
  size?: number;
  showGrid?: boolean;
  flipX?: boolean;
  animated?: boolean;
  className?: string;
}

interface NpcSpriteProps {
  roleId: NpcRoleId;
  state?: SpriteState;
  size?: number;
  showGrid?: boolean;
  flipX?: boolean;
  animated?: boolean;
  className?: string;
}

function useImageReady(src: string | null): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!src) {
      setReady(false);
      return;
    }

    let active = true;
    const img = new Image();
    img.onload = () => {
      if (active) setReady(true);
    };
    img.onerror = () => {
      if (active) setReady(false);
    };
    img.src = src;

    return () => {
      active = false;
    };
  }, [src]);

  return ready;
}

function SpriteSheetViewport({
  src,
  alt,
  state,
  size,
  showGrid,
  flipX = false,
  animated = true,
}: {
  src: string;
  alt: string;
  state: SpriteState;
  size: number;
  showGrid?: boolean;
  flipX?: boolean;
  animated?: boolean;
}) {
  // Idle dùng 2 frame đầu (0, 1), Action dùng 2 frame cuối (2, 3) qua GPU keyframes
  const animClass = animated
    ? state === "action"
      ? "sprite-anim-2-action"
      : "sprite-anim-2-idle"
    : "";

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative z-10 overflow-hidden select-none ${
        flipX ? "-scale-x-100" : ""
      }`}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        decoding="async"
        style={{
          width: size * 4,
          height: size,
          ...(animated
            ? undefined
            : {
                transform:
                  state === "action"
                    ? "translate3d(-50%, 0, 0)"
                    : "translate3d(0%, 0, 0)",
              }),
        }}
        className={`block max-w-none pixelated ${animClass}`}
      />
      {showGrid && (
        <div className="pointer-events-none absolute inset-0 border border-cyan-300/70">
          <div className="absolute inset-y-0 left-1/2 w-px bg-cyan-300/60" />
          <div className="absolute inset-x-0 bottom-[10%] h-px bg-rose-400/80" />
        </div>
      )}
    </div>
  );
}

export const AnimalSprite = memo(function AnimalSprite({
  roleId,
  state = "idle",
  ownerId,
  size = 64,
  showGrid = false,
  flipX = false,
  animated = true,
  className = "",
}: AnimalSpriteProps) {
  const { theme } = useTheme();
  const spec = ANIMAL_ROLE_SPECS[roleId];
  const meta = theme?.animals[roleId];

  const spriteUrl =
    theme && theme.spriteMode === "spritesheet" && meta?.spriteFile
      ? `/themes/${theme.id}/${meta.spriteFile}`
      : null;

  const hasSheet = useImageReady(spriteUrl);

  const playerColor = ownerId ? getPlayerColor(ownerId) : undefined;
  const ringColor = playerColor?.border;

  // Cộng thêm 4px cho border-2 (2px mỗi cạnh) để khung ảnh bên trong giữ đúng bội số nguyên của 48px
  const outerSize = size + 4;

  if (!theme || !meta) {
    return (
      <div
        style={{ width: outerSize, height: outerSize }}
        className={`border-2 border-dashed border-stone-500 bg-stone-900 ${className}`}
      />
    );
  }

  return (
    <div
      style={{
        width: outerSize,
        height: outerSize,
        borderColor: ringColor ?? theme.palette.boardBorder,
        boxShadow: ringColor
          ? `0 0 0 2px #000, inset 0 0 12px ${ringColor}55`
          : undefined,
      }}
      className={`relative inline-flex items-center justify-center border-2 bg-black/30 select-none ${className}`}
      title={`${meta.name} (Sức mạnh ${spec.rank})`}
    >
      {/* Đế hào quang phân biệt phe P1 (Đỏ Tết) vs P2 (Xanh Ngọc) dưới chân nhân vật */}
      {ringColor && (
        <div
          style={{
            backgroundColor: `${ringColor}66`,
            borderColor: ringColor,
          }}
          className="pointer-events-none absolute bottom-1 h-[22%] w-[78%] rounded-full border-2"
        />
      )}

      {hasSheet && spriteUrl ? (
        <SpriteSheetViewport
          src={spriteUrl}
          alt={meta.name}
          state={state}
          size={size}
          showGrid={showGrid}
          flipX={flipX}
          animated={animated}
        />
      ) : (
        <div
          style={{
            width: Math.max(32, size - 8),
            height: Math.max(32, size - 8),
            backgroundColor: playerColor ? playerColor.badgeBg : meta.color,
            color: playerColor ? playerColor.badgeText : "#ffffff",
            boxShadow:
              "inset -3px -3px 0 rgba(0,0,0,0.35), inset 3px 3px 0 rgba(255,255,255,0.25)",
          }}
          className={`pixelated relative z-10 flex flex-col items-center justify-center border-2 border-black ${
            animated
              ? state === "action"
                ? "animate-sprite-action"
                : "animate-sprite-idle"
              : ""
          }`}
        >
          <span className="text-xl leading-none font-bold [text-shadow:1px_1px_0_#000]">
            {spec.rank}
          </span>
          <span className="mt-0.5 text-sm leading-none tracking-tight [text-shadow:1px_1px_0_#000]">
            {meta.shortLabel}
          </span>
        </div>
      )}

      {ownerId && playerColor && (
        <span
          style={{
            backgroundColor: playerColor.badgeBg,
            color: playerColor.badgeText,
          }}
          className="absolute -bottom-2 -right-2 z-20 border border-black px-1 text-xs leading-tight font-bold"
        >
          {playerColor.shortLabel}
        </span>
      )}
    </div>
  );
});

export const NpcSprite = memo(function NpcSprite({
  roleId,
  state = "idle",
  size = 64,
  showGrid = false,
  flipX = false,
  animated = true,
  className = "",
}: NpcSpriteProps) {
  const { theme } = useTheme();
  const meta = theme?.npcs[roleId];

  const spriteUrl =
    theme && theme.spriteMode === "spritesheet" && meta?.spriteFile
      ? `/themes/${theme.id}/${meta.spriteFile}`
      : null;

  const hasSheet = useImageReady(spriteUrl);

  if (!theme || !meta) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`inline-flex shrink-0 border border-dashed border-stone-500 bg-stone-900 ${className}`}
      />
    );
  }

  if (hasSheet && spriteUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ${className}`}
        title={meta.name}
      >
        <SpriteSheetViewport
          src={spriteUrl}
          alt={meta.name}
          state={state}
          size={size}
          showGrid={showGrid}
          flipX={flipX}
          animated={animated}
        />
      </div>
    );
  }

  // Fallback chỉ dùng khi ở theme placeholder (không có ảnh spritesheet)
  return (
    <div
      style={{
        width: size,
        height: size,
        backgroundColor: `${meta.color}33`,
        borderColor: meta.color,
      }}
      className={`inline-flex shrink-0 items-center justify-center border border-dashed text-xs font-bold text-white select-none ${
        animated
          ? state === "action"
            ? "animate-sprite-action"
            : "animate-sprite-idle"
          : ""
      } ${className}`}
      title={meta.name}
    >
      {meta.shortLabel}
    </div>
  );
});
