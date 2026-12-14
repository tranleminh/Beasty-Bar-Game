import type { GameEvent } from "../types/events";
import type {
  GameState,
  PlayCardInput,
  PlayerId,
  TurnResult,
} from "../types/game";
import {
  resolveImmediateAbility,
  resolveRecurringAbilities,
} from "./abilities";
import { calculateScores, determineWinner } from "./scoring";

export const MAX_QUEUE_SIZE = 5;
export const MAX_HAND_SIZE = 4;

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function getOpponentId(playerId: PlayerId): PlayerId {
  return playerId === "p1" ? "p2" : "p1";
}

/**
 * Pha 3: Kiểm tra hàng chờ đạt mốc 5 con.
 * 2 con đầu vào Cổng (Nam Tào & Bắc Đẩu đón), 1 con cuối bị Thiên Lôi bế ra ngoài.
 */
export function resolveQueueLimit(state: GameState, events: GameEvent[]): void {
  if (state.queue.length < MAX_QUEUE_SIZE) {
    return;
  }

  const entering = state.queue.slice(0, 2);
  const kicked = state.queue[state.queue.length - 1];
  const remaining = state.queue.slice(2, -1);

  state.gateZone.push(...entering);
  state.banishedZone.push(kicked);
  state.queue = remaining;
  state.scores = calculateScores(state.gateZone);

  events.push({
    type: "ENTER_GATE",
    cardIds: entering.map((c) => c.id),
    npcIds: ["npc_gate_left", "npc_gate_right"],
  });

  events.push({
    type: "KICK",
    cardId: kicked.id,
    npcId: "npc_enforcer",
  });
}

/**
 * Thực thi trọn vẹn 1 lượt chơi theo 4 pha chuẩn Beasty Bar.
 */
export function playTurn(state: GameState, input: PlayCardInput): TurnResult {
  if (state.status !== "playing") {
    throw new Error(`Cannot play card when game status is "${state.status}"`);
  }

  if (input.playerId !== state.currentTurn) {
    throw new Error(
      `Not ${input.playerId}'s turn (current turn: ${state.currentTurn})`,
    );
  }

  const nextState = cloneState(state);
  const events: GameEvent[] = [];
  const player = nextState.players[input.playerId];

  const cardIndex = player.hand.findIndex((c) => c.id === input.cardId);
  if (cardIndex === -1) {
    throw new Error(
      `Card "${input.cardId}" not found in ${input.playerId}'s hand`,
    );
  }

  // === PHA 1: Đánh bài vào cuối hàng + Năng lực tức thời ===
  const [playedCard] = player.hand.splice(cardIndex, 1);
  playedCard.playedOnTurn = nextState.turnNumber;
  nextState.queue.push(playedCard);

  events.push({
    type: "CARD_PLAYED",
    playerId: input.playerId,
    card: { ...playedCard },
    toIndex: nextState.queue.length - 1,
  });

  resolveImmediateAbility(nextState, playedCard, input.action, events);

  // === PHA 2: Năng lực lặp lại (Recurring) từ đầu hàng -> cuối hàng ===
  resolveRecurringAbilities(nextState, events);

  // === PHA 3: Kiểm tra hàng chờ đủ 5 con ===
  resolveQueueLimit(nextState, events);

  // === PHA 4: Rút bài, kiểm tra kết thúc ván & đổi lượt ===
  if (player.deck.length > 0 && player.hand.length < MAX_HAND_SIZE) {
    const drawnCard = player.deck.shift();
    if (drawnCard) {
      player.hand.push(drawnCard);
      events.push({
        type: "DRAW_CARD",
        playerId: input.playerId,
        remainingDeckCount: player.deck.length,
      });
    }
  }

  const p1Done =
    nextState.players.p1.hand.length === 0 &&
    nextState.players.p1.deck.length === 0;
  const p2Done =
    nextState.players.p2.hand.length === 0 &&
    nextState.players.p2.deck.length === 0;

  if (p1Done && p2Done) {
    nextState.scores = calculateScores(nextState.gateZone);
    nextState.status = "finished";
    nextState.winner = determineWinner(nextState.scores);

    events.push({
      type: "GAME_OVER",
      winner: nextState.winner,
      scores: {
        p1: { ...nextState.scores.p1 },
        p2: { ...nextState.scores.p2 },
      },
    });
  } else {
    const opponent = getOpponentId(input.playerId);
    nextState.currentTurn =
      nextState.players[opponent].hand.length > 0 ? opponent : input.playerId;
    nextState.turnNumber += 1;
  }

  return { nextState, events };
}
