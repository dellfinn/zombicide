import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  EQUIPMENT_STANCES,
  resolveClipNameForStance,
  resolveEquipmentStance,
} from '../stanceResolver.ts'

describe('stanceResolver', () => {
  it('mapeia todos os 28 EquipmentAssetId para a postura correta', () => {
    const expected: ReadonlyArray<readonly [string, string]> = [
      // Armas 1M
      ['espada', 'sword_1h'],
      ['espada-curta', 'sword_1h'],
      ['adaga', 'sword_1h'],
      ['machado', 'sword_1h'],
      // Armas pesadas 2M
      ['machado-duplo', 'heavy_2h'],
      ['martelo', 'heavy_2h'],
      // Arcos
      ['arco-curto', 'bow'],
      ['arco-longo', 'bow'],
      // Bestas
      ['besta', 'crossbow'],
      ['besta-de-mao', 'crossbow'],
      ['besta-de-repeticao', 'crossbow'],
      ['besta-orc', 'crossbow'],
      // Munição
      ['flecha', 'unarmed'],
      ['virote', 'unarmed'],
      // Escudo
      ['escudo', 'sword_shield'],
      // Armaduras
      ['armadura-de-couro', 'unarmed'],
      ['armadura-de-placas', 'unarmed'],
      ['cota-de-malha', 'unarmed'],
      // Magia / utilitários de mão
      ['grimorio', 'magic'],
      ['grimorio-azul', 'magic'],
      ['pergaminho', 'magic'],
      ['tocha', 'magic'],
      ['bilis-de-dragao', 'magic'],
      // Consumíveis
      ['agua', 'unarmed'],
      ['macas', 'unarmed'],
      ['carne-seca', 'unarmed'],
      ['pao', 'unarmed'],
      ['suprimentos', 'unarmed'],
    ]

    assert.equal(expected.length, 28)
    for (const [assetId, expectedStance] of expected) {
      assert.equal(
        resolveEquipmentStance([assetId]),
        expectedStance,
        `EquipmentAssetId "${assetId}" deveria resolver para "${expectedStance}"`,
      )
    }
  })

  it('respeita precedência em combinações de 2 mãos, entradas vazias, desconhecidas e case-insensitive', () => {
    assert.equal(resolveEquipmentStance(), 'unarmed')
    assert.equal(resolveEquipmentStance(null), 'unarmed')
    assert.equal(resolveEquipmentStance([]), 'unarmed')
    assert.equal(resolveEquipmentStance(['item-desconhecido']), 'unarmed')
    assert.equal(resolveEquipmentStance(['armadura-de-placas']), 'unarmed')
    assert.equal(resolveEquipmentStance(['espada', 'escudo']), 'sword_shield')
    assert.equal(resolveEquipmentStance(['adaga', 'adaga']), 'sword_1h')
    assert.equal(resolveEquipmentStance(['arco-curto', 'flecha']), 'bow')
    assert.equal(resolveEquipmentStance(['ARCO-LONGO', 'escudo']), 'bow')
    assert.equal(resolveEquipmentStance(['BESTA-ORC', 'virote']), 'crossbow')
    assert.equal(resolveEquipmentStance(['martelo', 'tocha']), 'heavy_2h')
    assert.equal(resolveEquipmentStance(['  Grimorio-Azul  ']), 'magic')
    assert.equal(EQUIPMENT_STANCES.length, 7)
  })

  it('resolve clipes na ordem <base>_<stance> -> <base>_sword_1h -> <base> -> fallback', () => {
    const heroClips = [
      'repouso',
      'andar',
      'atacar',
      'repouso_bow',
      'atacar_bow',
      'repouso_sword_1h',
      'atacar_sword_1h',
    ]

    assert.equal(resolveClipNameForStance('IDLE', 'bow', heroClips), 'repouso_bow')
    assert.equal(resolveClipNameForStance('ATTACKING', 'bow', heroClips), 'atacar_bow')
    // Fallback sword_shield -> sword_1h
    assert.equal(
      resolveClipNameForStance('IDLE', 'sword_shield', heroClips),
      'repouso_sword_1h',
    )
    assert.equal(
      resolveClipNameForStance('ATTACKING', 'sword_shield', heroClips),
      'atacar_sword_1h',
    )
    // Fallback sword_shield -> sword_shield quando disponível
    assert.equal(
      resolveClipNameForStance('IDLE', 'sword_shield', [
        ...heroClips,
        'repouso_sword_shield',
      ]),
      'repouso_sword_shield',
    )
    // Fallback para base quando postura não existe
    assert.equal(resolveClipNameForStance('IDLE', 'crossbow', heroClips), 'repouso')
    assert.equal(resolveClipNameForStance('RUNNING', 'bow', heroClips), 'andar')
    assert.equal(resolveClipNameForStance('CASTING', 'magic', heroClips), 'atacar')
    assert.equal(resolveClipNameForStance('OPENING', 'unarmed', heroClips), 'atacar')
    // Sem nenhum clipe
    assert.equal(resolveClipNameForStance('IDLE', 'unarmed', []), null)
    // Apenas clipe arbitrário
    assert.equal(resolveClipNameForStance('IDLE', 'bow', ['custom']), 'custom')
  })
})
