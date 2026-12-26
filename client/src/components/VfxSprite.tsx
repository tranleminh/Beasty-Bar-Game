import { memo, useEffect, useState, type CSSProperties } from "react";
import { useTheme } from "../theme/ThemeContext";
import {
  getSpriteImageStatus,
  preloadSpriteImage,
  subscribeSpriteImage,
} from "../theme/spriteImageCache";
import type { VfxId } from "../theme/types";

interface VfxSpriteProps {
  vfxId: VfxId;
  size?: number;
  intervalMs?: number;
  playbackSpeed?: number;
  bare?: boolean;
  className?: string;
}

export const VfxSprite = memo(function VfxSprite({
  vfxId,
  size = 48,
  intervalMs = 180,
  playbackSpeed = 1,
  bare = false,
  className = "",
}: VfxSpriteProps) {
  const { theme } = useTheme();
  const meta = theme?.vfx?.[vfxId];
  const [, bump] = useState(0);

  const spriteUrl =
    theme && theme.spriteMode === "spritesheet" && meta?.spriteFile
      ? `/themes/${theme.id}/${meta.spriteFile}`
      : null;

  // Đọc đồng bộ từ cache module-level -> 0 frame trễ nếu đã preload sẵn
  const status = getSpriteImageStatus(spriteUrl);

  useEffect(() => {
    if (!spriteUrl) return;
    if (status === "idle" || status === "loading") {
      preloadSpriteImage(spriteUrl);
      return subscribeSpriteImage(spriteUrl, () => {
        bump((n) => n + 1);
      });
    }
    return undefined;
  }, [spriteUrl, status]);

  if (!meta) return null;

  const frames = Math.max(1, meta.frames ?? 4);
  const displayW =
    meta.frameWidth && meta.frameHeight
      ? Math.round(size * (meta.frameWidth / meta.frameHeight))
      : size;
  const clampedLoop = Math.min(12, Math.max(2, frames));
  const useCustomStrip = frames !== 4;
  const safeSpeed = Math.max(0.25, playbackSpeed);
  const cycleDurMs = meta.fps
    ? Math.max(120, Math.round((frames / (Math.max(1, meta.fps) * safeSpeed)) * 1000))
    : Math.max(120, intervalMs * frames);

  const spriteStyle = {
    width: displayW * frames,
    height: size,
    "--sprite-dur": `${cycleDurMs}ms`,
    ...(useCustomStrip
      ? {
          "--sprite-tx-from": "0%",
          "--sprite-tx-to": "-100%",
          imageRendering: "auto" as const,
        }
      : undefined),
  } as CSSProperties;

  const animClass = useCustomStrip
    ? `sprite-bg-loop-${clampedLoop}`
    : "sprite-anim-4 pixelated";

  // Đang tải ảnh thật -> tuyệt đối KHÔNG nháy khối vuông placeholder màu vàng!
  if (spriteUrl && (status === "idle" || status === "loading")) {
    return bare ? null : (
      <div
        style={{ width: displayW + 4, height: size + 4, borderColor: meta.color }}
        className={`inline-flex shrink-0 items-center justify-center border-2 bg-black/50 select-none ${className}`}
        title={meta.name}
      />
    );
  }

  const content =
    spriteUrl && status === "ready" ? (
      <div
        style={{ width: displayW, height: size }}
        className="relative overflow-hidden"
      >
        <img
          key={`${vfxId}-${spriteUrl}`}
          src={spriteUrl}
          alt={meta.name}
          draggable={false}
          decoding="async"
          style={spriteStyle}
          className={`block max-w-none will-change-transform ${animClass}`}
        />
      </div>
    ) : (
      <div
        style={{
          width: Math.max(32, displayW - 8),
          height: Math.max(32, size - 8),
          backgroundColor: meta.color,
        }}
        className="animate-sprite-action flex items-center justify-center border-2 border-black text-xs font-bold text-white"
      >
        VFX
      </div>
    );

  if (bare) {
    return (
      <div
        className={`pointer-events-none inline-flex items-center justify-center select-none ${className}`}
      >
        {content}
      </div>
    );
  }

  const outerWidth = displayW + 4;
  const outerHeight = size + 4;

  return (
    <div
      style={{
        width: outerWidth,
        height: outerHeight,
        borderColor: meta.color,
      }}
      className={`inline-flex shrink-0 items-center justify-center border-2 bg-black/50 select-none ${className}`}
      title={meta.name}
    >
      {content}
    </div>
  );
});
