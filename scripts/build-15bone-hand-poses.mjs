#!/usr/bin/env node
/**
 * Injeta a hierarquia completa de 15 ossos por mão (30 ossos/herói), alinha
 * anatomicamente antebraço/punho sem quebrar o pulso (`WRIST_KINK <= 22°–30°`),
 * supina o antebraço esquerdo em `magic` para apoiar o grimório na palma virada
 * para cima e aplica poses biomecânicas (Hand-BMC) com oposição real do polegar
 * em todos os `previews/animacoes/{hero}.glb`.
 */
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";

const __dirname = import.meta.dirname;
const REPO_ROOT = path.resolve(__dirname, "..");
const DEFS_PATH = "/tmp/hero_15bone_defs.json";
const HEROES = ["baldric", "ann", "silas", "nelly", "samson", "clovis"];
const DIGITS = ["Index", "Middle", "Ring", "Pinky", "Thumb"];

if (!fs.existsSync(DEFS_PATH)) {
  console.error(`Definições de 15 ossos não encontradas em ${DEFS_PATH}.`);
  process.exit(1);
}
const ALL_DEFS = JSON.parse(fs.readFileSync(DEFS_PATH, "utf8"));

/**
 * Poses anatômicas por dedo:
 * - Index/Middle/Ring/Pinky: [mcpDeg, pipDeg, dipDeg] em torno de +X local (flexão palmar pura).
 * - Thumb: { oppUlnar, liftPalm, mcpFlexDeg, ipFlexDeg } calculados no referencial anatômico da mão
 *   (evita polegar mergulhando para dentro da palma ou sofrendo hiperadução impossível).
 */
const HAND_POSES = {
  relaxed: {
    Index: [12, 18, 10],
    Middle: [16, 22, 12],
    Ring: [20, 26, 14],
    Pinky: [24, 30, 16],
    Thumb: { oppUlnar: 0.15, liftPalm: 0.05, mcpFlexDeg: 10, ipFlexDeg: 8 },
  },
  grip_thin: {
    // Punho fechado anatômico envolvendo empunhadura de espada/adaga + polegar em oposição sobre o indicador
    Index: [47, 60, 42],
    Middle: [51, 64, 42],
    Ring: [53, 64, 42],
    Pinky: [55, 62, 40],
    Thumb: { oppUlnar: 0.62, liftPalm: 0.18, mcpFlexDeg: 24, ipFlexDeg: 16 },
  },
  grip_thick: {
    // Punho fechado anatômico em manopla grossa envolvendo cabo de martelo/arma 2M
    Index: [34, 44, 28],
    Middle: [38, 48, 30],
    Ring: [40, 48, 30],
    Pinky: [42, 46, 28],
    Thumb: { oppUlnar: 0.56, liftPalm: 0.22, mcpFlexDeg: 20, ipFlexDeg: 14 },
  },
  grip_bow: {
    // Punho fechado envolvendo empunhadura de couro do arco com polegar apoiado por fora/frente
    Index: [42, 54, 34],
    Middle: [46, 58, 36],
    Ring: [48, 58, 36],
    Pinky: [50, 56, 34],
    Thumb: { oppUlnar: 0.58, liftPalm: 0.2, mcpFlexDeg: 22, ipFlexDeg: 14 },
  },
  grip_crossbow: {
    Index: [44, 58, 34],
    Middle: [68, 84, 52],
    Ring: [70, 86, 54],
    Pinky: [72, 84, 50],
    Thumb: { oppUlnar: 0.6, liftPalm: 0.18, mcpFlexDeg: 24, ipFlexDeg: 16 },
  },
  grip_book: {
    // Mão supinada bem aberta em bandeja/berço: palma + 4 dedos + polegar abduzido apoiando o grimório por baixo
    Index: [4, 8, 6],
    Middle: [6, 10, 6],
    Ring: [8, 12, 8],
    Pinky: [10, 14, 8],
    Thumb: { oppUlnar: -0.15, liftPalm: -0.42, mcpFlexDeg: 8, ipFlexDeg: 6 },
  },
};

/**
 * Alvos anatômicos de postura de antebraço+punho por stance:
 * - `mode: 'tunnel'`: alinha o túnel do punho (`Index1 - Pinky1`) ao eixo natural da arma,
 *   distribuindo 85% em `LowerArm` e 15% em `Hand` para manter o punho reto (`WRIST_KINK <= 22°–30°`).
 * - `mode: 'supinate_palm_up'`: supina `LeftLowerArm` (75%) + `LeftHand` (25%) em torno do eixo
 *   longitudinal do antebraço para virar a palma para cima (`palmNormal.y >= 0.85`).
 */
const STANCE_ARM_TARGETS = {
  sword_1h: {
    mode: "tunnel",
    side: "Right",
    target: new THREE.Vector3(0.22, 0.72, 0.66).normalize(),
    faShare: 0.85,
  },
  heavy_2h: {
    mode: "tunnel",
    side: "Right",
    target: new THREE.Vector3(0.22, 0.74, 0.64).normalize(),
    faShare: 0.85,
  },
  bow: {
    mode: "tunnel",
    side: "Left",
    target: new THREE.Vector3(0.0, 0.99, 0.14).normalize(),
    faShare: 0.9,
  },
  magic: {
    mode: "supinate_palm_up",
    side: "Left",
    targetUp: new THREE.Vector3(0.0, 1.0, 0.15).normalize(),
    faShare: 0.75,
  },
};

function getStanceKey(clipName) {
  for (const key of ["sword_1h", "sword_shield", "heavy_2h", "bow", "crossbow", "magic"]) {
    if (clipName.endsWith(`_${key}`)) return key;
  }
  return null;
}

function getStanceHandPoses(clipName) {
  if (clipName.endsWith("_sword_1h"))
    return { Right: HAND_POSES.grip_thin, Left: HAND_POSES.relaxed };
  if (clipName.endsWith("_sword_shield"))
    return { Right: HAND_POSES.grip_thin, Left: HAND_POSES.grip_thin };
  if (clipName.endsWith("_heavy_2h"))
    return { Right: HAND_POSES.grip_thick, Left: HAND_POSES.grip_thick };
  if (clipName.endsWith("_bow")) return { Right: HAND_POSES.grip_thin, Left: HAND_POSES.grip_bow };
  if (clipName.endsWith("_crossbow"))
    return { Right: HAND_POSES.grip_crossbow, Left: HAND_POSES.grip_thick };
  if (clipName.endsWith("_magic")) return { Right: HAND_POSES.relaxed, Left: HAND_POSES.grip_book };
  return { Right: HAND_POSES.relaxed, Left: HAND_POSES.relaxed };
}

function readGlb(filePath) {
  const bytes = fs.readFileSync(filePath);
  const jLen = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jLen).toString("utf8"));
  const binOff = 20 + jLen;
  const binLen = bytes.readUInt32LE(binOff);
  const bin = Buffer.from(bytes.subarray(binOff + 8, binOff + 8 + binLen));
  return { gltf, bin };
}

function readFloatAccessor(gltf, bin, accIdx) {
  const acc = gltf.accessors[accIdx];
  const bv = gltf.bufferViews[acc.bufferView];
  const off = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
  return new Float32Array(
    bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + acc.count * comps * 4),
  );
}

function writeGlb(filePath, gltf, bin) {
  const binPad = (4 - (bin.length % 4)) % 4;
  const paddedBin = binPad ? Buffer.concat([bin, Buffer.alloc(binPad)]) : bin;
  gltf.buffers[0].byteLength = paddedBin.length;

  let jsonBuf = Buffer.from(JSON.stringify(gltf), "utf8");
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);

  const totalLen = 12 + 8 + jsonBuf.length + 8 + paddedBin.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jHeader = Buffer.alloc(8);
  jHeader.writeUInt32LE(jsonBuf.length, 0);
  jHeader.writeUInt32LE(0x4e4f534a, 4);

  const bHeader = Buffer.alloc(8);
  bHeader.writeUInt32LE(paddedBin.length, 0);
  bHeader.writeUInt32LE(0x004e4942, 4);

  fs.writeFileSync(filePath, Buffer.concat([header, jHeader, jsonBuf, bHeader, paddedBin]));
}

function appendFloatAccessor(gltf, binChunks, curBinOffset, floatArr, type) {
  const buf = Buffer.alloc(floatArr.length * 4);
  for (let i = 0; i < floatArr.length; i++) buf.writeFloatLE(floatArr[i], i * 4);
  const bvIdx = gltf.bufferViews.length;
  gltf.bufferViews.push({
    buffer: 0,
    byteOffset: curBinOffset,
    byteLength: buf.length,
  });
  const comps = type === "SCALAR" ? 1 : type === "VEC3" ? 3 : 4;
  const acc = {
    bufferView: bvIdx,
    componentType: 5126,
    count: floatArr.length / comps,
    type,
  };
  if (type === "SCALAR") {
    acc.min = [Math.min(...floatArr)];
    acc.max = [Math.max(...floatArr)];
  }
  const accIdx = gltf.accessors.length;
  gltf.accessors.push(acc);
  binChunks.push(buf);
  return { accIdx, nextOffset: curBinOffset + buf.length };
}

function buildRig(gltf, bin, anim = null, tFrac = 0) {
  const nodes = gltf.nodes.map((n, i) => {
    const o = new THREE.Object3D();
    o.name = n.name ?? `n${i}`;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  gltf.nodes.forEach((n, i) => {
    for (const c of n.children ?? []) nodes[i].add(nodes[c]);
  });
  if (anim) {
    for (const ch of anim.channels) {
      if (ch.target.node === undefined) continue;
      const s = anim.samplers[ch.sampler];
      const vals = readFloatAccessor(gltf, bin, s.output);
      const o = nodes[ch.target.node];
      const count = gltf.accessors[s.output].count;
      const fi = Math.min(count - 1, Math.max(0, Math.floor(tFrac * count)));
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

/**
 * Calcula quaternions anatômicos reais para Thumb1 (CMC), Thumb2 (MCP) e Thumb3 (IP)
 * diretamente no referencial palmar da mão em repouso, garantindo:
 *  - oposição genuína em direção à frente do indicador/médio (+ulnar mantendo +palmNormal alto)
 *  - zero mergulho para trás do plano da palma (sem autocolisão)
 *  - dobradiça 1-DoF limpa em Thumb3 (zero torção lateral)
 */
function computeAnatomicalThumbQuats(restNodeMap, defs, side, thumbSpec) {
  const wp = (name) => restNodeMap.get(name).getWorldPosition(new THREE.Vector3());
  const wq = (name) => restNodeMap.get(name).getWorldQuaternion(new THREE.Quaternion());

  const h = wp(`${side}Hand`);
  const idx1 = wp(`${side}HandIndex1`);
  const pnk1 = wp(`${side}HandPinky1`);
  const t1 = wp(`${side}HandThumb1`);
  const t2 = wp(`${side}HandThumb2`);
  const t3 = wp(`${side}HandThumb3`);

  const vI = new THREE.Vector3().subVectors(idx1, h);
  const vP = new THREE.Vector3().subVectors(pnk1, h);
  const palmN = new THREE.Vector3()
    .crossVectors(side === "Left" ? vP : vI, side === "Left" ? vI : vP)
    .normalize();
  const ulnar = new THREE.Vector3().subVectors(pnk1, idx1).normalize();

  // 1. Thumb1 (CMC): gira o metacarpo do polegar em oposição (+ulnar, mantendo +palmN alto)
  const t1Dir = new THREE.Vector3().subVectors(t2, t1).normalize();
  const t1Target = t1Dir
    .clone()
    .addScaledVector(ulnar, thumbSpec.oppUlnar)
    .addScaledVector(palmN, thumbSpec.liftPalm)
    .normalize();
  const t1WorldDelta = new THREE.Quaternion().setFromUnitVectors(t1Dir, t1Target);
  const t1RestWorldQ = wq(`${side}HandThumb1`);
  const t1LocalDelta = t1RestWorldQ.clone().invert().multiply(t1WorldDelta).multiply(t1RestWorldQ);
  const t1RestLocalQ = new THREE.Quaternion().fromArray(defs[`${side}HandThumb1`].rotation);
  const q1 = t1RestLocalQ.clone().multiply(t1LocalDelta).normalize();

  // 2. Thumb2 (MCP): após Thumb1 girar por t1WorldDelta, flexiona suavemente em direção a +ulnar (abraçando o cabo por fora)
  const t2DirAfterT1 = new THREE.Vector3()
    .subVectors(t3, t2)
    .normalize()
    .applyQuaternion(t1WorldDelta);
  const mcpFlexAxisWorld = new THREE.Vector3().crossVectors(t2DirAfterT1, ulnar).normalize();
  const t2WorldDelta = new THREE.Quaternion().setFromAxisAngle(
    mcpFlexAxisWorld,
    THREE.MathUtils.degToRad(thumbSpec.mcpFlexDeg),
  );
  const t2WorldAfterT1 = t1WorldDelta.clone().multiply(wq(`${side}HandThumb2`));
  const t2LocalDelta = t2WorldAfterT1
    .clone()
    .invert()
    .multiply(t2WorldDelta)
    .multiply(t2WorldAfterT1);
  const t2RestLocalQ = new THREE.Quaternion().fromArray(defs[`${side}HandThumb2`].rotation);
  const q2 = t2RestLocalQ.clone().multiply(t2LocalDelta).normalize();

  // 3. Thumb3 (IP): dobradiça 1-DoF pura em torno de +X local (respeita Hand-BMC ip.maxLateral = 0°)
  // Confere qual sinal de +X dobra em direção a +ulnar (oposição) e não para fora
  const t3WorldAfterT2 = t2WorldDelta
    .clone()
    .multiply(t1WorldDelta)
    .multiply(wq(`${side}HandThumb3`));
  const t3XWorld = new THREE.Vector3(1, 0, 0).applyQuaternion(t3WorldAfterT2);
  const t3YWorld = new THREE.Vector3(0, 1, 0).applyQuaternion(t3WorldAfterT2);
  const moveDirPlus = new THREE.Vector3().crossVectors(t3XWorld, t3YWorld);
  const sign = moveDirPlus.dot(ulnar) >= 0 ? 1 : -1;
  const t3RestLocalQ = new THREE.Quaternion().fromArray(defs[`${side}HandThumb3`].rotation);
  const q3 = t3RestLocalQ
    .clone()
    .multiply(
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(1, 0, 0),
        sign * THREE.MathUtils.degToRad(thumbSpec.ipFlexDeg),
      ),
    )
    .normalize();

  return [q1, q2, q3];
}

const OLD_BONE_NAMES = new Set(["LeftFingers", "LeftThumb", "RightFingers", "RightThumb"]);

for (const hero of HEROES) {
  const animPath = path.join(REPO_ROOT, "previews/animacoes", `${hero}.glb`);
  const { gltf, bin } = readGlb(animPath);
  const defs = ALL_DEFS[hero];

  const nodeIdxByName = new Map();
  gltf.nodes.forEach((n, i) => {
    if (n.name) nodeIdxByName.set(n.name, i);
  });

  const orderedBones = [];
  for (const side of ["Left", "Right"]) {
    for (const digit of DIGITS) {
      for (const pi of [1, 2, 3]) {
        orderedBones.push(`${side}Hand${digit}${pi}`);
      }
    }
  }

  for (const bName of orderedBones) {
    const def = defs[bName];
    let idx = nodeIdxByName.get(bName);
    if (idx === undefined) {
      idx = gltf.nodes.length;
      gltf.nodes.push({
        name: bName,
        translation: def.translation,
        rotation: def.rotation,
      });
      nodeIdxByName.set(bName, idx);
    } else {
      gltf.nodes[idx].translation = def.translation;
      gltf.nodes[idx].rotation = def.rotation;
    }
    const parentIdx = nodeIdxByName.get(def.parent);
    if (parentIdx !== undefined) {
      const pNode = gltf.nodes[parentIdx];
      pNode.children = pNode.children ?? [];
      if (!pNode.children.includes(idx)) pNode.children.push(idx);
    }
  }

  // Build rest rig once for exact anatomical thumb axes
  const restRig = buildRig(gltf, bin, null);
  const restNodeMap = new Map(restRig.nodes.map((n) => [n.name, n]));

  // Pad existing binary buffer to 4-byte boundary before appending new accessors
  const pad0 = (4 - (bin.length % 4)) % 4;
  const binChunks = pad0 ? [bin, Buffer.alloc(pad0)] : [bin];
  let curBinOffset = bin.length + pad0;

  const tRes = appendFloatAccessor(gltf, binChunks, curBinOffset, [0.0, 0.1], "SCALAR");
  const sharedTimeAcc = tRes.accIdx;
  curBinOffset = tRes.nextOffset;

  const fingerNodeSet = new Set(orderedBones.map((b) => nodeIdxByName.get(b)));
  const oldNodeSet = new Set(
    [...OLD_BONE_NAMES].map((b) => nodeIdxByName.get(b)).filter((i) => i !== undefined),
  );

  // Compute anatomical LowerArm + Hand alignment deltas per stance (using REAL `LowerArm`!)
  const stanceAlignDeltas = new Map();
  for (const [stanceKey, spec] of Object.entries(STANCE_ARM_TARGETS)) {
    const refAnim = (gltf.animations ?? []).find((a) => a.name === `repouso_${stanceKey}`);
    if (!refAnim) continue;
    const { nodes } = buildRig(gltf, bin, refAnim, stanceKey === "bow" ? 0.5 : 0);
    if (stanceKey === "bow") {
      // Usa LeftHand reto (frame 0) ao calcular o alinhamento do antebraço em t=0.5
      const hCh = refAnim.channels.find(
        (c) =>
          c.target.node === nodeIdxByName.get(`${spec.side}Hand`) && c.target.path === "rotation",
      );
      if (hCh) {
        const hv = readFloatAccessor(gltf, bin, refAnim.samplers[hCh.sampler].output);
        const hn = nodes[hCh.target.node];
        hn.quaternion.set(hv[0], hv[1], hv[2], hv[3]).normalize();
        hn.updateMatrixWorld(true);
      }
    }
    const idxNode = nodes.find((n) => n.name === `${spec.side}HandIndex1`);
    const pnkNode = nodes.find((n) => n.name === `${spec.side}HandPinky1`);
    const handNode = nodes.find((n) => n.name === `${spec.side}Hand`);
    const forearmNode = nodes.find((n) => n.name === `${spec.side}LowerArm`);
    if (!idxNode || !pnkNode || !handNode || !forearmNode) continue;

    let worldDelta = null;
    let angDeg = 0;

    if (spec.mode === "tunnel") {
      const curTunnel = new THREE.Vector3()
        .subVectors(
          idxNode.getWorldPosition(new THREE.Vector3()),
          pnkNode.getWorldPosition(new THREE.Vector3()),
        )
        .normalize();
      const ang = curTunnel.angleTo(spec.target);
      angDeg = THREE.MathUtils.radToDeg(ang);
      if (angDeg > 3) {
        worldDelta = new THREE.Quaternion().setFromUnitVectors(curTunnel, spec.target);
      }
    } else if (spec.mode === "supinate_palm_up") {
      const hPos = handNode.getWorldPosition(new THREE.Vector3());
      const faPos = forearmNode.getWorldPosition(new THREE.Vector3());
      const vI = new THREE.Vector3().subVectors(
        idxNode.getWorldPosition(new THREE.Vector3()),
        hPos,
      );
      const vP = new THREE.Vector3().subVectors(
        pnkNode.getWorldPosition(new THREE.Vector3()),
        hPos,
      );
      const curPalmN = new THREE.Vector3()
        .crossVectors(spec.side === "Left" ? vP : vI, spec.side === "Left" ? vI : vP)
        .normalize();
      // Rotaciona em torno do eixo longitudinal do antebraço (supinação anatômica) até a palma apontar para cima
      const faAxis = new THREE.Vector3().subVectors(hPos, faPos).normalize();
      const curProj = curPalmN.clone().addScaledVector(faAxis, -curPalmN.dot(faAxis)).normalize();
      const tgtProj = spec.targetUp
        .clone()
        .addScaledVector(faAxis, -spec.targetUp.dot(faAxis))
        .normalize();
      if (curProj.lengthSq() > 1e-4 && tgtProj.lengthSq() > 1e-4) {
        const dot = THREE.MathUtils.clamp(curProj.dot(tgtProj), -1, 1);
        const cross = new THREE.Vector3().crossVectors(curProj, tgtProj);
        const signedAng = Math.atan2(cross.dot(faAxis), dot);
        angDeg = Math.abs(THREE.MathUtils.radToDeg(signedAng));
        if (angDeg > 5) {
          worldDelta = new THREE.Quaternion().setFromAxisAngle(faAxis, signedAng);
        }
      }
    }

    if (worldDelta) {
      const faWorldDelta = new THREE.Quaternion().slerpQuaternions(
        new THREE.Quaternion(),
        worldDelta,
        spec.faShare,
      );
      const handWorldDelta = new THREE.Quaternion().slerpQuaternions(
        new THREE.Quaternion(),
        worldDelta,
        1 - spec.faShare,
      );

      const faWorldQ = forearmNode.getWorldQuaternion(new THREE.Quaternion());
      const faDeltaLocal = faWorldQ.clone().invert().multiply(faWorldDelta).multiply(faWorldQ);

      const handWorldAfterFa = faWorldDelta
        .clone()
        .multiply(handNode.getWorldQuaternion(new THREE.Quaternion()));
      const handDeltaLocal = handWorldAfterFa
        .clone()
        .invert()
        .multiply(handWorldDelta)
        .multiply(handWorldAfterFa);

      stanceAlignDeltas.set(stanceKey, {
        forearmIdx: nodeIdxByName.get(`${spec.side}LowerArm`),
        handIdx: nodeIdxByName.get(`${spec.side}Hand`),
        faDeltaLocal,
        handDeltaLocal,
        angDeg,
      });
    }
  }

  let totalChannels = 0;
  let alignedClips = 0;
  for (const anim of gltf.animations ?? []) {
    anim.channels = anim.channels.filter(
      (ch) => !oldNodeSet.has(ch.target.node) && !fingerNodeSet.has(ch.target.node),
    );

    const stanceKey = getStanceKey(anim.name);
    const align = stanceKey ? stanceAlignDeltas.get(stanceKey) : null;
    if (align) {
      for (const [nodeIdx, deltaQ, isHand] of [
        [align.forearmIdx, align.faDeltaLocal, false],
        [align.handIdx, align.handDeltaLocal, true],
      ]) {
        if (nodeIdx === undefined) continue;
        const ch = anim.channels.find(
          (c) => c.target.node === nodeIdx && c.target.path === "rotation",
        );
        if (!ch) continue;
        const s = anim.samplers[ch.sampler];
        const vals = readFloatAccessor(gltf, bin, s.output);
        const out = new Float32Array(vals.length);
        const q = new THREE.Quaternion();
        const qFrame0 = new THREE.Quaternion(vals[0], vals[1], vals[2], vals[3]).normalize();
        for (let k = 0; k < vals.length; k += 4) {
          q.set(vals[k], vals[k + 1], vals[k + 2], vals[k + 3]).normalize();
          if (stanceKey === "bow") {
            if (isHand) {
              q.slerp(qFrame0, 0.94).normalize();
            } else if (anim.name === "repouso_bow" && k < 24 && vals.length >= 28) {
              // Frames 0..5 do repouso_bow base tinham queda do braço no loop; usa frame 6 estável
              q.set(vals[24], vals[25], vals[26], vals[27]).normalize();
            }
          }
          q.multiply(deltaQ).normalize();
          out[k] = q.x;
          out[k + 1] = q.y;
          out[k + 2] = q.z;
          out[k + 3] = q.w;
        }
        const qRes = appendFloatAccessor(gltf, binChunks, curBinOffset, out, "VEC4");
        curBinOffset = qRes.nextOffset;
        const newSamplerIdx = anim.samplers.length;
        anim.samplers.push({
          input: s.input,
          interpolation: s.interpolation ?? "LINEAR",
          output: qRes.accIdx,
        });
        ch.sampler = newSamplerIdx;
      }
      if (anim.name === "repouso_bow") {
        for (const extraBone of ["LeftUpperArm", "LeftShoulder"]) {
          const eIdx = nodeIdxByName.get(extraBone);
          if (eIdx === undefined) continue;
          const ch = anim.channels.find(
            (c) => c.target.node === eIdx && c.target.path === "rotation",
          );
          if (!ch) continue;
          const smp = anim.samplers[ch.sampler];
          const vals = readFloatAccessor(gltf, bin, smp.output);
          if (vals.length >= 28) {
            const out = new Float32Array(vals);
            for (let k = 0; k < 24; k += 4) {
              out[k] = vals[24];
              out[k + 1] = vals[25];
              out[k + 2] = vals[26];
              out[k + 3] = vals[27];
            }
            const qRes = appendFloatAccessor(gltf, binChunks, curBinOffset, out, "VEC4");
            curBinOffset = qRes.nextOffset;
            const newSamplerIdx = anim.samplers.length;
            anim.samplers.push({
              input: smp.input,
              interpolation: smp.interpolation ?? "LINEAR",
              output: qRes.accIdx,
            });
            ch.sampler = newSamplerIdx;
          }
        }
      }
      alignedClips++;
    }

    const poses = getStanceHandPoses(anim.name);
    for (const side of ["Left", "Right"]) {
      const sidePose = poses[side];
      const thumbQuats = computeAnatomicalThumbQuats(restNodeMap, defs, side, sidePose.Thumb);

      for (const digit of DIGITS) {
        for (let pi = 0; pi < 3; pi++) {
          const bName = `${side}Hand${digit}${pi + 1}`;
          const bIdx = nodeIdxByName.get(bName);
          let targetQ;
          if (digit === "Thumb") {
            targetQ = thumbQuats[pi];
          } else {
            const angles = sidePose[digit];
            const restQ = new THREE.Quaternion().fromArray(defs[bName].rotation);
            const curlQ = new THREE.Quaternion().setFromAxisAngle(
              new THREE.Vector3(1, 0, 0),
              THREE.MathUtils.degToRad(angles[pi]),
            );
            targetQ = restQ.clone().multiply(curlQ).normalize();
          }

          const qRes = appendFloatAccessor(
            gltf,
            binChunks,
            curBinOffset,
            [
              targetQ.x,
              targetQ.y,
              targetQ.z,
              targetQ.w,
              targetQ.x,
              targetQ.y,
              targetQ.z,
              targetQ.w,
            ],
            "VEC4",
          );
          curBinOffset = qRes.nextOffset;

          const samplerIdx = anim.samplers.length;
          anim.samplers.push({
            input: sharedTimeAcc,
            interpolation: "LINEAR",
            output: qRes.accIdx,
          });
          anim.channels.push({
            sampler: samplerIdx,
            target: { node: bIdx, path: "rotation" },
          });
          totalChannels++;
        }
      }
    }
  }

  const finalBin = Buffer.concat(binChunks);
  writeGlb(animPath, gltf, finalBin);
  const alignSummary = [...stanceAlignDeltas.entries()]
    .map(([k, v]) => `${k}:${v.angDeg.toFixed(0)}°`)
    .join(", ");
  console.log(
    `Updated ${hero}.glb: 30 finger nodes, ${totalChannels} phalanx ch, aligned ${alignedClips} clips (${alignSummary || "already aligned"})`,
  );
}
