/* oxlint-disable max-lines, max-lines-per-function -- Resolução global de movimento, Zombie Splitting e fuga de Necromantes */
import { compareIds } from "../../navigation/index.ts";
import type { ZoneId } from "../../navigation/types.ts";
import { canZombieTypeSplit } from "../blackPlagueDefinitions.ts";
import type { EnemyState } from "../types.ts";
import {
  getActiveSpawnZoneIds,
  recordExtraActivation,
  triggerNecromancerEscape,
  type PhaseRuntimeContext,
} from "./activation.ts";
import {
  selectTiedNextStepsForNecromancer,
  selectTiedNextStepsForZombie,
  sortCopy,
  type NextStepOption,
} from "./pathfinding.ts";

function resolveNecromancerMoveGroup(
  ctx: PhaseRuntimeContext,
  members: readonly EnemyState[],
  stepLabel: "move" | "runner_second_action",
  stepNumber: number,
): void {
  const spawnZoneList = getActiveSpawnZoneIds(ctx);
  for (const necro of members) {
    const { hasAnyGoal, options } = selectTiedNextStepsForNecromancer(
      ctx.input.graph,
      spawnZoneList,
      necro.zoneId,
      necro.entrySpawnZoneId,
    );
    if (options.length === 0) {
      const reason = hasAnyGoal ? "NO_OPEN_PATH" : "NO_TARGETS";
      ctx.decisions.push({
        enemyId: necro.id,
        step: stepNumber,
        action: { kind: "stay", enemyId: necro.id, zoneId: necro.zoneId, reason },
      });
      ctx.events.push({
        type: "ZOMBIE_STAY",
        step: stepLabel,
        enemyId: necro.id,
        zoneId: necro.zoneId,
        reason,
      });
      continue;
    }

    const preferredZone =
      ctx.input.tieBreakDirection?.[necro.id] ?? ctx.input.tieBreakDirection?.[necro.zoneId];
    const chosen =
      (preferredZone !== undefined && preferredZone !== ""
        ? options.find((o) => o.nextZoneId === preferredZone)
        : undefined) ?? options[0];

    ctx.enemies[necro.id] = { ...necro, zoneId: chosen.nextZoneId };
    ctx.moves.push({
      enemyId: necro.id,
      enemyTypeId: necro.typeId,
      fromZoneId: necro.zoneId,
      toZoneId: chosen.nextZoneId,
      goalZoneId: chosen.goalZoneId,
      step: stepLabel,
    });
    ctx.decisions.push({
      enemyId: necro.id,
      step: stepNumber,
      action: {
        kind: "move",
        enemyId: necro.id,
        fromZoneId: necro.zoneId,
        toZoneId: chosen.nextZoneId,
        goalZoneId: chosen.goalZoneId,
      },
    });
    ctx.events.push({
      type: "ZOMBIE_MOVE",
      step: stepLabel,
      enemyId: necro.id,
      enemyTypeId: necro.typeId,
      fromZoneId: necro.zoneId,
      toZoneId: chosen.nextZoneId,
      goalZoneId: chosen.goalZoneId,
    });

    // Ao entrar em Spawn Zone diferente da sua entrada, foge imediatamente!
    if (spawnZoneList.includes(chosen.nextZoneId) && chosen.nextZoneId !== necro.entrySpawnZoneId) {
      triggerNecromancerEscape(ctx, ctx.enemies[necro.id], chosen.nextZoneId, "escape_spawn_zone");
    }
  }
}

function resolveZombieSplitMove(
  ctx: PhaseRuntimeContext,
  zoneId: ZoneId,
  typeId: string,
  members: readonly EnemyState[],
  options: readonly NextStepOption[],
  stepLabel: "move" | "runner_second_action",
  stepNumber: number,
): void {
  const def = ctx.input.definitions[typeId];
  const k = options.length;
  const n = members.length;
  const perPath = Math.ceil(n / k);
  const neededFromReserve = perPath * k - n;

  let canAdd = neededFromReserve;
  let shortage = 0;
  if (ctx.hasFiniteReserve && neededFromReserve > 0) {
    const available = Math.max(0, ctx.reserveByType[typeId] ?? 0);
    canAdd = Math.min(neededFromReserve, available);
    shortage = neededFromReserve - canAdd;
    ctx.reserveByType[typeId] = available - canAdd;
  }

  // Ordena opções priorizando tieBreakDirection (se fornecido para splits desiguais)
  const preferredFirst = ctx.input.tieBreakDirection?.[zoneId];
  const orderedOptions =
    preferredFirst !== undefined && preferredFirst !== ""
      ? [
          ...options.filter((o) => o.nextZoneId === preferredFirst),
          ...options.filter((o) => o.nextZoneId !== preferredFirst),
        ]
      : options;

  // Cria miniaturas adicionais da reserva para igualar os grupos (sem ativação extra no turno)
  const addedEnemies: EnemyState[] = [];
  let seq =
    ctx.nextSequenceByType[typeId] ??
    Object.values(ctx.enemies).filter((e) => e.typeId === typeId).length + 1;
  const maxHealth = def?.maxHealth ?? 1;
  for (let i = 0; i < canAdd; i++) {
    let newId = `${typeId}#split-${seq}`;
    while (Object.hasOwn(ctx.enemies, newId)) {
      seq += 1;
      newId = `${typeId}#split-${seq}`;
    }
    seq += 1;
    const added: EnemyState = {
      id: newId,
      typeId,
      zoneId,
      health: maxHealth,
      newlyAddedBySplit: true,
    };
    ctx.enemies[newId] = added;
    addedEnemies.push(added);
  }
  ctx.nextSequenceByType[typeId] = seq;

  // Distribui igualmente (round-robin) entre os K caminhos
  const allGroupMembers = [...members, ...addedEnemies];
  for (let i = 0; i < allGroupMembers.length; i++) {
    const enemy = allGroupMembers[i];
    const targetOpt = orderedOptions[i % k];
    ctx.enemies[enemy.id] = {
      ...enemy,
      zoneId: targetOpt.nextZoneId,
    };
    ctx.moves.push({
      enemyId: enemy.id,
      enemyTypeId: enemy.typeId,
      fromZoneId: zoneId,
      toZoneId: targetOpt.nextZoneId,
      goalZoneId: targetOpt.goalZoneId,
      step: stepLabel,
    });
    if (enemy.newlyAddedBySplit !== true) {
      ctx.decisions.push({
        enemyId: enemy.id,
        step: stepNumber,
        action: {
          kind: "move",
          enemyId: enemy.id,
          fromZoneId: zoneId,
          toZoneId: targetOpt.nextZoneId,
          goalZoneId: targetOpt.goalZoneId,
        },
      });
    }
    ctx.events.push({
      type: "ZOMBIE_MOVE",
      step: stepLabel,
      enemyId: enemy.id,
      enemyTypeId: enemy.typeId,
      fromZoneId: zoneId,
      toZoneId: targetOpt.nextZoneId,
      goalZoneId: targetOpt.goalZoneId,
    });
  }

  const splitExtraTriggered = shortage > 0 && ctx.signalSplitExtraActivation;
  ctx.splits.push({
    fromZoneId: zoneId,
    typeId,
    originalEnemyIds: members.map((m) => m.id),
    addedEnemyIds: addedEnemies.map((a) => a.id),
    targetZones: orderedOptions.map((o) => o.nextZoneId),
    shortage,
    extraActivationTriggered: splitExtraTriggered,
    step: stepLabel,
  });
  ctx.events.push({
    type: "ZOMBIE_SPLIT",
    step: stepLabel,
    fromZoneId: zoneId,
    typeId,
    originalEnemyIds: members.map((m) => m.id),
    addedEnemyIds: addedEnemies.map((a) => a.id),
    targetZones: orderedOptions.map((o) => o.nextZoneId),
    shortage,
  });

  if (splitExtraTriggered) {
    recordExtraActivation(ctx, typeId);
  }
}

function resolveStandardZombieMoveGroup(
  ctx: PhaseRuntimeContext,
  zoneId: ZoneId,
  typeId: string,
  members: readonly EnemyState[],
  stepLabel: "move" | "runner_second_action",
  stepNumber: number,
): void {
  const def = ctx.input.definitions[typeId];
  const canSplit = canZombieTypeSplit(typeId, def);

  const { hasAnyGoal, options } = selectTiedNextStepsForZombie(
    ctx.input.graph,
    ctx.survivors,
    ctx.input.noiseByZone,
    ctx.litZones,
    zoneId,
  );

  if (options.length === 0) {
    const reason = hasAnyGoal ? "NO_OPEN_PATH" : "NO_TARGETS";
    for (const enemy of members) {
      ctx.decisions.push({
        enemyId: enemy.id,
        step: stepNumber,
        action: { kind: "stay", enemyId: enemy.id, zoneId, reason },
      });
      ctx.events.push({
        type: "ZOMBIE_STAY",
        step: stepLabel,
        enemyId: enemy.id,
        zoneId,
        reason,
      });
    }
    return;
  }

  // Caminho único OU inimigo que não divide (Abominação)
  if (options.length === 1 || !canSplit) {
    for (const enemy of members) {
      const preferredZone =
        ctx.input.tieBreakDirection?.[enemy.id] ?? ctx.input.tieBreakDirection?.[zoneId];
      const chosen =
        (preferredZone !== undefined && preferredZone !== ""
          ? options.find((o) => o.nextZoneId === preferredZone)
          : undefined) ?? options[0];

      ctx.enemies[enemy.id] = { ...enemy, zoneId: chosen.nextZoneId };
      ctx.moves.push({
        enemyId: enemy.id,
        enemyTypeId: enemy.typeId,
        fromZoneId: zoneId,
        toZoneId: chosen.nextZoneId,
        goalZoneId: chosen.goalZoneId,
        step: stepLabel,
      });
      ctx.decisions.push({
        enemyId: enemy.id,
        step: stepNumber,
        action: {
          kind: "move",
          enemyId: enemy.id,
          fromZoneId: zoneId,
          toZoneId: chosen.nextZoneId,
          goalZoneId: chosen.goalZoneId,
        },
      });
      ctx.events.push({
        type: "ZOMBIE_MOVE",
        step: stepLabel,
        enemyId: enemy.id,
        enemyTypeId: enemy.typeId,
        fromZoneId: zoneId,
        toZoneId: chosen.nextZoneId,
        goalZoneId: chosen.goalZoneId,
      });
    }
    return;
  }

  // ZOMBIE SPLITTING (K >= 2 caminhos/alvos empatados, p. 24–25)
  resolveZombieSplitMove(ctx, zoneId, typeId, members, options, stepLabel, stepNumber);
}

export function resolveGlobalMovePass(
  ctx: PhaseRuntimeContext,
  candidateIds: readonly string[],
  stepLabel: "move" | "runner_second_action",
  stepNumber: number,
): void {
  // 1. Primeiro, verifica fugas imediatas de Necromantes (se já está numa Spawn Zone de fuga ou se todas as Spawn Zones estão na mesma zona)
  const remainingIds: string[] = [];
  const currentSpawnZones = getActiveSpawnZoneIds(ctx);

  for (const id of candidateIds) {
    if (!Object.hasOwn(ctx.enemies, id)) continue;
    const enemy = ctx.enemies[id];
    if (enemy.health <= 0) continue;

    if (enemy.typeId === "necromancer" && currentSpawnZones.length > 0) {
      const allInSameZone = currentSpawnZones.length === 1 && currentSpawnZones[0] === enemy.zoneId;
      if (allInSameZone) {
        triggerNecromancerEscape(ctx, enemy, enemy.zoneId, "all_spawns_same_zone");
        continue;
      }
      const alreadyOnEscapeZone =
        enemy.entrySpawnZoneId !== undefined &&
        enemy.zoneId !== enemy.entrySpawnZoneId &&
        currentSpawnZones.includes(enemy.zoneId);
      if (alreadyOnEscapeZone) {
        triggerNecromancerEscape(ctx, enemy, enemy.zoneId, "escape_spawn_zone");
        continue;
      }
    }

    remainingIds.push(id);
  }

  // 2. Agrupa por (zoneId, typeId) para resolver Splitting de grupos homogêneos (p. 24)
  const groups = new Map<
    string,
    { readonly zoneId: ZoneId; readonly typeId: string; readonly members: EnemyState[] }
  >();
  for (const id of remainingIds) {
    if (!Object.hasOwn(ctx.enemies, id)) continue;
    const enemy = ctx.enemies[id];
    if (enemy.health <= 0) continue;
    const key = `${enemy.zoneId}::${enemy.typeId}`;
    const group = groups.get(key) ?? { zoneId: enemy.zoneId, typeId: enemy.typeId, members: [] };
    group.members.push(enemy);
    groups.set(key, group);
  }

  const sortedGroups = sortCopy([...groups.values()], (a, b) => {
    const zCmp = compareIds(a.zoneId, b.zoneId);
    return zCmp !== 0 ? zCmp : compareIds(a.typeId, b.typeId);
  });

  for (const group of sortedGroups) {
    const { zoneId, typeId } = group;
    const members = sortCopy(group.members, (a, b) => compareIds(a.id, b.id));

    // Modo legado Vigília: se estiver numa zona iluminada sem sobreviventes, apaga a luz
    if (typeId !== "necromancer" && ctx.litZones.includes(zoneId)) {
      ctx.litZones = ctx.litZones.filter((z) => z !== zoneId);
      for (const enemy of members) {
        ctx.decisions.push({
          enemyId: enemy.id,
          step: stepNumber,
          action: { kind: "extinguish_light", enemyId: enemy.id, zoneId },
        });
        ctx.events.push({
          type: "LIGHT_EXTINGUISHED",
          step: stepLabel,
          enemyId: enemy.id,
          zoneId,
        });
      }
      continue;
    }

    // Necromantes têm entrySpawnZoneId individual, então resolvemos cada um individualmente (nunca dividem)
    if (typeId === "necromancer") {
      resolveNecromancerMoveGroup(ctx, members, stepLabel, stepNumber);
      continue;
    }

    // Zumbis padrão (Walker, Fatty, Runner, Abomination)
    resolveStandardZombieMoveGroup(ctx, zoneId, typeId, members, stepLabel, stepNumber);
  }
}
