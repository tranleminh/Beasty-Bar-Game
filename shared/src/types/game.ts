import type { AnimalRoleId } from "./roles";
import type { GameEvent } from "./events";

export type PlayerId = "p1" | "p2";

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
  turnNumber: number; // Bắt đầu từ 1
  currentTurn: PlayerId;
  players: Record<PlayerId, PlayerState>;
  queue: CardInstance[]; // Hàng chờ 0..5 con (index 0 = đầu hàng sát cổng)
  gateZone: CardInstance[]; // Các con đã vào Thiên Đình / Bar
  banishedZone: CardInstance[]; // Các con bị loại / bị Thiên Lôi bế ra
  winner: PlayerId | "draw" | null;
  scores: Record<PlayerId, PlayerScore>;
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
