import { memo, useEffect, useState, type CSSProperties } from "react";
import { useTheme } from "../theme/ThemeContext";
import type { VfxId } from "../theme/types";

interface VfxSpriteProps {
  vfxId: VfxId;
  size?: number;
  intervalMs?: number;
  bare?: boolean;
  className?: string;
}

export const VfxSprite = memo(function VfxSprite({
  vfxId,
  size = 48,
  intervalMs = 180,
  bare = false,
  className = "",
}: VfxSpriteProps) {
  const { theme } = useTheme();
  const meta = theme?.vfx?.[vfxId];
  const [hasSheet, setHasSheet] = useState(false);

  const spriteUrl =
    theme && theme.spriteMode === "spritesheet" && meta?.spriteFile
      ? `/themes/${theme.id}/${meta.spriteFile}`
      : null;

  useEffect(() => {
    if (!spriteUrl) {
      setHasSheet(false);
      return;
    }
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (active) setHasSheet(true);
    };
    img.onerror = () => {
      if (active) setHasSheet(false);
    };
    img.src = spriteUrl;
    return () => {
      active = false;
    };
  }, [spriteUrl]);

  if (!meta) return null;

  const spriteStyle = {
    width: size * 4,
    height: size,
    "--sprite-dur": `${Math.max(120, intervalMs * 4)}ms`,
  } as CSSProperties;

  const content =
    hasSheet && spriteUrl ? (
      <div
        style={{ width: size, height: size }}
        className="relative overflow-hidden"
      >
        <img
          src={spriteUrl}
          alt={meta.name}
          draggable={false}
          decoding="async"
          style={spriteStyle}
          className="sprite-anim-4 block max-w-none pixelated"
        />
      </div>
    ) : (
      <div
        style={{
          width: Math.max(32, size - 8),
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

  const outerSize = size + 4;

  return (
    <div
      style={{
        width: outerSize,
        height: outerSize,
        borderColor: meta.color,
      }}
      className={`inline-flex items-center justify-center border-2 bg-black/50 select-none ${className}`}
      title={meta.name}
    >
      {content}
    </div>
  );
});
