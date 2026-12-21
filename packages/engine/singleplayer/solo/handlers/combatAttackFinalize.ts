import {
  awardSurvivorXp,
  getSurvivorCombatModifiers,
  resolveAfterAttackHook,
  type CharacterState,
} from "../../../characters/index.ts";
import type { AttackKind, resolveCombatAttack } from "../../../combat/index.ts";
import type { EnemyState } from "../../../enemies/index.ts";
import { applyMissionCommand, evaluateMissionOutcome } from "../../../missions/index.ts";
import { returnSpawnedEnemyToReserve } from "../../../spawning/index.ts";
import type { SoloCombatSummary, SoloCommandResult, SoloMatchState } from "../../types.ts";
import {
  addNoise,
  handleSurvivorDeaths,
  syncMissionSurvivors,
  syncNavigationEntities,
} from "../stateSync.ts";
import type { EquippedWeaponEntry } from "../weapons.ts";
import { toZombieCategory } from "./combatDragonHandlers.ts";
import type { SoloCommandContext } from "./context.ts";

type CombatResolution = ReturnType<typeof resolveCombatAttack>;

export interface FinalizeAttackParams {
  readonly state: SoloMatchState;
  readonly ctx: SoloCommandContext;
  readonly attackerZone: string;
  readonly targetZoneId: string;
  readonly targetEnemy: EnemyState | undefined;
  readonly enemiesInTargetZone: readonly EnemyState[];
  readonly primaryEntry: EquippedWeaponEntry;
  readonly effectiveMode: AttackKind;
  readonly actionSurvivor: CharacterState;
  readonly combatMods: ReturnType<typeof getSurvivorCombatModifiers>;
  readonly combatRes: CombatResolution;
  readonly rngCallsConsumed: number;
}

function applyCombatCasualtiesAndXp(params: FinalizeAttackParams) {
  const { state, ctx, actionSurvivor, combatRes } = params;
  const { activeCharId, activeDef } = ctx;
  let nextSpawning = state.match.spawning;
  const nextPendingNecro = [...state.pendingNecromancerKillRewards];
  for (const id of combatRes.killedEnemyIds) {
    const e = state.match.enemies.find((item) => item.id === id);
    nextSpawning = returnSpawnedEnemyToReserve(nextSpawning, id);
    if (e?.typeId === "necromancer") nextPendingNecro.push(id);
  }
  const nextCharacters: Record<string, CharacterState> = { ...state.match.characters };
  let friendlyFireHits = 0;
  let friendlyFirePrevented = 0;
  for (const ff of combatRes.friendlyFire) {
    const woundsTaken = ff.armorSave?.woundsTaken ?? ff.wounds;
    const woundsPrevented = ff.armorSave?.woundsPrevented ?? 0;
    friendlyFireHits += woundsTaken;
    friendlyFirePrevented += woundsPrevented;
    const victim = nextCharacters[ff.survivorId];
    if (victim !== undefined && victim.health > 0 && woundsTaken > 0) {
      nextCharacters[ff.survivorId] = {
        ...victim,
        health: Math.max(0, victim.health - woundsTaken),
      };
    }
  }
  const xpAwardRes = awardSurvivorXp(actionSurvivor, combatRes.xpGained, activeDef?.skillTree);
  nextCharacters[activeCharId] = resolveAfterAttackHook(xpAwardRes.survivor, {
    actionType: combatRes.attackKind,
    zombiesKilled: combatRes.killedEnemyIds.length,
    killedLastZombieInZone:
      combatRes.killedEnemyIds.length > 0 && combatRes.survivingEnemyIds.length === 0,
    hitsScored: combatRes.totalHits,
  }).survivor;
  const deaths = handleSurvivorDeaths({
    prevCharacters: state.match.characters,
    nextCharacters,
    inventories: state.match.inventories,
    equipmentDeck: state.match.equipmentDeck,
  });
  return {
    nextSpawning,
    nextPendingNecro,
    nextCharacters,
    friendlyFireHits,
    friendlyFirePrevented,
    deaths,
  };
}

function buildCombatSummary(
  params: FinalizeAttackParams,
  friendlyFireHits: number,
  friendlyFirePrevented: number,
) {
  const { state, ctx, primaryEntry, effectiveMode, combatMods, combatRes } = params;
  const chosenWeapon = primaryEntry.profile;
  const modeProf = chosenWeapon.profiles?.[effectiveMode];
  const eliminatedEnemies = combatRes.killedEnemyIds.map((id) => {
    const e = state.match.enemies.find((item) => item.id === id);
    return {
      id,
      name:
        (e !== undefined ? state.match.enemyDefinitions[e.typeId]?.name : undefined) ??
        e?.typeId ??
        id,
    };
  });
  const primary =
    state.match.enemies.find((e) => e.id === combatRes.hitsApplied[0]?.enemyId) ??
    params.targetEnemy ??
    params.enemiesInTargetZone[0];
  const primaryTargetName = state.match.enemyDefinitions[primary.typeId]?.name ?? primary.typeId;
  const armorBlocked = combatRes.hitsApplied.some((h) => h.wasted);
  const totalDamage = combatRes.hitsApplied.reduce((s, h) => s + (h.wasted ? 0 : h.damageDealt), 0);
  const summary: SoloCombatSummary = {
    attackId: `solo-atk-${state.match.revision + 1}`,
    attackerId: ctx.activeCharId,
    attackerName: ctx.actorName,
    weaponId: chosenWeapon.id,
    weaponName: combatRes.isDualAttack ? `${chosenWeapon.name} (Dupla)` : chosenWeapon.name,
    attackKind: combatRes.attackKind,
    targetZoneId: params.targetZoneId,
    targetEnemyId: primary.id,
    targetName: primaryTargetName,
    rolls: combatRes.ammoRerollUsed ? combatRes.ammoRerollRolls : combatRes.initialRolls,
    accuracy: Math.max(2, (modeProf?.accuracy ?? chosenWeapon.accuracy) - combatMods.diceRollBonus),
    hits: combatRes.totalHits,
    totalDamage,
    enemyDefeated: combatRes.killedEnemyIds.length > 0,
    xpGained: combatRes.xpGained,
    eliminatedEnemies,
    armorBlocked,
    friendlyFireHits,
    ...(friendlyFirePrevented > 0 ? { friendlyFirePrevented } : {}),
    ammoRerollUsed: combatRes.ammoRerollUsed,
    isDualAttack: combatRes.isDualAttack,
    unloadedWeaponIds: combatRes.unloadedWeaponIds,
    noisy: combatRes.noiseGenerated,
    noiseZoneId: combatRes.noiseGenerated ? params.attackerZone : null,
  };
  return { summary, primaryTargetName, armorBlocked };
}

function recordKilledEnemiesInMission(
  state: SoloMatchState,
  nextMatchBase: SoloMatchState["match"],
  activeCharId: string,
  killedEnemyIds: readonly string[],
) {
  let nextMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens);
  for (const id of killedEnemyIds) {
    const e = state.match.enemies.find((item) => item.id === id);
    if (e !== undefined) {
      const kRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
        type: "RECORD_ENEMY_KILL",
        survivorId: activeCharId,
        enemyType: toZombieCategory(e.typeId),
        xpGained: 0,
      });
      if (kRes.ok) nextMission = kRes.state;
    }
  }
  return evaluateMissionOutcome(state.match.missionDefinition, nextMission, false).state;
}

function formatAttackMessage(
  actorName: string,
  primaryTargetName: string,
  summary: SoloCombatSummary,
  killedCount: number,
  xpGained: number,
  armorBlocked: boolean,
  friendlyFireHits: number,
  friendlyFirePrevented: number,
  noiseGenerated: boolean,
): string {
  const elimText =
    killedCount > 0
      ? ` (${killedCount} eliminado(s), +${xpGained} XP!)`
      : armorBlocked
        ? " (dano insuficiente contra armadura!)"
        : "";
  const ffText =
    friendlyFireHits > 0 && friendlyFirePrevented > 0
      ? ` Fogo amigo: ${friendlyFireHits} ferimento(s) em aliado (${friendlyFirePrevented} bloqueado(s) por armadura)!`
      : friendlyFireHits > 0
        ? ` Fogo amigo: ${friendlyFireHits} ferimento(s) em aliado!`
        : friendlyFirePrevented > 0
          ? ` Fogo amigo: ${friendlyFirePrevented} acerto(s) bloqueado(s) por armadura!`
          : "";
  const noiseText = noiseGenerated ? " [Barulho]" : "";
  return `${actorName} atacou ${primaryTargetName} com ${summary.weaponName}: [${summary.rolls.join(", ")}] → ${summary.hits} acerto(s)${elimText}${ffText}${noiseText}`;
}

function buildAttackNextMatchBase(
  params: FinalizeAttackParams,
  cas: ReturnType<typeof applyCombatCasualtiesAndXp>,
) {
  const { state, attackerZone, combatRes } = params;
  const eliminatedIds = new Set(combatRes.killedEnemyIds);
  return {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: syncNavigationEntities(
      state.match.navigation,
      cas.nextCharacters,
      state.match.activePlayerId,
    ),
    equipmentDeck: cas.deaths.equipmentDeck,
    inventories: cas.deaths.inventories,
    spawning: cas.nextSpawning,
    enemies: state.match.enemies.filter((e) => !eliminatedIds.has(e.id)),
    characters: cas.nextCharacters,
    noiseByZone: combatRes.noiseGenerated
      ? addNoise(state.match.noiseByZone, attackerZone, 1)
      : (state.match.noiseByZone ?? {}),
  };
}

export function finalizeAttackResult(params: FinalizeAttackParams): SoloCommandResult {
  const { state, ctx, combatMods, combatRes, rngCallsConsumed } = params;
  const cas = applyCombatCasualtiesAndXp(params);
  const { summary, primaryTargetName, armorBlocked } = buildCombatSummary(
    params,
    cas.friendlyFireHits,
    cas.friendlyFirePrevented,
  );
  const nextMatchBase = buildAttackNextMatchBase(params, cas);
  const nextMission = recordKilledEnemiesInMission(
    state,
    nextMatchBase,
    ctx.activeCharId,
    combatRes.killedEnemyIds,
  );
  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed,
    unloadedWeaponIds: combatMods.freeReload
      ? state.unloadedWeaponIds
      : [...new Set([...state.unloadedWeaponIds, ...combatRes.unloadedWeaponIds])],
    pendingNecromancerKillRewards: cas.nextPendingNecro,
    freeReorganizeAllowedForCharId: null,
    match: { ...nextMatchBase, mission: nextMission },
    stats: {
      ...state.stats,
      enemiesEliminated: state.stats.enemiesEliminated + combatRes.killedEnemyIds.length,
      totalXpEarned: state.stats.totalXpEarned + combatRes.xpGained,
    },
    lastCombat: summary,
  };
  const msg = formatAttackMessage(
    ctx.actorName,
    primaryTargetName,
    summary,
    combatRes.killedEnemyIds.length,
    combatRes.xpGained,
    armorBlocked,
    cas.friendlyFireHits,
    cas.friendlyFirePrevented,
    combatRes.noiseGenerated,
  );
  return { ok: true, state: nextState, combat: summary, message: msg };
}
