import {
  createScenario1BeaconExit,
  createScenario2CartEscort,
  createScenario3HoldTwoBeacons,
} from '../missions/index.ts'
import type { ScenarioKey, ScenarioSpec, ScenarioSummary } from './types.ts'

const baseScenario1 = createScenario1BeaconExit()
const baseScenario2 = createScenario2CartEscort()
const baseScenario3 = createScenario3HoldTwoBeacons()

const SCENARIO_0_TUTORIAL: ScenarioSpec = {
  number: 0,
  id: 'scenario-0-tutorial',
  level: 1,
  name: 'Tutorial · Portão da Vigília',
  description:
    'Cenário enxuto de introdução com duas peças (4V e 9R): acenda o farol da praça e atravesse até a saída.',
  experimental: true,
  recommendedPlayers: [1, 4],
  tileFaces: ['4V', '9R'],
  board: {
    cols: 2,
    rows: 1,
    placements: [
      { tileInstanceId: 't0', tileDefId: 'tile-4V', col: 0, row: 0, rotation: 0 },
      { tileInstanceId: 't1', tileDefId: 'tile-9R', col: 1, row: 0, rotation: 0 },
    ],
  },
  startZoneId: 't0:sw',
  initialLitZones: ['t0:sw'],
  beaconZones: ['t1:sw'],
  exitZoneId: 't1:ne',
  spawnZones: ['t1:se'],
  initialResources: { walker: 8, runner: 2 },
  objective: {
    kind: 'beacon_and_exit',
    beaconZoneId: 't1:sw',
    exitZoneId: 't1:ne',
  },
}

const SCENARIO_1_BEACON_EXIT: ScenarioSpec = {
  number: 1,
  id: 'scenario-1-beacon-exit',
  level: baseScenario1.level,
  name: baseScenario1.name,
  description: baseScenario1.description,
  experimental: baseScenario1.experimental,
  recommendedPlayers: [1, 4],
  tileFaces: ['1V', '2R', '8V', '9V'],
  board: {
    cols: 2,
    rows: 2,
    placements: [
      { tileInstanceId: 't0', tileDefId: 'tile-1V', col: 0, row: 0, rotation: 0 },
      { tileInstanceId: 't1', tileDefId: 'tile-2R', col: 1, row: 0, rotation: 0 },
      { tileInstanceId: 't2', tileDefId: 'tile-8V', col: 0, row: 1, rotation: 0 },
      { tileInstanceId: 't3', tileDefId: 'tile-9V', col: 1, row: 1, rotation: 0 },
    ],
  },
  startZoneId: 't0:sw',
  initialLitZones: ['t0:sw'],
  beaconZones: ['t3:nw'],
  exitZoneId: 't1:ne',
  spawnZones: ['t2:sw', 't3:se'],
  initialResources: { ...baseScenario1.initialResources },
  objective: {
    kind: 'beacon_and_exit',
    beaconZoneId: 't3:nw',
    exitZoneId: 't1:ne',
  },
}

const SCENARIO_2_CART_ESCORT: ScenarioSpec = {
  number: 2,
  id: 'scenario-2-cart-escort',
  level: baseScenario2.level,
  name: baseScenario2.name,
  description: baseScenario2.description,
  experimental: baseScenario2.experimental,
  recommendedPlayers: [2, 4],
  tileFaces: ['4V', '5R', '7V', '8R'],
  board: {
    cols: 2,
    rows: 2,
    placements: [
      { tileInstanceId: 't0', tileDefId: 'tile-4V', col: 0, row: 0, rotation: 0 },
      { tileInstanceId: 't1', tileDefId: 'tile-5R', col: 1, row: 0, rotation: 0 },
      { tileInstanceId: 't2', tileDefId: 'tile-7V', col: 0, row: 1, rotation: 0 },
      { tileInstanceId: 't3', tileDefId: 'tile-8R', col: 1, row: 1, rotation: 0 },
    ],
  },
  startZoneId: 't0:sw',
  initialLitZones: ['t0:sw', 't3:se'],
  beaconZones: [],
  exitZoneId: 't3:se',
  spawnZones: ['t1:ne', 't2:sw'],
  initialResources: { ...baseScenario2.initialResources },
  objective: {
    kind: 'escort_cart',
    originZoneId: 't0:sw',
    destinationZoneId: 't3:se',
  },
}

const SCENARIO_3_HOLD_BEACONS: ScenarioSpec = {
  number: 3,
  id: 'scenario-3-hold-beacons',
  level: baseScenario3.level,
  name: baseScenario3.name,
  description: baseScenario3.description,
  experimental: baseScenario3.experimental,
  recommendedPlayers: [2, 6],
  tileFaces: ['1R', '2R', '3V', '4V', '5R', '9V'],
  board: {
    cols: 3,
    rows: 2,
    placements: [
      { tileInstanceId: 't0', tileDefId: 'tile-1R', col: 0, row: 0, rotation: 0 },
      { tileInstanceId: 't1', tileDefId: 'tile-2R', col: 1, row: 0, rotation: 0 },
      { tileInstanceId: 't2', tileDefId: 'tile-3V', col: 2, row: 0, rotation: 0 },
      { tileInstanceId: 't3', tileDefId: 'tile-4V', col: 0, row: 1, rotation: 0 },
      { tileInstanceId: 't4', tileDefId: 'tile-5R', col: 1, row: 1, rotation: 0 },
      { tileInstanceId: 't5', tileDefId: 'tile-9V', col: 2, row: 1, rotation: 0 },
    ],
  },
  startZoneId: 't3:sw',
  initialLitZones: ['t3:sw'],
  beaconZones: ['t0:ne', 't5:se'],
  exitZoneId: null,
  spawnZones: ['t2:ne', 't4:sw', 't5:nw'],
  initialResources: { ...baseScenario3.initialResources },
  objective: {
    kind: 'hold_beacons',
    beaconZoneIds: ['t0:ne', 't5:se'],
    requiredRounds:
      baseScenario3.objective.kind === 'hold_beacons'
        ? baseScenario3.objective.requiredRounds
        : 1,
  },
}

const SCENARIO_4_CITADEL_SIEGE: ScenarioSpec = {
  number: 4,
  id: 'scenario-4-citadel-siege',
  level: 3,
  name: 'Nível 4 · Cerco da Cidadela',
  description:
    'Cenário completo com seis peças (1R, 2R, 3R, 5R, 6R e 8R): atravesse os bairros, acenda o farol da cidadela e alcance o portão leste.',
  experimental: true,
  recommendedPlayers: [2, 6],
  tileFaces: ['1R', '2R', '3R', '5R', '6R', '8R'],
  board: {
    cols: 3,
    rows: 2,
    placements: [
      { tileInstanceId: 't0', tileDefId: 'tile-1R', col: 0, row: 0, rotation: 0 },
      { tileInstanceId: 't1', tileDefId: 'tile-2R', col: 1, row: 0, rotation: 0 },
      { tileInstanceId: 't2', tileDefId: 'tile-3R', col: 2, row: 0, rotation: 0 },
      { tileInstanceId: 't3', tileDefId: 'tile-5R', col: 0, row: 1, rotation: 0 },
      { tileInstanceId: 't4', tileDefId: 'tile-6R', col: 1, row: 1, rotation: 0 },
      { tileInstanceId: 't5', tileDefId: 'tile-8R', col: 2, row: 1, rotation: 0 },
    ],
  },
  startZoneId: 't0:sw',
  initialLitZones: ['t0:sw'],
  beaconZones: ['t4:nw'],
  exitZoneId: 't2:ne',
  spawnZones: ['t0:nw', 't3:sw', 't5:se'],
  initialResources: { walker: 24, runner: 10, fatty: 6, abomination: 1 },
  objective: {
    kind: 'beacon_and_exit',
    beaconZoneId: 't4:nw',
    exitZoneId: 't2:ne',
  },
}

/**
 * Catálogo ordenado dos cenários jogáveis 0 a 4.
 */
export const SCENARIO_CATALOG: readonly ScenarioSpec[] = [
  SCENARIO_0_TUTORIAL,
  SCENARIO_1_BEACON_EXIT,
  SCENARIO_2_CART_ESCORT,
  SCENARIO_3_HOLD_BEACONS,
  SCENARIO_4_CITADEL_SIEGE,
]

export function getScenarioSpec(scenarioId: ScenarioKey): ScenarioSpec {
  const found =
    typeof scenarioId === 'number'
      ? SCENARIO_CATALOG.find(s => s.number === scenarioId)
      : SCENARIO_CATALOG.find(s => s.id === scenarioId)

  if (!found) {
    throw new Error(`Cenário não encontrado no catálogo: "${String(scenarioId)}".`)
  }
  return structuredClone(found)
}

export function listScenarioSummaries(): readonly ScenarioSummary[] {
  return SCENARIO_CATALOG.map(spec => ({
    number: spec.number,
    id: spec.id,
    level: spec.level,
    name: spec.name,
    description: spec.description,
    experimental: spec.experimental,
    tileFaces: [...spec.tileFaces],
    tileCount: spec.board.placements.length,
    cols: spec.board.cols,
    rows: spec.board.rows,
    recommendedPlayers: [spec.recommendedPlayers[0], spec.recommendedPlayers[1]],
    objectiveKind: spec.objective.kind,
  }))
}
