import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ANIMAL_ROLE_SPECS, type AnimalRoleId, type PlayerId } from "@game/shared";
import { preloadSpriteImage } from "./spriteImageCache";
import {
  AVAILABLE_THEMES,
  type CardArtMode,
  type PartialThemeStrings,
  type ResolvedCardArt,
  type ResolvedSpriteAsset,
  type ResolvedSpriteClip,
  type RoleDisplayText,
  type SpriteAnimClip,
  type ThemeConfig,
  type ThemeId,
  type ThemeStrings,
} from "./types";
import {
  DEFAULT_DISPLAY_STRINGS,
  mergeThemeStrings,
  resolveDisplayText,
} from "./defaultStrings";

interface LoadedThemeBundle {
  theme: ThemeConfig;
  rawStrings: PartialThemeStrings;
  strings: ThemeStrings;
}

interface ThemeContextValue {
  themeId: ThemeId;
  setThemeId: (id: ThemeId) => void;
  availableThemes: readonly ThemeId[];
  theme: ThemeConfig | null;
  strings: ThemeStrings;
  t: (
    key: string,
    vars?: Record<string, string | number | undefined>,
  ) => string;
  getRoleText: (roleId: AnimalRoleId) => RoleDisplayText;
  getAvatarUrl: (roleId: AnimalRoleId) => string | null;
  getCardFrameUrl: () => string | null;
  getCardArtUrl: (roleId: AnimalRoleId, ownerId: PlayerId) => string | null;
  resolveCardArt: (
    roleId: AnimalRoleId,
    ownerId: PlayerId,
  ) => ResolvedCardArt;
  getSpriteAsset: (
    roleId: AnimalRoleId,
    ownerId?: PlayerId,
  ) => ResolvedSpriteAsset;
  resolveSpriteClip: (
    roleId: AnimalRoleId,
    ownerId: PlayerId | undefined,
    requestedClip: SpriteAnimClip,
  ) => ResolvedSpriteClip;
  isLoading: boolean;
  error: string | null;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const themeCache = new Map<ThemeId, LoadedThemeBundle>();
const warnedMissingKeys = new Set<string>();
function patternWithClipFile(
  pattern: string,
  playerId: PlayerId,
  numericId: number,
  clipName: string,
  explicitFile?: string,
): string {
  const base = pattern
    .replace("{playerId}", playerId)
    .replace("{roleId}", String(numericId));
  if (explicitFile) {
    if (base.includes("{clip}.webp")) {
      return base.replace("{clip}.webp", explicitFile);
    }
    return base.replace("{clip}", explicitFile.replace(/\.webp$/i, ""));
  }
  return base.replace("{clip}", clipName);
}

// Đã chuyển preload sang cache đồng bộ dùng chung (spriteImageCache.ts) để chống nháy 1 frame

const CLIP_FALLBACK_CHAIN: Record<SpriteAnimClip, readonly SpriteAnimClip[]> = {
  idle: ["idle"],
  move: ["move", "idle"],
  flee: ["flee", "idle"],
  blocked: ["blocked", "idle"],
  dash: ["dash", "move", "idle"],
  skill: ["skill", "idle"],
  roar_front: ["roar_front", "skill", "idle"],
  roar_rear: ["roar_rear", "skill", "idle"],
  crow: ["crow", "skill", "idle"],
  copy: ["copy", "skill", "idle"],
  jump: ["jump", "skill", "idle"],
  block: ["block", "skill", "idle"],
};

function warnMissingKeyOnce(themeId: ThemeId, key: string): void {
  if (!import.meta.env.DEV) return;
  const cacheKey = `${themeId}:${key}`;
  if (warnedMissingKeys.has(cacheKey)) return;
  warnedMissingKeys.add(cacheKey);
  console.warn(
    `[ThemeContext] Thiếu display key "${key}" trong theme "${themeId}", đang dùng fallback mặc định.`,
  );
}

function buildFallbackRawFromTheme(theme: ThemeConfig): PartialThemeStrings {
  const roles: PartialThemeStrings["roles"] = {};
  for (const [roleId, meta] of Object.entries(theme.animals)) {
    roles[roleId as AnimalRoleId] = {
      name: meta.name,
      shortName: meta.shortLabel,
      shortDesc: meta.abilitySummary,
      detailDesc: meta.abilitySummary,
    };
  }
  return {
    meta: {
      gameTitle: theme.name,
      gameSubtitle: theme.subtitle,
    },
    zones: {
      queueTitle: theme.zones.queue,
      gateTitle: theme.zones.gate,
      banishedTitle: theme.zones.banished,
    },
    npcs: {
      banishName: theme.npcs.npc_enforcer?.name,
      gateLeftName: theme.npcs.npc_gate_left?.name,
      gateRightName: theme.npcs.npc_gate_right?.name,
    },
    roles,
  };
}

function combinePartialStrings(
  base: PartialThemeStrings,
  override?: PartialThemeStrings,
): PartialThemeStrings {
  if (!override) return base;
  const roles: PartialThemeStrings["roles"] = { ...base.roles };
  if (override.roles) {
    for (const [rid, val] of Object.entries(override.roles)) {
      const roleId = rid as AnimalRoleId;
      roles[roleId] = { ...roles[roleId], ...val };
    }
  }
  return {
    meta: { ...base.meta, ...override.meta },
    zones: { ...base.zones, ...override.zones },
    npcs: { ...base.npcs, ...override.npcs },
    stages: { ...base.stages, ...override.stages },
    events: { ...base.events, ...override.events },
    ui: { ...base.ui, ...override.ui },
    roles,
  };
}

export function ThemeProvider({
  defaultThemeId = "tet_zodiac",
  children,
}: {
  defaultThemeId?: ThemeId;
  children: ReactNode;
}) {
  const [themeId, setThemeId] = useState<ThemeId>(defaultThemeId);
  const [bundle, setBundle] = useState<LoadedThemeBundle | null>(
    () => themeCache.get(defaultThemeId) ?? null,
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    () => !themeCache.has(defaultThemeId),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const cached = themeCache.get(themeId);
    if (cached) {
      setBundle(cached);
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    const loadBundle = async () => {
      const res = await fetch(`/themes/${themeId}/theme.json`);
      if (!res.ok) {
        throw new Error(
          `Không tải được theme "${themeId}" (HTTP ${res.status})`,
        );
      }
      const themeData = (await res.json()) as ThemeConfig;

      let fetchedStrings: PartialThemeStrings | undefined;
      const stringsPath = themeData.stringsFile ?? "strings.json";
      try {
        const strRes = await fetch(`/themes/${themeId}/${stringsPath}`);
        if (strRes.ok) {
          fetchedStrings = (await strRes.json()) as PartialThemeStrings;
        }
      } catch {
        // Nếu không tải được strings.json -> fallback về theme.json & DEFAULT_DISPLAY_STRINGS
      }

      const rawFromTheme = combinePartialStrings(
        buildFallbackRawFromTheme(themeData),
        themeData.strings,
      );
      const rawStrings = combinePartialStrings(rawFromTheme, fetchedStrings);
      const strings = mergeThemeStrings(rawStrings);
      const nextBundle: LoadedThemeBundle = {
        theme: themeData,
        rawStrings,
        strings,
      };

      if (cancelled) return;
      themeCache.set(themeId, nextBundle);
      setBundle(nextBundle);
      setIsLoading(false);
    };

    loadBundle().catch((err: unknown) => {
      if (cancelled) return;
      setError(err instanceof Error ? err.message : "Lỗi tải theme");
      setIsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [themeId]);

  const activeThemeIdRef = useRef<ThemeId>(themeId);
  activeThemeIdRef.current = themeId;

  const rawStrings = bundle?.rawStrings;
  const strings = bundle?.strings ?? DEFAULT_DISPLAY_STRINGS;

  const t = useCallback(
    (
      key: string,
      vars?: Record<string, string | number | undefined>,
    ): string => {
      return resolveDisplayText(rawStrings, key, vars, (missingKey) => {
        if (rawStrings) {
          warnMissingKeyOnce(activeThemeIdRef.current, missingKey);
        }
      });
    },
    [rawStrings],
  );

  const getRoleText = useCallback(
    (roleId: AnimalRoleId): RoleDisplayText => {
      if (rawStrings && !rawStrings.roles?.[roleId]) {
        warnMissingKeyOnce(activeThemeIdRef.current, `roles.${roleId}`);
      }
      return strings.roles[roleId] ?? DEFAULT_DISPLAY_STRINGS.roles[roleId];
    },
    [rawStrings, strings],
  );

  const getAvatarUrl = useCallback(
    (roleId: AnimalRoleId): string | null => {
      const currentTheme = bundle?.theme;
      const avatarFile = currentTheme?.animals[roleId]?.avatarFile;
      if (!currentTheme || !avatarFile) return null;
      return `/themes/${currentTheme.id}/${avatarFile}`;
    },
    [bundle],
  );

  const getCardFrameUrl = useCallback((): string | null => {
    const currentTheme = bundle?.theme;
    const frameFile = currentTheme?.boardAssets?.cardFrameFile;
    if (!currentTheme || !frameFile) return null;
    return `/themes/${currentTheme.id}/${frameFile}`;
  }, [bundle]);

  const getCardArtUrl = useCallback(
    (roleId: AnimalRoleId, ownerId: PlayerId): string | null => {
      const currentTheme = bundle?.theme;
      const pattern = currentTheme?.cardArtPattern;
      const roles = currentTheme?.cardArtRoles;
      if (!currentTheme || !pattern || !roles || roles.length === 0) {
        return null;
      }
      const numericId = ANIMAL_ROLE_SPECS[roleId].rank;
      if (!roles.includes(numericId)) return null;
      const relativePath = pattern
        .replace("{playerId}", ownerId)
        .replace("{roleId}", String(numericId));
      return `/themes/${currentTheme.id}/${relativePath}`;
    },
    [bundle],
  );

  const resolveCardArt = useCallback(
    (roleId: AnimalRoleId, ownerId: PlayerId): ResolvedCardArt => {
      const mode: CardArtMode = bundle?.theme.cardArtMode ?? "full-baked";
      return {
        url: getCardArtUrl(roleId, ownerId),
        mode,
      };
    },
    [bundle, getCardArtUrl],
  );

  const getSpriteAsset = useCallback(
    (roleId: AnimalRoleId, ownerId?: PlayerId): ResolvedSpriteAsset => {
      const currentTheme = bundle?.theme;
      const meta = currentTheme?.animals[roleId];
      const numericId = ANIMAL_ROLE_SPECS[roleId].rank;
      const isSpritesheetTheme = currentTheme?.spriteMode === "spritesheet";

      const fallbackUrl =
        isSpritesheetTheme && currentTheme && meta?.spriteFile
          ? `/themes/${currentTheme.id}/${meta.spriteFile}`
          : null;

      const hasPlayerColored = Boolean(
        isSpritesheetTheme &&
          currentTheme &&
          ownerId &&
          currentTheme.spriteArtPattern &&
          currentTheme.spriteArtRoles?.includes(numericId),
      );

      const url =
        hasPlayerColored && currentTheme?.spriteArtPattern && ownerId
          ? `/themes/${currentTheme.id}/${currentTheme.spriteArtPattern
              .replace("{playerId}", ownerId)
              .replace("{roleId}", String(numericId))}`
          : fallbackUrl;

      const variant =
        meta?.spriteVariant ??
        (hasPlayerColored ? "portrait-32bit" : "legacy-square");

      const is32Bit = variant === "portrait-32bit";
      const frameWidth =
        meta?.frameWidth ??
        (is32Bit
          ? (currentTheme?.frameWidth ?? 180)
          : (currentTheme?.frameSize ?? 48));
      const frameHeight =
        meta?.frameHeight ??
        (is32Bit
          ? (currentTheme?.frameHeight ?? 240)
          : (currentTheme?.frameSize ?? 48));

      return {
        url,
        fallbackUrl,
        isPlayerColored: hasPlayerColored,
        variant,
        frameWidth,
        frameHeight,
        idleFrames: Math.max(1, meta?.idleFrames ?? 2),
        actionFrames: Math.max(1, meta?.actionFrames ?? 2),
        fps: Math.max(1, meta?.fps ?? (is32Bit ? 6 : 4)),
        scaleAdjust: meta?.scaleAdjust ?? 1,
      };
    },
    [bundle],
  );

  const resolveSpriteClip = useCallback(
    (
      roleId: AnimalRoleId,
      ownerId: PlayerId | undefined,
      requestedClip: SpriteAnimClip,
    ): ResolvedSpriteClip => {
      const currentTheme = bundle?.theme;
      const meta = currentTheme?.animals[roleId];
      const numericId = ANIMAL_ROLE_SPECS[roleId].rank;
      const legacy = getSpriteAsset(roleId, ownerId);

      const clips = meta?.clips;
      const clipPattern = meta?.clipArtPattern ?? currentTheme?.clipArtPattern;
      const isSpritesheetTheme = currentTheme?.spriteMode === "spritesheet";
      const roleInArtList = Boolean(
        currentTheme?.spriteArtRoles?.includes(numericId),
      );

      if (
        isSpritesheetTheme &&
        currentTheme &&
        clips &&
        clipPattern &&
        roleInArtList
      ) {
        const candidates = CLIP_FALLBACK_CHAIN[requestedClip] ?? [requestedClip, "idle"];
        const matchedClip = candidates.find((c) => Boolean(clips[c]));
        if (matchedClip) {
          const clipMeta = clips[matchedClip]!;
          const pid = ownerId ?? "p1";
          const relPath = patternWithClipFile(
            clipPattern,
            pid,
            numericId,
            matchedClip,
            clipMeta.file,
          );
          const url = `/themes/${currentTheme.id}/${relPath}`;
          const defaultLoop =
            matchedClip === "idle" ||
            matchedClip === "move" ||
            matchedClip === "dash" ||
            matchedClip === "flee";
          const baseFps = Math.max(1, clipMeta.fps ?? meta?.fps ?? 6);
          // Khi dash tạm fallback sang move -> 2x (tối đa 10 fps cho 4-frame đầm rõ dáng, ví dụ 5 -> 10 fps)
          const effectiveFps =
            requestedClip === "dash" && matchedClip === "move"
              ? Math.min(10, Math.round(baseFps * 2))
              : baseFps;
          const baseFrameWidth = meta?.frameWidth ?? currentTheme.frameWidth ?? 180;
          const baseFrameHeight = meta?.frameHeight ?? currentTheme.frameHeight ?? 240;

          return {
            requestedClip,
            resolvedClip: matchedClip,
            url,
            fallbackUrl: legacy.fallbackUrl,
            isPlayerColored: Boolean(
              ownerId && clipPattern.includes("{playerId}"),
            ),
            variant: meta?.spriteVariant ?? "portrait-32bit",
            frames: Math.max(1, clipMeta.frames),
            fps: effectiveFps,
            loop: clipMeta.loop ?? defaultLoop,
            flipX: Boolean(clipMeta.flipX),
            frameWidth: clipMeta.frameWidth ?? baseFrameWidth,
            frameHeight: clipMeta.frameHeight ?? baseFrameHeight,
            baseFrameWidth,
            baseFrameHeight,
            scaleAdjust: meta?.scaleAdjust ?? 1,
          };
        }
      }

      return {
        requestedClip,
        resolvedClip: null,
        url: legacy.url,
        fallbackUrl: legacy.fallbackUrl,
        isPlayerColored: legacy.isPlayerColored,
        variant: legacy.variant,
        frames: legacy.idleFrames + legacy.actionFrames,
        fps: legacy.fps,
        loop: true,
        flipX: false,
        frameWidth: legacy.frameWidth,
        frameHeight: legacy.frameHeight,
        baseFrameWidth: legacy.frameWidth,
        baseFrameHeight: legacy.frameHeight,
        scaleAdjust: legacy.scaleAdjust,
      };
    },
    [bundle, getSpriteAsset],
  );

  // Preload trước toàn bộ clip 32-bit & VFX của theme vào cache đồng bộ để không chớp hình khi mount/chuyển clip
  useEffect(() => {
    const currentTheme = bundle?.theme;
    if (!currentTheme || currentTheme.spriteMode !== "spritesheet") {
      return;
    }

    if (currentTheme.vfx) {
      for (const vfxMeta of Object.values(currentTheme.vfx)) {
        if (vfxMeta?.spriteFile) {
          preloadSpriteImage(`/themes/${currentTheme.id}/${vfxMeta.spriteFile}`);
        }
      }
    }

    if (!currentTheme.spriteArtRoles?.length) {
      return;
    }

    const playerIds: readonly PlayerId[] = ["p1", "p2", "p3", "p4"];
    for (const [roleId, meta] of Object.entries(currentTheme.animals)) {
      const numericId = ANIMAL_ROLE_SPECS[roleId as AnimalRoleId]?.rank;
      if (!numericId || !currentTheme.spriteArtRoles.includes(numericId)) {
        continue;
      }
      if (!meta.clips) continue;
      const pattern = meta.clipArtPattern ?? currentTheme.clipArtPattern;
      if (!pattern) continue;

      for (const [clipName, clipMeta] of Object.entries(meta.clips)) {
        if (!clipMeta) continue;
        for (const pid of playerIds) {
          const relPath = patternWithClipFile(
            pattern,
            pid,
            numericId,
            clipName,
            clipMeta.file,
          );
          const url = `/themes/${currentTheme.id}/${relPath}`;
          preloadSpriteImage(url);
        }
      }
    }
  }, [bundle]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId,
      setThemeId,
      availableThemes: AVAILABLE_THEMES,
      theme: bundle?.theme ?? null,
      strings,
      t,
      getRoleText,
      getAvatarUrl,
      getCardFrameUrl,
      getCardArtUrl,
      resolveCardArt,
      getSpriteAsset,
      resolveSpriteClip,
      isLoading,
      error,
    }),
    [
      themeId,
      bundle,
      strings,
      t,
      getRoleText,
      getAvatarUrl,
      getCardFrameUrl,
      getCardArtUrl,
      resolveCardArt,
      getSpriteAsset,
      resolveSpriteClip,
      isLoading,
      error,
    ],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme phải được gọi bên trong <ThemeProvider>");
  }
  return ctx;
}

export function useDisplayText() {
  const { t, getRoleText, strings } = useTheme();
  return { t, getRoleText, strings };
}
