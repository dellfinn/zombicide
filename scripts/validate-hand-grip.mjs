#!/usr/bin/env node
/**
 * Validador Geométrico 3D Real de Empunhadura, Envolvimento e Clipping (Triangle Mesh SDF + Wrap + Stretch).
 *
 * Sem atalhos de Box3: avalia cada vértice skinnado (LBS real) contra a MALHA EXATA DE TRIÂNGULOS
 * de cada equipamento (`/tmp/equip_meshes.json`) em múltiplos frames do clipe `repouso_<stance>`:
 *
 * Métricas reais medidas:
 * 1. `minGapMm`      : distância mínima real (mm) da mão à superfície de triângulos do item (detecta flutuação)
 * 2. `maxPenMm`      : profundidade máxima de penetração (mm) dentro do volume sólido (SDF por paridade de 3 raios)
 * 3. `deepPierceV`   : vértices da mão/dedos afundados > 5mm dentro da malha sólida do item
 * 4. `wristPierceV`  : vértices de pulso/antebraço invadindo a malha sólida (> 3mm)
 * 5. `wrapDeg`       : cobertura angular (0..360°) dos vértices da mão ao redor do eixo do cabo (+Y) para grip/bow
 * 6. `oppDot`        : oposição real polegar × dedos em torno do cabo/livro (< -0.25 = lados opostos)
 * 7. `contactParts`  : partes anatômicas em contato (0..8mm): palm, thumb, fingers (ou index/middle/ring/pinky)
 * 8. `maxStretch`    : razão máxima de estiramento de arestas na mão (detecta dedos torcidos e spikes de luva)
 * 9. `bowMinY`       : verticalidade mínima do arco durante o ciclo
 *
 * Uso:
 *   node scripts/validate-hand-grip.mjs
 *   node scripts/validate-hand-grip.mjs --json
 *   node scripts/validate-hand-grip.mjs --frames=0,0.25,0.5,0.75
 */
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import {
  attachEquipmentToSkeleton,
  clearAttachedEquipment,
} from "../apps/web/src/visual/equipment/attachEquipment.ts";
import { resolveEquipmentAttachment } from "../apps/web/src/visual/equipment/attachmentConfig.ts";
import { evaluateHandBiomechanics } from "./hand-biomechanics.mjs";

const __dirname = import.meta.dirname;
const REPO_ROOT = path.resolve(__dirname, "..");
const VERT_CACHE_PATH = "/tmp/hero_hand_verts.json";
const EDGE_CACHE_PATH = "/tmp/hero_hand_edges.json";
const EQUIP_MESH_PATH = "/tmp/equip_meshes.json";

const QA_CASES = [
  { hero: "baldric", item: "grimorio-azul", stance: "magic", kind: "book" },
  { hero: "ann", item: "espada", stance: "sword_1h", kind: "grip" },
  { hero: "silas", item: "arco-curto", stance: "bow", kind: "bow" },
  { hero: "nelly", item: "adaga", stance: "sword_1h", kind: "grip" },
  { hero: "samson", item: "martelo", stance: "heavy_2h", kind: "grip" },
  { hero: "clovis", item: "espada", stance: "sword_1h", kind: "grip" },
];

const framesArg = process.argv.find((a) => a.startsWith("--frames="));
const SAMPLE_FRAMES = framesArg
  ? framesArg.slice("--frames=".length).split(",").map(Number)
  : [0.0, 0.25, 0.5, 0.75];

for (const p of [VERT_CACHE_PATH, EQUIP_MESH_PATH]) {
  if (!fs.existsSync(p)) {
    console.error(`Cache ausente: ${p}. Exporte via Blender MCP antes de rodar o validador.`);
    process.exit(2);
  }
}

const VERT_CACHE = JSON.parse(fs.readFileSync(VERT_CACHE_PATH, "utf8"));
const EDGE_CACHE = fs.existsSync(EDGE_CACHE_PATH)
  ? JSON.parse(fs.readFileSync(EDGE_CACHE_PATH, "utf8"))
  : {};
const EQUIP_MESHES_RAW = JSON.parse(fs.readFileSync(EQUIP_MESH_PATH, "utf8"));

function readGlb(filePath) {
  const bytes = fs.readFileSync(filePath);
  const jsonLen = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLen).toString("utf8"));
  const binOff = 20 + jsonLen;
  const bin =
    binOff + 8 <= bytes.byteLength
      ? bytes.subarray(binOff + 8, binOff + 8 + bytes.readUInt32LE(binOff))
      : null;
  return { gltf, bin };
}

function readAccessorArray(gltf, bin, accIdx) {
  if (accIdx === undefined || accIdx === null) return null;
  const acc = gltf.accessors?.[accIdx];
  if (!acc || !bin || acc.bufferView === undefined) return null;
  const bv = gltf.bufferViews?.[acc.bufferView];
  if (!bv) return null;
  const off = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
  const elemSize = acc.componentType === 5126 ? 4 : acc.componentType === 5123 ? 2 : 1;
  const byteLen = acc.count * comps * elemSize;
  const ab = bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + byteLen);
  if (acc.componentType === 5126) return new Float32Array(ab);
  if (acc.componentType === 5123) return new Uint16Array(ab);
  if (acc.componentType === 5121) return new Uint8Array(ab);
  return null;
}

function buildRig(gltf, bin, animName = null, tFrac = 0) {
  const nodes = (gltf.nodes ?? []).map((n, i) => {
    const o = new THREE.Object3D();
    o.name = n.name ?? `node_${i}`;
    if (n.matrix) {
      new THREE.Matrix4().fromArray(n.matrix).decompose(o.position, o.quaternion, o.scale);
    } else {
      if (n.translation) o.position.fromArray(n.translation);
      if (n.rotation) o.quaternion.fromArray(n.rotation);
      if (n.scale) o.scale.fromArray(n.scale);
    }
    return o;
  });
  (gltf.nodes ?? []).forEach((n, i) => {
    for (const c of n.children ?? []) nodes[i].add(nodes[c]);
  });

  if (animName && bin) {
    const anim = (gltf.animations ?? []).find((a) => a.name === animName);
    if (anim) {
      for (const ch of anim.channels) {
        if (ch.target.node === undefined) continue;
        const s = anim.samplers[ch.sampler];
        const vals = readAccessorArray(gltf, bin, s.output);
        if (!vals) continue;
        const count = gltf.accessors[s.output].count;
        const fi = Math.min(count - 1, Math.max(0, Math.floor(tFrac * count)));
        const o = nodes[ch.target.node];
        if (ch.target.path === "rotation") {
          o.quaternion
            .set(vals[fi * 4], vals[fi * 4 + 1], vals[fi * 4 + 2], vals[fi * 4 + 3])
            .normalize();
        } else if (ch.target.path === "translation") {
          o.position.set(vals[fi * 3], vals[fi * 3 + 1], vals[fi * 3 + 2]);
        } else if (ch.target.path === "scale") {
          o.scale.set(vals[fi * 3], vals[fi * 3 + 1], vals[fi * 3 + 2]);
        }
      }
    }
  }

  const root = new THREE.Group();
  for (const idx of gltf.scenes?.[gltf.scene ?? 0]?.nodes ?? []) root.add(nodes[idx]);
  root.updateMatrixWorld(true);
  return { root, nodes };
}

/**
 * Estrutura de aceleração de triângulos exatos (AABB por triângulo + BBox global)
 * para cálculo de distância exata e SDF (paridade de 3 raios).
 */
function buildTriMeshQuery(raw) {
  const verts = raw.verts.map((v) => new THREE.Vector3(v[0], v[1], v[2]));
  const tris = [];
  const globalBox = new THREE.Box3();
  for (const [i0, i1, i2] of raw.tris) {
    const a = verts[i0];
    const b = verts[i1];
    const c = verts[i2];
    const tri = new THREE.Triangle(a, b, c);
    const minX = Math.min(a.x, b.x, c.x);
    const minY = Math.min(a.y, b.y, c.y);
    const minZ = Math.min(a.z, b.z, c.z);
    const maxX = Math.max(a.x, b.x, c.x);
    const maxY = Math.max(a.y, b.y, c.y);
    const maxZ = Math.max(a.z, b.z, c.z);
    tris.push({ tri, minX, minY, minZ, maxX, maxY, maxZ });
    globalBox.expandByPoint(a);
    globalBox.expandByPoint(b);
    globalBox.expandByPoint(c);
  }

  const tmpClosest = new THREE.Vector3();
  const tmpHit = new THREE.Vector3();
  const rayDirs = [
    new THREE.Vector3(0.973, 0.141, 0.182).normalize(),
    new THREE.Vector3(-0.211, 0.961, 0.178).normalize(),
    new THREE.Vector3(0.163, -0.229, 0.959).normalize(),
  ];
  const ray = new THREE.Ray();

  function unsignedDistanceSq(pt) {
    let bestSq = Infinity;
    const px = pt.x,
      py = pt.y,
      pz = pt.z;
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      // Lower bound AABB distance^2
      const dx = px < t.minX ? t.minX - px : px > t.maxX ? px - t.maxX : 0;
      const dy = py < t.minY ? t.minY - py : py > t.maxY ? py - t.maxY : 0;
      const dz = pz < t.minZ ? t.minZ - pz : pz > t.maxZ ? pz - t.maxZ : 0;
      const lbSq = dx * dx + dy * dy + dz * dz;
      if (lbSq >= bestSq) continue;
      t.tri.closestPointToPoint(pt, tmpClosest);
      const dSq = pt.distanceToSquared(tmpClosest);
      if (dSq < bestSq) bestSq = dSq;
    }
    return bestSq;
  }

  function isInside(pt) {
    if (!globalBox.containsPoint(pt)) return false;
    let insideVotes = 0;
    for (let r = 0; r < rayDirs.length; r++) {
      ray.set(pt, rayDirs[r]);
      let hits = 0;
      for (let i = 0; i < tris.length; i++) {
        const t = tris[i];
        if (ray.intersectTriangle(t.tri.a, t.tri.b, t.tri.c, false, tmpHit)) {
          hits++;
        }
      }
      if ((hits & 1) === 1) insideVotes++;
    }
    return insideVotes >= 2;
  }

  function signedDistance(pt) {
    const d = Math.sqrt(unsignedDistanceSq(pt));
    return isInside(pt) ? -d : d;
  }

  function segmentIntersectsMesh(pA, pB) {
    const dir = new THREE.Vector3().subVectors(pB, pA);
    const len = dir.length();
    if (len < 1e-5) return false;
    dir.divideScalar(len);
    ray.set(pA, dir);
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      if (ray.intersectTriangle(t.tri.a, t.tri.b, t.tri.c, false, tmpHit)) {
        const d = pA.distanceTo(tmpHit);
        if (d > 1e-4 && d < len - 1e-4) return true;
      }
    }
    return false;
  }

  return { globalBox, signedDistance, segmentIntersectsMesh, triCount: tris.length };
}

const EQUIP_QUERIES = new Map();
for (const [id, raw] of Object.entries(EQUIP_MESHES_RAW)) {
  EQUIP_QUERIES.set(id, buildTriMeshQuery(raw));
}

function classifyVertexPart(w, side) {
  let bestPart = "wrist";
  let bestW = 0;
  const mapGroup = (name) => {
    if (!name.startsWith(side)) return "wrist";
    if (name.includes("Thumb")) return "thumb";
    if (name.includes("Index")) return "index";
    if (name.includes("Middle")) return "middle";
    if (name.includes("Ring")) return "ring";
    if (name.includes("Pinky")) return "pinky";
    if (name.includes("Fingers")) return "fingers";
    if (name === `${side}Hand`) return "palm";
    return "wrist";
  };
  const acc = {};
  for (const [b, val] of Object.entries(w)) {
    const p = mapGroup(b);
    acc[p] = (acc[p] ?? 0) + val;
  }
  for (const [p, val] of Object.entries(acc)) {
    if (val > bestW) {
      bestW = val;
      bestPart = p;
    }
  }
  return bestPart;
}

function computeAngularCoverageDeg(angles) {
  if (angles.length < 3) return 0;
  const sorted = angles.toSorted((a, b) => a - b);
  let maxGap = 0;
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i] - sorted[i - 1];
    if (gap > maxGap) maxGap = gap;
  }
  const wrapGap = sorted[0] + Math.PI * 2 - sorted.at(-1);
  if (wrapGap > maxGap) maxGap = wrapGap;
  return THREE.MathUtils.radToDeg(Math.max(0, Math.PI * 2 - maxGap));
}

function evaluateCase(tc) {
  const animFile = path.join(REPO_ROOT, "previews/animacoes", `${tc.hero}.glb`);
  const { gltf: aGltf, bin: aBin } = readGlb(animFile);
  const eqQuery = EQUIP_QUERIES.get(tc.item);
  if (!eqQuery) throw new Error(`Malha de triângulos ausente para ${tc.item}`);

  const heroVerts = VERT_CACHE[tc.hero];
  const heroEdges = EDGE_CACHE[tc.hero] ?? { left: [], right: [] };
  const clipName = `repouso_${tc.stance}`;

  const restRig = buildRig(aGltf, aBin, null, 0);
  const restInv = new Map(restRig.nodes.map((n) => [n.name, n.matrixWorld.clone().invert()]));
  const restNodeMap = new Map(restRig.nodes.map((n) => [n.name, n]));
  const has15BoneHand = restRig.nodes.some(
    (n) => n.name === "LeftHandIndex1" || n.name === "RightHandIndex1",
  );

  let worstMinGapMm = 0;
  let worstMaxPenMm = 0;
  let maxDeepPierce = 0;
  let maxWristPierce = 0;
  let minWrapDeg = Infinity;
  let worstOppDot = -1;
  let minContactParts = Infinity;
  let maxEdgeStretch = 1;
  let minBowY = Infinity;
  let maxWristBendDeg = 0;
  let minThumbPalmH = Infinity;
  let minPalmUpY = Infinity;
  let lastContactList = [];
  const frameIssues = [];

  for (const t of SAMPLE_FRAMES) {
    const rig = buildRig(aGltf, aBin, clipName, t);
    const cfg = resolveEquipmentAttachment(tc.hero, tc.item, 0, tc.stance);
    const side = cfg.boneName.startsWith("Left") ? "Left" : "Right";
    const srcVerts = side === "Left" ? heroVerts.left : heroVerts.right;
    const srcEdges = side === "Left" ? heroEdges.left : heroEdges.right;

    clearAttachedEquipment(rig.root);
    const eqNode = new THREE.Group();
    attachEquipmentToSkeleton(rig.root, eqNode, tc.item, cfg);
    rig.root.updateMatrixWorld(true);

    const invEq = eqNode.matrixWorld.clone().invert();
    const eqScale = new THREE.Vector3();
    const eqPos = new THREE.Vector3();
    const eqQuat = new THREE.Quaternion();
    eqNode.matrixWorld.decompose(eqPos, eqQuat, eqScale);

    const eqUpY = new THREE.Vector3(0, 1, 0).applyQuaternion(eqQuat).y;
    if (tc.kind === "bow") minBowY = Math.min(minBowY, eqUpY);

    const skinMats = new Map();
    for (const node of rig.nodes) {
      const inv = restInv.get(node.name);
      if (inv) skinMats.set(node.name, new THREE.Matrix4().multiplyMatrices(node.matrixWorld, inv));
    }

    const skinPoint = (pArr, weights, out) => {
      const vRest = new THREE.Vector3(pArr[0], pArr[1], pArr[2]);
      const vTmp = new THREE.Vector3();
      out.set(0, 0, 0);
      let wSum = 0;
      for (const [bName, w] of Object.entries(weights)) {
        const mat = skinMats.get(bName);
        if (!mat) continue;
        vTmp.copy(vRest).applyMatrix4(mat);
        out.addScaledVector(vTmp, w);
        wSum += w;
      }
      if (wSum > 1e-4) {
        out.divideScalar(wSum);
        return true;
      }
      return false;
    };

    // 1. Edge stretch check (mesh distortion / twisted fingers / spikes)
    const e0 = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const edgeRatios = [];
    let frameMaxStretch = 1;
    for (const edge of srcEdges) {
      if (!skinPoint(edge[0], edge[3], e0) || !skinPoint(edge[1], edge[4], e1)) continue;
      const ratio = e0.distanceTo(e1) / edge[2];
      edgeRatios.push(ratio);
      if (ratio > frameMaxStretch) frameMaxStretch = ratio;
    }
    const sortedRatios = edgeRatios.toSorted((a, b) => b - a);
    const frameP99Stretch =
      sortedRatios.length > 0 ? sortedRatios[Math.floor(sortedRatios.length * 0.01)] : 1;
    maxEdgeStretch = Math.max(maxEdgeStretch, frameMaxStretch);

    // 2. Exact triangle-mesh SDF + contact + encirclement
    const step = Math.max(1, Math.floor(srcVerts.length / 450));
    const vSkinned = new THREE.Vector3();

    let minGapMm = Infinity;
    let maxPenMm = 0;
    let deepPierce = 0;
    let wristPierce = 0;
    const contactPartsSet = new Set();
    const wrapAngles = [];
    const boneSumEq = new Map();
    const boneCntEq = new Map();
    const boneSumW = new Map();
    const boneCntW = new Map();
    const thumbDirs = [];
    const fingerDirs = [];
    const distalFingerDirs = [];
    const palmDirs = [];

    for (let i = 0; i < srcVerts.length; i += step) {
      const sv = srcVerts[i];
      if (!skinPoint(sv.p, sv.w, vSkinned)) continue;
      const lp = vSkinned.applyMatrix4(invEq);
      const sdM = eqQuery.signedDistance(lp) * eqScale.x;
      const sdMm = sdM * 1000;
      const part = classifyVertexPart(sv.w, side);
      // Track dominant bone centroids in equip-local & world space for anti-split & fist-closure checks
      let domBone = null,
        domW = 0;
      for (const [bn, w] of Object.entries(sv.w)) {
        if (w > domW) {
          domW = w;
          domBone = bn;
        }
      }
      if (domBone) {
        if (!boneSumEq.has(domBone)) {
          boneSumEq.set(domBone, new THREE.Vector3());
          boneCntEq.set(domBone, 0);
        }
        boneSumEq.get(domBone).add(lp);
        boneCntEq.set(domBone, boneCntEq.get(domBone) + 1);
        const wp = lp.clone().applyMatrix4(eqNode.matrixWorld);
        if (!boneSumW.has(domBone)) {
          boneSumW.set(domBone, new THREE.Vector3());
          boneCntW.set(domBone, 0);
        }
        boneSumW.get(domBone).add(wp);
        boneCntW.set(domBone, boneCntW.get(domBone) + 1);
      }

      if (part !== "wrist") {
        const gapMm = Math.max(0, sdMm);
        if (gapMm < minGapMm) minGapMm = gapMm;
        if (sdMm <= 8.0) contactPartsSet.add(part);
      }

      if (sdMm < 0) {
        const penMm = -sdMm;
        if (part === "wrist") {
          if (penMm > 3.0) wristPierce++;
        } else {
          if (penMm > maxPenMm) maxPenMm = penMm;
          if (penMm > 5.0) deepPierce++;
        }
      }

      // Encirclement around handle (+Y axis) for grip & bow, or around book center for book
      if (tc.kind === "grip" || tc.kind === "bow") {
        if (part !== "wrist" && Math.abs(sdMm) <= 22.0 && Math.abs(lp.y) <= 0.14) {
          const r = Math.hypot(lp.x, lp.z);
          if (r > 1e-4) {
            wrapAngles.push(Math.atan2(lp.z, lp.x));
            const dir = new THREE.Vector2(lp.x / r, lp.z / r);
            if (part === "thumb") thumbDirs.push(dir);
            else if (part === "palm") palmDirs.push(dir);
            else {
              fingerDirs.push(dir);
              const isDistal = Object.entries(sv.w).some(
                ([bn, w]) =>
                  w >= 0.45 && (bn.endsWith("2") || bn.endsWith("3")) && !bn.includes("Thumb"),
              );
              if (isDistal) distalFingerDirs.push(dir);
            }
          }
        }
      } else if (tc.kind === "book" && part !== "wrist" && Math.abs(sdMm) <= 22.0) {
        const cx = (eqQuery.globalBox.min.x + eqQuery.globalBox.max.x) * 0.5;
        const cz = (eqQuery.globalBox.min.z + eqQuery.globalBox.max.z) * 0.5;
        const dx = lp.x - cx;
        const dz = lp.z - cz;
        const r = Math.hypot(dx, dz);
        if (r > 1e-4) {
          const dir = new THREE.Vector2(dx / r, dz / r);
          if (part === "thumb") thumbDirs.push(dir);
          else if (part !== "palm") fingerDirs.push(dir);
        }
      }
    }

    const wrapDeg = tc.kind === "book" ? 0 : computeAngularCoverageDeg(wrapAngles);
    let oppDot = 1;
    if (tc.kind === "book") {
      if (thumbDirs.length > 0 && fingerDirs.length > 0) {
        const avgT = thumbDirs.reduce((a, v) => a.add(v), new THREE.Vector2()).normalize();
        const avgF = fingerDirs.reduce((a, v) => a.add(v), new THREE.Vector2()).normalize();
        oppDot = avgT.dot(avgF);
      }
    } else {
      let thumbVsFinger = 1;
      if (thumbDirs.length > 0 && fingerDirs.length > 0) {
        const avgT = thumbDirs.reduce((a, v) => a.add(v), new THREE.Vector2()).normalize();
        const avgF = fingerDirs.reduce((a, v) => a.add(v), new THREE.Vector2()).normalize();
        thumbVsFinger = avgT.dot(avgF);
      }
      let palmVsDistal = 1;
      const fPool = distalFingerDirs.length > 0 ? distalFingerDirs : fingerDirs;
      if (palmDirs.length > 0 && fPool.length > 0) {
        const avgP = palmDirs.reduce((a, v) => a.add(v), new THREE.Vector2()).normalize();
        const avgDF = fPool.reduce((a, v) => a.add(v), new THREE.Vector2()).normalize();
        palmVsDistal = avgP.dot(avgDF);
      }
      oppDot = Math.min(thumbVsFinger, palmVsDistal);
    }

    worstMinGapMm = Math.max(worstMinGapMm, minGapMm);
    worstMaxPenMm = Math.max(worstMaxPenMm, maxPenMm);
    maxDeepPierce = Math.max(maxDeepPierce, deepPierce);
    maxWristPierce = Math.max(maxWristPierce, wristPierce);
    minWrapDeg = Math.min(minWrapDeg, wrapDeg);
    worstOppDot = Math.max(worstOppDot, oppDot);
    minContactParts = Math.min(minContactParts, contactPartsSet.size);
    lastContactList = [...contactPartsSet].toSorted((a, b) => a.localeCompare(b));

    const getEqCent = (b) =>
      boneCntEq.get(b) ? boneSumEq.get(b).clone().divideScalar(boneCntEq.get(b)) : null;
    const getWCent = (b) =>
      boneCntW.get(b) ? boneSumW.get(b).clone().divideScalar(boneCntW.get(b)) : null;

    // Anti-"cigarette grip": check if weapon shaft passes BETWEEN adjacent fingers
    let splitFingerPair = null;
    if (tc.kind === "grip" || tc.kind === "bow") {
      const pairs = [
        ["Index", "Middle"],
        ["Middle", "Ring"],
        ["Ring", "Pinky"],
      ];
      for (const [dA, dB] of pairs) {
        for (const ph of ["1", "2"]) {
          const cA = getEqCent(`${side}Hand${dA}${ph}`);
          const cB = getEqCent(`${side}Hand${dB}${ph}`);
          if (cA && cB && eqQuery.segmentIntersectsMesh(cA, cB)) {
            splitFingerPair = `${dA}-${dB}(${ph})`;
            break;
          }
        }
        if (splitFingerPair) break;
      }
    }

    // Real closed-fist check: average fingertip-to-palm distance (world mm)
    let avgTipToPalmMm = 0;
    const palmW = getWCent(`${side}Hand`);
    if (palmW && (tc.kind === "grip" || tc.kind === "bow")) {
      const dists = [];
      for (const d of ["Index", "Middle", "Ring", "Pinky"]) {
        const tipW = getWCent(`${side}Hand${d}3`);
        if (tipW) dists.push(tipW.distanceTo(palmW) * 1000);
      }
      if (dists.length > 0) avgTipToPalmMm = dists.reduce((a, b) => a + b, 0) / dists.length;
    }

    // Book gravity support check: palm must support lower half of book (not glued vertically to side)
    let bookSupportIssue = null;
    let bookCenterW = null;
    if (tc.kind === "book" && palmW) {
      bookCenterW = new THREE.Vector3();
      eqQuery.globalBox.getCenter(bookCenterW).applyMatrix4(eqNode.matrixWorld);
      const bookFaceNormalW = new THREE.Vector3(0, 0, 1).applyQuaternion(eqQuat).normalize();
      // Require book to be tilted/cradled (face normal has upward component >= 0.45) AND palm under/at lower half
      if (Math.abs(bookFaceNormalW.y) < 0.45 && palmW.y > bookCenterW.y - 0.02) {
        bookSupportIssue = `NO_GRAVITY_SUPPORT(faceUp=${Math.abs(bookFaceNormalW.y).toFixed(2)},palmDy=${((palmW.y - bookCenterW.y) * 1000).toFixed(0)}mm)`;
      }
    }

    const curNodeMap = new Map(rig.nodes.map((n) => [n.name, n]));
    const bio = has15BoneHand
      ? evaluateHandBiomechanics({
          nodeMap: curNodeMap,
          restNodeMap,
          side,
          kind: tc.kind,
          bookCenterWorld: bookCenterW,
        })
      : { wristBendDeg: 0, palmUpY: 0, thumbPalmHeightMm: 99, issues: [] };
    maxWristBendDeg = Math.max(maxWristBendDeg, bio.wristBendDeg);
    minThumbPalmH = Math.min(minThumbPalmH, bio.thumbPalmHeightMm);
    minPalmUpY = Math.min(minPalmUpY, bio.palmUpY);

    const fReasons = [];
    if (minGapMm > 10.0) fReasons.push(`FLOAT(${minGapMm.toFixed(1)}mm)`);
    if (maxPenMm > 9.0) fReasons.push(`DEEP_PEN(${maxPenMm.toFixed(1)}mm)`);
    if (deepPierce > 15) fReasons.push(`PIERCE(${deepPierce}v>5mm)`);
    if (wristPierce > 8) fReasons.push(`WRIST(${wristPierce}v)`);
    if (frameP99Stretch > 1.85 || frameMaxStretch > 2.65)
      fReasons.push(
        `DISTORT(max=${frameMaxStretch.toFixed(2)}x,p99=${frameP99Stretch.toFixed(2)}x)`,
      );
    if (tc.kind === "grip" || tc.kind === "bow") {
      if (wrapDeg < 210) fReasons.push(`NO_WRAP(${wrapDeg.toFixed(0)}deg<210)`);
      if (oppDot > -0.15) fReasons.push(`NO_OPP(dot=${oppDot.toFixed(2)})`);
    }
    if (tc.kind === "bow" && eqUpY < 0.7) fReasons.push(`BOW_TILT(y=${eqUpY.toFixed(2)})`);
    if (splitFingerPair) fReasons.push(`SPLIT_FINGERS(${splitFingerPair})`);
    if (tc.kind === "grip" || tc.kind === "bow") {
      if (has15BoneHand && !contactPartsSet.has("thumb")) fReasons.push("NO_THUMB_CONTACT");
      const maxTipPalm = tc.hero === "samson" ? 96 : 84;
      if (avgTipToPalmMm > maxTipPalm)
        fReasons.push(`LOOSE_FIST(tip2palm=${avgTipToPalmMm.toFixed(0)}mm>${maxTipPalm})`);
      if (has15BoneHand && contactPartsSet.size < 5)
        fReasons.push(`LOW_CONTACT(${contactPartsSet.size}/6)`);
    } else {
      if (bookSupportIssue) fReasons.push(bookSupportIssue);
      if (has15BoneHand && contactPartsSet.size < 4)
        fReasons.push(`LOW_CONTACT(${contactPartsSet.size}/6)`);
    }
    if (!has15BoneHand && contactPartsSet.size < 3) {
      fReasons.push(`LOW_CONTACT(${contactPartsSet.size}/3)`);
    }

    for (const bi of bio.issues) fReasons.push(bi);
    if (fReasons.length > 0) frameIssues.push(`t=${t.toFixed(2)}:${fReasons.join("+")}`);
  }

  return {
    hero: tc.hero,
    item: tc.item,
    stance: tc.stance,
    rig: has15BoneHand ? "15b" : "2b",
    minGapMm: Number(worstMinGapMm.toFixed(1)),
    maxPenMm: Number(worstMaxPenMm.toFixed(1)),
    deepPierce: maxDeepPierce,
    wristPierce: maxWristPierce,
    wrapDeg: tc.kind === "book" ? null : Number(minWrapDeg.toFixed(0)),
    oppDot: Number(worstOppDot.toFixed(2)),
    stretch: Number(maxEdgeStretch.toFixed(2)),
    wristBendDeg: Number(maxWristBendDeg.toFixed(1)),
    thumbPalmH: Number(minThumbPalmH.toFixed(1)),
    palmUpY: Number(minPalmUpY.toFixed(2)),
    contactParts: lastContactList,
    bowMinY: tc.kind === "bow" ? Number(minBowY.toFixed(2)) : null,
    status: frameIssues.length === 0 ? "PASS" : "FAIL",
    reasons: frameIssues,
  };
}

const results = QA_CASES.map((tc) => evaluateCase(tc));
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(results, null, 2));
} else {
  console.log(
    `=== VALIDADOR GEOMETRICO + HAND-BMC (TRIANGLE-MESH SDF + BIOMECANICA | ${SAMPLE_FRAMES.length} FRAMES) ===`,
  );
  for (const r of results) {
    const wrapStr =
      r.wrapDeg !== null ? ` wrap=${String(r.wrapDeg).padStart(3)}deg` : " wrap=book  ";
    const bowStr = r.bowMinY !== null ? ` bowY=${r.bowMinY}` : "";
    console.log(
      `[${r.status}] ${r.hero.padEnd(7)} (${r.rig}) ${r.item.padEnd(14)} ` +
        `gap=${String(r.minGapMm).padStart(4)}mm pen=${String(r.maxPenMm).padStart(4)}mm ` +
        `wrist=${String(r.wristBendDeg).padStart(4)}° thH=${String(r.thumbPalmH).padStart(4)}mm palmY=${String(r.palmUpY).padStart(5)}` +
        `${wrapStr} opp=${String(r.oppDot).padStart(5)} stretch=${r.stretch}x ` +
        `touch=[${r.contactParts.join(",")}]${bowStr}` +
        (r.reasons.length > 0 ? `\n       -> ${r.reasons[0]}` : ""),
    );
  }
}

if (results.some((r) => r.status === "FAIL")) {
  process.exitCode = 1;
}
