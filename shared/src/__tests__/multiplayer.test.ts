import { describe, expect, it } from "vitest";
import {
  ANIMAL_ROLE_IDS,
  calculateScores,
  createGame,
  createInitialState,
  determineWinner,
  determineWinners,
  getValidActionsForCard,
  playTurn,
  sanitizeStateForPlayer,
  type CardInstance,
  type PlayerId,
} from "../index";

function makeCard(
  ownerId: PlayerId,
  roleId: CardInstance["roleId"],
  playedOnTurn: number | null = 1,
): CardInstance {
  return {
    id: `${ownerId}_${roleId}`,
    ownerId,
    roleId,
    playedOnTurn,
  };
}

describe("Ticket 7.1: Multiplayer Engine (2-4 Players) & Security", () => {
  describe("1. Khởi tạo & Kiểm tra biên playerOrder", () => {
    it("creates valid 2, 3, and 4 player games with 4 hand + 8 deck unique cards each", () => {
      const orders: PlayerId[][] = [
        ["p1", "p2"],
        ["p1", "p2", "p3"],
        ["p1", "p2", "p3", "p4"],
      ];

      for (const order of orders) {
        const state = createInitialState({
          gameId: `init-${order.length}p`,
          playerOrder: order,
          seed: 12345,
        });

        expect(state.playerOrder).toEqual(order);
        expect(state.currentTurn).toBe(order[0]);
        expect(state.status).toBe("playing");
        expect(state.winner).toBeNull();
        expect(state.winners).toEqual([]);

        const seenCardIds = new Set<string>();
        for (const pid of order) {
          const p = state.players[pid]!;
          expect(p).toBeDefined();
          expect(p.hand).toHaveLength(4);
          expect(p.deck).toHaveLength(8);
          expect(state.scores[pid]).toEqual({ animalCount: 0, totalPoints: 0 });

          const roleIds = new Set<string>();
          for (const card of [...p.hand, ...p.deck]) {
            expect(card.ownerId).toBe(pid);
            expect(seenCardIds.has(card.id)).toBe(false);
            seenCardIds.add(card.id);
            roleIds.add(card.roleId);
          }
          expect(roleIds.size).toBe(ANIMAL_ROLE_IDS.length);
        }

        expect(seenCardIds.size).toBe(order.length * 12);
      }
    });

    it("throws clear errors for 0, 1, 5 players, duplicate PlayerId, or invalid startingPlayer", () => {
      expect(() =>
        createGame({ gameId: "err-0", playerOrder: [] }),
      ).toThrow();
      expect(() =>
        createGame({ gameId: "err-1", playerOrder: ["p1"] }),
      ).toThrow(/2.*4/);
      expect(() =>
        createGame({
          gameId: "err-5",
          playerOrder: ["p1", "p2", "p3", "p4", "p5" as PlayerId],
        }),
      ).toThrow();
      expect(() =>
        createGame({
          gameId: "err-dup",
          playerOrder: ["p1", "p2", "p1"],
        }),
      ).toThrow(/trùng/);
      expect(() =>
        createGame({
          gameId: "err-starter",
          playerOrder: ["p1", "p2", "p3"],
          startingPlayer: "p4",
        }),
      ).toThrow(/startingPlayer/);
    });
  });

  describe("2. Vòng xoay lượt & Chơi trọn vẹn ván 3 người (36 lượt) và 4 người (48 lượt)", () => {
    it("rotates turns cleanly in 3-player and 4-player matches and rejects out-of-turn plays", () => {
      let state3 = createGame({
        gameId: "rot-3p",
        playerOrder: ["p1", "p2", "p3"],
        seed: 7,
      });
      const expected3: PlayerId[] = ["p1", "p2", "p3", "p1"];
      expect(state3.currentTurn).toBe(expected3[0]);

      for (let i = 0; i < 3; i++) {
        const pid = state3.currentTurn;
        const card = state3.players[pid]!.hand[0];
        const actions = getValidActionsForCard(state3, card);
        state3 = playTurn(state3, {
          playerId: pid,
          cardId: card.id,
          action: actions[0],
        }).nextState;
        expect(state3.currentTurn).toBe(expected3[i + 1]);
      }

      // Đánh sai lượt: đang là lượt p1 nhưng p3 gửi nước đi -> từ chối
      let state4 = createGame({
        gameId: "rot-4p",
        playerOrder: ["p1", "p2", "p3", "p4"],
        seed: 19,
      });
      const expected4: PlayerId[] = ["p1", "p2", "p3", "p4", "p1"];
      for (let i = 0; i < 2; i++) {
        const pid = state4.currentTurn;
        const card = state4.players[pid]!.hand[0];
        const actions = getValidActionsForCard(state4, card);
        state4 = playTurn(state4, {
          playerId: pid,
          cardId: card.id,
          action: actions[0],
        }).nextState;
        expect(state4.currentTurn).toBe(expected4[i + 1]);
      }

      // Hiện là lượt p3; p1 đánh trái lượt bị engine từ chối
      expect(state4.currentTurn).toBe("p3");
      expect(() =>
        playTurn(state4, {
          playerId: "p1",
          cardId: state4.players.p1!.hand[0].id,
        }),
      ).toThrow(/Not p1's turn/);

      // Tiếp tục p3 -> p4 -> p1
      for (let i = 2; i < 4; i++) {
        const pid = state4.currentTurn;
        const card = state4.players[pid]!.hand[0];
        const actions = getValidActionsForCard(state4, card);
        state4 = playTurn(state4, {
          playerId: pid,
          cardId: card.id,
          action: actions[0],
        }).nextState;
        expect(state4.currentTurn).toBe(expected4[i + 1]);
      }
    });

    it("simulates a complete 3-player game (36 turns) and 4-player game (48 turns) to completion", () => {
      for (const order of [
        ["p1", "p2", "p3"] as PlayerId[],
        ["p1", "p2", "p3", "p4"] as PlayerId[],
      ]) {
        const expectedTurns = order.length * 12;
        let state = createGame({
          gameId: `full-${order.length}p`,
          playerOrder: order,
          seed: `seed-${order.length}`,
        });
        let turns = 0;
        let lastEvents: ReturnType<typeof playTurn>["events"] = [];

        while (state.status === "playing") {
          const pid = state.currentTurn;
          const card = state.players[pid]!.hand[0];
          const actions = getValidActionsForCard(state, card);
          const res = playTurn(state, {
            playerId: pid,
            cardId: card.id,
            action: actions[0],
          });
          state = res.nextState;
          lastEvents = res.events;
          turns += 1;
          if (turns > expectedTurns + 5) {
            throw new Error("Infinite loop in multiplayer simulation");
          }
        }

        expect(turns).toBe(expectedTurns);
        expect(state.status).toBe("finished");
        expect(
          state.gateZone.length + state.banishedZone.length + state.queue.length,
        ).toBe(expectedTurns);
        expect(state.queue.length).toBeLessThan(5);

        for (const pid of order) {
          expect(state.players[pid]!.hand).toHaveLength(0);
          expect(state.players[pid]!.deck).toHaveLength(0);
        }

        expect(state.winners.length).toBeGreaterThanOrEqual(1);
        expect(lastEvents.some((e) => e.type === "GAME_OVER")).toBe(true);
      }
    });
  });

  describe("3. Tính điểm & Xử lý hòa nhiều người (calculateScores + determineWinners)", () => {
    it("determines a single winner by animalCount in a 4-player game", () => {
      const order: PlayerId[] = ["p1", "p2", "p3", "p4"];
      const gateZone: CardInstance[] = [
        makeCard("p1", "12_apex"),
        makeCard("p2", "11_charger"),
        makeCard("p3", "10_predator"),
        makeCard("p3", "09_sorter"),
        makeCard("p3", "08_stepper"),
        makeCard("p4", "07_blocker"),
      ];

      const scores = calculateScores(gateZone, order);
      const winners = determineWinners(scores, order);

      expect(scores.p3).toEqual({ animalCount: 3, totalPoints: 7 }); // 2 + 2 + 3
      expect(winners).toEqual(["p3"]);
      expect(determineWinner(scores, order)).toBe("p3");
    });

    it("breaks ties on animalCount using totalPoints (★)", () => {
      const order: PlayerId[] = ["p1", "p2", "p3", "p4"];
      const gateZone: CardInstance[] = [
        // p1: 2 con = 4★ (2 + 2)
        makeCard("p1", "12_apex"),
        makeCard("p1", "11_charger"),
        // p2: 2 con = 7★ (4 + 3)
        makeCard("p2", "04_swarm"),
        makeCard("p2", "08_stepper"),
        // p3: 1 con = 4★
        makeCard("p3", "01_disruptor"),
      ];

      const scores = calculateScores(gateZone, order);
      const winners = determineWinners(scores, order);

      expect(scores.p1).toEqual({ animalCount: 2, totalPoints: 4 });
      expect(scores.p2).toEqual({ animalCount: 2, totalPoints: 7 });
      expect(scores.p4).toEqual({ animalCount: 0, totalPoints: 0 });
      expect(winners).toEqual(["p2"]);
      expect(determineWinner(scores, order)).toBe("p2");
    });

    it("handles a 2-way tie in a 4-player game (p1 & p3 tied at 3 animals / 9★)", () => {
      const order: PlayerId[] = ["p1", "p2", "p3", "p4"];
      // 12_apex(2) + 08_stepper(3) + 04_swarm(4) = 9★
      const gateZone: CardInstance[] = [
        makeCard("p1", "12_apex"),
        makeCard("p1", "08_stepper"),
        makeCard("p1", "04_swarm"),
        makeCard("p3", "11_charger"),
        makeCard("p3", "07_blocker"),
        makeCard("p3", "01_disruptor"),
        makeCard("p2", "10_predator"),
        makeCard("p2", "09_sorter"),
        makeCard("p4", "06_reverser"),
      ];

      const scores = calculateScores(gateZone, order);
      const winners = determineWinners(scores, order);

      expect(scores.p1).toEqual({ animalCount: 3, totalPoints: 9 });
      expect(scores.p3).toEqual({ animalCount: 3, totalPoints: 9 });
      expect(winners).toEqual(["p1", "p3"]);
      expect(determineWinner(scores, order)).toBe("draw");
    });

    it("handles 3-way tie in 3-player game and 4-way tie in 4-player game", () => {
      const order3: PlayerId[] = ["p1", "p2", "p3"];
      const gate3: CardInstance[] = [
        makeCard("p1", "06_reverser"), // 3★
        makeCard("p2", "05_mimic"), // 3★
        makeCard("p3", "07_blocker"), // 3★
      ];
      const scores3 = calculateScores(gate3, order3);
      expect(determineWinners(scores3, order3)).toEqual(["p1", "p2", "p3"]);
      expect(determineWinner(scores3, order3)).toBe("draw");

      const order4: PlayerId[] = ["p1", "p2", "p3", "p4"];
      const gate4: CardInstance[] = [
        makeCard("p1", "04_swarm"), // 4★
        makeCard("p2", "03_jumper"), // 4★
        makeCard("p3", "02_banisher"), // 4★
        makeCard("p4", "01_disruptor"), // 4★
      ];
      const scores4 = calculateScores(gate4, order4);
      expect(determineWinners(scores4, order4)).toEqual([
        "p1",
        "p2",
        "p3",
        "p4",
      ]);
      expect(determineWinner(scores4, order4)).toBe("draw");
    });
  });

  describe("4. Bảo mật payload JSON sanitizeStateForPlayer (4 người chơi)", () => {
    it("reveals only viewerId hand, hides all opponent hands and all 4 decks completely", () => {
      const order: PlayerId[] = ["p1", "p2", "p3", "p4"];
      const state = createGame({
        gameId: "sec-4p",
        playerOrder: order,
        seed: 999,
      });

      for (const viewerId of order) {
        const sanitized = sanitizeStateForPlayer(state, viewerId);
        const rawJson = JSON.stringify(sanitized);

        // viewerId thấy đúng 4 lá của mình
        const viewerSummary = sanitized.players[viewerId]!;
        expect(viewerSummary.hand).toHaveLength(4);
        expect(viewerSummary.handCount).toBe(4);
        expect(viewerSummary.deckCount).toBe(8);
        expect("deck" in viewerSummary).toBe(false);
        expect(viewerSummary.hand!.map((c) => c.id)).toEqual(
          state.players[viewerId]!.hand.map((c) => c.id),
        );

        // Không tồn tại khóa "deck": trong JSON
        expect(rawJson).not.toContain('"deck":');

        // Không có bất kỳ lá nào trong deck của chính viewerId lọt vào JSON
        for (const card of state.players[viewerId]!.deck) {
          expect(rawJson).not.toContain(card.id);
        }

        // Kiểm tra 3 đối thủ còn lại
        for (const oppId of order) {
          if (oppId === viewerId) continue;

          const oppSummary = sanitized.players[oppId]!;
          expect("hand" in oppSummary).toBe(false);
          expect("deck" in oppSummary).toBe(false);
          expect(oppSummary.handCount).toBe(4);
          expect(oppSummary.deckCount).toBe(8);

          for (const card of [
            ...state.players[oppId]!.hand,
            ...state.players[oppId]!.deck,
          ]) {
            expect(rawJson).not.toContain(card.id);
          }
        }
      }
    });
  });
});
