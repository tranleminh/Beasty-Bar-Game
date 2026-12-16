import {
  ALL_PLAYER_IDS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  createInitialState,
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
import { randomUUID } from "node:crypto";

export const ROOM_CODE_LENGTH = 4;
export const ROOM_TTL_MS = 30 * 60 * 1000; // 30 phút không hoạt động -> dọn RAM
export const RECONNECT_GRACE_MS = 60 * 1000; // 60 giây giữ chỗ khi rớt mạng / F5
// Bỏ các ký tự dễ đọc nhầm: 0/O, 1/I/L
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export interface RoomPlayer {
  playerId: PlayerId;
  socketId: string;
  playerToken: string;
  name: string;
  connected: boolean;
  wantsRematch: boolean;
  disconnectedAt: number | null;
}

export interface Room {
  roomCode: string;
  status: RoomStatus;
  hostId: PlayerId;
  startingPlayerIndex: number;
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
    for (const pid of ALL_PLAYER_IDS) {
      const p = room.players[pid];
      if (p) {
        players[pid] = {
          playerId: p.playerId,
          name: p.name,
          connected: p.connected,
          wantsRematch: p.wantsRematch,
          disconnectedAt: p.disconnectedAt,
        };
      }
    }

    return {
      roomCode: room.roomCode,
      status: room.status,
      hostId: room.hostId,
      maxPlayers: MAX_PLAYERS,
      players,
      gameId: room.gameState?.gameId ?? null,
      turnNumber: room.gameState?.turnNumber ?? null,
      currentTurn: room.gameState?.currentTurn ?? null,
      createdAt: room.createdAt,
      lastActivityAt: room.lastActivityAt,
    };
  }

  private pruneExpiredWaitingPlayers(room: Room, now: number): void {
    if (room.status !== "waiting") return;
    for (const pid of ALL_PLAYER_IDS) {
      const p = room.players[pid];
      if (
        p &&
        !p.connected &&
        p.disconnectedAt !== null &&
        now - p.disconnectedAt > RECONNECT_GRACE_MS
      ) {
        delete room.players[pid];
      }
    }
    this.ensureValidHost(room);
  }

  private ensureValidHost(room: Room): void {
    const currentHost = room.players[room.hostId];
    if (currentHost && currentHost.connected) return;

    const nextOnline = ALL_PLAYER_IDS.find((pid) => room.players[pid]?.connected);
    const nextAny = ALL_PLAYER_IDS.find((pid) => Boolean(room.players[pid]));
    if (nextOnline) {
      room.hostId = nextOnline;
    } else if (nextAny) {
      room.hostId = nextAny;
    }
  }

  public createRoom(
    socketId: string,
    rawPlayerName: string,
    now = Date.now(),
  ): ManagerResult<{ room: Room; playerId: PlayerId; playerToken: string }> {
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
    const playerToken = randomUUID();
    const player: RoomPlayer = {
      playerId: "p1",
      socketId,
      playerToken,
      name,
      connected: true,
      wantsRematch: false,
      disconnectedAt: null,
    };

    const room: Room = {
      roomCode,
      status: "waiting",
      hostId: "p1",
      startingPlayerIndex: 0,
      players: { p1: player },
      gameState: null,
      lastStartingPlayer: "p1",
      createdAt: now,
      lastActivityAt: now,
    };

    this.rooms.set(roomCode, room);
    this.socketToRoom.set(socketId, { roomCode, playerId: "p1" });

    return { ok: true, data: { room, playerId: "p1", playerToken } };
  }

  public joinRoom(
    socketId: string,
    rawRoomCode: string,
    rawPlayerName: string,
    now = Date.now(),
  ): ManagerResult<{
    room: Room;
    playerId: PlayerId;
    playerToken: string;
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
          playerToken: room.players[existing.playerId]?.playerToken ?? "",
          gameStarted: false,
          startingPlayer: room.gameState?.currentTurn ?? null,
        },
      };
    }
    if (existing) {
      this.leaveRoom(socketId, now);
    }

    // Giải phóng ghế trống nếu người ở phòng chờ đã mất mạng quá 60 giây
    this.pruneExpiredWaitingPlayers(room, now);

    const occupiedCount = ALL_PLAYER_IDS.filter((pid) =>
      Boolean(room.players[pid]),
    ).length;
    if (occupiedCount >= MAX_PLAYERS) {
      return fail(
        "ROOM_FULL",
        `Phòng "${roomCode}" đã đủ tối đa ${MAX_PLAYERS} người chơi.`,
      );
    }

    if (room.status !== "waiting") {
      return fail(
        "INVALID_STATE",
        "Trận đấu trong phòng này đã bắt đầu.",
      );
    }

    const assignedId = ALL_PLAYER_IDS.find((pid) => !room.players[pid]);
    if (!assignedId) {
      return fail(
        "ROOM_FULL",
        `Phòng "${roomCode}" đã đủ tối đa ${MAX_PLAYERS} người chơi.`,
      );
    }

    const playerToken = randomUUID();
    room.players[assignedId] = {
      playerId: assignedId,
      socketId,
      playerToken,
      name,
      connected: true,
      wantsRematch: false,
      disconnectedAt: null,
    };
    room.lastActivityAt = now;
    this.socketToRoom.set(socketId, { roomCode, playerId: assignedId });

    // Giữ nguyên trạng thái "waiting" để Chủ phòng chủ động bấm [Bắt đầu trận] khi đủ 2-4 người
    return {
      ok: true,
      data: {
        room,
        playerId: assignedId,
        playerToken,
        gameStarted: false,
        startingPlayer: null,
      },
    };
  }

  public startGame(
    socketId: string,
    now = Date.now(),
  ): ManagerResult<{
    room: Room;
    playerOrder: PlayerId[];
    startingPlayer: PlayerId;
  }> {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) {
      return fail("NOT_IN_ROOM", "Bạn hiện không ở trong phòng nào.");
    }

    const room = this.rooms.get(membership.roomCode);
    if (!room) {
      this.socketToRoom.delete(socketId);
      return fail("ROOM_NOT_FOUND", "Không tìm thấy phòng chơi.");
    }

    if (room.status !== "waiting") {
      return fail("INVALID_STATE", "Trận đấu đã được bắt đầu rồi.");
    }

    if (membership.playerId !== room.hostId) {
      return fail(
        "NOT_HOST",
        "Chỉ Chủ phòng mới có quyền bắt đầu trận đấu.",
      );
    }

    this.pruneExpiredWaitingPlayers(room, now);

    // Chỉ lấy những người chơi đang kết nối trong phòng chờ để vào ván
    const connectedOrder = ALL_PLAYER_IDS.filter(
      (pid) => room.players[pid]?.connected,
    );

    if (connectedOrder.length < MIN_PLAYERS) {
      return fail(
        "NOT_ENOUGH_PLAYERS",
        `Cần ít nhất ${MIN_PLAYERS} người chơi đang sẵn sàng để bắt đầu.`,
      );
    }

    // Dọn các ghế offline còn sót trong phòng chờ trước khi khóa danh sách ván
    for (const pid of ALL_PLAYER_IDS) {
      const p = room.players[pid];
      if (p && !p.connected) {
        delete room.players[pid];
      }
    }

    const playerNames: Partial<Record<PlayerId, string>> = {};
    for (const pid of connectedOrder) {
      const p = room.players[pid];
      if (p) {
        p.wantsRematch = false;
        playerNames[pid] = p.name;
      }
    }

    const startingPlayer = connectedOrder[0];
    room.startingPlayerIndex = 0;
    room.lastStartingPlayer = startingPlayer;
    room.gameState = createInitialState({
      gameId: `${room.roomCode}_${now}`,
      playerOrder: connectedOrder,
      playerNames,
      startingPlayer,
    });
    room.status = "playing";
    room.lastActivityAt = now;

    return {
      ok: true,
      data: { room, playerOrder: connectedOrder, startingPlayer },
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
    votes: Partial<Record<PlayerId, boolean>>;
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

    if (room.status !== "finished") {
      return fail(
        "INVALID_STATE",
        "Chỉ có thể yêu cầu đấu lại sau khi ván hiện tại kết thúc.",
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

    const onlinePlayers = ALL_PLAYER_IDS.map((pid) => room.players[pid]).filter(
      (p): p is RoomPlayer => Boolean(p && p.connected),
    );

    const votes: Partial<Record<PlayerId, boolean>> = {};
    for (const p of onlinePlayers) {
      votes[p.playerId] = p.wantsRematch;
    }

    // Tất cả người chơi đang online (>= 2 người) đều đồng ý -> xoay người đi trước & chia bài ván mới
    if (
      onlinePlayers.length >= MIN_PLAYERS &&
      onlinePlayers.every((p) => p.wantsRematch)
    ) {
      const nextOrder = onlinePlayers.map((p) => p.playerId);
      room.startingPlayerIndex =
        (room.startingPlayerIndex + 1) % nextOrder.length;
      const startingPlayer = nextOrder[room.startingPlayerIndex];
      room.lastStartingPlayer = startingPlayer;

      // Gỡ các ghế đã rời hẳn / mất kết nối không tham gia ván mới
      for (const pid of ALL_PLAYER_IDS) {
        if (!nextOrder.includes(pid)) {
          delete room.players[pid];
        }
      }

      const playerNames: Partial<Record<PlayerId, string>> = {};
      const resetVotes: Partial<Record<PlayerId, boolean>> = {};
      for (const pid of nextOrder) {
        const p = room.players[pid];
        if (p) {
          p.wantsRematch = false;
          playerNames[pid] = p.name;
          resetVotes[pid] = false;
        }
      }

      this.ensureValidHost(room);

      room.gameState = createInitialState({
        gameId: `${room.roomCode}_${now}`,
        playerOrder: nextOrder,
        playerNames,
        startingPlayer,
      });
      room.status = "playing";

      return {
        ok: true,
        data: {
          room,
          restarted: true,
          startingPlayer,
          votes: resetVotes,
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

  public reconnectRoom(
    socketId: string,
    rawRoomCode: string,
    rawPlayerToken: string,
    now = Date.now(),
  ): ManagerResult<{
    room: Room;
    playerId: PlayerId;
    playerToken: string;
    oldSocketId: string;
  }> {
    const roomCode = normalizeRoomCode(rawRoomCode);
    const token = rawPlayerToken.trim();

    if (roomCode.length !== ROOM_CODE_LENGTH || !token) {
      return fail("INVALID_TOKEN", "Thông tin khôi phục phiên không hợp lệ.");
    }

    const room = this.rooms.get(roomCode);
    if (!room) {
      return fail(
        "ROOM_NOT_FOUND",
        `Phòng "${roomCode}" không còn tồn tại hoặc đã hết hạn.`,
      );
    }

    const matchedPlayer = ALL_PLAYER_IDS.map((pid) => room.players[pid]).find(
      (p): p is RoomPlayer =>
        Boolean(p && p.playerToken && p.playerToken === token),
    );

    if (!matchedPlayer) {
      return fail(
        "INVALID_TOKEN",
        "Phiên đăng nhập không khớp với phòng chơi này.",
      );
    }

    // Kiểm tra thời hạn 60 giây giữ chỗ
    if (
      !matchedPlayer.connected &&
      matchedPlayer.disconnectedAt !== null &&
      now - matchedPlayer.disconnectedAt > RECONNECT_GRACE_MS
    ) {
      return fail(
        "RECONNECT_EXPIRED",
        "Đã quá 60 giây mất kết nối. Phiên kết nối lại đã hết hạn.",
      );
    }

    // Nếu socket mới đang nằm ở phòng khác thì rời phòng cũ trước
    const existingNew = this.socketToRoom.get(socketId);
    if (existingNew && existingNew.roomCode !== roomCode) {
      this.leaveRoom(socketId, now);
    }

    // Gỡ tham chiếu socket cũ để sự kiện disconnect đến trễ (khi F5) không đánh dấu nhầm offline
    const oldSocketId = matchedPlayer.socketId;
    if (oldSocketId && oldSocketId !== socketId) {
      const oldMem = this.socketToRoom.get(oldSocketId);
      if (
        oldMem &&
        oldMem.roomCode === roomCode &&
        oldMem.playerId === matchedPlayer.playerId
      ) {
        this.socketToRoom.delete(oldSocketId);
      }
    }

    matchedPlayer.socketId = socketId;
    matchedPlayer.connected = true;
    matchedPlayer.disconnectedAt = null;
    room.lastActivityAt = now;
    this.socketToRoom.set(socketId, {
      roomCode,
      playerId: matchedPlayer.playerId,
    });

    return {
      ok: true,
      data: {
        room,
        playerId: matchedPlayer.playerId,
        playerToken: matchedPlayer.playerToken,
        oldSocketId,
      },
    };
  }

  /**
   * Người chơi chủ động bấm "Rời phòng": hủy quyền reconnect của ghế này.
   */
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
        delete room.players[membership.playerId];
      } else {
        player.connected = false;
        player.wantsRematch = false;
        player.disconnectedAt = now;
        player.playerToken = ""; // Chủ động rời phòng -> không tự reconnect lại nữa
      }
    }

    if (room.status === "waiting" || membership.playerId === room.hostId) {
      this.ensureValidHost(room);
    }

    room.lastActivityAt = now;
    return { room, roomCode: membership.roomCode };
  }

  /**
   * Mất kết nối đột ngột (F5, tắt màn hình điện thoại, mất mạng): giữ nguyên playerToken trong 60 giây.
   */
  public handleDisconnect(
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
      player.connected = false;
      player.wantsRematch = false;
      player.disconnectedAt = now;
    }

    room.lastActivityAt = now;
    return { room, roomCode: membership.roomCode };
  }

  /**
   * Dọn dẹp mọi phòng trống hoặc không có hoạt động quá 30 phút (mặc định ROOM_TTL_MS).
   */
  public cleanupInactiveRooms(now = Date.now(), ttlMs = ROOM_TTL_MS): string[] {
    const removedCodes: string[] = [];

    for (const [code, room] of this.rooms.entries()) {
      const inactiveDuration = now - room.lastActivityAt;
      const hasConnectedPlayer = ALL_PLAYER_IDS.some((pid) =>
        Boolean(room.players[pid]?.connected),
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
