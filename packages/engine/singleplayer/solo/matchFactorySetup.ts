import {
  CORE_SURVIVOR_DEFINITIONS,
  createSurvivorState,
  isCoreSurvivorId,
  type CharacterDefinition,
  type CharacterState,
} from "../../characters/index.ts";
import type { EnemyState } from "../../enemies/index.ts";
import { createSeededRandom } from "../../random/index.ts";
import { getScenarioSpec, type PlayableMatchState } from "../../scenarios/index.ts";
import {
  applySevenPlusSurvivorsScaling,
  BLACK_PLAGUE_ZOMBIE_DECK,
  createZombieDeckState,
  resolveSpawn,
  type BoardSpawnToken,
  type SpawnState,
  type ZombieDeckState,
} from "../../spawning/index.ts";
import type { SoloDifficulty, SoloDifficultyMeta, SoloMatchConfig } from "../types.ts";

function createExtraSurvivorDef(id: string, index: number): CharacterDefinition {
  return {
    id,
    name: `Sobrevivente ${index}`,
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: ["short-sword"],
    skills: [
      {
        id: "plus_1_die_combat",
        skillId: "plus_1_die_combat",
        name: "+1 dado: Combate",
        description: "Adiciona +1 dado em ataques de combate.",
        trigger: "before_attack",
        unlockAt: "blue",
        effect: { kind: "bonus_dice", value: 1 },
      },
      {
        id: "plus_1_action",
        skillId: "plus_1_action",
        name: "+1 Ação",
        description: "+1 ação no início do turno.",
        trigger: "on_turn_start",
        unlockAt: "yellow",
        effect: { kind: "bonus_actions", value: 1 },
      },
    ],
  };
}

export function buildCharacterCatalog(
  config: SoloMatchConfig,
  requestedIds: readonly string[],
): CharacterDefinition[] {
  const baseCatalog: CharacterDefinition[] =
    config.characterCatalog !== undefined
      ? [...config.characterCatalog]
      : Object.values(CORE_SURVIVOR_DEFINITIONS);
  const catalogIds = new Set(baseCatalog.map((c) => c.id));
  let extraCounter = baseCatalog.length + 1;
  for (const id of requestedIds) {
    if (!catalogIds.has(id)) {
      baseCatalog.push(createExtraSurvivorDef(id, extraCounter));
      catalogIds.add(id);
      extraCounter += 1;
    }
  }
  return baseCatalog;
}

export function upgradeCoreSurvivors(
  baseMatch: PlayableMatchState,
): Record<string, CharacterState> {
  const upgraded: Record<string, CharacterState> = { ...baseMatch.characters };
  for (const p of baseMatch.participants) {
    if (isCoreSurvivorId(p.characterId)) {
      const prev = baseMatch.characters[p.characterId];
      if (prev !== undefined) {
        upgraded[p.characterId] = createSurvivorState(p.characterId, {
          controllerId: prev.controllerId,
          zoneId: prev.zoneId,
          xp: prev.xp,
          pressureLevel: prev.pressureLevel,
        });
      }
    }
  }
  return upgraded;
}

export function createInitialZombieDeck(
  baseMatch: PlayableMatchState,
  seed: number,
): ZombieDeckState {
  const excludeNecro = baseMatch.missionDefinition.officialQuest?.excludeNecromancerCards === true;
  const deckCards = excludeNecro
    ? BLACK_PLAGUE_ZOMBIE_DECK.filter((c) => c.category !== "necromancer")
    : BLACK_PLAGUE_ZOMBIE_DECK;
  const zombieDeckRng = createSeededRandom(seed ^ 0x5a01b1e);
  return createZombieDeckState({
    cards: deckCards,
    random: zombieDeckRng,
    shuffle: true,
  });
}

export function buildInitialSpawnTokens(
  baseMatch: PlayableMatchState,
  participantCount: number,
): BoardSpawnToken[] {
  let spawnTokens: BoardSpawnToken[] = baseMatch.spawnZones.map((zoneId, idx) => ({
    id: `spawn-std-${idx + 1}`,
    zoneId,
    kind: "standard",
    color: "red",
    active: true,
    clockwiseOrder: idx,
  }));

  for (const cs of baseMatch.missionDefinition.coloredSpawnZones ?? []) {
    spawnTokens.push({
      id: `spawn-colored-${cs.color}-${cs.zoneId}`,
      zoneId: cs.zoneId,
      kind: "colored",
      color: cs.color,
      active: cs.initiallyActive,
      clockwiseOrder: spawnTokens.length,
    });
  }

  if (participantCount >= 7) {
    spawnTokens = [...applySevenPlusSurvivorsScaling(spawnTokens, participantCount)];
  }
  return spawnTokens;
}

function appendSpawnBatch(
  spawning: SpawnState,
  enemyDefs: PlayableMatchState["enemyDefinitions"],
  enemies: EnemyState[],
  typeId: EnemyState["typeId"],
  zoneId: string,
  count: number,
): SpawnState {
  const res = resolveSpawn(spawning, {
    typeId,
    zoneId,
    count,
    exhaustionPolicy: "cap_to_available",
  });
  if (!res.ok) return spawning;
  for (const rec of res.spawnedEnemies) {
    enemies.push({
      id: rec.id,
      typeId: rec.typeId,
      zoneId: rec.zoneId,
      health: enemyDefs[rec.typeId]?.maxHealth ?? 1,
    });
  }
  return res.state;
}

export function spawnInitialMatchEnemies(
  baseMatch: PlayableMatchState,
  config: SoloMatchConfig,
  difficulty: SoloDifficulty,
  meta: SoloDifficultyMeta,
): { readonly spawning: SpawnState; readonly initialEnemies: EnemyState[] } {
  let spawning = baseMatch.spawning;
  const initialEnemies: EnemyState[] = [];
  const specInitialEnemies = getScenarioSpec(baseMatch.scenarioNumber).initialEnemies ?? [];

  for (const preset of specInitialEnemies) {
    spawning = appendSpawnBatch(
      spawning,
      baseMatch.enemyDefinitions,
      initialEnemies,
      preset.typeId,
      preset.zoneId,
      1,
    );
  }

  const shouldSpawnGenericWave =
    config.skipDifficultyInitialWave !== true &&
    (specInitialEnemies.length === 0 || difficulty !== "normal");

  if (shouldSpawnGenericWave) {
    for (const zoneId of baseMatch.spawnZones.slice(0, 2)) {
      spawning = appendSpawnBatch(
        spawning,
        baseMatch.enemyDefinitions,
        initialEnemies,
        "walker",
        zoneId,
        meta.initialWalkersPerZone,
      );
    }
    const runnerZone = baseMatch.spawnZones.at(-1);
    if (meta.initialRunners > 0 && runnerZone !== undefined) {
      spawning = appendSpawnBatch(
        spawning,
        baseMatch.enemyDefinitions,
        initialEnemies,
        "runner",
        runnerZone,
        meta.initialRunners,
      );
    }
  }
  return { spawning, initialEnemies };
}
