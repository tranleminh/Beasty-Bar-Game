import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import {
  GAME_TITLE,
  GAME_VERSION,
  type PingPayload,
  type PongPayload,
} from "@game/shared";

const PORT = Number(process.env.PORT) || 3001;

const app = express();
app.use(cors());

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    game: GAME_TITLE,
    version: GAME_VERSION,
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

  socket.on("disconnect", () => {
    console.log(`[SERVER] Client disconnected: ${socket.id}`);
  });
});

httpServer.listen(PORT, () => {
  console.log(
    `[SERVER] ${GAME_TITLE} v${GAME_VERSION} listening on port ${PORT}`,
  );
});
