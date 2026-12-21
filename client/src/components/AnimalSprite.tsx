import { memo, useEffect, useState, type CSSProperties } from "react";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type NpcRoleId,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import type { SpriteAnimClip } from "../theme/types";
import { getPlayerColor } from "../utils/playerColors";

export type SpriteState = "idle" | "action";

interface AnimalSpriteProps {
  roleId: AnimalRoleId;
  state?: SpriteState;
  /** Alias tường minh cho state (phục vụ API Epic 9). */
  mode?: SpriteState;
  /** Multi-clip state machine (idle, move, dash, flee, roar_front, roar_rear, ...). */
  clip?: SpriteAnimClip;
  /** Tăng số này để phát lại clip 1-shot từ frame 0. */
  replayNonce?: number;
  /** Bật VFX nhẹ (afterimage + cánh hoa đào) khi chạy clip dash của Thìn. */
  dashVfx?: boolean;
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

function useImageStatus(
  src: string | null,
): "idle" | "loading" | "ready" | "error" {
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">(
    src ? "loading" : "idle",
  );

  useEffect(() => {
    if (!src) {
      setStatus("idle");
      return;
    }

    let active = true;
    setStatus("loading");
    const img = new Image();
    img.onload = () => {
      if (active) setStatus("ready");
    };
    img.onerror = () => {
      if (active) setStatus("error");
    };
    img.src = src;

    return () => {
      active = false;
    };
  }, [src]);

  return status;
}

function useImageReady(src: string | null): boolean {
  return useImageStatus(src) === "ready";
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

const DASH_PETALS = [
  { top: "24%", delay: "0ms", dy: "-14px", dur: "520ms", color: "#FBCFE8" },
  { top: "48%", delay: "140ms", dy: "-4px", dur: "600ms", color: "#F472B6" },
  { top: "68%", delay: "260ms", dy: "10px", dur: "560ms", color: "#FCE7F3" },
  { top: "36%", delay: "360ms", dy: "6px", dur: "620ms", color: "#F9A8D4" },
] as const;

function DashVfxLayer({
  src,
  width,
  frameWidth,
  frameHeight,
  totalFrames,
  flipX,
}: {
  src: string;
  width: number;
  frameWidth: number;
  frameHeight: number;
  totalFrames: number;
  flipX: boolean;
}) {
  const ghostHeight = Math.round((width * frameHeight) / frameWidth);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 overflow-visible ${
        flipX ? "-scale-x-100" : ""
      }`}
    >
      {/* 2 bóng mờ bán trong suốt bám đuôi (image-rendering: auto để mượt ở mọi DPI) */}
      <div
        style={{
          width,
          height: ghostHeight,
          transform: "translate3d(-12px, 0, 0)",
          opacity: 0.34,
        }}
        className="absolute bottom-0 left-1/2 -ml-[50%] overflow-hidden"
      >
        <img
          src={src}
          alt=""
          draggable={false}
          style={{
            width: `${totalFrames * 100}%`,
            height: "100%",
            imageRendering: "auto",
          }}
          className="block max-w-none"
        />
      </div>
      <div
        style={{
          width,
          height: ghostHeight,
          transform: "translate3d(-24px, 0, 0)",
          opacity: 0.18,
        }}
        className="absolute bottom-0 left-1/2 -ml-[50%] overflow-hidden"
      >
        <img
          src={src}
          alt=""
          draggable={false}
          style={{
            width: `${totalFrames * 100}%`,
            height: "100%",
            imageRendering: "auto",
          }}
          className="block max-w-none"
        />
      </div>

      {/* Cánh hoa đào bay ra phía sau */}
      {DASH_PETALS.map((petal, idx) => (
        <span
          key={idx}
          style={
            {
              top: petal.top,
              left: "18%",
              backgroundColor: petal.color,
              animationDelay: petal.delay,
              "--petal-dy": petal.dy,
              "--petal-dur": petal.dur,
            } as CSSProperties
          }
          className="animate-dash-petal absolute h-1.5 w-2 rounded-full"
        />
      ))}
    </div>
  );
}

function Portrait32BitViewport({
  src,
  alt,
  width,
  frameWidth,
  frameHeight,
  totalFrames,
  startFrame,
  activeCount,
  fps,
  loop,
  scaleAdjust,
  showGrid,
  flipX = false,
  animated = true,
  replayKey,
}: {
  src: string;
  alt: string;
  width: number;
  frameWidth: number;
  frameHeight: number;
  totalFrames: number;
  startFrame: number;
  activeCount: number;
  fps: number;
  loop: boolean;
  scaleAdjust: number;
  showGrid?: boolean;
  flipX?: boolean;
  animated?: boolean;
  replayKey?: string;
}) {
  const safeTotal = Math.max(1, totalFrames);
  const safeCount = Math.max(1, activeCount);
  const clampedCount = Math.min(12, Math.max(2, safeCount));
  const frameHeightPx = Math.round((width * frameHeight) / frameWidth);

  const txFrom = -((startFrame / safeTotal) * 100);
  const txTo = loop
    ? -(((startFrame + safeCount) / safeTotal) * 100)
    : -(((startFrame + Math.max(0, safeCount - 1)) / safeTotal) * 100);

  const durationMs = loop
    ? Math.max(120, Math.round((safeCount / Math.max(1, fps)) * 1000))
    : Math.max(
        100,
        Math.round((Math.max(1, safeCount - 1) / Math.max(1, fps)) * 1000),
      );

  const animClass =
    animated && safeCount >= 2
      ? loop
        ? `sprite-bg-loop-${clampedCount}`
        : `sprite-bg-once-${clampedCount}`
      : "";

  const imgStyle = {
    width: `${safeTotal * 100}%`,
    height: "100%",
    imageRendering: "auto" as const,
    transform: `translate3d(${txFrom}%, 0, 0)`,
    "--sprite-tx-from": `${txFrom}%`,
    "--sprite-tx-to": `${txTo}%`,
    "--sprite-dur": `${durationMs}ms`,
  } as CSSProperties;

  return (
    <div
      style={{
        width,
        height: frameHeightPx,
        transformOrigin: "bottom center",
        transform:
          scaleAdjust !== 1 || flipX
            ? `${flipX ? "scaleX(-1)" : ""} scale(${scaleAdjust})`.trim()
            : undefined,
      }}
      className="relative z-10 shrink-0 self-end overflow-hidden select-none"
    >
      {/* Dùng <img> + translate3d + image-rendering: auto để giữ nét mắt/hoa mai/viền mảnh ở mọi DPI (125%/150%) */}
      <img
        key={replayKey}
        src={src}
        alt={alt}
        draggable={false}
        decoding="async"
        style={imgStyle}
        className={`block max-w-none will-change-transform ${animClass}`}
      />
      {showGrid && (
        <div className="pointer-events-none absolute inset-0 border border-cyan-300/70">
          <div className="absolute inset-y-0 left-1/2 w-px bg-cyan-300/60" />
          <div className="absolute inset-x-0 bottom-[4.2%] h-px bg-rose-400/80" />
        </div>
      )}
    </div>
  );
}

export const AnimalSprite = memo(function AnimalSprite({
  roleId,
  state = "idle",
  mode,
  clip,
  replayNonce = 0,
  dashVfx = false,
  ownerId,
  size = 64,
  showGrid = false,
  flipX = false,
  animated = true,
  className = "",
}: AnimalSpriteProps) {
  const { theme, getSpriteAsset, resolveSpriteClip } = useTheme();
  const spec = ANIMAL_ROLE_SPECS[roleId];
  const meta = theme?.animals[roleId];

  const resolvedState: SpriteState = mode ?? state;
  const requestedClip: SpriteAnimClip =
    clip ?? (resolvedState === "action" ? "skill" : "idle");

  const clipAsset = resolveSpriteClip(roleId, ownerId, requestedClip);
  const legacyAsset = getSpriteAsset(roleId, ownerId);

  const primaryStatus = useImageStatus(clipAsset.url);
  const fallbackStatus = useImageStatus(
    clipAsset.fallbackUrl && clipAsset.fallbackUrl !== clipAsset.url
      ? clipAsset.fallbackUrl
      : null,
  );

  const usePrimary = Boolean(clipAsset.url && primaryStatus === "ready");
  const useFallback =
    !usePrimary &&
    Boolean(
      clipAsset.fallbackUrl &&
        clipAsset.fallbackUrl !== clipAsset.url &&
        fallbackStatus === "ready",
    );

  const activeUrl = usePrimary
    ? clipAsset.url
    : useFallback
      ? clipAsset.fallbackUrl
      : null;
  const activeIsPlayerColored = usePrimary && clipAsset.isPlayerColored;
  const activeVariant = usePrimary
    ? clipAsset.variant
    : useFallback
      ? "legacy-square"
      : "legacy-square";

  // XOR giữa flipX do bối cảnh (đảo cổng Hợi / chạy trốn) và flipX khai báo trong clip metadata
  const effectiveFlipX = Boolean(flipX) !== Boolean(usePrimary && clipAsset.flipX);
  const playerColor = ownerId ? getPlayerColor(ownerId) : undefined;
  const ringColor = playerColor?.border;
  const outerSize = size + 4;

  if (!theme || !meta) {
    return (
      <div
        style={{ width: outerSize, height: outerSize }}
        className={`self-end border-2 border-dashed border-stone-500 bg-stone-900 ${className}`}
      />
    );
  }

  // Sprite chữ nhật 32-bit (hỗ trợ cả multi-clip lẫn combined idle+action sheet)
  if (activeUrl && activeVariant === "portrait-32bit") {
    const isFrameless = activeIsPlayerColored;
    const isMultiClip = usePrimary && clipAsset.resolvedClip !== null;
    const totalFrames = isMultiClip
      ? clipAsset.frames
      : legacyAsset.idleFrames + legacyAsset.actionFrames;
    const startFrame = isMultiClip
      ? 0
      : resolvedState === "action"
        ? legacyAsset.idleFrames
        : 0;
    const activeCount = isMultiClip
      ? clipAsset.frames
      : resolvedState === "action"
        ? legacyAsset.actionFrames
        : legacyAsset.idleFrames;
    const isLoop = isMultiClip ? clipAsset.loop : true;
    const portraitHeight = Math.round(
      (size * clipAsset.frameHeight) / clipAsset.frameWidth,
    );
    const showDashEffect =
      dashVfx ||
      (isMultiClip &&
        clipAsset.resolvedClip === "dash" &&
        spec.roleId === "12_apex");

    return (
      <div
        style={
          isFrameless
            ? { width: size, height: portraitHeight }
            : {
                width: size + 4,
                height: portraitHeight + 4,
                borderColor: ringColor ?? theme.palette.boardBorder,
                boxShadow: ringColor
                  ? `0 0 0 2px #000, inset 0 0 12px ${ringColor}55`
                  : undefined,
              }
        }
        title={`${meta.name} (Sức mạnh ${spec.rank})`}
        className={`relative inline-flex shrink-0 items-end justify-center self-end select-none ${
          isFrameless ? "" : "border-2 bg-black/30"
        } ${className}`}
      >
        {/* Bóng đổ chân elip nhẹ giúp nhân vật đứng vững trên mặt sân */}
        <div
          aria-hidden="true"
          style={
            isFrameless
              ? { backgroundColor: "rgba(0, 0, 0, 0.45)" }
              : ringColor
                ? {
                    backgroundColor: `${ringColor}66`,
                    borderColor: ringColor,
                  }
                : { backgroundColor: "rgba(0, 0, 0, 0.4)" }
          }
          className={`pointer-events-none absolute bottom-0.5 left-1/2 h-[12%] w-[70%] -translate-x-1/2 rounded-full ${
            !isFrameless && ringColor ? "border-2" : ""
          }`}
        />

        {showDashEffect && (
          <DashVfxLayer
            src={activeUrl}
            width={size}
            frameWidth={clipAsset.frameWidth}
            frameHeight={clipAsset.frameHeight}
            totalFrames={totalFrames}
            flipX={effectiveFlipX}
          />
        )}

        <Portrait32BitViewport
          src={activeUrl}
          alt={meta.name}
          width={size}
          frameWidth={clipAsset.frameWidth}
          frameHeight={clipAsset.frameHeight}
          totalFrames={totalFrames}
          startFrame={startFrame}
          activeCount={activeCount}
          fps={clipAsset.fps}
          loop={isLoop}
          scaleAdjust={clipAsset.scaleAdjust}
          showGrid={showGrid}
          flipX={effectiveFlipX}
          animated={animated}
          replayKey={`${activeUrl}-${clipAsset.resolvedClip ?? "legacy"}-${replayNonce}`}
        />

        {!isFrameless && ownerId && playerColor && (
          <span
            style={{
              backgroundColor: playerColor.badgeBg,
              color: playerColor.badgeText,
            }}
            className="absolute -right-2 -bottom-2 z-20 border border-black px-1 text-xs leading-tight font-bold"
          >
            {playerColor.shortLabel}
          </span>
        )}
      </div>
    );
  }

  // Sprite vuông cũ (legacy-square) hoặc theme placeholder: giữ nguyên khung màu phe, neo sát đáy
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
      className={`relative inline-flex shrink-0 items-center justify-center self-end border-2 bg-black/30 select-none ${className}`}
      title={`${meta.name} (Sức mạnh ${spec.rank})`}
    >
      {/* VFX nhẹ khi test dash + hoa đào ngay cả khi chưa có file 32-bit */}
      {dashVfx && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-0 overflow-visible ${
            effectiveFlipX ? "-scale-x-100" : ""
          }`}
        >
          {DASH_PETALS.map((petal, idx) => (
            <span
              key={idx}
              style={
                {
                  top: petal.top,
                  left: "12%",
                  backgroundColor: petal.color,
                  animationDelay: petal.delay,
                  "--petal-dy": petal.dy,
                  "--petal-dur": petal.dur,
                } as CSSProperties
              }
              className="animate-dash-petal absolute h-1.5 w-2 rounded-full"
            />
          ))}
        </div>
      )}

      {ringColor && (
        <div
          style={{
            backgroundColor: `${ringColor}66`,
            borderColor: ringColor,
          }}
          className="pointer-events-none absolute bottom-1 h-[22%] w-[78%] rounded-full border-2"
        />
      )}

      {activeUrl ? (
        <SpriteSheetViewport
          src={activeUrl}
          alt={meta.name}
          state={resolvedState}
          size={size}
          showGrid={showGrid}
          flipX={effectiveFlipX}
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
              ? resolvedState === "action"
                ? "animate-sprite-action"
                : "animate-sprite-idle"
              : ""
          } ${effectiveFlipX ? "-scale-x-100" : ""}`}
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
          className="absolute -right-2 -bottom-2 z-20 border border-black px-1 text-xs leading-tight font-bold"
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
