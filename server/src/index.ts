import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import {
  GAME_TITLE,
  GAME_VERSION,
  type CreateRoomPayload,
  type GameStartedPayload,
  type JoinRoomPayload,
  type LeaveRoomPayload,
  type PingPayload,
  type PongPayload,
  type RematchPayload,
  type RematchUpdatedPayload,
  type RoomJoinedPayload,
  type RoomUpdatedPayload,
} from "@game/shared";
import { ROOM_TTL_MS, RoomManager } from "./roomManager";

const PORT = Number(process.env.PORT) || 3001;

const app = express();
app.use(cors());

const roomManager = new RoomManager();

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
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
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

    const { room, playerId } = res.data;
    socket.join(room.roomCode);

    const joinedPayload: RoomJoinedPayload = {
      roomCode: room.roomCode,
      playerId,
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

    const { room, playerId, gameStarted, startingPlayer } = res.data;
    socket.join(room.roomCode);

    const publicRoom = roomManager.toPublicState(room);
    const joinedPayload: RoomJoinedPayload = {
      roomCode: room.roomCode,
      playerId,
      room: publicRoom,
    };
    socket.emit("room_joined", joinedPayload);

    const updatedPayload: RoomUpdatedPayload = { room: publicRoom };
    io.to(room.roomCode).emit("room_updated", updatedPayload);

    if (gameStarted && room.gameState && startingPlayer) {
      const startedPayload: GameStartedPayload = {
        roomCode: room.roomCode,
        gameId: room.gameState.gameId,
        startingPlayer,
        room: publicRoom,
        isRematch: false,
      };
      io.to(room.roomCode).emit("game_started", startedPayload);
      console.log(
        `[Room ${room.roomCode}] Đủ 2 người (${room.players.p1?.name} vs ${room.players.p2?.name}) -> Bắt đầu ván ${room.gameState.gameId}`,
      );
    }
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
      const startedPayload: GameStartedPayload = {
        roomCode: room.roomCode,
        gameId: room.gameState.gameId,
        startingPlayer,
        room: publicRoom,
        isRematch: true,
      };
      io.to(room.roomCode).emit("game_started", startedPayload);
      console.log(
        `[Room ${room.roomCode}] 2/2 đồng ý đấu lại -> Ván mới ${room.gameState.gameId}`,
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
    `[SERVER] ${GAME_TITLE} v${GAME_VERSION} listening on port ${PORT}`,
  );
});
