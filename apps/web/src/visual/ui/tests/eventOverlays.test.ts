import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  OFFICIAL_BANDS_ORDER,
  PIP_POSITIONS,
  clampDieValue,
  formatCardStamp,
  getDiePipPositions,
  inferSilhouetteFromText,
} from '../eventOverlays/helpers.ts'

describe('EventOverlays — fachada de exports e helpers puros', () => {
  it('re-exporta todos os 6 overlays e tipos públicos na fachada EventOverlays.tsx', () => {
    const facadeSrc = readFileSync(
      fileURLToPath(new URL('../EventOverlays.tsx', import.meta.url)),
      'utf8',
    )
    const barrelSrc = readFileSync(
      fileURLToPath(new URL('../eventOverlays/index.ts', import.meta.url)),
      'utf8',
    )

    const requiredExports = [
      'SpawnCardOverlay',
      'ExtraActivationBanner',
      'NecromancerSpawnOverlay',
      'SearchRevealOverlay',
      'CombatDiceOverlay',
      'ArmorRollOverlay',
      'SpawnCardSilhouetteKind',
      'SpawnCardData',
      'SpawnCardOverlayProps',
      'ExtraActivationBannerProps',
      'NecromancerSpawnOverlayProps',
      'SearchRevealOverlayProps',
      'CombatDiceOverlayProps',
      'ArmorRollOverlayProps',
    ]

    for (const sym of requiredExports) {
      assert.ok(
        facadeSrc.includes(sym),
        `EventOverlays.tsx deve continuar exportando ${sym}`,
      )
      assert.ok(
        barrelSrc.includes(sym),
        `eventOverlays/index.ts deve exportar ${sym}`,
      )
    }
    assert.ok(
      facadeSrc.includes("from './eventOverlays/index'") || facadeSrc.includes("from './eventOverlays'"),
      'EventOverlays.tsx deve delegar para ./eventOverlays',
    )
    assert.ok(
      barrelSrc.includes("from './Die3D'"),
      'eventOverlays/index.ts deve exportar Die3D',
    )
  })

  it('limita o valor do dado entre 1 e 6 e retorna pips correspondentes', () => {
    assert.equal(clampDieValue(0), 1)
    assert.equal(clampDieValue(-4), 1)
    assert.equal(clampDieValue(1), 1)
    assert.equal(clampDieValue(3.6), 4)
    assert.equal(clampDieValue(6), 6)
    assert.equal(clampDieValue(99), 6)

    for (let face = 1; face <= 6; face += 1) {
      assert.equal(getDiePipPositions(face).length, face)
      assert.deepEqual(getDiePipPositions(face), PIP_POSITIONS[face])
    }
    assert.equal(getDiePipPositions(0).length, 1)
    assert.equal(getDiePipPositions(10).length, 6)
  })

  it('mantém a ordem oficial de faixas de perigo (Vermelho → Laranja → Amarelo → Azul)', () => {
    assert.deepEqual(OFFICIAL_BANDS_ORDER, ['red', 'orange', 'yellow', 'blue'])
  })

  it('formata corretamente o carimbo numérico da carta de spawn', () => {
    assert.equal(formatCardStamp('Z07'), '#07')
    assert.equal(formatCardStamp('42'), '#42')
    assert.equal(formatCardStamp('CARD-123'), '#123')
    assert.equal(formatCardStamp('EXTRA'), '#EXTRA')
  })

  it('infere corretamente a silhueta do inimigo a partir do texto da linha', () => {
    assert.equal(inferSilhouetteFromText('2 Lerdos'), 'walker')
    assert.equal(inferSilhouetteFromText('1 Walker'), 'walker')
    assert.equal(inferSilhouetteFromText('3 Corredores'), 'runner')
    assert.equal(inferSilhouetteFromText('2 Runners'), 'runner')
    assert.equal(inferSilhouetteFromText('1 Balofo + 2 Lerdos'), 'fatty')
    assert.equal(inferSilhouetteFromText('1 Fatty'), 'fatty')
    assert.equal(inferSilhouetteFromText('1 Abominação'), 'abomination')
    assert.equal(inferSilhouetteFromText('1 Necromante'), 'necromancer')
    assert.equal(inferSilhouetteFromText('Nenhum zumbi'), null)
    assert.equal(inferSilhouetteFromText('Nada acontece'), null)
    assert.equal(inferSilhouetteFromText('Still cool!'), null)
    assert.equal(inferSilhouetteFromText('Double Spawn'), null)
    assert.equal(inferSilhouetteFromText('Entrada em Dobro'), null)
    assert.equal(inferSilhouetteFromText('Texto genérico'), null)
  })
})
