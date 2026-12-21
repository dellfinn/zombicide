/**
 * Hand-BMC (Spurr et al., ECCV 2020) + AAOS Clinical ROM Biomechanical Validator for 15-Bone Hands.
 *
 * Portado para JavaScript (Three.js) para validação determinística de:
 *  1. Limites articulares (ROM) de punho, polegar (CMC/MCP/IP) e dedos (MCP/PIP/DIP) — flexão e desvio lateral
 *  2. Oposição real do polegar (proíbe polegar dobrando para dentro da palma ou atrás do plano palmar)
 *  3. Autocolisão por cápsulas de falanges (polegar vs palma/metacarpo/indicador)
 *  4. Suporte gravitacional real de grimório/livro na palma supinada (normal da palma + projeção do centro de massa)
 *
 * Referências biomecânicas:
 *  - Spurr et al., "Weakly Supervised 3D Hand Pose Estimation via Biomechanical Constraints" (ECCV 2020)
 *  - AAOS / Eaton Hand Surgery Normative Range of Motion (Wrist, Thumb CMC/MCP/IP, Finger MCP/PIP/DIP)
 */
import * as THREE from "three";

export const HAND_BMC_LIMITS = {
  wrist: {
    // Limite funcional de empunhadura (evita "punho quebrado" para forçar encaixe da arma)
    maxBendDeg: {
      grip: 30,
      bow: 22,
      book: 35,
    },
  },
  finger: {
    // Flexão positiva (dobrando para a palma), extensão negativa; desvio lateral (abdução/adução)
    mcp: { minFlex: -35, maxFlex: 90, maxLateral: 22 },
    pip: { minFlex: -5, maxFlex: 110, maxLateral: 14 },
    dip: { minFlex: -15, maxFlex: 90, maxLateral: 12 },
  },
  thumb: {
    // CMC (sela 2-DoF), MCP (flexão dominante), IP (dobradiça 1-DoF)
    cmc: { minFlex: -25, maxFlex: 65, maxLateral: 55 },
    mcp: { minFlex: -15, maxFlex: 75, maxLateral: 22 },
    ip: { minFlex: -18, maxFlex: 85, maxLateral: 16 },
    // Altura mínima (mm) da ponta do polegar (Thumb3) em relação ao plano da palma em punho fechado
    minPalmClearanceMm: {
      grip: 18,
      bow: 18,
      book: 12,
    },
    // Distância mínima (mm) do segmento Thumb2-Thumb3 à cápsula da palma/metacarpo (evita polegar entrando na mão)
    minSelfClearanceMm: 10,
  },
  book: {
    // Palma supinada (virada para cima) + centro de massa projetado sobre a palma/dedos (não na quina lateral)
    minPalmUpY: 0.65,
    maxComOffsetMm: 75,
  },
};

/**
 * Distância mínima entre dois segmentos 3D AB e CD.
 */
export function segmentToSegmentDistance(a, b, c, d) {
  const u = new THREE.Vector3().subVectors(b, a);
  const v = new THREE.Vector3().subVectors(d, c);
  const w = new THREE.Vector3().subVectors(a, c);
  const aDot = u.dot(u);
  const bDot = u.dot(v);
  const cDot = v.dot(v);
  const dDot = u.dot(w);
  const eDot = v.dot(w);
  const denom = aDot * cDot - bDot * bDot;
  let sN,
    sD = denom;
  let tN,
    tD = denom;

  if (denom < 1e-8) {
    sN = 0;
    sD = 1;
    tN = eDot;
    tD = cDot;
  } else {
    sN = bDot * eDot - cDot * dDot;
    tN = aDot * eDot - bDot * dDot;
    if (sN < 0) {
      sN = 0;
      tN = eDot;
      tD = cDot;
    } else if (sN > sD) {
      sN = sD;
      tN = eDot + bDot;
      tD = cDot;
    }
  }

  if (tN < 0) {
    tN = 0;
    if (-dDot < 0) sN = 0;
    else if (-dDot > aDot) sN = sD;
    else {
      sN = -dDot;
      sD = aDot;
    }
  } else if (tN > tD) {
    tN = tD;
    if (-dDot + bDot < 0) sN = 0;
    else if (-dDot + bDot > aDot) sN = sD;
    else {
      sN = -dDot + bDot;
      sD = aDot;
    }
  }

  const sc = Math.abs(sN) < 1e-8 ? 0 : sN / sD;
  const tc = Math.abs(tN) < 1e-8 ? 0 : tN / tD;
  const dP = w.clone().addScaledVector(u, sc).addScaledVector(v, -tc);
  return dP.length();
}

/**
 * Calcula o referencial anatômico ortonormal da mão em espaço mundial:
 *  - `palmNormal`: sai da face palmar (para dentro do punho fechado / para cima quando supinada)
 *  - `handForward`: do punho em direção ao dedo médio (`Hand -> Middle1`)
 *  - `ulnarAxis`: do indicador em direção ao mindinho (`Index1 -> Pinky1`)
 */
export function computeHandFrame(nodeMap, side) {
  const getPos = (name) => {
    const n = nodeMap.get(name);
    return n ? n.getWorldPosition(new THREE.Vector3()) : null;
  };
  const hand = getPos(`${side}Hand`);
  const lowerArm = getPos(`${side}LowerArm`);
  const idx1 = getPos(`${side}HandIndex1`);
  const mid1 = getPos(`${side}HandMiddle1`);
  const pnk1 = getPos(`${side}HandPinky1`);
  if (!hand || !lowerArm || !idx1 || !mid1 || !pnk1) return null;

  const vI = new THREE.Vector3().subVectors(idx1, hand);
  const vP = new THREE.Vector3().subVectors(pnk1, hand);
  const palmNormal = new THREE.Vector3()
    .crossVectors(side === "Left" ? vP : vI, side === "Left" ? vI : vP)
    .normalize();
  const handForward = new THREE.Vector3().subVectors(mid1, hand).normalize();
  const ulnarAxis = new THREE.Vector3().subVectors(pnk1, idx1).normalize();

  return { hand, lowerArm, idx1, mid1, pnk1, palmNormal, handForward, ulnarAxis };
}

/**
 * Avalia todas as restrições biomecânicas Hand-BMC de uma mão em um frame específico.
 */
function getNodeWorldPos(map, name) {
  const n = map?.get(name);
  return n ? n.getWorldPosition(new THREE.Vector3()) : null;
}

export function evaluateHandBiomechanics({
  nodeMap,
  restNodeMap,
  side,
  kind,
  bookCenterWorld = null,
}) {
  const issues = [];
  const frame = computeHandFrame(nodeMap, side);
  if (!frame) {
    return {
      wristBendDeg: 0,
      palmUpY: 0,
      thumbPalmHeightMm: 0,
      thumbSelfClearanceMm: 99,
      thumbDiveDot: 0,
      bookComOffsetMm: null,
      issues: [],
    };
  }

  // 1. WRIST_KINK: ângulo real entre antebraço e eixo do metacarpo
  const forearmDir = new THREE.Vector3().subVectors(frame.hand, frame.lowerArm).normalize();
  const wristBendDeg = THREE.MathUtils.radToDeg(forearmDir.angleTo(frame.handForward));
  const maxWrist = HAND_BMC_LIMITS.wrist.maxBendDeg[kind] ?? 30;
  if (wristBendDeg > maxWrist) {
    issues.push(`WRIST_KINK(${wristBendDeg.toFixed(0)}deg>${maxWrist})`);
  }

  // 2. THUMB_ANATOMY + SELF_COLLISION
  const t1 = getNodeWorldPos(nodeMap, `${side}HandThumb1`);
  const t2 = getNodeWorldPos(nodeMap, `${side}HandThumb2`);
  const t3 = getNodeWorldPos(nodeMap, `${side}HandThumb3`);
  const mid2 = getNodeWorldPos(nodeMap, `${side}HandMiddle2`);

  let thumbPalmHeightMm = 99;
  let thumbSelfClearanceMm = 99;
  let thumbDiveDot = 0;

  if (t1 && t2 && t3) {
    // Altura de Thumb3 à frente do plano palmar (em mm)
    const t3Rel = new THREE.Vector3().subVectors(t3, frame.hand);
    thumbPalmHeightMm = t3Rel.dot(frame.palmNormal) * 1000;

    // Direção do segmento Thumb2 -> Thumb3 projetada na normal da palma
    // Se mergulhar forte na direção negativa (-palmNormal), o polegar está entrando na palma/metacarpo
    const t2Dir = new THREE.Vector3().subVectors(t3, t2).normalize();
    thumbDiveDot = t2Dir.dot(frame.palmNormal);

    // Estima ponta real do polegar (extrapola 65% do comprimento de Thumb2->Thumb3 ao longo do eixo +Y de Thumb3)
    const t3Node = nodeMap.get(`${side}HandThumb3`);
    const tSegLen = t2.distanceTo(t3);
    const t3Y = new THREE.Vector3(0, 1, 0)
      .applyQuaternion(t3Node.getWorldQuaternion(new THREE.Quaternion()))
      .normalize();
    const thumbTip = t3.clone().addScaledVector(t3Y, tSegLen * 0.75);
    const tipPalmHeightMm =
      new THREE.Vector3().subVectors(thumbTip, frame.hand).dot(frame.palmNormal) * 1000;
    thumbPalmHeightMm = Math.min(thumbPalmHeightMm, tipPalmHeightMm);

    const minClear = HAND_BMC_LIMITS.thumb.minPalmClearanceMm[kind] ?? 18;
    if (thumbPalmHeightMm < minClear) {
      issues.push(`THUMB_IN_PALM(h=${thumbPalmHeightMm.toFixed(0)}mm<${minClear})`);
    }
    if ((kind === "grip" || kind === "bow") && thumbDiveDot < -0.18) {
      issues.push(`THUMB_DIVE(dot=${thumbDiveDot.toFixed(2)}<-0.18)`);
    }

    // Autocolisão por cápsulas: segmento Thumb2..thumbTip contra linha central da palma (Hand..Middle1)
    // e metacarpo do indicador (Hand..Index1)
    const dPalmAxis = segmentToSegmentDistance(t2, thumbTip, frame.hand, frame.mid1) * 1000;
    const dIdxMeta = segmentToSegmentDistance(t2, thumbTip, frame.hand, frame.idx1) * 1000;
    thumbSelfClearanceMm = Math.min(dPalmAxis, dIdxMeta);
    if (thumbSelfClearanceMm < HAND_BMC_LIMITS.thumb.minSelfClearanceMm) {
      issues.push(
        `THUMB_SELF_COLLISION(${thumbSelfClearanceMm.toFixed(0)}mm<${HAND_BMC_LIMITS.thumb.minSelfClearanceMm})`,
      );
    }

    // Checagem de dobradiça (1-DoF) na articulação IP do polegar (Thumb2 -> Thumb3) via delta em relação ao rest pose
    if (restNodeMap) {
      const t3Rest = restNodeMap.get(`${side}HandThumb3`);
      if (t3Rest && t3Node) {
        const deltaQ = t3Rest.quaternion.clone().invert().multiply(t3Node.quaternion).normalize();
        const euler = new THREE.Euler().setFromQuaternion(deltaQ, "XYZ");
        const flexDeg = THREE.MathUtils.radToDeg(euler.x);
        const latDeg = Math.max(
          Math.abs(THREE.MathUtils.radToDeg(euler.y)),
          Math.abs(THREE.MathUtils.radToDeg(euler.z)),
        );
        if (
          flexDeg < HAND_BMC_LIMITS.thumb.ip.minFlex ||
          flexDeg > HAND_BMC_LIMITS.thumb.ip.maxFlex
        ) {
          issues.push(`THUMB_IP_ROM(flex=${flexDeg.toFixed(0)}deg)`);
        }
        if (latDeg > HAND_BMC_LIMITS.thumb.ip.maxLateral) {
          issues.push(
            `THUMB_IP_TWIST(lat=${latDeg.toFixed(0)}deg>${HAND_BMC_LIMITS.thumb.ip.maxLateral})`,
          );
        }
      }
    }
  }

  // 3. Hand-BMC ROM para os 4 dedos (MCP/PIP/DIP) em relação à pose de repouso
  if (restNodeMap) {
    const phalanxLimits = [
      HAND_BMC_LIMITS.finger.mcp,
      HAND_BMC_LIMITS.finger.pip,
      HAND_BMC_LIMITS.finger.dip,
    ];
    for (const digit of ["Index", "Middle", "Ring", "Pinky"]) {
      for (let pi = 0; pi < 3; pi++) {
        const bName = `${side}Hand${digit}${pi + 1}`;
        const cur = nodeMap.get(bName);
        const rest = restNodeMap.get(bName);
        if (!cur || !rest) continue;
        const deltaQ = rest.quaternion.clone().invert().multiply(cur.quaternion).normalize();
        const euler = new THREE.Euler().setFromQuaternion(deltaQ, "XYZ");
        const flexDeg = THREE.MathUtils.radToDeg(euler.x);
        const latDeg = Math.max(
          Math.abs(THREE.MathUtils.radToDeg(euler.y)),
          Math.abs(THREE.MathUtils.radToDeg(euler.z)),
        );
        const lim = phalanxLimits[pi];
        if (flexDeg < lim.minFlex || flexDeg > lim.maxFlex || latDeg > lim.maxLateral) {
          issues.push(
            `FINGER_ROM(${digit}${pi + 1}:f=${flexDeg.toFixed(0)},l=${latDeg.toFixed(0)})`,
          );
          break;
        }
      }
    }
  }

  // 4. BOOK_PALM_SUPPORT: palma realmente supinada (virada para cima) + centro de massa sobre a palma
  let bookComOffsetMm = null;
  if (kind === "book") {
    if (frame.palmNormal.y < HAND_BMC_LIMITS.book.minPalmUpY) {
      issues.push(
        `BOOK_PALM_NOT_UP(palmY=${frame.palmNormal.y.toFixed(2)}<${HAND_BMC_LIMITS.book.minPalmUpY})`,
      );
    }
    if (bookCenterWorld) {
      // Centro de apoio da mão aberta: ponto médio entre Hand e Middle2 (ou Middle1)
      const supportCenter = mid2
        ? frame.hand.clone().lerp(mid2, 0.55)
        : frame.hand.clone().lerp(frame.mid1, 0.75);
      bookComOffsetMm =
        Math.hypot(bookCenterWorld.x - supportCenter.x, bookCenterWorld.z - supportCenter.z) * 1000;
      if (bookComOffsetMm > HAND_BMC_LIMITS.book.maxComOffsetMm) {
        issues.push(
          `BOOK_EDGE_BALANCE(comXZ=${bookComOffsetMm.toFixed(0)}mm>${HAND_BMC_LIMITS.book.maxComOffsetMm})`,
        );
      }
    }
  }

  return {
    wristBendDeg: Number(wristBendDeg.toFixed(1)),
    palmUpY: Number(frame.palmNormal.y.toFixed(2)),
    thumbPalmHeightMm: Number(thumbPalmHeightMm.toFixed(1)),
    thumbSelfClearanceMm: Number(thumbSelfClearanceMm.toFixed(1)),
    thumbDiveDot: Number(thumbDiveDot.toFixed(2)),
    bookComOffsetMm: bookComOffsetMm !== null ? Number(bookComOffsetMm.toFixed(1)) : null,
    issues,
  };
}
