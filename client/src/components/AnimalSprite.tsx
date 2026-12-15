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
      ? theme?.palette.p1Color
      : ownerId === "p2"
        ? theme?.palette.p2Color
        : undefined;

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
          className="absolute -bottom-2 -right-2 z-20 border border-black px-1 text-xs leading-tight text-white"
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
        borderColor: meta.color,
      }}
      className={`relative inline-flex items-center justify-center border-2 bg-black/40 select-none ${className}`}
      title={meta.name}
    >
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
          className={`pixelated flex flex-col items-center justify-center border-2 border-black text-white ${
            state === "action" ? "animate-sprite-action" : "animate-sprite-idle"
          }`}
        >
          <span className="text-xs leading-none uppercase opacity-90 drop-shadow-[1px_1px_0_#000]">
            NPC
          </span>
          <span className="mt-1 text-sm leading-none font-bold drop-shadow-[1px_1px_0_#000]">
            {meta.shortLabel}
          </span>
        </div>
      )}
    </div>
  );
}
