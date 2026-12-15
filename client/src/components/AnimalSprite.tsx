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
  className?: string;
}

interface NpcSpriteProps {
  roleId: NpcRoleId;
  state?: SpriteState;
  size?: number;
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

export function AnimalSprite({
  roleId,
  state = "idle",
  ownerId,
  size = 64,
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

  if (!theme || !meta) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`border-2 border-dashed border-stone-500 bg-stone-900 ${className}`}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderColor: ringColor ?? theme.palette.boardBorder,
      }}
      className={`relative inline-flex items-center justify-center border-2 bg-black/30 select-none ${className}`}
      title={`${meta.name} (Sức mạnh ${spec.rank})`}
    >
      {hasSheet && spriteUrl ? (
        <div
          style={{
            width: size - 8,
            height: size - 8,
            backgroundImage: `url(${spriteUrl})`,
            backgroundSize: "400% 100%",
            backgroundRepeat: "no-repeat",
          }}
          className={`pixelated ${
            state === "action" ? "animate-sheet-action" : "animate-sheet-idle"
          }`}
        />
      ) : (
        <div
          style={{
            width: size - 10,
            height: size - 10,
            backgroundColor: meta.color,
            boxShadow:
              "inset -3px -3px 0 rgba(0,0,0,0.35), inset 3px 3px 0 rgba(255,255,255,0.25)",
          }}
          className={`pixelated flex flex-col items-center justify-center border-2 border-black text-white ${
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
          className="absolute -bottom-2 -right-2 border border-black px-1 text-xs leading-tight text-white"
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
        className={`border-2 border-dashed border-stone-500 bg-stone-900 ${className}`}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderColor: meta.color,
      }}
      className={`relative inline-flex items-center justify-center border-2 bg-black/40 select-none ${className}`}
      title={meta.name}
    >
      {hasSheet && spriteUrl ? (
        <div
          style={{
            width: size - 8,
            height: size - 8,
            backgroundImage: `url(${spriteUrl})`,
            backgroundSize: "400% 100%",
            backgroundRepeat: "no-repeat",
          }}
          className={`pixelated ${
            state === "action" ? "animate-sheet-action" : "animate-sheet-idle"
          }`}
        />
      ) : (
        <div
          style={{
            width: size - 10,
            height: size - 10,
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
