import type { CharacterState } from "../../characters/index.ts";
import { BLACK_PLAGUE_ENEMY_DEFINITIONS, type EnemyState } from "../../enemies/index.ts";
import { checkInventoryConservation } from "../../inventory/index.ts";
import {
  DEFAULT_CHARACTER_CATALOG,
  createPlayableMatch,
  type PlayableMatchState,
} from "../../scenarios/index.ts";
import {
  checkPoolConservation,
  type BoardSpawnToken,
  type SpawnState,
  type ZombieDeckState,
} from "../../spawning/index.ts";
import type {
  SoloDifficulty,
  SoloDifficultyMeta,
  SoloMatchConfig,
  SoloMatchState,
} from "../types.ts";
import {
  buildCharacterCatalog,
  buildInitialSpawnTokens,
  createInitialZombieDeck,
  spawnInitialMatchEnemies,
  upgradeCoreSurvivors,
} from "./matchFactorySetup.ts";
import { syncNavigationEntities } from "./stateSync.ts";

export const SOLO_SCHEMA_VERSION = 1 as const;

export const SOLO_DIFFICULTY_META: Readonly<Record<SoloDifficulty, SoloDifficultyMeta>> = {
  normal: {
    id: "normal",
    label: "Normal",
    summary: "Hordas equilibradas para explorar o cenário e aprender o ritmo tático.",
    initialWalkersPerZone: 1,
    initialRunners: 0,
    extraSpawnsPerWave: 0,
  },
  veteran: {
    id: "veteran",
    label: "Veterano",
    summary: "Mais zumbis desde a rodada 1 e ondas mais intensas em níveis maiores.",
    initialWalkersPerZone: 1,
    initialRunners: 1,
    extraSpawnsPerWave: 1,
  },
  nightmare: {
    id: "nightmare",
    label: "Pesadelo",
    summary: "Cerco implacável desde o início; exige coordenação precisa do esquadrão.",
    initialWalkersPerZone: 2,
    initialRunners: 1,
    extraSpawnsPerWave: 2,
  },
};

export function getSoloDifficultyMeta(difficulty: SoloDifficulty): SoloDifficultyMeta {
  return SOLO_DIFFICULTY_META[difficulty];
}

function validateRequestedCharacterIds(config: SoloMatchConfig): readonly string[] {
  const requestedIds =
    config.characterIds.length > 0
      ? config.characterIds
      : DEFAULT_CHARACTER_CATALOG.slice(0, 3).map((c) => c.id);
  if (requestedIds.length === 0) {
    throw new Error("Modo single player exige ao menos 1 sobrevivente.");
  }
  if (new Set(requestedIds).size !== requestedIds.length) {
    throw new Error("Não é permitido selecionar sobreviventes duplicados no modo single player.");
  }
  return requestedIds;
}

const INITIAL_SOLO_RUNTIME_FIELDS = {
  rngCallsConsumed: 0,
  stats: {
    enemiesEliminated: 0,
    totalXpEarned: 0,
    searchesPerformed: 0,
    doorsOpened: 0,
    roundsCompleted: 0,
  },
  lastCombat: null,
  lastDoorAttempt: null,
  lastRoundResolution: null,
  firstPlayerIndex: 0,
  dragonBileTokens: [] as SoloMatchState["dragonBileTokens"],
  unloadedWeaponIds: [] as SoloMatchState["unloadedWeaponIds"],
  castEnchantmentCopyIdsThisTurn: [] as SoloMatchState["castEnchantmentCopyIdsThisTurn"],
  invisibleSurvivorIds: [] as SoloMatchState["invisibleSurvivorIds"],
  speedBonusMovesByChar: {} as SoloMatchState["speedBonusMovesByChar"],
  pendingNecromancerKillRewards: [] as SoloMatchState["pendingNecromancerKillRewards"],
  pendingSearchLoot: null,
  freeReorganizeAllowedForCharId: null,
  activatedPlayerIdsThisRound: [] as SoloMatchState["activatedPlayerIdsThisRound"],
};

function assertSetupConservation(baseMatch: PlayableMatchState, spawning: SpawnState): void {
  const poolCheck = checkPoolConservation(spawning);
  if (!poolCheck.valid) {
    throw new Error(
      `Falha de conservação de miniaturas no setup solo: ${poolCheck.violations.join(" | ")}`,
    );
  }
  const cardCheck = checkInventoryConservation(
    baseMatch.equipmentDeck,
    Object.values(baseMatch.inventories),
    baseMatch.conservation.expectedEquipmentCards,
  );
  if (!cardCheck.valid) {
    throw new Error("Falha de conservação de cartas no setup solo.");
  }
}

function assembleInitialSoloState(params: {
  readonly difficulty: SoloDifficulty;
  readonly baseMatch: PlayableMatchState;
  readonly upgradedCharacters: Record<string, CharacterState>;
  readonly spawning: SpawnState;
  readonly initialEnemies: EnemyState[];
  readonly zombieDeck: ZombieDeckState;
  readonly spawnTokens: BoardSpawnToken[];
}): SoloMatchState {
  const { difficulty, baseMatch, upgradedCharacters, spawning, initialEnemies } = params;
  return {
    ...INITIAL_SOLO_RUNTIME_FIELDS,
    mode: "singleplayer",
    difficulty,
    zombieDeck: params.zombieDeck,
    spawnTokens: params.spawnTokens,
    match: {
      ...baseMatch,
      navigation: syncNavigationEntities(
        baseMatch.navigation,
        upgradedCharacters,
        baseMatch.activePlayerId,
      ),
      characters: upgradedCharacters,
      enemyDefinitions: { ...baseMatch.enemyDefinitions, ...BLACK_PLAGUE_ENEMY_DEFINITIONS },
      spawning,
      enemies: initialEnemies,
    },
  };
}

/**
 * Cria uma partida Single Player pura, determinística e pronta para jogar,
 * suportando 1 a 9+ sobreviventes, distribuição cooperativa de equipamento inicial,
 * baralho oficial de 54 cartas de Zumbi e todas as 10 categorias de regras Black Plague.
 */
export function createSoloMatch(config: SoloMatchConfig): SoloMatchState {
  const difficulty: SoloDifficulty = config.difficulty ?? "normal";
  const meta = SOLO_DIFFICULTY_META[difficulty];
  const requestedIds = validateRequestedCharacterIds(config);
  const seed = config.seed !== undefined && Number.isInteger(config.seed) ? config.seed : 2026;
  const baseCatalog = buildCharacterCatalog(config, requestedIds);
  const participants = requestedIds.map((characterId, idx) => ({
    playerId: `solo-${idx + 1}`,
    characterId,
  }));

  const baseMatch = createPlayableMatch({
    scenarioId: config.scenarioId,
    seed,
    participants,
    matchId: config.matchId ?? `solo-${String(config.scenarioId)}-${seed}`,
    characterCatalog: structuredClone(baseCatalog),
    ...(config.startingEquipmentAssignment !== undefined
      ? { startingEquipmentAssignment: config.startingEquipmentAssignment }
      : {}),
  });

  const upgradedCharacters = upgradeCoreSurvivors(baseMatch);
  const zombieDeck = createInitialZombieDeck(baseMatch, seed);
  const spawnTokens = buildInitialSpawnTokens(baseMatch, participants.length);
  const { spawning, initialEnemies } = spawnInitialMatchEnemies(
    baseMatch,
    config,
    difficulty,
    meta,
  );
  assertSetupConservation(baseMatch, spawning);

  return assembleInitialSoloState({
    difficulty,
    baseMatch,
    upgradedCharacters,
    spawning,
    initialEnemies,
    zombieDeck,
    spawnTokens,
  });
}
