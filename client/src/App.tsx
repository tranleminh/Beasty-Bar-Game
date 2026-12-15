import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  GAME_TITLE,
  GAME_VERSION,
  type PingPayload,
  type PongPayload,
} from "@game/shared";
import { ThemeProvider } from "./theme/ThemeContext";
import { ThemeGalleryPage } from "./pages/ThemeGalleryPage";
import { SoundProvider } from "./audio/SoundContext";
import { GameBoardPage } from "./pages/GameBoardPage";
import { OnlineLobbyPage } from "./pages/OnlineLobbyPage";

const SERVER_URL = import.meta.env.VITE_SERVER_URL || "http://localhost:3001";

function HomePingView({
  onOpenPlay,
  onOpenOnline,
  onOpenGallery,
}: {
  onOpenPlay: () => void;
  onOpenOnline: () => void;
  onOpenGallery: () => void;
}) {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [statusText, setStatusText] = useState("Đang kết nối tới server...");
  const [pongInfo, setPongInfo] = useState<string | null>(null);
  const [pinging, setPinging] = useState(false);

  useEffect(() => {
    const socket = io(SERVER_URL, {
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      setStatusText(`Đã kết nối (ID: ${socket.id})`);
    });

    socket.on("disconnect", () => {
      setConnected(false);
      setStatusText("Mất kết nối — đang thử kết nối lại...");
    });

    socket.on("connect_error", () => {
      setConnected(false);
      setStatusText(
        "Chưa kết nối được (nếu dùng Render free, chờ 30-50s để server thức dậy)",
      );
    });

    socket.on("pong_server", (data: PongPayload) => {
      const latency = Math.max(0, Date.now() - data.clientSentAt);
      const localTime = new Date(data.serverTime).toLocaleTimeString("vi-VN");
      setPongInfo(
        `${data.message} | Giờ server: ${localTime} | Độ trễ: ${latency}ms`,
      );
      setPinging(false);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const handlePing = () => {
    if (!socketRef.current || !connected) return;
    setPinging(true);
    const payload: PingPayload = { clientSentAt: Date.now() };
    socketRef.current.emit("ping_server", payload);
  };

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center p-4 text-center">
      <div className="w-full max-w-md border-4 border-amber-400 bg-red-950/90 px-6 py-6 shadow-[6px_6px_0_0_#000]">
        <h1 className="text-5xl text-amber-300 tracking-wide">{GAME_TITLE}</h1>
        <p className="mt-2 text-xl text-amber-100/80">
          v{GAME_VERSION} — Walking Skeleton
        </p>

        <div className="mt-5 border-2 border-amber-500/40 bg-black/40 p-3 text-left text-lg">
          <p className="break-all text-amber-200/80">
            Server: <span className="text-amber-100">{SERVER_URL}</span>
          </p>
          <p className="mt-1">
            Trạng thái:{" "}
            <span
              className={connected ? "text-emerald-400" : "text-orange-300"}
            >
              {statusText}
            </span>
          </p>
        </div>

        <button
          onClick={handlePing}
          disabled={!connected || pinging}
          className="mt-5 w-full cursor-pointer border-4 border-amber-300 bg-amber-500 px-4 py-2 text-2xl text-red-950 shadow-[4px_4px_0_0_#000] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pinging ? "Đang gửi Ping..." : "Ping Server"}
        </button>

        <button
          onClick={onOpenPlay}
          className="mt-3 w-full cursor-pointer border-4 border-emerald-300 bg-emerald-600 px-4 py-2 text-2xl text-white shadow-[4px_4px_0_0_#000] active:translate-y-0.5"
        >
          Vào Bàn Chơi (/play)
        </button>

        <button
          onClick={onOpenOnline}
          className="mt-3 w-full cursor-pointer border-4 border-cyan-300 bg-cyan-700 px-4 py-2 text-2xl text-white shadow-[4px_4px_0_0_#000] active:translate-y-0.5"
        >
          Chơi Online — Tạo/Vào Phòng (/online)
        </button>

        <button
          onClick={onOpenGallery}
          className="mt-3 w-full cursor-pointer border-2 border-amber-400/70 bg-black/40 px-4 py-2 text-xl text-amber-200 hover:bg-amber-400/10"
        >
          Mở Theme &amp; Sprite Gallery (/dev/gallery)
        </button>

        {pongInfo && (
          <div className="mt-4 border-2 border-emerald-400 bg-emerald-950/70 p-3 text-xl text-emerald-200">
            {pongInfo}
          </div>
        )}
      </div>
    </main>
  );
}

type AppView = "home" | "play" | "online" | "gallery";

function getViewFromPath(pathname: string): AppView {
  if (pathname === "/play") return "play";
  if (pathname === "/online") return "online";
  if (pathname === "/dev/gallery") return "gallery";
  return "home";
}

const VIEW_TO_PATH: Record<AppView, string> = {
  home: "/",
  play: "/play",
  online: "/online",
  gallery: "/dev/gallery",
};

export default function App() {
  const [view, setView] = useState<AppView>(() =>
    getViewFromPath(window.location.pathname),
  );

  const navigate = (nextView: AppView) => {
    setView(nextView);
    window.history.pushState({}, "", VIEW_TO_PATH[nextView]);
  };

  useEffect(() => {
    const onPopState = () => {
      setView(getViewFromPath(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  return (
    <ThemeProvider defaultThemeId="tet_zodiac">
      <SoundProvider>
        {view === "play" ? (
          <GameBoardPage onBack={() => navigate("home")} />
        ) : view === "online" ? (
          <OnlineLobbyPage onBack={() => navigate("home")} />
        ) : view === "gallery" ? (
          <ThemeGalleryPage onBack={() => navigate("home")} />
        ) : (
          <HomePingView
            onOpenPlay={() => navigate("play")}
            onOpenOnline={() => navigate("online")}
            onOpenGallery={() => navigate("gallery")}
          />
        )}
      </SoundProvider>
    </ThemeProvider>
  );
}
