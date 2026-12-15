import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  ActionPayload,
  GameStartedPayload,
  PlayerId,
  RematchUpdatedPayload,
  RoomErrorPayload,
  RoomJoinedPayload,
  RoomPublicState,
  RoomReconnectedPayload,
  RoomUpdatedPayload,
  SanitizedGameState,
  TurnResolvedPayload,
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

  const isLight = theme?.palette.isLight ?? true;
  const bg = theme?.palette.boardBg ?? "#F6EFE0";
  const panelBg = theme?.palette.panelBg ?? "#FFFDF8";
  const surfaceMuted = theme?.palette.surfaceMuted ?? "#EFE5D1";
  const border = theme?.palette.boardBorder ?? "#C48A28";
  const accent = theme?.palette.accent ?? "#B8332A";
  const accentText = theme?.palette.accentText ?? "#FFFDF8";
  const headerBg = theme?.palette.headerBg ?? "#9E2A22";
  const headerText = theme?.palette.headerText ?? "#FFF8EB";
  const textPrimary = theme?.palette.textPrimary ?? "#2B1810";
  const textMuted = theme?.palette.textMuted ?? "#634636";

  const inviteUrl = room ? buildInviteUrl(room.roomCode) : "";

  return (
    <main
      style={{ backgroundColor: bg, color: textPrimary }}
      className="safe-top safe-bottom flex min-h-dvh flex-col items-center justify-center p-3 sm:p-5"
    >
      <div
        style={{ backgroundColor: panelBg, borderColor: border }}
        className="w-full max-w-lg overflow-hidden border-4 shadow-[0_8px_0_rgba(43,24,16,0.24)]"
      >
        {/* Thanh trạng thái Server + Mute + Theme + ? Luật (đỏ son chữ kem sáng) */}
        <div
          style={{
            backgroundColor: headerBg,
            borderColor: border,
            color: headerText,
          }}
          className="flex flex-wrap items-center justify-between gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold sm:px-5 sm:text-base"
        >
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                connected ? "bg-emerald-400" : "animate-pulse bg-amber-300"
              }`}
            />
            <span
              className={connected ? "text-emerald-200" : "text-[#FDE68A]"}
            >
              {connected ? "Máy chủ sẵn sàng" : "Đang kết nối máy chủ..."}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? "Bật âm thanh" : "Tắt âm thanh"}
              className="cursor-pointer border border-white/40 bg-black/25 px-2 py-0.5 text-[#FFF8EB] hover:bg-white/15"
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
              className="cursor-pointer border border-white/40 bg-black/25 px-2 py-0.5 text-[#FFF8EB] hover:bg-white/15"
            >
              {themeId === "tet_zodiac" ? "Tết" : "Temp"}
            </button>
            <button
              type="button"
              onClick={onOpenGallery}
              className="cursor-pointer border border-white/35 bg-black/25 px-2 py-0.5 text-[#FFF8EB] hover:bg-white/15"
            >
              Gallery
            </button>
            <button
              type="button"
              onClick={() => setShowCheatsheet(true)}
              title="Bí Kíp 12 Con Giáp"
              className="cursor-pointer border-2 border-[#FDE68A] bg-[#FFFDF8] px-2.5 py-0.5 font-extrabold text-[#9E2A22] hover:bg-[#FDE68A]"
            >
              ? Luật
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6">
          {/* Logo Cổng Nam Thiên Môn + Nam Tào / Bắc Đẩu */}
          <div className="flex flex-col items-center text-center">
            <div className="flex items-end justify-center gap-2">
              <NpcSprite roleId="npc_gate_left" size={48} />
              {gateUrl ? (
                <img
                  src={gateUrl}
                  alt={theme?.zones.gate ?? "Cổng Nam Thiên Môn"}
                  className="pixelated h-[72px] w-[108px] object-contain drop-shadow-[0_2px_6px_rgba(43,24,16,0.22)]"
                />
              ) : (
                <div
                  style={{ borderColor: border, color: accent }}
                  className="flex h-[56px] items-center border-2 border-dashed px-3 text-base font-bold"
                >
                  {theme?.zones.gate ?? "Cổng Thiên Đình"}
                </div>
              )}
              <NpcSprite roleId="npc_gate_right" size={48} />
            </div>

            <h1
              style={{ color: accent }}
              className="mt-2 text-2xl leading-tight font-extrabold sm:text-3xl"
            >
              {theme?.name ?? "12 Con Giáp — Đường Lên Thiên Đình"}
            </h1>
            <p
              style={{ color: textMuted }}
              className="mt-1 text-sm font-medium sm:text-base"
            >
              Đấu trí 2 người chơi · 12 linh thú tranh suất vào{" "}
              {theme?.zones.gate ?? "Cổng Nam Thiên Môn"}
            </p>
          </div>

          {/* Thông báo lỗi rõ ràng */}
          {error && (
            <div
              className={`mt-4 border-2 px-3 py-2 text-sm font-semibold sm:text-base ${
                isLight
                  ? "border-red-400 bg-red-100 text-red-900"
                  : "border-rose-400 bg-rose-950/85 text-rose-200"
              }`}
            >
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
                <div
                  className={`border-2 px-3 py-2 text-center text-sm font-semibold sm:text-base ${
                    isLight
                      ? "border-[#1D4ED8] bg-sky-50 text-[#1E3A8A]"
                      : "border-cyan-300 bg-cyan-950/75 text-cyan-100"
                  }`}
                >
                  Đang kết nối lại vào phòng cũ...
                </div>
              )}

              {/* Biểu ngữ khi mở từ Link Mời (?room=XXXX) */}
              {inviteCode && (
                <div
                  className={`flex items-center justify-between gap-2 border-2 px-3 py-2 text-sm font-semibold sm:text-base ${
                    isLight
                      ? "border-[#1D4ED8] bg-sky-50 text-[#1E3A8A]"
                      : "border-cyan-300 bg-cyan-950/75 text-cyan-100"
                  }`}
                >
                  <div>
                    Bạn được mời vào phòng{" "}
                    <strong
                      style={{ color: accent }}
                      className="font-num tracking-widest"
                    >
                      {inviteCode}
                    </strong>
                    <div className="mt-0.5 text-xs font-medium opacity-90 sm:text-sm">
                      Chỉ cần nhập biệt danh bên dưới và bấm Vào Phòng!
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDismissInvite}
                    title="Bỏ lời mời này"
                    className={`shrink-0 cursor-pointer border px-2 py-0.5 text-sm font-bold ${
                      isLight
                        ? "border-[#1D4ED8]/40 bg-white text-[#1E3A8A] hover:bg-sky-100"
                        : "border-cyan-300/60 bg-black/40 hover:bg-white/10"
                    }`}
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Ô nhập biệt danh */}
              <div>
                <label
                  htmlFor="lobby-nickname"
                  style={{ color: textPrimary }}
                  className="block text-base font-bold"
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
                  className={`mt-1.5 w-full border-2 px-3 py-2 text-lg font-bold outline-none ${
                    isLight
                      ? "border-[#C48A28] bg-white text-[#2B1810] placeholder:font-medium placeholder:text-[#634636]/55 focus:border-[#B8332A]"
                      : "border-amber-400/75 bg-black/55 text-white focus:border-amber-300"
                  }`}
                />
              </div>

              {/* 2 nút chính: [Tạo Phòng Mới] và [Nhập Mã Phòng] */}
              {!inviteCode && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={!connected}
                    onClick={handleCreateRoom}
                    style={{
                      backgroundColor: accent,
                      color: accentText,
                    }}
                    className="cursor-pointer border-2 border-[#7F1D1D] py-2.5 text-lg font-extrabold shadow-[0_3px_0_rgba(43,24,16,0.25)] transition-transform hover:brightness-110 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 sm:text-xl"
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
                    className={`cursor-pointer border-2 py-2.5 text-lg font-extrabold shadow-[0_3px_0_rgba(43,24,16,0.25)] transition-colors active:translate-y-0.5 sm:text-xl ${
                      showJoinInput
                        ? "border-[#0F5249] bg-[#157347] text-white"
                        : "border-[#0F5249] bg-[#16786B] text-white hover:brightness-110"
                    }`}
                  >
                    Nhập Mã Phòng
                  </button>
                </div>
              )}

              {/* Khung nhập mã phòng (tự mở khi bấm [Nhập Mã Phòng] hoặc khi có ?room=XXXX trên URL) */}
              {showJoinInput && (
                <div
                  style={{
                    backgroundColor: surfaceMuted,
                    borderColor: border,
                  }}
                  className="border-2 p-3"
                >
                  <label
                    htmlFor="lobby-room-code"
                    style={{ color: textPrimary }}
                    className="block text-sm font-bold sm:text-base"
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
                      className={`font-num w-32 border-2 px-2 py-2 text-center text-xl font-extrabold tracking-[0.22em] uppercase outline-none ${
                        isLight
                          ? "border-[#C48A28] bg-white text-[#2B1810] placeholder:text-[#634636]/45 focus:border-[#16786B]"
                          : "border-cyan-300/80 bg-black/60 text-white focus:border-amber-300"
                      }`}
                    />
                    <button
                      type="button"
                      disabled={!connected}
                      onClick={handleJoinRoom}
                      className="flex-1 cursor-pointer border-2 border-[#0F5249] bg-[#16786B] py-2 text-lg font-extrabold text-white shadow-[0_3px_0_rgba(43,24,16,0.22)] hover:brightness-110 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 sm:text-xl"
                    >
                      Vào Phòng
                    </button>
                  </div>
                </div>
              )}

              {/* Nút phụ: Chơi thử 1 mình / Local */}
              <div
                style={{
                  borderColor: isLight ? "#D4C3A3" : "rgba(255,255,255,0.15)",
                }}
                className="border-t pt-3"
              >
                <button
                  type="button"
                  onClick={onOpenLocal}
                  style={{
                    backgroundColor: surfaceMuted,
                    borderColor: isLight
                      ? "#C48A28"
                      : "rgba(255,255,255,0.35)",
                    color: textPrimary,
                  }}
                  className="w-full cursor-pointer border-2 py-2 text-base font-bold shadow-[0_2px_0_rgba(43,24,16,0.18)] hover:brightness-95 active:translate-y-0.5 sm:text-lg"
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
              <div
                style={{
                  backgroundColor: surfaceMuted,
                  borderColor: border,
                }}
                className="border-2 p-4 text-center"
              >
                <div
                  style={{ color: textMuted }}
                  className="text-xs font-bold tracking-widest uppercase sm:text-sm"
                >
                  Mã Phòng Của Bạn
                </div>
                <div
                  style={{ color: accent }}
                  className="font-num mt-1 text-4xl leading-none font-extrabold tracking-[0.26em] sm:text-5xl"
                >
                  {room.roomCode}
                </div>

                {/* Link mời nhanh */}
                <div
                  className={`mt-3 truncate border px-2.5 py-1.5 text-sm font-semibold select-all ${
                    isLight
                      ? "border-[#D4C3A3] bg-white text-[#1D4ED8]"
                      : "border-white/15 bg-black/50 text-cyan-200"
                  }`}
                >
                  {inviteUrl}
                </div>

                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => void handleCopy("link")}
                    style={{
                      backgroundColor: accent,
                      color: accentText,
                    }}
                    className="flex-1 cursor-pointer border-2 border-[#7F1D1D] py-2 text-base font-extrabold shadow-[0_3px_0_rgba(43,24,16,0.22)] hover:brightness-110 active:translate-y-0.5 sm:text-lg"
                  >
                    {copiedType === "link"
                      ? "✓ Đã Copy Link Mời!"
                      : "Copy Link Mời"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy("code")}
                    style={{
                      backgroundColor: panelBg,
                      borderColor: border,
                      color: textPrimary,
                    }}
                    className="cursor-pointer border-2 px-4 py-2 text-base font-bold hover:brightness-95"
                  >
                    {copiedType === "code" ? "✓ Đã Copy Mã" : "Copy Mã"}
                  </button>
                </div>
              </div>

              {/* Trạng thái 2 ghế P1 / P2 */}
              <div className="grid grid-cols-2 gap-3">
                {(["p1", "p2"] as const).map((pid) => {
                  const p = room.players[pid];
                  const isMe = myPlayerId === pid;
                  return (
                    <div
                      key={pid}
                      style={{
                        backgroundColor: p ? panelBg : surfaceMuted,
                        borderColor: p
                          ? isMe
                            ? accent
                            : "#157347"
                          : isLight
                            ? "#D4C3A3"
                            : "rgba(255,255,255,0.25)",
                      }}
                      className={`border-2 p-3 ${p ? "" : "border-dashed opacity-85"}`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold sm:text-sm">
                        <span className="uppercase">
                          {pid} {isMe ? "(Bạn)" : ""}
                        </span>
                        {p ? (
                          <span
                            className={
                              isLight ? "text-[#157347]" : "text-emerald-400"
                            }
                          >
                            ● Sẵn sàng
                          </span>
                        ) : (
                          <span
                            className={`animate-pulse ${
                              isLight ? "text-[#9E2A22]" : "text-amber-300"
                            }`}
                          >
                            ○ Đang chờ...
                          </span>
                        )}
                      </div>
                      <div className="mt-1 truncate text-lg font-extrabold sm:text-xl">
                        {p ? p.name : "Chờ bạn bè vào..."}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Nút tập trước (Chơi thử 1 mình / Local) & Rời phòng */}
              <div
                style={{
                  borderColor: isLight ? "#D4C3A3" : "rgba(255,255,255,0.15)",
                }}
                className="flex flex-col gap-2 border-t pt-3 sm:flex-row"
              >
                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  style={{
                    backgroundColor: surfaceMuted,
                    borderColor: border,
                    color: textPrimary,
                  }}
                  className="cursor-pointer border-2 px-4 py-2 text-base font-bold hover:brightness-95"
                >
                  Rời phòng
                </button>
                <button
                  type="button"
                  onClick={() => setPracticingWhileWaiting(true)}
                  className="flex-1 cursor-pointer border-2 border-[#0F5249] bg-[#16786B] px-4 py-2 text-base font-extrabold text-white shadow-[0_3px_0_rgba(43,24,16,0.22)] hover:brightness-110"
                >
                  Chơi thử 1 mình / Local (trong lúc chờ)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <CheatsheetModal
        open={showCheatsheet}
        onClose={() => setShowCheatsheet(false)}
        inMatch={false}
      />
    </main>
  );
}
