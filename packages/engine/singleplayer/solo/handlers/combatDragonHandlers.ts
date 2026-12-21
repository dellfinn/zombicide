import { awardSurvivorXp, type CharacterState } from "../../../characters/index.ts";
import {
  resolveDragonFireIgnition,
  type CombatZoneEnemy,
  type CombatZoneSurvivor,
  type ZombieCategory,
} from "../../../combat/index.ts";
import { applyMissionCommand, evaluateMissionOutcome } from "../../../missions/index.ts";
import { getDistance, hasLineOfSight } from "../../../navigation/index.ts";
import { returnSpawnedEnemyToReserve } from "../../../spawning/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import {
  handleSurvivorDeaths,
  isSurvivorEscaped,
  syncMissionSurvivors,
  syncNavigationEntities,
} from "../stateSync.ts";
import { discardCardIfPresent } from "./combatBileHandler.ts";
import type { SoloCommandContext } from "./context.ts";

export { handleThrowDragonBile } from "./combatBileHandler.ts";

export function toZombieCategory(typeId: string): ZombieCategory {
  if (
    typeId === "walker" ||
    typeId === "runner" ||
    typeId === "fatty" ||
    typeId === "abomination" ||
    typeId === "necromancer"
  ) {
    return typeId;
  }
  return "walker";
}

function returnKilledZombiesToReserve(state: SoloMatchState, killedZombieSet: ReadonlySet<string>) {
  let nextSpawning = state.match.spawning;
  const nextPendingNecro = [...state.pendingNecromancerKillRewards];
  for (const enemy of state.match.enemies) {
    if (killedZombieSet.has(enemy.id)) {
      nextSpawning = returnSpawnedEnemyToReserve(nextSpawning, enemy.id);
      if (enemy.typeId === "necromancer") nextPendingNecro.push(enemy.id);
    }
  }
  return { nextSpawning, nextPendingNecro };
}

function applyDragonFireCasualties(
  state: SoloMatchState,
  ctx: SoloCommandContext,
  fireRes: ReturnType<typeof resolveDragonFireIgnition>,
  torchInstanceId: string | undefined,
) {
  const { activeCharId, activeDef } = ctx;
  const { inventory: updatedInv, deck: nextDeck } = discardCardIfPresent(
    state.match.inventories[activeCharId],
    state.match.equipmentDeck,
    torchInstanceId,
  );
  const killedZombieSet = new Set(fireRes.killedZombieIds);
  const { nextSpawning, nextPendingNecro } = returnKilledZombiesToReserve(state, killedZombieSet);
  const nextCharacters: Record<string, CharacterState> = { ...state.match.characters };
  for (const deadId of fireRes.killedSurvivorIds) {
    if (nextCharacters[deadId] !== undefined) {
      nextCharacters[deadId] = { ...nextCharacters[deadId], health: 0 };
    }
  }
  const thrower = nextCharacters[activeCharId];
  nextCharacters[activeCharId] =
    thrower.health > 0
      ? awardSurvivorXp(
          { ...thrower, actionsRemaining: Math.max(0, thrower.actionsRemaining - 1) },
          fireRes.xpGained,
          activeDef?.skillTree,
        ).survivor
      : { ...thrower, xp: thrower.xp + fireRes.xpGained, actionsRemaining: 0 };
  const deaths = handleSurvivorDeaths({
    prevCharacters: state.match.characters,
    nextCharacters,
    inventories: { ...state.match.inventories, [activeCharId]: updatedInv },
    equipmentDeck: nextDeck,
  });
  return {
    nextSpawning,
    nextPendingNecro,
    nextCharacters,
    deaths,
    killedZombieSet,
    nextEnemies: state.match.enemies.filter((e) => !killedZombieSet.has(e.id)),
  };
}

function resolveIgnitionInZone(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "ignite_dragon_fire" }>,
  ctx: SoloCommandContext,
  hasTorchInHand: boolean,
) {
  const { activeCharId, activeChar } = ctx;
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId;
  const distance = getDistance(state.match.navigation.graph, actorZone, command.targetZoneId) ?? 99;
  const los =
    actorZone === command.targetZoneId ||
    hasLineOfSight(state.match.navigation.graph, actorZone, command.targetZoneId, { maxRange: 1 });
  const zombiesInZone: CombatZoneEnemy[] = state.match.enemies
    .filter((e) => e.health > 0 && e.zoneId === command.targetZoneId)
    .map((e) => ({
      id: e.id,
      category: toZombieCategory(e.typeId),
      rewardXp: state.match.enemyDefinitions[e.typeId]?.rewardXp,
    }));
  const survivorsInZone: CombatZoneSurvivor[] = state.match.participants
    .filter((p) => {
      const ch = state.match.characters[p.characterId];
      const z = state.match.navigation.entities[p.characterId]?.zoneId ?? ch.zoneId;
      return (
        ch.health > 0 &&
        !isSurvivorEscaped(state.match.mission, p.characterId) &&
        z === command.targetZoneId
      );
    })
    .map((p) => ({ id: p.characterId }));
  return resolveDragonFireIgnition({
    targetZoneId: command.targetZoneId,
    dragonBileTokens: state.dragonBileTokens,
    zombiesInZone,
    survivorsInZone,
    throwerSurvivorId: activeCharId,
    distance,
    hasLineOfSight: los,
    hasTorchInHand,
  });
}

function recordDragonFireMission(
  state: SoloMatchState,
  nextMatchBase: SoloMatchState["match"],
  activeCharId: string,
  targetZoneId: string,
  killedZombieSet: ReadonlySet<string>,
) {
  let nextMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens);
  for (const enemy of state.match.enemies) {
    if (killedZombieSet.has(enemy.id)) {
      const kRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
        type: "RECORD_ENEMY_KILL",
        survivorId: activeCharId,
        enemyType: toZombieCategory(enemy.typeId),
        xpGained: 0,
      });
      if (kRes.ok) nextMission = kRes.state;
    }
  }
  const dfRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
    type: "TRIGGER_DRAGON_FIRE",
    survivorId: activeCharId,
    zoneId: targetZoneId,
  });
  if (dfRes.ok) nextMission = dfRes.state;
  return evaluateMissionOutcome(state.match.missionDefinition, nextMission, false).state;
}

function buildDragonFireSuccessResult(
  state: SoloMatchState,
  ctx: SoloCommandContext,
  targetZoneId: string,
  fireRes: ReturnType<typeof resolveDragonFireIgnition>,
  cas: ReturnType<typeof applyDragonFireCasualties>,
): SoloCommandResult {
  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: syncNavigationEntities(
      state.match.navigation,
      cas.nextCharacters,
      state.match.activePlayerId,
    ),
    equipmentDeck: cas.deaths.equipmentDeck,
    inventories: cas.deaths.inventories,
    characters: cas.nextCharacters,
    spawning: cas.nextSpawning,
    enemies: cas.nextEnemies,
  };
  const nextMission = recordDragonFireMission(
    state,
    nextMatchBase,
    ctx.activeCharId,
    targetZoneId,
    cas.killedZombieSet,
  );
  return {
    ok: true,
    state: {
      ...state,
      dragonBileTokens: fireRes.remainingTokens,
      pendingNecromancerKillRewards: cas.nextPendingNecro,
      freeReorganizeAllowedForCharId: null,
      match: { ...nextMatchBase, mission: nextMission },
      stats: {
        ...state.stats,
        enemiesEliminated: state.stats.enemiesEliminated + fireRes.killedZombieIds.length,
        totalXpEarned: state.stats.totalXpEarned + fireRes.xpGained,
      },
    },
    message: `${ctx.actorName} acendeu Fogo de Dragão na zona ${targetZoneId}: ${fireRes.killedZombieIds.length} zumbi(s) incinerado(s), +${fireRes.xpGained} XP (silencioso, -1 ação).`,
  };
}

export function handleIgniteDragonFire(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "ignite_dragon_fire" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  if (ctx.activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${ctx.actorName} não tem ações restantes para acender Fogo de Dragão.`,
    };
  }
  const torchCard = state.match.inventories[ctx.activeCharId].hands.find(
    (i) => i.definitionId === "torch",
  );
  const fireRes = resolveIgnitionInZone(state, command, ctx, torchCard !== undefined);
  if (!fireRes.ok) {
    return {
      ok: false,
      state,
      errorCode: fireRes.errorCode ?? "DRAGON_FIRE_FAILED",
      message: fireRes.errorMessage ?? "Não foi possível acender o Fogo de Dragão.",
    };
  }
  const cas = applyDragonFireCasualties(state, ctx, fireRes, torchCard?.instanceId);
  return buildDragonFireSuccessResult(state, ctx, command.targetZoneId, fireRes, cas);
}
