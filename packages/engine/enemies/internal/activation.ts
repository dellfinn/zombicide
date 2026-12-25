/* oxlint-disable max-lines-per-function -- Resolução global de ataques de zumbis e fuga/ritual de Necromantes */
import { compareIds, getDistance } from "../../navigation/index.ts";
import type { ZoneId } from "../../navigation/types.ts";
import { doesZombieIgnoreArmor, getBlackPlagueZombieDamage } from "../blackPlagueDefinitions.ts";
import type {
  EnemyDecision,
  EnemyState,
  EscapedNecromancerRecord,
  NecromancerEscapeReason,
  PhaseSpawnToken,
  SurvivorTarget,
  ZombieAttackRecord,
  ZombieMoveRecord,
  ZombieSplitRecord,
  ZombiesPhaseEvent,
  ZombiesPhaseInput,
} from "../types.ts";
import { getVisibleLivingSurvivorsInZone, sortCopy } from "./pathfinding.ts";

export interface PhaseRuntimeContext {
  readonly input: ZombiesPhaseInput;
  readonly enemies: Record<string, EnemyState>;
  readonly survivors: Record<string, SurvivorTarget>;
  litZones: ZoneId[];
  readonly hasFiniteReserve: boolean;
  readonly reserveByType: Record<string, number>;
  readonly nextSequenceByType: Record<string, number>;
  spawnTokens: PhaseSpawnToken[];
  readonly signalSplitExtraActivation: boolean;
  readonly spawnTokenLimit: number;
  readonly attacks: ZombieAttackRecord[];
  readonly moves: ZombieMoveRecord[];
  readonly splits: ZombieSplitRecord[];
  readonly escapedNecromancers: EscapedNecromancerRecord[];
  readonly extraActivationTypes: string[];
  readonly decisions: EnemyDecision[];
  readonly events: ZombiesPhaseEvent[];
  readonly woundAllocationCursorByZone: Record<ZoneId, number>;
  defeatTriggered: boolean;
}

export function getActiveSpawnZoneIds(ctx: PhaseRuntimeContext): readonly ZoneId[] {
  if (ctx.spawnTokens.length > 0) {
    return sortCopy(
      [...new Set(ctx.spawnTokens.filter((t) => t.active !== false).map((t) => t.zoneId))],
      compareIds,
    );
  }
  return sortCopy([...new Set(ctx.input.spawnZones ?? [])], compareIds);
}

export function recordExtraActivation(ctx: PhaseRuntimeContext, typeId: string): void {
  if (!ctx.extraActivationTypes.includes(typeId)) {
    ctx.extraActivationTypes.push(typeId);
  }
  ctx.events.push({
    type: "EXTRA_ACTIVATION_TRIGGERED",
    typeId,
    reason: "SPLIT_RESERVE_EXHAUSTED",
  });
}

export function triggerNecromancerEscape(
  ctx: PhaseRuntimeContext,
  necro: EnemyState,
  escapeZoneId: ZoneId,
  reason: NecromancerEscapeReason,
): string | undefined {
  delete ctx.enemies[necro.id];
  if (ctx.hasFiniteReserve && typeof ctx.reserveByType["necromancer"] === "number") {
    ctx.reserveByType["necromancer"] += 1;
  }

  let convertedTokenId: string | undefined;
  ctx.spawnTokens = ctx.spawnTokens.map((token) => {
    const matches =
      token.kind === "necromancer" &&
      ((necro.necromancerSpawnTokenId !== undefined &&
        necro.necromancerSpawnTokenId !== "" &&
        token.id === necro.necromancerSpawnTokenId) ||
        token.ownerNecromancerId === necro.id);
    if (!matches) return token;
    convertedTokenId = token.id;
    return {
      ...token,
      kind: "standard",
      color: "red",
      ownerNecromancerId: undefined,
    };
  });

  ctx.escapedNecromancers.push({
    enemyId: necro.id,
    escapeZoneId,
    ...(necro.entrySpawnZoneId !== undefined ? { entrySpawnZoneId: necro.entrySpawnZoneId } : {}),
    ...(convertedTokenId !== undefined ? { convertedTokenId } : {}),
    reason,
  });

  ctx.events.push({
    type: "NECROMANCER_ESCAPED",
    enemyId: necro.id,
    escapeZoneId,
    ...(convertedTokenId !== undefined ? { convertedTokenId } : {}),
    reason,
  });

  const totalTokens =
    ctx.spawnTokens.length > 0 ? ctx.spawnTokens.length : (ctx.input.spawnZones?.length ?? 0);
  if (totalTokens >= ctx.spawnTokenLimit && !ctx.defeatTriggered) {
    ctx.defeatTriggered = true;
    ctx.events.push({
      type: "DEFEAT_TRIGGERED",
      reason: "NECROMANCER_SPAWN_LIMIT_REACHED",
      totalSpawnTokens: totalTokens,
      spawnTokenLimit: ctx.spawnTokenLimit,
    });
  }

  return convertedTokenId;
}

export function pickWoundTarget(
  zoneId: ZoneId,
  attackIndexInZone: number,
  initialVisibleSurvivorsInZone: readonly SurvivorTarget[],
  currentSurvivors: Readonly<Record<string, SurvivorTarget>>,
  woundAllocation?: Readonly<Record<ZoneId, readonly string[]>>,
): SurvivorTarget | null {
  if (initialVisibleSurvivorsInZone.length === 0) return null;
  const validIdSet = new Set(initialVisibleSurvivorsInZone.map((s) => s.id));

  const playerOrder =
    woundAllocation !== undefined && Object.hasOwn(woundAllocation, zoneId)
      ? woundAllocation[zoneId]
      : undefined;
  if (playerOrder !== undefined && playerOrder.length > 0) {
    const requestedId = playerOrder[Math.min(attackIndexInZone, playerOrder.length - 1)];
    if (
      requestedId !== undefined &&
      requestedId !== "" &&
      validIdSet.has(requestedId) &&
      Object.hasOwn(currentSurvivors, requestedId)
    ) {
      return currentSurvivors[requestedId];
    }
    for (const candidateId of playerOrder) {
      if (validIdSet.has(candidateId) && Object.hasOwn(currentSurvivors, candidateId)) {
        return currentSurvivors[candidateId];
      }
    }
  }

  // Fallback determinístico: menor ID ainda vivo na zona; se todos já caíram neste ataque (Feeding Frenzy), menor ID inicial
  const stillAlive = initialVisibleSurvivorsInZone
    .filter((s) => Object.hasOwn(currentSurvivors, s.id) && currentSurvivors[s.id].health > 0)
    .map((s) => currentSurvivors[s.id]);
  if (stillAlive.length > 0) {
    return stillAlive[0];
  }
  const fallbackId = initialVisibleSurvivorsInZone[0].id;
  return Object.hasOwn(currentSurvivors, fallbackId)
    ? currentSurvivors[fallbackId]
    : initialVisibleSurvivorsInZone[0];
}

export function resolveGlobalAttackPass(
  ctx: PhaseRuntimeContext,
  candidateIds: readonly string[],
  stepLabel: "attack" | "runner_second_action",
  stepNumber: number,
): Set<string> {
  const attackedIds = new Set<string>();
  // Agrupa por zona em ordem determinística para aplicar Feeding Frenzy e woundAllocation corretamente
  const enemiesByZone = new Map<ZoneId, EnemyState[]>();
  for (const id of candidateIds) {
    if (!Object.hasOwn(ctx.enemies, id)) continue;
    const e = ctx.enemies[id];
    if (e.health <= 0) continue;
    const list = enemiesByZone.get(e.zoneId) ?? [];
    list.push(e);
    enemiesByZone.set(e.zoneId, list);
  }

  const sortedZones = sortCopy([...enemiesByZone.keys()], compareIds);
  for (const zoneId of sortedZones) {
    const initialVisible = getVisibleLivingSurvivorsInZone(ctx.survivors, zoneId);
    if (initialVisible.length === 0) continue;

    const zoneEnemies = sortCopy(enemiesByZone.get(zoneId) ?? [], (a, b) => compareIds(a.id, b.id));
    for (const enemy of zoneEnemies) {
      const attackIndex = ctx.woundAllocationCursorByZone[zoneId] ?? 0;
      ctx.woundAllocationCursorByZone[zoneId] = attackIndex + 1;
      const target = pickWoundTarget(
        zoneId,
        attackIndex,
        initialVisible,
        ctx.survivors,
        ctx.input.woundAllocation,
      );
      if (!target) continue;

      const def = ctx.input.definitions[enemy.typeId];
      const damage = getBlackPlagueZombieDamage(enemy.typeId, def);
      const ignoresArmor = doesZombieIgnoreArmor(enemy.typeId, def);

      ctx.survivors[target.id] = {
        ...ctx.survivors[target.id],
        health: Math.max(0, ctx.survivors[target.id].health - damage),
      };

      attackedIds.add(enemy.id);
      ctx.attacks.push({
        enemyId: enemy.id,
        enemyTypeId: enemy.typeId,
        targetSurvivorId: target.id,
        zoneId,
        damage,
        ignoresArmor,
        step: stepLabel,
      });
      ctx.decisions.push({
        enemyId: enemy.id,
        step: stepNumber,
        action: {
          kind: "attack_survivor",
          enemyId: enemy.id,
          targetSurvivorId: target.id,
          zoneId,
          damage,
          ignoresArmor,
        },
      });
      ctx.events.push({
        type: "ZOMBIE_ATTACK",
        step: stepLabel,
        enemyId: enemy.id,
        enemyTypeId: enemy.typeId,
        targetSurvivorId: target.id,
        zoneId,
        damage,
        ignoresArmor,
      });
    }
  }

  return attackedIds;
}

export function resolveNecromancerCabalRitual(ctx: PhaseRuntimeContext): void {
  if (ctx.input.skipCabals === true) return;

  const livingNecros = sortCopy(
    Object.values(ctx.enemies).filter((e) => e.health > 0 && e.typeId === "necromancer"),
    (a, b) => compareIds(a.id, b.id),
  );

  if (livingNecros.length < 2) return;

  const cabalParticipants = new Set<string>();
  for (let i = 0; i < livingNecros.length; i++) {
    for (let j = i + 1; j < livingNecros.length; j++) {
      const a = livingNecros[i];
      const b = livingNecros[j];
      const dist = a.zoneId === b.zoneId ? 0 : getDistance(ctx.input.graph, a.zoneId, b.zoneId);
      if (dist !== null && dist <= 1) {
        cabalParticipants.add(a.id);
        cabalParticipants.add(b.id);
      }
    }
  }

  if (cabalParticipants.size < 2) return;

  const participantIds = sortCopy([...cabalParticipants], compareIds);
  const convertedTokenIds: string[] = [];
  for (const necroId of participantIds) {
    if (!Object.hasOwn(ctx.enemies, necroId)) continue;
    const necro = ctx.enemies[necroId];
    const converted = triggerNecromancerEscape(ctx, necro, necro.zoneId, "cabal_dark_ritual");
    if (converted !== undefined && converted !== "") convertedTokenIds.push(converted);
  }
  ctx.events.push({
    type: "CABAL_DARK_RITUAL",
    necromancerIds: participantIds,
    convertedTokenIds,
  });
}
