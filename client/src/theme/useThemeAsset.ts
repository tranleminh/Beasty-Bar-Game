import { useEffect, useState } from "react";
import { useTheme } from "./ThemeContext";

export function useThemeAsset(relPath?: string): string | null {
  const { theme } = useTheme();
  const [validUrl, setValidUrl] = useState<string | null>(null);

  const candidate =
    theme && theme.spriteMode === "spritesheet" && relPath
      ? `/themes/${theme.id}/${relPath}`
      : null;

  useEffect(() => {
    if (!candidate) {
      setValidUrl(null);
      return;
    }

    let active = true;
    const img = new Image();
    img.onload = () => {
      if (active) setValidUrl(candidate);
    };
    img.onerror = () => {
      if (active) setValidUrl(null);
    };
    img.src = candidate;

    return () => {
      active = false;
    };
  }, [candidate]);

  return validUrl;
}
