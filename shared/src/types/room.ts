import type { PlayerId } from "./game";

export type RoomStatus = "waiting" | "playing" | "finished";

export type RoomErrorCode =
  | "INVALID_NAME"
  | "INVALID_CODE"
  | "ROOM_NOT_FOUND"
  | "ROOM_FULL"
  | "NOT_IN_ROOM"
  | "INVALID_STATE";

export interface RoomErrorPayload {
  code: RoomErrorCode;
  message: string;
}

export interface RoomPlayerSummary {
  playerId: PlayerId;
  name: string;
  connected: boolean;
  wantsRematch: boolean;
}

/**
 * Trạng thái công khai của phòng gửi xuống client (KHÔNG chứa bài trên tay đối thủ).
 */
export interface RoomPublicState {
  roomCode: string;
  status: RoomStatus;
  players: Partial<Record<PlayerId, RoomPlayerSummary>>;
  gameId: string | null;
  turnNumber: number | null;
  currentTurn: PlayerId | null;
  createdAt: number;
  lastActivityAt: number;
}

// === Client -> Server payloads ===
export interface CreateRoomPayload {
  playerName: string;
}

export interface JoinRoomPayload {
  roomCode: string;
  playerName: string;
}

export interface RematchPayload {
  roomCode: string;
}

export interface LeaveRoomPayload {
  roomCode: string;
}

// === Server -> Client payloads ===
export interface RoomJoinedPayload {
  roomCode: string;
  playerId: PlayerId;
  room: RoomPublicState;
}

export interface RoomUpdatedPayload {
  room: RoomPublicState;
}

export interface GameStartedPayload {
  roomCode: string;
  gameId: string;
  startingPlayer: PlayerId;
  room: RoomPublicState;
  isRematch: boolean;
}

export interface RematchUpdatedPayload {
  roomCode: string;
  votes: Record<PlayerId, boolean>;
}
