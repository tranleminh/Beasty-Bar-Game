import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AVAILABLE_THEMES, type ThemeConfig, type ThemeId } from "./types";

interface ThemeContextValue {
  themeId: ThemeId;
  setThemeId: (id: ThemeId) => void;
  availableThemes: readonly ThemeId[];
  theme: ThemeConfig | null;
  isLoading: boolean;
  error: string | null;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const themeCache = new Map<ThemeId, ThemeConfig>();

export function ThemeProvider({
  defaultThemeId = "tet_zodiac",
  children,
}: {
  defaultThemeId?: ThemeId;
  children: ReactNode;
}) {
  const [themeId, setThemeId] = useState<ThemeId>(defaultThemeId);
  const [theme, setTheme] = useState<ThemeConfig | null>(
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
      setTheme(cached);
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    fetch(`/themes/${themeId}/theme.json`)
      .then((res) => {
        if (!res.ok) {
          throw new Error(
            `Không tải được theme "${themeId}" (HTTP ${res.status})`,
          );
        }
        return res.json() as Promise<ThemeConfig>;
      })
      .then((data) => {
        if (cancelled) return;
        themeCache.set(themeId, data);
        setTheme(data);
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Lỗi tải theme");
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [themeId]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId,
      setThemeId,
      availableThemes: AVAILABLE_THEMES,
      theme,
      isLoading,
      error,
    }),
    [themeId, theme, isLoading, error],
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
