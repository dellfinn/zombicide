import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createSoloMatch, dispatchSoloCommand } from '../../../../../../packages/engine/singleplayer/index.ts'
import {
  SOLO_PARTY_PRESETS,
  clearSoloMatch,
  loadSoloMatch,
  saveSoloMatch,
  toggleSoloCharacterSelection,
  type StorageLike,
} from '../soloStorage.ts'

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>()
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    removeItem: key => {
      map.delete(key)
    },
  }
}

describe('Single Player UI Storage & Selection Helpers', () => {
  it('salva, carrega e limpa partida solo em storage injetado', () => {
    const storage = createMemoryStorage()
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ['clovis', 'nelly'],
      difficulty: 'veteran',
      seed: 2026,
    })
    const moved = dispatchSoloCommand(solo, { type: 'end_turn' })
    assert.equal(moved.ok, true)

    assert.equal(saveSoloMatch(moved.state, storage, '2026-12-18T12:00:00.000Z'), true)
    const loaded = loadSoloMatch(storage)
    assert.ok(loaded)
    assert.equal(loaded.savedAt, '2026-12-18T12:00:00.000Z')
    assert.deepEqual(loaded.state, moved.state)

    clearSoloMatch(storage)
    assert.equal(loadSoloMatch(storage), null)
  })

  it('retorna null para JSON corrompido no storage', () => {
    const storage = createMemoryStorage()
    storage.setItem('vigilia:solo-match:v1', '{broken')
    assert.equal(loadSoloMatch(storage), null)
  })

  it('garante entre 1 e 6 sobreviventes ao alternar seleção', () => {
    // Não remove o último sobrevivente
    assert.deepEqual(toggleSoloCharacterSelection(['clovis'], 'clovis'), ['clovis'])

    // Adiciona segundo sobrevivente
    assert.deepEqual(toggleSoloCharacterSelection(['clovis'], 'nelly'), ['clovis', 'nelly'])

    // Remove sobrevivente quando há mais de 1
    assert.deepEqual(toggleSoloCharacterSelection(['clovis', 'nelly'], 'clovis'), ['nelly'])

    // Respeita limite máximo de 6
    const full = SOLO_PARTY_PRESETS.find(p => p.count === 6)!.characterIds
    assert.equal(full.length, 6)
    assert.deepEqual(toggleSoloCharacterSelection(full, 'extra', 6), full)
  })
})
