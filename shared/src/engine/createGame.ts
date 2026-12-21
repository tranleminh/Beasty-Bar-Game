import { ANIMAL_ROLE_IDS } from "../types/roles";
import {
  ALL_PLAYER_IDS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type CardInstance,
  type GameState,
  type PlayerId,
  type PlayerScore,
  type PlayerState,
} from "../types/game";

export const INITIAL_HAND_SIZE = 4;

export interface CreateGameOptions {
  gameId?: string;
  playerOrder?: PlayerId[];
  playerNames?: Partial<Record<PlayerId, string>>;
  player1Name?: string;
  player2Name?: string;
  startingPlayer?: PlayerId;
  seed?: number | string;
  rng?: () => number;
}

export type CreateInitialStateOptions = CreateGameOptions;

function createSeededRng(seed: number | string): () => number {
  let h = 2166136261 >>> 0;
  const seedStr = String(seed);
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizePlayerOrder(raw?: readonly PlayerId[]): PlayerId[] {
  const order = raw === undefined ? (["p1", "p2"] as PlayerId[]) : [...raw];
  const unique = Array.from(new Set(order));

  if (unique.length !== order.length) {
    throw new Error("Danh sách playerOrder không được chứa PlayerId trùng lặp.");
  }

  if (unique.length < MIN_PLAYERS || unique.length > MAX_PLAYERS) {
    throw new Error(
      `Số người chơi phải từ ${MIN_PLAYERS} đến ${MAX_PLAYERS} (nhận được ${unique.length}).`,
    );
  }

  for (const pid of unique) {
    if (!ALL_PLAYER_IDS.includes(pid)) {
      throw new Error(`PlayerId không hợp lệ: ${String(pid)}`);
    }
  }

  return unique;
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

export function createGame(options: CreateGameOptions = {}): GameState {
  const {
    gameId = "local-game",
    playerOrder: rawPlayerOrder,
    playerNames,
    player1Name = "Người chơi 1",
    player2Name = "Người chơi 2",
    startingPlayer,
    seed,
    rng: explicitRng,
  } = options;

  const playerOrder = normalizePlayerOrder(rawPlayerOrder);
  const firstTurn = startingPlayer ?? playerOrder[0];

  if (!playerOrder.includes(firstTurn)) {
    throw new Error(
      `startingPlayer "${firstTurn}" phải nằm trong playerOrder (${playerOrder.join(", ")}).`,
    );
  }

  const rng =
    explicitRng ?? (seed !== undefined ? createSeededRng(seed) : Math.random);

  const players: Partial<Record<PlayerId, PlayerState>> = {};
  const scores: Partial<Record<PlayerId, PlayerScore>> = {};

  playerOrder.forEach((pid, index) => {
    const fullDeck = createDeckForPlayer(pid, rng);
    const defaultName =
      pid === "p1"
        ? player1Name
        : pid === "p2"
          ? player2Name
          : `Người chơi ${index + 1}`;
    const resolvedName = playerNames?.[pid]?.trim() || defaultName;

    players[pid] = {
      id: pid,
      name: resolvedName,
      hand: fullDeck.slice(0, INITIAL_HAND_SIZE),
      deck: fullDeck.slice(INITIAL_HAND_SIZE),
    };
    scores[pid] = { animalCount: 0, totalPoints: 0 };
  });

  return {
    gameId,
    status: "playing",
    playerOrder,
    turnNumber: 1,
    currentTurn: firstTurn,
    players,
    queue: [],
    gateZone: [],
    banishedZone: [],
    stageReversed: false,
    winner: null,
    winners: [],
    scores,
  };
}

export function createInitialState(
  options: CreateInitialStateOptions = {},
): GameState {
  return createGame(options);
}
