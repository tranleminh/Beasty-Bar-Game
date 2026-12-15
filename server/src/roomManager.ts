import {
  createGame,
  playTurn,
  type ActionPayload,
  type GameEvent,
  type GameState,
  type PlayerId,
  type RoomErrorCode,
  type RoomErrorPayload,
  type RoomPublicState,
  type RoomStatus,
} from "@game/shared";

export const ROOM_CODE_LENGTH = 4;
export const ROOM_TTL_MS = 30 * 60 * 1000; // 30 phút không hoạt động -> tự dọn RAM

// Bỏ các ký tự dễ đọc nhầm: 0/O, 1/I/L
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export interface RoomPlayer {
  playerId: PlayerId;
  socketId: string;
  name: string;
  connected: boolean;
  wantsRematch: boolean;
}

export interface Room {
  roomCode: string;
  status: RoomStatus;
  players: Partial<Record<PlayerId, RoomPlayer>>;
  gameState: GameState | null;
  lastStartingPlayer: PlayerId;
  createdAt: number;
  lastActivityAt: number;
}

export type ManagerResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: RoomErrorPayload };

function fail(code: RoomErrorCode, message: string): ManagerResult<never> {
  return { ok: false, error: { code, message } };
}

function sanitizePlayerName(raw: string): string {
  return raw.trim().slice(0, 20);
}

function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly socketToRoom = new Map<
    string,
    { roomCode: string; playerId: PlayerId }
  >();

  public getRoom(roomCode: string): Room | undefined {
    return this.rooms.get(normalizeRoomCode(roomCode));
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getSocketMembership(
    socketId: string,
  ): { roomCode: string; playerId: PlayerId } | undefined {
    return this.socketToRoom.get(socketId);
  }

  public toPublicState(room: Room): RoomPublicState {
    const players: RoomPublicState["players"] = {};
    (["p1", "p2"] as const).forEach((pid) => {
      const p = room.players[pid];
      if (p) {
        players[pid] = {
          playerId: p.playerId,
          name: p.name,
          connected: p.connected,
          wantsRematch: p.wantsRematch,
        };
      }
    });

    return {
      roomCode: room.roomCode,
      status: room.status,
      players,
      gameId: room.gameState?.gameId ?? null,
      turnNumber: room.gameState?.turnNumber ?? null,
      currentTurn: room.gameState?.currentTurn ?? null,
      createdAt: room.createdAt,
      lastActivityAt: room.lastActivityAt,
    };
  }

  public createRoom(
    socketId: string,
    rawPlayerName: string,
    now = Date.now(),
  ): ManagerResult<{ room: Room; playerId: PlayerId }> {
    const name = sanitizePlayerName(rawPlayerName);
    if (!name) {
      return fail(
        "INVALID_NAME",
        "Vui lòng nhập tên người chơi trước khi tạo phòng.",
      );
    }

    // Nếu socket đang ở phòng khác thì rời phòng cũ trước
    this.leaveRoom(socketId, now);

    const roomCode = this.generateUniqueCode();
    const player: RoomPlayer = {
      playerId: "p1",
      socketId,
      name,
      connected: true,
      wantsRematch: false,
    };

    const room: Room = {
      roomCode,
      status: "waiting",
      players: { p1: player },
      gameState: null,
      lastStartingPlayer: "p1",
      createdAt: now,
      lastActivityAt: now,
    };

    this.rooms.set(roomCode, room);
    this.socketToRoom.set(socketId, { roomCode, playerId: "p1" });

    return { ok: true, data: { room, playerId: "p1" } };
  }

  public joinRoom(
    socketId: string,
    rawRoomCode: string,
    rawPlayerName: string,
    now = Date.now(),
  ): ManagerResult<{
    room: Room;
    playerId: PlayerId;
    gameStarted: boolean;
    startingPlayer: PlayerId | null;
  }> {
    const name = sanitizePlayerName(rawPlayerName);
    if (!name) {
      return fail(
        "INVALID_NAME",
        "Vui lòng nhập tên người chơi trước khi vào phòng.",
      );
    }

    const roomCode = normalizeRoomCode(rawRoomCode);
    if (roomCode.length !== ROOM_CODE_LENGTH) {
      return fail(
        "INVALID_CODE",
        `Mã phòng phải gồm đúng ${ROOM_CODE_LENGTH} ký tự (VD: TET8).`,
      );
    }

    const room = this.rooms.get(roomCode);
    if (!room) {
      return fail(
        "ROOM_NOT_FOUND",
        `Không tìm thấy phòng "${roomCode}". Hãy kiểm tra lại mã phòng.`,
      );
    }

    // Nếu socket đang ở phòng khác thì rời phòng cũ trước (tránh rời chính phòng sắp vào nếu bấm đúp)
    const existing = this.socketToRoom.get(socketId);
    if (existing && existing.roomCode === roomCode) {
      room.lastActivityAt = now;
      return {
        ok: true,
        data: {
          room,
          playerId: existing.playerId,
          gameStarted: false,
          startingPlayer: room.gameState?.currentTurn ?? null,
        },
      };
    }
    if (existing) {
      this.leaveRoom(socketId, now);
    }

    // Kiểm tra phòng đã đủ 2 người chưa
    if (room.players.p1 && room.players.p2) {
      return fail("ROOM_FULL", `Phòng "${roomCode}" đã đủ 2 người chơi.`);
    }

    const assignedId: PlayerId = room.players.p1 ? "p2" : "p1";
    room.players[assignedId] = {
      playerId: assignedId,
      socketId,
      name,
      connected: true,
      wantsRematch: false,
    };
    room.lastActivityAt = now;
    this.socketToRoom.set(socketId, { roomCode, playerId: assignedId });

    // Đủ 2 người -> tự động khởi tạo ván đấu mới
    let gameStarted = false;
    let startingPlayer: PlayerId | null = null;

    if (room.players.p1 && room.players.p2) {
      startingPlayer = "p1";
      room.lastStartingPlayer = startingPlayer;
      room.gameState = createGame({
        gameId: `${roomCode}_${now}`,
        player1Name: room.players.p1.name,
        player2Name: room.players.p2.name,
        startingPlayer,
      });
      room.status = "playing";
      room.players.p1.wantsRematch = false;
      room.players.p2.wantsRematch = false;
      gameStarted = true;
    }

    return {
      ok: true,
      data: { room, playerId: assignedId, gameStarted, startingPlayer },
    };
  }

  public playCard(
    socketId: string,
    rawRoomCode: string,
    cardId: string,
    action?: ActionPayload,
    now = Date.now(),
  ): ManagerResult<{
    room: Room;
    events: GameEvent[];
    nextState: GameState;
  }> {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) {
      return fail("NOT_IN_ROOM", "Bạn hiện không ở trong phòng chơi nào.");
    }

    if (rawRoomCode && normalizeRoomCode(rawRoomCode) !== membership.roomCode) {
      return fail(
        "NOT_IN_ROOM",
        "Mã phòng không khớp với phòng hiện tại của bạn.",
      );
    }

    const room = this.rooms.get(membership.roomCode);
    if (!room) {
      this.socketToRoom.delete(socketId);
      return fail("ROOM_NOT_FOUND", "Phòng chơi không còn tồn tại.");
    }

    if (room.status !== "playing" || !room.gameState) {
      return fail("INVALID_STATE", "Ván đấu chưa bắt đầu hoặc đã kết thúc.");
    }

    // Chặn tuyệt đối trường hợp gửi nước đi khi không phải lượt mình
    if (room.gameState.currentTurn !== membership.playerId) {
      return fail(
        "NOT_YOUR_TURN",
        "Chưa tới lượt của bạn — vui lòng chờ đối thủ đánh bài.",
      );
    }

    if (!cardId || typeof cardId !== "string") {
      return fail("INVALID_MOVE", "Thiếu thông tin lá bài muốn đánh.");
    }

    try {
      const { nextState, events } = playTurn(room.gameState, {
        playerId: membership.playerId,
        cardId,
        action,
      });

      room.gameState = nextState;
      room.lastActivityAt = now;
      if (nextState.status === "finished") {
        room.status = "finished";
      }

      return {
        ok: true,
        data: { room, events, nextState },
      };
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Nước đi không hợp lệ theo luật chơi.";
      return fail("INVALID_MOVE", message);
    }
  }

  public requestRematch(
    socketId: string,
    rawRoomCode?: string,
    now = Date.now(),
  ): ManagerResult<{
    room: Room;
    restarted: boolean;
    startingPlayer: PlayerId | null;
    votes: Record<PlayerId, boolean>;
  }> {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) {
      return fail("NOT_IN_ROOM", "Bạn hiện không ở trong phòng chơi nào.");
    }

    if (rawRoomCode && normalizeRoomCode(rawRoomCode) !== membership.roomCode) {
      return fail(
        "NOT_IN_ROOM",
        "Mã phòng không khớp với phòng hiện tại của bạn.",
      );
    }

    const room = this.rooms.get(membership.roomCode);
    if (!room) {
      this.socketToRoom.delete(socketId);
      return fail("ROOM_NOT_FOUND", "Phòng chơi không còn tồn tại.");
    }

    if (!room.players.p1 || !room.players.p2) {
      return fail(
        "INVALID_STATE",
        "Cần đủ 2 người chơi trong phòng mới có thể đấu lại.",
      );
    }

    if (!room.players.p1.connected || !room.players.p2.connected) {
      return fail(
        "INVALID_STATE",
        "Đối thủ đang mất kết nối, chưa thể bắt đầu ván mới.",
      );
    }

    const currentPlayer = room.players[membership.playerId];
    if (!currentPlayer) {
      return fail(
        "NOT_IN_ROOM",
        "Không tìm thấy thông tin người chơi trong phòng.",
      );
    }

    currentPlayer.wantsRematch = true;
    room.lastActivityAt = now;

    const votes: Record<PlayerId, boolean> = {
      p1: room.players.p1.wantsRematch,
      p2: room.players.p2.wantsRematch,
    };

    // Cả 2 đều đồng ý -> đổi người đi trước & chia bài ván mới
    if (votes.p1 && votes.p2) {
      const nextStarter: PlayerId =
        room.lastStartingPlayer === "p1" ? "p2" : "p1";
      room.lastStartingPlayer = nextStarter;
      room.gameState = createGame({
        gameId: `${room.roomCode}_${now}`,
        player1Name: room.players.p1.name,
        player2Name: room.players.p2.name,
        startingPlayer: nextStarter,
      });
      room.status = "playing";
      room.players.p1.wantsRematch = false;
      room.players.p2.wantsRematch = false;

      return {
        ok: true,
        data: {
          room,
          restarted: true,
          startingPlayer: nextStarter,
          votes: { p1: false, p2: false },
        },
      };
    }

    return {
      ok: true,
      data: {
        room,
        restarted: false,
        startingPlayer: null,
        votes,
      },
    };
  }

  public leaveRoom(
    socketId: string,
    now = Date.now(),
  ): { room: Room; roomCode: string } | null {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) return null;

    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(membership.roomCode);
    if (!room) return null;

    const player = room.players[membership.playerId];
    if (player) {
      if (room.status === "waiting") {
        // Phòng chưa bắt đầu: giải phóng hẳn chỗ để người khác có thể vào (hoặc chờ dọn sau 30 phút nếu trống)
        delete room.players[membership.playerId];
      } else {
        // Phòng đang/đã chơi: đánh dấu mất kết nối (giữ chỗ cho cơ chế reconnect ở Ticket 4.3)
        player.connected = false;
        player.wantsRematch = false;
      }
    }

    room.lastActivityAt = now;
    return { room, roomCode: membership.roomCode };
  }

  public handleDisconnect(
    socketId: string,
    now = Date.now(),
  ): { room: Room; roomCode: string } | null {
    return this.leaveRoom(socketId, now);
  }

  /**
   * Dọn dẹp mọi phòng trống hoặc không có hoạt động quá 30 phút (mặc định ROOM_TTL_MS).
   */
  public cleanupInactiveRooms(now = Date.now(), ttlMs = ROOM_TTL_MS): string[] {
    const removedCodes: string[] = [];

    for (const [code, room] of this.rooms.entries()) {
      const inactiveDuration = now - room.lastActivityAt;
      const hasConnectedPlayer = Boolean(
        room.players.p1?.connected || room.players.p2?.connected,
      );

      // Xóa nếu phòng trống/không còn ai kết nối quá TTL, hoặc bất kỳ phòng nào đứng yên quá TTL
      if (
        inactiveDuration >= ttlMs ||
        (!hasConnectedPlayer && inactiveDuration >= ttlMs)
      ) {
        this.rooms.delete(code);
        removedCodes.push(code);

        // Xóa sạch tham chiếu socket nếu còn sót
        for (const [sid, info] of this.socketToRoom.entries()) {
          if (info.roomCode === code) {
            this.socketToRoom.delete(sid);
          }
        }
      }
    }

    return removedCodes;
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 200; attempt++) {
      let code = "";
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        const idx = Math.floor(Math.random() * CODE_ALPHABET.length);
        code += CODE_ALPHABET[idx];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error("Không thể sinh mã phòng duy nhất (bộ nhớ phòng quá đầy).");
  }
}
