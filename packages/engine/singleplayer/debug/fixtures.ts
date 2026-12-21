import { getAccessibleZones } from "../../navigation/index.ts";
import { createSoloMatch } from "../solo.ts";
import type { SoloMatchState } from "../types.ts";
import {
  debugMoveSurvivor,
  debugSetSurvivorHealth,
  debugSetSurvivorXp,
  debugSetZoneNoise,
  debugSpawnEnemy,
  stackZombieDeckTop,
} from "./sandboxActions.ts";
import {
  emptyResult,
  nextEventId,
  type CreateDebugPresetOptions,
  type DebugScenarioPresetId,
  type DebugSimulationEvent,
  type DebugStepSummary,
} from "./types.ts";

interface PresetContext {
  readonly scenarioId: NonNullable<CreateDebugPresetOptions["scenarioId"]>;
  readonly firstCharId: string;
  readonly startZone: string;
  readonly adjacentZones: readonly string[];
  readonly secondStepZones: readonly string[];
  readonly allZones: readonly string[];
}

function applyLethalOrLevelupPreset(
  presetId: "zombie_attack_lethal" | "combat_and_levelup",
  state: SoloMatchState,
  ctx: PresetContext,
  events: DebugSimulationEvent[],
): SoloMatchState {
  const charName = state.match.characterDefinitions[ctx.firstCharId]?.name ?? ctx.firstCharId;
  if (presetId === "zombie_attack_lethal") {
    let next = debugSetSurvivorHealth(state, ctx.firstCharId, 1).state;
    next = debugSpawnEnemy(next, { typeId: "abomination", zoneId: ctx.startZone, count: 1 }).state;
    next = debugSpawnEnemy(next, { typeId: "walker", zoneId: ctx.startZone, count: 1 }).state;
    events.push({
      id: nextEventId("preset"),
      category: "sandbox",
      title: "Preset: Ataque Letal & Morte pronto",
      detail: `${charName} com 1 HP diante de Abominação + Lerdo em ${ctx.startZone}. Clique em "1. Ativar Zumbis" ou "Simular Fim de Rodada".`,
      zoneId: ctx.startZone,
    });
    return next;
  }
  let next = debugSetSurvivorXp(state, ctx.firstCharId, 6).state;
  next = debugSpawnEnemy(next, { typeId: "walker", zoneId: ctx.startZone, count: 2 }).state;
  const rangeZone = ctx.adjacentZones[0] ?? ctx.allZones[0];
  if (rangeZone !== undefined && rangeZone !== ctx.startZone) {
    next = debugSpawnEnemy(next, { typeId: "runner", zoneId: rangeZone, count: 1 }).state;
  }
  events.push({
    id: nextEventId("preset"),
    category: "sandbox",
    title: "Preset: Combate & Level Up pronto",
    detail: `${charName} com 6 XP (a 1 abate do nível Amarelo +1 PA) com zumbis em ${ctx.startZone}. Clique em "Atacar" na barra do herói.`,
    zoneId: ctx.startZone,
  });
  return next;
}

function applyMovementPreset(
  state: SoloMatchState,
  ctx: PresetContext,
  events: DebugSimulationEvent[],
): SoloMatchState {
  const walkerZone = ctx.adjacentZones[0] ?? state.match.spawnZones[0] ?? ctx.startZone;
  const runnerZone =
    ctx.secondStepZones[0] ?? ctx.adjacentZones[1] ?? state.match.spawnZones[0] ?? ctx.startZone;
  let next = debugSpawnEnemy(state, { typeId: "walker", zoneId: walkerZone, count: 2 }).state;
  next = debugSpawnEnemy(next, { typeId: "runner", zoneId: runnerZone, count: 1 }).state;
  next = debugSpawnEnemy(next, { typeId: "fatty", zoneId: walkerZone, count: 1 }).state;
  next = debugSetZoneNoise(next, ctx.startZone, 2).state;
  events.push({
    id: nextEventId("preset"),
    category: "sandbox",
    title: "Preset: Movimento & Splitting pronto",
    detail: `Zumbis em ${walkerZone} e ${runnerZone} atraídos pelo ruído em ${ctx.startZone}. Clique em "1. Ativar Zumbis" para ver caminhada e 2ª ação de Corredor.`,
    zoneId: walkerZone,
  });
  return next;
}

function applyCardPreset(
  presetId: "double_spawn_chain" | "extra_activation" | "necromancer_spawn",
  state: SoloMatchState,
  ctx: PresetContext,
  events: DebugSimulationEvent[],
): SoloMatchState {
  if (presetId === "double_spawn_chain") {
    events.push({
      id: nextEventId("preset"),
      category: "card",
      title: "Preset: Double Spawn Encadeado pronto",
      detail:
        'Topo do Zombie Deck: Z47 (Double Spawn) → Z48 (Double Spawn) → Z08 → Z11 → Z09 → Z07. Clique em "2. Comprar Cartas & Spawnar".',
      cardId: "Z47",
    });
    return stackZombieDeckTop(state, ["Z47", "Z48", "Z08", "Z11", "Z09", "Z07"]).state;
  }
  if (presetId === "extra_activation") {
    let next = debugSetSurvivorXp(state, ctx.firstCharId, 7).state;
    const zZone = ctx.adjacentZones[0] ?? state.match.spawnZones[0] ?? ctx.startZone;
    next = debugSpawnEnemy(next, { typeId: "walker", zoneId: zZone, count: 2 }).state;
    events.push({
      id: nextEventId("preset"),
      category: "card",
      title: "Preset: Ativação Extra (Amarelo) pronto",
      detail:
        "Sobrevivente em 7 XP (Amarelo), 2 Lerdos no tabuleiro e Z37 (Extra Activation: Walkers) no topo do baralho.",
      cardId: "Z37",
    });
    return stackZombieDeckTop(next, ["Z37", "Z04", "Z05"]).state;
  }
  events.push({
    id: nextEventId("preset"),
    category: "card",
    title: "Preset: Spawn de Necromante pronto",
    detail:
      'Z41 (Necromante) no topo do Zombie Deck seguido de Z08. Clique em "2. Comprar Cartas & Spawnar" para ver o Necromante criar um novo Spawn Token e puxar carta imediata.',
    cardId: "Z41",
  });
  return stackZombieDeckTop(state, ["Z41", "Z08", "Z06"]).state;
}

function applyBuildingRevealPreset(
  state: SoloMatchState,
  ctx: PresetContext,
  events: DebugSimulationEvent[],
): SoloMatchState {
  const closedDoor = Object.values(state.match.navigation.graph.doors).find(
    (d) => d.state === "closed",
  );
  if (!closedDoor) {
    events.push({
      id: nextEventId("preset"),
      category: "sandbox",
      title: "Preset: Porta & Spawn de Prédio",
      detail: `Cenário ${ctx.scenarioId} sem porta fechada inicial — selecione outro cenário com edifícios.`,
    });
    return state;
  }
  const sideZone = closedDoor.zones[0];
  const charName = state.match.characterDefinitions[ctx.firstCharId]?.name ?? ctx.firstCharId;
  events.push({
    id: nextEventId("preset"),
    category: "sandbox",
    title: "Preset: Porta & Spawn de Prédio pronto",
    detail: `${charName} posicionado em ${sideZone} ao lado da porta fechada ${closedDoor.id}. Use "Abrir Porta" na barra de ações.`,
    zoneId: sideZone,
  });
  return debugMoveSurvivor(state, ctx.firstCharId, sideZone).state;
}

function applyPresetTransform(
  presetId: DebugScenarioPresetId,
  state: SoloMatchState,
  ctx: PresetContext,
  events: DebugSimulationEvent[],
): SoloMatchState {
  if (presetId === "zombie_attack_lethal" || presetId === "combat_and_levelup") {
    return applyLethalOrLevelupPreset(presetId, state, ctx, events);
  }
  if (presetId === "zombie_movement_and_split") return applyMovementPreset(state, ctx, events);
  if (
    presetId === "double_spawn_chain" ||
    presetId === "extra_activation" ||
    presetId === "necromancer_spawn"
  ) {
    return applyCardPreset(presetId, state, ctx, events);
  }
  if (presetId === "building_reveal") return applyBuildingRevealPreset(state, ctx, events);
  events.push({
    id: nextEventId("preset"),
    category: "phase",
    title: `Partida Padrão (Cenário ${ctx.scenarioId})`,
    detail: `${state.match.participants.length} sobrevivente(s), ${state.match.enemies.length} zumbi(s), ${state.spawnTokens.filter((t) => t.active).length} Spawn Zone(s) ativa(s).`,
  });
  return state;
}

/**
 * Monta um estado de partida pronto para validar um cenário específico do gameplay loop.
 */
export function createDebugScenarioPreset(
  presetId: DebugScenarioPresetId,
  options: CreateDebugPresetOptions = {},
): DebugStepSummary {
  const scenarioId = options.scenarioId ?? 4;
  const baseState = createSoloMatch({
    scenarioId,
    difficulty: options.difficulty ?? "normal",
    seed: options.seed ?? 2026,
    characterIds: options.characterIds ?? ["clovis", "nelly", "baldric"],
    skipDifficultyInitialWave: presetId !== "standard",
  });
  const firstCharId = baseState.match.participants[0].characterId;
  const startZone = baseState.match.characters[firstCharId].zoneId;
  const graph = baseState.match.navigation.graph;
  const adjacentZones = getAccessibleZones(graph, startZone);
  const ctx: PresetContext = {
    scenarioId,
    firstCharId,
    startZone,
    adjacentZones,
    secondStepZones: adjacentZones.flatMap((z) =>
      getAccessibleZones(graph, z).filter((n) => n !== startZone && !adjacentZones.includes(n)),
    ),
    allZones: Object.keys(graph.zones),
  };
  const events: DebugSimulationEvent[] = [];
  const state = applyPresetTransform(presetId, baseState, ctx, events);
  return emptyResult(state, events[0]?.detail ?? "Preset carregado.", true, events);
}
