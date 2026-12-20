import { getAccessibleZones } from '../../navigation/index.ts'
import { createSoloMatch } from '../solo.ts'
import {
  debugMoveSurvivor,
  debugSetSurvivorHealth,
  debugSetSurvivorXp,
  debugSetZoneNoise,
  debugSpawnEnemy,
  stackZombieDeckTop,
} from './sandboxActions.ts'
import {
  emptyResult,
  nextEventId,
  type CreateDebugPresetOptions,
  type DebugScenarioPresetId,
  type DebugSimulationEvent,
  type DebugStepSummary,
} from './types.ts'

/**
 * Monta um estado de partida pronto para validar um cenário específico do gameplay loop.
 */
export function createDebugScenarioPreset(
  presetId: DebugScenarioPresetId,
  options: CreateDebugPresetOptions = {},
): DebugStepSummary {
  const scenarioId = options.scenarioId ?? 4
  const difficulty = options.difficulty ?? 'normal'
  const seed = options.seed ?? 2026
  const characterIds = options.characterIds ?? ['clovis', 'nelly', 'baldric']

  let state = createSoloMatch({
    scenarioId,
    difficulty,
    seed,
    characterIds,
    skipDifficultyInitialWave: presetId !== 'standard',
  })

  const firstCharId = state.match.participants[0].characterId
  const startZone = state.match.characters[firstCharId].zoneId
  const graph = state.match.navigation.graph
  const adjacentZones = getAccessibleZones(graph, startZone)
  const secondStepZones = adjacentZones.flatMap(z =>
    getAccessibleZones(graph, z).filter(n => n !== startZone && !adjacentZones.includes(n)),
  )
  const allZones = Object.keys(graph.zones)
  const events: DebugSimulationEvent[] = []

  if (presetId === 'zombie_attack_lethal') {
    state = debugSetSurvivorHealth(state, firstCharId, 1).state
    state = debugSpawnEnemy(state, { typeId: 'abomination', zoneId: startZone, count: 1 }).state
    state = debugSpawnEnemy(state, { typeId: 'walker', zoneId: startZone, count: 1 }).state
    events.push({
      id: nextEventId('preset'),
      category: 'sandbox',
      title: 'Preset: Ataque Letal & Morte pronto',
      detail: `${state.match.characterDefinitions[firstCharId]?.name ?? firstCharId} com 1 HP diante de Abominação + Lerdo em ${startZone}. Clique em "1. Ativar Zumbis" ou "Simular Fim de Rodada".`,
      zoneId: startZone,
    })
  } else if (presetId === 'zombie_movement_and_split') {
    const walkerZone = adjacentZones[0] ?? state.match.spawnZones[0] ?? startZone
    const runnerZone =
      secondStepZones[0] ?? adjacentZones[1] ?? state.match.spawnZones[0] ?? startZone
    state = debugSpawnEnemy(state, { typeId: 'walker', zoneId: walkerZone, count: 2 }).state
    state = debugSpawnEnemy(state, { typeId: 'runner', zoneId: runnerZone, count: 1 }).state
    state = debugSpawnEnemy(state, { typeId: 'fatty', zoneId: walkerZone, count: 1 }).state
    state = debugSetZoneNoise(state, startZone, 2).state
    events.push({
      id: nextEventId('preset'),
      category: 'sandbox',
      title: 'Preset: Movimento & Splitting pronto',
      detail: `Zumbis em ${walkerZone} e ${runnerZone} atraídos pelo ruído em ${startZone}. Clique em "1. Ativar Zumbis" para ver caminhada e 2ª ação de Corredor.`,
      zoneId: walkerZone,
    })
  } else if (presetId === 'double_spawn_chain') {
    state = stackZombieDeckTop(state, ['Z47', 'Z48', 'Z08', 'Z11', 'Z09', 'Z07']).state
    events.push({
      id: nextEventId('preset'),
      category: 'card',
      title: 'Preset: Double Spawn Encadeado pronto',
      detail:
        'Topo do Zombie Deck: Z47 (Double Spawn) → Z48 (Double Spawn) → Z08 → Z11 → Z09 → Z07. Clique em "2. Comprar Cartas & Spawnar".',
      cardId: 'Z47',
    })
  } else if (presetId === 'extra_activation') {
    state = debugSetSurvivorXp(state, firstCharId, 7).state
    const zZone = adjacentZones[0] ?? state.match.spawnZones[0] ?? startZone
    state = debugSpawnEnemy(state, { typeId: 'walker', zoneId: zZone, count: 2 }).state
    state = stackZombieDeckTop(state, ['Z37', 'Z04', 'Z05']).state
    events.push({
      id: nextEventId('preset'),
      category: 'card',
      title: 'Preset: Ativação Extra (Amarelo) pronto',
      detail:
        'Sobrevivente em 7 XP (Amarelo), 2 Lerdos no tabuleiro e Z37 (Extra Activation: Walkers) no topo do baralho.',
      cardId: 'Z37',
    })
  } else if (presetId === 'necromancer_spawn') {
    state = stackZombieDeckTop(state, ['Z41', 'Z08', 'Z06']).state
    events.push({
      id: nextEventId('preset'),
      category: 'card',
      title: 'Preset: Spawn de Necromante pronto',
      detail:
        'Z41 (Necromante) no topo do Zombie Deck seguido de Z08. Clique em "2. Comprar Cartas & Spawnar" para ver o Necromante criar um novo Spawn Token e puxar carta imediata.',
      cardId: 'Z41',
    })
  } else if (presetId === 'building_reveal') {
    const closedDoor = Object.values(graph.doors).find(d => d.state === 'closed')
    if (closedDoor) {
      const sideZone = closedDoor.zones[0]
      state = debugMoveSurvivor(state, firstCharId, sideZone).state
      events.push({
        id: nextEventId('preset'),
        category: 'sandbox',
        title: 'Preset: Porta & Spawn de Prédio pronto',
        detail: `${state.match.characterDefinitions[firstCharId]?.name ?? firstCharId} posicionado em ${sideZone} ao lado da porta fechada ${closedDoor.id}. Use "Abrir Porta" na barra de ações.`,
        zoneId: sideZone,
      })
    } else {
      events.push({
        id: nextEventId('preset'),
        category: 'sandbox',
        title: 'Preset: Porta & Spawn de Prédio',
        detail: `Cenário ${scenarioId} sem porta fechada inicial — selecione outro cenário com edifícios.`,
      })
    }
  } else if (presetId === 'combat_and_levelup') {
    state = debugSetSurvivorXp(state, firstCharId, 6).state
    state = debugSpawnEnemy(state, { typeId: 'walker', zoneId: startZone, count: 2 }).state
    const rangeZone = adjacentZones[0] ?? allZones[0]
    if (rangeZone && rangeZone !== startZone) {
      state = debugSpawnEnemy(state, { typeId: 'runner', zoneId: rangeZone, count: 1 }).state
    }
    events.push({
      id: nextEventId('preset'),
      category: 'sandbox',
      title: 'Preset: Combate & Level Up pronto',
      detail: `${state.match.characterDefinitions[firstCharId]?.name ?? firstCharId} com 6 XP (a 1 abate do nível Amarelo +1 PA) com zumbis em ${startZone}. Clique em "Atacar" na barra do herói.`,
      zoneId: startZone,
    })
  } else {
    events.push({
      id: nextEventId('preset'),
      category: 'phase',
      title: `Partida Padrão (Cenário ${scenarioId})`,
      detail: `${state.match.participants.length} sobrevivente(s), ${state.match.enemies.length} zumbi(s), ${state.spawnTokens.filter(t => t.active).length} Spawn Zone(s) ativa(s).`,
    })
  }

  return emptyResult(state, events[0]?.detail ?? 'Preset carregado.', true, events)
}
