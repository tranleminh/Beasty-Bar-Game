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
  RoomUpdatedPayload,
  SanitizedGameState,
  TurnResolvedPayload,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import { GameBoardPage, type OnlineTurnPacket } from "./GameBoardPage";

const SERVER_URL = import.meta.env.VITE_SERVER_URL || "http://localhost:3001";

export function OnlineLobbyPage({ onBack }: { onBack?: () => void }) {
  const { theme } = useTheme();
  const socketRef = useRef<Socket | null>(null);

  const [connected, setConnected] = useState(false);
  const [playerName, setPlayerName] = useState(() => {
    const suffix = Math.floor(10 + Math.random() * 89);
    return `Khách ${suffix}`;
  });
  const [joinCode, setJoinCode] = useState("");
  const [myPlayerId, setMyPlayerId] = useState<PlayerId | null>(null);
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [error, setError] = useState<RoomErrorPayload | null>(null);
  const [statusLog, setStatusLog] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sanitizedState, setSanitizedState] =
    useState<SanitizedGameState | null>(null);
  const [lastTurn, setLastTurn] = useState<OnlineTurnPacket | null>(null);
  const turnSeqRef = useRef(0);

  useEffect(() => {
    const socket = io(SERVER_URL, {
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__BEASTY_SOCKET__ = socket;
    }

    socket.on("connect", () => {
      setConnected(true);
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    socket.on("room_joined", (payload: RoomJoinedPayload) => {
      setError(null);
      setMyPlayerId(payload.playerId);
      setRoom(payload.room);
      setStatusLog(
        `Đã vào phòng ${payload.roomCode} với vai trò ${payload.playerId.toUpperCase()}.`,
      );
    });

    socket.on("room_updated", (payload: RoomUpdatedPayload) => {
      setRoom(payload.room);
    });

    socket.on("game_started", (payload: GameStartedPayload) => {
      setError(null);
      setRoom(payload.room);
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

    socket.on("rematch_updated", (payload: RematchUpdatedPayload) => {
      const count = Number(payload.votes.p1) + Number(payload.votes.p2);
      if (count === 1) {
        setStatusLog("Đã có 1/2 người bấm Đấu lại — đang chờ người còn lại...");
      }
    });

    socket.on("room_error", (err: RoomErrorPayload) => {
      setError(err);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleCreateRoom = () => {
    if (!socketRef.current || !connected) return;
    setError(null);
    socketRef.current.emit("create_room", { playerName });
  };

  const handleJoinRoom = () => {
    if (!socketRef.current || !connected) return;
    setError(null);
    socketRef.current.emit("join_room", {
      roomCode: joinCode,
      playerName,
    });
  };

  const handleRematch = () => {
    if (!socketRef.current || !connected || !room) return;
    setError(null);
    socketRef.current.emit("rematch", { roomCode: room.roomCode });
  };

  const handleLeaveRoom = () => {
    if (!socketRef.current || !room) return;
    socketRef.current.emit("leave_room", { roomCode: room.roomCode });
    setRoom(null);
    setMyPlayerId(null);
    setSanitizedState(null);
    setLastTurn(null);
    setError(null);
    setStatusLog("Đã rời phòng.");
  };

  const handlePlayCard = (cardId: string, action?: ActionPayload) => {
    if (!socketRef.current || !connected || !room) return;
    socketRef.current.emit("play_card", {
      roomCode: room.roomCode,
      cardId,
      action,
    });
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Trình duyệt không cấp quyền clipboard
    }
  };

  const bg = theme?.palette.boardBg ?? "#450a0a";
  const panelBg = theme?.palette.panelBg ?? "#290707";
  const border = theme?.palette.boardBorder ?? "#fbbf24";
  const accent = theme?.palette.accent ?? "#f59e0b";
  const textPrimary = theme?.palette.textPrimary ?? "#fef3c7";

  const myPlayer = room && myPlayerId ? room.players[myPlayerId] : null;
  const rematchVotes =
    Number(Boolean(room?.players.p1?.wantsRematch)) +
    Number(Boolean(room?.players.p2?.wantsRematch));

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
          serverError: error ? `[${error.code}] ${error.message}` : null,
          onClearError: () => setError(null),
          onPlayCard: handlePlayCard,
          onRematch: handleRematch,
          onLeaveRoom: handleLeaveRoom,
        }}
      />
    );
  }

  return (
    <main
      style={{ backgroundColor: bg, color: textPrimary }}
      className="flex min-h-dvh flex-col items-center justify-center p-4"
    >
      <div
        style={{ backgroundColor: panelBg, borderColor: border }}
        className="w-full max-w-lg border-4 p-5 shadow-[6px_6px_0_0_#000]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/20 pb-3">
          <div>
            <h1 style={{ color: accent }} className="text-3xl leading-none">
              Phòng Chơi Online (Ticket 4.1)
            </h1>
            <p className="mt-1 text-base opacity-80">
              Server:{" "}
              <span
                className={connected ? "text-emerald-400" : "text-orange-300"}
              >
                {connected ? "Đã kết nối" : "Đang kết nối..."}
              </span>{" "}
              ({SERVER_URL})
            </p>
          </div>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="cursor-pointer border-2 border-white/35 bg-black/40 px-3 py-1 text-lg hover:bg-white/10"
            >
              ← Quay lại
            </button>
          )}
        </div>

        {/* Thông báo lỗi rõ ràng (sai mã / phòng đủ 2 người / thiếu tên) */}
        {error && (
          <div className="mt-4 border-2 border-rose-400 bg-rose-950/85 p-3 text-lg text-rose-200">
            <strong>[{error.code}]</strong> {error.message}
          </div>
        )}

        {/* Nhật ký trạng thái */}
        {statusLog && (
          <div className="mt-3 border border-amber-400/50 bg-black/45 px-3 py-2 text-base text-amber-200">
            {statusLog}
          </div>
        )}

        {/* Chưa vào phòng: Form Tạo phòng & Nhập mã */}
        {!room ? (
          <div className="mt-5 space-y-5">
            <div>
              <label className="block text-lg text-amber-200">
                Tên người chơi của bạn
              </label>
              <input
                type="text"
                maxLength={20}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Nhập tên (VD: Minh)"
                className="mt-1 w-full border-2 border-amber-400/70 bg-black/55 px-3 py-2 text-xl text-white outline-none focus:border-amber-300"
              />
            </div>

            <button
              type="button"
              disabled={!connected}
              onClick={handleCreateRoom}
              style={{ backgroundColor: accent, color: "#000" }}
              className="w-full cursor-pointer border-2 border-black py-2 text-2xl font-bold shadow-[4px_4px_0_0_#000] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              + Tạo Phòng Mới
            </button>

            <div className="flex items-center gap-3 opacity-60">
              <div className="h-px flex-1 bg-white/30" />
              <span>HOẶC NHẬP MÃ PHÒNG</span>
              <div className="h-px flex-1 bg-white/30" />
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={4}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleJoinRoom();
                }}
                placeholder="VD: TET8"
                className="w-36 border-2 border-cyan-400/70 bg-black/55 px-3 py-2 text-center text-2xl tracking-widest uppercase text-white outline-none focus:border-cyan-300"
              />
              <button
                type="button"
                disabled={!connected}
                onClick={handleJoinRoom}
                className="flex-1 cursor-pointer border-2 border-cyan-300 bg-cyan-700 py-2 text-2xl font-bold text-white shadow-[4px_4px_0_0_#000] hover:bg-cyan-600 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Vào Phòng
              </button>
            </div>
          </div>
        ) : (
          /* Đã ở trong phòng */
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between border-2 border-amber-400 bg-black/50 p-3">
              <div>
                <div className="text-sm opacity-75">MÃ PHÒNG</div>
                <div
                  style={{ color: accent }}
                  className="text-4xl leading-none font-bold tracking-[0.2em]"
                >
                  {room.roomCode}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="cursor-pointer border border-amber-300/70 bg-black/60 px-3 py-1 text-lg hover:bg-white/10"
                >
                  {copied ? "Đã copy!" : "Copy mã"}
                </button>
                <span
                  className={`border px-2.5 py-1 text-base font-bold uppercase ${
                    room.status === "playing"
                      ? "border-emerald-400 bg-emerald-950 text-emerald-300"
                      : "border-amber-400 bg-amber-950 text-amber-200"
                  }`}
                >
                  {room.status === "waiting" ? "Đang chờ..." : "Đang đấu"}
                </span>
              </div>
            </div>

            {/* Danh sách 2 ghế P1 / P2 */}
            <div className="grid grid-cols-2 gap-3">
              {(["p1", "p2"] as const).map((pid) => {
                const p = room.players[pid];
                const isMe = myPlayerId === pid;
                return (
                  <div
                    key={pid}
                    className={`border-2 p-3 ${
                      p
                        ? isMe
                          ? "border-amber-300 bg-black/55"
                          : "border-white/35 bg-black/40"
                        : "border-dashed border-white/25 bg-black/25 opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-bold uppercase">
                        {pid} {isMe ? "(Bạn)" : ""}
                      </span>
                      {p && (
                        <span
                          className={
                            p.connected ? "text-emerald-400" : "text-rose-400"
                          }
                        >
                          {p.connected ? "● Online" : "○ Mất mạng"}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 truncate text-2xl font-bold">
                      {p ? p.name : "Chờ người chơi..."}
                    </div>
                    {p?.wantsRematch && (
                      <div className="mt-1 text-sm text-cyan-300">
                        ✓ Đã bấm Đấu lại
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Thông tin ván đấu khi đủ 2 người */}
            {room.status === "playing" && (
              <div className="border-2 border-emerald-400/70 bg-emerald-950/40 p-3 text-lg">
                <div>
                  Mã ván đấu (Game ID):{" "}
                  <strong className="text-emerald-300">{room.gameId}</strong>
                </div>
                <div>
                  Lượt hiện tại: <strong>Lượt {room.turnNumber}</strong> — Tới{" "}
                  <strong className="text-amber-300">
                    {room.currentTurn?.toUpperCase()}
                  </strong>
                </div>
                <div className="mt-1 text-sm opacity-80">
                  (Bàn chơi đồng bộ nước đi sẽ được gắn vào đây ở Ticket 4.2)
                </div>
              </div>
            )}

            {/* Nút hành động trong phòng */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="cursor-pointer border-2 border-white/35 bg-black/50 px-4 py-1.5 text-lg hover:bg-white/10"
              >
                Rời phòng
              </button>

              {room.status !== "waiting" && (
                <button
                  type="button"
                  disabled={Boolean(myPlayer?.wantsRematch)}
                  onClick={handleRematch}
                  className="flex-1 cursor-pointer border-2 border-cyan-300 bg-cyan-700 px-4 py-1.5 text-xl font-bold text-white shadow-[3px_3px_0_0_#000] hover:bg-cyan-600 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {myPlayer?.wantsRematch
                    ? `Đang chờ đối thủ (${rematchVotes}/2)...`
                    : `Đấu lại / Rematch (${rematchVotes}/2)`}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
