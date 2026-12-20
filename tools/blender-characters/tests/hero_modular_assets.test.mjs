import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import * as THREE from 'three'

const ROOT_DIR = process.cwd()
const HEROES_DIR = path.join(ROOT_DIR, 'previews/herois')
const ANIM_DIR = path.join(ROOT_DIR, 'previews/animacoes')

const HERO_IDS = ['ann', 'baldric', 'clovis', 'nelly', 'samson', 'silas']
const FORBIDDEN_WEAPON_NODES = ['Espada', 'Espada_2', 'Cajado', 'Arco', 'Aljava', 'Martelo']
const REQUIRED_SOCKET_BONES = ['RightHand', 'LeftHand', 'Spine', 'Chest', 'Hips', 'Head']

const EQUIPMENT_STANCES = [
  'unarmed',
  'sword_1h',
  'heavy_2h',
  'sword_shield',
  'bow',
  'crossbow',
  'magic',
]

const REQUIRED_BASE_CLIPS = [
  'repouso',
  'andar',
  'correr',
  'atacar',
  'dano',
  'morrer',
  'abrir',
  'magia',
  'beber_pocao',
  'comer',
  'buscar',
]

const REQUIRED_STANCE_CLIPS = EQUIPMENT_STANCES.flatMap((s) => [`repouso_${s}`, `atacar_${s}`])
const ALL_REQUIRED_CLIPS = [...REQUIRED_BASE_CLIPS, ...REQUIRED_STANCE_CLIPS]

function readGlb(filePath) {
  const buf = fs.readFileSync(filePath)
  assert.equal(buf.readUInt32LE(0), 0x46546c67, `GLB magic inválido: ${filePath}`)
  const jsonLen = buf.readUInt32LE(12)
  const gltf = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'))
  const binHeaderOffset = 20 + jsonLen
  let bin = Buffer.alloc(0)
  if (binHeaderOffset + 8 <= buf.length) {
    const binLen = buf.readUInt32LE(binHeaderOffset)
    bin = buf.slice(binHeaderOffset + 8, binHeaderOffset + 8 + binLen)
  }
  return { gltf, bin }
}

function readFloatAccessor(gltf, bin, accessorIdx) {
  const acc = gltf.accessors[accessorIdx]
  const bv = gltf.bufferViews[acc.bufferView]
  const numComp = acc.type === 'SCALAR' ? 1 : acc.type === 'VEC3' ? 3 : acc.type === 'VEC4' ? 4 : 1
  const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0)
  const out = new Float32Array(acc.count * numComp)
  for (let i = 0; i < out.length; i++) {
    out[i] = bin.readFloatLE(byteOffset + i * 4)
  }
  return out
}

function buildRig(gltf) {
  const nodes = gltf.nodes.map((n, idx) => {
    const obj = new THREE.Object3D()
    obj.name = n.name || `node_${idx}`
    if (n.translation) obj.position.fromArray(n.translation)
    if (n.rotation) obj.quaternion.fromArray(n.rotation)
    if (n.scale) obj.scale.fromArray(n.scale)
    return obj
  })
  const parentOf = new Array(nodes.length).fill(-1)
  gltf.nodes.forEach((n, i) => {
    for (const c of n.children || []) {
      nodes[i].add(nodes[c])
      parentOf[c] = i
    }
  })
  const root = new THREE.Group()
  nodes.forEach((o, i) => {
    if (parentOf[i] === -1) root.add(o)
  })
  return { root, nodes }
}

function sampleClipWorldPositions(gltf, bin, animDef, sampleCount = 5) {
  const { root, nodes } = buildRig(gltf)
  const byName = new Map(nodes.map((n) => [n.name, n]))
  const tracks = []
  let duration = 0

  for (const ch of animDef.channels) {
    if (ch.target.node === undefined) continue
    const nodeName = gltf.nodes[ch.target.node].name
    if (!nodeName) continue
    const sampler = animDef.samplers[ch.sampler]
    const times = readFloatAccessor(gltf, bin, sampler.input)
    const values = readFloatAccessor(gltf, bin, sampler.output)
    if (times.length > 0) duration = Math.max(duration, times[times.length - 1])
    if (ch.target.path === 'rotation') {
      tracks.push(new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values))
    } else if (ch.target.path === 'translation') {
      tracks.push(new THREE.VectorKeyframeTrack(`${nodeName}.position`, times, values))
    }
  }

  const clip = new THREE.AnimationClip(animDef.name, duration, tracks)
  const mixer = new THREE.AnimationMixer(root)
  const action = mixer.clipAction(clip)
  action.play()

  const samples = []
  for (let i = 0; i < sampleCount; i++) {
    const t = sampleCount === 1 ? 0 : (i / (sampleCount - 1)) * duration
    mixer.setTime(t)
    root.updateMatrixWorld(true)
    const head = new THREE.Vector3()
    const rightHand = new THREE.Vector3()
    const leftHand = new THREE.Vector3()
    byName.get('Head').getWorldPosition(head)
    byName.get('RightHand').getWorldPosition(rightHand)
    byName.get('LeftHand').getWorldPosition(leftHand)
    samples.push({ t, head, rightHand, leftHand })
  }
  return { duration, samples }
}

test('os 6 heróis em previews/herois/*.glb não possuem armas fixas embutidas e têm todos os sockets canônicos', () => {
  for (const heroId of HERO_IDS) {
    const heroPath = path.join(HEROES_DIR, `${heroId}.glb`)
    assert.ok(fs.existsSync(heroPath), `Arquivo ausente: ${heroPath}`)
    const { gltf } = readGlb(heroPath)

    const nodeNames = new Set((gltf.nodes || []).map((n) => n.name).filter(Boolean))
    for (const weapon of FORBIDDEN_WEAPON_NODES) {
      assert.ok(!nodeNames.has(weapon), `${heroId}.glb ainda contém nó de arma embutida: ${weapon}`)
    }

    const skin = gltf.skins?.[0]
    assert.ok(skin, `${heroId}.glb deve ter skin de esqueleto`)
    assert.equal(skin.joints.length, 21, `${heroId}.glb deve preservar 21 ossos no esqueleto`)

    const jointNames = new Set(skin.joints.map((j) => gltf.nodes[j]?.name))
    for (const bone of REQUIRED_SOCKET_BONES) {
      assert.ok(jointNames.has(bone), `${heroId}.glb não contém o socket obrigatório: ${bone}`)
    }
  }
})

test('os 6 bancos de animação em previews/animacoes/*.glb possuem todos os clipes base e modulares sem NaN e com duração > 0', () => {
  for (const heroId of HERO_IDS) {
    const animPath = path.join(ANIM_DIR, `${heroId}.glb`)
    assert.ok(fs.existsSync(animPath), `Arquivo ausente: ${animPath}`)
    const { gltf, bin } = readGlb(animPath)

    const animByName = new Map((gltf.animations || []).map((a) => [a.name, a]))
    for (const clipName of ALL_REQUIRED_CLIPS) {
      assert.ok(animByName.has(clipName), `${heroId}.glb sem clipe obrigatório: ${clipName}`)
    }

    for (const animDef of gltf.animations) {
      assert.ok(animDef.channels.length > 0, `${heroId}.glb:${animDef.name} sem canais`)
      let maxDuration = 0
      for (const ch of animDef.channels) {
        const sampler = animDef.samplers[ch.sampler]
        const times = readFloatAccessor(gltf, bin, sampler.input)
        const values = readFloatAccessor(gltf, bin, sampler.output)
        assert.ok(times.length >= 2, `${heroId}.glb:${animDef.name} menos de 2 keyframes`)
        for (let i = 0; i < times.length; i++) {
          assert.ok(Number.isFinite(times[i]), `${heroId}.glb:${animDef.name} tempo NaN/Inf`)
          if (times[i] > maxDuration) maxDuration = times[i]
        }
        for (let i = 0; i < values.length; i++) {
          assert.ok(Number.isFinite(values[i]), `${heroId}.glb:${animDef.name} valor NaN/Inf`)
        }
      }
      assert.ok(maxDuration > 0, `${heroId}.glb:${animDef.name} duração deve ser > 0`)
    }
  }
})

test('nenhuma mão colide com a cabeça em qualquer postura repouso_* dos 6 heróis', () => {
  for (const heroId of HERO_IDS) {
    const animPath = path.join(ANIM_DIR, `${heroId}.glb`)
    const { gltf, bin } = readGlb(animPath)
    const animByName = new Map((gltf.animations || []).map((a) => [a.name, a]))
    const hipsNode = gltf.nodes.find((n) => n.name === 'Hips')
    const hipsY = hipsNode?.translation?.[1] ?? 0.85
    // Threshold scales with hero height (tighter for Samson's compact dwarf rig).
    const minSafeHandToHeadDist = hipsY < 0.6 ? 0.14 : 0.18

    for (const stance of EQUIPMENT_STANCES) {
      const clipName = `repouso_${stance}`
      const animDef = animByName.get(clipName)
      assert.ok(animDef, `${heroId}.glb sem ${clipName}`)
      const { samples } = sampleClipWorldPositions(gltf, bin, animDef, 5)
      for (const s of samples) {
        const dRight = s.rightHand.distanceTo(s.head)
        const dLeft = s.leftHand.distanceTo(s.head)
        assert.ok(
          dRight >= minSafeHandToHeadDist,
          `${heroId} ${clipName} t=${s.t.toFixed(2)}s: RightHand muito próxima de Head (${dRight.toFixed(3)}m < ${minSafeHandToHeadDist}m)`
        )
        assert.ok(
          dLeft >= minSafeHandToHeadDist,
          `${heroId} ${clipName} t=${s.t.toFixed(2)}s: LeftHand muito próxima de Head (${dLeft.toFixed(3)}m < ${minSafeHandToHeadDist}m)`
        )
      }
    }
  }
})
