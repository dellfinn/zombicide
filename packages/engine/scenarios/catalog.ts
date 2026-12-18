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

const SCENARIO_5_COMMANDRY: ScenarioSpec = {
  number: 5,
  id: 'scenario-5-commandry',
  level: 2,
  name: 'Nível 5 · A Comendadoria',
  description:
    'Quest 5 (The Commandry · Médio · 6 peças: 4R, 5R, 6R, 7R, 8R e 9R): abra caminho pela comendadoria, ative o farol da passagem secreta e evacue pela saída.',
  experimental: true,
  recommendedPlayers: [2, 6],
  tileFaces: ['4R', '5R', '6R', '7R', '8R', '9R'],
  board: {
    cols: 2,
    rows: 3,
    placements: [
      { tileInstanceId: 't0', tileDefId: 'tile-7R', col: 0, row: 0, rotation: 0 },
      { tileInstanceId: 't1', tileDefId: 'tile-4R', col: 1, row: 0, rotation: 0 },
      { tileInstanceId: 't2', tileDefId: 'tile-8R', col: 0, row: 1, rotation: 0 },
      { tileInstanceId: 't3', tileDefId: 'tile-6R', col: 1, row: 1, rotation: 180 },
      { tileInstanceId: 't4', tileDefId: 'tile-9R', col: 0, row: 2, rotation: 270 },
      { tileInstanceId: 't5', tileDefId: 'tile-5R', col: 1, row: 2, rotation: 90 },
    ],
  },
  startZoneId: 't2:sw',
  initialLitZones: ['t2:sw'],
  beaconZones: ['t0:ne'],
  exitZoneId: 't3:nw',
  spawnZones: ['t1:se', 't2:nw', 't5:se'],
  initialResources: { walker: 24, runner: 10, fatty: 8, abomination: 1 },
  objective: {
    kind: 'beacon_and_exit',
    beaconZoneId: 't0:ne',
    exitZoneId: 't3:nw',
  },
}

const SCENARIO_6_IN_CALIGINE_ABDITUS: ScenarioSpec = {
  number: 6,
  id: 'scenario-6-in-caligine-abditus',
  level: 2,
  name: 'Nível 6 · Oculto nas Trevas',
  description:
    'Quest 6 (In Caligine Abditus · Médio · 6 peças: 2R, 3R, 5R, 6R, 8R e 9V): atravesse os bairros tomados pelos necromantes, acenda o farol do cofre e alcance a saída.',
  experimental: true,
  recommendedPlayers: [2, 6],
  tileFaces: ['2R', '3R', '5R', '6R', '8R', '9V'],
  board: {
    cols: 2,
    rows: 3,
    placements: [
      { tileInstanceId: 't0', tileDefId: 'tile-9V', col: 0, row: 0, rotation: 180 },
      { tileInstanceId: 't1', tileDefId: 'tile-2R', col: 1, row: 0, rotation: 0 },
      { tileInstanceId: 't2', tileDefId: 'tile-6R', col: 0, row: 1, rotation: 0 },
      { tileInstanceId: 't3', tileDefId: 'tile-3R', col: 1, row: 1, rotation: 0 },
      { tileInstanceId: 't4', tileDefId: 'tile-8R', col: 0, row: 2, rotation: 0 },
      { tileInstanceId: 't5', tileDefId: 'tile-5R', col: 1, row: 2, rotation: 0 },
    ],
  },
  startZoneId: 't4:sw',
  initialLitZones: ['t4:sw'],
  beaconZones: ['t0:se'],
  exitZoneId: 't1:ne',
  spawnZones: ['t0:nw', 't3:se', 't5:ne'],
  initialResources: { walker: 26, runner: 10, fatty: 8, abomination: 1 },
  objective: {
    kind: 'beacon_and_exit',
    beaconZoneId: 't0:se',
    exitZoneId: 't1:ne',
  },
}

const SCENARIO_7_DEAD_TRAIL: ScenarioSpec = {
  number: 7,
  id: 'scenario-7-dead-trail',
  level: 2,
  name: 'Nível 7 · Trilha dos Mortos',
  description:
    'Quest 7 (Dead Trail · Médio · 6 peças: 1R, 2R, 3V, 4R, 5V e 6V): interrompa o ritual necromântico escoltando os artefatos ao longo da trilha até o ponto iluminado.',
  experimental: true,
  recommendedPlayers: [2, 6],
  tileFaces: ['1R', '2R', '3V', '4R', '5V', '6V'],
  board: {
    cols: 2,
    rows: 3,
    placements: [
      { tileInstanceId: 't0', tileDefId: 'tile-3V', col: 0, row: 0, rotation: 0 },
      { tileInstanceId: 't1', tileDefId: 'tile-5V', col: 1, row: 0, rotation: 0 },
      { tileInstanceId: 't2', tileDefId: 'tile-6V', col: 0, row: 1, rotation: 0 },
      { tileInstanceId: 't3', tileDefId: 'tile-1R', col: 1, row: 1, rotation: 0 },
      { tileInstanceId: 't4', tileDefId: 'tile-4R', col: 0, row: 2, rotation: 0 },
      { tileInstanceId: 't5', tileDefId: 'tile-2R', col: 1, row: 2, rotation: 0 },
    ],
  },
  startZoneId: 't4:sw',
  initialLitZones: ['t4:sw', 't1:ne'],
  beaconZones: [],
  exitZoneId: 't1:ne',
  spawnZones: ['t0:nw', 't2:sw', 't5:se'],
  initialResources: { walker: 28, runner: 12, fatty: 10, abomination: 1 },
  objective: {
    kind: 'escort_cart',
    originZoneId: 't4:sw',
    destinationZoneId: 't1:ne',
  },
}

const SCENARIO_8_EVIL_TEMPLE: ScenarioSpec = {
  number: 8,
  id: 'scenario-8-evil-temple',
  level: 3,
  name: 'Nível 8 · O Templo Maligno',
  description:
    'Quest 8 (The Evil Temple · Difícil · 6 peças: 1V, 2R, 4R, 5R, 8R e 9V): purifique o templo mantendo dois faróis acesos sob o cerco dos cofres amaldiçoados.',
  experimental: true,
  recommendedPlayers: [2, 6],
  tileFaces: ['1V', '2R', '4R', '5R', '8R', '9V'],
  board: {
    cols: 3,
    rows: 2,
    placements: [
      { tileInstanceId: 't0', tileDefId: 'tile-8R', col: 0, row: 0, rotation: 0 },
      { tileInstanceId: 't1', tileDefId: 'tile-9V', col: 1, row: 0, rotation: 270 },
      { tileInstanceId: 't2', tileDefId: 'tile-1V', col: 2, row: 0, rotation: 0 },
      { tileInstanceId: 't3', tileDefId: 'tile-5R', col: 0, row: 1, rotation: 0 },
      { tileInstanceId: 't4', tileDefId: 'tile-4R', col: 1, row: 1, rotation: 0 },
      { tileInstanceId: 't5', tileDefId: 'tile-2R', col: 2, row: 1, rotation: 0 },
    ],
  },
  startZoneId: 't3:sw',
  initialLitZones: ['t3:sw'],
  beaconZones: ['t0:nw', 't2:ne'],
  exitZoneId: null,
  spawnZones: ['t1:ne', 't4:se', 't5:se'],
  initialResources: { walker: 30, runner: 12, fatty: 12, abomination: 1 },
  objective: {
    kind: 'hold_beacons',
    beaconZoneIds: ['t0:nw', 't2:ne'],
    requiredRounds: 1,
  },
}

const SCENARIO_9_HELLHOLE: ScenarioSpec = {
  number: 9,
  id: 'scenario-9-hellhole',
  level: 3,
  name: 'Nível 9 · O Abismo',
  description:
    'Quest 9 (The Hellhole · Difícil · 6 peças: 1V, 2R, 6V, 7R, 8V e 9R): atraia a horda para o abismo na peça 1V e mantenha os dois faróis alquímicos acesos para selá-lo.',
  experimental: true,
  recommendedPlayers: [2, 6],
  tileFaces: ['1V', '2R', '6V', '7R', '8V', '9R'],
  board: {
    cols: 3,
    rows: 2,
    placements: [
      { tileInstanceId: 't0', tileDefId: 'tile-7R', col: 0, row: 0, rotation: 0 },
      { tileInstanceId: 't1', tileDefId: 'tile-9R', col: 1, row: 0, rotation: 90 },
      { tileInstanceId: 't2', tileDefId: 'tile-8V', col: 2, row: 0, rotation: 0 },
      { tileInstanceId: 't3', tileDefId: 'tile-2R', col: 0, row: 1, rotation: 180 },
      { tileInstanceId: 't4', tileDefId: 'tile-1V', col: 1, row: 1, rotation: 0 },
      { tileInstanceId: 't5', tileDefId: 'tile-6V', col: 2, row: 1, rotation: 0 },
    ],
  },
  startZoneId: 't0:sw',
  initialLitZones: ['t0:sw'],
  beaconZones: ['t4:se', 't2:ne'],
  exitZoneId: null,
  spawnZones: ['t1:ne', 't3:sw', 't5:se'],
  initialResources: { walker: 32, runner: 14, fatty: 12, abomination: 1 },
  objective: {
    kind: 'hold_beacons',
    beaconZoneIds: ['t4:se', 't2:ne'],
    requiredRounds: 2,
  },
}

const SCENARIO_10_TRIAL_BY_FIRE: ScenarioSpec = {
  number: 10,
  id: 'scenario-10-trial-by-fire',
  level: 3,
  name: 'Nível 10 · Prova de Fogo',
  description:
    'Quest 10 (Trial by Fire · Difícil · 9 peças: 1V–9V/R): quebre os três selos da escola de magia na peça 1V, acenda o farol de Fogo de Dragão e alcance a saída.',
  experimental: true,
  recommendedPlayers: [2, 6],
  tileFaces: ['1V', '2R', '3R', '4V', '5R', '6R', '7R', '8V', '9V'],
  board: {
    cols: 3,
    rows: 3,
    placements: [
      { tileInstanceId: 't0', tileDefId: 'tile-8V', col: 0, row: 0, rotation: 180 },
      { tileInstanceId: 't1', tileDefId: 'tile-3R', col: 1, row: 0, rotation: 0 },
      { tileInstanceId: 't2', tileDefId: 'tile-4V', col: 2, row: 0, rotation: 0 },
      { tileInstanceId: 't3', tileDefId: 'tile-7R', col: 0, row: 1, rotation: 0 },
      { tileInstanceId: 't4', tileDefId: 'tile-6R', col: 1, row: 1, rotation: 270 },
      { tileInstanceId: 't5', tileDefId: 'tile-5R', col: 2, row: 1, rotation: 0 },
      { tileInstanceId: 't6', tileDefId: 'tile-2R', col: 0, row: 2, rotation: 90 },
      { tileInstanceId: 't7', tileDefId: 'tile-1V', col: 1, row: 2, rotation: 0 },
      { tileInstanceId: 't8', tileDefId: 'tile-9V', col: 2, row: 2, rotation: 0 },
    ],
  },
  startZoneId: 't0:nw',
  initialLitZones: ['t0:nw'],
  beaconZones: ['t7:se'],
  exitZoneId: 't2:se',
  spawnZones: ['t2:sw', 't6:sw', 't8:se'],
  initialResources: { walker: 35, runner: 14, fatty: 14, abomination: 1 },
  objective: {
    kind: 'beacon_and_exit',
    beaconZoneId: 't7:se',
    exitZoneId: 't2:se',
  },
}

/**
 * Catálogo ordenado de todas as 11 missões jogáveis (0 a 10).
 */
export const SCENARIO_CATALOG: readonly ScenarioSpec[] = [
  SCENARIO_0_TUTORIAL,
  SCENARIO_1_BEACON_EXIT,
  SCENARIO_2_CART_ESCORT,
  SCENARIO_3_HOLD_BEACONS,
  SCENARIO_4_CITADEL_SIEGE,
  SCENARIO_5_COMMANDRY,
  SCENARIO_6_IN_CALIGINE_ABDITUS,
  SCENARIO_7_DEAD_TRAIL,
  SCENARIO_8_EVIL_TEMPLE,
  SCENARIO_9_HELLHOLE,
  SCENARIO_10_TRIAL_BY_FIRE,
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
