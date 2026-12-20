import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..')
const EQUIP_DIR = path.join(REPO_ROOT, 'previews', 'equipamentos')

const MIN_BYTES = 10 * 1024
const MAX_BYTES = 300 * 1024

/**
 * Parse a GLB binary file header, JSON chunk, and global POSITION bounding box.
 */
function parseGlb(filePath) {
  const buf = fs.readFileSync(filePath)
  assert.ok(buf.length >= 20, `${path.basename(filePath)}: arquivo menor que o cabeçalho GLB mínimo`)

  const magic = buf.subarray(0, 4).toString('ascii')
  const version = buf.readUInt32LE(4)
  const declaredLength = buf.readUInt32LE(8)

  assert.equal(magic, 'glTF', `${path.basename(filePath)}: magic header inválido (${magic})`)
  assert.equal(version, 2, `${path.basename(filePath)}: versão glTF esperada 2, obtida ${version}`)
  assert.equal(declaredLength, buf.length, `${path.basename(filePath)}: tamanho declarado difere do tamanho real`)

  const jsonChunkLen = buf.readUInt32LE(12)
  const jsonChunkType = buf.readUInt32LE(16)
  assert.equal(jsonChunkType, 0x4e4f534a, `${path.basename(filePath)}: primeiro chunk não é JSON`)

  const gltf = JSON.parse(buf.subarray(20, 20 + jsonChunkLen).toString('utf8'))

  const binHeaderOff = 20 + jsonChunkLen
  assert.ok(binHeaderOff + 8 <= buf.length, `${path.basename(filePath)}: chunk BIN ausente`)
  const binChunkLen = buf.readUInt32LE(binHeaderOff)
  const binChunkType = buf.readUInt32LE(binHeaderOff + 4)
  assert.equal(binChunkType, 0x004e4942, `${path.basename(filePath)}: segundo chunk não é BIN`)
  assert.ok(binHeaderOff + 8 + binChunkLen <= buf.length, `${path.basename(filePath)}: chunk BIN truncado`)

  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  let primitiveCount = 0

  for (const mesh of gltf.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      primitiveCount += 1
      const posAcc = gltf.accessors?.[prim.attributes?.POSITION]
      assert.ok(posAcc?.min && posAcc?.max, `${path.basename(filePath)}: accessor POSITION sem min/max`)
      for (let i = 0; i < 3; i += 1) {
        min[i] = Math.min(min[i], posAcc.min[i])
        max[i] = Math.max(max[i], posAcc.max[i])
      }
    }
  }

  assert.ok(primitiveCount > 0, `${path.basename(filePath)}: nenhuma primitiva de malha encontrada`)
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]]

  return { bytes: buf.length, gltf, min, max, size, primitiveCount }
}

const EXPECTED_ASSETS = [
  {
    id: 'espada-longa',
    category: 'melee',
    lengthRangeY: [1.10, 1.40],
    maxSpanX: 0.15,
    maxSpanZ: 0.35,
  },
  {
    id: 'espada',
    category: 'melee',
    lengthRangeY: [0.80, 1.05],
    maxSpanX: 0.15,
    maxSpanZ: 0.30,
  },
  {
    id: 'espada-curta',
    category: 'melee',
    lengthRangeY: [0.58, 0.78],
    maxSpanX: 0.12,
    maxSpanZ: 0.24,
  },
  {
    id: 'adaga',
    category: 'melee',
    lengthRangeY: [0.32, 0.50],
    maxSpanX: 0.10,
    maxSpanZ: 0.20,
  },
  {
    id: 'machado',
    category: 'melee',
    lengthRangeY: [0.70, 0.95],
    maxSpanX: 0.15,
    maxSpanZ: 0.36,
    assertBladePlusZ: true,
  },
  {
    id: 'martelo',
    category: 'melee',
    lengthRangeY: [0.64, 0.88],
    maxSpanX: 0.20,
    maxSpanZ: 0.32,
  },
  {
    id: 'escudo',
    category: 'shield',
    diameterRange: [0.54, 0.70],
    depthRangeZ: [0.08, 0.24],
  },
  {
    id: 'armadura-de-couro',
    category: 'armor',
    widthRangeX: [0.55, 0.90],
    heightRangeY: [0.45, 0.72],
    depthRangeZ: [0.22, 0.44],
  },
  {
    id: 'cota-de-malha',
    category: 'armor',
    widthRangeX: [0.55, 0.90],
    heightRangeY: [0.52, 0.80],
    depthRangeZ: [0.22, 0.44],
  },
  {
    id: 'armadura-de-placas',
    category: 'armor',
    widthRangeX: [0.55, 0.90],
    heightRangeY: [0.50, 0.78],
    depthRangeZ: [0.24, 0.46],
  },
]

describe('Task 01 — Equipamentos 3D Independentes (Corpo a Corpo, Escudo e Armaduras)', () => {
  it('possui exatamente os 10 GLBs independentes válidos, otimizados (< 300 KB) e com texturas PBR embutidas', () => {
    for (const spec of EXPECTED_ASSETS) {
      const glbPath = path.join(EQUIP_DIR, `${spec.id}.glb`)
      assert.ok(fs.existsSync(glbPath), `Arquivo ausente: previews/equipamentos/${spec.id}.glb`)

      const parsed = parseGlb(glbPath)
      assert.ok(
        parsed.bytes > MIN_BYTES,
        `${spec.id}.glb muito pequeno (${parsed.bytes} bytes <= ${MIN_BYTES} bytes)`,
      )
      assert.ok(
        parsed.bytes < MAX_BYTES,
        `${spec.id}.glb acima do orçamento web (${parsed.bytes} bytes >= ${MAX_BYTES} bytes)`,
      )

      // Embedded PBR textures & materials check
      assert.ok((parsed.gltf.materials?.length ?? 0) >= 1, `${spec.id}.glb sem materiais PBR`)
      assert.ok((parsed.gltf.images?.length ?? 0) >= 1, `${spec.id}.glb sem texturas embutidas`)
      const hasBaseColorTex = parsed.gltf.materials.some(
        (m) => m.pbrMetallicRoughness?.baseColorTexture !== undefined,
      )
      assert.ok(hasBaseColorTex, `${spec.id}.glb sem baseColorTexture PBR embutida`)
    }
  })

  for (const spec of EXPECTED_ASSETS) {
    it(`valida bounding box em metros e origem coerente para ${spec.id}.glb`, () => {
      const glbPath = path.join(EQUIP_DIR, `${spec.id}.glb`)
      const { min, max, size } = parseGlb(glbPath)

      if (spec.category === 'melee') {
        const [minLen, maxLen] = spec.lengthRangeY
        assert.ok(
          size[1] >= minLen && size[1] <= maxLen,
          `${spec.id}: comprimento Y ${size[1].toFixed(3)}m fora da faixa [${minLen}, ${maxLen}]`,
        )
        assert.ok(size[0] <= spec.maxSpanX, `${spec.id}: largura X ${size[0].toFixed(3)}m excessiva`)
        assert.ok(size[2] <= spec.maxSpanZ, `${spec.id}: extensão Z ${size[2].toFixed(3)}m excessiva`)

        // Origem (0, 0, 0) na empunhadura: pomo/cabo em -Y e lâmina/cabeça apontando para +Y
        assert.ok(min[1] < -0.05, `${spec.id}: minY (${min[1].toFixed(3)}) deve estender-se abaixo da empunhadura`)
        assert.ok(max[1] > 0.20, `${spec.id}: maxY (${max[1].toFixed(3)}) deve projetar lâmina/cabeça em +Y`)
        assert.ok(
          max[1] > Math.abs(min[1]),
          `${spec.id}: extensão em +Y (${max[1].toFixed(3)}) deve superar extensão em -Y (${Math.abs(min[1]).toFixed(3)})`,
        )

        if (spec.assertBladePlusZ) {
          assert.ok(
            max[2] > Math.abs(min[2]) * 1.5,
            `${spec.id}: gume principal do machado deve projetar-se em +Z (minZ=${min[2].toFixed(3)}, maxZ=${max[2].toFixed(3)})`,
          )
        }
      } else if (spec.category === 'shield') {
        const [minD, maxD] = spec.diameterRange
        const [minZ, maxZ] = spec.depthRangeZ
        assert.ok(size[0] >= minD && size[0] <= maxD, `escudo: diâmetro X ${size[0].toFixed(3)}m fora de [${minD}, ${maxD}]`)
        assert.ok(size[1] >= minD && size[1] <= maxD, `escudo: diâmetro Y ${size[1].toFixed(3)}m fora de [${minD}, ${maxD}]`)
        assert.ok(size[2] >= minZ && size[2] <= maxZ, `escudo: espessura Z ${size[2].toFixed(3)}m fora de [${minZ}, ${maxZ}]`)
        // Origem na alça traseira, face frontal voltada para +Z
        assert.ok(min[2] <= 0.02, `escudo: alça traseira deve estar próxima da origem Z=0 (minZ=${min[2].toFixed(3)})`)
        assert.ok(max[2] >= 0.08, `escudo: face frontal e umbo devem projetar-se em +Z (maxZ=${max[2].toFixed(3)})`)
        assert.ok(Math.abs(min[0] + max[0]) < 0.02, `escudo: deve ser simétrico em X`)
        assert.ok(Math.abs(min[1] + max[1]) < 0.02, `escudo: deve ser simétrico em Y`)
      } else if (spec.category === 'armor') {
        const [minX, maxX] = spec.widthRangeX
        const [minY, maxY] = spec.heightRangeY
        const [minZ, maxZ] = spec.depthRangeZ
        assert.ok(size[0] >= minX && size[0] <= maxX, `${spec.id}: largura X ${size[0].toFixed(3)}m fora de [${minX}, ${maxX}]`)
        assert.ok(size[1] >= minY && size[1] <= maxY, `${spec.id}: altura Y ${size[1].toFixed(3)}m fora de [${minY}, ${maxY}]`)
        assert.ok(size[2] >= minZ && size[2] <= maxZ, `${spec.id}: profundidade Z ${size[2].toFixed(3)}m fora de [${minZ}, ${maxZ}]`)
        // Origem centrada no torso
        const centerX = (min[0] + max[0]) * 0.5
        const centerY = (min[1] + max[1]) * 0.5
        assert.ok(Math.abs(centerX) < 0.03, `${spec.id}: centro X (${centerX.toFixed(3)}) deve estar próximo de 0`)
        assert.ok(Math.abs(centerY) < 0.05, `${spec.id}: centro Y (${centerY.toFixed(3)}) deve estar próximo de 0`)
        assert.ok(min[2] < -0.08 && max[2] > 0.10, `${spec.id}: torso deve envolver Z=0 com frente em +Z`)
      }
    })
  }
})
