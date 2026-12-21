import type { CardInstance, GameState, PlayerId } from "@game/shared";
import { describe, expect, it } from "vitest";
import { clampStageForward, getGameStage } from "./gameStage";

function makeDummyCards(
  ownerId: PlayerId,
  count: number,
  prefix: string,
): CardInstance[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `${prefix}_${ownerId}_${idx}`,
    ownerId,
    roleId: "07_blocker",
    playedOnTurn: null,
  }));
}

function makeThreePlayerState(params: {
  gameId?: string;
  p1Remaining: number;
  p2Remaining: number;
  p3Remaining: number;
  queueCount?: number;
  gateCards?: CardInstance[];
  queueCards?: CardInstance[];
}): GameState {
  const splitHandDeck = (pid: PlayerId, remaining: number) => {
    const handCount = Math.min(4, remaining);
    const deckCount = Math.max(0, remaining - handCount);
    return {
      id: pid,
      name: pid.toUpperCase(),
      hand: makeDummyCards(pid, handCount, "h"),
      deck: makeDummyCards(pid, deckCount, "d"),
    };
  };

  return {
    gameId: params.gameId ?? "online-3p-match",
    status: "playing",
    playerOrder: ["p1", "p2", "p3"],
    turnNumber: 12,
    currentTurn: "p1",
    players: {
      p1: splitHandDeck("p1", params.p1Remaining),
      p2: splitHandDeck("p2", params.p2Remaining),
      p3: splitHandDeck("p3", params.p3Remaining),
    },
    queue: params.queueCards ?? makeDummyCards("p1", params.queueCount ?? 0, "q"),
    gateZone: params.gateCards ?? [],
    banishedZone: [],
    stageReversed: false,
    winner: null,
    winners: [],
    scores: {
      p1: { animalCount: 0, totalPoints: 0 },
      p2: { animalCount: 0, totalPoints: 0 },
      p3: { animalCount: 0, totalPoints: 0 },
    },
  };
}

describe("getGameStage (BUG-01)", () => {
  it("uses fixed 36 total cards for 3-player match and does not inflate stage when ENTER_GATE overlaps queue", () => {
    // 25 remaining in a 36-card 3P game => 25/36 > 2/3 => strictly early
    const overlappingCard1: CardInstance = {
      id: "overlap_1",
      ownerId: "p1",
      roleId: "12_apex",
      playedOnTurn: 9,
    };
    const overlappingCard2: CardInstance = {
      id: "overlap_2",
      ownerId: "p2",
      roleId: "11_charger",
      playedOnTurn: 10,
    };

    const duringEnterGateAnimation = makeThreePlayerState({
      p1Remaining: 8,
      p2Remaining: 8,
      p3Remaining: 9, // total remaining = 25
      queueCards: [
        overlappingCard1,
        overlappingCard2,
        ...makeDummyCards("p3", 3, "q"),
      ],
      gateCards: [
        overlappingCard1,
        overlappingCard2,
        ...makeDummyCards("p1", 4, "g"),
      ],
    });

    // Previously 25 * 3 = 75 <= 38 * 2 = 76 falsely triggered "mid", then reverted to "early"!
    expect(getGameStage(duringEnterGateAnimation)).toBe("early");

    // At 24 remaining cards (<= 2/3 of 36), cleanly transitions to "mid"
    const midState = makeThreePlayerState({
      p1Remaining: 8,
      p2Remaining: 8,
      p3Remaining: 8,
    });
    expect(getGameStage(midState)).toBe("mid");

    // At 12 remaining cards (<= 1/3 of 36), cleanly transitions to "late"
    const lateState = makeThreePlayerState({
      p1Remaining: 4,
      p2Remaining: 4,
      p3Remaining: 4,
    });
    expect(getGameStage(lateState)).toBe("late");
  });

  it("deduplicates overlapping card IDs in sandbox mode", () => {
    const sharedCard: CardInstance = {
      id: "sb_overlap",
      ownerId: "p1",
      roleId: "12_apex",
      playedOnTurn: 1,
    };
    // 10 remaining + 4 unique zone cards = 14 total => 10*3 = 30 > 28 => early
    // Without deduplication, 10 + 5 = 15 => 30 <= 30 would falsely report mid
    const sandboxState = makeThreePlayerState({
      gameId: "sandbox-combo-7",
      p1Remaining: 4,
      p2Remaining: 3,
      p3Remaining: 3,
      queueCards: [sharedCard, ...makeDummyCards("p2", 3, "q")],
      gateCards: [sharedCard],
    });

    expect(getGameStage(sandboxState)).toBe("early");
  });
});

describe("clampStageForward", () => {
  it("allows forward transitions and blocks reverting backwards", () => {
    expect(clampStageForward("early", "mid")).toBe("mid");
    expect(clampStageForward("mid", "late")).toBe("late");
    expect(clampStageForward("mid", "early")).toBe("mid");
    expect(clampStageForward("late", "mid")).toBe("late");
    expect(clampStageForward("late", "early")).toBe("late");
  });
});
