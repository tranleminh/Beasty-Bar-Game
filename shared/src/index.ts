export const GAME_VERSION = "0.1.0";
export const GAME_TITLE = "Đường Lên Thiên Đình";

export interface PingPayload {
  clientSentAt: number;
}

export interface PongPayload {
  message: string;
  clientSentAt: number;
  serverTime: string;
}

export * from "./types/roles";
export * from "./types/game";
export * from "./types/events";
export * from "./engine";

export * from "./types/room";
