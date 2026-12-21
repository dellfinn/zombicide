import { startSurvivorTurn } from "../../../characters/index.ts";
import { reloadAllWeaponsEndPhase } from "../../../combat/index.ts";
import type { SpawnStepResult } from "../../../spawning/index.ts";
import type {
  SoloCommandResult,
  SoloMatchState,
  SoloRoundResolution,
  SoloSpawnedEnemySummary,
} from "../../types.ts";
import { isSurvivorEscaped, syncNavigationEntities } from "../stateSync.ts";
import { buildReloadableWeaponsList } from "../weapons.ts";
import { buildDrawnSpawnCards, type RoundWorkingState } from "./turnRoundPhaseHelpers.ts";

export interface FinalizeEndRoundParams {
  readonly state: SoloMatchState;
  readonly working: RoundWorkingState;
  readonly finalMission: SoloMatchState["match"]["mission"];
  readonly nextPressure: SoloMatchState["match"]["pressure"];
  readonly spawnStepRes: SpawnStepResult;
  readonly spawnedSummaries: readonly SoloSpawnedEnemySummary[];
  readonly extraActivationsResolved: readonly string[];
  readonly rngCallsConsumed: number;
}

function refreshSurvivorsAndFirstPlayer(
  state: SoloMatchState,
  working: RoundWorkingState,
  finalMission: SoloMatchState["match"]["mission"],
) {
  for (const p of state.match.participants) {
    const ch = working.characters[p.characterId];
    const def = state.match.characterDefinitions[p.characterId];
    if (
      ch !== undefined &&
      ch.health > 0 &&
      !isSurvivorEscaped(finalMission, p.characterId) &&
      def !== undefined
    ) {
      working.characters[p.characterId] = startSurvivorTurn(ch, def.baseActionsPerTurn);
    }
  }
  const aliveNext = state.match.turnOrder.filter((pid) => {
    const p = state.match.participants.find((item) => item.playerId === pid);
    return (
      p !== undefined &&
      working.characters[p.characterId].health > 0 &&
      !isSurvivorEscaped(finalMission, p.characterId)
    );
  });
  const nextFirstPlayerIndex =
    aliveNext.length > 0 ? (state.firstPlayerIndex + 1) % aliveNext.length : 0;
  const nextFirstPlayerId = aliveNext[nextFirstPlayerIndex] ?? state.match.turnOrder[0];
  return { nextFirstPlayerIndex, nextFirstPlayerId };
}

function buildRoundResolutionRecord(
  params: FinalizeEndRoundParams,
  reloadedWeaponIds: readonly string[],
  nextFirstPlayerId: string,
): SoloRoundResolution {
  const {
    state,
    working,
    finalMission,
    nextPressure,
    spawnStepRes,
    spawnedSummaries,
    extraActivationsResolved,
  } = params;
  return {
    roundCompleted: state.match.round,
    nextRound: finalMission.round,
    activatedEnemyCount: working.totalActivatedCount,
    enemyAttacks: working.enemyAttacks,
    enemyMoves: working.enemyMoves,
    extinguishedLights: working.extinguishedLights,
    spawnedEnemies: spawnedSummaries,
    drawnSpawnCardIds: spawnStepRes.drawnCards.map((c) => c.cardId),
    drawnSpawnCards: buildDrawnSpawnCards(spawnStepRes),
    extraActivations: extraActivationsResolved,
    escapedNecromancerIds: working.escapedNecromancerIds,
    splitCount: working.totalSplits,
    reloadedWeaponIds,
    nextFirstPlayerId,
    pressureLevel: nextPressure.level,
    missionStatus: finalMission.status,
  };
}

function formatEndRoundMessage(
  roundCompleted: number,
  activatedEnemyCount: number,
  attackCount: number,
  spawnCount: number,
  extraActivations: readonly string[],
): string {
  const attackSummary = attackCount > 0 ? ` ${attackCount} ataque(s) contra sobreviventes.` : "";
  const spawnSummary = spawnCount > 0 ? ` ${spawnCount} reforço(s) surgiram.` : "";
  const extraSummary =
    extraActivations.length > 0 ? ` Ativação extra: ${extraActivations.join(", ")}!` : "";
  return `Fim da Rodada ${roundCompleted}. Fase dos Zumbis (${activatedEnemyCount} ativação(ões)).${attackSummary}${spawnSummary}${extraSummary}`;
}

function buildNextRoundMatch(
  params: FinalizeEndRoundParams,
  nextFirstPlayerId: string,
): SoloMatchState["match"] {
  const { state, working, finalMission, nextPressure } = params;
  return {
    ...state.match,
    revision: state.match.revision + 1,
    round: finalMission.round,
    activePlayerId: nextFirstPlayerId,
    navigation: syncNavigationEntities(
      state.match.navigation,
      working.characters,
      nextFirstPlayerId,
    ),
    mission: finalMission,
    pressure: nextPressure,
    characters: working.characters,
    inventories: working.inventories,
    equipmentDeck: working.deck,
    spawning: working.spawning,
    enemies: working.enemies,
    spawnZones: working.spawnTokens.filter((t) => t.active).map((t) => t.zoneId),
    noiseByZone: {},
    completedTurnPlayerIds: [],
    searchedThisTurnByChar: {},
    freeMoveUsedByChar: {},
  };
}

export function finalizeEndRoundState(params: FinalizeEndRoundParams): SoloCommandResult {
  const { state, working, finalMission, spawnedSummaries, extraActivationsResolved } = params;
  const endPhaseReloadRes = reloadAllWeaponsEndPhase(buildReloadableWeaponsList(state));
  const { nextFirstPlayerIndex, nextFirstPlayerId } = refreshSurvivorsAndFirstPlayer(
    state,
    working,
    finalMission,
  );
  const roundResolution = buildRoundResolutionRecord(
    params,
    endPhaseReloadRes.reloadedWeaponIds,
    nextFirstPlayerId,
  );
  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed: params.rngCallsConsumed,
    firstPlayerIndex: nextFirstPlayerIndex,
    zombieDeck: working.zombieDeck,
    spawnTokens: working.spawnTokens,
    unloadedWeaponIds: [],
    castEnchantmentCopyIdsThisTurn: [],
    invisibleSurvivorIds: [],
    speedBonusMovesByChar: {},
    freeReorganizeAllowedForCharId: null,
    activatedPlayerIdsThisRound: [],
    match: buildNextRoundMatch(params, nextFirstPlayerId),
    stats: { ...state.stats, roundsCompleted: state.stats.roundsCompleted + 1 },
    lastRoundResolution: roundResolution,
  };
  const msg = formatEndRoundMessage(
    state.match.round,
    roundResolution.activatedEnemyCount,
    working.enemyAttacks.length,
    spawnedSummaries.length,
    extraActivationsResolved,
  );
  return { ok: true, state: nextState, roundResolution, message: msg };
}
