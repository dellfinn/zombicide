import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const ROOT_DIR = process.cwd()
const EQUIP_DIR = path.join(ROOT_DIR, 'previews/equipamentos')

const ALL_GENERATED_IDS = [
  // Corpo a corpo (6)
  'espada-longa',
  'espada',
  'espada-curta',
  'adaga',
  'machado',
  'martelo',
  // Defesa e armaduras (4)
  'escudo',
  'armadura-de-couro',
  'cota-de-malha',
  'armadura-de-placas',
  // Arcos e bestas (6)
  'arco-curto',
  'arco-longo',
  'besta',
  'besta-de-mao',
  'besta-de-repeticao',
  'besta-orc',
  // Magia e pergaminhos (3)
  'pergaminho-feitico',
  'pergaminho-encantamento',
  'pergaminho',
  // Itens, munições e suprimentos (7)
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

test('todos os 26 equipamentos gerados existem, são GLB 2.0 válidos e têm menos de 300 KB', () => {
  for (const id of ALL_GENERATED_IDS) {
    const glbPath = path.join(EQUIP_DIR, `${id}.glb`)
    assert.ok(fs.existsSync(glbPath), `Arquivo ausente: ${glbPath}`)
    const { sizeBytes, gltf } = readGlb(glbPath)
    assert.ok(sizeBytes > 4096, `${id}.glb muito pequeno (${sizeBytes} bytes)`)
    assert.ok(sizeBytes < 300 * 1024, `${id}.glb excede 300 KB (${(sizeBytes / 1024).toFixed(1)} KB)`)
    assert.ok((gltf.meshes?.length ?? 0) >= 1, `${id}.glb deve ter pelo menos 1 malha`)
    assert.ok((gltf.materials?.length ?? 0) >= 1, `${id}.glb deve ter pelo menos 1 material PBR`)

    const bounds = getGlbBounds(gltf)
    for (let i = 0; i < 3; i++) {
      assert.ok(Number.isFinite(bounds.min[i]) && Number.isFinite(bounds.max[i]), `${id}.glb bounds inválidos`)
      assert.ok(bounds.size[i] > 0.001, `${id}.glb dimensão ${i} muito pequena`)
    }
  }
})

test('tocha.glb mantém nós separados Cabo e Chama (emissive)', () => {
  const { gltf } = readGlb(path.join(EQUIP_DIR, 'tocha.glb'))
  const nodeNames = new Set((gltf.nodes || []).map((n) => n.name))
  assert.ok(nodeNames.has('Cabo'), 'tocha.glb deve ter nó Cabo')
  assert.ok(nodeNames.has('Chama'), 'tocha.glb deve ter nó Chama')
  const hasEmissive = (gltf.materials || []).some(
    (m) => Array.isArray(m.emissiveFactor) && m.emissiveFactor.some((v) => v > 0.1),
  )
  assert.ok(hasEmissive, 'tocha.glb deve ter material emissive para a chama')
})

test('bounding boxes e eixos canônicos dos equipamentos principais estão coerentes', () => {
  const swordLong = getGlbBounds(readGlb(path.join(EQUIP_DIR, 'espada-longa.glb')).gltf)
  assert.ok(swordLong.size[1] > 1.0 && swordLong.size[1] < 1.6, `espada-longa altura Y=${swordLong.size[1].toFixed(2)}m`)

  const shield = getGlbBounds(readGlb(path.join(EQUIP_DIR, 'escudo.glb')).gltf)
  assert.ok(shield.size[0] > 0.5 && shield.size[0] < 0.8, `escudo largura X=${shield.size[0].toFixed(2)}m`)
  assert.ok(shield.max[2] > 0.03, `escudo frente deve apontar +Z (maxZ=${shield.max[2].toFixed(3)})`)

  const longbow = getGlbBounds(readGlb(path.join(EQUIP_DIR, 'arco-longo.glb')).gltf)
  assert.ok(longbow.size[1] > 1.2 && longbow.size[1] < 1.7, `arco-longo altura Y=${longbow.size[1].toFixed(2)}m`)

  const arrow = getGlbBounds(readGlb(path.join(EQUIP_DIR, 'flecha.glb')).gltf)
  assert.ok(arrow.min[1] >= -0.02, `flecha origem deve estar na cauda (minY=${arrow.min[1].toFixed(3)})`)
  assert.ok(arrow.max[1] > 0.6, `flecha ponta deve apontar +Y (maxY=${arrow.max[1].toFixed(3)})`)
})
