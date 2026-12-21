import { startSurvivorTurn, type CharacterState } from "../../characters/index.ts";
import { reloadAllWeaponsEndPhase } from "../../combat/index.ts";
import { applyMissionCommand } from "../../missions/index.ts";
import { dispatchSoloCommand } from "../solo.ts";
import {
  highestDangerLevel,
  syncMissionSurvivors,
  syncNavigationEntities,
} from "../solo/stateSync.ts";
import { buildReloadableWeaponsList } from "../solo/weapons.ts";
import type { SoloMatchState } from "../types.ts";
import {
  collectAttacksAndDeaths,
  collectDrawnCardViews,
  collectRoundMoves,
  type RoundResolution,
} from "./roundRunnerHelpers.ts";
import {
  emptyResult,
  getEnemyTypeLabelPt,
  nextEventId,
  type DebugSimulationEvent,
  type DebugStepSummary,
} from "./types.ts";

function restoreLivingSurvivors(state: SoloMatchState) {
  const characters: Record<string, CharacterState> = { ...state.match.characters };
  for (const p of state.match.participants) {
    const ch = characters[p.characterId];
    const def = state.match.characterDefinitions[p.characterId];
    if (ch !== undefined && ch.health > 0 && def !== undefined) {
      characters[p.characterId] = startSurvivorTurn(ch, def.baseActionsPerTurn);
    }
  }
  const aliveTurnOrder = state.match.turnOrder.filter((pid) => {
    const p = state.match.participants.find((item) => item.playerId === pid);
    return p ? characters[p.characterId].health > 0 : false;
  });
  const nextFirstPlayerIndex =
    aliveTurnOrder.length > 0 ? (state.firstPlayerIndex + 1) % aliveTurnOrder.length : 0;
  const nextFirstPlayerId = aliveTurnOrder[nextFirstPlayerIndex] ?? state.match.turnOrder[0];
  return { characters, nextFirstPlayerIndex, nextFirstPlayerId };
}

/**
 * Executa isoladamente o Passo 3 (End Phase): recarga gratuita de armas, restaura ações (PA),
 * limpa fichas de ruído/invisibilidade, rotaciona First Player Token e avança a rodada.
 */
export function debugRunEndPhase(state: SoloMatchState): DebugStepSummary {
  const reloadRes = reloadAllWeaponsEndPhase(buildReloadableWeaponsList(state));
  const { characters, nextFirstPlayerIndex, nextFirstPlayerId } = restoreLivingSurvivors(state);
  const syncedMission = syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens);
  const endRoundRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
    type: "END_ROUND",
  });
  const finalMission = endRoundRes.ok
    ? endRoundRes.state
    : { ...syncedMission, round: state.match.round + 1 };

  const nextState: SoloMatchState = {
    ...state,
    firstPlayerIndex: nextFirstPlayerIndex,
    unloadedWeaponIds: [],
    castEnchantmentCopyIdsThisTurn: [],
    invisibleSurvivorIds: [],
    speedBonusMovesByChar: {},
    freeReorganizeAllowedForCharId: null,
    activatedPlayerIdsThisRound: [],
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      round: finalMission.round,
      activePlayerId: nextFirstPlayerId,
      navigation: syncNavigationEntities(state.match.navigation, characters, nextFirstPlayerId),
      mission: finalMission,
      characters,
      noiseByZone: {},
      completedTurnPlayerIds: [],
      searchedThisTurnByChar: {},
      freeMoveUsedByChar: {},
    },
    stats: { ...state.stats, roundsCompleted: state.stats.roundsCompleted + 1 },
  };

  const nextFirst = state.match.participants.find((p) => p.playerId === nextFirstPlayerId);
  const msg = `Passo 3 (End Phase): Rodada ${finalMission.round} iniciada · 1º Jogador: ${nextFirst?.displayName ?? nextFirstPlayerId} · Ruído limpo · ${reloadRes.reloadedWeaponIds.length} arma(s) recarregada(s).`;
  return emptyResult(nextState, msg, true, [
    {
      id: nextEventId("end-phase"),
      category: "phase",
      title: `End Phase → Rodada ${finalMission.round}`,
      detail: msg,
    },
  ]);
}

function advanceUntilRoundResolution(state: SoloMatchState): {
  readonly ok: boolean;
  readonly state: SoloMatchState;
  readonly roundResolution?: RoundResolution;
  readonly errorMessage?: string;
} {
  let current = state;
  const maxTurns = Math.max(12, state.match.participants.length + 2);
  for (
    let guard = 0;
    guard < maxTurns && current.match.mission.status === "in_progress";
    guard += 1
  ) {
    const res = dispatchSoloCommand(current, { type: "end_turn" });
    if (!res.ok) return { ok: false, state: current, errorMessage: res.message };
    current = res.state;
    if (res.roundResolution)
      return { ok: true, state: current, roundResolution: res.roundResolution };
  }
  return { ok: true, state: current };
}

function appendSpawnEvents(
  spawned: readonly NonNullable<RoundResolution>["spawnedEnemies"][number][],
  events: DebugSimulationEvent[],
): void {
  for (const sp of spawned) {
    events.push({
      id: nextEventId("full-spawn"),
      category: "spawn",
      title: `Reforço: ${getEnemyTypeLabelPt(sp.typeId)} em ${sp.zoneId}`,
      detail: `Inimigo ${sp.id} entrou no tabuleiro.`,
      zoneId: sp.zoneId,
      enemyId: sp.id,
    });
  }
}

function buildFullRoundSummary(
  current: SoloMatchState,
  roundResolution: RoundResolution | undefined,
  enemyMoves: ReturnType<typeof collectRoundMoves>,
  newlyDeadSurvivorIds: readonly string[],
  drawnCards: ReturnType<typeof collectDrawnCardViews>,
  events: DebugSimulationEvent[],
): DebugStepSummary {
  const spawned = roundResolution?.spawnedEnemies ?? [];
  appendSpawnEvents(spawned, events);
  const attacks = roundResolution?.enemyAttacks ?? [];
  const msg = roundResolution
    ? `Fim da Rodada ${roundResolution.roundCompleted} → Rodada ${roundResolution.nextRound}: ${roundResolution.activatedEnemyCount} ativação(ões), ${attacks.length} ataque(s), ${enemyMoves.length} movimento(s), ${drawnCards.length} carta(s), ${spawned.length} reforço(s).`
    : "Fim de rodada executado.";
  events.push({
    id: nextEventId("full-phase"),
    category: "phase",
    title: `Rodada ${current.match.round} iniciada`,
    detail: msg,
  });
  return {
    ok: true,
    state: current,
    message: msg,
    events,
    drawnCards,
    enemyMoves,
    enemyAttacks: attacks,
    spawnedEnemies: spawned,
    newlyDeadSurvivorIds,
    extraActivations: roundResolution?.extraActivations ?? [],
  };
}

/**
 * Simula o fim de rodada completo usando o comando real `end_turn` do motor (`dispatchSoloCommand`),
 * passando os turnos restantes dos sobreviventes até acionar toda a Fase dos Zumbis + Spawn + End Phase.
 */
export function debugRunFullRoundEnd(state: SoloMatchState): DebugStepSummary {
  if (state.match.mission.status !== "in_progress") {
    return emptyResult(
      state,
      `Partida já encerrada (${state.match.mission.status}). Reinicie um preset para simular novamente.`,
      false,
    );
  }
  const prevEnemiesById = new Map(state.match.enemies.map((e) => [e.id, e]));
  const prevHealthByChar = new Map(
    Object.entries(state.match.characters).map(([id, c]) => [id, c.health]),
  );
  const dangerLevelBefore = highestDangerLevel(Object.values(state.match.characters));
  const advanced = advanceUntilRoundResolution(state);
  if (!advanced.ok) return emptyResult(advanced.state, advanced.errorMessage ?? "Erro.", false);

  const { state: current, roundResolution } = advanced;
  const events: DebugSimulationEvent[] = [];
  const enemyMoves = collectRoundMoves(roundResolution, current, prevEnemiesById, events);
  const newlyDeadSurvivorIds = collectAttacksAndDeaths(
    roundResolution,
    state,
    current,
    prevHealthByChar,
    events,
  );
  const drawnCards = collectDrawnCardViews(roundResolution, current, dangerLevelBefore, events);
  return buildFullRoundSummary(
    current,
    roundResolution,
    enemyMoves,
    newlyDeadSurvivorIds,
    drawnCards,
    events,
  );
}
