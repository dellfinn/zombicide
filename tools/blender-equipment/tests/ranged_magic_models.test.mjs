import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const ROOT_DIR = process.cwd()
const EQUIP_DIR = path.join(ROOT_DIR, 'previews/equipamentos')

const RANGED_MAGIC_ITEM_IDS = [
  'arco-curto',
  'arco-longo',
  'besta',
  'besta-de-mao',
  'besta-de-repeticao',
  'besta-orc',
  'pergaminho-feitico',
  'pergaminho-encantamento',
  'pergaminho',
  'tocha',
  'bilis-de-dragao',
  'flecha',
  'virote',
  'agua',
  'carne-seca',
  'macas',
]

function readGlb(filePath) {
  const buf = fs.readFileSync(filePath)
  assert.equal(buf.readUInt32LE(0), 0x46546c67, `GLB magic inválido: ${filePath}`)
  assert.equal(buf.readUInt32LE(4), 2, `GLB version deve ser 2: ${filePath}`)
  const jsonLen = buf.readUInt32LE(12)
  const gltf = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'))
  const binHeaderOffset = 20 + jsonLen
  let bin = Buffer.alloc(0)
  if (binHeaderOffset + 8 <= buf.length) {
    const binLen = buf.readUInt32LE(binHeaderOffset)
    bin = buf.slice(binHeaderOffset + 8, binHeaderOffset + 8 + binLen)
  }
  return { sizeBytes: buf.length, gltf, bin }
}

function getPrimitivesInfo(gltf, bin) {
  const prims = []
  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const posIdx = prim.attributes?.POSITION
      if (posIdx === undefined) continue
      const acc = gltf.accessors[posIdx]
      const bv = gltf.bufferViews[acc.bufferView]
      const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0)
      const floats = new Float32Array(bin.buffer, bin.byteOffset + byteOffset, acc.count * 3)
      const matName = gltf.materials?.[prim.material]?.name || 'Unknown'
      prims.push({
        meshName: mesh.name,
        matName,
        min: acc.min,
        max: acc.max,
        size: [acc.max[0] - acc.min[0], acc.max[1] - acc.min[1], acc.max[2] - acc.min[2]],
        floats,
      })
    }
  }
  return prims
}

function getGlbBounds(gltf) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const posIdx = prim.attributes?.POSITION
      if (posIdx === undefined) continue
      const acc = gltf.accessors[posIdx]
      if (!acc?.min || !acc?.max) continue
      for (let i = 0; i < 3; i++) {
        if (acc.min[i] < min[i]) min[i] = acc.min[i]
        if (acc.max[i] > max[i]) max[i] = acc.max[i]
      }
    }
  }
  return {
    min,
    max,
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
  }
}

function aabbDistance(a, b) {
  let sq = 0
  for (let i = 0; i < 3; i++) {
    const gap = Math.max(0, a.min[i] - b.max[i], b.min[i] - a.max[i])
    sq += gap * gap
  }
  return Math.sqrt(sq)
}

function minVertexDistanceBetween(primA, primB) {
  const fa = primA.floats
  const fb = primB.floats
  // Subsample large vertex arrays safely while keeping exactness for small primitives
  const stepA = Math.max(1, Math.floor(fa.length / 3 / 180)) * 3
  const stepB = Math.max(1, Math.floor(fb.length / 3 / 360)) * 3
  let minSq = Infinity
  for (let i = 0; i < fa.length; i += stepA) {
    const ax = fa[i]
    const ay = fa[i + 1]
    const az = fa[i + 2]
    for (let j = 0; j < fb.length; j += stepB) {
      const dx = ax - fb[j]
      const dy = ay - fb[j + 1]
      const dz = az - fb[j + 2]
      const sq = dx * dx + dy * dy + dz * dz
      if (sq < minSq) minSq = sq
    }
  }
  return Math.sqrt(minSq)
}

function countConnectedComponents(prims, maxGapMeters = 0.005) {
  const n = prims.length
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
        if (visited[nxt]) continue
        if (aabbDistance(prims[cur], prims[nxt]) <= maxGapMeters) {
          visited[nxt] = 1
          queue.push(nxt)
        }
      }
    }
  }
  return components
}

test('todos os 16 GLBs de arcos, bestas, pergaminhos e itens são GLB 2.0 válidos e < 300 KB', () => {
  for (const id of RANGED_MAGIC_ITEM_IDS) {
    const glbPath = path.join(EQUIP_DIR, `${id}.glb`)
    assert.ok(fs.existsSync(glbPath), `Arquivo ausente: ${glbPath}`)
    const { sizeBytes, gltf } = readGlb(glbPath)
    assert.ok(sizeBytes > 4096, `${id}.glb muito pequeno (${sizeBytes} bytes)`)
    assert.ok(sizeBytes < 300 * 1024, `${id}.glb excede 300 KB (${(sizeBytes / 1024).toFixed(1)} KB)`)
    assert.ok((gltf.meshes?.length ?? 0) >= 1, `${id}.glb deve ter >= 1 malha`)
    assert.ok((gltf.materials?.length ?? 0) >= 1, `${id}.glb deve ter >= 1 material PBR`)
  }
})

test('dimensões e convenções de origem/orientação do Contrato Compartilhado', () => {
  const checkRange = (id, axis, minVal, maxVal, label) => {
    const { gltf } = readGlb(path.join(EQUIP_DIR, `${id}.glb`))
    const bounds = getGlbBounds(gltf)
    const val = bounds.size[axis]
    assert.ok(
      val >= minVal && val <= maxVal,
      `${id}.glb ${label} fora do contrato: ${val.toFixed(3)}m (esperado ${minVal}m–${maxVal}m)`,
    )
    return bounds
  }

  // Arcos: empunhadura em (0,0,0), lâminas +-Y, corda em -X
  const shortBow = checkRange('arco-curto', 1, 0.85, 1.0, 'altura Y')
  assert.ok(shortBow.min[1] < -0.35 && shortBow.max[1] > 0.35, 'arco-curto deve ser centrado em Y=0')
  assert.ok(shortBow.min[0] < -0.1, 'arco-curto deve ter corda/curva voltada para -X')

  const longBow = checkRange('arco-longo', 1, 1.18, 1.35, 'altura Y')
  assert.ok(longBow.min[1] < -0.55 && longBow.max[1] > 0.55, 'arco-longo deve ser centrado em Y=0')
  assert.ok(longBow.min[0] < -0.12, 'arco-longo deve ter corda/curva voltada para -X')

  // Bestas: empunhadura em (0,0,0), disparo +Y, topo/trilho +Z
  const besta = checkRange('besta', 1, 0.48, 0.56, 'comprimento Y')
  checkRange('besta', 0, 0.42, 0.5, 'envergadura X')
  assert.ok(besta.max[1] > 0.35 && besta.max[2] > 0.03, 'besta deve apontar +Y com trilho em +Z')

  checkRange('besta-de-mao', 1, 0.3, 0.36, 'comprimento Y')
  checkRange('besta-de-mao', 0, 0.26, 0.32, 'envergadura X')

  checkRange('besta-de-repeticao', 1, 0.48, 0.56, 'comprimento Y')
  checkRange('besta-de-repeticao', 0, 0.4, 0.48, 'envergadura X')

  const bestaOrc = checkRange('besta-orc', 1, 0.5, 0.58, 'comprimento Y')
  checkRange('besta-orc', 0, 0.46, 0.54, 'envergadura X')
  assert.ok(bestaOrc.max[1] > 0.38 && bestaOrc.max[2] > 0.03, 'besta-orc deve apontar +Y com trilho em +Z')

  // Pergaminhos
  checkRange('pergaminho', 1, 0.24, 0.3, 'altura Y')
  checkRange('pergaminho-feitico', 1, 0.24, 0.3, 'altura Y')
  checkRange('pergaminho-encantamento', 1, 0.24, 0.3, 'altura Y')

  // Tocha
  checkRange('tocha', 1, 0.48, 0.58, 'altura Y')

  // Bílis de dragão
  checkRange('bilis-de-dragao', 1, 0.2, 0.25, 'altura Y')
  checkRange('bilis-de-dragao', 0, 0.11, 0.14, 'diâmetro X')
  checkRange('bilis-de-dragao', 2, 0.11, 0.14, 'diâmetro Z')

  // Flecha e virote: origem na cauda (0,0,0), ponta em +Y
  const arrow = checkRange('flecha', 1, 0.62, 0.72, 'comprimento Y')
  assert.ok(arrow.min[1] >= -0.01 && arrow.max[1] > 0.61, `flecha origem deve estar na cauda (minY=${arrow.min[1]})`)

  const bolt = checkRange('virote', 1, 0.3, 0.36, 'comprimento Y')
  assert.ok(bolt.min[1] >= -0.01 && bolt.max[1] > 0.29, `virote origem deve estar na cauda (minY=${bolt.min[1]})`)
})

test('tocha.glb mantém nós separados Cabo e Chama (emissive)', () => {
  const { gltf } = readGlb(path.join(EQUIP_DIR, 'tocha.glb'))
  const nodeNames = new Set((gltf.nodes || []).map((n) => n.name))
  assert.ok(nodeNames.has('Cabo'), 'tocha.glb deve conter nó Cabo')
  assert.ok(nodeNames.has('Chama'), 'tocha.glb deve conter nó Chama')
  const hasEmissive = (gltf.materials || []).some(
    (m) => Array.isArray(m.emissiveFactor) && m.emissiveFactor.some((v) => v > 0.1),
  )
  assert.ok(hasEmissive, 'tocha.glb deve conter material emissive na chama')
})

test('conectividade total: nenhum dos 16 modelos possui primitivas flutuando desconectadas', () => {
  for (const id of RANGED_MAGIC_ITEM_IDS) {
    const { gltf, bin } = readGlb(path.join(EQUIP_DIR, `${id}.glb`))
    const prims = getPrimitivesInfo(gltf, bin)
    const components = countConnectedComponents(prims, 0.005)
    assert.equal(
      components,
      1,
      `${id}.glb possui ${components} componentes desconectados (esperado 1, zero peças flutuando)`,
    )
  }
})

test('besta-orc.glb: nenhuma amarração de corda flutua e lâminas frontais são compactas e integradas', () => {
  const { gltf, bin } = readGlb(path.join(EQUIP_DIR, 'besta-orc.glb'))
  const prims = getPrimitivesInfo(gltf, bin)
  const ropePrims = prims.filter((p) => p.matName === 'Rope')
  const structuralPrims = prims.filter((p) => p.matName !== 'Rope')

  assert.ok(ropePrims.length >= 6, 'besta-orc deve ter amarrações de corda + corda principal')
  assert.ok(structuralPrims.length >= 5, 'besta-orc deve ter estrutura de madeira/ferro/lâminas')

  for (let idx = 0; idx < ropePrims.length; idx++) {
    const rp = ropePrims[idx]
    // Find minimum vertex distance to any structural primitive (limb, stock, head)
    let bestDist = Infinity
    for (const sp of structuralPrims) {
      if (aabbDistance(rp, sp) > 0.05) continue
      const d = minVertexDistanceBetween(rp, sp)
      if (d < bestDist) bestDist = d
    }
    assert.ok(
      bestDist <= 0.008,
      `besta-orc Rope[${idx}] está flutuando a ${(bestDist * 1000).toFixed(1)}mm da estrutura (máx 8mm)`,
    )

    // Guard against oversized floating torus rings (old bug had ~0.104m diameter rings)
    const isMainString = rp.size[0] > 0.12 || rp.size[1] > 0.12
    if (!isMainString) {
      const maxDim = Math.max(rp.size[0], rp.size[1], rp.size[2])
      assert.ok(
        maxDim <= 0.05,
        `besta-orc amarração Rope[${idx}] exagerada (${(maxDim * 1000).toFixed(1)}mm > 50mm)`,
      )
    }
  }

  // Front blades must remain compact (< 0.14m long) and connected to the iron head
  const bladePrims = prims.filter((p) => p.matName === 'SteelDark' && p.max[1] > 0.4)
  assert.equal(bladePrims.length, 2, 'besta-orc deve ter exatamente 2 lâminas frontais')
  for (const bp of bladePrims) {
    assert.ok(
      bp.size[1] >= 0.07 && bp.size[1] <= 0.14,
      `besta-orc lâmina frontal fora do tamanho compacto: ${bp.size[1].toFixed(3)}m`,
    )
  }
})
