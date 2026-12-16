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
import type { AnimalRoleId } from "@game/shared";
import {
  AVAILABLE_THEMES,
  type PartialThemeStrings,
  type RoleDisplayText,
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
  isLoading: boolean;
  error: string | null;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const themeCache = new Map<ThemeId, LoadedThemeBundle>();
const warnedMissingKeys = new Set<string>();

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

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId,
      setThemeId,
      availableThemes: AVAILABLE_THEMES,
      theme: bundle?.theme ?? null,
      strings,
      t,
      getRoleText,
      isLoading,
      error,
    }),
    [themeId, bundle, strings, t, getRoleText, isLoading, error],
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
