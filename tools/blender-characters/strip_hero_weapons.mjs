#!/usr/bin/env node
/**
 * Removes baked-in weapon presentation nodes (`Espada`, `Espada_2`, `Cajado`,
 * `Arco`, `Aljava`, `Martelo`) from the 6 hero GLBs in `previews/herois/*.glb`
 * while preserving the body mesh, base, materials, skinning, textures, and all
 * 21 skeleton bones intact.
 *
 * Raw originals are backed up once to `tools/mixamo-inbox/_backup_herois_raw/`.
 *
 * Usage:
 *   node tools/blender-characters/strip_hero_weapons.mjs
 *   node tools/blender-characters/strip_hero_weapons.mjs --only=samson,silas
 */

import fs from 'node:fs'
import path from 'node:path'

const ROOT_DIR = process.cwd()
const HEROES_DIR = path.join(ROOT_DIR, 'previews/herois')
const BACKUP_DIR = path.join(ROOT_DIR, 'tools/mixamo-inbox/_backup_herois_raw')

export const HERO_IDS = ['ann', 'baldric', 'clovis', 'nelly', 'samson', 'silas']
export const FORBIDDEN_WEAPON_NODES = new Set([
  'Espada',
  'Espada_2',
  'Cajado',
  'Arco',
  'Aljava',
  'Martelo',
])

const REQUIRED_SOCKET_BONES = ['RightHand', 'LeftHand', 'Spine', 'Chest', 'Hips', 'Head']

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

function writeGlb(filePath, gltf, bin) {
  let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8')
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4
  if (jsonPad > 0) {
    jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)])
  }

  const binPad = (4 - (bin.length % 4)) % 4
  const paddedBin = binPad > 0 ? Buffer.concat([bin, Buffer.alloc(binPad, 0x00)]) : bin

  const totalLen = 12 + 8 + jsonBuf.length + (paddedBin.length > 0 ? 8 + paddedBin.length : 0)

  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(totalLen, 8)

  const jsonChunkHeader = Buffer.alloc(8)
  jsonChunkHeader.writeUInt32LE(jsonBuf.length, 0)
  jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4)

  const parts = [header, jsonChunkHeader, jsonBuf]
  if (paddedBin.length > 0) {
    const binChunkHeader = Buffer.alloc(8)
    binChunkHeader.writeUInt32LE(paddedBin.length, 0)
    binChunkHeader.writeUInt32LE(0x004e4942, 4)
    parts.push(binChunkHeader, paddedBin)
  }

  fs.writeFileSync(filePath, Buffer.concat(parts))
}

function stripWeaponNodes(gltf) {
  const nodes = gltf.nodes || []
  const toRemove = new Set()
  const removedNames = []

  // Identify weapon nodes and recursively include any child nodes they own.
  function markSubtree(idx) {
    if (toRemove.has(idx)) return
    toRemove.add(idx)
    const children = nodes[idx]?.children || []
    for (const c of children) markSubtree(c)
  }

  nodes.forEach((node, idx) => {
    if (node.name && FORBIDDEN_WEAPON_NODES.has(node.name)) {
      removedNames.push(node.name)
      markSubtree(idx)
    }
  })

  if (toRemove.size === 0) {
    return { gltf, removedNames }
  }

  // Build old -> new node index map.
  const oldToNew = new Map()
  const newNodes = []
  nodes.forEach((node, oldIdx) => {
    if (toRemove.has(oldIdx)) return
    oldToNew.set(oldIdx, newNodes.length)
    newNodes.push(structuredClone(node))
  })

  // Remap children references on kept nodes.
  for (const node of newNodes) {
    if (Array.isArray(node.children)) {
      const remapped = node.children.filter((c) => oldToNew.has(c)).map((c) => oldToNew.get(c))
      if (remapped.length > 0) node.children = remapped
      else delete node.children
    }
  }

  // Build clean mesh list keeping only meshes still referenced by remaining nodes.
  const usedMeshOldIndices = new Set()
  for (const node of newNodes) {
    if (node.mesh !== undefined) usedMeshOldIndices.add(node.mesh)
  }
  const meshOldToNew = new Map()
  const newMeshes = []
  ;(gltf.meshes || []).forEach((mesh, oldMeshIdx) => {
    if (!usedMeshOldIndices.has(oldMeshIdx)) return
    meshOldToNew.set(oldMeshIdx, newMeshes.length)
    newMeshes.push(mesh)
  })
  for (const node of newNodes) {
    if (node.mesh !== undefined) {
      node.mesh = meshOldToNew.get(node.mesh)
    }
  }

  const out = { ...gltf, nodes: newNodes, meshes: newMeshes }

  if (Array.isArray(out.scenes)) {
    out.scenes = out.scenes.map((scene) => ({
      ...scene,
      nodes: (scene.nodes || []).filter((n) => oldToNew.has(n)).map((n) => oldToNew.get(n)),
    }))
  }

  if (Array.isArray(out.skins)) {
    out.skins = out.skins.map((skin) => {
      const next = { ...skin }
      if (Array.isArray(next.joints)) {
        next.joints = next.joints.map((j) => {
          const mapped = oldToNew.get(j)
          if (mapped === undefined) {
            throw new Error(`Attempted to strip skeleton joint node index ${j} (${nodes[j]?.name})`)
          }
          return mapped
        })
      }
      if (next.skeleton !== undefined) {
        const mapped = oldToNew.get(next.skeleton)
        if (mapped !== undefined) next.skeleton = mapped
        else delete next.skeleton
      }
      return next
    })
  }

  if (Array.isArray(out.animations)) {
    out.animations = out.animations.map((anim) => ({
      ...anim,
      channels: (anim.channels || [])
        .filter((ch) => ch.target?.node === undefined || oldToNew.has(ch.target.node))
        .map((ch) => ({
          ...ch,
          target:
            ch.target?.node !== undefined
              ? { ...ch.target, node: oldToNew.get(ch.target.node) }
              : ch.target,
        })),
    }))
  }

  return { gltf: out, removedNames }
}

function validateCleanHero(heroId, gltf) {
  const remainingForbidden = (gltf.nodes || [])
    .filter((n) => n.name && FORBIDDEN_WEAPON_NODES.has(n.name))
    .map((n) => n.name)
  if (remainingForbidden.length > 0) {
    throw new Error(`${heroId}: forbidden weapon nodes still present: ${remainingForbidden.join(', ')}`)
  }
  const skin = gltf.skins?.[0]
  if (!skin || skin.joints.length !== 21) {
    throw new Error(`${heroId}: expected 21 skeleton joints, found ${skin?.joints?.length ?? 0}`)
  }
  const jointNames = new Set(skin.joints.map((j) => gltf.nodes[j]?.name))
  const missingSockets = REQUIRED_SOCKET_BONES.filter((b) => !jointNames.has(b))
  if (missingSockets.length > 0) {
    throw new Error(`${heroId}: missing required socket bones: ${missingSockets.join(', ')}`)
  }
}

function main() {
  const onlyArg = process.argv.find((a) => a.startsWith('--only='))
  const onlySet = onlyArg
    ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean))
    : null

  fs.mkdirSync(BACKUP_DIR, { recursive: true })

  for (const heroId of HERO_IDS) {
    if (onlySet && !onlySet.has(heroId)) continue

    const heroPath = path.join(HEROES_DIR, `${heroId}.glb`)
    const backupPath = path.join(BACKUP_DIR, `${heroId}.glb`)
    if (!fs.existsSync(heroPath)) {
      throw new Error(`Missing hero GLB: ${heroPath}`)
    }

    // Back up the raw original once before first modification.
    if (!fs.existsSync(backupPath)) {
      fs.copyFileSync(heroPath, backupPath)
    }

    const { gltf, bin } = readGlb(backupPath)
    const { gltf: cleaned, removedNames } = stripWeaponNodes(gltf)
    validateCleanHero(heroId, cleaned)
    writeGlb(heroPath, cleaned, bin)

    const kb = (fs.statSync(heroPath).size / 1024).toFixed(1)
    console.log(
      `[strip] ${heroId.padEnd(8)} -> ${kb.padStart(6)} KB | removed: [${removedNames.join(', ')}] | meshes: ${cleaned.meshes.length} | joints: ${cleaned.skins[0].joints.length}`
    )
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main()
}
