import { ALL_PLAYER_IDS, type PlayerId } from "@game/shared";

const SESSION_STORAGE_KEY = "zodiac_online_session";

export interface OnlineSession {
  roomCode: string;
  playerToken: string;
  playerId: PlayerId;
}

export function saveOnlineSession(session: OnlineSession): void {
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}

export function loadOnlineSession(): OnlineSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnlineSession>;
    if (
      typeof parsed.roomCode === "string" &&
      typeof parsed.playerToken === "string" &&
      ALL_PLAYER_IDS.includes(parsed.playerId as PlayerId)
    ) {
      return {
        roomCode: parsed.roomCode,
        playerToken: parsed.playerToken,
        playerId: parsed.playerId as PlayerId,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearOnlineSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Bỏ qua
  }
}
