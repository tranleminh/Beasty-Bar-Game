import { ANIMAL_ROLE_SPECS } from "../types/roles";
import {
  ALL_PLAYER_IDS,
  type CardInstance,
  type PlayerId,
  type PlayerScore,
} from "../types/game";

export function calculateScores(
  gateZone: readonly CardInstance[],
  playerOrder?: readonly PlayerId[],
): Partial<Record<PlayerId, PlayerScore>> {
  const scores: Partial<Record<PlayerId, PlayerScore>> = {};

  if (playerOrder && playerOrder.length > 0) {
    for (const pid of playerOrder) {
      scores[pid] = { animalCount: 0, totalPoints: 0 };
    }
  } else {
    scores.p1 = { animalCount: 0, totalPoints: 0 };
    scores.p2 = { animalCount: 0, totalPoints: 0 };
  }

  for (const card of gateZone) {
    if (!scores[card.ownerId]) {
      if (playerOrder && playerOrder.length > 0) continue;
      scores[card.ownerId] = { animalCount: 0, totalPoints: 0 };
    }
    const entry = scores[card.ownerId]!;
    const spec = ANIMAL_ROLE_SPECS[card.roleId];
    entry.animalCount += 1;
    entry.totalPoints += spec.points;
  }

  return scores;
}

export function determineWinners(
  scores: Partial<Record<PlayerId, PlayerScore>>,
  playerOrder?: readonly PlayerId[],
): PlayerId[] {
  const order =
    playerOrder && playerOrder.length > 0
      ? playerOrder
      : ALL_PLAYER_IDS.filter((pid) => Boolean(scores[pid]));

  if (order.length === 0) return [];

  let bestCount = -1;
  let bestPoints = -1;
  let winners: PlayerId[] = [];

  for (const pid of order) {
    const s = scores[pid] ?? { animalCount: 0, totalPoints: 0 };

    if (
      s.animalCount > bestCount ||
      (s.animalCount === bestCount && s.totalPoints > bestPoints)
    ) {
      bestCount = s.animalCount;
      bestPoints = s.totalPoints;
      winners = [pid];
    } else if (s.animalCount === bestCount && s.totalPoints === bestPoints) {
      winners.push(pid);
    }
  }

  return winners;
}

export function determineWinner(
  scores: Partial<Record<PlayerId, PlayerScore>>,
  playerOrder?: readonly PlayerId[],
): PlayerId | "draw" {
  const winners = determineWinners(scores, playerOrder);
  return winners.length === 1 ? winners[0] : "draw";
}
