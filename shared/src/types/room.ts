import type { GameEvent } from "./events";
import type {
  ActionPayload,
  CardInstance,
  GameState,
  PlayerId,
  PlayerScore,
} from "./game";

export type RoomStatus = "waiting" | "playing" | "finished";

export type RoomErrorCode =
  | "INVALID_NAME"
  | "INVALID_CODE"
  | "ROOM_NOT_FOUND"
  | "ROOM_FULL"
  | "NOT_IN_ROOM"
  | "INVALID_STATE"
  | "NOT_YOUR_TURN"
  | "INVALID_MOVE"
  | "INVALID_TOKEN"
  | "RECONNECT_EXPIRED";

export interface RoomErrorPayload {
  code: RoomErrorCode;
  message: string;
}

export interface RoomPlayerSummary {
  playerId: PlayerId;
  name: string;
  connected: boolean;
  wantsRematch: boolean;
  disconnectedAt: number | null;
}

/**
 * Trạng thái người chơi đã lọc bảo mật gửi qua WebSocket:
 * - Chính mình (`id === viewerId`): có `hand`, `handCount`, `deckCount` (KHÔNG gửi mảng `deck`).
 * - Đối thủ (`id !== viewerId`): CHỈ có `handCount` và `deckCount` (KHÔNG có `hand` và `deck`).
 */
export interface SanitizedPlayerState {
  id: PlayerId;
  name: string;
  hand?: CardInstance[];
  handCount: number;
  deckCount: number;
}

export interface SanitizedGameState {
  gameId: string;
  status: GameState["status"];
  turnNumber: number;
  currentTurn: PlayerId;
  viewerId: PlayerId;
  players: Record<PlayerId, SanitizedPlayerState>;
  queue: CardInstance[];
  gateZone: CardInstance[];
  banishedZone: CardInstance[];
  winner: PlayerId | "draw" | null;
  scores: Record<PlayerId, PlayerScore>;
}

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

export interface PlayCardEventPayload {
  roomCode: string;
  cardId: string;
  action?: ActionPayload;
}

export interface RematchPayload {
  roomCode: string;
}

export interface LeaveRoomPayload {
  roomCode: string;
}

// === Server -> Client payloads ===
export interface ReconnectRoomPayload {
  roomCode: string;
  playerToken: string;
}

export interface RoomJoinedPayload {
  roomCode: string;
  playerId: PlayerId;
  playerToken: string;
  room: RoomPublicState;
}

export interface RoomReconnectedPayload {
  roomCode: string;
  playerId: PlayerId;
  playerToken: string;
  room: RoomPublicState;
  sanitizedState: SanitizedGameState | null;
}

export interface RoomUpdatedPayload {
  room: RoomPublicState;
}

export interface GameStartedPayload {
  roomCode: string;
  gameId: string;
  startingPlayer: PlayerId;
  room: RoomPublicState;
  sanitizedState: SanitizedGameState;
  isRematch: boolean;
}

export interface TurnResolvedPayload {
  roomCode: string;
  events: GameEvent[];
  sanitizedState: SanitizedGameState;
}

export interface RematchUpdatedPayload {
  roomCode: string;
  votes: Record<PlayerId, boolean>;
}
