import { compareIds } from '../navigation/index.ts'
import type {
  EnemyState,
  HordeState,
  SurvivorTarget,
  ZombiesPhaseInput,
  ZombiesPhaseResult,
} from './types.ts'
import {
  resolveGlobalAttackPass,
  resolveNecromancerCabalRitual,
  type PhaseRuntimeContext,
} from './internal/activation.ts'
import { resolveGlobalMovePass } from './internal/movement.ts'
import { getSpawnTokenLimit } from './internal/pathfinding.ts'

/**
 * Resolve a Fase dos Zumbis completa de Zombicide: Black Plague em ordem estrita global:
 * 1. Step 1 — Ataques Globais (com alocação de ferimentos escolhida pelo jogador; Abominação = 1 dano ignorando armadura).
 * 2. Step 2 — Movimentos Globais (com Zombie Splitting em empates de caminho/ruído, consumo de reserva, fuga de Necromantes).
 * 3. Step 3 — 2ª Ação Global dos Corredores (Runners presentes no início da fase: atacam primeiro, depois movem com Splitting).
 * 4. Step 4 — Necromancer Cabals Dark Ritual (Necromantes a alcance 0–1 no fim da Fase dos Zumbis fogem e convertem tokens).
 */
export function resolveZombiesPhase(input: ZombiesPhaseInput): ZombiesPhaseResult {
  const enemies: Record<string, EnemyState> = structuredClone(input.enemies)
  const survivors: Record<string, SurvivorTarget> = structuredClone(input.survivors)

  const ctx: PhaseRuntimeContext = {
    input,
    enemies,
    survivors,
    litZones: [...(input.litZones ?? [])],
    hasFiniteReserve: input.reserveByType !== undefined,
    reserveByType: { ...(input.reserveByType ?? {}) },
    nextSequenceByType: { ...(input.nextSequenceByType ?? {}) },
    spawnTokens: (input.spawnTokens ?? []).map(t => ({ ...t })),
    signalSplitExtraActivation: input.signalExtraActivationOnSplitExhaustion !== false,
    spawnTokenLimit: getSpawnTokenLimit(input.survivorCount),
    attacks: [],
    moves: [],
    splits: [],
    escapedNecromancers: [],
    extraActivationTypes: [],
    decisions: [],
    events: [],
    defeatTriggered: false,
  }

  const activatedEnemyIds = Object.values(ctx.enemies)
    .filter(e => e.health > 0 && (!input.filterTypeId || e.typeId === input.filterTypeId))
    .map(e => e.id)
    .sort(compareIds)

  // STEP 1 — ATAQUES GLOBAIS
  const attackedInStep1 = resolveGlobalAttackPass(ctx, activatedEnemyIds, 'attack', 1)

  // STEP 2 — MOVIMENTOS GLOBAIS (apenas zumbis que NÃO atacaram no Step 1)
  const moversInStep2 = activatedEnemyIds.filter(id => !attackedInStep1.has(id))
  resolveGlobalMovePass(ctx, moversInStep2, 'move', 1)

  // STEP 3 — 2ª AÇÃO GLOBAL DOS RUNNERS (apenas Runners presentes no início)
  const eligibleRunners = activatedEnemyIds.filter(id => {
    const e = ctx.enemies[id]
    if (!e || e.health <= 0 || e.newlyAddedBySplit) return false
    const def = input.definitions[e.typeId]
    const actions = def?.actionsPerActivation ?? (e.typeId === 'runner' ? 2 : 1)
    return actions >= 2
  })

  if (eligibleRunners.length > 0) {
    const runnersAttackedStep3 = resolveGlobalAttackPass(
      ctx,
      eligibleRunners,
      'runner_second_action',
      2,
    )
    const runnersMoveStep3 = eligibleRunners.filter(id => !runnersAttackedStep3.has(id))
    resolveGlobalMovePass(ctx, runnersMoveStep3, 'runner_second_action', 2)
  }

  // STEP 4 — NECROMANCER CABALS DARK RITUAL (Range 0–1 no fim da Fase dos Zumbis)
  resolveNecromancerCabalRitual(ctx)

  const nextState: HordeState = {
    graph: input.graph,
    definitions: input.definitions,
    enemies: ctx.enemies,
    survivors: ctx.survivors,
    litZones: ctx.litZones,
    ...(input.noiseByZone !== undefined ? { noiseByZone: input.noiseByZone } : {}),
    ...(input.spawnZones !== undefined ? { spawnZones: input.spawnZones } : {}),
  }

  return {
    state: nextState,
    reserveByType: ctx.reserveByType,
    nextSequenceByType: ctx.nextSequenceByType,
    spawnTokens: ctx.spawnTokens,
    activatedEnemyIds,
    attacks: ctx.attacks,
    moves: ctx.moves,
    splits: ctx.splits,
    escapedNecromancers: ctx.escapedNecromancers,
    extraActivationTypes: ctx.extraActivationTypes,
    defeatTriggered: ctx.defeatTriggered,
    decisions: ctx.decisions,
    events: ctx.events,
  }
}
