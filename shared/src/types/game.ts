import type { AnimalRoleId } from "./roles";
import type { GameEvent } from "./events";

export const ALL_PLAYER_IDS = ["p1", "p2", "p3", "p4"] as const;
export type PlayerId = (typeof ALL_PLAYER_IDS)[number];

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

export type GameStatus = "waiting" | "playing" | "finished";

export interface CardInstance {
  id: string; // Mã duy nhất, VD: "p1_12_apex"
  roleId: AnimalRoleId;
  ownerId: PlayerId;
  playedOnTurn: number | null; // Dùng để xác định 08_stepper có vừa ra sân không
}

export interface PlayerState {
  id: PlayerId;
  name: string;
  deck: CardInstance[]; // Các lá chưa rút (0..8)
  hand: CardInstance[]; // Các lá đang cầm trên tay (tối đa 4)
}

export interface PlayerScore {
  animalCount: number; // Tiêu chí thắng chính: số con vào cổng
  totalPoints: number; // Tiêu chí phụ khi hòa: tổng điểm các con vào cổng
}

export interface GameState {
  gameId: string;
  status: GameStatus;
  playerOrder: PlayerId[];
  turnNumber: number; // Bắt đầu từ 1
  currentTurn: PlayerId;
  players: Partial<Record<PlayerId, PlayerState>>;
  queue: CardInstance[]; // Hàng chờ 0..5 con (index 0 = đầu hàng sát cổng)
  gateZone: CardInstance[]; // Khu vực đã qua cổng ghi điểm
  banishedZone: CardInstance[]; // Khu vực các thẻ bị loại khỏi hàng chờ
  /** true khi chiêu của Hợi (06_reverser) đã đảo vị trí Cổng & Hạ Giới */
  stageReversed: boolean;
  /** Giữ tương thích ngược: 1 người thắng -> PlayerId, >=2 người đồng hạng nhất -> "draw", đang chơi -> null */
  winner: PlayerId | "draw" | null;
  /** Danh sách chính xác những người đồng hạng nhất khi ván kết thúc (hỗ trợ hòa 2/3/4 người) */
  winners: PlayerId[];
  scores: Partial<Record<PlayerId, PlayerScore>>;
}

/**
 * Payload bổ sung khi đánh 3 lá cần chọn mục tiêu:
 * - 03_jumper (Tuất): chọn nhảy 1 hoặc 2 bước
 * - 02_banisher (Dậu): chọn 1 con trong hàng để đuổi
 * - 05_mimic (Mão): chọn 1 con trong hàng để mượn chiêu (+ subAction nếu mượn Tuất/Dậu)
 */
export type ActionPayload =
  | {
      kind: "jump";
      steps: 1 | 2;
    }
  | {
      kind: "banish_target";
      targetCardId: string;
    }
  | {
      kind: "mimic";
      targetCardId: string;
      subAction?:
        | { kind: "jump"; steps: 1 | 2 }
        | { kind: "banish_target"; targetCardId: string };
    };

export interface PlayCardInput {
  playerId: PlayerId;
  cardId: string;
  action?: ActionPayload;
}

export interface TurnResult {
  nextState: GameState;
  events: GameEvent[];
}
