#!/usr/bin/env node
/**
 * Retargets Mixamo FBX + KayKit CC0 GLB animations onto Zombicide enemy /
 * necromancer GLB animation banks (`previews/animacoes/*.glb`).
 *
 * Hero animation banks (`ann`, `baldric`, `clovis`, `nelly`, `samson`, `silas`)
 * are generated exclusively by the modular stance pipeline:
 *   `node tools/blender-characters/build_hero_modular_animations.mjs`
 *
 * Usage:
 *   node tools/blender-characters/retarget_mixamo.mjs                 # enemies & necromancer only
 *   node tools/blender-characters/retarget_mixamo.mjs --only=lerdo,necromante
 *   node tools/blender-characters/retarget_mixamo.mjs --include-heroes # delegates heroes to modular pipeline
 */

import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { HERO_IDS, runHeroModularBuild } from './build_hero_modular_animations.mjs'

if (typeof globalThis.window === 'undefined') globalThis.window = globalThis
if (typeof globalThis.document === 'undefined') {
  globalThis.document = { createElementNS: () => ({}) }
}

const ROOT_DIR = process.cwd()
const INBOX_DIR = path.join(ROOT_DIR, 'tools/mixamo-inbox')
const ANIM_DIR = path.join(ROOT_DIR, 'previews/animacoes')
const BACKUP_DIR = path.join(INBOX_DIR, '_backup_procedural')
const XBOT_PATH = path.join(INBOX_DIR, 'Creature Pack/X Bot.fbx')
const KAYKIT_PATH = path.join(INBOX_DIR, 'kaykit/Knight.glb')

const SAMPLE_FPS = 30

const MIXAMO_BONE_MAP = {
  Hips: 'mixamorigHips',
  Spine: 'mixamorigSpine',
  Chest: 'mixamorigSpine2',
  Neck: 'mixamorigNeck',
  Head: 'mixamorigHead',
  LeftShoulder: 'mixamorigLeftShoulder',
  LeftUpperArm: 'mixamorigLeftArm',
  LeftLowerArm: 'mixamorigLeftForeArm',
  LeftHand: 'mixamorigLeftHand',
  RightShoulder: 'mixamorigRightShoulder',
  RightUpperArm: 'mixamorigRightArm',
  RightLowerArm: 'mixamorigRightForeArm',
  RightHand: 'mixamorigRightHand',
  LeftUpperLeg: 'mixamorigLeftUpLeg',
  LeftLowerLeg: 'mixamorigLeftLeg',
  LeftFoot: 'mixamorigLeftFoot',
  RightUpperLeg: 'mixamorigRightUpLeg',
  RightLowerLeg: 'mixamorigRightLeg',
  RightFoot: 'mixamorigRightFoot',
}

const KAYKIT_BONE_MAP = {
  Hips: 'hips',
  Spine: 'spine',
  Chest: 'chest',
  Head: 'head',
  LeftUpperArm: 'upperarm.l',
  LeftLowerArm: 'lowerarm.l',
  LeftHand: 'hand.l',
  RightUpperArm: 'upperarm.r',
  RightLowerArm: 'lowerarm.r',
  RightHand: 'hand.r',
  LeftUpperLeg: 'upperleg.l',
  LeftLowerLeg: 'lowerleg.l',
  LeftFoot: 'foot.l',
  RightUpperLeg: 'upperleg.r',
  RightLowerLeg: 'lowerleg.r',
  RightFoot: 'foot.r',
}

const LIMB_ALIGN_PAIRS = [
  ['LeftUpperArm', 'LeftLowerArm'],
  ['LeftLowerArm', 'LeftHand'],
  ['RightUpperArm', 'RightLowerArm'],
  ['RightLowerArm', 'RightHand'],
  ['LeftUpperLeg', 'LeftLowerLeg'],
  ['LeftLowerLeg', 'LeftFoot'],
  ['RightUpperLeg', 'RightLowerLeg'],
  ['RightLowerLeg', 'RightFoot'],
]

const HAND_INHERIT_ALIGN = {
  LeftHand: 'LeftLowerArm',
  RightHand: 'RightLowerArm',
}

const m = (relPath, opts = {}) => ({ source: 'mixamo', path: relPath, ...opts })
const k = (clipName, opts = {}) => ({ source: 'kaykit', clip: clipName, ...opts })

/**
 * Hero-specific world-space Euler pose offsets (degrees, XYZ) layered cleanly
 * onto idle/locomotion so every hero holds their actual weapon naturally without
 * wrist twist or clipping.
 */
const POSE_SWORDSMAN = {
  RightUpperArm: [-16, 0, 36],
  RightLowerArm: [-40, 8, 0],
  LeftUpperArm: [-8, 0, -36],
  LeftLowerArm: [-22, -8, 0],
}
const POSE_WARRIOR_HEAVY = {
  RightUpperArm: [-12, 0, 34],
  RightLowerArm: [-28, 6, 0],
  LeftUpperArm: [-8, 0, -34],
  LeftLowerArm: [-20, -6, 0],
}
const POSE_ASSASSIN = {
  Spine: [10, -6, 0],
  RightUpperArm: [-24, 0, 34],
  RightLowerArm: [-42, 10, 0],
  LeftUpperArm: [-18, 0, -34],
  LeftLowerArm: [-34, -10, 0],
}
const POSE_ARCHER = {
  LeftUpperArm: [-38, 10, -28],
  LeftLowerArm: [-24, -10, 0],
  RightUpperArm: [-8, 0, 36],
  RightLowerArm: [-26, 8, 0],
}
const POSE_PALADIN = {
  RightUpperArm: [-18, 0, 34],
  RightLowerArm: [-36, 8, 0],
  LeftUpperArm: [-10, 0, -34],
  LeftLowerArm: [-24, -8, 0],
}

const LOCKED_WRIST_BONES = new Set(['RightHand', 'LeftHand'])

const HERO_SHARED_EXTRAS = {
  abrir: k('Interact'),
  beber_pocao: k('Use_Item'),
  comer: k('Use_Item'),
  buscar: k('PickUp'),
}

/**
 * Character -> clip -> source spec ({ source: 'mixamo', path, poseOffsets? } | { source: 'kaykit', clip, poseOffsets? }).
 * Martial heroes use KayKit grounded combat idles + class-specific arm offsets + locked wrists;
 * Baldric & Necromancer keep the Mixamo mage idle.
 */
const CHARACTER_CLIPS = {
  // === HERÓIS (6 — cada um coerente com sua arma e estilo de combate) ===
  clovis: {
    repouso: k('Idle', { poseOffsets: POSE_SWORDSMAN }),
    andar: m('Magic Locomotion Pack/Standing Walk Forward.fbx'),
    correr: m('Magic Locomotion Pack/Standing Run Forward.fbx'),
    atacar: k('1H_Melee_Attack_Slice_Diagonal'),
    dano: k('Hit_A'),
    morrer: k('Death_A'),
    magia: m('Magic Spell Pack/Standing 1H Magic Attack 01.fbx'),
    ...HERO_SHARED_EXTRAS,
  },
  samson: {
    repouso: k('Idle', { poseOffsets: POSE_WARRIOR_HEAVY }),
    andar: m('Magic Locomotion Pack/Standing Walk Forward.fbx'),
    correr: m('Magic Locomotion Pack/Standing Run Forward.fbx'),
    atacar: k('2H_Melee_Attack_Chop'),
    dano: k('Hit_B'),
    morrer: k('Death_B'),
    magia: m('Magic Spell Pack/Standing 1H Magic Attack 02.fbx'),
    ...HERO_SHARED_EXTRAS,
  },
  ann: {
    repouso: k('Idle', { poseOffsets: POSE_PALADIN }),
    andar: m('Magic Locomotion Pack/Standing Walk Forward.fbx'),
    correr: m('Magic Locomotion Pack/Standing Run Forward.fbx'),
    atacar: k('1H_Melee_Attack_Slice_Horizontal'),
    dano: k('Hit_A'),
    morrer: k('Death_A'),
    magia: k('Spellcast_Raise'),
    ...HERO_SHARED_EXTRAS,
  },
  nelly: {
    repouso: k('Idle', { poseOffsets: POSE_ASSASSIN }),
    andar: m('Magic Locomotion Pack/Standing Walk Forward.fbx'),
    correr: m('Magic Locomotion Pack/Standing Sprint Forward.fbx'),
    atacar: k('1H_Melee_Attack_Stab'),
    dano: k('Hit_B'),
    morrer: k('Death_B'),
    magia: m('Magic Spell Pack/Standing 1H Magic Attack 03.fbx'),
    ...HERO_SHARED_EXTRAS,
  },
  silas: {
    repouso: k('Idle', { poseOffsets: POSE_ARCHER }),
    andar: m('Magic Locomotion Pack/Standing Walk Forward.fbx'),
    correr: m('Magic Locomotion Pack/Standing Run Forward.fbx'),
    atacar: m('Longbow Aiming Pack/standing aim recoil.fbx'),
    dano: k('Hit_A'),
    morrer: k('Death_A'),
    magia: k('Spellcast_Shoot'),
    ...HERO_SHARED_EXTRAS,
  },
  baldric: {
    repouso: m('Magic Locomotion Pack/standing idle.fbx'),
    andar: m('Magic Locomotion Pack/Standing Walk Forward.fbx'),
    correr: m('Magic Locomotion Pack/Standing Run Forward.fbx'),
    atacar: m('Magic Spell Pack/Standing 2H Magic Attack 01.fbx'),
    dano: k('Hit_B'),
    morrer: k('Death_B'),
    magia: m('Magic Spell Pack/Standing 2H Magic Area Attack 01.fbx'),
    ...HERO_SHARED_EXTRAS,
  },

  // === NECROMANTE ===
  necromante: {
    repouso: m('Magic Spell Pack/standing idle.fbx'),
    andar: k('Walking_C'),
    correr: m('Magic Locomotion Pack/Standing Run Forward.fbx'),
    atacar: m('Magic Spell Pack/Standing 2H Magic Attack 04.fbx'),
    dano: m('Not So Scary Zombie Pack/zombie reaction hit (2).fbx'),
    morrer: m('Creature Pack/mutant dying.fbx'),
    magia: m('Magic Spell Pack/Standing 2H Cast Spell 01.fbx'),
  },

  // === ZUMBIS LERDOS (5 variantes individualizadas para a horda parecer orgânica) ===
  lerdo: {
    repouso: m('Not So Scary Zombie Pack/zombie idle.fbx'),
    andar: m('Not So Scary Zombie Pack/walking.fbx'),
    correr: m('Not So Scary Zombie Pack/zombie running.fbx'),
    atacar: m('Not So Scary Zombie Pack/zombie attack.fbx'),
    dano: m('Not So Scary Zombie Pack/zombie reaction hit (2).fbx'),
    morrer: m('Creature Pack/mutant dying.fbx'),
  },
  'lerdo-guarda': {
    repouso: m('Not So Scary Zombie Pack/zombie idle (3).fbx'),
    andar: m('Not So Scary Zombie Pack/walking (2).fbx'),
    correr: m('Not So Scary Zombie Pack/zombie running.fbx'),
    atacar: k('1H_Melee_Attack_Chop'),
    dano: k('Hit_B'),
    morrer: k('Death_B'),
  },
  'lerda-touca': {
    repouso: m('Not So Scary Zombie Pack/zombie idle (4).fbx'),
    andar: m('Not So Scary Zombie Pack/zombie stumbling.fbx'),
    correr: m('Not So Scary Zombie Pack/zombie running.fbx'),
    atacar: m('Not So Scary Zombie Pack/zombie punching.fbx'),
    dano: k('Hit_A'),
    morrer: k('Death_A'),
  },
  'lerda-vestido': {
    repouso: m('Not So Scary Zombie Pack/zombie scratch idle.fbx'),
    andar: m('Not So Scary Zombie Pack/walking.fbx'),
    correr: m('Not So Scary Zombie Pack/zombie running.fbx'),
    atacar: m('Not So Scary Zombie Pack/zombie punching (2).fbx'),
    dano: m('Not So Scary Zombie Pack/zombie reaction hit (2).fbx'),
    morrer: k('Death_B'),
  },
  'lerdo-tunica': {
    repouso: m('Not So Scary Zombie Pack/zombie agonizing.fbx'),
    andar: m('Not So Scary Zombie Pack/walking (2).fbx'),
    correr: m('Not So Scary Zombie Pack/zombie running.fbx'),
    atacar: m('Not So Scary Zombie Pack/zombie kicking.fbx'),
    dano: k('Hit_A'),
    morrer: m('Creature Pack/mutant dying.fbx'),
  },

  // === ZUMBIS CORREDORES (2 variantes) ===
  corredor: {
    repouso: m('Not So Scary Zombie Pack/zombie agonizing.fbx'),
    andar: m('Not So Scary Zombie Pack/zombie stumbling.fbx'),
    correr: m('Not So Scary Zombie Pack/zombie running.fbx'),
    atacar: m('Not So Scary Zombie Pack/zombie punching.fbx'),
    dano: k('Hit_A'),
    morrer: k('Death_A'),
  },
  'corredor-esguio': {
    repouso: m('Not So Scary Zombie Pack/zombie scratch idle.fbx'),
    andar: m('Not So Scary Zombie Pack/walking (2).fbx'),
    correr: m('Magic Locomotion Pack/Standing Sprint Forward.fbx'),
    atacar: m('Not So Scary Zombie Pack/zombie kicking (2).fbx'),
    dano: m('Not So Scary Zombie Pack/zombie reaction hit (2).fbx'),
    morrer: k('Death_B'),
  },

  // === BRUTAMONTES (4 variantes — cada monstro com ataque e presença próprios) ===
  balofo: {
    repouso: m('Creature Pack/mutant breathing idle.fbx'),
    andar: m('Creature Pack/mutant walking.fbx'),
    correr: m('Creature Pack/mutant run.fbx'),
    atacar: m('Creature Pack/mutant punch.fbx'),
    dano: m('Not So Scary Zombie Pack/zombie reaction hit (2).fbx'),
    morrer: m('Creature Pack/mutant dying.fbx'),
    rugir: m('Creature Pack/mutant roaring.fbx'),
  },
  'balofo-monge': {
    repouso: m('Creature Pack/mutant idle.fbx'),
    andar: k('Walking_C'),
    correr: m('Creature Pack/mutant run.fbx'),
    atacar: k('2H_Melee_Attack_Spin'),
    dano: k('Hit_B'),
    morrer: k('Death_B'),
    rugir: m('Creature Pack/mutant flexing muscles.fbx'),
  },
  abominacao: {
    repouso: m('Creature Pack/mutant flexing muscles.fbx'),
    andar: m('Creature Pack/mutant walking.fbx'),
    correr: m('Creature Pack/mutant run.fbx'),
    atacar: m('Creature Pack/mutant swiping.fbx'),
    dano: m('Not So Scary Zombie Pack/zombie reaction hit (2).fbx'),
    morrer: m('Creature Pack/mutant dying.fbx'),
    rugir: m('Creature Pack/mutant roaring.fbx'),
  },
  aberracao: {
    repouso: m('Creature Pack/mutant idle (2).fbx'),
    andar: m('Creature Pack/mutant walking.fbx'),
    correr: m('Creature Pack/mutant run.fbx'),
    atacar: m('Creature Pack/mutant jump attack.fbx'),
    dano: k('Hit_A'),
    morrer: m('Creature Pack/mutant dying.fbx'),
    rugir: m('Creature Pack/mutant roaring.fbx'),
  },
}

const fbxLoader = new FBXLoader()

function readGlb(filePath) {
  const buf = fs.readFileSync(filePath)
  if (buf.readUInt32LE(0) !== 0x46546c67) {
    throw new Error(`Not a valid GLB: ${filePath}`)
  }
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
  return { data: out, count: acc.count, type: acc.type }
}

function buildRigFromGltfNodes(gltf) {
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
    if (n.children) {
      for (const c of n.children) {
        nodes[i].add(nodes[c])
        parentOf[c] = i
      }
    }
  })
  const root = new THREE.Group()
  nodes.forEach((o, i) => {
    if (parentOf[i] === -1) root.add(o)
  })
  root.updateMatrixWorld(true)

  const byName = new Map()
  const indexByName = new Map()
  const restWorldPos = new Map()
  const restWorldQuat = new Map()
  const restLocalPos = new Map()
  const restLocalQuat = new Map()

  nodes.forEach((o, i) => {
    byName.set(o.name, o)
    indexByName.set(o.name, i)
    const wp = new THREE.Vector3()
    const wq = new THREE.Quaternion()
    o.getWorldPosition(wp)
    o.getWorldQuaternion(wq)
    restWorldPos.set(o.name, wp)
    restWorldQuat.set(o.name, wq)
    restLocalPos.set(o.name, o.position.clone())
    restLocalQuat.set(o.name, o.quaternion.clone())
  })

  const topoOrder = []
  const visited = new Set()
  function visit(i) {
    if (visited.has(i)) return
    if (parentOf[i] !== -1) visit(parentOf[i])
    visited.add(i)
    topoOrder.push(i)
  }
  for (let i = 0; i < nodes.length; i++) visit(i)

  return {
    root,
    nodes,
    parentOf,
    topoOrder,
    byName,
    indexByName,
    restWorldPos,
    restWorldQuat,
    restLocalPos,
    restLocalQuat,
  }
}

/** Build a Three.js AnimationClip from a raw parsed glTF animation entry. */
function buildThreeClipFromGltf(gltf, bin, animDef) {
  const tracks = []
  for (const ch of animDef.channels) {
    if (ch.target.node === undefined) continue
    const nodeName = gltf.nodes[ch.target.node].name
    if (!nodeName) continue
    const sampler = animDef.samplers[ch.sampler]
    const times = readFloatAccessor(gltf, bin, sampler.input).data
    const values = readFloatAccessor(gltf, bin, sampler.output).data
    if (ch.target.path === 'rotation') {
      tracks.push(new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values))
    } else if (ch.target.path === 'translation') {
      tracks.push(new THREE.VectorKeyframeTrack(`${nodeName}.position`, times, values))
    } else if (ch.target.path === 'scale') {
      tracks.push(new THREE.VectorKeyframeTrack(`${nodeName}.scale`, times, values))
    }
  }
  return new THREE.AnimationClip(animDef.name, -1, tracks)
}

function buildSourceRest(root, boneMap) {
  root.updateMatrixWorld(true)
  const restWorldPos = new Map()
  const restWorldQuat = new Map()
  const restWorldQuatInv = new Map()
  for (const srcName of Object.values(boneMap)) {
    const b = root.getObjectByName(srcName)
    if (!b) continue
    const wp = new THREE.Vector3()
    const wq = new THREE.Quaternion()
    b.getWorldPosition(wp)
    b.getWorldQuaternion(wq)
    restWorldPos.set(srcName, wp)
    restWorldQuat.set(srcName, wq)
    restWorldQuatInv.set(srcName, wq.clone().invert())
  }
  return {
    boneMap,
    restWorldPos,
    restWorldQuat,
    restWorldQuatInv,
    hipsName: boneMap.Hips,
    hipsY: restWorldPos.get(boneMap.Hips).y,
  }
}

function computeTargetAlignedRest(targetRig, srcRest) {
  const alignQ = new Map()
  for (const [boneName, childName] of LIMB_ALIGN_PAIRS) {
    const tPos = targetRig.restWorldPos.get(boneName)
    const tChildPos = targetRig.restWorldPos.get(childName)
    const sPos = srcRest.restWorldPos.get(srcRest.boneMap[boneName])
    const sChildPos = srcRest.restWorldPos.get(srcRest.boneMap[childName])
    if (!tPos || !tChildPos || !sPos || !sChildPos) continue
    const tDir = tChildPos.clone().sub(tPos).normalize()
    const sDir = sChildPos.clone().sub(sPos).normalize()
    alignQ.set(boneName, new THREE.Quaternion().setFromUnitVectors(tDir, sDir))
  }
  for (const [hand, parentArm] of Object.entries(HAND_INHERIT_ALIGN)) {
    if (alignQ.has(parentArm)) {
      alignQ.set(hand, alignQ.get(parentArm).clone())
    }
  }

  const alignedWorldQuat = new Map()
  for (const idx of targetRig.topoOrder) {
    const name = targetRig.nodes[idx].name
    const baseW = targetRig.restWorldQuat.get(name)
    const qAlign = alignQ.get(name)
    alignedWorldQuat.set(name, qAlign ? qAlign.clone().multiply(baseW) : baseW.clone())
  }
  return alignedWorldQuat
}

function sampleAndRetarget(clipName, srcGroup, srcClip, srcRest, targetRig, alignedTargetWorldQuat, poseOffsets = null) {
  const duration = Math.max(0.1, srcClip.duration)
  const numFrames = Math.max(2, Math.round(duration * SAMPLE_FPS) + 1)
  const times = new Float32Array(numFrames)
  for (let f = 0; f < numFrames; f++) {
    times[f] = (f / (numFrames - 1)) * duration
  }

  const mixer = new THREE.AnimationMixer(srcGroup)
  const action = mixer.clipAction(srcClip)
  action.play()

  const srcBones = new Map()
  for (const [tgtName, srcName] of Object.entries(srcRest.boneMap)) {
    const b = srcGroup.getObjectByName(srcName)
    if (b) srcBones.set(tgtName, b)
  }

  const offsetQuats = new Map()
  if (poseOffsets) {
    for (const [bName, degs] of Object.entries(poseOffsets)) {
      const [rx, ry, rz] = degs.map((d) => THREE.MathUtils.degToRad(d))
      offsetQuats.set(bName, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')))
    }
  }

  const targetHipsPos = targetRig.restWorldPos.get('Hips')
  const hipsScale = targetHipsPos.y / srcRest.hipsY
  const srcHipsRestPos = srcRest.restWorldPos.get(srcRest.hipsName)

  const animatedBones = targetRig.topoOrder
    .map((idx) => targetRig.nodes[idx].name)
    .filter((name) => srcBones.has(name))

  const rotArrays = new Map()
  const prevQuats = new Map()
  for (const name of animatedBones) {
    rotArrays.set(name, new Float32Array(numFrames * 4))
  }
  const hipsTransArray = new Float32Array(numFrames * 3)

  const extraStaticBones = ['Cape', 'Hem'].filter((n) => targetRig.indexByName.has(n))
  for (const name of extraStaticBones) {
    rotArrays.set(name, new Float32Array(numFrames * 4))
  }

  const tmpSrcPos = new THREE.Vector3()
  const tmpSrcQuat = new THREE.Quaternion()
  const tmpDeltaW = new THREE.Quaternion()
  const tmpLocalQ = new THREE.Quaternion()

  const isLoop = clipName === 'repouso' || clipName === 'andar' || clipName === 'correr'
  const isDeath = clipName === 'morrer'

  for (let f = 0; f < numFrames; f++) {
    mixer.setTime(times[f])
    srcGroup.updateMatrixWorld(true)

    const frameWorldQ = new Map()

    for (const idx of targetRig.topoOrder) {
      const name = targetRig.nodes[idx].name
      const parentIdx = targetRig.parentOf[idx]
      const parentName = parentIdx !== -1 ? targetRig.nodes[parentIdx].name : null
      const parentWorldQ = parentName ? frameWorldQ.get(parentName) : null

      if (srcBones.has(name) && !LOCKED_WRIST_BONES.has(name)) {
        const srcBone = srcBones.get(name)
        const srcName = srcRest.boneMap[name]
        srcBone.getWorldQuaternion(tmpSrcQuat)
        tmpDeltaW.copy(tmpSrcQuat).multiply(srcRest.restWorldQuatInv.get(srcName))
        const wTgt = tmpDeltaW.clone().multiply(alignedTargetWorldQuat.get(name)).normalize()
        const qOff = offsetQuats.get(name)
        if (qOff) wTgt.premultiply(qOff).normalize()
        frameWorldQ.set(name, wTgt)

        if (parentWorldQ) {
          tmpLocalQ.copy(parentWorldQ).invert().multiply(wTgt).normalize()
        } else {
          tmpLocalQ.copy(wTgt).normalize()
        }

        const prev = prevQuats.get(name)
        if (prev && prev.dot(tmpLocalQ) < 0) {
          tmpLocalQ.set(-tmpLocalQ.x, -tmpLocalQ.y, -tmpLocalQ.z, -tmpLocalQ.w)
        }
        prevQuats.set(name, tmpLocalQ.clone())

        const arr = rotArrays.get(name)
        arr[f * 4 + 0] = tmpLocalQ.x
        arr[f * 4 + 1] = tmpLocalQ.y
        arr[f * 4 + 2] = tmpLocalQ.z
        arr[f * 4 + 3] = tmpLocalQ.w
      } else {
        const restLocal = targetRig.restLocalQuat.get(name)
        const wTgt = parentWorldQ ? parentWorldQ.clone().multiply(restLocal) : restLocal.clone()
        frameWorldQ.set(name, wTgt)

        if (rotArrays.has(name)) {
          const arr = rotArrays.get(name)
          arr[f * 4 + 0] = restLocal.x
          arr[f * 4 + 1] = restLocal.y
          arr[f * 4 + 2] = restLocal.z
          arr[f * 4 + 3] = restLocal.w
        }
      }
    }

    const srcHips = srcBones.get('Hips')
    srcHips.getWorldPosition(tmpSrcPos)
    const dy = (tmpSrcPos.y - srcHipsRestPos.y) * hipsScale
    const yOut = Math.max(isDeath ? 0.08 : 0.25 * targetHipsPos.y, targetHipsPos.y + dy)

    hipsTransArray[f * 3 + 0] = targetRig.restLocalPos.get('Hips').x
    hipsTransArray[f * 3 + 1] = yOut
    hipsTransArray[f * 3 + 2] = targetRig.restLocalPos.get('Hips').z
  }

  if (isLoop && numFrames >= 2) {
    const last = numFrames - 1
    hipsTransArray[last * 3 + 0] = hipsTransArray[0]
    hipsTransArray[last * 3 + 1] = hipsTransArray[1]
    hipsTransArray[last * 3 + 2] = hipsTransArray[2]
    for (const [, arr] of rotArrays) {
      const q0x = arr[0], q0y = arr[1], q0z = arr[2], q0w = arr[3]
      const prevIdx = (last - 1) * 4
      const dot = q0x * arr[prevIdx] + q0y * arr[prevIdx + 1] + q0z * arr[prevIdx + 2] + q0w * arr[prevIdx + 3]
      const sign = dot < 0 ? -1 : 1
      arr[last * 4 + 0] = q0x * sign
      arr[last * 4 + 1] = q0y * sign
      arr[last * 4 + 2] = q0z * sign
      arr[last * 4 + 3] = q0w * sign
    }
  }

  const channels = [
    {
      nodeIndex: targetRig.indexByName.get('Hips'),
      path: 'translation',
      type: 'VEC3',
      values: hipsTransArray,
    },
  ]
  for (const [name, arr] of rotArrays) {
    channels.push({
      nodeIndex: targetRig.indexByName.get(name),
      path: 'rotation',
      type: 'VEC4',
      values: arr,
    })
  }
  return { name: clipName, times, channels }
}

function writeGlb(outPath, baseGltf, clips) {
  const binChunks = []
  let binOffset = 0
  const bufferViews = []
  const accessors = []

  function pushFloatArray(floatArr, type) {
    const buf = Buffer.from(floatArr.buffer, floatArr.byteOffset, floatArr.byteLength)
    const pad = (4 - (buf.length % 4)) % 4
    const bvIdx = bufferViews.length
    bufferViews.push({ buffer: 0, byteOffset: binOffset, byteLength: buf.length })
    binChunks.push(buf)
    if (pad > 0) binChunks.push(Buffer.alloc(pad))
    binOffset += buf.length + pad

    const numComp = type === 'SCALAR' ? 1 : type === 'VEC3' ? 3 : 4
    const acc = { bufferView: bvIdx, componentType: 5126, count: floatArr.length / numComp, type }
    if (type === 'SCALAR') {
      let min = Infinity, max = -Infinity
      for (let i = 0; i < floatArr.length; i++) {
        if (floatArr[i] < min) min = floatArr[i]
        if (floatArr[i] > max) max = floatArr[i]
      }
      acc.min = [min]
      acc.max = [max]
    }
    const accIdx = accessors.length
    accessors.push(acc)
    return accIdx
  }

  const animations = []
  for (const clip of clips) {
    const sharedTimeAcc = pushFloatArray(clip.times, 'SCALAR')
    const samplers = []
    const channels = []
    for (const ch of clip.channels) {
      const outputAcc = pushFloatArray(ch.values, ch.type)
      const samplerIdx = samplers.length
      samplers.push({ input: sharedTimeAcc, interpolation: 'LINEAR', output: outputAcc })
      channels.push({ sampler: samplerIdx, target: { node: ch.nodeIndex, path: ch.path } })
    }
    animations.push({ name: clip.name, channels, samplers })
  }

  const outGltf = {
    asset: { version: '2.0', generator: 'vigilia-mixamo-kaykit-retarget' },
    scene: baseGltf.scene ?? 0,
    scenes: baseGltf.scenes,
    nodes: baseGltf.nodes,
    animations,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binOffset }],
  }

  let jsonBuf = Buffer.from(JSON.stringify(outGltf), 'utf8')
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4
  if (jsonPad > 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)])

  const binBuf = Buffer.concat(binChunks)
  const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length

  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(totalLen, 8)

  const jsonChunkHeader = Buffer.alloc(8)
  jsonChunkHeader.writeUInt32LE(jsonBuf.length, 0)
  jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4)

  const binChunkHeader = Buffer.alloc(8)
  binChunkHeader.writeUInt32LE(binBuf.length, 0)
  binChunkHeader.writeUInt32LE(0x004e4942, 4)

  fs.writeFileSync(outPath, Buffer.concat([header, jsonChunkHeader, jsonBuf, binChunkHeader, binBuf]))
}

const HERO_ID_SET = new Set(HERO_IDS)

function main() {
  const includeHeroes = process.argv.includes('--include-heroes')
  const onlyArg = process.argv.find((a) => a.startsWith('--only='))
  const onlySet = onlyArg
    ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean))
    : null

  if (includeHeroes) {
    const heroOnly = onlySet ? [...onlySet].filter((id) => HERO_ID_SET.has(id)) : null
    if (!onlySet || heroOnly.length > 0) {
      runHeroModularBuild(heroOnly)
    }
  }

  fs.mkdirSync(BACKUP_DIR, { recursive: true })

  // 1. Load Mixamo X Bot rest pose
  const xbotBuf = fs.readFileSync(XBOT_PATH)
  const xbotGroup = fbxLoader.parse(xbotBuf.buffer.slice(xbotBuf.byteOffset, xbotBuf.byteOffset + xbotBuf.byteLength), '')
  const mixRest = buildSourceRest(xbotGroup, MIXAMO_BONE_MAP)
  console.log(`[retarget] Mixamo X Bot ready (Hips.y=${mixRest.hipsY.toFixed(2)} cm)`)

  // 2. Load KayKit Knight.glb rest pose + clips
  const kaykitRaw = readGlb(KAYKIT_PATH)
  const kaykitRestRig = buildRigFromGltfNodes(kaykitRaw.gltf)
  const kaykitRest = buildSourceRest(kaykitRestRig.root, KAYKIT_BONE_MAP)
  const kaykitAnimByName = new Map()
  for (const a of kaykitRaw.gltf.animations) {
    kaykitAnimByName.set(a.name, buildThreeClipFromGltf(kaykitRaw.gltf, kaykitRaw.bin, a))
  }
  console.log(`[retarget] KayKit Knight.glb ready (${kaykitAnimByName.size} clips, Hips.y=${kaykitRest.hipsY.toFixed(3)} m)`)

  let totalUpdated = 0
  for (const [charId, clipMap] of Object.entries(CHARACTER_CLIPS)) {
    if (HERO_ID_SET.has(charId)) continue
    if (onlySet && !onlySet.has(charId)) continue

    const glbPath = path.join(ANIM_DIR, `${charId}.glb`)
    const backupPath = path.join(BACKUP_DIR, `${charId}.glb`)
    if (!fs.existsSync(glbPath)) continue
    if (!fs.existsSync(backupPath)) fs.copyFileSync(glbPath, backupPath)

    const { gltf } = readGlb(backupPath)
    const targetRig = buildRigFromGltfNodes(gltf)
    const alignedMix = computeTargetAlignedRest(targetRig, mixRest)
    const alignedKay = computeTargetAlignedRest(targetRig, kaykitRest)

    const finalClips = []
    const mixNames = []
    const kayNames = []

    for (const [clipName, spec] of Object.entries(clipMap)) {
      if (spec.source === 'mixamo') {
        const fbxPath = path.join(INBOX_DIR, spec.path)
        const buf = fs.readFileSync(fbxPath)
        const srcGroup = fbxLoader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
        const srcClip = srcGroup.animations[0]
        finalClips.push(sampleAndRetarget(clipName, srcGroup, srcClip, mixRest, targetRig, alignedMix, spec.poseOffsets))
        mixNames.push(clipName)
      } else if (spec.source === 'kaykit') {
        const srcClip = kaykitAnimByName.get(spec.clip)
        if (!srcClip) throw new Error(`KayKit clip not found: ${spec.clip}`)
        const freshRig = buildRigFromGltfNodes(kaykitRaw.gltf)
        finalClips.push(sampleAndRetarget(clipName, freshRig.root, srcClip, kaykitRest, targetRig, alignedKay, spec.poseOffsets))
        kayNames.push(clipName)
      }
    }

    writeGlb(glbPath, gltf, finalClips)
    totalUpdated++
    const kb = (fs.statSync(glbPath).size / 1024).toFixed(1)
    console.log(
      `[retarget] ${charId.padEnd(16)} -> ${kb.padStart(6)} KB | Mixamo: [${mixNames.join(', ')}]` +
        (kayNames.length ? ` | KayKit CC0: [${kayNames.join(', ')}]` : '')
    )
  }

  console.log(`[retarget] Done! Updated ${totalUpdated} character animation banks (0 procedural fallbacks left).`)
}

main()
