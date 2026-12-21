import { getDistance, hasLineOfSight } from "../navigation/index.ts";
import { rollDice, type RandomSource } from "../random/index.ts";
import { COMBAT_ERROR_CODES, type CombatErrorCode } from "./errors.ts";
import type { AttackCommand, AttackResult, CombatEvent, CombatState } from "./types.ts";

interface ValidatedAttack {
  readonly ok: true;
  readonly distance: number;
  readonly actionCost: number;
}

interface RejectedAttack {
  readonly ok: false;
  readonly code: CombatErrorCode;
  readonly reason: string;
}

// oxlint-disable-next-line max-lines-per-function -- validação completa de ataque antes de consumir RNG
export function validateAttack(
  state: CombatState,
  command: AttackCommand,
): ValidatedAttack | RejectedAttack {
  if (state.activePlayerId !== undefined && state.activePlayerId !== command.playerId) {
    return {
      ok: false,
      code: COMBAT_ERROR_CODES.INVALID_PLAYER,
      reason: `Jogador "${command.playerId}" está fora do turno ativo.`,
    };
  }

  if (!Object.hasOwn(state.attackers, command.attackerId)) {
    return {
      ok: false,
      code: COMBAT_ERROR_CODES.INVALID_ATTACKER,
      reason: `Atacante "${command.attackerId}" não encontrado.`,
    };
  }
  const attacker = state.attackers[command.attackerId];

  if (attacker.controllerId !== command.playerId) {
    return {
      ok: false,
      code: COMBAT_ERROR_CODES.INVALID_PLAYER,
      reason: `Jogador "${command.playerId}" não controla o atacante "${attacker.id}".`,
    };
  }

  if (!attacker.equippedWeaponIds.includes(command.weaponId)) {
    return {
      ok: false,
      code: COMBAT_ERROR_CODES.WEAPON_NOT_EQUIPPED,
      reason: `Arma "${command.weaponId}" não está equipada em "${attacker.id}".`,
    };
  }

  if (!Object.hasOwn(state.weapons, command.weaponId)) {
    return {
      ok: false,
      code: COMBAT_ERROR_CODES.WEAPON_NOT_EQUIPPED,
      reason: `Definição da arma "${command.weaponId}" não encontrada.`,
    };
  }
  const weapon = state.weapons[command.weaponId];

  const actionCost = weapon.actionCost ?? 1;
  if (attacker.actionsRemaining < actionCost) {
    return {
      ok: false,
      code: COMBAT_ERROR_CODES.INSUFFICIENT_ACTIONS,
      reason: `Saldo de ações insuficiente (${attacker.actionsRemaining} disponível, ${actionCost} necessário).`,
    };
  }

  if (state.defeatedEnemyIds.includes(command.targetEnemyId)) {
    return {
      ok: false,
      code: COMBAT_ERROR_CODES.TARGET_ALREADY_DEFEATED,
      reason: `Inimigo "${command.targetEnemyId}" já foi derrotado.`,
    };
  }

  if (
    !Object.hasOwn(state.enemies, command.targetEnemyId) ||
    state.enemies[command.targetEnemyId].health <= 0
  ) {
    return {
      ok: false,
      code: COMBAT_ERROR_CODES.INVALID_TARGET,
      reason: `Alvo "${command.targetEnemyId}" não encontrado em campo.`,
    };
  }
  const target = state.enemies[command.targetEnemyId];

  const distance = getDistance(state.graph, attacker.zoneId, target.zoneId);
  if (
    distance === null ||
    !Number.isFinite(distance) ||
    distance < weapon.minRange ||
    distance > weapon.maxRange
  ) {
    return {
      ok: false,
      code: COMBAT_ERROR_CODES.OUT_OF_RANGE,
      reason: `Alvo "${target.id}" está fora do alcance da arma "${weapon.name}" (distância ${distance}, permitido ${weapon.minRange}–${weapon.maxRange}).`,
    };
  }

  const requiresLoS = weapon.requiresLineOfSight ?? distance > 0;
  if (
    requiresLoS &&
    distance > 0 &&
    !hasLineOfSight(state.graph, attacker.zoneId, target.zoneId, { maxRange: weapon.maxRange })
  ) {
    return {
      ok: false,
      code: COMBAT_ERROR_CODES.NO_LINE_OF_SIGHT,
      reason: `Sem linha de visão entre "${attacker.zoneId}" e "${target.zoneId}".`,
    };
  }

  return {
    ok: true,
    distance,
    actionCost,
  };
}

/**
 * Resolve um ataque validando alcance, visibilidade, arma e ações ANTES de sortear dados.
 * Ataques inválidos jamais consomem ações ou avançam a fonte de aleatoriedade.
 */
// oxlint-disable-next-line max-lines-per-function -- resolução determinística de ataque, dano e eventos
export function resolveAttack(
  state: CombatState,
  command: AttackCommand,
  random: RandomSource,
): AttackResult {
  const check = validateAttack(state, command);
  if (!check.ok) {
    return {
      ok: false,
      state,
      costApplied: 0,
      totalDamage: 0,
      enemyDefeated: false,
      errorCode: check.code,
      errorMessage: check.reason,
      events: [
        {
          type: "ATTACK_REJECTED",
          attackerId: command.attackerId,
          targetEnemyId: command.targetEnemyId,
          code: check.code,
          reason: check.reason,
        },
      ],
    };
  }

  const attacker = state.attackers[command.attackerId];
  const weapon = state.weapons[command.weaponId];
  const target = state.enemies[command.targetEnemyId];

  const diceCount = Math.max(0, weapon.dice + (attacker.diceBonus ?? 0));
  const roll = rollDice(diceCount, random, {
    sides: 6,
    accuracy: weapon.accuracy,
    modifier: attacker.accuracyModifier ?? 0,
    rerollOnes: weapon.rerollOnes,
  });

  const armorBlocked = roll.hits > 0 && weapon.damage < target.armor;
  const totalDamage = armorBlocked ? 0 : roll.hits * weapon.damage;
  const remainingHealth = Math.max(0, target.health - totalDamage);
  const enemyDefeated = remainingHealth === 0;

  const events: CombatEvent[] = [
    {
      type: "ATTACK_RESOLVED",
      attackerId: attacker.id,
      targetEnemyId: target.id,
      weaponId: weapon.id,
      distance: check.distance,
      roll,
      totalDamage,
      armorBlocked,
    },
  ];

  if (totalDamage > 0) {
    events.push({
      type: "DAMAGE_APPLIED",
      targetEnemyId: target.id,
      amount: totalDamage,
      remainingHealth,
    });
  }

  const nextEnemies = { ...state.enemies };
  const nextReserves = { ...state.reservesByType };
  const nextDefeated = [...state.defeatedEnemyIds];

  if (enemyDefeated) {
    delete nextEnemies[target.id];
    nextReserves[target.typeId] = (nextReserves[target.typeId] ?? 0) + 1;
    nextDefeated.push(target.id);
    events.push({
      type: "ENEMY_REMOVED",
      enemyId: target.id,
      typeId: target.typeId,
      returnedToReserve: true,
      rewardXp: target.rewardXp ?? 1,
    });
  } else {
    nextEnemies[target.id] = {
      ...target,
      health: remainingHealth,
    };
  }

  const nextState: CombatState = {
    ...state,
    attackers: {
      ...state.attackers,
      [attacker.id]: {
        ...attacker,
        actionsRemaining: attacker.actionsRemaining - check.actionCost,
      },
    },
    enemies: nextEnemies,
    reservesByType: nextReserves,
    defeatedEnemyIds: nextDefeated,
  };

  return {
    ok: true,
    state: nextState,
    costApplied: check.actionCost,
    roll,
    totalDamage,
    enemyDefeated,
    events,
  };
}
