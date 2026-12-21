import type { dispatchSoloCommand } from "../solo.ts";
import type { highestDangerLevel } from "../solo/stateSync.ts";
import type { SoloMatchState } from "../types.ts";
import {
  formatZombieCardEffect,
  getEnemyTypeLabelPt,
  nextEventId,
  type DebugDrawnCardView,
  type DebugEnemyMoveRecord,
  type DebugSimulationEvent,
} from "./types.ts";

export type RoundResolution = ReturnType<typeof dispatchSoloCommand>["roundResolution"];

export function collectRoundMoves(
  roundResolution: RoundResolution,
  current: SoloMatchState,
  prevEnemiesById: Map<string, SoloMatchState["match"]["enemies"][number]>,
  events: DebugSimulationEvent[],
): DebugEnemyMoveRecord[] {
  const rawMoves: readonly DebugEnemyMoveRecord[] =
    roundResolution?.enemyMoves && roundResolution.enemyMoves.length > 0
      ? roundResolution.enemyMoves
      : current.match.enemies.flatMap((enemy) => {
          const prev = prevEnemiesById.get(enemy.id);
          return prev && prev.zoneId !== enemy.zoneId
            ? [
                {
                  enemyId: enemy.id,
                  typeId: enemy.typeId,
                  fromZoneId: prev.zoneId,
                  toZoneId: enemy.zoneId,
                  step: "first_action" as const,
                },
              ]
            : [];
        });

  return rawMoves.map((mv) => {
    events.push({
      id: nextEventId("full-move"),
      category: "move",
      title: `${getEnemyTypeLabelPt(mv.typeId)} andou (${mv.fromZoneId} → ${mv.toZoneId})`,
      detail: `${mv.enemyId} · ${mv.step === "runner_second_action" ? "2ª ação de Corredor" : "Movimento normal"}`,
      fromZoneId: mv.fromZoneId,
      toZoneId: mv.toZoneId,
      zoneId: mv.toZoneId,
      enemyId: mv.enemyId,
    });
    return {
      enemyId: mv.enemyId,
      typeId: mv.typeId,
      fromZoneId: mv.fromZoneId,
      toZoneId: mv.toZoneId,
      step: mv.step,
    };
  });
}

export function collectAttacksAndDeaths(
  roundResolution: RoundResolution,
  state: SoloMatchState,
  current: SoloMatchState,
  prevHealthByChar: Map<string, number>,
  events: DebugSimulationEvent[],
): string[] {
  for (const atk of roundResolution?.enemyAttacks ?? []) {
    const survivorName =
      current.match.characterDefinitions[atk.targetSurvivorId]?.name ?? atk.targetSurvivorId;
    let armorNote = "sem armadura";
    if (atk.armorIgnored === true) armorNote = "ignora armadura";
    else if (atk.blockedByArmor === true)
      armorNote = `bloqueado pela armadura (${atk.armorThreshold}+)`;
    else if (atk.armorThreshold !== null && atk.armorThreshold !== undefined) {
      armorNote = `armadura ${atk.armorThreshold}+ [${(atk.armorRolls ?? []).join(", ")}]`;
    }
    events.push({
      id: nextEventId("full-atk"),
      category: "attack",
      title: `Zumbi (${atk.enemyId}) atacou ${survivorName}`,
      detail: `Zona ${atk.zoneId} · Dano: ${atk.damageApplied} (${armorNote}) · HP: ${atk.remainingHealth}`,
      zoneId: atk.zoneId,
      enemyId: atk.enemyId,
      survivorId: atk.targetSurvivorId,
    });
  }
  const newlyDeadSurvivorIds: string[] = [];
  for (const [charId, ch] of Object.entries(current.match.characters)) {
    if ((prevHealthByChar.get(charId) ?? 0) > 0 && ch.health <= 0) {
      newlyDeadSurvivorIds.push(charId);
      const name = current.match.characterDefinitions[charId]?.name ?? charId;
      events.push({
        id: nextEventId("full-death"),
        category: "death",
        title: `${name} morreu!`,
        detail: `Eliminado na Rodada ${roundResolution?.roundCompleted ?? state.match.round}. Inventário descartado.`,
        zoneId: ch.zoneId,
        survivorId: charId,
      });
    }
  }
  return newlyDeadSurvivorIds;
}

function buildFallbackDrawnCards(
  cardIds: readonly string[],
  current: SoloMatchState,
  dangerLevelBefore: ReturnType<typeof highestDangerLevel>,
): DebugDrawnCardView[] {
  const activeTokens = current.spawnTokens.filter((t) => t.active);
  const cards: DebugDrawnCardView[] = [];
  for (const [idx, cardId] of cardIds.entries()) {
    const card = current.zombieDeck.cardsById[cardId];
    if (card === undefined) continue;
    const zoneId =
      activeTokens[idx % Math.max(1, activeTokens.length)]?.zoneId ??
      current.match.spawnZones[0] ??
      "";
    cards.push({
      card,
      zoneId,
      dangerLevel: dangerLevelBefore,
      wrapAroundPass: idx >= activeTokens.length,
      reshuffledBeforeDraw: false,
      effectSummary: formatZombieCardEffect(card, dangerLevelBefore),
      spawnedCount: 0,
      spawnedEnemyIds: [],
    });
  }
  return cards;
}

export function collectDrawnCardViews(
  roundResolution: RoundResolution,
  current: SoloMatchState,
  dangerLevelBefore: ReturnType<typeof highestDangerLevel>,
  events: DebugSimulationEvent[],
): DebugDrawnCardView[] {
  const cards: DebugDrawnCardView[] = [];
  if (roundResolution?.drawnSpawnCards) {
    for (const rec of roundResolution.drawnSpawnCards) {
      const card = current.zombieDeck.cardsById[rec.cardId];
      if (card === undefined) continue;
      cards.push({
        card,
        zoneId: rec.zoneId,
        dangerLevel: dangerLevelBefore,
        wrapAroundPass: rec.wrapAroundPass,
        reshuffledBeforeDraw: rec.reshuffledBeforeDraw,
        effectSummary: formatZombieCardEffect(card, dangerLevelBefore),
        spawnedCount: rec.spawnedEnemyIds.length,
        spawnedEnemyIds: rec.spawnedEnemyIds,
      });
    }
  } else {
    cards.push(
      ...buildFallbackDrawnCards(
        roundResolution?.drawnSpawnCardIds ?? [],
        current,
        dangerLevelBefore,
      ),
    );
  }
  for (const cardView of cards) {
    events.push({
      id: nextEventId("full-card"),
      category: "card",
      title: `Carta comprada: ${cardView.card.id} (${cardView.card.labelPt})`,
      detail: `Nível ${cardView.dangerLevel.toUpperCase()}: ${cardView.effectSummary}`,
      zoneId: cardView.zoneId,
      cardId: cardView.card.id,
    });
  }
  return cards;
}
