import { useEffect, useState } from "react";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type NpcRoleId,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";

export type SpriteState = "idle" | "action";

interface AnimalSpriteProps {
  roleId: AnimalRoleId;
  state?: SpriteState;
  ownerId?: PlayerId;
  size?: number;
  showGrid?: boolean;
  flipX?: boolean;
  frameBg?: string;
  frameBorderColor?: string;
  thinBorder?: boolean;
  className?: string;
}

interface NpcSpriteProps {
  roleId: NpcRoleId;
  state?: SpriteState;
  size?: number;
  showGrid?: boolean;
  flipX?: boolean;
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
}: {
  src: string;
  alt: string;
  state: SpriteState;
  size: number;
  showGrid?: boolean;
  flipX?: boolean;
}) {
  const [step, setStep] = useState<0 | 1>(0);

  useEffect(() => {
    setStep(0);
    const intervalMs = state === "action" ? 225 : 400;
    const timer = window.setInterval(() => {
      setStep((prev) => (prev === 0 ? 1 : 0));
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [state]);

  // Idle dùng frame 0-1, Action dùng frame 2-3
  const frameIndex = state === "action" ? 2 + step : step;
  const offsetX = frameIndex * size;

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
        style={{
          width: size * 4,
          height: size,
          transform: `translateX(-${offsetX}px)`,
        }}
        className="block max-w-none pixelated"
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

export function AnimalSprite({
  roleId,
  state = "idle",
  ownerId,
  size = 64,
  showGrid = false,
  flipX = false,
  frameBg,
  frameBorderColor,
  thinBorder = false,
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

  const ringColor =
    ownerId === "p1"
      ? (theme?.palette.teamColors?.p1 ?? theme?.palette.p1Color)
      : ownerId === "p2"
        ? (theme?.palette.teamColors?.p2 ?? theme?.palette.p2Color)
        : undefined;

  // Giữ khung ảnh bên trong đúng bội số nguyên (cộng 2px nếu viền mảnh, 4px nếu viền 2px)
  const borderWidth = thinBorder ? 1 : 2;
  const outerSize = size + borderWidth * 2;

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
        borderColor: frameBorderColor ?? ringColor ?? theme.palette.boardBorder,
        backgroundColor:
          frameBg ??
          (theme.palette.isLight
            ? "rgba(239, 229, 209, 0.72)"
            : "rgba(0, 0, 0, 0.3)"),
        boxShadow:
          ringColor && !frameBorderColor
            ? `0 2px 0 rgba(43, 24, 16, 0.22), inset 0 0 10px ${ringColor}33`
            : undefined,
      }}
      className={`relative inline-flex items-center justify-center ${
        thinBorder ? "border" : "border-2"
      } select-none ${className}`}
      title={`${meta.name} (Sức mạnh ${spec.rank})`}
    >
      {/* Đế hào quang phân biệt phe P1 vs P2 dưới chân nhân vật */}
      {ringColor && (
        <div
          style={{
            backgroundColor: `${ringColor}44`,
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
        />
      ) : (
        <div
          style={{
            width: Math.max(32, size - 8),
            height: Math.max(32, size - 8),
            backgroundColor: meta.color,
            boxShadow:
              "inset -3px -3px 0 rgba(0,0,0,0.35), inset 3px 3px 0 rgba(255,255,255,0.25)",
          }}
          className={`pixelated relative z-10 flex flex-col items-center justify-center border-2 border-black text-white ${
            state === "action" ? "animate-sprite-action" : "animate-sprite-idle"
          }`}
        >
          <span className="text-xl leading-none font-bold drop-shadow-[1px_1px_0_#000]">
            {spec.rank}
          </span>
          <span className="mt-0.5 text-sm leading-none tracking-tight drop-shadow-[1px_1px_0_#000]">
            {meta.shortLabel}
          </span>
        </div>
      )}

      {ownerId && (
        <span
          style={{ backgroundColor: ringColor }}
          className="absolute -right-2 -bottom-2 z-20 border border-[#FFFDF8] px-1 text-xs leading-tight font-bold text-white shadow-[0_1px_0_rgba(43,24,16,0.3)]"
        >
          {ownerId.toUpperCase()}
        </span>
      )}
    </div>
  );
}

export function NpcSprite({
  roleId,
  state = "idle",
  size = 64,
  showGrid = false,
  flipX = false,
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
        state === "action" ? "animate-sprite-action" : "animate-sprite-idle"
      } ${className}`}
      title={meta.name}
    >
      {meta.shortLabel}
    </div>
  );
}
