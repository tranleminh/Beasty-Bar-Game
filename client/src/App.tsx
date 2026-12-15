import { useEffect, useState } from "react";
import { ThemeProvider } from "./theme/ThemeContext";
import { SoundProvider } from "./audio/SoundContext";
import { ThemeGalleryPage } from "./pages/ThemeGalleryPage";
import { GameBoardPage } from "./pages/GameBoardPage";
import { OnlineLobbyPage } from "./pages/OnlineLobbyPage";

type AppView = "lobby" | "play" | "gallery";

function getViewFromPath(pathname: string): AppView {
  if (pathname === "/play") return "play";
  if (pathname === "/dev/gallery") return "gallery";
  return "lobby";
}

function getPathFromView(view: AppView): string {
  if (view === "play") return "/play";
  if (view === "gallery") return "/dev/gallery";
  return "/";
}

export default function App() {
  const [view, setView] = useState<AppView>(() =>
    getViewFromPath(window.location.pathname),
  );

  useEffect(() => {
    const onPopState = () => {
      setView(getViewFromPath(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Tạm dừng toàn bộ CSS sprite animations khi chuyển app / ẩn tab
  useEffect(() => {
    const syncVisibilityClass = () => {
      document.documentElement.classList.toggle("is-tab-hidden", document.hidden);
    };
    syncVisibilityClass();
    document.addEventListener("visibilitychange", syncVisibilityClass);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibilityClass);
      document.documentElement.classList.remove("is-tab-hidden");
    };
  }, []);

  const navigate = (next: AppView) => {
    const nextPath = getPathFromView(next);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
    setView(next);
  };

  return (
    <ThemeProvider defaultThemeId="tet_zodiac">
      <SoundProvider>
        {view === "gallery" ? (
          <ThemeGalleryPage onBack={() => navigate("lobby")} />
        ) : view === "play" ? (
          <GameBoardPage onBack={() => navigate("lobby")} />
        ) : (
          <OnlineLobbyPage
            onOpenLocal={() => navigate("play")}
            onOpenGallery={() => navigate("gallery")}
          />
        )}
      </SoundProvider>
    </ThemeProvider>
  );
}
