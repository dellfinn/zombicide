#!/usr/bin/env node
/**
 * Solver geométrico "Punho-Primeiro, Arma-Depois" (Fist-Tunnel Socket Solver).
 *
 * A partir dos punhos FECHADOS reais de 15 ossos em `previews/animacoes/*.glb`,
 * calcula o centro e o eixo exato do túnel formado entre a palma e os 4 dedos
 * (e para o grimório do Baldric, apoia a capa inferior diretamente sobre a palma/dedos
 * com suporte real contra gravidade), otimizando `positionOffset` e `rotationOffset`
 * em coordenadas locais de `RightHand`/`LeftHand` para zerar `SPLIT_FINGERS` e
 * maximizar contato real (5/6–6/6 partes) com penetração mínima e orientação válida.
 */
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import {
  attachEquipmentToSkeleton,
  clearAttachedEquipment,
} from "../apps/web/src/visual/equipment/attachEquipment.ts";
import { resolveEquipmentAttachment } from "../apps/web/src/visual/equipment/attachmentConfig.ts";

const fmt = (a) => `[${a.map((v) => Number(v.toFixed(4))).join(", ")}]`;

const __dirname = import.meta.dirname;
const REPO_ROOT = path.resolve(__dirname, "..");
const VERT_CACHE = JSON.parse(fs.readFileSync("/tmp/hero_hand_verts.json", "utf8"));
const EQUIP_MESHES_RAW = JSON.parse(fs.readFileSync("/tmp/equip_meshes.json", "utf8"));

function readGlb(filePath) {
  const bytes = fs.readFileSync(filePath);
  const jsonLen = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLen).toString("utf8"));
  const binOff = 20 + jsonLen;
  const bin = bytes.subarray(binOff + 8, binOff + 8 + bytes.readUInt32LE(binOff));
  return { gltf, bin };
}

function readAcc(gltf, bin, idx) {
  const acc = gltf.accessors[idx];
  const bv = gltf.bufferViews[acc.bufferView];
  const off = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
  return new Float32Array(
    bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + acc.count * comps * 4),
  );
}

function buildRig(gltf, bin, animName = null, tFrac = 0) {
  const nodes = (gltf.nodes ?? []).map((n, i) => {
    const o = new THREE.Object3D();
    o.name = n.name ?? `n${i}`;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  (gltf.nodes ?? []).forEach((n, i) => {
    for (const c of n.children ?? []) nodes[i].add(nodes[c]);
  });
  if (animName) {
    const anim = gltf.animations.find((a) => a.name === animName);
    for (const ch of anim.channels) {
      const s = anim.samplers[ch.sampler];
      const vals = readAcc(gltf, bin, s.output);
      const count = gltf.accessors[s.output].count;
      const fi = Math.min(count - 1, Math.max(0, Math.floor(tFrac * count)));
      const o = nodes[ch.target.node];
      if (ch.target.path === "rotation")
        o.quaternion
          .set(vals[fi * 4], vals[fi * 4 + 1], vals[fi * 4 + 2], vals[fi * 4 + 3])
          .normalize();
      else if (ch.target.path === "translation")
        o.position.set(vals[fi * 3], vals[fi * 3 + 1], vals[fi * 3 + 2]);
    }
  }
  const root = new THREE.Group();
  for (const idx of gltf.scenes[0].nodes) root.add(nodes[idx]);
  root.updateMatrixWorld(true);
  return { root, nodes };
}

function buildTriQuery(raw) {
  const vs = raw.verts.map((v) => new THREE.Vector3(...v));
  const tris = [];
  const box = new THREE.Box3();
  for (const [i0, i1, i2] of raw.tris) {
    const a = vs[i0],
      b = vs[i1],
      c = vs[i2];
    tris.push({
      tri: new THREE.Triangle(a, b, c),
      minX: Math.min(a.x, b.x, c.x),
      minY: Math.min(a.y, b.y, c.y),
      minZ: Math.min(a.z, b.z, c.z),
      maxX: Math.max(a.x, b.x, c.x),
      maxY: Math.max(a.y, b.y, c.y),
      maxZ: Math.max(a.z, b.z, c.z),
    });
    box.expandByPoint(a);
    box.expandByPoint(b);
    box.expandByPoint(c);
  }
  const tmp = new THREE.Vector3(),
    hit = new THREE.Vector3(),
    ray = new THREE.Ray();
  const dirs = [
    new THREE.Vector3(0.973, 0.141, 0.182).normalize(),
    new THREE.Vector3(-0.211, 0.961, 0.178).normalize(),
    new THREE.Vector3(0.163, -0.229, 0.959).normalize(),
  ];
  function sd(pt) {
    let best = Infinity;
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      const dx = pt.x < t.minX ? t.minX - pt.x : pt.x > t.maxX ? pt.x - t.maxX : 0;
      const dy = pt.y < t.minY ? t.minY - pt.y : pt.y > t.maxY ? pt.y - t.maxY : 0;
      const dz = pt.z < t.minZ ? t.minZ - pt.z : pt.z > t.maxZ ? pt.z - t.maxZ : 0;
      if (dx * dx + dy * dy + dz * dz >= best) continue;
      t.tri.closestPointToPoint(pt, tmp);
      const d = pt.distanceToSquared(tmp);
      if (d < best) best = d;
    }
    let votes = 0;
    if (box.containsPoint(pt)) {
      for (const dir of dirs) {
        ray.set(pt, dir);
        let h = 0;
        for (let i = 0; i < tris.length; i++) {
          const t = tris[i];
          if (ray.intersectTriangle(t.tri.a, t.tri.b, t.tri.c, false, hit)) h++;
        }
        if (h & 1) votes++;
      }
    }
    return (votes >= 2 ? -1 : 1) * Math.sqrt(best);
  }
  function segHits(pA, pB) {
    const dir = new THREE.Vector3().subVectors(pB, pA);
    const len = dir.length();
    if (len < 1e-5) return false;
    dir.divideScalar(len);
    ray.set(pA, dir);
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      if (ray.intersectTriangle(t.tri.a, t.tri.b, t.tri.c, false, hit)) {
        const d = pA.distanceTo(hit);
        if (d > 1e-4 && d < len - 1e-4) return true;
      }
    }
    return false;
  }
  return { box, sd, segHits };
}

const CASES = [
  { hero: "ann", item: "espada", stance: "sword_1h", kind: "grip" },
  { hero: "clovis", item: "espada", stance: "sword_1h", kind: "grip" },
  { hero: "nelly", item: "adaga", stance: "sword_1h", kind: "grip" },
  { hero: "samson", item: "martelo", stance: "heavy_2h", kind: "grip" },
  { hero: "silas", item: "arco-curto", stance: "bow", kind: "bow" },
  { hero: "baldric", item: "grimorio-azul", stance: "magic", kind: "book" },
];

for (const tc of CASES) {
  const { gltf, bin } = readGlb(path.join(REPO_ROOT, "previews/animacoes", `${tc.hero}.glb`));
  const rest = buildRig(gltf, bin, null, 0);
  const restInv = new Map(rest.nodes.map((n) => [n.name, n.matrixWorld.clone().invert()]));
  const rig = buildRig(gltf, bin, `repouso_${tc.stance}`, 0);
  const baseCfg = resolveEquipmentAttachment(tc.hero, tc.item, 0, tc.stance);
  const side = baseCfg.boneName.startsWith("Left") ? "Left" : "Right";
  const handNode = rig.nodes.find((n) => n.name === `${side}Hand`);
  const invHand = handNode.matrixWorld.clone().invert();
  const handScale = new THREE.Vector3();
  handNode.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), handScale);

  const skinMats = new Map();
  for (const n of rig.nodes) {
    const inv = restInv.get(n.name);
    if (inv) skinMats.set(n.name, new THREE.Matrix4().multiplyMatrices(n.matrixWorld, inv));
  }

  const srcVerts = side === "Left" ? VERT_CACHE[tc.hero].left : VERT_CACHE[tc.hero].right;
  const step = Math.max(1, Math.floor(srcVerts.length / 260));
  const samples = [];
  const boneSumW = new Map();
  const boneCntW = new Map();
  for (let i = 0; i < srcVerts.length; i += step) {
    const sv = srcVerts[i];
    const wp = new THREE.Vector3(),
      vr = new THREE.Vector3(...sv.p),
      vt = new THREE.Vector3();
    let ws = 0;
    for (const [b, val] of Object.entries(sv.w)) {
      const m = skinMats.get(b);
      if (!m) continue;
      vt.copy(vr).applyMatrix4(m);
      wp.addScaledVector(vt, val);
      ws += val;
    }
    if (ws < 1e-4) continue;
    wp.divideScalar(ws);
    const domBone = Object.entries(sv.w).toSorted((a, b) => b[1] - a[1])[0][0];
    const part = domBone.includes("Thumb")
      ? "thumb"
      : domBone.includes("Index")
        ? "index"
        : domBone.includes("Middle")
          ? "middle"
          : domBone.includes("Ring")
            ? "ring"
            : domBone.includes("Pinky")
              ? "pinky"
              : domBone === `${side}Hand`
                ? "palm"
                : "wrist";
    samples.push({ wp, part, domBone });
    if (!boneSumW.has(domBone)) {
      boneSumW.set(domBone, new THREE.Vector3());
      boneCntW.set(domBone, 0);
    }
    boneSumW.get(domBone).add(wp);
    boneCntW.set(domBone, boneCntW.get(domBone) + 1);
  }
  const centW = (b) =>
    boneCntW.get(b) ? boneSumW.get(b).clone().divideScalar(boneCntW.get(b)) : null;

  const eqQuery = buildTriQuery(EQUIP_MESHES_RAW[tc.item]);
  const palmW = centW(`${side}Hand`);
  const idx1W = centW(`${side}HandIndex1`);
  const pnk1W = centW(`${side}HandPinky1`);
  const mid2W = centW(`${side}HandMiddle2`);
  const rng2W = centW(`${side}HandRing2`);

  const evalParams = (pos, rot) => {
    const cfg = { ...baseCfg, positionOffset: pos, rotationOffset: rot };
    clearAttachedEquipment(rig.root);
    const eqNode = new THREE.Group();
    attachEquipmentToSkeleton(rig.root, eqNode, tc.item, cfg);
    rig.root.updateMatrixWorld(true);
    const invEq = eqNode.matrixWorld.clone().invert();
    const eqScale = new THREE.Vector3(),
      eqQuat = new THREE.Quaternion();
    eqNode.matrixWorld.decompose(new THREE.Vector3(), eqQuat, eqScale);

    let minGap = Infinity,
      maxPen = 0,
      deep = 0,
      wristPen = 0;
    const touch = new Set();
    const partMinD = {
      palm: Infinity,
      thumb: Infinity,
      index: Infinity,
      middle: Infinity,
      ring: Infinity,
      pinky: Infinity,
    };
    for (const s of samples) {
      const lp = s.wp.clone().applyMatrix4(invEq);
      const sdMm = eqQuery.sd(lp) * eqScale.x * 1000;
      if (s.part === "wrist") {
        if (sdMm < -3) wristPen++;
        continue;
      }
      if (sdMm >= 0 && sdMm < minGap) minGap = sdMm;
      if (sdMm < 0) {
        if (-sdMm > maxPen) maxPen = -sdMm;
        if (-sdMm > 5) deep++;
      }
      if (sdMm <= 8) touch.add(s.part);
      if (Math.abs(sdMm) < partMinD[s.part]) partMinD[s.part] = Math.abs(sdMm);
    }

    let splitCount = 0;
    if (tc.kind === "grip" || tc.kind === "bow") {
      for (const [dA, dB] of [
        ["Index", "Middle"],
        ["Middle", "Ring"],
        ["Ring", "Pinky"],
      ]) {
        for (const ph of ["1", "2"]) {
          const cA = centW(`${side}Hand${dA}${ph}`)?.clone().applyMatrix4(invEq);
          const cB = centW(`${side}Hand${dB}${ph}`)?.clone().applyMatrix4(invEq);
          if (cA && cB && eqQuery.segHits(cA, cB)) splitCount++;
        }
      }
    }

    let bowPen = 0;
    const eqUpW = new THREE.Vector3(0, 1, 0).applyQuaternion(eqQuat).normalize();
    const posLen = Math.hypot(pos[0], pos[1], pos[2]);
    if (tc.kind === "bow") {
      if (eqUpW.y < 0.96) bowPen += (0.96 - eqUpW.y) * 500;
      const strDirW = new THREE.Vector3(-1, 0, 0).applyQuaternion(eqQuat).normalize();
      if (strDirW.z > -0.45) bowPen += (strDirW.z + 0.45) * 180;
      if (posLen > 0.078) bowPen += (posLen - 0.078) * 1200;
    } else if (tc.kind === "grip") {
      if (eqUpW.y < 0.62) bowPen += (0.62 - eqUpW.y) * 450;
      if (eqUpW.z < 0.58) bowPen += (0.58 - eqUpW.z) * 450;
      if (posLen > 0.078) bowPen += (posLen - 0.078) * 1200;
    }
    let bookPen = 0;
    if (tc.kind === "book") {
      const faceUp = Math.abs(new THREE.Vector3(0, 0, 1).applyQuaternion(eqQuat).y);
      if (faceUp < 0.55) bookPen += (0.55 - faceUp) * 280;
      const bcW = new THREE.Vector3();
      eqQuery.box.getCenter(bcW).applyMatrix4(eqNode.matrixWorld);
      if (palmW.y > bcW.y - 0.025) bookPen += (palmW.y - (bcW.y - 0.025)) * 500;
    }

    const avgPartGap = Object.values(partMinD).reduce((a, b) => a + Math.min(b, 50), 0) / 6;
    const score =
      splitCount * 600 +
      wristPen * 40 +
      Math.max(0, maxPen - 6.0) * 35 +
      deep * 6 +
      (minGap > 2 ? minGap * 10 : 0) +
      (6 - touch.size) * 30 +
      (!touch.has("thumb") && tc.kind !== "book" ? 60 : 0) +
      avgPartGap * 1.5 +
      bowPen +
      bookPen;

    return {
      score,
      maxPen,
      deep,
      splitCount,
      touch: [...touch].toSorted((a, b) => a.localeCompare(b)),
      minGap,
      eqUpW,
      posLen,
    };
  };

  // Build candidate starting poses
  const seeds = [];
  if (tc.kind === "grip" || tc.kind === "bow") {
    const gripAxisW = new THREE.Vector3().subVectors(idx1W, pnk1W).normalize();
    if (tc.kind === "bow" && gripAxisW.y < 0) gripAxisW.negate();
    const curY = new THREE.Vector3(0, 1, 0)
      .applyEuler(new THREE.Euler(...baseCfg.rotationOffset))
      .applyQuaternion(handNode.getWorldQuaternion(new THREE.Quaternion()))
      .normalize();
    if (tc.kind === "grip" && gripAxisW.dot(curY) < 0) gripAxisW.negate();

    const toFingersW = new THREE.Vector3().subVectors(mid2W, palmW).normalize();
    const xAxisW = new THREE.Vector3().crossVectors(gripAxisW, toFingersW).normalize();
    const zAxisW = new THREE.Vector3().crossVectors(xAxisW, gripAxisW).normalize();
    const worldMat = new THREE.Matrix4().makeBasis(xAxisW, gripAxisW, zAxisW);
    const worldQ = new THREE.Quaternion().setFromRotationMatrix(worldMat);
    const handQ = handNode.getWorldQuaternion(new THREE.Quaternion());
    const localQ = handQ.clone().invert().multiply(worldQ);
    const baseRot = new THREE.Euler().setFromQuaternion(localQ);

    const shifts = tc.item === "adaga" ? [-0.03, -0.015, 0, 0.015] : [0.0, 0.008, -0.012];
    for (const sh of shifts) {
      const tunnelW = new THREE.Vector3()
        .addVectors(palmW, mid2W)
        .multiplyScalar(0.5)
        .addScaledVector(gripAxisW, sh);
      const pH = tunnelW.clone().applyMatrix4(invHand).multiplyScalar(handScale.x);
      seeds.push({ pos: [pH.x, pH.y, pH.z], rot: [baseRot.x, baseRot.y, baseRot.z] });
    }
  } else {
    // Book (Baldric): test multiple natural cradling tilts on top of palm + fingers
    const fingerDirW = new THREE.Vector3().subVectors(mid2W, palmW).normalize();
    const cradleCenterW = new THREE.Vector3().addVectors(palmW, mid2W).add(rng2W).divideScalar(3);
    const bookBoxCenterL = new THREE.Vector3();
    eqQuery.box.getCenter(bookBoxCenterL).multiplyScalar(baseCfg.scale);
    const bookBoxSizeL = new THREE.Vector3();
    eqQuery.box.getSize(bookBoxSizeL).multiplyScalar(baseCfg.scale);
    const halfThick = bookBoxSizeL.z * 0.5;

    for (const [nx, ny, nz] of [
      [0.2, 0.94, 0.25],
      [0.0, 0.96, 0.28],
      [-0.25, 0.92, 0.28],
      [0.35, 0.85, 0.35],
    ]) {
      const bookNormalW = new THREE.Vector3(nx, ny, nz).normalize();
      const xAxisW = new THREE.Vector3().crossVectors(fingerDirW, bookNormalW).normalize();
      const yAxisW = new THREE.Vector3().crossVectors(bookNormalW, xAxisW).normalize();
      const worldMat = new THREE.Matrix4().makeBasis(xAxisW, yAxisW, bookNormalW);
      const worldQ = new THREE.Quaternion().setFromRotationMatrix(worldMat);
      const handQ = handNode.getWorldQuaternion(new THREE.Quaternion());
      const localQ = handQ.clone().invert().multiply(worldQ);
      const r = new THREE.Euler().setFromQuaternion(localQ);
      const desiredCenterW = cradleCenterW.clone().addScaledVector(bookNormalW, halfThick - 0.005);
      const originW = desiredCenterW.clone().sub(bookBoxCenterL.clone().applyQuaternion(worldQ));
      const pH = originW.clone().applyMatrix4(invHand).multiplyScalar(handScale.x);
      seeds.push({ pos: [pH.x, pH.y, pH.z], rot: [r.x, r.y, r.z] });
    }
  }

  let bestPos = seeds[0].pos,
    bestRot = seeds[0].rot,
    bestEval = evalParams(bestPos, bestRot);
  for (const seed of seeds) {
    let curPos = [...seed.pos],
      curRot = [...seed.rot],
      curEval = evalParams(curPos, curRot);
    for (const [pStep, rStep] of [
      [0.015, 0.22],
      [0.006, 0.09],
      [0.002, 0.04],
    ]) {
      let improved = true,
        iter = 0;
      while (improved && iter < 20) {
        improved = false;
        iter++;
        for (let d = 0; d < 3; d++) {
          for (const sgn of [-1, 1]) {
            const np = [...curPos];
            np[d] += sgn * pStep;
            const ev = evalParams(np, curRot);
            if (ev.score < curEval.score - 0.1) {
              curPos = np;
              curEval = ev;
              improved = true;
            }
          }
        }
        for (let d = 0; d < 3; d++) {
          for (const sgn of [-1, 1]) {
            const nr = [...curRot];
            nr[d] += sgn * rStep;
            const ev = evalParams(curPos, nr);
            if (ev.score < curEval.score - 0.1) {
              curRot = nr;
              curEval = ev;
              improved = true;
            }
          }
        }
      }
    }
    if (curEval.score < bestEval.score) {
      bestPos = curPos;
      bestRot = curRot;
      bestEval = curEval;
    }
  }

  const u = bestEval.eqUpW;
  console.log(
    `${tc.hero.padEnd(7)} ${tc.item.padEnd(14)} split=${bestEval.splitCount} pen=${bestEval.maxPen.toFixed(1)}mm deep=${bestEval.deep}v ` +
      `up=(${u.x.toFixed(2)},${u.y.toFixed(2)},${u.z.toFixed(2)}) |p|=${bestEval.posLen.toFixed(3)} ` +
      `touch=[${bestEval.touch.join(",")}] pos=${fmt(bestPos)} rot=${fmt(bestRot)}`,
  );
}
