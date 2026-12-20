#!/usr/bin/env node
/**
 * Modular hero animation pipeline for the 6 Zombicide survivors
 * (`ann`, `baldric`, `clovis`, `nelly`, `samson`, `silas`).
 *
 * Generates `previews/animacoes/{hero}.glb` containing:
 * - All 11 required base clips:
 *   `repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`,
 *   `abrir`, `magia`, `beber_pocao`, `comer`, `buscar`
 * - All 28 modular stance clips (`<repouso|andar|correr|atacar>_<stance>`):
 *   stances = `unarmed`, `sword_1h`, `heavy_2h`, `sword_shield`, `bow`, `crossbow`, `magic`
 * - Dedicated weapon/magic action clips:
 *   `atacar_dagger`, `atacar_dual_dagger`, `atacar_great_sword`, `atacar_axe`,
 *   `atacar_hammer`, `atacar_hand_crossbow`, `atacar_torch`, `magia_magic`, `magia_scroll`
 *   (plus `atacar_bow` and `atacar_crossbow` already included in the stance attacks)
 *
 * Preserves all 12 zombie/necromancer GLBs completely untouched.
 * Uses individual hero proportions (including Samson's compact dwarf rig) and
 * keeps `RightHand` / `LeftHand` locked to clean rest wrist orientation so
 * dynamically attached weapons point straight without twist.
 *
 * Usage:
 *   node tools/blender-characters/build_hero_modular_animations.mjs
 *   node tools/blender-characters/build_hero_modular_animations.mjs --only=samson,silas
 */

import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'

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

export const HERO_IDS = ['ann', 'baldric', 'clovis', 'nelly', 'samson', 'silas']

export const EQUIPMENT_STANCES = [
  'unarmed',
  'sword_1h',
  'heavy_2h',
  'sword_shield',
  'bow',
  'crossbow',
  'magic',
]

export const REQUIRED_BASE_CLIPS = [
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

export const REQUIRED_WEAPON_CLIPS = [
  'atacar_dagger',
  'atacar_dual_dagger',
  'atacar_great_sword',
  'atacar_axe',
  'atacar_hammer',
  'atacar_bow',
  'atacar_crossbow',
  'atacar_hand_crossbow',
  'atacar_torch',
  'magia_magic',
  'magia_scroll',
]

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

const LOCKED_WRIST_BONES = new Set(['RightHand', 'LeftHand'])

const m = (relPath, opts = {}) => ({ source: 'mixamo', path: relPath, ...opts })
const k = (clipName, opts = {}) => ({ source: 'kaykit', clip: clipName, ...opts })

/**
 * World-space Euler pose offsets (degrees, XYZ) per stance, calibrated so hands,
 * forearms, and torso match each weapon silhouette cleanly across all 6 rigs.
 *
 * Coordinate frame (character facing +Z, +Y up, +X character-left, -X character-right):
 * - Rx < 0 pitches a downward arm forward (+Z) / upward (+Y)
 * - Ry > 0 rotates a forward (+Z) arm toward +X (inward for Right arm, outward for Left arm)
 * - Ry < 0 rotates a forward (+Z) arm toward -X (outward for Right arm, inward for Left arm)
 * - Rz < 0 abducts Right arm outward (-X); Rz > 0 abducts Left arm outward (+X)
 */
const STANCE_OFFSETS = {
  unarmed: {
    repouso: {
      // Relaxed neutral stance: arms close to sides below chest level, never raised in casting pose.
      RightUpperArm: [-2, 6, 30],
      RightLowerArm: [-10, 8, 12],
      LeftUpperArm: [-2, -6, -30],
      LeftLowerArm: [-10, -8, -12],
    },
    andar: {
      RightUpperArm: [-6, 0, 18],
      RightLowerArm: [-14, 4, 0],
      LeftUpperArm: [-6, 0, -18],
      LeftLowerArm: [-14, -4, 0],
    },
    correr: {
      RightUpperArm: [-10, 0, 16],
      RightLowerArm: [-24, 4, 0],
      LeftUpperArm: [-10, 0, -16],
      LeftLowerArm: [-24, -4, 0],
    },
    atacar: {},
  },
  sword_1h: {
    repouso: {
      // Firm 1H sword guard: RightHand forward-right in front of torso, LeftHand relaxed near hip.
      Chest: [0, 8, 0],
      RightUpperArm: [-28, 22, 26],
      RightLowerArm: [-44, 24, 8],
      LeftUpperArm: [-8, -6, -28],
      LeftLowerArm: [-16, -10, -10],
    },
    andar: {
      RightUpperArm: [-16, 0, 28],
      RightLowerArm: [-30, 8, 0],
      LeftUpperArm: [-8, 0, -22],
      LeftLowerArm: [-16, -4, 0],
    },
    correr: {
      RightUpperArm: [-12, -4, 30],
      RightLowerArm: [-26, 6, 0],
      LeftUpperArm: [-12, 0, -20],
      LeftLowerArm: [-24, -4, 0],
    },
    atacar: {
      RightUpperArm: [-10, 8, 10],
      LeftUpperArm: [-6, -4, -14],
    },
  },
  heavy_2h: {
    repouso: {
      // Firm two-handed grip in front of chest/waist without colliding with head or shoulders.
      Chest: [4, 6, 0],
      RightUpperArm: [-14, 18, 14],
      RightLowerArm: [-20, 20, 4],
      LeftUpperArm: [-14, -18, -14],
      LeftLowerArm: [-20, -20, -4],
    },
    andar: {
      RightUpperArm: [-16, -4, 32],
      RightLowerArm: [-28, 6, 0],
      LeftUpperArm: [-14, 4, -32],
      LeftLowerArm: [-26, -6, 0],
    },
    correr: {
      RightUpperArm: [-14, -6, 34],
      RightLowerArm: [-24, 6, 0],
      LeftUpperArm: [-12, 6, -34],
      LeftLowerArm: [-22, -6, 0],
    },
    atacar: {
      RightUpperArm: [-6, 6, 0],
      LeftUpperArm: [-6, -6, 0],
    },
  },
  sword_shield: {
    repouso: {
      // LeftHand raised protecting front torso with shield; RightHand brought forward in sword guard.
      Chest: [0, -8, 0],
      LeftUpperArm: [-8, -22, -14],
      LeftLowerArm: [-16, -26, -4],
      RightUpperArm: [-42, 28, 24],
      RightLowerArm: [-56, 26, 8],
    },
    andar: {
      RightUpperArm: [-16, 0, 28],
      RightLowerArm: [-30, 8, 0],
      LeftUpperArm: [-32, 12, -20],
      LeftLowerArm: [-44, -10, 0],
    },
    correr: {
      RightUpperArm: [-14, -4, 30],
      RightLowerArm: [-28, 6, 0],
      LeftUpperArm: [-36, 14, -18],
      LeftLowerArm: [-48, -12, 0],
    },
    atacar: {
      LeftUpperArm: [-8, -14, -10],
      LeftLowerArm: [-14, -18, 0],
      RightUpperArm: [-22, 16, 12],
      RightLowerArm: [-28, 16, 4],
    },
  },
  bow: {
    repouso: {
      // Base clip is KayKit 2H_Ranged_Aiming (LeftHand forward holding bow vertically, RightHand drawn back).
      // Pull RightHand closer to chest/draw line while keeping LeftHand extended straight forward.
      Chest: [0, 14, 0],
      LeftUpperArm: [-6, 10, 2],
      LeftLowerArm: [-4, 8, 0],
      RightUpperArm: [-14, 26, 20],
      RightLowerArm: [-24, 30, 8],
    },
    andar: {
      LeftUpperArm: [-30, 8, -20],
      LeftLowerArm: [-16, -4, 0],
      RightUpperArm: [-14, -6, 26],
      RightLowerArm: [-32, 8, 0],
    },
    correr: {
      LeftUpperArm: [-26, 6, -24],
      LeftLowerArm: [-22, -6, 0],
      RightUpperArm: [-14, -4, 26],
      RightLowerArm: [-30, 8, 0],
    },
    atacar: {
      LeftUpperArm: [-8, 8, 4],
      LeftLowerArm: [-6, 6, 0],
      RightUpperArm: [-8, 12, 8],
    },
  },
  crossbow: {
    repouso: {
      // Base clip is KayKit 2H_Melee_Idle (both hands forward).
      // RightHand at chest/shoulder height holding stock; LeftHand further forward supporting front stock.
      Chest: [0, 6, 0],
      RightUpperArm: [-30, 24, 14],
      RightLowerArm: [-44, 26, 4],
      LeftUpperArm: [-46, -32, -10],
      LeftLowerArm: [-32, -32, -4],
    },
    andar: {
      RightUpperArm: [-32, -6, 22],
      RightLowerArm: [-24, 6, 0],
      LeftUpperArm: [-24, 10, -22],
      LeftLowerArm: [-30, -8, 0],
    },
    correr: {
      RightUpperArm: [-26, -6, 24],
      RightLowerArm: [-26, 6, 0],
      LeftUpperArm: [-20, 8, -24],
      LeftLowerArm: [-28, -8, 0],
    },
    atacar: {
      // Base clip is KayKit 1H_Ranged_Shoot; keep RightHand steady on stock and LeftHand supporting front rail.
      RightUpperArm: [-8, 16, 8],
      RightLowerArm: [-8, 14, 4],
      LeftUpperArm: [-48, -32, -14],
      LeftLowerArm: [-44, -30, -4],
    },
  },
  magic: {
    repouso: {
      // Arcane channeling stance: both hands forward-up in balanced mystical gesture, distinct from weapon guards.
      Chest: [-4, 0, 0],
      RightUpperArm: [-28, 16, 12],
      RightLowerArm: [-36, 20, 4],
      LeftUpperArm: [-40, -22, -16],
      LeftLowerArm: [-46, -24, -4],
    },
    andar: {
      RightUpperArm: [-18, 0, 26],
      RightLowerArm: [-28, 8, 0],
      LeftUpperArm: [-26, 10, -24],
      LeftLowerArm: [-36, -10, 0],
    },
    correr: {
      RightUpperArm: [-16, 0, 24],
      RightLowerArm: [-26, 8, 0],
      LeftUpperArm: [-28, 10, -22],
      LeftLowerArm: [-38, -10, 0],
    },
    atacar: {
      RightUpperArm: [-8, 6, 4],
      LeftUpperArm: [-8, -6, -4],
    },
  },
}

/**
 * Per-hero proportions and default stance overrides so each survivor has
 * individualized silhouette and clip feel while preventing head/shoulder clipping
 * (notably Samson's compact 1.37m dwarf frame).
 */
const HERO_PROFILES = {
  ann: {
    heightM: 1.76,
    defaultStance: 'sword_shield',
    armSpreadScale: 1.0,
    walk: m('Magic Locomotion Pack/Standing Walk Forward.fbx'),
    run: m('Magic Locomotion Pack/Standing Run Forward.fbx'),
    hit: k('Hit_A'),
    death: k('Death_A'),
    magicBase: k('Spellcast_Raise'),
    sword1hAttack: k('1H_Melee_Attack_Slice_Horizontal'),
    heavy2hAttack: k('2H_Melee_Attack_Chop'),
  },
  baldric: {
    heightM: 1.82,
    defaultStance: 'magic',
    armSpreadScale: 1.0,
    walk: m('Magic Locomotion Pack/Standing Walk Forward.fbx'),
    run: m('Magic Locomotion Pack/Standing Run Forward.fbx'),
    hit: k('Hit_B'),
    death: k('Death_B'),
    magicBase: m('Magic Spell Pack/Standing 2H Magic Area Attack 01.fbx'),
    sword1hAttack: k('1H_Melee_Attack_Slice_Diagonal'),
    heavy2hAttack: k('2H_Melee_Attack_Chop'),
  },
  clovis: {
    heightM: 1.88,
    defaultStance: 'sword_1h',
    armSpreadScale: 1.02,
    walk: m('Magic Locomotion Pack/Standing Walk Forward.fbx'),
    run: m('Magic Locomotion Pack/Standing Run Forward.fbx'),
    hit: k('Hit_A'),
    death: k('Death_A'),
    magicBase: m('Magic Spell Pack/Standing 1H Magic Attack 01.fbx'),
    sword1hAttack: k('1H_Melee_Attack_Slice_Diagonal'),
    heavy2hAttack: k('2H_Melee_Attack_Slice'),
  },
  nelly: {
    heightM: 1.75,
    defaultStance: 'sword_1h',
    armSpreadScale: 0.98,
    walk: m('Female Locomotion Pack/walking.fbx'),
    run: m('Female Locomotion Pack/running.fbx'),
    hit: k('Hit_B'),
    death: k('Death_B'),
    magicBase: m('Magic Spell Pack/Standing 1H Magic Attack 03.fbx'),
    sword1hAttack: k('1H_Melee_Attack_Stab'),
    heavy2hAttack: k('2H_Melee_Attack_Slice'),
  },
  samson: {
    heightM: 1.37,
    defaultStance: 'heavy_2h',
    // Compact dwarf torso & wide shoulders: push upper arms slightly outward (-Z right, +Z left) to prevent head/beard clipping.
    armSpreadScale: 1.0,
    extraIdleOffset: {
      RightUpperArm: [4, -4, -8],
      LeftUpperArm: [4, 4, 8],
    },
    extraAttackOffset: {
      RightUpperArm: [4, -4, -8],
      LeftUpperArm: [4, 4, 8],
    },
    walk: m('Magic Locomotion Pack/Standing Walk Forward.fbx'),
    run: m('Magic Locomotion Pack/Standing Run Forward.fbx'),
    hit: k('Hit_B'),
    death: k('Death_B'),
    magicBase: m('Magic Spell Pack/Standing 1H Magic Attack 02.fbx'),
    sword1hAttack: k('1H_Melee_Attack_Chop'),
    heavy2hAttack: k('2H_Melee_Attack_Chop'),
  },
  silas: {
    heightM: 1.92,
    defaultStance: 'bow',
    armSpreadScale: 1.0,
    walk: m('Magic Locomotion Pack/Standing Walk Forward.fbx'),
    run: m('Magic Locomotion Pack/Standing Run Forward.fbx'),
    hit: k('Hit_A'),
    death: k('Death_A'),
    magicBase: k('Spellcast_Shoot'),
    sword1hAttack: k('1H_Melee_Attack_Stab'),
    heavy2hAttack: k('2H_Melee_Attack_Spin'),
  },
}

function mergePoseOffsets(baseOffsets = {}, extraOffsets = {}, armSpreadScale = 1.0) {
  const out = {}
  const keys = new Set([...Object.keys(baseOffsets), ...Object.keys(extraOffsets)])
  for (const key of keys) {
    const a = baseOffsets[key] || [0, 0, 0]
    const b = extraOffsets[key] || [0, 0, 0]
    const rx = a[0] + b[0]
    const ry = a[1] + b[1]
    let rz = a[2] + b[2]
    if (key === 'RightUpperArm' || key === 'LeftUpperArm') {
      rz = rz * armSpreadScale
    }
    out[key] = [rx, ry, rz]
  }
  return out
}

function buildHeroClipSpecMap(heroId) {
  const p = HERO_PROFILES[heroId]
  const idleOff = (stance) =>
    mergePoseOffsets(STANCE_OFFSETS[stance].repouso, p.extraIdleOffset, p.armSpreadScale)
  const walkOff = (stance) =>
    mergePoseOffsets(STANCE_OFFSETS[stance].andar, p.extraIdleOffset, p.armSpreadScale)
  const runOff = (stance) =>
    mergePoseOffsets(STANCE_OFFSETS[stance].correr, p.extraIdleOffset, p.armSpreadScale)
  const atkOff = (stance) =>
    mergePoseOffsets(STANCE_OFFSETS[stance].atacar, p.extraAttackOffset, p.armSpreadScale)
  const weaponOff = (offsets) =>
    mergePoseOffsets(offsets, p.extraAttackOffset, p.armSpreadScale)

  const stanceIdles = {
    repouso_unarmed: k('Idle', { poseOffsets: idleOff('unarmed') }),
    repouso_sword_1h: k('Idle', { poseOffsets: idleOff('sword_1h') }),
    repouso_heavy_2h: k('2H_Melee_Idle', { poseOffsets: idleOff('heavy_2h') }),
    repouso_sword_shield: k('Blocking', { poseOffsets: idleOff('sword_shield') }),
    repouso_bow: k('2H_Ranged_Aiming', { poseOffsets: idleOff('bow') }),
    repouso_crossbow: k('2H_Melee_Idle', { poseOffsets: idleOff('crossbow') }),
    repouso_magic: k('Spellcast_Long', { poseOffsets: idleOff('magic') }),
  }

  const stanceWalks = {
    andar_unarmed: { ...p.walk, poseOffsets: walkOff('unarmed') },
    andar_sword_1h: { ...p.walk, poseOffsets: walkOff('sword_1h') },
    andar_heavy_2h: { ...p.walk, poseOffsets: walkOff('heavy_2h') },
    andar_sword_shield: { ...p.walk, poseOffsets: walkOff('sword_shield') },
    andar_bow: { ...p.walk, poseOffsets: walkOff('bow') },
    andar_crossbow: { ...p.walk, poseOffsets: walkOff('crossbow') },
    andar_magic: { ...p.walk, poseOffsets: walkOff('magic') },
  }

  const stanceRuns = {
    correr_unarmed: { ...p.run, poseOffsets: runOff('unarmed') },
    correr_sword_1h: { ...p.run, poseOffsets: runOff('sword_1h') },
    correr_heavy_2h: { ...p.run, poseOffsets: runOff('heavy_2h') },
    correr_sword_shield: { ...p.run, poseOffsets: runOff('sword_shield') },
    correr_bow: { ...p.run, poseOffsets: runOff('bow') },
    correr_crossbow: { ...p.run, poseOffsets: runOff('crossbow') },
    correr_magic: { ...p.run, poseOffsets: runOff('magic') },
  }

  const stanceAttacks = {
    atacar_unarmed: k('Unarmed_Melee_Attack_Punch_A', { poseOffsets: atkOff('unarmed') }),
    atacar_sword_1h: { ...p.sword1hAttack, poseOffsets: atkOff('sword_1h') },
    atacar_heavy_2h: { ...p.heavy2hAttack, poseOffsets: atkOff('heavy_2h') },
    atacar_sword_shield: k('Block_Attack', { poseOffsets: atkOff('sword_shield') }),
    atacar_bow: m('Longbow Aiming Pack/standing aim recoil.fbx', { poseOffsets: atkOff('bow') }),
    atacar_crossbow: k('1H_Ranged_Shoot', { poseOffsets: atkOff('crossbow') }),
    atacar_magic: m('Magic Spell Pack/Standing 2H Magic Attack 01.fbx', { poseOffsets: atkOff('magic') }),
  }

  const dedicatedWeaponClips = {
    // Estocada rápida com adaga (1M)
    atacar_dagger: k('1H_Melee_Attack_Stab', {
      poseOffsets: weaponOff({
        RightUpperArm: [-12, 6, 18],
        RightLowerArm: [-24, 6, 0],
        LeftUpperArm: [-14, 0, -28],
      }),
    }),
    // Estocadas rápidas alternadas com duas adagas
    atacar_dual_dagger: k('Dualwield_Melee_Attack_Stab', {
      poseOffsets: weaponOff({
        RightUpperArm: [-10, 4, 20],
        LeftUpperArm: [-10, -4, -20],
      }),
    }),
    // Arco amplo com duas mãos para Espada Longa (Great Sword)
    atacar_great_sword: k('2H_Melee_Attack_Slice', {
      poseOffsets: weaponOff({
        RightUpperArm: [-8, 0, 18],
        LeftUpperArm: [-8, 0, -18],
      }),
    }),
    // Golpe descendente com peso no ombro para Machado
    atacar_axe: k('1H_Melee_Attack_Chop', {
      poseOffsets: weaponOff({
        RightUpperArm: [-14, -4, 22],
        RightLowerArm: [-18, 4, 0],
        LeftUpperArm: [-10, 0, -30],
      }),
    }),
    // Impacto vertical pesado de esmagamento para Martelo
    atacar_hammer: k('2H_Melee_Attack_Chop', {
      poseOffsets: weaponOff({
        RightUpperArm: [-12, 0, 20],
        LeftUpperArm: [-12, 0, -20],
      }),
    }),
    // Mira estável + recuo curto para Besta de Mão
    atacar_hand_crossbow: k('1H_Ranged_Shoot', {
      poseOffsets: weaponOff({
        RightUpperArm: [-24, -4, 18],
        RightLowerArm: [-18, 4, 0],
        LeftUpperArm: [-12, 0, -28],
      }),
    }),
    // Arremesso / iluminação com Tocha ou Bílis de Dragão
    atacar_torch: k('Throw', {
      poseOffsets: weaponOff({
        RightUpperArm: [-14, 0, 22],
        LeftUpperArm: [-12, 0, -26],
      }),
    }),
    // Mão esquerda ergue grimório/pergaminho, mão direita conjura projeção arcana
    magia_magic: m('Magic Spell Pack/Standing 1H Magic Attack 01.fbx', {
      poseOffsets: weaponOff({
        LeftUpperArm: [-44, 14, -22],
        LeftLowerArm: [-50, -12, 0],
        RightUpperArm: [-16, 0, 22],
      }),
    }),
    // Conjuração dedicada de pergaminho (feitiço / encantamento)
    magia_scroll: k('Spellcast_Shoot', {
      poseOffsets: weaponOff({
        LeftUpperArm: [-48, 16, -20],
        LeftLowerArm: [-54, -12, 0],
        RightUpperArm: [-20, -4, 20],
      }),
    }),
  }

  return {
    // Base fallback clips (11 required)
    repouso: stanceIdles[`repouso_${p.defaultStance}`],
    andar: p.walk,
    correr: p.run,
    atacar: stanceAttacks[`atacar_${p.defaultStance}`],
    dano: p.hit,
    morrer: p.death,
    abrir: k('Interact'),
    magia: p.magicBase,
    beber_pocao: k('Use_Item'),
    comer: k('Use_Item'),
    buscar: k('PickUp'),
    // Modular stance clips (28 required: 7 idles + 7 walks + 7 runs + 7 attacks)
    ...stanceIdles,
    ...stanceWalks,
    ...stanceRuns,
    ...stanceAttacks,
    // Dedicated weapon/magic action clips (9 extra, total 11 with atacar_bow & atacar_crossbow)
    ...dedicatedWeaponClips,
  }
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

function isLoopClip(clipName) {
  return (
    clipName === 'repouso' ||
    clipName.startsWith('repouso_') ||
    clipName === 'andar' ||
    clipName.startsWith('andar_') ||
    clipName === 'correr' ||
    clipName.startsWith('correr_')
  )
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

  const isLoop = isLoopClip(clipName)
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
        // Locked wrists (`RightHand`, `LeftHand`) and unmapped bones preserve rest orientation.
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
    asset: { version: '2.0', generator: 'vigilia-hero-modular-animations' },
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

export function runHeroModularBuild(onlyArgValues = null) {
  const onlySet = onlyArgValues && onlyArgValues.length > 0 ? new Set(onlyArgValues) : null

  fs.mkdirSync(BACKUP_DIR, { recursive: true })

  // 1. Load Mixamo X Bot rest pose
  const xbotBuf = fs.readFileSync(XBOT_PATH)
  const xbotGroup = fbxLoader.parse(
    xbotBuf.buffer.slice(xbotBuf.byteOffset, xbotBuf.byteOffset + xbotBuf.byteLength),
    ''
  )
  const mixRest = buildSourceRest(xbotGroup, MIXAMO_BONE_MAP)
  console.log(`[hero-modular] Mixamo X Bot ready (Hips.y=${mixRest.hipsY.toFixed(2)} cm)`)

  // 2. Load KayKit Knight.glb rest pose + clips
  const kaykitRaw = readGlb(KAYKIT_PATH)
  const kaykitRestRig = buildRigFromGltfNodes(kaykitRaw.gltf)
  const kaykitRest = buildSourceRest(kaykitRestRig.root, KAYKIT_BONE_MAP)
  const kaykitAnimByName = new Map()
  for (const a of kaykitRaw.gltf.animations) {
    kaykitAnimByName.set(a.name, buildThreeClipFromGltf(kaykitRaw.gltf, kaykitRaw.bin, a))
  }
  console.log(
    `[hero-modular] KayKit Knight.glb ready (${kaykitAnimByName.size} clips, Hips.y=${kaykitRest.hipsY.toFixed(3)} m)`
  )

  // Cache parsed Mixamo FBX buffers to avoid reparsing across 6 heroes x 7 stances.
  const mixamoCache = new Map()
  function loadMixamoBuffer(relPath) {
    if (!mixamoCache.has(relPath)) {
      const fbxPath = path.join(INBOX_DIR, relPath)
      const buf = fs.readFileSync(fbxPath)
      mixamoCache.set(relPath, buf)
    }
    return mixamoCache.get(relPath)
  }

  let totalUpdated = 0
  for (const heroId of HERO_IDS) {
    if (onlySet && !onlySet.has(heroId)) continue

    const glbPath = path.join(ANIM_DIR, `${heroId}.glb`)
    const backupPath = path.join(BACKUP_DIR, `${heroId}.glb`)
    if (!fs.existsSync(glbPath)) {
      throw new Error(`Missing animation bank: ${glbPath}`)
    }
    if (!fs.existsSync(backupPath)) {
      fs.copyFileSync(glbPath, backupPath)
    }

    const { gltf } = readGlb(backupPath)
    const targetRig = buildRigFromGltfNodes(gltf)
    const alignedMix = computeTargetAlignedRest(targetRig, mixRest)
    const alignedKay = computeTargetAlignedRest(targetRig, kaykitRest)

    const clipMap = buildHeroClipSpecMap(heroId)
    const finalClips = []

    for (const [clipName, spec] of Object.entries(clipMap)) {
      if (spec.source === 'mixamo') {
        const buf = loadMixamoBuffer(spec.path)
        const srcGroup = fbxLoader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
        const srcClip = srcGroup.animations[0]
        finalClips.push(
          sampleAndRetarget(clipName, srcGroup, srcClip, mixRest, targetRig, alignedMix, spec.poseOffsets)
        )
      } else if (spec.source === 'kaykit') {
        const srcClip = kaykitAnimByName.get(spec.clip)
        if (!srcClip) throw new Error(`KayKit clip not found: ${spec.clip}`)
        const freshRig = buildRigFromGltfNodes(kaykitRaw.gltf)
        finalClips.push(
          sampleAndRetarget(clipName, freshRig.root, srcClip, kaykitRest, targetRig, alignedKay, spec.poseOffsets)
        )
      }
    }

    writeGlb(glbPath, gltf, finalClips)
    totalUpdated++
    const kb = (fs.statSync(glbPath).size / 1024).toFixed(1)
    console.log(
      `[hero-modular] ${heroId.padEnd(8)} (${HERO_PROFILES[heroId].heightM.toFixed(2)}m, default=${HERO_PROFILES[heroId].defaultStance.padEnd(12)}) -> ${kb.padStart(7)} KB | ${finalClips.length} clips`
    )
  }

  console.log(`[hero-modular] Done! Updated ${totalUpdated} hero modular animation banks.`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const onlyArg = process.argv.find((a) => a.startsWith('--only='))
  const onlyList = onlyArg
    ? onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean)
    : null
  runHeroModularBuild(onlyList)
}
