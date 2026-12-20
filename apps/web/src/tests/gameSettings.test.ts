import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DEFAULT_CHARACTER_CATALOG,
  createPlayableMatch,
  getScenarioSpec,
} from '../../../../packages/engine/scenarios/index.ts'
import {
  DEFAULT_GAME_SETTINGS,
  GAME_SETTINGS_STORAGE_KEY,
  advancePlayableMatchTurn,
  applyActionWithAutoEnd,
  loadGameSettings,
  saveGameSettings,
  shouldAutoEndTurn,
  type SettingsStorageLike,
} from '../gameSettings.ts'

function createMemoryStorage(initial?: Record<string, string>): SettingsStorageLike {
  const map = new Map<string, string>(Object.entries(initial ?? {}))
  return {
    getItem(key: string) {
      return map.get(key) ?? null
    },
    setItem(key: string, value: string) {
      map.set(key, value)
    },
  }
}

function buildTestMatch() {
  const participants = DEFAULT_CHARACTER_CATALOG.slice(0, 3).map((char, idx) => ({
    playerId: `p${idx + 1}`,
    characterId: char.id,
    displayName: char.name,
  }))
  const match = createPlayableMatch({
    scenarioId: 4,
    seed: 2026,
    participants,
  })
  const spec = getScenarioSpec(4)
  return { match, spec }
}

describe('GameSettings e encerramento automático de turno', () => {
  it('vem ativado por padrão e persiste/restaura corretamente no storage', () => {
    assert.equal(DEFAULT_GAME_SETTINGS.autoEndTurnWhenOutOfActions, true)

    const storage = createMemoryStorage()
    assert.deepEqual(loadGameSettings(storage), DEFAULT_GAME_SETTINGS)

    saveGameSettings({ autoEndTurnWhenOutOfActions: false }, storage)
    assert.deepEqual(loadGameSettings(storage), {
      ...DEFAULT_GAME_SETTINGS,
      autoEndTurnWhenOutOfActions: false,
    })

    const corruptStorage = createMemoryStorage({
      [GAME_SETTINGS_STORAGE_KEY]: '{invalid-json',
    })
    assert.deepEqual(loadGameSettings(corruptStorage), DEFAULT_GAME_SETTINGS)
  })

  it('encerra o turno automaticamente quando as ações do personagem ativo chegam a 0 e a opção está ativa', () => {
    const { match, spec } = buildTestMatch()
    const firstParticipant = match.participants[0]
    const secondParticipant = match.participants[1]

    // Ainda com 1 ação restante: não encerra
    const withOneAction = {
      ...match,
      revision: match.revision + 1,
      characters: {
        ...match.characters,
        [firstParticipant.characterId]: {
          ...match.characters[firstParticipant.characterId],
          actionsRemaining: 1,
        },
      },
    }
    const midRes = applyActionWithAutoEnd(withOneAction, DEFAULT_GAME_SETTINGS, spec.startZoneId)
    assert.equal(midRes.autoEnded, false)
    assert.equal(midRes.match.activePlayerId, firstParticipant.playerId)

    // Ao chegar a 0 ações: encerra automaticamente e sincroniza navigation.activePlayerId
    const withZeroActions = {
      ...withOneAction,
      revision: withOneAction.revision + 1,
      characters: {
        ...withOneAction.characters,
        [firstParticipant.characterId]: {
          ...withOneAction.characters[firstParticipant.characterId],
          actionsRemaining: 0,
        },
      },
    }
    const endRes = applyActionWithAutoEnd(withZeroActions, DEFAULT_GAME_SETTINGS, spec.startZoneId)
    assert.equal(endRes.autoEnded, true)
    assert.equal(endRes.wrappedRound, false)
    assert.equal(endRes.match.activePlayerId, secondParticipant.playerId)
    assert.equal(endRes.match.navigation.activePlayerId, secondParticipant.playerId)
    assert.equal(endRes.nextParticipant?.characterId, secondParticipant.characterId)
    assert.equal(endRes.match.revision, withZeroActions.revision + 1)
  })

  it('não encerra o turno automaticamente quando a configuração está desativada', () => {
    const { match, spec } = buildTestMatch()
    const firstParticipant = match.participants[0]

    const withZeroActions = {
      ...match,
      revision: match.revision + 1,
      characters: {
        ...match.characters,
        [firstParticipant.characterId]: {
          ...match.characters[firstParticipant.characterId],
          actionsRemaining: 0,
        },
      },
    }

    const res = applyActionWithAutoEnd(
      withZeroActions,
      { autoEndTurnWhenOutOfActions: false },
      spec.startZoneId,
    )
    assert.equal(res.autoEnded, false)
    assert.equal(res.match.activePlayerId, firstParticipant.playerId)
    assert.equal(res.match.revision, withZeroActions.revision)
  })

  it('não encerra automaticamente após vitória ou derrota da missão', () => {
    const { match } = buildTestMatch()
    const firstParticipant = match.participants[0]

    const endedMatch = {
      ...match,
      mission: {
        ...match.mission,
        status: 'victory' as const,
      },
      characters: {
        ...match.characters,
        [firstParticipant.characterId]: {
          ...match.characters[firstParticipant.characterId],
          actionsRemaining: 0,
        },
      },
    }

    assert.equal(shouldAutoEndTurn(endedMatch, DEFAULT_GAME_SETTINGS), false)
  })

  it('ao concluir o turno do último jogador, avança rodada e restaura ações em characters e navigation', () => {
    const { match, spec } = buildTestMatch()
    const lastParticipant = match.participants[match.participants.length - 1]
    const firstParticipant = match.participants[0]

    const depletedMatch = {
      ...match,
      activePlayerId: lastParticipant.playerId,
      characters: Object.fromEntries(
        match.participants.map(p => [
          p.characterId,
          { ...match.characters[p.characterId], actionsRemaining: 0 },
        ]),
      ),
      navigation: {
        ...match.navigation,
        activePlayerId: lastParticipant.playerId,
        entities: Object.fromEntries(
          match.participants.map(p => [
            p.characterId,
            { ...match.navigation.entities[p.characterId], actionsRemaining: 0 },
          ]),
        ),
      },
    }

    const res = advancePlayableMatchTurn(depletedMatch, spec.startZoneId)
    assert.equal(res.wrappedRound, true)
    assert.equal(res.match.round, match.round + 1)
    assert.equal(res.match.activePlayerId, firstParticipant.playerId)
    assert.equal(res.match.navigation.activePlayerId, firstParticipant.playerId)
    for (const p of match.participants) {
      const expected = match.characterDefinitions[p.characterId]?.baseActionsPerTurn ?? 3
      assert.equal(res.match.characters[p.characterId].actionsRemaining, expected)
      assert.equal(res.match.navigation.entities[p.characterId].actionsRemaining, expected)
    }
  })

  it('dispatchSoloCommandWithAutoEnd encerra turno automaticamente ao gastar a última ação no modo solo', async () => {
    const { createSoloMatch } = await import('../../../../packages/engine/singleplayer/index.ts')
    const { getAccessibleZones } = await import('../../../../packages/engine/navigation/index.ts')
    const { dispatchSoloCommandWithAutoEnd } = await import('../gameSettings.ts')

    const initial = createSoloMatch({
      scenarioId: 4,
      characterIds: ['clovis', 'baldric', 'silas'],
      difficulty: 'normal',
      seed: 2026,
    })

    const firstPlayerId = initial.match.activePlayerId
    const secondPlayerId = initial.match.turnOrder[1]

    const nextZoneFor = (state: typeof initial, charId: string) =>
      getAccessibleZones(state.match.navigation.graph, state.match.navigation.entities[charId].zoneId)[0]

    const s1 = dispatchSoloCommandWithAutoEnd(
      initial,
      { type: 'move', targetZoneId: nextZoneFor(initial, 'clovis') },
      DEFAULT_GAME_SETTINGS,
    )
    assert.equal(s1.result.ok, true)
    assert.equal(s1.autoEndResult, null)
    assert.equal(s1.finalState.match.activePlayerId, firstPlayerId)

    const s2 = dispatchSoloCommandWithAutoEnd(
      s1.finalState,
      { type: 'move', targetZoneId: nextZoneFor(s1.finalState, 'clovis') },
      DEFAULT_GAME_SETTINGS,
    )
    assert.equal(s2.result.ok, true)
    assert.equal(s2.autoEndResult, null)
    assert.equal(s2.finalState.match.activePlayerId, firstPlayerId)

    const s3 = dispatchSoloCommandWithAutoEnd(
      s2.finalState,
      { type: 'move', targetZoneId: nextZoneFor(s2.finalState, 'clovis') },
      DEFAULT_GAME_SETTINGS,
    )
    assert.equal(s3.result.ok, true)
    assert.notEqual(s3.autoEndResult, null)
    assert.equal(s3.finalState.match.activePlayerId, secondPlayerId)

    const disabledSettings = { autoEndTurnWhenOutOfActions: false }
    const d1 = dispatchSoloCommandWithAutoEnd(
      s3.finalState,
      { type: 'move', targetZoneId: nextZoneFor(s3.finalState, 'baldric') },
      disabledSettings,
    )
    const d2 = dispatchSoloCommandWithAutoEnd(
      d1.finalState,
      { type: 'move', targetZoneId: nextZoneFor(d1.finalState, 'baldric') },
      disabledSettings,
    )
    const d3 = dispatchSoloCommandWithAutoEnd(
      d2.finalState,
      { type: 'move', targetZoneId: nextZoneFor(d2.finalState, 'baldric') },
      disabledSettings,
    )
    assert.equal(d3.result.ok, true)
    assert.equal(d3.autoEndResult, null)
    assert.equal(d3.finalState.match.activePlayerId, secondPlayerId)
  })

  it('não encerra o turno automaticamente enquanto houver ação livre tipada (ex.: Sede de Sangue no último PA)', () => {
    const { match } = buildTestMatch()
    const firstParticipant = match.participants[0]

    const matchWithFreeMelee = {
      ...match,
      characters: {
        ...match.characters,
        [firstParticipant.characterId]: {
          ...match.characters[firstParticipant.characterId],
          actionsRemaining: 0,
          typedFreeActionsRemaining: { melee: 1 },
        },
      },
    }

    assert.equal(shouldAutoEndTurn(matchWithFreeMelee, DEFAULT_GAME_SETTINGS), false)

    const matchAfterConsumingFreeMelee = {
      ...matchWithFreeMelee,
      characters: {
        ...matchWithFreeMelee.characters,
        [firstParticipant.characterId]: {
          ...matchWithFreeMelee.characters[firstParticipant.characterId],
          typedFreeActionsRemaining: {},
        },
      },
    }

    assert.equal(shouldAutoEndTurn(matchAfterConsumingFreeMelee, DEFAULT_GAME_SETTINGS), true)
  })
})
