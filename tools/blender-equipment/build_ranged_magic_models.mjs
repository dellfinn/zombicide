#!/usr/bin/env node
/**
 * Reproducible procedural 3D PBR GLB generator for the 16 Zombicide: Black Plague
 * ranged, magic, ammo, and supply equipment models in `previews/equipamentos/*.glb`.
 *
 * Shared Contract (meters, canonical origins & orientations, full connectivity):
 *   - Bows (`arco-curto`, `arco-longo`): grip at (0,0,0), limbs along +-Y, string on -X touching limb tips.
 *   - Crossbows (`besta`, `besta-de-mao`, `besta-de-repeticao`, `besta-orc`): grip at (0,0,0), firing axis +Y, rail +Z.
 *   - Scrolls, Torch, Dragon Bile & Supplies: grip at (0,0,0), main axis +Y.
 *   - Torch (`tocha`): keeps separate `Cabo` and `Chama` (emissive) nodes.
 *   - Arrow / Bolt (`flecha`, `virote`): tail at (0,0,0), tip pointing +Y.
 *
 * Usage:
 *   node tools/blender-equipment/build_ranged_magic_models.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'

const ROOT_DIR = process.cwd()
const OUT_DIR = path.join(ROOT_DIR, 'previews/equipamentos')

function mat(name, hex, metallic = 0.0, roughness = 0.65, emissiveHex = null, emissiveStrength = 1.0) {
  const c = new THREE.Color(hex)
  const out = {
    name,
    pbrMetallicRoughness: {
      baseColorFactor: [c.r, c.g, c.b, 1.0],
      metallicFactor: metallic,
      roughnessFactor: roughness,
    },
    doubleSided: false,
  }
  if (emissiveHex !== null) {
    const e = new THREE.Color(emissiveHex)
    out.emissiveFactor = [e.r * emissiveStrength, e.g * emissiveStrength, e.b * emissiveStrength]
  }
  return out
}

const MATS = {
  steel: mat('Steel', 0xb6bec8, 0.9, 0.3),
  steelBright: mat('SteelBright', 0xd6dce4, 0.94, 0.24),
  steelDark: mat('SteelDark', 0x565c66, 0.86, 0.44),
  iron: mat('Iron', 0x3b3f47, 0.82, 0.56),
  ironRust: mat('IronRust', 0x5a3e30, 0.65, 0.68),
  bronze: mat('Bronze', 0x9c7442, 0.86, 0.36),
  brass: mat('Brass', 0xb8964e, 0.88, 0.3),
  wood: mat('Wood', 0x6e4729, 0.0, 0.78),
  woodDark: mat('WoodDark', 0x432a17, 0.0, 0.84),
  woodLight: mat('WoodLight', 0x9c7142, 0.0, 0.74),
  leather: mat('Leather', 0x6a4124, 0.0, 0.72),
  leatherDark: mat('LeatherDark', 0x3a2a20, 0.0, 0.76),
  leatherGrip: mat('LeatherGrip', 0x4c5349, 0.0, 0.78),
  clothBeige: mat('ClothBeige', 0xc8b896, 0.0, 0.88),
  rope: mat('Rope', 0xb09462, 0.0, 0.9),
  parchment: mat('Parchment', 0xd7c59d, 0.0, 0.86),
  parchmentOld: mat('ParchmentOld', 0xbfa97b, 0.0, 0.9),
  waxRed: mat('WaxRed', 0x9c1e1a, 0.05, 0.46),
  runeRed: mat('RuneRed', 0xcc2218, 0.0, 0.38, 0xd8321c, 0.85),
  arcaneBlue: mat('ArcaneBlue', 0x1d7a9c, 0.12, 0.44, 0x2494bd, 0.55),
  purple: mat('Purple', 0x6f3296, 0.1, 0.48, 0x7f3cb5, 0.45),
  ceramic: mat('Ceramic', 0xb8ad98, 0.0, 0.64),
  ceramicDark: mat('CeramicDark', 0x867a68, 0.0, 0.74),
  flameCore: mat('FlameCore', 0xffd24c, 0.0, 0.25, 0xffae24, 1.0),
  flameOuter: mat('FlameOuter', 0xe8581a, 0.0, 0.35, 0xe84812, 0.95),
  meat: mat('Meat', 0x7a2b22, 0.0, 0.64),
  meatDark: mat('MeatDark', 0x571d17, 0.0, 0.68),
  appleRed: mat('AppleRed', 0xb82820, 0.0, 0.34),
  appleGreen: mat('AppleGreen', 0x7aa334, 0.0, 0.36),
  appleGold: mat('AppleGold', 0xc99628, 0.0, 0.36),
  leaf: mat('Leaf', 0x3b6e28, 0.0, 0.66),
  feather: mat('Feather', 0xdfd8c8, 0.0, 0.88),
  doubleSidedParchment: { ...mat('ParchmentDS', 0xd7c59d, 0.0, 0.86), doubleSided: true },
}

class MeshBuilder {
  constructor() {
    this.parts = []
  }

  add(geometry, materialDef, opts = {}) {
    const g = geometry.clone()
    if (opts.scale) g.scale(opts.scale[0], opts.scale[1], opts.scale[2])
    if (opts.quat) {
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(opts.quat))
    } else if (opts.rot) {
      const m = new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(opts.rot[0], opts.rot[1], opts.rot[2], 'XYZ')
      )
      g.applyMatrix4(m)
    }
    if (opts.pos) g.translate(opts.pos[0], opts.pos[1], opts.pos[2])

    const nonIndexed = g.index ? g.toNonIndexed() : g
    nonIndexed.computeVertexNormals()
    this.parts.push({
      nodeName: opts.nodeName || null,
      geometry: nonIndexed,
      material: materialDef,
    })
    return this
  }
}

/**
 * Wraps tight rope rings directly onto a 3D curve at parameter `tCenter`,
 * aligned perpendicular to the curve tangent with zero gap.
 */
function addCurveWrap(b, curve, tCenter, turns, tStep, limbRadius, ropeRadius, material) {
  const zAxis = new THREE.Vector3(0, 0, 1)
  const half = (turns - 1) * 0.5
  for (let i = 0; i < turns; i++) {
    const t = THREE.MathUtils.clamp(tCenter + (i - half) * tStep, 0.01, 0.99)
    const pt = curve.getPoint(t)
    const tangent = curve.getTangent(t).normalize()
    const quat = new THREE.Quaternion().setFromUnitVectors(zAxis, tangent)
    // Torus major radius matches limbRadius + 0.55 * ropeRadius so it hugs the limb with zero gap
    const torusR = limbRadius + ropeRadius * 0.55
    b.add(new THREE.TorusGeometry(torusR, ropeRadius, 6, 10), material, {
      pos: [pt.x, pt.y, pt.z],
      quat,
    })
  }
}

function addBoltParts(b, opts = {}) {
  const length = opts.length ?? 0.28
  const shaftR = opts.shaftR ?? 0.0042
  const pos = opts.pos ?? [0, 0, 0]
  const tipLen = opts.tipLen ?? 0.036
  const shaftLen = Math.max(0.06, length - tipLen)
  const fletchLen = opts.fletchLen ?? 0.044
  const fletchW = opts.fletchW ?? 0.022

  // Shaft from tail (0) to tip base
  b.add(new THREE.CylinderGeometry(shaftR, shaftR, shaftLen, 8), opts.shaftMat ?? MATS.woodDark, {
    pos: [pos[0], pos[1] + shaftLen * 0.5, pos[2]],
  })
  // Tail nock cap
  b.add(new THREE.CylinderGeometry(shaftR * 1.15, shaftR * 1.05, 0.01, 8), MATS.leatherDark, {
    pos: [pos[0], pos[1] + 0.005, pos[2]],
  })
  // Fletching vanes attached to shaft
  b.add(new THREE.BoxGeometry(fletchW, fletchLen, 0.0022), MATS.feather, {
    pos: [pos[0], pos[1] + 0.012 + fletchLen * 0.5, pos[2]],
  })
  if (opts.threeFletches) {
    b.add(new THREE.BoxGeometry(0.0022, fletchLen, fletchW * 0.85), MATS.feather, {
      pos: [pos[0], pos[1] + 0.012 + fletchLen * 0.5, pos[2]],
    })
  }
  // Collar binding behind fletching
  b.add(new THREE.CylinderGeometry(shaftR * 1.25, shaftR * 1.25, 0.008, 8), MATS.rope, {
    pos: [pos[0], pos[1] + 0.012 + fletchLen + 0.003, pos[2]],
  })
  // Bodkin iron/steel tip
  b.add(new THREE.ConeGeometry(shaftR * 2.15, tipLen, 4), MATS.steelBright, {
    pos: [pos[0], pos[1] + shaftLen + tipLen * 0.5 - 0.003, pos[2]],
    rot: [0, Math.PI * 0.25, 0],
  })
}

function makeCompactOrcBladeGeo(length, width, thickness) {
  // Compact curved cleaver/tusk blade faithful to orcish-crossbow.webp
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.lineTo(width * 0.72, 0.005)
  s.quadraticCurveTo(width * 0.95, length * 0.42, width * 0.34, length * 0.82)
  s.lineTo(0.004, length)
  s.lineTo(0, length * 0.65)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.3,
    bevelSize: thickness * 0.3,
    bevelSegments: 2,
    curveSegments: 8,
  })
  g.translate(0, 0, -thickness * 0.5)
  return g
}

/**
 * Shared crossbow frame builder.
 * Origin (0, 0, 0) at grip, firing axis +Y, top rail +Z.
 * Returns { prodCurve, leftTip, rightTip, stringAnchor } for exact zero-gap attachments.
 */
function addCrossbowBase(b, opts = {}) {
  const stockBack = opts.stockBack ?? 0.08
  const stockFront = opts.stockFront ?? 0.39
  const stockLen = stockBack + stockFront
  const stockCenterY = (stockFront - stockBack) * 0.5
  const limbSpan = opts.limbSpan ?? 0.46
  const limbFrontY = opts.limbFrontY ?? stockFront - 0.032
  const limbSweepBack = opts.limbSweepBack ?? 0.095
  const limbZ = opts.limbZ ?? 0.024
  const limbRadius = opts.limbRadius ?? 0.0115
  const railZ = opts.railZ ?? 0.044
  const stringAnchorY = opts.stringAnchorY ?? stockFront * 0.44
  const steelMat = opts.steelMat ?? MATS.steelDark
  const prodMat = opts.prodMat ?? steelMat
  const woodMat = opts.woodMat ?? MATS.wood

  // Grip centered at (0, 0, 0)
  b.add(new THREE.CylinderGeometry(0.017, 0.019, 0.11, 10), opts.gripMat ?? MATS.leatherDark, {
    pos: [0, 0, 0],
    rot: [Math.PI * 0.5, 0, 0],
    scale: [0.95, 1.0, 1.15],
  })
  // Tapered main stock along +Y
  b.add(new THREE.BoxGeometry(0.038, stockLen, 0.042), woodMat, {
    pos: [0, stockCenterY, 0.02],
  })
  // Reinforced front block where prod passes through
  b.add(new THREE.BoxGeometry(0.05, 0.068, 0.048), steelMat, {
    pos: [0, limbFrontY, 0.024],
  })
  // Top rail groove along +Z
  b.add(new THREE.BoxGeometry(0.022, stockFront - 0.02, 0.01), steelMat, {
    pos: [0, (stockFront - 0.02) * 0.5 + 0.01, railZ],
  })
  // Nut/latch catching the bowstring
  b.add(new THREE.CylinderGeometry(0.011, 0.011, 0.024, 10), MATS.steel, {
    pos: [0, stringAnchorY - 0.008, railZ + 0.004],
    rot: [0, 0, Math.PI * 0.5],
  })
  // Long medieval trigger lever underneath (-Z)
  b.add(new THREE.BoxGeometry(0.009, 0.095, 0.016), MATS.steel, {
    pos: [0, 0.025, -0.014],
    rot: [-0.26, 0, 0],
  })

  // Bow prod curve across X at front
  const halfSpan = limbSpan * 0.5
  const prodCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-halfSpan, limbFrontY - limbSweepBack, limbZ),
    new THREE.Vector3(-halfSpan * 0.58, limbFrontY - limbSweepBack * 0.22, limbZ),
    new THREE.Vector3(0, limbFrontY + 0.008, limbZ),
    new THREE.Vector3(halfSpan * 0.58, limbFrontY - limbSweepBack * 0.22, limbZ),
    new THREE.Vector3(halfSpan, limbFrontY - limbSweepBack, limbZ),
  ])
  b.add(new THREE.TubeGeometry(prodCurve, 26, limbRadius, 9, false), prodMat)

  const leftTip = prodCurve.getPoint(0)
  const rightTip = prodCurve.getPoint(1)
  const stringAnchor = new THREE.Vector3(0, stringAnchorY, railZ + 0.004)

  // Tip nock caps seated directly on prod endpoints
  b.add(new THREE.SphereGeometry(limbRadius * 1.15, 8, 8), MATS.rope, {
    pos: [leftTip.x, leftTip.y, leftTip.z],
  })
  b.add(new THREE.SphereGeometry(limbRadius * 1.15, 8, 8), MATS.rope, {
    pos: [rightTip.x, rightTip.y, rightTip.z],
  })

  // Bowstring connecting exact prod tips to the rail anchor (zero gap)
  const strR = opts.stringRadius ?? 0.0028
  b.add(new THREE.TubeGeometry(new THREE.LineCurve3(leftTip, stringAnchor), 4, strR, 6, false), MATS.rope)
  b.add(new THREE.TubeGeometry(new THREE.LineCurve3(rightTip, stringAnchor), 4, strR, 6, false), MATS.rope)

  // Optional front iron stirrup connected directly to the front block
  if (opts.stirrup !== false) {
    const stirrupR = opts.stirrupRadius ?? 0.036
    b.add(new THREE.TorusGeometry(stirrupR, 0.0065, 8, 16, Math.PI), MATS.iron, {
      pos: [0, stockFront - 0.004, 0.022],
      rot: [0, 0, 0],
    })
  }

  return { prodCurve, leftTip, rightTip, stringAnchor, limbRadius, railZ }
}

export const RANGED_MAGIC_BUILDERS = {
  // === ARCOS & BESTAS (6) ===
  'arco-curto': () => {
    const b = new MeshBuilder()
    // Target Y: 0.85m–1.00m (~0.92m). Grip at (0,0,0), limbs +-Y, string on -X touching exact tips.
    const halfSpan = 0.455
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.148, -halfSpan, 0),
      new THREE.Vector3(-0.168, -halfSpan * 0.82, 0),
      new THREE.Vector3(-0.075, -halfSpan * 0.42, 0),
      new THREE.Vector3(0.0, 0.0, 0),
      new THREE.Vector3(-0.075, halfSpan * 0.42, 0),
      new THREE.Vector3(-0.168, halfSpan * 0.82, 0),
      new THREE.Vector3(-0.148, halfSpan, 0),
    ])
    const limbR = 0.0125
    b.add(new THREE.TubeGeometry(bowCurve, 34, limbR, 10, false), MATS.woodDark)

    // Leather grip wrap centered exactly at (0, 0, 0)
    b.add(new THREE.CylinderGeometry(0.0175, 0.0175, 0.115, 10), MATS.leatherGrip, { pos: [0, 0, 0] })
    for (let i = -2; i <= 2; i++) {
      b.add(new THREE.TorusGeometry(0.0178, 0.0024, 6, 12), MATS.clothBeige, {
        pos: [0, i * 0.02, 0],
        rot: [Math.PI * 0.5, 0, 0],
      })
    }

    // Tight beige bindings near both recurve tips (aligned on curve)
    addCurveWrap(b, bowCurve, 0.08, 3, 0.014, limbR, 0.0032, MATS.clothBeige)
    addCurveWrap(b, bowCurve, 0.92, 3, 0.014, limbR, 0.0032, MATS.clothBeige)

    // Exact nock points near both tips on -X (zero gap)
    const botNock = bowCurve.getPoint(0.02)
    const topNock = bowCurve.getPoint(0.98)
    b.add(new THREE.TubeGeometry(new THREE.LineCurve3(botNock, topNock), 4, 0.0026, 6, false), MATS.rope)
    return b
  },

  'arco-longo': () => {
    const b = new MeshBuilder()
    // Target Y: 1.18m–1.35m (~1.26m). Classic D-bow, grip at (0,0,0), string on -X touching tips.
    const halfSpan = 0.625
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18, -halfSpan, 0),
      new THREE.Vector3(-0.125, -halfSpan * 0.72, 0),
      new THREE.Vector3(-0.048, -halfSpan * 0.36, 0),
      new THREE.Vector3(0.0, 0.0, 0),
      new THREE.Vector3(-0.048, halfSpan * 0.36, 0),
      new THREE.Vector3(-0.125, halfSpan * 0.72, 0),
      new THREE.Vector3(-0.18, halfSpan, 0),
    ])
    const limbR = 0.014
    b.add(new THREE.TubeGeometry(bowCurve, 38, limbR, 10, false), MATS.woodLight)

    // Leather stitched grip at (0, 0, 0)
    b.add(new THREE.CylinderGeometry(0.0195, 0.0195, 0.14, 10), MATS.leather, { pos: [0, 0, 0] })
    for (let i = -2; i <= 2; i++) {
      b.add(new THREE.TorusGeometry(0.0198, 0.0024, 6, 12), MATS.clothBeige, {
        pos: [0, i * 0.024, 0],
        rot: [Math.PI * 0.5, 0, 0],
      })
    }

    // Horn/bronze nock tips aligned along limb tangents
    const yAxis = new THREE.Vector3(0, 1, 0)
    const topEnd = bowCurve.getPoint(1)
    const topTan = bowCurve.getTangent(1).normalize()
    b.add(new THREE.ConeGeometry(0.0155, 0.036, 8), MATS.bronze, {
      pos: [topEnd.x, topEnd.y, topEnd.z],
      quat: new THREE.Quaternion().setFromUnitVectors(yAxis, topTan),
    })
    const botEnd = bowCurve.getPoint(0)
    const botTan = bowCurve.getTangent(0).normalize().negate()
    b.add(new THREE.ConeGeometry(0.0155, 0.036, 8), MATS.bronze, {
      pos: [botEnd.x, botEnd.y, botEnd.z],
      quat: new THREE.Quaternion().setFromUnitVectors(yAxis, botTan),
    })

    // Bowstring touching exact tip nocks on -X (zero gap)
    const botNock = bowCurve.getPoint(0.015)
    const topNock = bowCurve.getPoint(0.985)
    b.add(new THREE.TubeGeometry(new THREE.LineCurve3(botNock, topNock), 4, 0.0028, 6, false), MATS.rope)
    return b
  },

  besta: () => {
    const b = new MeshBuilder()
    // Target Y: 0.48m–0.56m (~0.52m), X: 0.42m–0.50m (~0.46m)
    const { prodCurve, limbRadius, railZ } = addCrossbowBase(b, {
      stockBack: 0.085,
      stockFront: 0.39,
      limbSpan: 0.455,
      limbFrontY: 0.355,
      limbSweepBack: 0.095,
      limbRadius: 0.011,
      prodMat: MATS.steel,
      steelMat: MATS.steelDark,
      woodMat: MATS.wood,
      stirrup: true,
      stirrupRadius: 0.036,
    })
    // Rope lashings hugging both limb roots next to the stock (zero gap)
    addCurveWrap(b, prodCurve, 0.42, 3, 0.018, limbRadius, 0.0042, MATS.rope)
    addCurveWrap(b, prodCurve, 0.58, 3, 0.018, limbRadius, 0.0042, MATS.rope)
    // Static loaded bolt resting on the top rail
    addBoltParts(b, { length: 0.24, shaftR: 0.0038, pos: [0, 0.165, railZ + 0.008] })
    return b
  },

  'besta-de-mao': () => {
    const b = new MeshBuilder()
    // Target Y: 0.30m–0.36m (~0.33m), X: 0.26m–0.32m (~0.29m)
    const { prodCurve, limbRadius, railZ } = addCrossbowBase(b, {
      stockBack: 0.06,
      stockFront: 0.255,
      limbSpan: 0.285,
      limbFrontY: 0.228,
      limbSweepBack: 0.065,
      limbRadius: 0.009,
      prodMat: MATS.woodLight,
      steelMat: MATS.steel,
      woodMat: MATS.wood,
      stirrup: false,
    })
    // Compact side metallic brackets
    b.add(new THREE.BoxGeometry(0.044, 0.13, 0.026), MATS.steelDark, { pos: [0, 0.16, 0.024] })
    addCurveWrap(b, prodCurve, 0.08, 2, 0.02, limbRadius, 0.0034, MATS.rope)
    addCurveWrap(b, prodCurve, 0.92, 2, 0.02, limbRadius, 0.0034, MATS.rope)
    // Dual parallel bolts faithful to hand-crossbow.webp
    addBoltParts(b, { length: 0.19, shaftR: 0.0032, fletchW: 0.014, fletchLen: 0.036, pos: [-0.01, 0.085, railZ + 0.007] })
    addBoltParts(b, { length: 0.19, shaftR: 0.0032, fletchW: 0.014, fletchLen: 0.036, pos: [0.01, 0.085, railZ + 0.007] })
    return b
  },

  'besta-de-repeticao': () => {
    const b = new MeshBuilder()
    // Target Y: 0.48m–0.56m (~0.52m), X: 0.40m–0.48m (~0.44m)
    const { prodCurve, limbRadius } = addCrossbowBase(b, {
      stockBack: 0.1,
      stockFront: 0.41,
      limbSpan: 0.435,
      limbFrontY: 0.365,
      limbSweepBack: 0.095,
      limbRadius: 0.0115,
      prodMat: MATS.woodDark,
      steelMat: MATS.steelDark,
      woodMat: MATS.woodDark,
      gripMat: MATS.clothBeige,
      stirrup: false,
    })
    // Heavy rope lashings tight against the front stock sides
    addCurveWrap(b, prodCurve, 0.41, 4, 0.018, limbRadius, 0.0046, MATS.rope)
    addCurveWrap(b, prodCurve, 0.59, 4, 0.018, limbRadius, 0.0046, MATS.rope)
    // Top bolt magazine box seated directly on the stock
    b.add(new THREE.BoxGeometry(0.044, 0.21, 0.068), MATS.woodDark, { pos: [0, 0.245, 0.072] })
    b.add(new THREE.BoxGeometry(0.048, 0.215, 0.012), MATS.wood, { pos: [0, 0.245, 0.108] })
    // U-shaped cocking lever attached to both sides of the stock
    b.add(new THREE.BoxGeometry(0.008, 0.11, 0.014), MATS.steel, { pos: [-0.026, 0.095, 0.078], rot: [0.55, 0, 0] })
    b.add(new THREE.BoxGeometry(0.008, 0.11, 0.014), MATS.steel, { pos: [0.026, 0.095, 0.078], rot: [0.55, 0, 0] })
    b.add(new THREE.CylinderGeometry(0.011, 0.011, 0.064, 10), MATS.wood, {
      pos: [0, 0.052, 0.122],
      rot: [0, 0, Math.PI * 0.5],
    })
    return b
  },

  'besta-orc': () => {
    const b = new MeshBuilder()
    // Target Y: 0.50m–0.58m (~0.54m), X: 0.46m–0.54m (~0.49m).
    // ZERO floating torus rings; compact, integrated front blades mounted onto metal head.
    const { prodCurve, limbRadius, railZ } = addCrossbowBase(b, {
      stockBack: 0.09,
      stockFront: 0.365,
      limbSpan: 0.49,
      limbFrontY: 0.33,
      limbSweepBack: 0.09,
      limbRadius: 0.0125,
      prodMat: MATS.woodDark,
      steelMat: MATS.iron,
      woodMat: MATS.woodDark,
      stringRadius: 0.0038,
      stirrup: false,
    })

    // Riveted iron armor plates along the stock (faithful to orcish-crossbow.webp)
    b.add(new THREE.BoxGeometry(0.046, 0.26, 0.048), MATS.iron, { pos: [0, 0.16, 0.022] })
    b.add(new THREE.BoxGeometry(0.054, 0.085, 0.054), MATS.steelDark, { pos: [0, 0.33, 0.024] })
    b.add(new THREE.BoxGeometry(0.048, 0.055, 0.046), MATS.ironRust, { pos: [0, 0.25, 0.026] })

    // Tight multi-turn rope lashings wrapped DIRECTLY around the prod limbs (zero gap!)
    addCurveWrap(b, prodCurve, 0.37, 4, 0.018, limbRadius, 0.0046, MATS.rope)
    addCurveWrap(b, prodCurve, 0.63, 4, 0.018, limbRadius, 0.0046, MATS.rope)
    addCurveWrap(b, prodCurve, 0.1, 3, 0.016, limbRadius, 0.0038, MATS.rope)
    addCurveWrap(b, prodCurve, 0.9, 3, 0.016, limbRadius, 0.0038, MATS.rope)

    // Compact dual front melee blades firmly embedded into the front iron head (maxY ~0.455 -> total Y ~0.545m)
    const bladeGeo = makeCompactOrcBladeGeo(0.11, 0.042, 0.009)
    b.add(bladeGeo, MATS.steelDark, {
      pos: [0.02, 0.345, 0.016],
      rot: [0, 0, -0.06],
    })
    b.add(bladeGeo, MATS.steelDark, {
      pos: [-0.02, 0.345, 0.016],
      scale: [-1, 1, 1],
      rot: [0, 0, 0.06],
    })

    // Heavy iron bolt seated on the rail
    addBoltParts(b, { length: 0.22, shaftR: 0.0042, pos: [0, 0.155, railZ + 0.008] })
    return b
  },

  // === MAGIA & PERGAMINHOS (3) ===
  'pergaminho-feitico': () => {
    const b = new MeshBuilder()
    // Target Y: 0.24m–0.30m (~0.27m). Origin (0,0,0) at grip, main axis +Y.
    // Unrolled parchment sheet
    b.add(new THREE.BoxGeometry(0.175, 0.215, 0.006), MATS.doubleSidedParchment, { pos: [0, 0.065, 0] })
    // Glowing red runes flush on parchment face
    b.add(new THREE.BoxGeometry(0.115, 0.014, 0.008), MATS.runeRed, { pos: [0, 0.115, 0] })
    b.add(new THREE.BoxGeometry(0.085, 0.013, 0.008), MATS.runeRed, { pos: [0, 0.08, 0] })
    b.add(new THREE.BoxGeometry(0.105, 0.013, 0.008), MATS.runeRed, { pos: [0, 0.045, 0] })
    // Top & bottom rolled parchment cylinders
    b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.195, 12), MATS.parchmentOld, {
      pos: [0, 0.175, 0],
      rot: [0, 0, Math.PI * 0.5],
    })
    b.add(new THREE.CylinderGeometry(0.017, 0.017, 0.195, 12), MATS.parchmentOld, {
      pos: [0, -0.042, 0],
      rot: [0, 0, Math.PI * 0.5],
    })
    // Ornate bronze end caps seated on top scroll roll
    b.add(new THREE.CylinderGeometry(0.023, 0.023, 0.022, 12), MATS.bronze, {
      pos: [-0.102, 0.175, 0],
      rot: [0, 0, Math.PI * 0.5],
    })
    b.add(new THREE.CylinderGeometry(0.023, 0.023, 0.022, 12), MATS.bronze, {
      pos: [0.102, 0.175, 0],
      rot: [0, 0, Math.PI * 0.5],
    })
    // Red wax skull seal pressed directly onto lower parchment + ribbon flush against roll
    b.add(new THREE.CylinderGeometry(0.021, 0.023, 0.009, 14), MATS.waxRed, {
      pos: [0.032, -0.004, 0.006],
      rot: [Math.PI * 0.5, 0, 0],
    })
    b.add(new THREE.BoxGeometry(0.015, 0.052, 0.005), MATS.clothBeige, {
      pos: [0.032, -0.032, 0.005],
    })
    return b
  },

  'pergaminho-encantamento': () => {
    const b = new MeshBuilder()
    // Target Y: 0.24m–0.30m (~0.275m). Origin (0,0,0) at grip, pendants connected by cords!
    b.add(new THREE.BoxGeometry(0.17, 0.19, 0.006), MATS.doubleSidedParchment, { pos: [0, 0.06, 0] })
    // Top & bottom wooden rods with metallic caps
    b.add(new THREE.CylinderGeometry(0.017, 0.017, 0.22, 12), MATS.woodDark, {
      pos: [0, 0.155, 0],
      rot: [0, 0, Math.PI * 0.5],
    })
    b.add(new THREE.CylinderGeometry(0.016, 0.016, 0.21, 12), MATS.woodDark, {
      pos: [0, -0.035, 0],
      rot: [0, 0, Math.PI * 0.5],
    })
    b.add(new THREE.SphereGeometry(0.02, 10, 8), MATS.steel, { pos: [-0.112, 0.155, 0] })
    b.add(new THREE.SphereGeometry(0.02, 10, 8), MATS.steel, { pos: [0.112, 0.155, 0] })
    b.add(new THREE.SphereGeometry(0.018, 10, 8), MATS.steel, { pos: [-0.106, -0.035, 0] })
    b.add(new THREE.SphereGeometry(0.018, 10, 8), MATS.steel, { pos: [0.106, -0.035, 0] })
    // Arcane enchantment script lines flush on paper
    b.add(new THREE.BoxGeometry(0.11, 0.012, 0.008), MATS.arcaneBlue, { pos: [0, 0.095, 0] })
    b.add(new THREE.BoxGeometry(0.085, 0.012, 0.008), MATS.arcaneBlue, { pos: [0, 0.06, 0] })
    b.add(new THREE.BoxGeometry(0.1, 0.012, 0.008), MATS.purple, { pos: [0, 0.025, 0] })

    // Left & right cords connecting lower rod caps directly to tassel pendants (zero gap!)
    for (const side of [-1, 1]) {
      const cordCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.105, -0.035, 0),
        new THREE.Vector3(side * 0.11, -0.062, 0.004),
        new THREE.Vector3(side * 0.102, -0.088, 0),
      ])
      b.add(new THREE.TubeGeometry(cordCurve, 8, 0.004, 6, false), MATS.arcaneBlue)
      b.add(new THREE.OctahedronGeometry(0.016, 0), MATS.arcaneBlue, {
        pos: [side * 0.102, -0.096, 0],
        scale: [0.8, 1.15, 0.8],
      })
    }
    return b
  },

  pergaminho: () => {
    const b = new MeshBuilder()
    // Target Y: 0.24m–0.30m (~0.265m). Classic rolled scroll, origin at grip (0,0,0).
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.245, 16), MATS.parchment, { pos: [0, 0.04, 0] })
    b.add(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 16), MATS.leather, { pos: [0, 0.04, 0] })
    b.add(new THREE.CylinderGeometry(0.034, 0.034, 0.018, 16), MATS.brass, { pos: [0, 0.16, 0] })
    b.add(new THREE.CylinderGeometry(0.034, 0.034, 0.018, 16), MATS.brass, { pos: [0, -0.08, 0] })
    // Wax seal pressed onto leather band
    b.add(new THREE.CylinderGeometry(0.016, 0.017, 0.009, 12), MATS.waxRed, {
      pos: [0, 0.04, 0.032],
      rot: [Math.PI * 0.5, 0, 0],
    })
    return b
  },

  // === ITENS, MUNIÇÕES & SUPRIMENTOS (7) ===
  tocha: () => {
    const b = new MeshBuilder()
    // Target Y: 0.48m–0.58m (~0.53m). Preserves separate `Cabo` and `Chama` (emissive) nodes.
    // Tapered wooden handle from y = -0.11 to y = +0.27
    b.add(new THREE.CylinderGeometry(0.019, 0.013, 0.38, 10), MATS.woodDark, {
      pos: [0, 0.08, 0],
      nodeName: 'Cabo',
    })
    // Tight leather/rope collar bands around upper shaft
    for (let i = 0; i < 3; i++) {
      b.add(new THREE.TorusGeometry(0.021, 0.0045, 6, 12), MATS.leatherDark, {
        pos: [0, 0.21 + i * 0.015, 0],
        rot: [Math.PI * 0.5, 0, 0],
        nodeName: 'Cabo',
      })
    }
    // Oil-soaked wrapped head from y = 0.24 to y = 0.34
    b.add(new THREE.CylinderGeometry(0.033, 0.022, 0.1, 12), MATS.clothBeige, {
      pos: [0, 0.29, 0],
      nodeName: 'Cabo',
    })
    b.add(new THREE.TorusGeometry(0.028, 0.005, 6, 12), MATS.iron, {
      pos: [0, 0.275, 0],
      rot: [Math.PI * 0.5, 0, 0],
      nodeName: 'Cabo',
    })
    // Separate emissive flame node overlapping smoothly with torch head (y = 0.31 to y = 0.425 -> total ~0.535m)
    b.add(new THREE.ConeGeometry(0.042, 0.125, 10), MATS.flameOuter, {
      pos: [0, 0.365, 0],
      nodeName: 'Chama',
    })
    b.add(new THREE.ConeGeometry(0.025, 0.085, 8), MATS.flameCore, {
      pos: [0, 0.352, 0],
      nodeName: 'Chama',
    })
    return b
  },

  'bilis-de-dragao': () => {
    const b = new MeshBuilder()
    // Target Y: 0.20m–0.25m (~0.23m), diameter X/Z: 0.11m–0.14m (~0.124m).
    // Faithful to dragon-bile.webp: ribbed ceramic flask with hemp rope molded tightly onto the surface.
    const yOffset = -0.09
    const profile = [
      [0.0, 0.0],
      [0.032, 0.008],
      [0.056, 0.042],
      [0.06, 0.078],
      [0.05, 0.115],
      [0.024, 0.142],
      [0.024, 0.205],
      [0.029, 0.22],
    ]
    const pts = profile.map(([r, y]) => new THREE.Vector2(r, y))
    b.add(new THREE.LatheGeometry(pts, 20), MATS.ceramic, { pos: [0, yOffset, 0] })

    const radiusAtLocalY = (y) => {
      for (let i = 0; i < profile.length - 1; i++) {
        const [r0, y0] = profile[i]
        const [r1, y1] = profile[i + 1]
        if (y >= y0 && y <= y1) {
          const t = (y - y0) / (y1 - y0 || 1)
          return r0 + (r1 - r0) * t
        }
      }
      return 0.025
    }

    // Vertical ceramic ribs molded along the bulbous belly
    const ribCount = 12
    for (let i = 0; i < ribCount; i++) {
      const ang = (i / ribCount) * Math.PI * 2
      const ribPts = [0.015, 0.045, 0.078, 0.11, 0.132].map((ly) => {
        const r = radiusAtLocalY(ly) - 0.001
        return new THREE.Vector3(Math.cos(ang) * r, ly + yOffset, Math.sin(ang) * r)
      })
      b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribPts), 10, 0.0042, 6, false), MATS.ceramicDark)
    }

    // Tightly wound hemp rope coils around the neck (zero gap)
    for (let i = 0; i < 6; i++) {
      const ly = 0.145 + i * 0.0085
      const r = radiusAtLocalY(ly) + 0.0022
      b.add(new THREE.TorusGeometry(r, 0.0042, 6, 16), MATS.rope, {
        pos: [0, ly + yOffset, 0],
        rot: [Math.PI * 0.5, 0, 0],
      })
    }

    // Diagonal & equatorial rope sling hugging the exact surface of the ceramic bulb
    const slingPts = []
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2
      const ly = 0.08 + Math.sin(a) * 0.035
      const r = radiusAtLocalY(ly) + 0.002
      slingPts.push(new THREE.Vector3(Math.cos(a) * r, ly + yOffset, Math.sin(a) * r))
    }
    b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(slingPts, true), 28, 0.004, 6, true), MATS.rope)

    // Cloth stopper wrapped tightly over the mouth
    b.add(new THREE.CylinderGeometry(0.029, 0.026, 0.032, 12), MATS.clothBeige, {
      pos: [0, 0.21 + yOffset, 0],
    })
    return b
  },

  flecha: () => {
    const b = new MeshBuilder()
    // Target Y: 0.62m–0.72m (~0.68m). Origin (0,0,0) at tail, tip +Y.
    const shaftLen = 0.635
    b.add(new THREE.CylinderGeometry(0.0042, 0.0042, shaftLen, 8), MATS.woodLight, {
      pos: [0, shaftLen * 0.5, 0],
    })
    // Nock collar at tail
    b.add(new THREE.CylinderGeometry(0.005, 0.0048, 0.014, 8), MATS.woodDark, { pos: [0, 0.007, 0] })
    // 3 feathers attached to shaft + binding collar
    for (let i = 0; i < 3; i++) {
      b.add(new THREE.BoxGeometry(0.024, 0.085, 0.002), MATS.feather, {
        pos: [0, 0.058, 0],
        rot: [0, (i * Math.PI * 2) / 3, 0],
      })
    }
    b.add(new THREE.CylinderGeometry(0.0056, 0.0056, 0.01, 8), MATS.rope, { pos: [0, 0.104, 0] })
    // Steel arrowhead seated on shaft end (maxY ~0.68m)
    b.add(new THREE.ConeGeometry(0.013, 0.05, 4), MATS.steelBright, {
      pos: [0, shaftLen + 0.022, 0],
      rot: [0, Math.PI * 0.25, 0],
    })
    return b
  },

  virote: () => {
    const b = new MeshBuilder()
    // Target Y: 0.30m–0.36m (~0.33m). Origin (0,0,0) at tail, tip +Y.
    addBoltParts(b, {
      length: 0.33,
      shaftR: 0.0052,
      tipLen: 0.044,
      fletchLen: 0.056,
      fletchW: 0.028,
      threeFletches: true,
      pos: [0, 0, 0],
    })
    return b
  },

  agua: () => {
    const b = new MeshBuilder()
    // Faithful to water.webp: leather waterskin pouch with stitched seam, stopper & attached strap.
    const yOff = -0.075
    const skinPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.062, 0.012),
      new THREE.Vector2(0.068, 0.062),
      new THREE.Vector2(0.048, 0.125),
      new THREE.Vector2(0.022, 0.165),
      new THREE.Vector2(0.024, 0.19),
    ]
    b.add(new THREE.LatheGeometry(skinPts, 16), MATS.leather, { pos: [0, yOff, 0], scale: [1.0, 1.0, 0.62] })
    // Cork/wood stopper seated inside neck
    b.add(new THREE.CylinderGeometry(0.02, 0.017, 0.032, 10), MATS.woodDark, { pos: [0, 0.2 + yOff, 0] })
    // Side leather eyelets + attached rope strap hugging the waterskin
    b.add(new THREE.BoxGeometry(0.024, 0.028, 0.016), MATS.leatherDark, { pos: [-0.048, 0.132 + yOff, 0] })
    b.add(new THREE.BoxGeometry(0.024, 0.028, 0.016), MATS.leatherDark, { pos: [0.048, 0.132 + yOff, 0] })
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.048, 0.132 + yOff, 0),
      new THREE.Vector3(-0.074, 0.06 + yOff, 0),
      new THREE.Vector3(0.0, -0.012 + yOff, 0),
      new THREE.Vector3(0.074, 0.06 + yOff, 0),
      new THREE.Vector3(0.048, 0.132 + yOff, 0),
    ])
    b.add(new THREE.TubeGeometry(strapCurve, 22, 0.0045, 6, false), MATS.rope)
    // Front stitched leather lacing flush on belly
    for (let i = 0; i < 4; i++) {
      b.add(new THREE.BoxGeometry(0.02, 0.0045, 0.006), MATS.rope, {
        pos: [0, 0.045 + i * 0.026 + yOff, 0.038 - i * 0.004],
      })
    }
    return b
  },

  'carne-seca': () => {
    const b = new MeshBuilder()
    // Faithful to salted-meat.webp: cloth/parchment wrap cradling salted jerky strips + tight twine.
    b.add(new THREE.BoxGeometry(0.135, 0.155, 0.018), MATS.clothBeige, { pos: [0, 0.02, -0.012] })
    // Folded cloth side flaps embracing the strips
    b.add(new THREE.BoxGeometry(0.022, 0.145, 0.044), MATS.parchmentOld, { pos: [-0.062, 0.02, 0.004], rot: [0, 0.18, 0] })
    b.add(new THREE.BoxGeometry(0.022, 0.145, 0.044), MATS.parchmentOld, { pos: [0.062, 0.02, 0.004], rot: [0, -0.18, 0] })
    // Stacked jerky strips nestled inside the wrap
    const strips = [
      { pos: [-0.024, 0.022, 0.005], rot: [0, 0, 0.14], mat: MATS.meat },
      { pos: [0.016, 0.034, 0.009], rot: [0, 0, -0.1], mat: MATS.meatDark },
      { pos: [-0.005, 0.008, 0.016], rot: [0, 0, 0.24], mat: MATS.meat },
      { pos: [0.022, -0.012, 0.012], rot: [0, 0, -0.22], mat: MATS.meatDark },
    ]
    for (const s of strips) {
      b.add(new THREE.BoxGeometry(0.034, 0.118, 0.012), s.mat, { pos: s.pos, rot: s.rot })
    }
    // Tight twine band around the wrapped bundle
    b.add(new THREE.BoxGeometry(0.142, 0.009, 0.048), MATS.rope, { pos: [0, 0.02, 0.004] })
    return b
  },

  macas: () => {
    const b = new MeshBuilder()
    // Faithful to apples.webp: shallow woven wicker basket filled with green/gold/red apples.
    // Basket body
    b.add(new THREE.CylinderGeometry(0.088, 0.058, 0.062, 16), MATS.woodLight, { pos: [0, -0.005, 0] })
    b.add(new THREE.TorusGeometry(0.088, 0.009, 7, 18), MATS.wood, {
      pos: [0, 0.026, 0],
      rot: [Math.PI * 0.5, 0, 0],
    })
    b.add(new THREE.TorusGeometry(0.074, 0.005, 6, 16), MATS.woodDark, {
      pos: [0, 0.0, 0],
      rot: [Math.PI * 0.5, 0, 0],
    })
    // Apples nestled tightly inside the basket (zero floating parts)
    const apples = [
      { pos: [-0.036, 0.034, 0.024], mat: MATS.appleGreen },
      { pos: [0.036, 0.034, 0.024], mat: MATS.appleGold },
      { pos: [0.0, 0.034, -0.036], mat: MATS.appleRed },
      { pos: [-0.042, 0.032, -0.024], mat: MATS.appleRed },
      { pos: [0.042, 0.032, -0.02], mat: MATS.appleGreen },
      { pos: [0.0, 0.052, 0.004], mat: MATS.appleGold },
    ]
    for (const a of apples) {
      b.add(new THREE.SphereGeometry(0.031, 12, 10), a.mat, { pos: a.pos, scale: [1.0, 0.9, 1.0] })
      b.add(new THREE.CylinderGeometry(0.0026, 0.0032, 0.018, 6), MATS.woodDark, {
        pos: [a.pos[0], a.pos[1] + 0.028, a.pos[2]],
        rot: [0.18, 0, 0.14],
      })
      b.add(new THREE.BoxGeometry(0.018, 0.003, 0.01), MATS.leaf, {
        pos: [a.pos[0] + 0.009, a.pos[1] + 0.033, a.pos[2]],
        rot: [0.25, 0.2, 0.3],
      })
    }
    return b
  },
}

function writeGlbFromBuilder(outPath, builder) {
  const binChunks = []
  let binOffset = 0
  const bufferViews = []
  const accessors = []
  const materials = []
  const materialIndexByName = new Map()
  const meshes = []
  const nodes = []
  const rootIndices = []

  function pushTypedArray(typedArr, target, componentType, type, includeMinMax = false) {
    const buf = Buffer.from(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength)
    const pad = (4 - (buf.length % 4)) % 4
    const bvIdx = bufferViews.length
    const bv = { buffer: 0, byteOffset: binOffset, byteLength: buf.length }
    if (target) bv.target = target
    bufferViews.push(bv)
    binChunks.push(buf)
    if (pad > 0) binChunks.push(Buffer.alloc(pad))
    binOffset += buf.length + pad

    const numComp = type === 'SCALAR' ? 1 : type === 'VEC2' ? 2 : type === 'VEC3' ? 3 : 4
    const acc = { bufferView: bvIdx, componentType, count: typedArr.length / numComp, type }
    if (includeMinMax && type === 'VEC3') {
      const min = [Infinity, Infinity, Infinity]
      const max = [-Infinity, -Infinity, -Infinity]
      for (let i = 0; i < typedArr.length; i += 3) {
        if (typedArr[i] < min[0]) min[0] = typedArr[i]
        if (typedArr[i + 1] < min[1]) min[1] = typedArr[i + 1]
        if (typedArr[i + 2] < min[2]) min[2] = typedArr[i + 2]
        if (typedArr[i] > max[0]) max[0] = typedArr[i]
        if (typedArr[i + 1] > max[1]) max[1] = typedArr[i + 1]
        if (typedArr[i + 2] > max[2]) max[2] = typedArr[i + 2]
      }
      acc.min = min
      acc.max = max
    }
    const accIdx = accessors.length
    accessors.push(acc)
    return accIdx
  }

  function getMatIdx(matDef) {
    if (!materialIndexByName.has(matDef.name)) {
      materialIndexByName.set(matDef.name, materials.length)
      materials.push(matDef)
    }
    return materialIndexByName.get(matDef.name)
  }

  const grouped = new Map()
  for (const p of builder.parts) {
    const key = p.nodeName || 'Equipamento'
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key).push(p)
  }

  for (const [nodeName, parts] of grouped.entries()) {
    const primitives = []
    for (const p of parts) {
      const posArr = new Float32Array(p.geometry.attributes.position.array)
      const normArr = new Float32Array(p.geometry.attributes.normal.array)
      const posAcc = pushTypedArray(posArr, 34962, 5126, 'VEC3', true)
      const normAcc = pushTypedArray(normArr, 34962, 5126, 'VEC3', false)
      primitives.push({
        attributes: {
          POSITION: posAcc,
          NORMAL: normAcc,
        },
        material: getMatIdx(p.material),
        mode: 4,
      })
    }
    const meshIdx = meshes.length
    meshes.push({ name: nodeName, primitives })
    const nodeIdx = nodes.length
    nodes.push({ name: nodeName, mesh: meshIdx })
    rootIndices.push(nodeIdx)
  }

  const gltf = {
    asset: { version: '2.0', generator: 'vigilia-ranged-magic-builder' },
    scene: 0,
    scenes: [{ nodes: rootIndices }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binOffset }],
  }

  let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8')
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4
  if (jsonPad > 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)])

  const binBuf = Buffer.concat(binChunks)
  const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length

  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(totalLen, 8)

  const jsonHeader = Buffer.alloc(8)
  jsonHeader.writeUInt32LE(jsonBuf.length, 0)
  jsonHeader.writeUInt32LE(0x4e4f534a, 4)

  const binHeader = Buffer.alloc(8)
  binHeader.writeUInt32LE(binBuf.length, 0)
  binHeader.writeUInt32LE(0x004e4942, 4)

  fs.writeFileSync(outPath, Buffer.concat([header, jsonHeader, jsonBuf, binHeader, binBuf]))
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  let count = 0
  for (const [id, buildFn] of Object.entries(RANGED_MAGIC_BUILDERS)) {
    const outPath = path.join(OUT_DIR, `${id}.glb`)
    const builder = buildFn()
    writeGlbFromBuilder(outPath, builder)
    const kb = (fs.statSync(outPath).size / 1024).toFixed(1)
    console.log(`[ranged-magic] ${id.padEnd(24)} -> ${kb.padStart(6)} KB | parts: ${builder.parts.length}`)
    count++
  }
  console.log(`[ranged-magic] Done! Generated ${count} ranged/magic/item GLBs.`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main()
}
