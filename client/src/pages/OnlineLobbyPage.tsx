import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  ALL_PLAYER_IDS,
  type ActionPayload,
  type GameStartedPayload,
  type PlayerId,
  type RematchUpdatedPayload,
  type RoomErrorPayload,
  type RoomJoinedPayload,
  type RoomPublicState,
  type RoomReconnectedPayload,
  type RoomUpdatedPayload,
  type SanitizedGameState,
  type TurnResolvedPayload,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import { useThemeAsset } from "../theme/useThemeAsset";
import { useSound } from "../audio/SoundContext";
import { NpcSprite } from "../components/AnimalSprite";
import { ServerWakeupBanner } from "../components/game/ServerWakeupBanner";
import { CheatsheetModal } from "../components/game/CheatsheetModal";
import { GameBoardPage, type OnlineTurnPacket } from "./GameBoardPage";
import {
  buildInviteUrl,
  clearRoomParamFromUrl,
  copyTextToClipboard,
  extractRoomCode,
  getRoomCodeFromUrl,
} from "../utils/invite";
import {
  clearOnlineSession,
  loadOnlineSession,
  saveOnlineSession,
} from "../utils/session";
import { getPlayerColor } from "../utils/playerColors";

const SERVER_URL = import.meta.env.VITE_SERVER_URL || "http://localhost:3001";
const PLAYER_NAME_STORAGE_KEY = "zodiac_player_name";

interface OnlineLobbyPageProps {
  onOpenLocal: () => void;
  onOpenGallery: () => void;
}

export function OnlineLobbyPage({
  onOpenLocal,
  onOpenGallery,
}: OnlineLobbyPageProps) {
  const { theme, themeId, setThemeId } = useTheme();
  const { muted, toggleMute } = useSound();
  const gateUrl = useThemeAsset(theme?.boardAssets?.gate);

  const socketRef = useRef<Socket | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const codeInputRef = useRef<HTMLInputElement | null>(null);
  const turnSeqRef = useRef(0);

  // Đọc mã phòng ngay từ URL (?room=TET8) khi vừa mở trang
  const [inviteCode, setInviteCode] = useState<string>(() =>
    getRoomCodeFromUrl(),
  );
  const [joinCode, setJoinCode] = useState<string>(() => getRoomCodeFromUrl());
  const [showJoinInput, setShowJoinInput] = useState<boolean>(() =>
    Boolean(getRoomCodeFromUrl()),
  );

  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  });

  const [connected, setConnected] = useState(false);
  const [forceTestWake] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("testWake") === "1";
  });
  const [connectWaitSec, setConnectWaitSec] = useState(0);
  const [isReconnecting, setIsReconnecting] = useState<boolean>(() =>
    Boolean(loadOnlineSession()),
  );
  const [syncVersion, setSyncVersion] = useState(0);
  const [myPlayerId, setMyPlayerId] = useState<PlayerId | null>(null);
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [sanitizedState, setSanitizedState] =
    useState<SanitizedGameState | null>(null);
  const [lastTurn, setLastTurn] = useState<OnlineTurnPacket | null>(null);
  const [error, setError] = useState<RoomErrorPayload | null>(null);
  const [copiedType, setCopiedType] = useState<"link" | "code" | null>(null);
  const [practicingWhileWaiting, setPracticingWhileWaiting] = useState(false);
  const [showCheatsheet, setShowCheatsheet] = useState(false);

  // Tự focus vào ô biệt danh khi người dùng mở link mời (nhất là tab ẩn danh chưa có tên)
  useEffect(() => {
    if (inviteCode && !playerName) {
      nameInputRef.current?.focus();
    }
  }, [inviteCode, playerName]);

  // Lưu biệt danh để lần sau vào không phải gõ lại
  useEffect(() => {
    try {
      if (playerName.trim()) {
        window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, playerName.trim());
      }
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }, [playerName]);

  // Kết nối Socket.io
  useEffect(() => {
    const socket = io(SERVER_URL, {
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__BEASTY_SOCKET__ = socket;
    }

    const attemptReconnect = (isResumeFromBackground = false) => {
      const saved = loadOnlineSession();
      if (!saved) {
        setIsReconnecting(false);
        return;
      }

      // Nếu người dùng chủ động mở link mời sang phòng KHÁC trong cùng tab thì không ép về phòng cũ
      const urlCode = getRoomCodeFromUrl();
      if (!isResumeFromBackground && urlCode && urlCode !== saved.roomCode) {
        clearOnlineSession();
        setIsReconnecting(false);
        return;
      }

      if (!isResumeFromBackground) {
        setIsReconnecting(true);
      }
      socket.emit("reconnect_room", {
        roomCode: saved.roomCode,
        playerToken: saved.playerToken,
      });
    };

    socket.on("connect", () => {
      setConnected(true);
      attemptReconnect(false);
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    socket.on("room_joined", (payload: RoomJoinedPayload) => {
      setError(null);
      setIsReconnecting(false);
      setMyPlayerId(payload.playerId);
      setRoom(payload.room);
      setInviteCode("");
      clearRoomParamFromUrl();
      saveOnlineSession({
        roomCode: payload.roomCode,
        playerToken: payload.playerToken,
        playerId: payload.playerId,
      });
    });

    socket.on("room_reconnected", (payload: RoomReconnectedPayload) => {
      setError(null);
      setIsReconnecting(false);
      setMyPlayerId(payload.playerId);
      setRoom(payload.room);
      setInviteCode("");
      clearRoomParamFromUrl();
      saveOnlineSession({
        roomCode: payload.roomCode,
        playerToken: payload.playerToken,
        playerId: payload.playerId,
      });

      if (payload.sanitizedState) {
        setPracticingWhileWaiting(false);
        setLastTurn(null);
        setSanitizedState(payload.sanitizedState);
        setSyncVersion((v) => v + 1);
      }
    });

    socket.on("reconnect_failed", (err: RoomErrorPayload) => {
      clearOnlineSession();
      setIsReconnecting(false);
      setRoom(null);
      setMyPlayerId(null);
      setSanitizedState(null);
      setLastTurn(null);
      if (err.code === "RECONNECT_EXPIRED") {
        setError(err);
      }
    });

    socket.on("room_updated", (payload: RoomUpdatedPayload) => {
      setRoom(payload.room);
    });

    socket.on("game_started", (payload: GameStartedPayload) => {
      setError(null);
      setRoom(payload.room);
      setPracticingWhileWaiting(false);
      turnSeqRef.current = 0;
      setLastTurn(null);
      setSanitizedState(payload.sanitizedState);
    });

    socket.on("turn_resolved", (payload: TurnResolvedPayload) => {
      setError(null);
      const nextSeq = ++turnSeqRef.current;
      setSanitizedState(payload.sanitizedState);
      setLastTurn({
        seq: nextSeq,
        events: payload.events,
        sanitizedState: payload.sanitizedState,
      });
    });

    socket.on("rematch_updated", (_payload: RematchUpdatedPayload) => {
      // room_updated đi kèm ngay sau đó đã cập nhật wantsRematch cho từng ghế
    });

    socket.on("room_error", (err: RoomErrorPayload) => {
      setError(err);
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      const saved = loadOnlineSession();
      if (!saved) return;

      if (!socket.connected) {
        socket.connect();
      } else {
        // Kể cả socket chưa kịp báo disconnect trên điện thoại, vẫn đồng bộ lại trạng thái mới nhất
        attemptReconnect(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      socket.disconnect();
    };
  }, []);

  // Chủ động ping /health để đánh thức server Render free tier và đếm giây hiển thị thông báo
  useEffect(() => {
    if (connected && !forceTestWake) {
      setConnectWaitSec(0);
      return;
    }

    const controller = new AbortController();
    const wakeServer = () => {
      fetch(`${SERVER_URL}/health`, {
        method: "GET",
        mode: "cors",
        cache: "no-store",
        signal: controller.signal,
      }).catch(() => {
        // Server vẫn đang khởi động, socket.io sẽ tiếp tục tự retry
      });
    };

    wakeServer();
    const secTimer = window.setInterval(() => {
      setConnectWaitSec((s) => s + 1);
    }, 1000);

    return () => {
      controller.abort();
      window.clearInterval(secTimer);
    };
  }, [connected, forceTestWake]);

  const handleRetryConnect = () => {
    fetch(`${SERVER_URL}/health`, { method: "GET", cache: "no-store" }).catch(
      () => {},
    );
    if (socketRef.current && !socketRef.current.connected) {
      socketRef.current.connect();
    }
  };

  const validateNickname = (): string | null => {
    const clean = playerName.trim();
    if (!clean) {
      setError({
        code: "INVALID_NAME",
        message: "Vui lòng nhập biệt danh của bạn trước.",
      });
      nameInputRef.current?.focus();
      return null;
    }
    return clean;
  };

  const handleCreateRoom = () => {
    if (!socketRef.current || !connected) return;
    const cleanName = validateNickname();
    if (!cleanName) return;

    setError(null);
    socketRef.current.emit("create_room", { playerName: cleanName });
  };

  const handleJoinRoom = () => {
    if (!socketRef.current || !connected) return;
    const cleanName = validateNickname();
    if (!cleanName) return;

    const cleanCode = extractRoomCode(joinCode);
    if (cleanCode.length !== 4) {
      setError({
        code: "INVALID_CODE",
        message: "Mã phòng phải gồm đúng 4 ký tự (VD: TET8).",
      });
      codeInputRef.current?.focus();
      return;
    }

    setError(null);
    socketRef.current.emit("join_room", {
      roomCode: cleanCode,
      playerName: cleanName,
    });
  };

  const handleDismissInvite = () => {
    setInviteCode("");
    setJoinCode("");
    setShowJoinInput(false);
    setError(null);
    clearRoomParamFromUrl();
  };

  const handlePlayCard = (cardId: string, action?: ActionPayload) => {
    if (!socketRef.current || !connected || !room) return;
    socketRef.current.emit("play_card", {
      roomCode: room.roomCode,
      cardId,
      action,
    });
  };

  const handleRematch = () => {
    if (!socketRef.current || !connected || !room) return;
    setError(null);
    socketRef.current.emit("rematch", { roomCode: room.roomCode });
  };

  const handleStartGame = () => {
    if (!socketRef.current || !connected || !room) return;
    setError(null);
    socketRef.current.emit("start_game", { roomCode: room.roomCode });
  };

  const handleLeaveRoom = () => {
    clearOnlineSession();
    if (socketRef.current && room) {
      socketRef.current.emit("leave_room", { roomCode: room.roomCode });
    }
    setRoom(null);
    setMyPlayerId(null);
    setSanitizedState(null);
    setLastTurn(null);
    setPracticingWhileWaiting(false);
    setError(null);
    setCopiedType(null);
  };

  const handleCopy = async (type: "link" | "code") => {
    if (!room) return;
    const text =
      type === "link" ? buildInviteUrl(room.roomCode) : room.roomCode;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedType(type);
      window.setTimeout(() => {
        setCopiedType((prev) => (prev === type ? null : prev));
      }, 2000);
    }
  };

  // 1. Đang trong trận Online -> mở thẳng bàn chơi đồng bộ Server
  if (room && myPlayerId && sanitizedState) {
    return (
      <GameBoardPage
        key={sanitizedState.gameId}
        onBack={handleLeaveRoom}
        online={{
          roomCode: room.roomCode,
          playerId: myPlayerId,
          room,
          sanitizedState,
          lastTurn,
          syncVersion,
          isSocketConnected: connected,
          serverError: error ? `[${error.code}] ${error.message}` : null,
          onClearError: () => setError(null),
          onPlayCard: handlePlayCard,
          onRematch: handleRematch,
          onLeaveRoom: handleLeaveRoom,
        }}
      />
    );
  }

  // 2. Chơi thử Local ngay trong lúc chờ đối thủ vào phòng (vẫn giữ socket kết nối; đối thủ vào là tự kéo sang trận)
  if (room && room.status === "waiting" && practicingWhileWaiting) {
    return <GameBoardPage onBack={() => setPracticingWhileWaiting(false)} />;
  }

  const bg = theme?.palette.boardBg ?? "#450a0a";
  const panelBg = theme?.palette.panelBg ?? "#290707";
  const border = theme?.palette.boardBorder ?? "#fbbf24";
  const accent = theme?.palette.accent ?? "#f59e0b";
  const textPrimary = theme?.palette.textPrimary ?? "#fef3c7";
  const textMuted = theme?.palette.textMuted ?? "#fde68a";

  const inviteUrl = room ? buildInviteUrl(room.roomCode) : "";

  return (
    <main
      style={{ backgroundColor: bg, color: textPrimary }}
      className="safe-top safe-bottom flex min-h-dvh flex-col items-center justify-center p-3 sm:p-5"
    >
      <div
        style={{ backgroundColor: panelBg, borderColor: border }}
        className="w-full max-w-lg border-4 p-4 shadow-[8px_8px_0_0_#000] sm:p-6"
      >
        {/* Thanh trạng thái Server + Mute + Theme */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3 text-sm sm:text-base">
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                connected ? "bg-emerald-400" : "bg-orange-400"
              }`}
            />
            <span
              className={connected ? "text-emerald-300" : "text-orange-300"}
            >
              {connected ? "Máy chủ sẵn sàng" : "Đang kết nối máy chủ..."}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? "Bật âm thanh" : "Tắt âm thanh"}
              className="cursor-pointer border border-white/30 bg-black/45 px-2 py-0.5 hover:bg-white/10"
            >
              {muted ? "🔇" : "🔊"}
            </button>
            <button
              type="button"
              onClick={() =>
                setThemeId(
                  themeId === "tet_zodiac" ? "placeholder" : "tet_zodiac",
                )
              }
              className="cursor-pointer border border-white/30 bg-black/45 px-2 py-0.5 hover:bg-white/10"
            >
              {themeId === "tet_zodiac" ? "Tết" : "Temp"}
            </button>
            <button
              type="button"
              onClick={onOpenGallery}
              className="cursor-pointer border border-white/25 bg-black/45 px-2 py-0.5 opacity-80 hover:bg-white/10 hover:opacity-100"
            >
              Gallery
            </button>
            <button
              type="button"
              onClick={() => setShowCheatsheet(true)}
              title="Bí Kíp 12 Con Giáp"
              style={{ borderColor: accent, color: accent }}
              className="cursor-pointer border bg-black/55 px-2 py-0.5 font-bold hover:bg-amber-400 hover:text-black"
            >
              ? Luật
            </button>
          </div>
        </div>

        {/* Logo Cổng Nam Thiên Môn + Nam Tào / Bắc Đẩu */}
        <div className="mt-4 flex flex-col items-center text-center">
          <div className="flex items-end justify-center gap-2">
            <NpcSprite roleId="npc_gate_left" size={48} />
            {gateUrl ? (
              <img
                src={gateUrl}
                alt={theme?.zones.gate ?? "Cổng Nam Thiên Môn"}
                decoding="async"
                className="pixelated h-[72px] w-[108px] object-contain"
              />
            ) : (
              <div className="flex h-[56px] items-center border-2 border-dashed border-amber-300/60 px-3 text-base text-amber-200">
                {theme?.zones.gate ?? "Cổng Thiên Đình"}
              </div>
            )}
            <NpcSprite roleId="npc_gate_right" size={48} />
          </div>

          <h1
            style={{ color: accent }}
            className="mt-2 text-3xl leading-none font-bold [text-shadow:2px_2px_0_#000] sm:text-4xl"
          >
            {theme?.name ?? "12 Con Giáp — Đường Lên Thiên Đình"}
          </h1>
          <p
            style={{ color: textMuted }}
            className="mt-1 text-base opacity-85 sm:text-lg"
          >
            Đấu trí 2 người chơi · 12 linh thú tranh suất vào{" "}
            {theme?.zones.gate ?? "Cổng Nam Thiên Môn"}
          </p>
        </div>

        {/* Thông báo lỗi rõ ràng */}
        {error && (
          <div className="mt-4 border-2 border-rose-400 bg-rose-950/85 px-3 py-2 text-base text-rose-200 sm:text-lg">
            <strong>[{error.code}]</strong> {error.message}
          </div>
        )}

        {!room && (forceTestWake || (!connected && connectWaitSec >= 2)) && (
          <ServerWakeupBanner
            elapsedSec={connectWaitSec}
            isColdStart={forceTestWake || connectWaitSec >= 3}
            onRetry={handleRetryConnect}
            onPlayLocal={onOpenLocal}
          />
        )}

        {/* ============================================================
            TRẠNG THÁI A: MÀN HÌNH CHÍNH (SẢNH CHỜ)
           ============================================================ */}
        {!room ? (
          <div className="mt-5 space-y-4">
            {isReconnecting && (
              <div className="border-2 border-cyan-300 bg-cyan-950/75 px-3 py-2 text-center text-base text-cyan-100 sm:text-lg">
                Đang kết nối lại vào phòng cũ...
              </div>
            )}

            {/* Biểu ngữ khi mở từ Link Mời (?room=XXXX) */}
            {inviteCode && (
              <div className="flex items-center justify-between gap-2 border-2 border-cyan-300 bg-cyan-950/75 px-3 py-2 text-base text-cyan-100 sm:text-lg">
                <div>
                  Bạn được mời vào phòng{" "}
                  <strong className="tracking-widest text-amber-300">
                    {inviteCode}
                  </strong>
                  <div className="text-sm opacity-85">
                    Chỉ cần nhập biệt danh bên dưới và bấm Vào Phòng!
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDismissInvite}
                  title="Bỏ lời mời này"
                  className="shrink-0 cursor-pointer border border-cyan-300/60 bg-black/40 px-2 py-0.5 text-sm hover:bg-white/10"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Ô nhập biệt danh */}
            <div>
              <label
                htmlFor="lobby-nickname"
                className="block text-lg text-amber-200"
              >
                Biệt danh của bạn
              </label>
              <input
                id="lobby-nickname"
                ref={nameInputRef}
                type="text"
                maxLength={20}
                value={playerName}
                onChange={(e) => {
                  setPlayerName(e.target.value);
                  if (error?.code === "INVALID_NAME") setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (
                      showJoinInput &&
                      extractRoomCode(joinCode).length === 4
                    ) {
                      handleJoinRoom();
                    } else if (!showJoinInput) {
                      handleCreateRoom();
                    }
                  }
                }}
                placeholder="Nhập biệt danh (VD: Minh, Lan...)"
                className="mt-1 w-full border-2 border-amber-400/75 bg-black/55 px-3 py-2 text-xl text-white outline-none focus:border-amber-300"
              />
            </div>

            {/* 2 nút chính: [Tạo Phòng Mới] và [Nhập Mã Phòng] */}
            {!inviteCode && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!connected}
                  onClick={handleCreateRoom}
                  style={{ backgroundColor: accent, color: "#000" }}
                  className="cursor-pointer border-2 border-black py-2.5 text-2xl font-bold shadow-[4px_4px_0_0_#000] transition-transform hover:brightness-110 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  + Tạo Phòng Mới
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowJoinInput((prev) => !prev);
                    setError(null);
                    window.setTimeout(() => codeInputRef.current?.focus(), 0);
                  }}
                  className={`cursor-pointer border-2 py-2.5 text-2xl font-bold shadow-[4px_4px_0_0_#000] transition-colors active:translate-y-0.5 ${
                    showJoinInput
                      ? "border-cyan-200 bg-cyan-600 text-white"
                      : "border-cyan-300 bg-cyan-800/85 text-white hover:bg-cyan-700"
                  }`}
                >
                  Nhập Mã Phòng
                </button>
              </div>
            )}

            {/* Khung nhập mã phòng (tự mở khi bấm [Nhập Mã Phòng] hoặc khi có ?room=XXXX trên URL) */}
            {showJoinInput && (
              <div className="border-2 border-cyan-400/70 bg-black/45 p-3">
                <label
                  htmlFor="lobby-room-code"
                  className="block text-base text-cyan-200"
                >
                  Mã phòng (4 ký tự)
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="lobby-room-code"
                    ref={codeInputRef}
                    type="text"
                    value={joinCode}
                    onChange={(e) => {
                      setJoinCode(extractRoomCode(e.target.value));
                      if (
                        error?.code === "INVALID_CODE" ||
                        error?.code === "ROOM_NOT_FOUND"
                      ) {
                        setError(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleJoinRoom();
                    }}
                    placeholder="TET8"
                    className="w-32 border-2 border-cyan-300/80 bg-black/60 px-2 py-2 text-center text-2xl font-bold tracking-[0.22em] uppercase text-white outline-none focus:border-amber-300"
                  />
                  <button
                    type="button"
                    disabled={!connected}
                    onClick={handleJoinRoom}
                    className="flex-1 cursor-pointer border-2 border-emerald-300 bg-emerald-600 py-2 text-2xl font-bold text-white shadow-[3px_3px_0_0_#000] hover:bg-emerald-500 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Vào Phòng
                  </button>
                </div>
              </div>
            )}

            {/* Nút phụ: Chơi thử 1 mình / Local */}
            <div className="border-t border-white/15 pt-3">
              <button
                type="button"
                onClick={onOpenLocal}
                className="w-full cursor-pointer border-2 border-white/35 bg-black/45 py-2 text-xl text-amber-100 shadow-[3px_3px_0_0_#000] hover:bg-white/10 active:translate-y-0.5"
              >
                Chơi thử 1 mình / Local (2 người chung máy)
              </button>
            </div>
          </div>
        ) : (
          /* ============================================================
             TRẠNG THÁI B: PHÒNG CHỜ (ĐỢI ĐỐI THỦ VÀO)
             ============================================================ */
          <div className="mt-5 space-y-4">
            {/* Mã phòng cỡ lớn + Nút Copy Link Mời */}
            <div className="border-2 border-amber-400 bg-black/55 p-4 text-center">
              <div className="text-sm tracking-widest text-amber-200/80 uppercase">
                Mã Phòng Của Bạn
              </div>
              <div
                style={{ color: accent }}
                className="mt-1 text-5xl leading-none font-bold tracking-[0.28em] [text-shadow:3px_3px_0_#000] sm:text-6xl"
              >
                {room.roomCode}
              </div>

              {/* Link mời nhanh */}
              <div className="mt-3 truncate border border-white/15 bg-black/50 px-2.5 py-1 text-sm text-cyan-200 select-all">
                {inviteUrl}
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void handleCopy("link")}
                  style={{ backgroundColor: accent, color: "#000" }}
                  className="flex-1 cursor-pointer border-2 border-black py-2 text-xl font-bold shadow-[3px_3px_0_0_#000] hover:brightness-110 active:translate-y-0.5"
                >
                  {copiedType === "link"
                    ? "✓ Đã Copy Link Mời!"
                    : "Copy Link Mời"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy("code")}
                  className="cursor-pointer border-2 border-amber-300/70 bg-black/50 px-4 py-2 text-lg text-amber-200 hover:bg-white/10"
                >
                  {copiedType === "code" ? "✓ Đã Copy Mã" : "Copy Mã"}
                </button>
              </div>
            </div>

            {/* Trạng thái 4 ghế P1–P4 + Bộ đếm số người */}
            {(() => {
              const isHost = myPlayerId === room.hostId;
              const hostName = room.players[room.hostId]?.name ?? "Chủ phòng";
              const connectedCount = ALL_PLAYER_IDS.filter(
                (pid) => room.players[pid]?.connected,
              ).length;
              const canStart = isHost && connectedCount >= 2;
              const maxSeats = room.maxPlayers || 4;

              return (
                <>
                  <div className="flex items-center justify-between text-base sm:text-lg">
                    <span className="font-bold text-amber-200">
                      Người chơi trong phòng:{" "}
                      <strong className="text-white">
                        {connectedCount} / {maxSeats}
                      </strong>
                    </span>
                    <span className="text-xs text-white/70 sm:text-sm">
                      {isHost ? "Bạn là Chủ phòng" : `Chủ phòng: ${hostName}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {ALL_PLAYER_IDS.map((pid) => {
                      const p = room.players[pid];
                      const isMe = myPlayerId === pid;
                      const isSeatHost = pid === room.hostId;
                      const seatColor = getPlayerColor(pid);
                      return (
                        <div
                          key={pid}
                          style={{
                            borderColor: p
                              ? isMe
                                ? "#fde047"
                                : seatColor.border
                              : undefined,
                            backgroundColor: p ? seatColor.softBg : undefined,
                          }}
                          className={`border-2 p-3 ${
                            p
                              ? ""
                              : "border-dashed border-white/25 bg-black/25"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 text-xs sm:text-sm">
                            <span className="flex flex-wrap items-center gap-1.5 font-bold">
                              <span
                                style={{
                                  backgroundColor: seatColor.badgeBg,
                                  color: seatColor.badgeText,
                                }}
                                className="border border-black px-1.5 py-0.5 text-xs leading-none"
                              >
                                {seatColor.shortLabel}
                              </span>
                              {isMe && (
                                <span className="text-amber-200">(Bạn)</span>
                              )}
                              {p && isSeatHost && (
                                <span className="border border-amber-300/70 bg-amber-500/20 px-1 text-[11px] leading-tight text-amber-200">
                                  👑 Chủ phòng
                                </span>
                              )}
                            </span>
                            {p ? (
                              p.connected ? (
                                <span className="text-emerald-400">
                                  ● Sẵn sàng
                                </span>
                              ) : (
                                <span className="text-amber-300">
                                  ◌ Đang kết nối lại...
                                </span>
                              )
                            ) : (
                              <span className="text-white/45">○ Trống</span>
                            )}
                          </div>
                          <div
                            className={`mt-1 truncate font-bold ${
                              p
                                ? "text-xl sm:text-2xl"
                                : "text-sm font-normal text-white/45 sm:text-base"
                            }`}
                          >
                            {p ? p.name : "Ghế trống — Đang chờ người chơi..."}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Khu vực hành động: Chủ phòng bấm Bắt đầu trận / Khách chờ */}
                  {isHost ? (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        disabled={!canStart}
                        onClick={handleStartGame}
                        style={
                          canStart
                            ? { backgroundColor: accent, color: "#000" }
                            : undefined
                        }
                        className="w-full cursor-pointer border-2 border-black bg-stone-700 py-2.5 text-xl font-bold text-white/60 shadow-[3px_3px_0_0_#000] transition-transform hover:brightness-110 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 sm:text-2xl"
                      >
                        ▶ Bắt đầu trận ({connectedCount} người)
                      </button>
                      {connectedCount < 2 && (
                        <p className="text-center text-xs text-amber-200/85 sm:text-sm">
                          Mời thêm ít nhất 1 người bạn (tối đa {maxSeats} người)
                          để bắt đầu
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="border-2 border-cyan-300/60 bg-cyan-950/55 px-3 py-2.5 text-center text-base font-semibold text-cyan-100 sm:text-lg">
                      Đã vào phòng! Đang chờ Chủ phòng (
                      <strong className="text-amber-300">{hostName}</strong>)
                      bấm Bắt đầu...
                    </div>
                  )}
                </>
              );
            })()}

            {/* Nút tập trước (Chơi thử 1 mình / Local) & Rời phòng */}
            <div className="flex flex-col gap-2 border-t border-white/15 pt-3 sm:flex-row">
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="cursor-pointer border-2 border-white/35 bg-black/50 px-4 py-2 text-lg hover:bg-white/10"
              >
                Rời phòng
              </button>
              <button
                type="button"
                onClick={() => setPracticingWhileWaiting(true)}
                className="flex-1 cursor-pointer border-2 border-cyan-300/80 bg-cyan-900/70 px-4 py-2 text-lg font-bold text-cyan-100 shadow-[3px_3px_0_0_#000] hover:bg-cyan-800"
              >
                Chơi thử 1 mình / Local (trong lúc chờ)
              </button>
            </div>
          </div>
        )}
      </div>

      <CheatsheetModal
        open={showCheatsheet}
        onClose={() => setShowCheatsheet(false)}
        inMatch={false}
      />
    </main>
  );
}
