import { ANIMAL_ROLE_SPECS } from "../types/roles";
import type { CardInstance, PlayerId, PlayerScore } from "../types/game";

export function calculateScores(
  gateZone: readonly CardInstance[],
): Record<PlayerId, PlayerScore> {
  const scores: Record<PlayerId, PlayerScore> = {
    p1: { animalCount: 0, totalPoints: 0 },
    p2: { animalCount: 0, totalPoints: 0 },
  };

  for (const card of gateZone) {
    const spec = ANIMAL_ROLE_SPECS[card.roleId];
    scores[card.ownerId].animalCount += 1;
    scores[card.ownerId].totalPoints += spec.points;
  }

  return scores;
}

export function determineWinner(
  scores: Record<PlayerId, PlayerScore>,
): PlayerId | "draw" {
  if (scores.p1.animalCount !== scores.p2.animalCount) {
    return scores.p1.animalCount > scores.p2.animalCount ? "p1" : "p2";
  }

  if (scores.p1.totalPoints !== scores.p2.totalPoints) {
    return scores.p1.totalPoints > scores.p2.totalPoints ? "p1" : "p2";
  }

  return "draw";
}
