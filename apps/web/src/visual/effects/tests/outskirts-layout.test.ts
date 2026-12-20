import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { BoardBounds } from '../../board/types.ts'
import {
  OUTSKIRTS_MAX_LIGHTS,
  OUTSKIRTS_MODEL_BASE_URL,
  OUTSKIRTS_POE_WALL_MODELS,
  OUTSKIRTS_SAFETY_MARGIN,
  OUTSKIRTS_TORCH_COLOR,
  computeBoardClearance,
  computeOutskirtsPlacements,
  extractOutskirtsLights,
  fnv1a32,
} from '../outskirtsLayout.ts'
import * as THREE from 'three'
import {
  OUTSKIRTS_GROUND_Y,
  OUTSKIRTS_MATERIAL_PALETTE,
  applyOutskirtsThemeMaterials,
} from '../outskirtsMaterials.ts'

function makeBounds(
  cols: number,
  rows: number,
  tileSize = 5.0,
  centerX = 0,
  centerZ = 0,
): BoardBounds {
  const width = cols * tileSize
  const depth = rows * tileSize
  return {
    minX: centerX - width / 2,
    maxX: centerX + width / 2,
    minZ: centerZ - depth / 2,
    maxZ: centerZ + depth / 2,
    width,
    depth,
    center: [centerX, 0, centerZ],
    cols,
    rows,
    tileSize,
    tileThickness: 0.25,
  }
}

describe('outskirtsLayout', () => {
  it('is 100% deterministic for the same bounds and seed (FNV-1a, zero Math.random)', () => {
    const bounds = makeBounds(2, 2)
    const runA = computeOutskirtsPlacements(bounds, 4242)
    const runB = computeOutskirtsPlacements(bounds, 4242)

    assert.deepEqual(runA, runB)
    assert.ok(runA.length >= 16, 'expected rich outskirts ring around board')
    assert.equal(fnv1a32('vigilia-test', 1337), fnv1a32('vigilia-test', 1337))
  })

  it('produces distinct deterministic layouts for different seeds', () => {
    const bounds = makeBounds(2, 3)
    const runA = computeOutskirtsPlacements(bounds, 1001)
    const runB = computeOutskirtsPlacements(bounds, 9009)

    assert.notDeepEqual(runA, runB)
  })

  it('never invades the board or safety margin (>= 1.35u) across 1x2, 2x2, 2x3 and 3x3 grids', () => {
    const grids: ReadonlyArray<readonly [number, number]> = [
      [1, 2],
      [2, 2],
      [2, 3],
      [3, 3],
    ]

    for (const [cols, rows] of grids) {
      const bounds = makeBounds(cols, rows)
      const placements = computeOutskirtsPlacements(bounds, 1337)
      assert.ok(placements.length > 0, `expected placements for ${cols}x${rows}`)

      for (const item of placements) {
        const [x, y, z] = item.position
        assert.equal(y, 0, `expected base at Y=0 for ${item.id}`)
        const clearance = computeBoardClearance(x, z, bounds)
        assert.ok(
          clearance >= OUTSKIRTS_SAFETY_MARGIN,
          `item ${item.id} on ${cols}x${rows} invaded safety margin: clearance=${clearance} < ${OUTSKIRTS_SAFETY_MARGIN}`,
        )
        assert.ok(
          item.modelUrl.startsWith(`${OUTSKIRTS_MODEL_BASE_URL}/outskirts_`) &&
            item.modelUrl.endsWith('.glb'),
          `unexpected modelUrl for ${item.id}: ${item.modelUrl}`,
        )
      }
    }
  })

  it('respects shifted non-zero board centers without invading bounds', () => {
    const shiftedBounds = makeBounds(2, 2, 5.0, 12.5, -7.5)
    const placements = computeOutskirtsPlacements(shiftedBounds, 777)

    for (const item of placements) {
      const clearance = computeBoardClearance(
        item.position[0],
        item.position[2],
        shiftedBounds,
      )
      assert.ok(
        clearance >= OUTSKIRTS_SAFETY_MARGIN,
        `shifted item ${item.id} clearance ${clearance} < ${OUTSKIRTS_SAFETY_MARGIN}`,
      )
    }
  })

  it('caps dynamic warm amber torch/brazier lights at <= 4', () => {
    const grids: ReadonlyArray<readonly [number, number]> = [
      [1, 2],
      [2, 2],
      [2, 3],
      [3, 3],
    ]

    for (const [cols, rows] of grids) {
      const bounds = makeBounds(cols, rows)
      const placements = computeOutskirtsPlacements(bounds)
      const emissivePlacements = placements.filter((p) => p.emitsLight)
      const lights = extractOutskirtsLights(placements)

      assert.ok(
        emissivePlacements.length <= OUTSKIRTS_MAX_LIGHTS,
        `expected <= ${OUTSKIRTS_MAX_LIGHTS} emissive placements, got ${emissivePlacements.length}`,
      )
      assert.ok(
        lights.length > 0 && lights.length <= OUTSKIRTS_MAX_LIGHTS,
        `expected 1..${OUTSKIRTS_MAX_LIGHTS} extracted lights, got ${lights.length}`,
      )

      for (const lt of lights) {
        assert.equal(lt.color, OUTSKIRTS_TORCH_COLOR)
        assert.ok(lt.position[1] > 0, `expected torch light above ground: ${lt.id}`)
      }
    }
  })

  it('populates all expected architectural and prop categories', () => {
    const placements = computeOutskirtsPlacements(makeBounds(2, 2))
    const categories = new Set(placements.map((p) => p.category))
    assert.ok(categories.has('house'))
    assert.ok(categories.has('wall'))
    assert.ok(categories.has('prop'))
    assert.ok(categories.has('light'))
  })

  it('defines all 10 dark medieval themed materials (no white fallback) and aligns models to ground plane', () => {
    assert.equal(OUTSKIRTS_GROUND_Y, -0.165)
    const expected = [
      'Mat_Outskirts_StoneDark',
      'Mat_Outskirts_StoneMid',
      'Mat_Outskirts_StoneMoss',
      'Mat_Outskirts_PlasterAged',
      'Mat_Outskirts_WoodDark',
      'Mat_Outskirts_WoodCharred',
      'Mat_Outskirts_RoofSlate',
      'Mat_Outskirts_IronDark',
      'Mat_Outskirts_BarkDead',
      'Mat_Outskirts_Ember',
    ]
    for (const name of expected) {
      const theme = OUTSKIRTS_MATERIAL_PALETTE[name]
      assert.ok(theme, `missing material theme for ${name}`)
      assert.notEqual(theme.color.toLowerCase(), '#ffffff')
    }
  })

  it('preserves baked aoMap from GLB and configures aoMapIntensity when applying outskirts materials', () => {
    const aoTexture = new THREE.DataTexture(new Uint8Array([180, 180, 180, 255]), 1, 1)
    const matWithAo = new THREE.MeshStandardMaterial({
      name: 'Mat_Outskirts_StoneDark',
      aoMap: aoTexture,
    })
    const matWithoutAo = new THREE.MeshStandardMaterial({
      name: 'Mat_Outskirts_PlasterAged',
    })
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [matWithAo, matWithoutAo])

    applyOutskirtsThemeMaterials(mesh)

    assert.equal(matWithAo.aoMap, aoTexture)
    assert.equal(matWithAo.aoMapIntensity, 0.9)
    assert.equal(matWithoutAo.aoMap, null)
    aoTexture.dispose()
    matWithAo.dispose()
    matWithoutAo.dispose()
    mesh.geometry.dispose()
  })

  it('places all 5 Path of Exile themed Outskirts walls around the board with valid GLB assets on disk', () => {
    const placements = computeOutskirtsPlacements(makeBounds(2, 2), 1337)
    const placedFiles = new Set(placements.map((p) => p.modelFile))
    const modelsDir = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../../../../public/models/outskirts',
    )

    assert.equal(OUTSKIRTS_POE_WALL_MODELS.length, 5)
    for (const modelFile of OUTSKIRTS_POE_WALL_MODELS) {
      assert.ok(placedFiles.has(modelFile), `expected ${modelFile} in outskirts placements`)
      const fullPath = path.join(modelsDir, modelFile)
      assert.ok(fs.existsSync(fullPath), `expected exported GLB at ${fullPath}`)
      const stat = fs.statSync(fullPath)
      assert.ok(stat.size > 1024, `expected non-empty GLB for ${modelFile}, got ${stat.size} bytes`)
    }
  })
})
