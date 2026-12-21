import { describe, expect, it } from "vitest";
import {
  ANIMAL_ROLE_IDS,
  ANIMAL_ROLE_SPECS,
  NPC_ROLE_IDS,
  type GameEvent,
  type GameState,
} from "../index";

describe("Ticket 1.1: Data Models & Role Definitions", () => {
  it("defines exactly 12 unique animal roles with ranks 1 to 12", () => {
    expect(ANIMAL_ROLE_IDS).toHaveLength(12);
    const ranks = ANIMAL_ROLE_IDS.map((id) => ANIMAL_ROLE_SPECS[id].rank).sort(
      (a, b) => a - b,
    );
    expect(ranks).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("defines 3 theme-agnostic NPC roles", () => {
    expect(NPC_ROLE_IDS).toEqual([
      "npc_gate_left",
      "npc_gate_right",
      "npc_enforcer",
    ]);
  });

  it("serializes GameState and GameEvent[] cleanly to JSON", () => {
    const sampleCard = {
      id: "p1_12_apex",
      roleId: "12_apex" as const,
      ownerId: "p1" as const,
      playedOnTurn: 1,
    };

    const sampleState: GameState = {
      gameId: "room-TET8",
      status: "playing",
      playerOrder: ["p1", "p2"],
      turnNumber: 1,
      currentTurn: "p1",
      players: {
        p1: { id: "p1", name: "Minh", deck: [], hand: [] },
        p2: { id: "p2", name: "Ban", deck: [], hand: [] },
      },
      queue: [sampleCard],
      gateZone: [],
      banishedZone: [],
      stageReversed: false,
      winner: null,
      winners: [],
      scores: {
        p1: { animalCount: 0, totalPoints: 0 },
        p2: { animalCount: 0, totalPoints: 0 },
      },
    };

    const sampleEvents: GameEvent[] = [
      { type: "CARD_PLAYED", playerId: "p1", card: sampleCard, toIndex: 0 },
      {
        type: "BANISH",
        actorCardId: "p1_12_apex",
        targetCardIds: ["p2_04_swarm"],
        style: "apex_scare",
      },
      {
        type: "ENTER_GATE",
        cardIds: ["p1_12_apex", "p2_11_charger"],
        npcIds: ["npc_gate_left", "npc_gate_right"],
      },
      { type: "KICK", cardId: "p2_01_disruptor", npcId: "npc_enforcer" },
    ];

    const roundTripState = JSON.parse(JSON.stringify(sampleState));
    const roundTripEvents = JSON.parse(JSON.stringify(sampleEvents));

    expect(roundTripState).toEqual(sampleState);
    expect(roundTripEvents).toEqual(sampleEvents);
  });
});
