import type { SpecialSkillActionRequest } from "../../../../packages/engine/characters/index.ts";
import type { ZoneId } from "../../../../packages/engine/navigation/index.ts";
import type { PlayableMatchState } from "../../../../packages/engine/scenarios/index.ts";
import {
  formatZombieCardEffect,
  type DebugDrawnCardView,
  type SoloMatchState,
  type SoloRoundResolution,
} from "../../../../packages/engine/singleplayer/index.ts";

export function buildSurvivorNamesById(match: PlayableMatchState): Record<string, string> {
  const survivorNamesById: Record<string, string> = {};
  for (const p of match.participants) {
    survivorNamesById[p.characterId] =
      match.characterDefinitions[p.characterId]?.name ?? p.displayName;
  }
  return survivorNamesById;
}

export function buildRoundDrawnCardsView(
  rr: Pick<SoloRoundResolution, "drawnSpawnCards" | "drawnSpawnCardIds">,
  nextState: SoloMatchState,
): DebugDrawnCardView[] {
  const dangerOrder = ["blue", "yellow", "orange", "red"] as const;
  let maxRank = 0;
  for (const ch of Object.values(nextState.match.characters)) {
    if (ch.health <= 0) continue;
    const r = dangerOrder.indexOf(ch.dangerLevel);
    if (r > maxRank) maxRank = r;
  }
  const dangerLevel = dangerOrder[maxRank] ?? "blue";
  const activeZones = nextState.spawnTokens.filter((t) => t.active).map((t) => t.zoneId);

  if (rr.drawnSpawnCards) {
    return rr.drawnSpawnCards
      .map((rec): DebugDrawnCardView | null => {
        if (!Object.hasOwn(nextState.zombieDeck.cardsById, rec.cardId)) return null;
        const card = nextState.zombieDeck.cardsById[rec.cardId];
        return {
          card,
          zoneId: rec.zoneId,
          dangerLevel,
          wrapAroundPass: rec.wrapAroundPass,
          reshuffledBeforeDraw: rec.reshuffledBeforeDraw,
          effectSummary: formatZombieCardEffect(card, dangerLevel),
          spawnedCount: rec.spawnedEnemyIds.length,
          spawnedEnemyIds: rec.spawnedEnemyIds,
        };
      })
      .filter((item): item is DebugDrawnCardView => item !== null);
  }

  return (rr.drawnSpawnCardIds ?? [])
    .map((cardId, idx): DebugDrawnCardView | null => {
      if (!Object.hasOwn(nextState.zombieDeck.cardsById, cardId)) return null;
      const card = nextState.zombieDeck.cardsById[cardId];
      const zoneId =
        activeZones[idx % Math.max(1, activeZones.length)] ?? nextState.match.spawnZones[0] ?? "";
      return {
        card,
        zoneId,
        dangerLevel,
        wrapAroundPass: idx >= activeZones.length,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(card, dangerLevel),
        spawnedCount: 0,
        spawnedEnemyIds: [],
      };
    })
    .filter((item): item is DebugDrawnCardView => item !== null);
}

export function buildSpecialSkillActionRequest(params: {
  readonly skillId: string;
  readonly targetZoneId: ZoneId;
  readonly distance: number;
  readonly targetZoneZombieCount: number;
  readonly zombiesInOrigin: number;
  readonly hasLineOfSight: boolean;
}): SpecialSkillActionRequest | null {
  const {
    skillId,
    targetZoneId,
    distance,
    targetZoneZombieCount,
    zombiesInOrigin,
    hasLineOfSight,
  } = params;

  if (
    skillId === "bloodlust_melee" ||
    skillId === "bloodlust_ranged" ||
    skillId === "bloodlust_magic" ||
    skillId === "bloodlust_combat"
  ) {
    return {
      skillId,
      targetZoneId,
      distance,
      targetZoneZombieCount,
    };
  }
  if (skillId === "charge") {
    return {
      skillId: "charge",
      targetZoneId,
      distance,
      targetZoneZombieCount,
    };
  }
  if (skillId === "sprint") {
    return {
      skillId: "sprint",
      targetZoneId,
      distance,
    };
  }
  if (skillId === "jump") {
    return {
      skillId: "jump",
      targetZoneId,
      distance,
      hasLineOfSight,
      startingZoneZombieCount: zombiesInOrigin,
    };
  }
  if (skillId === "shove") {
    return {
      skillId: "shove",
      targetZoneId,
      distance,
      hasClearPath: true,
      zombiesInCurrentZone: zombiesInOrigin,
    };
  }
  if (skillId === "taunt") {
    return {
      skillId: "taunt",
      targetZoneId,
      hasLineOfSight,
      zombiesInTargetZone: targetZoneZombieCount,
    };
  }
  if (skillId === "loud") {
    return { skillId: "loud" };
  }
  return null;
}

export function formatZombiePhaseSummary(
  rr: Pick<
    SoloRoundResolution,
    "roundCompleted" | "activatedEnemyCount" | "enemyAttacks" | "spawnedEnemies"
  >,
): string {
  return `Fase dos Zumbis (Rodada ${rr.roundCompleted}): ${rr.activatedEnemyCount} ativação(ões), ${rr.enemyAttacks.length} ataque(s), ${rr.spawnedEnemies.length} reforço(s).`;
}
