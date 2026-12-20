import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '../../..')
const EQUIP_DIR = path.join(ROOT_DIR, 'previews/equipamentos')

const MELEE_CONTRACT = {
  adaga: { minLen: 0.32, maxLen: 0.40 },
  'espada-curta': { minLen: 0.58, maxLen: 0.68 },
  espada: { minLen: 0.82, maxLen: 0.92 },
  'espada-longa': { minLen: 1.08, maxLen: 1.20 },
  machado: { minLen: 0.68, maxLen: 0.78 },
  martelo: { minLen: 0.65, maxLen: 0.75 },
}

const ARMOR_IDS = ['armadura-de-couro', 'cota-de-malha', 'armadura-de-placas']
const ALL_TEN_IDS = [...Object.keys(MELEE_CONTRACT), 'escudo', ...ARMOR_IDS]

function readGlb(filePath) {
  const buf = fs.readFileSync(filePath)
  assert.ok(buf.length >= 28, `GLB muito curto: ${filePath}`)
  assert.equal(buf.readUInt32LE(0), 0x46546c67, `GLB magic inválido: ${filePath}`)
  assert.equal(buf.readUInt32LE(4), 2, `GLB version deve ser 2: ${filePath}`)
  assert.equal(buf.readUInt32LE(8), buf.length, `GLB length header divergente: ${filePath}`)

  const jsonLen = buf.readUInt32LE(12)
  assert.equal(buf.readUInt32LE(16), 0x4e4f534a, `Chunk JSON inválido: ${filePath}`)
  const gltf = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'))

  const binOffset = 20 + jsonLen
  assert.ok(binOffset + 8 <= buf.length, `Chunk BIN ausente: ${filePath}`)
  const binLen = buf.readUInt32LE(binOffset)
  assert.equal(buf.readUInt32LE(binOffset + 4), 0x004e4942, `Chunk BIN magic inválido: ${filePath}`)
  const bin = buf.slice(binOffset + 8, binOffset + 8 + binLen)

  return { sizeBytes: buf.length, gltf, bin }
}

function getPrimitiveBoxes(gltf) {
  const boxes = []
  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const posIdx = prim.attributes?.POSITION
      if (posIdx === undefined) continue
      const acc = gltf.accessors[posIdx]
      if (!acc?.min || !acc?.max) continue
      boxes.push({
        min: [...acc.min],
        max: [...acc.max],
        material: prim.material,
      })
    }
  }
  return boxes
}

function getOverallBounds(boxes) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const b of boxes) {
    for (let i = 0; i < 3; i++) {
      if (b.min[i] < min[i]) min[i] = b.min[i]
      if (b.max[i] > max[i]) max[i] = b.max[i]
    }
  }
  return {
    min,
    max,
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    center: [(min[0] + max[0]) * 0.5, (min[1] + max[1]) * 0.5, (min[2] + max[2]) * 0.5],
  }
}

function boxContainsPoint(box, pt, eps = 1e-4) {
  return (
    pt[0] >= box.min[0] - eps &&
    pt[0] <= box.max[0] + eps &&
    pt[1] >= box.min[1] - eps &&
    pt[1] <= box.max[1] + eps &&
    pt[2] >= box.min[2] - eps &&
    pt[2] <= box.max[2] + eps
  )
}

function boxesOverlap(a, b, tol = 0.001) {
  return (
    a.min[0] <= b.max[0] + tol &&
    a.max[0] >= b.min[0] - tol &&
    a.min[1] <= b.max[1] + tol &&
    a.max[1] >= b.min[1] - tol &&
    a.min[2] <= b.max[2] + tol &&
    a.max[2] >= b.min[2] - tol
  )
}

function countConnectedComponents(boxes, tol = 0.001) {
  const n = boxes.length
  if (n === 0) return 0
  const visited = new Uint8Array(n)
  let components = 0
  for (let start = 0; start < n; start++) {
    if (visited[start]) continue
    components++
    const queue = [start]
    visited[start] = 1
    while (queue.length > 0) {
      const cur = queue.shift()
      for (let nxt = 0; nxt < n; nxt++) {
        if (!visited[nxt] && boxesOverlap(boxes[cur], boxes[nxt], tol)) {
          visited[nxt] = 1
          queue.push(nxt)
        }
      }
    }
  }
  return components
}

test('todos os 10 GLBs de corpo a corpo, escudo e armaduras são GLB 2.0 válidos, PBR e < 300 KB', () => {
  for (const id of ALL_TEN_IDS) {
    const glbPath = path.join(EQUIP_DIR, `${id}.glb`)
    assert.ok(fs.existsSync(glbPath), `Arquivo ausente: ${glbPath}`)
    const { sizeBytes, gltf } = readGlb(glbPath)
    assert.ok(sizeBytes > 4096, `${id}.glb muito pequeno (${sizeBytes} bytes)`)
    assert.ok(sizeBytes < 300 * 1024, `${id}.glb excede 300 KB (${(sizeBytes / 1024).toFixed(1)} KB)`)
    assert.ok((gltf.meshes?.length ?? 0) >= 1, `${id}.glb precisa ter ao menos 1 malha`)
    assert.ok((gltf.materials?.length ?? 0) >= 2, `${id}.glb precisa ter materiais PBR embutidos`)

    for (const m of gltf.materials) {
      assert.ok(m.pbrMetallicRoughness, `${id}.glb material ${m.name} sem pbrMetallicRoughness`)
      assert.equal(m.pbrMetallicRoughness.baseColorFactor?.length, 4)
    }
  }
})

test('armas corpo a corpo respeitam escala real em metros, origem na empunhadura (0,0,0) e lâmina em +Y', () => {
  const lengths = {}

  for (const [id, spec] of Object.entries(MELEE_CONTRACT)) {
    const { gltf } = readGlb(path.join(EQUIP_DIR, `${id}.glb`))
    const boxes = getPrimitiveBoxes(gltf)
    const bounds = getOverallBounds(boxes)
    const lenY = bounds.size[1]
    lengths[id] = lenY

    assert.ok(
      lenY >= spec.minLen && lenY <= spec.maxLen,
      `${id}: comprimento Y=${lenY.toFixed(3)}m fora do contrato [${spec.minLen}, ${spec.maxLen}]`,
    )
    assert.ok(
      boxes.some((b) => boxContainsPoint(b, [0, 0, 0])),
      `${id}: empunhadura deve cobrir a origem (0, 0, 0)`,
    )
    assert.ok(
      bounds.min[1] < -0.04 && bounds.max[1] > Math.abs(bounds.min[1]) * 2,
      `${id}: lâmina/cabeça deve apontar para +Y (minY=${bounds.min[1].toFixed(3)}, maxY=${bounds.max[1].toFixed(3)})`,
    )
    assert.ok(
      bounds.size[0] >= bounds.size[2],
      `${id}: largura principal em X (${bounds.size[0].toFixed(3)}) deve ser >= espessura em Z (${bounds.size[2].toFixed(3)})`,
    )
  }

  assert.ok(lengths.adaga < lengths['espada-curta'], 'adaga deve ser menor que espada-curta')
  assert.ok(lengths['espada-curta'] < lengths.espada, 'espada-curta deve ser menor que espada')
  assert.ok(lengths.espada < lengths['espada-longa'], 'espada deve ser menor que espada-longa')
})

test('escudo respeita diâmetro 0.52–0.60m, espessura < 0.08m, alça em (0,0,0) e frente em +Z', () => {
  const { gltf } = readGlb(path.join(EQUIP_DIR, 'escudo.glb'))
  const boxes = getPrimitiveBoxes(gltf)
  const bounds = getOverallBounds(boxes)

  assert.ok(
    bounds.size[0] >= 0.52 && bounds.size[0] <= 0.60,
    `escudo diâmetro X=${bounds.size[0].toFixed(3)}m fora de [0.52, 0.60]`,
  )
  assert.ok(
    bounds.size[1] >= 0.52 && bounds.size[1] <= 0.60,
    `escudo diâmetro Y=${bounds.size[1].toFixed(3)}m fora de [0.52, 0.60]`,
  )
  assert.ok(
    bounds.size[2] < 0.08,
    `escudo espessura Z=${bounds.size[2].toFixed(3)}m deve ser < 0.08m`,
  )
  assert.ok(
    boxes.some((b) => boxContainsPoint(b, [0, 0, 0])),
    'escudo: alça traseira deve cobrir a origem (0, 0, 0)',
  )
  assert.ok(
    bounds.min[2] >= -0.015 && bounds.max[2] >= 0.045,
    `escudo: alça deve encostar na tábua e frente com umbo apontar para +Z (minZ=${bounds.min[2].toFixed(3)}, maxZ=${bounds.max[2].toFixed(3)})`,
  )
})

test('armaduras ficam centradas no torso com largura 0.42–0.50m e altura 0.48–0.56m', () => {
  for (const id of ARMOR_IDS) {
    const { gltf } = readGlb(path.join(EQUIP_DIR, `${id}.glb`))
    const boxes = getPrimitiveBoxes(gltf)
    const bounds = getOverallBounds(boxes)

    assert.ok(
      bounds.size[0] >= 0.42 && bounds.size[0] <= 0.50,
      `${id}: largura X=${bounds.size[0].toFixed(3)}m fora de [0.42, 0.50]`,
    )
    assert.ok(
      bounds.size[1] >= 0.48 && bounds.size[1] <= 0.56,
      `${id}: altura Y=${bounds.size[1].toFixed(3)}m fora de [0.48, 0.56]`,
    )
    assert.ok(
      Math.abs(bounds.center[0]) < 0.015 && Math.abs(bounds.center[1]) < 0.025 && Math.abs(bounds.center[2]) < 0.025,
      `${id}: armadura deve estar centrada no torso (center=${bounds.center.map((v) => v.toFixed(3)).join(',')})`,
    )
  }
})

test('nenhum dos 10 GLBs possui sub-partes desconectadas ou flutuando', () => {
  for (const id of ALL_TEN_IDS) {
    const { gltf } = readGlb(path.join(EQUIP_DIR, `${id}.glb`))
    const boxes = getPrimitiveBoxes(gltf)
    assert.ok(boxes.length >= 4, `${id}: esperado múltiplas sub-partes geométricas`)
    const components = countConnectedComponents(boxes, 0.001)
    assert.equal(
      components,
      1,
      `${id}: detectadas ${components} componentes desconectadas (esperado 1 componente fisicamente contínua)`,
    )
  }
})
