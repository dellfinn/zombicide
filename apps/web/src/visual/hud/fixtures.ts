import type {
  CharacterSheetViewModel,
  CombatResultView,
  HudLogEntry,
  MissionStatusView,
} from './types'

export const DEMO_CHARACTER_SHEETS: readonly CharacterSheetViewModel[] = [
  {
    characterId: 'aldren',
    name: 'Aldren',
    controllerId: 'player-1',
    zoneId: 'Z-02',
    health: 3,
    maxHealth: 4,
    actionsRemaining: 2,
    xp: 9,
    dangerLevel: 'yellow',
    pressureLevel: 2,
    isActiveTurn: true,
    unlockedSkills: [
      {
        id: 'guarda-firme',
        name: 'Guarda Firme',
        description: 'Reduz 1 ponto de dano recebido ao defender aliados na mesma zona.',
      },
      {
        id: 'passo-resoluto',
        name: 'Passo Resoluto',
        description: 'Concede +1 ação adicional a partir do nível Amarelo.',
      },
    ],
    hands: [
      {
        instanceId: 'espada-longa#1',
        definitionId: 'espada-longa',
        name: 'Espada Longa de Aço',
        category: 'weapon',
      },
      {
        instanceId: 'tocha#1',
        definitionId: 'tocha',
        name: 'Tocha de Resina',
        category: 'utility',
      },
    ],
    armor: {
      instanceId: 'cota-malha#1',
      definitionId: 'cota-malha',
      name: 'Cota de Malha Envelhecida',
      category: 'armor',
    },
    backpack: [
      {
        instanceId: 'elixir#1',
        definitionId: 'elixir',
        name: 'Elixir de Ervas',
        category: 'consumable',
      },
    ],
    handCapacity: 2,
    backpackCapacity: 3,
    actions: [
      { action: 'move', enabled: true, disabledReason: null },
      { action: 'open_door', enabled: false, disabledReason: 'Nenhuma porta fechada adjacente.' },
      { action: 'search', enabled: true, disabledReason: null },
      { action: 'attack', enabled: true, disabledReason: null },
      { action: 'trade', enabled: true, disabledReason: null },
      { action: 'end_turn', enabled: true, disabledReason: null },
    ],
  },
  {
    characterId: 'liria',
    name: 'Líria',
    controllerId: 'player-2',
    zoneId: 'Z-04',
    health: 1,
    maxHealth: 3,
    actionsRemaining: 3,
    xp: 22,
    dangerLevel: 'orange',
    pressureLevel: 2,
    isActiveTurn: false,
    unlockedSkills: [
      {
        id: 'olhar-agucado',
        name: 'Olhar Aguçado',
        description: 'Pode repetir um dado em ataques à distância.',
      },
      {
        id: 'sombra-leve',
        name: 'Sombra Leve',
        description: 'Move-se sem atrair atenção extra em zonas escuras.',
      },
    ],
    hands: [
      {
        instanceId: 'arco-teixo#1',
        definitionId: 'arco-teixo',
        name: 'Arco de Teixo',
        category: 'weapon',
      },
    ],
    armor: null,
    backpack: [
      {
        instanceId: 'adaga#1',
        definitionId: 'adaga',
        name: 'Adaga de Ferro',
        category: 'weapon',
      },
      {
        instanceId: 'frasco-oleo#1',
        definitionId: 'frasco-oleo',
        name: 'Frasco de Óleo',
        category: 'utility',
      },
    ],
    handCapacity: 2,
    backpackCapacity: 3,
    actions: [
      { action: 'move', enabled: false, disabledReason: 'Aguarde o seu turno.' },
      { action: 'open_door', enabled: false, disabledReason: 'Aguarde o seu turno.' },
      { action: 'search', enabled: false, disabledReason: 'Aguarde o seu turno.' },
      { action: 'attack', enabled: false, disabledReason: 'Aguarde o seu turno.' },
      { action: 'trade', enabled: false, disabledReason: 'Aguarde o seu turno.' },
      { action: 'end_turn', enabled: false, disabledReason: 'Aguarde o seu turno.' },
    ],
  },
]

export const DEMO_COMBAT_RESULT: CombatResultView = {
  attackId: 'atk-014',
  attackerId: 'aldren',
  attackerName: 'Aldren',
  weaponName: 'Espada Longa de Aço',
  targetName: 'Andarilho da Cripta',
  rolls: [2, 5, 6],
  effectiveRolls: [2, 5, 6],
  accuracy: 4,
  hits: 2,
  totalDamage: 2,
  armorBlocked: false,
  eliminatedEnemies: [
    { id: 'walker-03', name: 'Andarilho da Cripta' },
  ],
  xpGained: 1,
  timestamp: '21:14:08',
}

export const DEMO_MISSION_IN_PROGRESS: MissionStatusView = {
  missionId: 'mission-01',
  missionName: 'I · A Chama na Cidadela',
  round: 4,
  phase: 'players',
  activePlayerId: 'player-1',
  activePlayerName: 'Aldren',
  status: 'in_progress',
  objective: {
    kind: 'beacon_and_exit',
    beaconZoneId: 'Z-05',
    exitZoneId: 'Z-09',
  },
  activeBeaconZones: ['Z-05'],
  litZones: ['Z-01', 'Z-02', 'Z-05'],
  pressureLevel: 2,
}

export const DEMO_EVENT_LOG: readonly HudLogEntry[] = [
  {
    id: 'evt-1',
    sequence: 1,
    timestamp: '21:10:02',
    category: 'mission',
    message: 'Rodada 4 iniciada. A névoa avança sobre o pátio norte.',
    round: 4,
  },
  {
    id: 'evt-2',
    sequence: 2,
    timestamp: '21:11:19',
    category: 'action',
    actorName: 'Aldren',
    message: 'Moveu-se da zona Z-01 para Z-02.',
    round: 4,
  },
  {
    id: 'evt-3',
    sequence: 3,
    timestamp: '21:12:44',
    category: 'rejection',
    actorName: 'Aldren',
    message: 'Comando recusado.',
    rejectionCode: 'DOOR_CLOSED',
    round: 4,
  },
  {
    id: 'evt-4',
    sequence: 4,
    timestamp: '21:14:08',
    category: 'combat',
    actorName: 'Aldren',
    message: 'Eliminou Andarilho da Cripta com Espada Longa de Aço (+1 XP).',
    round: 4,
  },
]
