import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { computeEdgeMidpoint, computeMarkerOffset } from '../positioning.ts'
import {
  classifyDiceRolls,
  formatDiceTraySummary,
  getBeaconVisualState,
  getDeterministicSpinFace,
  getDoorVisualState,
  getNoiseTokenVisualState,
  getSpawnZoneVisualState,
  mapMissionObjectiveMarkers,
} from '../stateMapping.ts'
import {
  DEFAULT_TILE_SIZE,
  FLAT_TOKEN_BASE_Y,
  TABLETOP_SURFACE_Y,
  type MissionObjective,
  type ZoneWorldBounds,
} from '../types.ts'

function makeZone(
  zoneId: string,
  x: number,
  z: number,
  width: number = DEFAULT_TILE_SIZE,
  depth: number = DEFAULT_TILE_SIZE,
): ZoneWorldBounds {
  return {
    zoneId,
    tileId: `tile-${zoneId}`,
    center: [x, 0, z],
    width,
    depth,
  }
}

describe('computeEdgeMidpoint e orientação de DoorMarker3D', () => {
  it('calcula ponto médio e rotação PI/2 para zonas adjacentes horizontais (Oeste-Leste)', () => {
    const west = makeZone('z-west', -2.5, 0)
    const east = makeZone('z-east', 2.5, 0)

    const result = computeEdgeMidpoint(west, east)

    assert.equal(result.axis, 'horizontal')
    assert.deepEqual(result.position, [0, TABLETOP_SURFACE_Y, 0])
    assert.ok(Math.abs(result.rotationY - Math.PI / 2) < 1e-6)
    assert.deepEqual(result.normal, [1, 0, 0])
    assert.equal(result.span, DEFAULT_TILE_SIZE)
  })

  it('calcula ponto médio e rotação 0 para zonas adjacentes verticais (Norte-Sul)', () => {
    const north = makeZone('z-north', 0, -2.5)
    const south = makeZone('z-south', 0, 2.5)

    const result = computeEdgeMidpoint(north, south)

    assert.equal(result.axis, 'vertical')
    assert.deepEqual(result.position, [0, TABLETOP_SURFACE_Y, 0])
    assert.equal(result.rotationY, 0)
    assert.deepEqual(result.normal, [0, 0, 1])
    assert.equal(result.span, DEFAULT_TILE_SIZE)
  })

  it('alinha a porta na aresta real mesmo quando zonas têm larguras assimétricas', () => {
    const narrow = makeZone('z-narrow', -3, 0, 2, 5) // borda leste em X = -2
    const wide = makeZone('z-wide', 0.5, 0, 5, 5) // borda oeste em X = -2

    const result = computeEdgeMidpoint(narrow, wide)

    assert.equal(result.axis, 'horizontal')
    assert.deepEqual(result.position, [-2, 0, 0])
    assert.ok(Math.abs(result.rotationY - Math.PI / 2) < 1e-6)
  })

  it('respeita elevação customizada e retorna orientação coerente para diagonal', () => {
    const nw = makeZone('z-nw', -2.5, -2.5)
    const se = makeZone('z-se', 2.5, 2.5)

    const result = computeEdgeMidpoint(nw, se, FLAT_TOKEN_BASE_Y)

    assert.equal(result.axis, 'diagonal')
    assert.deepEqual(result.position, [0, FLAT_TOKEN_BASE_Y, 0])
    assert.ok(Math.abs(result.rotationY - Math.PI / 4) < 1e-6)
  })

  it('diferencia visual e simbolicamente os 3 estados de porta (open, closed, locked)', () => {
    const open = getDoorVisualState('open')
    const closed = getDoorVisualState('closed')
    const locked = getDoorVisualState('locked')

    assert.equal(open.canRequestOpen, false)
    assert.ok(open.leafOpenAngle > 0)
    assert.equal(open.symbol, 'open_arch')

    assert.equal(closed.canRequestOpen, true)
    assert.equal(closed.leafOpenAngle, 0)
    assert.equal(closed.symbol, 'closed_latch')

    assert.equal(locked.canRequestOpen, false)
    assert.equal(locked.leafOpenAngle, 0)
    assert.equal(locked.symbol, 'locked_padlock')

    assert.notEqual(open.accentColor, closed.accentColor)
    assert.notEqual(closed.accentColor, locked.accentColor)
    assert.notEqual(open.symbolGlyph, locked.symbolGlyph)
  })
})

describe('computeMarkerOffset', () => {
  it('posiciona slots nomeados dentro dos limites da zona na elevação informada', () => {
    const zone = makeZone('z-center', 5, -5, 5, 5)

    const center = computeMarkerOffset(zone, 'center')
    const north = computeMarkerOffset(zone, 'north', { elevationY: FLAT_TOKEN_BASE_Y })
    const southeast = computeMarkerOffset(zone, 'southeast', { elevationY: FLAT_TOKEN_BASE_Y })

    assert.deepEqual(center, [5, 0, -5])
    assert.equal(north[0], 5)
    assert.equal(north[1], FLAT_TOKEN_BASE_Y)
    assert.ok(north[2] < -5 && north[2] > -7.5)
    assert.ok(southeast[0] > 5 && southeast[0] < 7.5)
    assert.ok(southeast[2] > -5 && southeast[2] < -2.5)
  })

  it('distribui múltiplos marcadores em anel sem sobreposição', () => {
    const zone = makeZone('z-ring', 0, 0, 5, 5)
    const p0 = computeMarkerOffset(zone, 'center', { ringIndex: 0, ringCount: 4 })
    const p1 = computeMarkerOffset(zone, 'center', { ringIndex: 1, ringCount: 4 })
    const p2 = computeMarkerOffset(zone, 'center', { ringIndex: 2, ringCount: 4 })

    assert.notDeepEqual(p0, p1)
    assert.notDeepEqual(p1, p2)
    assert.notDeepEqual(p0, p2)
  })
})

describe('classifyDiceRolls (DiceTrayOverlay determinística)', () => {
  it('classifica acertos e erros para limiares de 2+ até 6+ preservando ordem e valores exatos do servidor', () => {
    const serverRolls = [1, 6, 3, 2, 5, 4] as const

    for (let threshold = 2; threshold <= 6; threshold++) {
      const expectedHits = serverRolls.filter((r) => r >= threshold).length
      const result = classifyDiceRolls(serverRolls, threshold, expectedHits)

      assert.equal(result.threshold, threshold)
      assert.equal(result.totalDice, serverRolls.length)
      assert.equal(result.computedHits, expectedHits)
      assert.equal(result.serverHits, expectedHits)
      assert.equal(result.hitsMatchServer, true)
      assert.deepEqual(
        result.dice.map((d) => d.value),
        [...serverRolls],
      )
      assert.deepEqual(
        result.dice.map((d) => d.isHit),
        serverRolls.map((r) => r >= threshold),
      )
      assert.deepEqual(
        result.dice.map((d) => d.outcome),
        serverRolls.map((r) => (r >= threshold ? 'hit' : 'miss')),
      )
    }
  })

  it('suporta effectiveRolls sem alterar os valores brutos confirmados pelo servidor', () => {
    const result = classifyDiceRolls([3, 2, 5], 4, 2, [4, 3, 6])

    assert.deepEqual(
      result.dice.map((d) => d.value),
      [3, 2, 5],
    )
    assert.deepEqual(
      result.dice.map((d) => d.effectiveValue),
      [4, 3, 6],
    )
    assert.deepEqual(
      result.dice.map((d) => d.isHit),
      [true, false, true],
    )
    assert.equal(result.computedHits, 2)
    assert.equal(result.hitsMatchServer, true)
  })

  it('mantém determinismo na sequência cosmética de giro sem Math.random', () => {
    const firstPass = [0, 1, 2, 3].map((idx) => getDeterministicSpinFace(idx, 4, 5, 6))
    const secondPass = [0, 1, 2, 3].map((idx) => getDeterministicSpinFace(idx, 4, 5, 6))

    assert.deepEqual(firstPass, secondPass)
    for (const face of firstPass) {
      assert.ok(face >= 1 && face <= 6)
    }
  })

  it('formatDiceTraySummary combina resumo de combate, estado de rolagem, bloqueio por armadura e rolagem de porta', () => {
    const hitClassification = classifyDiceRolls([2, 5, 6], 4, 2)
    const rollingSummary = formatDiceTraySummary(
      hitClassification,
      {
        weaponName: 'Short Sword',
        totalDamage: 2,
        armorBlocked: false,
        eliminatedCount: 1,
        eliminatedNames: ['Lerdo'],
        xpGained: 1,
      },
      true,
    )
    assert.equal(rollingSummary.frameVariant, 'bronze')
    assert.equal(rollingSummary.showGlow, false)

    const hitSummary = formatDiceTraySummary(
      hitClassification,
      {
        weaponName: 'Short Sword',
        totalDamage: 2,
        armorBlocked: false,
        eliminatedCount: 1,
        eliminatedNames: ['Lerdo'],
        xpGained: 1,
      },
      false,
    )
    assert.equal(hitSummary.frameVariant, 'bronze')
    assert.equal(hitSummary.showGlow, true)
    assert.equal(hitSummary.thresholdLabel, '4+')
    assert.equal(hitSummary.hitsLabel, '2 acertos')
    assert.equal(hitSummary.damageLabel, '2 de dano')
    assert.equal(hitSummary.eliminatedLabel, 'Eliminado: Lerdo')
    assert.equal(hitSummary.xpLabel, '+1 XP')

    const missClassification = classifyDiceRolls([3], 4, 0)
    const missSummary = formatDiceTraySummary(
      missClassification,
      {
        weaponName: 'Short Sword',
        totalDamage: 0,
        armorBlocked: false,
        eliminatedCount: 0,
        xpGained: 0,
      },
      false,
    )
    assert.equal(missSummary.frameVariant, 'crimson')
    assert.equal(missSummary.showGlow, false)
    assert.equal(missSummary.hitsLabel, '0 acertos')
    assert.equal(missSummary.eliminatedLabel, null)

    const blockedSummary = formatDiceTraySummary(
      hitClassification,
      {
        weaponName: 'Short Sword',
        totalDamage: 0,
        armorBlocked: true,
        eliminatedCount: 0,
        xpGained: 0,
      },
      false,
    )
    assert.equal(blockedSummary.frameVariant, 'crimson')
    assert.equal(blockedSummary.showGlow, false)
    assert.equal(blockedSummary.damageLabel, 'Bloqueado por armadura (0 de dano)')

    const doorSummary = formatDiceTraySummary(classifyDiceRolls([5], 4, 1), undefined, false)
    assert.equal(doorSummary.frameVariant, 'bronze')
    assert.equal(doorSummary.showGlow, true)
    assert.equal(doorSummary.damageLabel, null)
    assert.equal(doorSummary.xpLabel, null)
  })

  it('regressão: GameTable3D renderiza apenas o DiceTrayOverlay animado (sem CombatResultBanner duplicado)', () => {
    const gameTableSource = readFileSync(
      fileURLToPath(new URL('../../../GameTable3D.tsx', import.meta.url)),
      'utf8',
    )
    assert.equal(/<DiceTrayOverlay\b/.test(gameTableSource), true)
    assert.equal(/<CombatResultBanner\b/.test(gameTableSource), false)
  })

  it('regressão: DiceTrayOverlay exibe um único dado 3D (sem duplicar SVG 2D), fecha com Escape e oferece botão inferior', () => {
    const overlaySource = readFileSync(
      fileURLToPath(new URL('../DiceTrayOverlay.tsx', import.meta.url)),
      'utf8',
    )
    assert.equal(/event\.key === 'Escape'/.test(overlaySource), true)
    assert.equal(/shortcut="Esc"/.test(overlaySource), true)
    assert.equal(/use3DStage \?/.test(overlaySource), true)
  })
})

describe('ObjectiveBeacon3D, NoiseToken3D e SpawnZoneMarker3D', () => {
  it('mapeia corretamente estados lit, unlit e completed de ObjectiveBeacon3D', () => {
    const unlit = getBeaconVisualState('unlit', 'beacon')
    const lit = getBeaconVisualState('lit', 'beacon')
    const completed = getBeaconVisualState('completed', 'beacon')

    assert.equal(unlit.hasFlame, false)
    assert.equal(unlit.lightIntensity, 0)
    assert.equal(unlit.symbol, 'brazier_unlit')

    assert.equal(lit.hasFlame, true)
    assert.ok(lit.lightIntensity > 0)
    assert.ok(lit.pulseSpeed > 0)
    assert.equal(lit.symbol, 'flame_lit')

    assert.equal(completed.hasFlame, true)
    assert.ok(completed.lightIntensity > 0)
    assert.equal(completed.symbol, 'crest_completed')
  })

  it('traduz MissionObjective (beacon_and_exit, escort_cart e hold_beacons) em marcadores', () => {
    const obj1: MissionObjective = {
      kind: 'beacon_and_exit',
      beaconZoneId: 'z-1',
      exitZoneId: 'z-9',
    }
    const markers1 = mapMissionObjectiveMarkers(obj1, ['z-1'])
    assert.equal(markers1.length, 2)
    assert.equal(markers1[0].variant, 'beacon')
    assert.equal(markers1[0].status, 'lit')
    assert.equal(markers1[1].variant, 'exit')
    assert.equal(markers1[1].status, 'lit')

    const obj2: MissionObjective = {
      kind: 'escort_cart',
      originZoneId: 'z-1',
      destinationZoneId: 'z-5',
    }
    const markers2 = mapMissionObjectiveMarkers(obj2, [], { cartZoneId: 'z-5' })
    assert.equal(markers2[0].variant, 'cart')
    assert.equal(markers2[0].status, 'completed')
    assert.equal(markers2[1].variant, 'exit')
    assert.equal(markers2[1].status, 'completed')

    const obj3: MissionObjective = {
      kind: 'hold_beacons',
      beaconZoneIds: ['z-2', 'z-8'],
      requiredRounds: 1,
    }
    const markers3 = mapMissionObjectiveMarkers(obj3, ['z-2'])
    assert.equal(markers3.length, 2)
    assert.equal(markers3[0].status, 'lit')
    assert.equal(markers3[1].status, 'unlit')
  })

  it('calcula visibilidade, badge e intensidade de NoiseToken3D conforme a contagem', () => {
    const zero = getNoiseTokenVisualState(0)
    const negative = getNoiseTokenVisualState(-3)
    const low = getNoiseTokenVisualState(2)
    const medium = getNoiseTokenVisualState(4)
    const high = getNoiseTokenVisualState(6)
    const capped = getNoiseTokenVisualState(125)

    assert.equal(zero.visible, false)
    assert.equal(zero.intensityTier, 'silent')
    assert.equal(negative.count, 0)
    assert.equal(negative.visible, false)

    assert.equal(low.visible, true)
    assert.equal(low.intensityTier, 'low')
    assert.equal(low.badgeText, '2')

    assert.equal(medium.intensityTier, 'medium')
    assert.equal(high.intensityTier, 'high')
    assert.equal(capped.badgeText, '99+')
  })

  it('mapeia estados ativo e inativo de SpawnZoneMarker3D', () => {
    const inactive = getSpawnZoneVisualState(false, 'standard')
    const active = getSpawnZoneVisualState(true, 'standard')
    const necro = getSpawnZoneVisualState(true, 'necromancer')

    assert.equal(inactive.active, false)
    assert.equal(inactive.pulseSpeed, 0)
    assert.equal(active.active, true)
    assert.ok(active.emissiveIntensity > inactive.emissiveIntensity)
    assert.notEqual(active.runeColor, necro.runeColor)
  })
})
