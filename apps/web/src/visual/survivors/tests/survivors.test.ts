import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type {
  CharacterSheetViewCompatible,
  SurvivorVisualState,
  ZoneWorldBounds,
} from '../types'

const { assignEntitiesToZoneSlots, computeZoneSlotOffsets } = (await import(
  new URL('../zoneLayout.ts', import.meta.url).href
)) as typeof import('../zoneLayout')

const {
  adaptCharacterSheetToVisualState,
  computeAnimationSample,
  deriveShortTag,
  isValidModelUrl,
  resolveFacingRadians,
  resolveSurvivorVisualFlags,
} = (await import(
  new URL('../visualState.ts', import.meta.url).href
)) as typeof import('../visualState')

const STANDARD_ZONE: ZoneWorldBounds = {
  zoneId: 'tile-2:z0',
  tileId: 'tile-2',
  center: [0, 0, 0],
  width: 5,
  depth: 5,
}

const COMPACT_ZONE: ZoneWorldBounds = {
  zoneId: 'tile-3:z0',
  tileId: 'tile-3',
  center: [5, 0, -5],
  width: 2.5,
  depth: 2.5,
}

function assertAllVisibleWithinBoundsAndNonOverlapping(
  bounds: ZoneWorldBounds,
  slots: readonly {
    readonly worldPosition: readonly [number, number, number]
    readonly visible: boolean
  }[],
  effectiveRadius: number,
): void {
  const visible = slots.filter((slot) => slot.visible)
  const minX = bounds.center[0] - bounds.width * 0.5 + effectiveRadius - 1e-3
  const maxX = bounds.center[0] + bounds.width * 0.5 - effectiveRadius + 1e-3
  const minZ = bounds.center[2] - bounds.depth * 0.5 + effectiveRadius - 1e-3
  const maxZ = bounds.center[2] + bounds.depth * 0.5 - effectiveRadius + 1e-3

  for (const slot of visible) {
    const [x, y, z] = slot.worldPosition
    assert.equal(y, 0, 'Base da miniatura deve apoiar exatamente em Y = 0')
    assert.ok(
      x >= minX && x <= maxX,
      `Posição X=${x} fora dos limites [${minX}, ${maxX}] da zona ${bounds.zoneId}`,
    )
    assert.ok(
      z >= minZ && z <= maxZ,
      `Posição Z=${z} fora dos limites [${minZ}, ${maxZ}] da zona ${bounds.zoneId}`,
    )
  }

  for (let i = 0; i < visible.length; i++) {
    for (let j = i + 1; j < visible.length; j++) {
      const a = visible[i].worldPosition
      const b = visible[j].worldPosition
      const dist = Math.hypot(a[0] - b[0], a[2] - b[2])
      assert.ok(
        dist + 1e-3 >= 2 * effectiveRadius,
        `Sobreposição detectada entre slots ${i} e ${j}: dist=${dist}, diâmetro=${2 * effectiveRadius}`,
      )
    }
  }
}

describe('computeZoneSlotOffsets (C02 anti-sobreposição e aglomeração)', () => {
  for (const count of [1, 2, 4, 6, 10]) {
    it(`distribui ${count} entidades na zona padrão sem sobreposição e dentro de ZoneWorldBounds`, () => {
      const result = computeZoneSlotOffsets(count, STANDARD_ZONE, 0.42)

      assert.equal(result.slots.length, count)
      assert.equal(result.summary.zoneId, STANDARD_ZONE.zoneId)
      assert.equal(result.summary.totalCount, count)
      assert.ok(result.summary.visibleCount >= 1)
      assert.equal(
        result.summary.visibleCount + result.summary.overflowCount,
        count,
      )

      assertAllVisibleWithinBoundsAndNonOverlapping(
        STANDARD_ZONE,
        result.slots,
        result.summary.effectiveBaseRadius,
      )

      if (count === 1) {
        assert.deepEqual(result.slots[0].offset, [0, 0, 0])
        assert.equal(result.summary.isCrowded, false)
        assert.equal(result.summary.badgeText, null)
      }

      if (count >= 6) {
        assert.equal(result.summary.isCrowded, true)
        assert.equal(result.summary.badgeText, String(count))
      }

      if (count === 10) {
        assert.equal(result.summary.overflowCount, 2)
        assert.equal(result.summary.visibleCount, 8)
        assert.equal(result.summary.badgeText, '10')
      }
    })
  }

  it('aciona resumo de aglomeração em zona compacta (2.5x2.5) mantendo visíveis sem sobreposição', () => {
    const result = computeZoneSlotOffsets(10, COMPACT_ZONE, 0.42)

    assert.equal(result.summary.totalCount, 10)
    assert.equal(result.summary.isCrowded, true)
    assert.equal(result.summary.badgeText, '10')
    assert.ok(result.summary.overflowCount > 0)

    assertAllVisibleWithinBoundsAndNonOverlapping(
      COMPACT_ZONE,
      result.slots,
      result.summary.effectiveBaseRadius,
    )
  })

  it('retorna layout vazio para 0 entidades', () => {
    const result = computeZoneSlotOffsets(0, STANDARD_ZONE)
    assert.equal(result.slots.length, 0)
    assert.equal(result.summary.totalCount, 0)
    assert.equal(result.summary.isCrowded, false)
    assert.equal(result.summary.badgeText, null)
  })

  it('mantém posições dentro de polígono customizado quando polygon é informado', () => {
    const diamondZone: ZoneWorldBounds = {
      zoneId: 'poly:z0',
      tileId: 'poly',
      center: [0, 0, 0],
      width: 4,
      depth: 4,
      polygon: [
        [0, 0, -2],
        [2, 0, 0],
        [0, 0, 2],
        [-2, 0, 0],
      ],
    }

    const result = computeZoneSlotOffsets(4, diamondZone, 0.35)
    assert.equal(result.summary.visibleCount, 4)
    for (const slot of result.slots) {
      const [x, y, z] = slot.worldPosition
      assert.equal(y, 0)
      assert.ok(
        Math.abs(x) + Math.abs(z) <= 2 + 1e-3,
        `Ponto (${x}, ${z}) excedeu o losango`,
      )
    }
  })
})

describe('assignEntitiesToZoneSlots (determinismo por entityId)', () => {
  it('mantém exatamente os mesmos slots e posições independente da ordem de entrada', () => {
    const orderA = ['surv-samson', 'surv-ann', 'surv-clovis', 'surv-baldric', 'surv-nelly']
    const orderB = ['surv-nelly', 'surv-clovis', 'surv-samson', 'surv-baldric', 'surv-ann']
    const orderC = ['surv-ann', 'surv-baldric', 'surv-clovis', 'surv-nelly', 'surv-samson']

    const layoutA = assignEntitiesToZoneSlots(orderA, STANDARD_ZONE, 0.42)
    const layoutB = assignEntitiesToZoneSlots(orderB, STANDARD_ZONE, 0.42)
    const layoutC = assignEntitiesToZoneSlots(orderC, STANDARD_ZONE, 0.42)

    assert.deepEqual(layoutA.assignments, layoutB.assignments)
    assert.deepEqual(layoutA.assignments, layoutC.assignments)
    assert.deepEqual(layoutA.byEntityId, layoutB.byEntityId)

    assert.deepEqual(
      layoutA.assignments.map((item) => item.entityId),
      ['surv-ann', 'surv-baldric', 'surv-clovis', 'surv-nelly', 'surv-samson'],
    )
  })

  it('deduplica entityIds repetidos de forma determinística', () => {
    const layout = assignEntitiesToZoneSlots(
      ['surv-clovis', 'surv-ann', 'surv-clovis'],
      STANDARD_ZONE,
    )
    assert.equal(layout.summary.totalCount, 2)
    assert.equal(layout.assignments.length, 2)
  })
})

describe('resolveSurvivorVisualFlags, animações e fallback GLB/GLTF', () => {
  const baseState: SurvivorVisualState = {
    entityId: 'surv-clovis',
    name: 'Clovis Ironhand',
    controllerId: 'player-1',
    zoneId: 'tile-2:z0',
    playerColor: '#d4a65a',
    health: 3,
    maxHealth: 3,
    actionsRemaining: 3,
    maxActions: 3,
    dangerLevel: 'blue',
    isActiveTurn: false,
    isSelected: false,
    facing: 90,
  }

  it('resolve corretamente estados ativo, selecionado, ferido, crítico, sem ações e derrotado', () => {
    const activeFlags = resolveSurvivorVisualFlags({
      ...baseState,
      isActiveTurn: true,
      isSelected: true,
    })
    assert.equal(activeFlags.isDefeated, false)
    assert.equal(activeFlags.isWounded, false)
    assert.equal(activeFlags.isExhausted, false)
    assert.equal(activeFlags.shortTag, 'CLOVIS IRONHAND')
    assert.equal(activeFlags.statusHaloColor, '#f2c15a')
    assert.ok(activeFlags.accentEmissiveIntensity >= 0.4)

    const woundedExhausted = resolveSurvivorVisualFlags({
      ...baseState,
      health: 1,
      actionsRemaining: 0,
      isSelected: true,
    })
    assert.equal(woundedExhausted.isWounded, true)
    assert.equal(woundedExhausted.isCritical, true)
    assert.equal(woundedExhausted.isExhausted, true)
    assert.equal(woundedExhausted.statusHaloColor, '#7de0d0')

    const defeated = resolveSurvivorVisualFlags({
      ...baseState,
      health: 0,
      actionsRemaining: 2,
      isActiveTurn: true,
    })
    assert.equal(defeated.isDefeated, true)
    assert.equal(defeated.clampedActions, 0)
    assert.equal(defeated.animationKind, 'defeated')
    assert.equal(defeated.accentEmissiveIntensity, 0)
    assert.notEqual(defeated.baseRingColor, baseState.playerColor)
  })

  it('converte QuarterTurn para rotation.y conforme Contrato Compartilhado 3D', () => {
    assert.equal(resolveFacingRadians(undefined, 0), 0)
    assert.ok(Math.abs(resolveFacingRadians(undefined, 90) - -Math.PI / 2) < 1e-6)
    assert.ok(Math.abs(resolveFacingRadians(undefined, 180) - -Math.PI) < 1e-6)
    assert.ok(Math.abs(resolveFacingRadians(undefined, 270) - (-3 * Math.PI) / 2) < 1e-6)
  })

  it('valida modelUrl e aplica fallback procedural quando ausente ou inválido', () => {
    assert.equal(isValidModelUrl(undefined), false)
    assert.equal(isValidModelUrl(null), false)
    assert.equal(isValidModelUrl(''), false)
    assert.equal(isValidModelUrl('   '), false)
    assert.equal(isValidModelUrl('/assets/clovis.png'), false)
    assert.equal(isValidModelUrl('javascript:void(0).glb'), false)

    assert.equal(isValidModelUrl('/models/clovis.glb'), true)
    assert.equal(isValidModelUrl('/models/ann.gltf?v=2'), true)
    assert.equal(isValidModelUrl('data:model/gltf-binary;base64,AAAA'), true)

    const fallbackFlags = resolveSurvivorVisualFlags(baseState, {
      modelUrl: '/assets/invalid.png',
    })
    assert.equal(fallbackFlags.modelSource, 'procedural')

    const gltfFlags = resolveSurvivorVisualFlags(baseState, {
      modelUrl: '/models/clovis.glb',
    })
    assert.equal(gltfFlags.modelSource, 'gltf')
  })

  it('calcula amostras coerentes para animações move, attack, interact, damage e defeated', () => {
    const moveMid = computeAnimationSample('move', 0.5)
    assert.ok(moveMid.yOffset > 0.1)
    assert.equal(moveMid.active, true)

    const attackPeak = computeAnimationSample('attack', 0.4)
    assert.ok(attackPeak.forwardOffset > 0.25)

    const interactMid = computeAnimationSample('interact', 0.5)
    assert.ok(interactMid.pitchRad > 0.1)

    const damageStart = computeAnimationSample('damage', 0.15)
    assert.ok(damageStart.damageFlash > 0.7)
    assert.ok(damageStart.forwardOffset < 0)

    const defeatedEnd = computeAnimationSample('defeated', 1)
    assert.equal(defeatedEnd.yOffset, 0)
    assert.ok(defeatedEnd.pitchRad > 1.2)
    assert.equal(defeatedEnd.active, false)
  })

  it('deriva siglas legíveis e adapta CharacterSheetViewModel para SurvivorVisualState', () => {
    assert.equal(deriveShortTag('Baldric'), 'BALDRIC')
    assert.equal(deriveShortTag('Ann', 'AN'), 'AN')

    const sheet: CharacterSheetViewCompatible = {
      characterId: 'char-ann',
      name: 'Ann',
      controllerId: 'p2',
      zoneId: 'tile-1:z0',
      health: 2,
      maxHealth: 3,
      actionsRemaining: 1,
      dangerLevel: 'yellow',
      isActiveTurn: true,
    }

    const adapted = adaptCharacterSheetToVisualState(sheet, {
      playerColor: '#2fb5a0',
      isSelected: true,
      facing: 180,
    })

    assert.equal(adapted.entityId, 'char-ann')
    assert.equal(adapted.isActiveTurn, true)
    assert.equal(adapted.isSelected, true)
    assert.equal(adapted.facing, 180)
    assert.equal(adapted.isDefeated, false)
  })
})

describe('modelos dos seis sobreviventes de Black Plague',()=>{
  it('mantém rostos, membros e capas curvos com geometria válida e reciclável',async()=>{
    const {createProceduralResourcePool}=await import('../proceduralAssets.ts')
    const pool=createProceduralResourcePool()
    const {head,arm,leg,cloak,swordBlade,basePlinth}=pool.geometries
    assert.equal(head.type,'SphereGeometry')
    assert.equal(arm.type,'CapsuleGeometry')
    assert.equal(leg.type,'CapsuleGeometry')
    assert.equal(swordBlade.type,'ExtrudeGeometry')
    assert.ok(cloak.getAttribute('position').count>150)
    assert.equal(cloak.getAttribute('position').count,cloak.getAttribute('normal').count)
    assert.ok(Array.from(cloak.getAttribute('normal').array).every(Number.isFinite))
    let disposals=0
    basePlinth.addEventListener('dispose',()=>{disposals++})
    pool.dispose()
    pool.dispose()
    assert.equal(disposals,1)
  })

  it('associa os seis nomes a silhuetas, paletas e equipamentos distintos',async()=>{
    const {SURVIVOR_MODEL_PRESETS}=await import('../constants.ts')
    const roster=['clovis','nelly','samson','ann','baldric','silas']
    const models=roster.map(key=>SURVIVOR_MODEL_PRESETS[key])
    assert.deepEqual(models.map(model=>model.archetype),['warrior','duelist','smith','cleric','mage','ranger'])
    assert.deepEqual(models.map(model=>model.weapon),['shield_sword','dagger','hammer','sword','staff','bow'])
    assert.equal(new Set(models.map(model=>model.palette.primary)).size,6)
  })
})

describe('troca dinâmica de equipamentos e posturas sem remontagem (GltfSurvivorModel)', () => {
  it('não recarrega o GLB corporal ao alterar equippedHandItemIds ou activeStance', async () => {
    const { readFileSync } = await import('node:fs')
    const { fileURLToPath } = await import('node:url')
    const src = readFileSync(
      fileURLToPath(new URL('../GltfSurvivorModel.tsx', import.meta.url)),
      'utf8',
    )

    const glbEffectMatch = src.match(
      /loadModelWithAnimations\([\s\S]*?\}, \[([^\]]+)\]\)/,
    )
    assert.ok(glbEffectMatch, 'Efeito de carregamento do GLB não encontrado')
    const glbDeps = glbEffectMatch[1]
    assert.ok(
      !glbDeps.includes('equippedHandItemIds') &&
        !glbDeps.includes('equippedKey') &&
        !glbDeps.includes('activeStance'),
      `GLB corporal não pode depender de equipamentos ou postura (deps: ${glbDeps})`,
    )

    assert.ok(
      src.includes('resolveEquipmentStanceWithFallback'),
      'Deve derivar EquipmentStance a partir do inventário equipado',
    )
    assert.ok(
      src.includes('resolveEquipmentLoadoutWithFallback'),
      'Deve resolver equipamentos com prevenção de colisão',
    )
    assert.ok(
      src.includes("'setStance' in controller"),
      'Deve usar feature-detection seguro para controller.setStance',
    )
  })
})
