import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type CardInstance,
  type GameEvent,
  type GameState,
  type PlayerId,
} from "@game/shared";
import type { RoleDisplayText } from "../theme/types";

export interface BattleLogTurnRecord {
  id: string;
  turnNumber: number;
  playerId: PlayerId;
  playerName: string;
  playedRoleId: AnimalRoleId | null;
  prevQueue: CardInstance[];
  events: GameEvent[];
}

export interface FormattedBattleLogLine {
  id: string;
  eventType: GameEvent["type"];
  text: string;
  detail?: string;
}

type TranslateFn = (
  key: string,
  vars?: Record<string, string | number>,
) => string;

export function createBattleLogRecord(
  prevState: GameState,
  events: readonly GameEvent[],
  playerNames: Partial<Record<PlayerId, string>>,
  seqSuffix: number,
): BattleLogTurnRecord {
  const playedEvent = events.find(
    (e): e is Extract<GameEvent, { type: "CARD_PLAYED" }> =>
      e.type === "CARD_PLAYED",
  );
  const playerId = playedEvent?.playerId ?? prevState.currentTurn;
  const playerName =
    playerNames[playerId] ??
    prevState.players[playerId]?.name ??
    playerId.toUpperCase();

  return {
    id: `${prevState.gameId}-t${prevState.turnNumber}-${seqSuffix}`,
    turnNumber: prevState.turnNumber,
    playerId,
    playerName,
    playedRoleId: playedEvent?.card.roleId ?? null,
    prevQueue: prevState.queue.map((c) => ({ ...c })),
    events: [...events],
  };
}

function getCardName(
  card: CardInstance | undefined,
  getRoleText: (roleId: AnimalRoleId) => RoleDisplayText,
  unitFallback: string,
): string {
  if (!card) return unitFallback;
  return getRoleText(card.roleId).name;
}

export function formatBattleLogRecord(
  record: BattleLogTurnRecord,
  t: TranslateFn,
  getRoleText: (roleId: AnimalRoleId) => RoleDisplayText,
  playerNames: Partial<Record<PlayerId, string>>,
): FormattedBattleLogLine[] {
  const workingQueue: CardInstance[] = record.prevQueue.map((c) => ({ ...c }));
  const unitName = t("zones.unitSingular");
  const lines: FormattedBattleLogLine[] = [];

  const findCard = (cardId: string) =>
    workingQueue.find((c) => c.id === cardId);

  record.events.forEach((event, idx) => {
    const lineId = `${record.id}-e${idx}`;

    switch (event.type) {
      case "CARD_PLAYED": {
        workingQueue.push({ ...event.card });
        const playerName =
          playerNames[event.playerId] ?? record.playerName ?? event.playerId.toUpperCase();
        lines.push({
          id: lineId,
          eventType: event.type,
          text: t("events.cardPlayed", {
            player: playerName,
            animal: getCardName(event.card, getRoleText, unitName),
            abilityName: getRoleText(event.card.roleId).abilityName,
          }),
          detail: `#${event.toIndex + 1} · sức mạnh ${ANIMAL_ROLE_SPECS[event.card.roleId].rank}`,
        });
        break;
      }

      case "MIMIC_TRANSFORM": {
        const mimicCard = findCard(event.mimicCardId);
        const targetCard = findCard(event.targetCardId);
        lines.push({
          id: lineId,
          eventType: event.type,
          text: t("events.copyAbility", {
            actor: getCardName(mimicCard, getRoleText, unitName),
            target: getCardName(targetCard, getRoleText, unitName),
            abilityName: getRoleText(event.copiedRoleId).abilityName,
          }),
        });
        break;
      }

      case "MOVE_POSITION": {
        const actor = findCard(event.cardId);
        lines.push({
          id: lineId,
          eventType: event.type,
          text: t("events.advance", {
            actor: getCardName(actor, getRoleText, unitName),
            abilityName: actor ? getRoleText(actor.roleId).abilityName : "",
          }),
          detail: `#${event.fromIndex + 1} → #${event.toIndex + 1}`,
        });
        const curIdx = workingQueue.findIndex((c) => c.id === event.cardId);
        if (curIdx !== -1) {
          const [moved] = workingQueue.splice(curIdx, 1);
          workingQueue.splice(event.toIndex, 0, moved);
        }
        break;
      }

      case "SKIP_OVER": {
        const actor = findCard(event.cardId);
        lines.push({
          id: lineId,
          eventType: event.type,
          text: t("events.advance", {
            actor: getCardName(actor, getRoleText, unitName),
            abilityName: actor ? getRoleText(actor.roleId).abilityName : "",
          }),
          detail: `#${event.fromIndex + 1} → #${event.toIndex + 1}`,
        });
        const curIdx = workingQueue.findIndex((c) => c.id === event.cardId);
        if (curIdx !== -1) {
          const [jumper] = workingQueue.splice(curIdx, 1);
          workingQueue.splice(event.toIndex, 0, jumper);
        }
        break;
      }

      case "SORT_QUEUE": {
        const actor = findCard(event.actorCardId);
        lines.push({
          id: lineId,
          eventType: event.type,
          text: t("events.sortQueue", {
            actor: getCardName(actor, getRoleText, unitName),
            abilityName: actor ? getRoleText(actor.roleId).abilityName : "",
          }),
        });
        const byId = new Map(workingQueue.map((c) => [c.id, c]));
        const reordered = event.newQueueOrder
          .map((id) => byId.get(id))
          .filter((c): c is CardInstance => Boolean(c));
        workingQueue.splice(0, workingQueue.length, ...reordered);
        break;
      }

      case "REVERSE_QUEUE": {
        const actor = findCard(event.actorCardId);
        lines.push({
          id: lineId,
          eventType: event.type,
          text: t("events.reverseQueue", {
            actor: getCardName(actor, getRoleText, unitName),
            abilityName: actor ? getRoleText(actor.roleId).abilityName : "",
          }),
        });
        const byId = new Map(workingQueue.map((c) => [c.id, c]));
        const reordered = event.newQueueOrder
          .map((id) => byId.get(id))
          .filter((c): c is CardInstance => Boolean(c));
        workingQueue.splice(0, workingQueue.length, ...reordered);
        break;
      }

      case "BLOCKED": {
        const actor = findCard(event.actorCardId);
        const blocker = findCard(event.blockerCardId);
        lines.push({
          id: lineId,
          eventType: event.type,
          text: t("events.blocked", {
            blocker: getCardName(blocker, getRoleText, unitName),
            actor: getCardName(actor, getRoleText, unitName),
            abilityName: blocker ? getRoleText(blocker.roleId).abilityName : "",
          }),
        });
        break;
      }

      case "BANISH": {
        const actor = findCard(event.actorCardId);
        const banishedTargets =
          event.targetCardIds.length > 0
            ? event.targetCardIds
                .map((id) => getCardName(findCard(id), getRoleText, unitName))
                .join(", ")
            : unitName;

        lines.push({
          id: lineId,
          eventType: event.type,
          text:
            event.style === "apex_clash"
              ? t("events.apexClash", {
                  actor: getCardName(actor, getRoleText, unitName),
                  abilityName: actor ? getRoleText(actor.roleId).abilityName : "",
                })
              : t("events.banishCard", {
                  actor: getCardName(actor, getRoleText, unitName),
                  target: banishedTargets,
                  count: event.targetCardIds.length,
                  abilityName: actor ? getRoleText(actor.roleId).abilityName : "",
                }),
        });

        const removedSet = new Set(event.targetCardIds);
        const remaining = workingQueue.filter((c) => !removedSet.has(c.id));
        workingQueue.splice(0, workingQueue.length, ...remaining);
        break;
      }

      case "ENTER_GATE": {
        const enteredNames = event.cardIds
          .map((id) => getCardName(findCard(id), getRoleText, unitName))
          .join(", ");

        lines.push({
          id: lineId,
          eventType: event.type,
          text: t("events.enterGate", {
            gateTitle: t("zones.gateTitle"),
            unit: unitName,
          }),
          detail: enteredNames || undefined,
        });

        const enteredSet = new Set(event.cardIds);
        const remaining = workingQueue.filter((c) => !enteredSet.has(c.id));
        workingQueue.splice(0, workingQueue.length, ...remaining);
        break;
      }

      case "KICK": {
        const kickedCard = findCard(event.cardId);
        lines.push({
          id: lineId,
          eventType: event.type,
          text: t("events.kick", {
            banishNpc: t("npcs.banishName"),
            animal: getCardName(kickedCard, getRoleText, unitName),
            banishedTitle: t("zones.banishedTitle"),
          }),
        });
        const remaining = workingQueue.filter((c) => c.id !== event.cardId);
        workingQueue.splice(0, workingQueue.length, ...remaining);
        break;
      }

      case "DRAW_CARD": {
        break;
      }

      case "GAME_OVER": {
        lines.push({
          id: lineId,
          eventType: event.type,
          text: t("events.gameOver"),
        });
        break;
      }
    }
  });

  return lines;
}
