#!/usr/bin/env node
/**
 * Pipeline de validação geométrica 3D de empunhadura e clipping (Hand Grip & Clipping QA).
 *
 * Para cada combinação (herói, equipamento, postura), em múltiplos frames do clipe `repouso_<stance>`:
 * 1. Carrega os vértices REAIS da mão (Draco-decodificados via Blender em `/tmp/hero_hand_verts.json`)
 *    com pesos de `Hand`, `Fingers`, `Thumb` e `ForeArm`.
 * 2. Constrói as matrizes de skinning (LBS real) comparando o bind pose de `previews/animacoes/<hero>.glb`
 *    com cada frame `t = 0.0, 0.25, 0.5, 0.75` do clipe `repouso_<stance>`.
 * 3. Anexa o equipamento real (`previews/equipamentos/<item>.glb`) usando
 *    `resolveEquipmentAttachment` + `attachEquipmentToSkeleton`.
 * 4. Mede em 3D real contra cada PRIMITIVA sólida do equipamento (evitando falsos positivos
 *    no vazio entre a corda e a madeira do arco):
 *    - `minDistCm`: distância mínima dos vértices da mão/dedos ao item (detecta FLUTUAÇÃO)
 *    - `fingerPierce`: vértices de `Fingers`/`Thumb` atravessando o volume sólido
 *    - `frontCoverPierce`: para livros (`kind: 'book'`), vértices atravessando a capa frontal (+Z)
 *    - `wristPierce`: vértices de pulso/antebraço atravessando o item
 *    - `curlDeg`: curvatura real dos dedos em relação ao osso da mão
 *    - `bowMinY`: para arcos, componente Y mínimo do eixo longitudinal (+Y) durante o loop
 *
 * Uso:
 *   node scripts/validate-hand-grip.mjs
 *   node scripts/validate-hand-grip.mjs --json
 *   node scripts/validate-hand-grip.mjs --frames=0,0.25,0.5,0.75
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { attachEquipmentToSkeleton, clearAttachedEquipment } from '../apps/web/src/visual/equipment/attachEquipment.ts'
import { resolveEquipmentAttachment } from '../apps/web/src/visual/equipment/attachmentConfig.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')
const VERT_CACHE_PATH = '/tmp/hero_hand_verts.json'

const QA_CASES = [
  { hero: 'baldric', item: 'grimorio-azul', stance: 'magic', kind: 'book' },
  { hero: 'ann', item: 'espada', stance: 'sword_1h', kind: 'grip' },
  { hero: 'silas', item: 'arco-curto', stance: 'bow', kind: 'bow' },
  { hero: 'nelly', item: 'adaga', stance: 'sword_1h', kind: 'grip' },
  { hero: 'samson', item: 'martelo', stance: 'heavy_2h', kind: 'grip' },
  { hero: 'clovis', item: 'espada', stance: 'sword_1h', kind: 'grip' },
]

const framesArg = process.argv.find((a) => a.startsWith('--frames='))
const SAMPLE_FRAMES = framesArg
  ? framesArg.slice('--frames='.length).split(',').map(Number)
  : [0.0, 0.25, 0.5, 0.75]

function readGlb(filePath) {
  const bytes = fs.readFileSync(filePath)
  const jsonLen = bytes.readUInt32LE(12)
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLen).toString('utf8'))
  const binOff = 20 + jsonLen
  const bin = binOff + 8 <= bytes.byteLength
    ? bytes.subarray(binOff + 8, binOff + 8 + bytes.readUInt32LE(binOff))
    : null
  return { gltf, bin }
}

function readAccessorArray(gltf, bin, accIdx) {
  if (accIdx === undefined || accIdx === null) return null
  const acc = gltf.accessors?.[accIdx]
  if (!acc || !bin || acc.bufferView === undefined) return null
  const bv = gltf.bufferViews?.[acc.bufferView]
  if (!bv) return null
  const off = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0)
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type]
  const elemSize = acc.componentType === 5126 ? 4 : acc.componentType === 5123 ? 2 : 1
  const byteLen = acc.count * comps * elemSize
  const ab = bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + byteLen)
  if (acc.componentType === 5126) return new Float32Array(ab)
  if (acc.componentType === 5123) return new Uint16Array(ab)
  if (acc.componentType === 5121) return new Uint8Array(ab)
  return null
}

function buildRig(gltf, bin, animName = null, tFrac = 0) {
  const nodes = (gltf.nodes ?? []).map((n, i) => {
    const o = new THREE.Object3D()
    o.name = n.name ?? `node_${i}`
    if (n.matrix) {
      new THREE.Matrix4().fromArray(n.matrix).decompose(o.position, o.quaternion, o.scale)
    } else {
      if (n.translation) o.position.fromArray(n.translation)
      if (n.rotation) o.quaternion.fromArray(n.rotation)
      if (n.scale) o.scale.fromArray(n.scale)
    }
    return o
  })
  ;(gltf.nodes ?? []).forEach((n, i) => {
    for (const c of n.children ?? []) nodes[i].add(nodes[c])
  })

  if (animName && bin) {
    const anim = (gltf.animations ?? []).find((a) => a.name === animName)
    if (anim) {
      for (const ch of anim.channels) {
        if (ch.target.node === undefined) continue
        const s = anim.samplers[ch.sampler]
        const vals = readAccessorArray(gltf, bin, s.output)
        if (!vals) continue
        const count = gltf.accessors[s.output].count
        const fi = Math.min(count - 1, Math.max(0, Math.floor(tFrac * count)))
        const o = nodes[ch.target.node]
        if (ch.target.path === 'rotation') {
          o.quaternion.set(vals[fi * 4], vals[fi * 4 + 1], vals[fi * 4 + 2], vals[fi * 4 + 3]).normalize()
        } else if (ch.target.path === 'translation') {
          o.position.set(vals[fi * 3], vals[fi * 3 + 1], vals[fi * 3 + 2])
        } else if (ch.target.path === 'scale') {
          o.scale.set(vals[fi * 3], vals[fi * 3 + 1], vals[fi * 3 + 2])
        }
      }
    }
  }

  const root = new THREE.Group()
  for (const idx of gltf.scenes?.[gltf.scene ?? 0]?.nodes ?? []) root.add(nodes[idx])
  root.updateMatrixWorld(true)
  return { root, nodes }
}

function getEquipmentPrimitiveBoxes(gltf) {
  const boxes = []
  let idx = 0
  for (const m of gltf.meshes ?? []) {
    for (const pr of m.primitives ?? []) {
      const a = gltf.accessors?.[pr.attributes?.POSITION]
      if (!a?.min || !a?.max) continue
      const b = new THREE.Box3(
        new THREE.Vector3().fromArray(a.min),
        new THREE.Vector3().fromArray(a.max),
      )
      boxes.push({ name: `${m.name ?? 'prim'}_${idx++}`, box: b })
    }
  }
  const union = new THREE.Box3()
  for (const pb of boxes) union.union(pb.box)
  return { boxes, union }
}

function computeCurlDeg(rig, side) {
  const fObj = rig.root.getObjectByName(`${side}Fingers`)
  const hObj = rig.root.getObjectByName(`${side}Hand`)
  if (!fObj || !hObj) return 0
  const fq = new THREE.Quaternion()
  const hq = new THREE.Quaternion()
  fObj.getWorldQuaternion(fq)
  hObj.getWorldQuaternion(hq)
  const fDir = new THREE.Vector3(0, 1, 0).applyQuaternion(fq).normalize()
  const hDir = new THREE.Vector3(0, 1, 0).applyQuaternion(hq).normalize()
  return THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(fDir.dot(hDir), -1, 1)))
}

function classifyVertexRole(w, side) {
  const wF = w[`${side}Fingers`] ?? 0
  const wT = w[`${side}Thumb`] ?? 0
  const wH = w[`${side}Hand`] ?? 0
  if (wF >= 0.4) return 'finger'
  if (wT >= 0.4) return 'thumb'
  if (wH >= 0.5) return 'palm'
  return 'wrist'
}

if (!fs.existsSync(VERT_CACHE_PATH)) {
  console.error(`Cache de vértices não encontrado em ${VERT_CACHE_PATH}. Gere via Blender MCP antes de rodar.`)
  process.exit(2)
}
const VERT_CACHE = JSON.parse(fs.readFileSync(VERT_CACHE_PATH, 'utf8'))

function evaluateCase(tc) {
  const animFile = path.join(REPO_ROOT, 'previews/animacoes', `${tc.hero}.glb`)
  const eqFile = path.join(REPO_ROOT, 'previews/equipamentos', `${tc.item}.glb`)
  const { gltf: aGltf, bin: aBin } = readGlb(animFile)
  const { gltf: eGltf } = readGlb(eqFile)
  const { boxes: eqBoxes, union: eqUnion } = getEquipmentPrimitiveBoxes(eGltf)
  const heroVerts = VERT_CACHE[tc.hero]
  const clipName = `repouso_${tc.stance}`

  // Bind pose do esqueleto de animação (para construir inverseBindMatrices exatas)
  const restRig = buildRig(aGltf, aBin, null, 0)
  const restInv = new Map()
  for (const node of restRig.nodes) {
    restInv.set(node.name, node.matrixWorld.clone().invert())
  }

  let worstMinDistM = 0
  let maxFingerPierce = 0
  let maxFrontCoverPierce = 0
  let maxPalmPierce = 0
  let maxWristPierce = 0
  let minCurlDeg = Infinity
  let minBowY = Infinity
  let sampledVerts = 0
  const frameIssues = []

  for (const t of SAMPLE_FRAMES) {
    const rig = buildRig(aGltf, aBin, clipName, t)
    const cfg = resolveEquipmentAttachment(tc.hero, tc.item, 0, tc.stance)
    const side = cfg.boneName.startsWith('Left') ? 'Left' : 'Right'
    const srcVerts = side === 'Left' ? heroVerts.left : heroVerts.right

    clearAttachedEquipment(rig.root)
    const eqNode = new THREE.Group()
    attachEquipmentToSkeleton(rig.root, eqNode, tc.item, cfg)
    rig.root.updateMatrixWorld(true)

    const invEq = eqNode.matrixWorld.clone().invert()
    const eqScale = new THREE.Vector3()
    const eqPos = new THREE.Vector3()
    const eqQuat = new THREE.Quaternion()
    eqNode.matrixWorld.decompose(eqPos, eqQuat, eqScale)

    const eqUpY = new THREE.Vector3(0, 1, 0).applyQuaternion(eqQuat).y
    if (tc.kind === 'bow') minBowY = Math.min(minBowY, eqUpY)

    const curlDeg = computeCurlDeg(rig, side)
    minCurlDeg = Math.min(minCurlDeg, curlDeg)

    // Skinning matrices: currentWorld * inverse(restWorld)
    const skinMats = new Map()
    for (const node of rig.nodes) {
      const inv = restInv.get(node.name)
      if (inv) {
        skinMats.set(node.name, new THREE.Matrix4().multiplyMatrices(node.matrixWorld, inv))
      }
    }

    const step = Math.max(1, Math.floor(srcVerts.length / 450))
    const vRest = new THREE.Vector3()
    const vTmp = new THREE.Vector3()
    const vSkinned = new THREE.Vector3()

    let count = 0
    let minDistM = Infinity
    let fingerPierce = 0
    let frontCoverPierce = 0
    let palmPierce = 0
    let wristPierce = 0

    for (let i = 0; i < srcVerts.length; i += step) {
      count += 1
      const sv = srcVerts[i]
      vRest.set(sv.p[0], sv.p[1], sv.p[2])
      vSkinned.set(0, 0, 0)
      let wSum = 0
      for (const [bName, w] of Object.entries(sv.w)) {
        const mat = skinMats.get(bName)
        if (!mat) continue
        vTmp.copy(vRest).applyMatrix4(mat)
        vSkinned.addScaledVector(vTmp, w)
        wSum += w
      }
      if (wSum > 1e-4) vSkinned.divideScalar(wSum)
      else continue

      const lp = vSkinned.applyMatrix4(invEq)
      let bestD = Infinity
      let insideAny = false
      for (const pb of eqBoxes) {
        const clamped = lp.clone().clamp(pb.box.min, pb.box.max)
        const d = lp.distanceTo(clamped) * eqScale.x
        if (d < bestD) bestD = d
        if (pb.box.containsPoint(lp)) insideAny = true
      }
      if (bestD < minDistM) minDistM = bestD

      if (insideAny) {
        const role = classifyVertexRole(sv.w, side)
        if (role === 'finger' || role === 'thumb') {
          fingerPierce += 1
          if (tc.kind === 'book') {
            const zFrac = (lp.z - eqUnion.min.z) / Math.max(1e-5, eqUnion.max.z - eqUnion.min.z)
            if (zFrac > 0.35) frontCoverPierce += 1
          }
        } else if (role === 'palm') {
          palmPierce += 1
        } else {
          wristPierce += 1
        }
      }
    }

    sampledVerts = Math.max(sampledVerts, count)
    worstMinDistM = Math.max(worstMinDistM, minDistM)
    maxFingerPierce = Math.max(maxFingerPierce, fingerPierce)
    maxFrontCoverPierce = Math.max(maxFrontCoverPierce, frontCoverPierce)
    maxPalmPierce = Math.max(maxPalmPierce, palmPierce)
    maxWristPierce = Math.max(maxWristPierce, wristPierce)

    const fReasons = []
    if (minDistM > 0.025) fReasons.push(`FLOATING(${(minDistM * 100).toFixed(1)}cm)`)
    if (tc.kind === 'book' && frontCoverPierce > 0) fReasons.push(`FRONT_COVER(${frontCoverPierce}v)`)
    if (tc.kind === 'bow' && eqUpY < 0.7) fReasons.push(`BOW_HORIZONTAL(y=${eqUpY.toFixed(2)})`)
    if ((tc.kind === 'grip' || tc.kind === 'bow') && curlDeg < 45) fReasons.push(`OPEN_HAND(${curlDeg.toFixed(0)}deg)`)
    if (wristPierce > 15) fReasons.push(`WRIST_PIERCE(${wristPierce}v)`)

    if (fReasons.length) {
      frameIssues.push(`t=${t.toFixed(2)}:${fReasons.join('+')}`)
    }
  }

  return {
    hero: tc.hero,
    item: tc.item,
    stance: tc.stance,
    sampledVerts,
    worstMinDistCm: Number((worstMinDistM * 100).toFixed(2)),
    minCurlDeg: Number(minCurlDeg.toFixed(1)),
    fingerPierceMax: maxFingerPierce,
    frontCoverMax: maxFrontCoverPierce,
    palmPierceMax: maxPalmPierce,
    wristPierceMax: maxWristPierce,
    minBowY: tc.kind === 'bow' ? Number(minBowY.toFixed(2)) : null,
    status: frameIssues.length === 0 ? 'PASS' : 'FAIL',
    reasons: frameIssues,
  }
}

const results = QA_CASES.map(evaluateCase)
const asJson = process.argv.includes('--json')
if (asJson) {
  console.log(JSON.stringify(results, null, 2))
} else {
  console.log(`=== VALIDACAO 3D REAL (SKINNING LBS + ${SAMPLE_FRAMES.length} FRAMES) ===`)
  for (const r of results) {
    const tag = r.status === 'PASS' ? 'PASS' : 'FAIL'
    const bowStr = r.minBowY !== null ? ` bowMinY=${r.minBowY}` : ''
    console.log(
      `[${tag}] ${r.hero.padEnd(7)} ${r.item.padEnd(14)} verts=${String(r.sampledVerts).padStart(3)} ` +
      `gap=${r.worstMinDistCm}cm curl=${r.minCurlDeg}deg fPierce=${r.fingerPierceMax} ` +
      `fCover=${r.frontCoverMax} pPierce=${r.palmPierceMax} wPierce=${r.wristPierceMax}${bowStr}` +
      (r.reasons.length ? `  -> ${r.reasons.join(' | ')}` : ''),
    )
  }
}

if (results.some((r) => r.status === 'FAIL')) {
  process.exitCode = 1
}
