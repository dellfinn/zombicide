import test from 'node:test'
import assert from 'node:assert/strict'
import type * as FormattersModule from '../formatters'
import type * as FixturesModule from '../fixtures'
import type { HudLogEntry, MissionStatusView } from '../types'

const formattersUrl = new URL('../formatters.ts', import.meta.url).href
const fixturesUrl = new URL('../fixtures.ts', import.meta.url).href
const engineViewUrl = new URL(
  '../../../../../../packages/engine/view/index.ts',
  import.meta.url,
).href

const formatters = (await import(formattersUrl)) as typeof FormattersModule
const fixtures = (await import(fixturesUrl)) as typeof FixturesModule
const engineView = (await import(engineViewUrl)) as {
  explainCommandRejection: (code: string | undefined, fallback?: string) => string
}

test('CharacterSheetViewModel: alternar entre dois sobreviventes atualiza equipamentos, vida, ações, pressão e habilidades', () => {
  const [aldren, liria] = fixtures.DEMO_CHARACTER_SHEETS
  assert.ok(aldren && liria)

  const selectedFirst = formatters.selectSurvivorSheet(
    fixtures.DEMO_CHARACTER_SHEETS,
    'aldren',
  )
  assert.equal(selectedFirst?.characterId, 'aldren')
  const formattedAldren = formatters.formatCharacterSheet(selectedFirst!)

  assert.equal(formattedAldren.name, 'Aldren')
  assert.equal(formattedAldren.healthText, '3/4')
  assert.equal(formattedAldren.healthPercent, 75)
  assert.equal(formattedAldren.isHealthCritical, false)
  assert.equal(formattedAldren.actionsRemaining, 2)
  assert.equal(formattedAldren.danger.level, 'yellow')
  assert.equal(formattedAldren.danger.label, 'Amarelo')
  assert.equal(formattedAldren.pressureLevel, 2)
  assert.equal(formattedAldren.pressureLabel, 'Pressão 2')
  assert.equal(formattedAldren.handSummary, '2/2')
  assert.equal(formattedAldren.handSlots[0]?.item?.name, 'Espada Longa de Aço')
  assert.equal(formattedAldren.armor?.name, 'Cota de Malha Envelhecida')
  assert.equal(formattedAldren.backpackSummary, '1/3')
  assert.equal(formattedAldren.backpackSlots.length, 3)
  assert.equal(formattedAldren.backpackSlots[1]?.item, null)
  assert.equal(formattedAldren.unlockedSkills.length, 2)

  // Alternância suave para o segundo sobrevivente (C03)
  const selectedSecond = formatters.selectSurvivorSheet(
    fixtures.DEMO_CHARACTER_SHEETS,
    'liria',
  )
  assert.equal(selectedSecond?.characterId, 'liria')
  const formattedLiria = formatters.formatCharacterSheet(selectedSecond!)

  assert.equal(formattedLiria.name, 'Líria')
  assert.equal(formattedLiria.healthText, '1/3')
  assert.equal(formattedLiria.isHealthCritical, true)
  assert.equal(formattedLiria.actionsRemaining, 3)
  assert.equal(formattedLiria.danger.level, 'orange')
  assert.equal(formattedLiria.danger.label, 'Laranja')
  assert.equal(formattedLiria.pressureLevel, 2)
  assert.equal(formattedLiria.isActiveTurn, false)
  assert.equal(formattedLiria.handSummary, '1/2')
  assert.equal(formattedLiria.handSlots[0]?.item?.name, 'Arco de Teixo')
  assert.equal(formattedLiria.handSlots[1]?.item, null)
  assert.equal(formattedLiria.armor, null)
  assert.equal(formattedLiria.backpackSummary, '2/3')
  assert.equal(formattedLiria.unlockedSkills[0]?.name, 'Olhar Aguçado')
})

test('ActionAvailability: mapeia enabled/disabledReason exatamente do servidor e gera intenções tipadas', () => {
  const [aldren, liria] = fixtures.DEMO_CHARACTER_SHEETS
  assert.ok(aldren && liria)

  const aldrenButtons = formatters.mapActionBarItems(aldren, {
    canInteract: true,
    interactLabel: 'Acender Farol',
  })

  const moveBtn = aldrenButtons.find(b => b.kind === 'move')
  const openDoorBtn = aldrenButtons.find(b => b.kind === 'open_door')
  const attackBtn = aldrenButtons.find(b => b.kind === 'attack')
  const interactBtn = aldrenButtons.find(b => b.kind === 'interact')
  const endTurnBtn = aldrenButtons.find(b => b.kind === 'end_turn')

  assert.equal(moveBtn?.enabled, true)
  assert.equal(moveBtn?.disabledReason, null)
  assert.equal(openDoorBtn?.enabled, false)
  assert.equal(openDoorBtn?.disabledReason, 'Nenhuma porta fechada adjacente.')
  assert.equal(attackBtn?.enabled, true)
  assert.equal(interactBtn?.enabled, true)
  assert.equal(endTurnBtn?.enabled, true)

  // Sobrevivente fora do turno nunca tem comando autorizado localmente
  const liriaButtons = formatters.mapActionBarItems(liria)
  assert.ok(liriaButtons.every(btn => btn.enabled === false))
  assert.equal(
    liriaButtons.find(b => b.kind === 'attack')?.disabledReason,
    'Aguarde o seu turno.',
  )

  const intent = formatters.createHudActionIntent('attack', aldren.characterId)
  assert.deepEqual(intent, { type: 'attack', characterId: 'aldren' })
})

test('explainCommandRejection: paridade completa com packages/engine/view/', () => {
  const codes = [
    'DOOR_CLOSED',
    'DOOR_LOCKED',
    'PATH_BLOCKED',
    'NOT_ADJACENT',
    'INSUFFICIENT_ACTIONS',
    'INVALID_PLAYER',
    'DECK_EXHAUSTED',
    'INVENTORY_FULL',
    'NOT_SAME_ZONE',
    'OUT_OF_RANGE',
    'NO_LINE_OF_SIGHT',
    'TARGET_ALREADY_DEFEATED',
    'UNKNOWN_CODE',
    undefined,
  ]

  for (const code of codes) {
    assert.equal(
      formatters.resolveRejectionMessage(code),
      engineView.explainCommandRejection(code),
      `Divergência para o código ${String(code)}`,
    )
  }
})

test('CombatResultBanner: formata dados, limiar, acertos, dano, bloqueio por armadura e XP', () => {
  const hitView = formatters.formatCombatResult(fixtures.DEMO_COMBAT_RESULT)
  assert.equal(hitView.thresholdLabel, '4+')
  assert.equal(hitView.dice.length, 3)
  assert.deepEqual(
    hitView.dice.map(d => d.isHit),
    [false, true, true],
  )
  assert.equal(hitView.hitsLabel, '2 acertos')
  assert.equal(hitView.damageLabel, '2 de dano')
  assert.equal(hitView.eliminatedLabel, 'Eliminado: Andarilho da Cripta')
  assert.equal(hitView.xpLabel, '+1 XP')
  assert.equal(hitView.isHitSuccess, true)

  const blockedView = formatters.formatCombatResult({
    ...fixtures.DEMO_COMBAT_RESULT,
    attackId: 'atk-015',
    totalDamage: 0,
    armorBlocked: true,
    eliminatedEnemies: [],
    xpGained: 0,
  })
  assert.equal(blockedView.armorBlocked, true)
  assert.equal(blockedView.damageLabel, 'Bloqueado por armadura (0 de dano)')
  assert.equal(blockedView.eliminatedLabel, null)
  assert.equal(blockedView.isHitSuccess, false)
})

test('EventLogPanel: ordenação, limite, filtragem e tradução de recusas via explainCommandRejection', () => {
  const entries: readonly HudLogEntry[] = [
    ...fixtures.DEMO_EVENT_LOG,
    {
      id: 'evt-5',
      sequence: 5,
      timestamp: '21:15:00',
      category: 'rejection',
      actorName: 'Líria',
      message: 'Falha genérica',
      rejectionCode: 'OUT_OF_RANGE',
      round: 4,
    },
  ]

  // Ordem decrescente com limite
  const latestTwo = formatters.formatEventLog(entries, {
    order: 'desc',
    limit: 2,
  })
  assert.deepEqual(
    latestTwo.map(e => e.id),
    ['evt-5', 'evt-4'],
  )
  assert.match(latestTwo[0]?.displayMessage ?? '', /fora do alcance/i)

  // Ordem crescente filtrando por categoria rejection
  const rejectionsAsc = formatters.formatEventLog(
    entries,
    { order: 'asc', category: 'rejection' },
    engineView.explainCommandRejection,
  )
  assert.deepEqual(
    rejectionsAsc.map(e => e.id),
    ['evt-3', 'evt-5'],
  )
  assert.match(rejectionsAsc[0]?.displayMessage ?? '', /porta está fechada/i)

  // Pesquisa ignorando acentos e capitalização
  const searchResult = formatters.formatEventLog(entries, {
    query: 'portao',
  })
  assert.equal(searchResult.length, 1)
  assert.equal(searchResult[0]?.id, 'evt-3')
})

test('MissionStatusHud: resume estados em andamento, vitória e derrota (C11, C13)', () => {
  const inProgress = formatters.formatMissionStatus(
    fixtures.DEMO_MISSION_IN_PROGRESS,
  )
  assert.equal(inProgress.roundLabel, 'Rodada 4')
  assert.equal(inProgress.phaseLabel, 'Fase dos Jogadores')
  assert.equal(inProgress.status, 'in_progress')
  assert.equal(inProgress.beaconsCountText, '1/1 farol')
  assert.equal(inProgress.isEnded, false)
  assert.equal(inProgress.outcomeTitle, null)

  const victoryMission: MissionStatusView = {
    ...fixtures.DEMO_MISSION_IN_PROGRESS,
    phase: 'ended',
    status: 'victory',
    outcomeReason: 'Farol aceso e todos os sobreviventes alcançaram a saída Z-09.',
  }
  const victory = formatters.formatMissionStatus(victoryMission)
  assert.equal(victory.isEnded, true)
  assert.equal(victory.statusLabel, 'Vitória')
  assert.equal(victory.outcomeTitle, 'Vitória na Missão')
  assert.match(victory.outcomeDescription ?? '', /saída Z-09/)

  const defeatMission: MissionStatusView = {
    missionId: 'mission-03',
    missionName: 'III · Vigília dos Dois Faróis',
    round: 7,
    phase: 'ended',
    activePlayerId: 'player-2',
    activePlayerName: 'Líria',
    status: 'defeat',
    objective: {
      kind: 'hold_beacons',
      beaconZoneIds: ['Z-03', 'Z-07'],
      requiredRounds: 2,
    },
    activeBeaconZones: [],
    litZones: [],
    beaconHoldRounds: 1,
    pressureLevel: 5,
    outcomeReason: 'Todas as luzes se apagaram ao final da rodada 7.',
  }
  const defeat = formatters.formatMissionStatus(defeatMission)
  assert.equal(defeat.isEnded, true)
  assert.equal(defeat.statusLabel, 'Derrota')
  assert.equal(defeat.outcomeTitle, 'Derrota — A Vigília Caiu')
  assert.equal(defeat.beaconsCountText, '0/2 faróis')
  assert.equal(defeat.pressureLevel, 5)
  assert.match(defeat.outcomeDescription ?? '', /apagaram/)
})

test('MissionStatusHud: formata Quests oficiais com objetivoTokens e ActionBar com interactShortLabel contextual', () => {
  const quest0Mission: MissionStatusView = {
    missionId: 'scenario-0-tutorial',
    missionName: 'Quest 0 · Tutorial: Danse Macabre',
    round: 1,
    phase: 'players',
    activePlayerId: 'solo-1',
    activePlayerName: 'Clovis',
    status: 'in_progress',
    objective: {
      kind: 'beacon_and_exit',
      beaconZoneId: 't0:w',
      exitZoneId: 't1:e',
    },
    officialQuest: {
      kind: 'official_quest',
      questNumber: 0,
      officialTitle: 'Tutorial: Danse Macabre',
      difficulty: 'easy',
      requirements: [{ kind: 'take_all_objectives' }],
      finalRequirement: { kind: 'all_survivors_escape', exitZoneId: 't1:e', requireNoZombies: true },
      specialRules: [],
    },
    objectiveTokens: {
      'q0-obj-blue': { id: 'q0-obj-blue', zoneId: 't0:nw', color: 'blue', revealed: true, taken: true },
      'q0-obj-red-1': { id: 'q0-obj-red-1', zoneId: 't0:se', color: 'red', revealed: false, taken: false },
      'q0-obj-green': { id: 'q0-obj-green', zoneId: 't1:se', color: 'green', revealed: false, taken: false },
    },
    activeBeaconZones: [],
    litZones: ['t0:w'],
    pressureLevel: 0,
  }

  const formatted = formatters.formatMissionStatus(quest0Mission)
  assert.equal(formatted.objectiveTitle, 'Quest 0 · Tutorial: Danse Macabre')
  assert.equal(formatted.counterLabel, 'Objetivos')
  assert.equal(formatted.beaconsCountText, '1/3')
  assert.match(formatted.objectiveProgressText, /Coletar todos os objetivos \(1\/3\)/)
  assert.match(formatted.objectiveProgressText, /Evacuar pela saída t1:e/)

  const [aldren] = fixtures.DEMO_CHARACTER_SHEETS
  assert.ok(aldren)
  const buttons = formatters.mapActionBarItems(aldren, {
    canInteract: true,
    interactLabel: 'Coletar Objetivo (+5 XP)',
    interactShortLabel: 'Objetivo',
  })
  const interactBtn = buttons.find(b => b.kind === 'interact')
  assert.equal(interactBtn?.enabled, true)
  assert.equal(interactBtn?.label, 'Coletar Objetivo (+5 XP)')
  assert.equal(interactBtn?.shortLabel, 'Objetivo')
})
