import { ANIMAL_ROLE_IDS } from "../types/roles";
import type { CardInstance, GameState, PlayerId } from "../types/game";

export const INITIAL_HAND_SIZE = 4;

export interface CreateGameOptions {
  gameId: string;
  player1Name?: string;
  player2Name?: string;
  startingPlayer?: PlayerId;
  rng?: () => number;
}

export function shuffle<T>(
  items: readonly T[],
  rng: () => number = Math.random,
): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function createDeckForPlayer(
  ownerId: PlayerId,
  rng: () => number = Math.random,
): CardInstance[] {
  const cards: CardInstance[] = ANIMAL_ROLE_IDS.map((roleId) => ({
    id: `${ownerId}_${roleId}`,
    roleId,
    ownerId,
    playedOnTurn: null,
  }));

  return shuffle(cards, rng);
}

export function createGame(options: CreateGameOptions): GameState {
  const {
    gameId,
    player1Name = "Người chơi 1",
    player2Name = "Người chơi 2",
    startingPlayer = "p1",
    rng = Math.random,
  } = options;

  const p1FullDeck = createDeckForPlayer("p1", rng);
  const p2FullDeck = createDeckForPlayer("p2", rng);

  return {
    gameId,
    status: "playing",
    turnNumber: 1,
    currentTurn: startingPlayer,
    players: {
      p1: {
        id: "p1",
        name: player1Name,
        hand: p1FullDeck.slice(0, INITIAL_HAND_SIZE),
        deck: p1FullDeck.slice(INITIAL_HAND_SIZE),
      },
      p2: {
        id: "p2",
        name: player2Name,
        hand: p2FullDeck.slice(0, INITIAL_HAND_SIZE),
        deck: p2FullDeck.slice(INITIAL_HAND_SIZE),
      },
    },
    queue: [],
    gateZone: [],
    banishedZone: [],
    winner: null,
    scores: {
      p1: { animalCount: 0, totalPoints: 0 },
      p2: { animalCount: 0, totalPoints: 0 },
    },
  };
}
