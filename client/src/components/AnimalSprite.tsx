import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type NpcRoleId,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import {
  getSpriteImageStatus,
  isSpriteImageReady,
  subscribeSpriteImage,
  type CachedImageStatus,
} from "../theme/spriteImageCache";
import type { ResolvedSpriteClip, SpriteAnimClip } from "../theme/types";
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
  /** Tốc độ phát animation (0.5 = slow-mo soi frame, 1 = mặc định, 1.5 = nhanh) */
  playbackSpeed?: number;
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

/**
 * Synchronous image status backed by the shared preload/decode cache.
 * NEVER resets state back to "loading" inside useEffect when switching clips —
 * eliminating the 1–2 frame flash back to legacy 8-bit sprites.
 */
function useImageStatus(src: string | null): CachedImageStatus {
  const [, bump] = useState(0);
  const status = getSpriteImageStatus(src);

  useEffect(() => {
    if (!src || status !== "loading") return;
    return subscribeSpriteImage(src, () => {
      bump((n) => n + 1);
    });
  }, [src, status]);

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

interface DashPetalSpec {
  left: string;
  top: string;
  delay: string;
  dx: string;
  dy: string;
  dur: string;
  color: string;
  layer: "back" | "front";
}

// Neo cánh hoa đào đúng 3 vùng trên dáng bay 300x240 của Thìn: tóc/bờm, lưng/áo, đuôi/chân
// Rơi/bay trải dài về phía sau để tạo dải hoa đào mượt khi lướt dash
const DASH_PETALS: readonly DashPetalSpec[] = [
  // Tóc / bờm (mane_flow: x=55..78%, y=21..38%)
  { left: "66%", top: "25%", delay: "0ms", dx: "-185px", dy: "-18px", dur: "860ms", color: "#FBCFE8", layer: "front" },
  { left: "61%", top: "32%", delay: "180ms", dx: "-210px", dy: "4px", dur: "940ms", color: "#F472B6", layer: "front" },
  { left: "56%", top: "27%", delay: "360ms", dx: "-165px", dy: "-24px", dur: "820ms", color: "#FCE7F3", layer: "back" },
  { left: "63%", top: "30%", delay: "540ms", dx: "-195px", dy: "-6px", dur: "900ms", color: "#F9A8D4", layer: "front" },
  // Lưng / vai / tay áo (back_waist: x=40..63%, y=35..52%)
  { left: "53%", top: "40%", delay: "90ms", dx: "-178px", dy: "-8px", dur: "880ms", color: "#F9A8D4", layer: "front" },
  { left: "46%", top: "46%", delay: "260ms", dx: "-162px", dy: "16px", dur: "840ms", color: "#FBCFE8", layer: "back" },
  { left: "40%", top: "39%", delay: "430ms", dx: "-154px", dy: "-12px", dur: "860ms", color: "#FCE7F3", layer: "front" },
  { left: "49%", top: "43%", delay: "600ms", dx: "-190px", dy: "12px", dur: "920ms", color: "#F472B6", layer: "back" },
  // Đuôi & chân (tail_tip & feet: x=10..34%, y=48..70%)
  { left: "26%", top: "53%", delay: "60ms", dx: "-140px", dy: "18px", dur: "780ms", color: "#F472B6", layer: "back" },
  { left: "18%", top: "62%", delay: "240ms", dx: "-126px", dy: "28px", dur: "760ms", color: "#FCE7F3", layer: "back" },
  { left: "13%", top: "49%", delay: "410ms", dx: "-148px", dy: "6px", dur: "820ms", color: "#F9A8D4", layer: "back" },
  { left: "22%", top: "58%", delay: "580ms", dx: "-135px", dy: "24px", dur: "800ms", color: "#FBCFE8", layer: "back" },
];

function DashPetalOverlay({
  width,
  height,
  layer,
  flipX,
}: {
  width: number;
  height: number;
  layer: "back" | "front";
  flipX: boolean;
}) {
  const halfWidth = Math.round(width / 2);
  const petals = DASH_PETALS.filter((p) => p.layer === layer);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-visible ${
        layer === "front" ? "z-20" : "z-0"
      } ${flipX ? "-scale-x-100" : ""}`}
    >
      <div
        style={{
          width,
          height,
          left: "50%",
          marginLeft: -halfWidth,
        }}
        className="absolute bottom-0 overflow-visible"
      >
        {petals.map((petal, idx) => (
          <span
            key={idx}
            style={
              {
                top: petal.top,
                left: petal.left,
                backgroundColor: petal.color,
                animationDelay: petal.delay,
                "--petal-dx": petal.dx,
                "--petal-dy": petal.dy,
                "--petal-dur": petal.dur,
              } as CSSProperties
            }
            className="animate-dash-petal absolute h-1.5 w-2 rounded-full"
          />
        ))}
      </div>
    </div>
  );
}

const DASH_GHOSTS = [
  { tx: -18, opacity: 0.4 },
  { tx: -38, opacity: 0.27 },
  { tx: -60, opacity: 0.16 },
  { tx: -84, opacity: 0.08 },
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
  const halfWidth = Math.round(width / 2);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 overflow-visible ${
        flipX ? "-scale-x-100" : ""
      }`}
    >
      {/* 4 bóng mờ kéo dài dần ra sau đuôi (tính theo renderWidth thực để khớp clip bay ngang 300x240) */}
      {DASH_GHOSTS.map((ghost, idx) => (
        <div
          key={idx}
          style={{
            width,
            height: ghostHeight,
            left: "50%",
            marginLeft: -halfWidth,
            transform: `translate3d(${ghost.tx}px, 0, 0)`,
            opacity: ghost.opacity,
          }}
          className="absolute bottom-0 overflow-hidden"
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
      ))}

      {/* Cánh hoa đào lớp sau (lưng sau & đuôi/chân) — tự lật theo flipX khi Đảo Cổng Hợi */}
      <DashPetalOverlay
        width={width}
        height={ghostHeight}
        layer="back"
        flipX={false}
      />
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
  playbackSpeed = 1,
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
  playbackSpeed?: number;
  scaleAdjust: number;
  showGrid?: boolean;
  flipX?: boolean;
  animated?: boolean;
  replayKey?: string;
}) {
  const safeTotal = Math.max(1, totalFrames);
  const safeCount = Math.max(1, activeCount);
  const clampedCount = Math.min(16, Math.max(2, safeCount));
  const frameHeightPx = Math.round((width * frameHeight) / frameWidth);

  const txFrom = -((startFrame / safeTotal) * 100);
  const txTo = loop
    ? -(((startFrame + safeCount) / safeTotal) * 100)
    : -(((startFrame + Math.max(0, safeCount - 1)) / safeTotal) * 100);

  const safeSpeed = Math.max(0.25, playbackSpeed);
  const effectiveFps = Math.max(1, fps) * safeSpeed;
  const durationMs = loop
    ? Math.max(120, Math.round((safeCount / effectiveFps) * 1000))
    : Math.max(
        100,
        Math.round((Math.max(1, safeCount - 1) / effectiveFps) * 1000),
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
  playbackSpeed = 1,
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
  const idleClipAsset = resolveSpriteClip(roleId, ownerId, "idle");
  const legacyAsset = getSpriteAsset(roleId, ownerId);

  const has32BitClips = Boolean(
    clipAsset.resolvedClip !== null &&
      clipAsset.variant === "portrait-32bit" &&
      clipAsset.url,
  );
  const identityKey = `${theme?.id ?? ""}:${roleId}:${ownerId ?? "none"}`;
  const lastValid32BitRef = useRef<{
    identityKey: string;
    clip: ResolvedSpriteClip;
  } | null>(null);

  const primaryStatus = useImageStatus(clipAsset.url);
  const idle32BitStatus = useImageStatus(
    has32BitClips && idleClipAsset.url && idleClipAsset.url !== clipAsset.url
      ? idleClipAsset.url
      : null,
  );
  const fallbackStatus = useImageStatus(
    !has32BitClips &&
      clipAsset.fallbackUrl &&
      clipAsset.fallbackUrl !== clipAsset.url
      ? clipAsset.fallbackUrl
      : null,
  );

  // Giữ nguyên clip 32-bit hợp lệ gần nhất cho nhân vật này (chặn tuyệt đối fallback về legacy 8-bit!)
  let active32BitClip: ResolvedSpriteClip | null = null;
  if (has32BitClips) {
    if (primaryStatus === "ready") {
      active32BitClip = clipAsset;
      lastValid32BitRef.current = { identityKey, clip: clipAsset };
    } else if (
      lastValid32BitRef.current &&
      lastValid32BitRef.current.identityKey === identityKey &&
      isSpriteImageReady(lastValid32BitRef.current.clip.url)
    ) {
      active32BitClip = lastValid32BitRef.current.clip;
    } else if (
      idleClipAsset.url &&
      (idle32BitStatus === "ready" || isSpriteImageReady(idleClipAsset.url))
    ) {
      active32BitClip = idleClipAsset;
      lastValid32BitRef.current = { identityKey, clip: idleClipAsset };
    }
  }

  const usePrimary = !has32BitClips && Boolean(clipAsset.url && primaryStatus === "ready");
  const useFallback =
    !has32BitClips &&
    !usePrimary &&
    Boolean(
      clipAsset.fallbackUrl &&
        clipAsset.fallbackUrl !== clipAsset.url &&
        fallbackStatus === "ready",
    );

  const activeClip = active32BitClip ?? clipAsset;
  const activeUrl = active32BitClip
    ? active32BitClip.url
    : usePrimary
      ? clipAsset.url
      : useFallback
        ? clipAsset.fallbackUrl
        : null;
  const activeIsPlayerColored = active32BitClip
    ? active32BitClip.isPlayerColored
    : usePrimary && clipAsset.isPlayerColored;
  const activeVariant = active32BitClip
    ? active32BitClip.variant
    : usePrimary
      ? clipAsset.variant
      : "legacy-square";

  // XOR giữa flipX do bối cảnh (đảo cổng Hợi / chạy trốn) và flipX khai báo trong clip metadata
  const effectiveFlipX =
    Boolean(flipX) !==
    Boolean((active32BitClip || usePrimary) && activeClip.flipX);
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

  // Khóa chặt: nhân vật đã khai báo sprite 32-bit thì KHÔNG BAO GIỜ rơi về legacy 8-bit
  if (has32BitClips && !active32BitClip) {
    const slotHeight = Math.round(
      (size * clipAsset.baseFrameHeight) / clipAsset.baseFrameWidth,
    );
    return (
      <div
        style={{ width: size, height: slotHeight }}
        aria-hidden="true"
        className={`relative inline-flex shrink-0 self-end select-none ${className}`}
      />
    );
  }

  // Sprite chữ nhật 32-bit (hỗ trợ cả multi-clip lẫn combined idle+action sheet)
  if (activeUrl && activeVariant === "portrait-32bit") {
    const isFrameless = activeIsPlayerColored;
    const isMultiClip = Boolean(active32BitClip) || (usePrimary && activeClip.resolvedClip !== null);
    const totalFrames = isMultiClip
      ? activeClip.frames
      : legacyAsset.idleFrames + legacyAsset.actionFrames;
    const startFrame = isMultiClip
      ? 0
      : resolvedState === "action"
        ? legacyAsset.idleFrames
        : 0;
    const activeCount = isMultiClip
      ? activeClip.frames
      : resolvedState === "action"
        ? legacyAsset.actionFrames
        : legacyAsset.idleFrames;
    const isLoop = isMultiClip ? activeClip.loop : true;
    // Giữ kích thước ô hàng chờ cố định theo baseFrameWidth/Height (180x240)
    // còn clip rộng như dash (300x240) mở rộng đều sang 2 bên ở đúng tỷ lệ 1:1!
    const slotHeight = Math.round(
      (size * activeClip.baseFrameHeight) / activeClip.baseFrameWidth,
    );
    const renderWidth = Math.round(
      (size * activeClip.frameWidth) / activeClip.baseFrameWidth,
    );
    const isDashClip = isMultiClip && activeClip.resolvedClip === "dash";
    const showDashEffect = isDashClip && (dashVfx || spec.roleId === "12_apex");
    const enableDashHover = animated && isDashClip;

    return (
      <div
        style={
          isFrameless
            ? { width: size, height: slotHeight }
            : {
                width: size + 4,
                height: slotHeight + 4,
                borderColor: ringColor ?? theme.palette.boardBorder,
                boxShadow: ringColor
                  ? `0 0 0 2px #000, inset 0 0 12px ${ringColor}55`
                  : undefined,
              }
        }
        title={`${meta.name} (Sức mạnh ${spec.rank})`}
        className={`relative inline-flex shrink-0 items-end justify-center self-end overflow-visible select-none ${
          isFrameless ? "" : "border-2 bg-black/30"
        } ${className}`}
      >
        {/* Bóng đổ chân elip nhẹ (dịu & gọn hơn khi đang bay lơ lửng clip dash) */}
        <div
          aria-hidden="true"
          style={
            isFrameless
              ? {
                  backgroundColor: isDashClip
                    ? "rgba(0, 0, 0, 0.28)"
                    : "rgba(0, 0, 0, 0.45)",
                }
              : ringColor
                ? {
                    backgroundColor: `${ringColor}66`,
                    borderColor: ringColor,
                  }
                : { backgroundColor: "rgba(0, 0, 0, 0.4)" }
          }
          className={`pointer-events-none absolute bottom-0.5 left-1/2 -translate-x-1/2 rounded-full transition-opacity duration-150 ${
            isDashClip ? "h-[9%] w-[58%]" : "h-[12%] w-[70%]"
          } ${!isFrameless && ringColor ? "border-2" : ""}`}
        />

        {/* Lớp hover nhấp nhô 60fps bọc cả afterimage + sprite (tách khỏi scaleX để flipX khi Đảo Cổng luôn chuẩn) */}
        <div
          className={`pointer-events-none relative flex h-full w-full items-end justify-center overflow-visible ${
            enableDashHover ? "animate-dash-hover" : ""
          }`}
        >
          {showDashEffect && (
            <DashVfxLayer
              src={activeUrl}
              width={renderWidth}
              frameWidth={activeClip.frameWidth}
              frameHeight={activeClip.frameHeight}
              totalFrames={totalFrames}
              flipX={effectiveFlipX}
            />
          )}

          <Portrait32BitViewport
            src={activeUrl}
            alt={meta.name}
            width={renderWidth}
            frameWidth={activeClip.frameWidth}
            frameHeight={activeClip.frameHeight}
            totalFrames={totalFrames}
            startFrame={startFrame}
            activeCount={activeCount}
            fps={activeClip.fps}
            loop={isLoop}
            playbackSpeed={playbackSpeed}
            scaleAdjust={activeClip.scaleAdjust}
            showGrid={showGrid}
            flipX={effectiveFlipX}
            animated={animated}
            replayKey={
              isLoop
                ? activeUrl
                : `${activeUrl}-${activeClip.resolvedClip ?? "legacy"}-${replayNonce}`
            }
          />

          {showDashEffect && (
            <DashPetalOverlay
              width={renderWidth}
              height={Math.round(
                (renderWidth * activeClip.frameHeight) / activeClip.frameWidth,
              )}
              layer="front"
              flipX={effectiveFlipX}
            />
          )}
        </div>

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
