import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import {
  ALL_PLAYER_IDS,
  GAME_TITLE,
  GAME_VERSION,
  sanitizeStateForPlayer,
  type CreateRoomPayload,
  type GameStartedPayload,
  type JoinRoomPayload,
  type LeaveRoomPayload,
  type PingPayload,
  type PlayCardEventPayload,
  type PlayerId,
  type PongPayload,
  type ReconnectRoomPayload,
  type RematchPayload,
  type RematchUpdatedPayload,
  type RoomJoinedPayload,
  type RoomReconnectedPayload,
  type RoomUpdatedPayload,
  type StartGamePayload,
  type TurnResolvedPayload,
} from "@game/shared";
import { ROOM_TTL_MS, RoomManager, type Room } from "./roomManager";

const PORT = Number(process.env.PORT) || 3001;

function normalizeOrigin(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function getAllowedOrigins(): string[] {
  const raw = process.env.CORS_ORIGIN || process.env.CLIENT_URL || "";
  const parsed = raw
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);

  if (parsed.length > 0) {
    return parsed;
  }

  // Ở môi trường dev local mới mặc định cho phép Vite dev server
  if (process.env.NODE_ENV !== "production") {
    return ["http://localhost:5173", "http://127.0.0.1:5173"];
  }

  return [];
}

const allowedOrigins = getAllowedOrigins();

if (process.env.NODE_ENV === "production" && allowedOrigins.length === 0) {
  console.warn(
    "[CORS] CẢNH BÁO: Chưa cấu hình CORS_ORIGIN trên môi trường production — mọi trình duyệt sẽ bị chặn.",
  );
}

const corsOriginValidator = (
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
) => {
  // Cho phép request server-to-server / Render health check không gửi header Origin
  if (!origin) {
    callback(null, true);
    return;
  }

  const normalized = normalizeOrigin(origin);
  if (allowedOrigins.includes(normalized)) {
    callback(null, true);
    return;
  }

  console.warn(`[CORS] Đã chặn truy cập từ origin không hợp lệ: ${origin}`);
  callback(new Error(`Origin ${origin} không được phép truy cập.`));
};

const corsOptions: cors.CorsOptions = {
  origin: corsOriginValidator,
  methods: ["GET", "POST"],
  credentials: true,
};

const app = express();
app.use(cors(corsOptions));

const roomManager = new RoomManager();

function emitPerPlayer<T>(
  room: Room,
  eventName: string,
  buildPayload: (playerId: PlayerId) => T,
): void {
  for (const pid of ALL_PLAYER_IDS) {
    const player = room.players[pid];
    if (player && player.connected) {
      io.to(player.socketId).emit(eventName, buildPayload(pid));
    }
  }
}

function emitGameStartedToRoom(room: Room, isRematch = false): void {
  if (!room.gameState) return;
  const currentGameState = room.gameState;
  const publicRoom = roomManager.toPublicState(room);
  const startingPlayer = currentGameState.currentTurn;

  emitPerPlayer<GameStartedPayload>(room, "game_started", (pid) => ({
    roomCode: room.roomCode,
    gameId: currentGameState.gameId,
    startingPlayer,
    room: publicRoom,
    sanitizedState: sanitizeStateForPlayer(currentGameState, pid),
    isRematch,
  }));
}

// Quét dọn phòng trống / không hoạt động quá 30 phút mỗi 5 phút
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const cleanupTimer = setInterval(() => {
  const removed = roomManager.cleanupInactiveRooms(Date.now(), ROOM_TTL_MS);
  if (removed.length > 0) {
    console.log(
      `[RoomManager] Đã dọn ${removed.length} phòng không hoạt động: ${removed.join(", ")}`,
    );
  }
}, CLEANUP_INTERVAL_MS);
cleanupTimer.unref();

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    game: GAME_TITLE,
    version: GAME_VERSION,
    activeRooms: roomManager.getRoomCount(),
    time: new Date().toISOString(),
  });
});

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: corsOptions,
});

io.on("connection", (socket) => {
  console.log(`[SERVER] Client connected: ${socket.id}`);

  socket.on("ping_server", (payload?: PingPayload) => {
    const response: PongPayload = {
      message: "Pong từ Thiên Đình!",
      clientSentAt: payload?.clientSentAt ?? Date.now(),
      serverTime: new Date().toISOString(),
    };
    socket.emit("pong_server", response);
  });

  socket.on("create_room", (payload: CreateRoomPayload) => {
    const res = roomManager.createRoom(socket.id, payload?.playerName ?? "");
    if (!res.ok) {
      socket.emit("room_error", res.error);
      return;
    }

    const { room, playerId, playerToken } = res.data;
    socket.join(room.roomCode);

    const joinedPayload: RoomJoinedPayload = {
      roomCode: room.roomCode,
      playerId,
      playerToken,
      room: roomManager.toPublicState(room),
    };
    socket.emit("room_created", joinedPayload);
    socket.emit("room_joined", joinedPayload);
    console.log(`[Room ${room.roomCode}] ${room.players.p1?.name} đã tạo phòng`);
  });

  socket.on("join_room", (payload: JoinRoomPayload) => {
    const res = roomManager.joinRoom(
      socket.id,
      payload?.roomCode ?? "",
      payload?.playerName ?? "",
    );
    if (!res.ok) {
      socket.emit("room_error", res.error);
      return;
    }

    const { room, playerId, playerToken } = res.data;
    socket.join(room.roomCode);

    const publicRoom = roomManager.toPublicState(room);
    const joinedPayload: RoomJoinedPayload = {
      roomCode: room.roomCode,
      playerId,
      playerToken,
      room: publicRoom,
    };
    socket.emit("room_joined", joinedPayload);

    const updatedPayload: RoomUpdatedPayload = { room: publicRoom };
    io.to(room.roomCode).emit("room_updated", updatedPayload);
    console.log(
      `[Room ${room.roomCode}] ${room.players[playerId]?.name} (${playerId}) đã vào phòng chờ`,
    );
  });

  socket.on("start_game", (_payload?: StartGamePayload) => {
    const res = roomManager.startGame(socket.id);
    if (!res.ok) {
      socket.emit("room_error", res.error);
      return;
    }

    const { room, playerOrder } = res.data;
    const publicRoom = roomManager.toPublicState(room);
    io.to(room.roomCode).emit("room_updated", {
      room: publicRoom,
    } satisfies RoomUpdatedPayload);

    emitGameStartedToRoom(room, false);

    console.log(
      `[Room ${room.roomCode}] Chủ phòng (${room.hostId}) đã bắt đầu trận đấu ${playerOrder.length} người: ${playerOrder.join(", ")}`,
    );
  });

  socket.on("reconnect_room", (payload: ReconnectRoomPayload) => {
    const res = roomManager.reconnectRoom(
      socket.id,
      payload?.roomCode ?? "",
      payload?.playerToken ?? "",
    );

    if (!res.ok) {
      socket.emit("reconnect_failed", res.error);
      return;
    }

    const { room, playerId, playerToken, oldSocketId } = res.data;

    // Tách socket cũ ra khỏi room nếu chưa kịp disconnect
    if (oldSocketId && oldSocketId !== socket.id) {
      io.sockets.sockets.get(oldSocketId)?.leave(room.roomCode);
    }

    socket.join(room.roomCode);

    const publicRoom = roomManager.toPublicState(room);
    const reconnectedPayload: RoomReconnectedPayload = {
      roomCode: room.roomCode,
      playerId,
      playerToken,
      room: publicRoom,
      sanitizedState: room.gameState
        ? sanitizeStateForPlayer(room.gameState, playerId)
        : null,
    };

    // Chỉ gửi riêng cho người vừa kết nối lại (chứa bài trên tay & token của họ)
    socket.emit("room_reconnected", reconnectedPayload);

    // Thông báo cho cả phòng để bên kia ẩn biểu ngữ "Đối thủ đang kết nối lại..."
    io.to(room.roomCode).emit("room_updated", {
      room: publicRoom,
    } satisfies RoomUpdatedPayload);

    console.log(
      `[Room ${room.roomCode}] ${room.players[playerId]?.name} (${playerId}) đã kết nối lại thành công`,
    );
  });

  socket.on("play_card", (payload: PlayCardEventPayload) => {
    const res = roomManager.playCard(
      socket.id,
      payload?.roomCode ?? "",
      payload?.cardId ?? "",
      payload?.action,
    );

    if (!res.ok) {
      socket.emit("room_error", res.error);
      return;
    }

    const { room, events, nextState } = res.data;
    const publicRoom = roomManager.toPublicState(room);

    io.to(room.roomCode).emit("room_updated", {
      room: publicRoom,
    } satisfies RoomUpdatedPayload);

    // Phát đồng thời turn_resolved kèm sanitizedState RIÊNG cho từng người chơi
    emitPerPlayer<TurnResolvedPayload>(room, "turn_resolved", (pid) => ({
      roomCode: room.roomCode,
      events,
      sanitizedState: sanitizeStateForPlayer(nextState, pid),
    }));
  });

  socket.on("rematch", (payload: RematchPayload) => {
    const res = roomManager.requestRematch(socket.id, payload?.roomCode);
    if (!res.ok) {
      socket.emit("room_error", res.error);
      return;
    }

    const { room, restarted, startingPlayer, votes } = res.data;
    const publicRoom = roomManager.toPublicState(room);

    const votePayload: RematchUpdatedPayload = {
      roomCode: room.roomCode,
      votes,
    };
    io.to(room.roomCode).emit("rematch_updated", votePayload);
    io.to(room.roomCode).emit("room_updated", {
      room: publicRoom,
    } satisfies RoomUpdatedPayload);

    if (restarted && room.gameState && startingPlayer) {
      emitGameStartedToRoom(room, true);
      console.log(
        `[Room ${room.roomCode}] Đồng thuận đấu lại -> Ván mới ${room.gameState.gameId} (${room.gameState.playerOrder.join(", ")})`,
      );
    }
  });

  socket.on("leave_room", (_payload?: LeaveRoomPayload) => {
    const left = roomManager.leaveRoom(socket.id);
    if (!left) return;

    socket.leave(left.roomCode);
    io.to(left.roomCode).emit("room_updated", {
      room: roomManager.toPublicState(left.room),
    } satisfies RoomUpdatedPayload);
    console.log(`[Room ${left.roomCode}] Socket ${socket.id} đã rời phòng`);
  });

  socket.on("disconnect", () => {
    console.log(`[SERVER] Client disconnected: ${socket.id}`);
    const left = roomManager.handleDisconnect(socket.id);
    if (!left) return;

    io.to(left.roomCode).emit("room_updated", {
      room: roomManager.toPublicState(left.room),
    } satisfies RoomUpdatedPayload);
    console.log(`[Room ${left.roomCode}] Socket ${socket.id} mất kết nối`);
  });
});

httpServer.listen(PORT, () => {
  console.log(
    `[Server] Đang chạy tại cổng ${PORT} | NODE_ENV=${process.env.NODE_ENV ?? "development"} | CORS_ORIGIN=${allowedOrigins.join(", ") || "(chưa đặt)"}`,
  );
});
