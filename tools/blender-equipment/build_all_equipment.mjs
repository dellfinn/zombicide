#!/usr/bin/env node
/**
 * Reproducible procedural 3D PBR GLB generator for all 26 Zombicide: Black Plague
 * base-box equipment models in `previews/equipamentos/*.glb`.
 *
 * Each model is an independent GLB 2.0 binary with embedded PBR materials
 * (baseColorFactor, metallicFactor, roughnessFactor, optional emissiveFactor),
 * dimensions in meters, and exact canonical origins/orientations:
 *   - Melee, bows, crossbows, scrolls, torch, dragon bile: grip at (0,0,0), long axis +Y
 *   - Shield: rear handle at (0,0,0), front face +Z
 *   - Bows: limbs along +-Y, string facing -X
 *   - Arrows / Bolts: tail at (0,0,0), tip pointing +Y
 *   - Armor: centered at torso for 3D card/inventory display
 *   - Torch: keeps separate `Cabo` and `Chama` (emissive) nodes
 *
 * Usage:
 *   node tools/blender-equipment/build_all_equipment.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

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
  steel: mat('Steel', 0xb6bec8, 0.92, 0.28),
  steelBright: mat('SteelBright', 0xd6dce4, 0.95, 0.22),
  steelDark: mat('SteelDark', 0x565c66, 0.88, 0.42),
  iron: mat('Iron', 0x3b3f47, 0.82, 0.56),
  bronze: mat('Bronze', 0x9c7442, 0.86, 0.36),
  brass: mat('Brass', 0xb8964e, 0.88, 0.3),
  wood: mat('Wood', 0x6e4729, 0.0, 0.78),
  woodDark: mat('WoodDark', 0x432a17, 0.0, 0.84),
  woodLight: mat('WoodLight', 0x8f663c, 0.0, 0.74),
  leather: mat('Leather', 0x5c361e, 0.0, 0.72),
  leatherDark: mat('LeatherDark', 0x2f1d14, 0.0, 0.76),
  leatherRed: mat('LeatherRed', 0x7c2520, 0.0, 0.68),
  clothBeige: mat('ClothBeige', 0xc8b896, 0.0, 0.88),
  rope: mat('Rope', 0x9f8558, 0.0, 0.92),
  parchment: mat('Parchment', 0xd7c59d, 0.0, 0.86),
  parchmentOld: mat('ParchmentOld', 0xbfa97b, 0.0, 0.9),
  waxRed: mat('WaxRed', 0x961c18, 0.05, 0.46),
  runeRed: mat('RuneRed', 0xcc2218, 0.0, 0.4, 0xd8321c, 0.8),
  purple: mat('Purple', 0x6f3296, 0.1, 0.48, 0x7f3cb5, 0.45),
  ceramic: mat('Ceramic', 0xb5aa96, 0.0, 0.62),
  ceramicDark: mat('CeramicDark', 0x8c816f, 0.0, 0.72),
  flameCore: mat('FlameCore', 0xffd24c, 0.0, 0.25, 0xffae24, 1.0),
  flameOuter: mat('FlameOuter', 0xe8581a, 0.0, 0.35, 0xe84812, 0.95),
  waterGlass: mat('WaterGlass', 0x4b8ec2, 0.12, 0.18),
  meat: mat('Meat', 0x7a2b22, 0.0, 0.64),
  meatFat: mat('MeatFat', 0xc9a98d, 0.0, 0.68),
  appleRed: mat('AppleRed', 0xb8241e, 0.0, 0.34),
  appleGold: mat('AppleGold', 0xc95224, 0.0, 0.36),
  leaf: mat('Leaf', 0x3b6e28, 0.0, 0.66),
  feather: mat('Feather', 0xdfd8c8, 0.0, 0.88),
  chainmail: mat('Chainmail', 0x7d848f, 0.88, 0.44),
  doubleSidedLeather: { ...mat('LeatherDS', 0x5c361e, 0.0, 0.72), doubleSided: true },
  doubleSidedParchment: { ...mat('ParchmentDS', 0xd7c59d, 0.0, 0.86), doubleSided: true },
}

class MeshBuilder {
  constructor() {
    this.parts = []
  }

  add(geometry, materialDef, opts = {}) {
    const g = geometry.clone()
    if (opts.scale) g.scale(opts.scale[0], opts.scale[1], opts.scale[2])
    if (opts.rot) {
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

function makeBladeGeo(length, width, thickness, tipRatio = 0.22, fuller = true) {
  const s = new THREE.Shape()
  const hw = width * 0.5
  const shoulderY = length * (1 - tipRatio)
  s.moveTo(-hw, 0)
  s.lineTo(hw, 0)
  s.lineTo(hw * 0.92, shoulderY)
  s.lineTo(0, length)
  s.lineTo(-hw * 0.92, shoulderY)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: Math.min(width * 0.09, thickness * 0.8),
    bevelSegments: 2,
    curveSegments: 4,
  })
  g.translate(0, 0, -thickness * 0.5)
  if (fuller) {
    // Taper slightly along Z so edge looks crisp
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const edgeFactor = Math.min(1, Math.abs(x) / (hw + 1e-4))
      pos.setZ(i, z * (1 - 0.55 * edgeFactor * edgeFactor))
    }
    pos.needsUpdate = true
  }
  return g
}

function makeAxeHeadGeo(width, height, thickness) {
  const s = new THREE.Shape()
  s.moveTo(0, -height * 0.24)
  s.lineTo(width * 0.35, -height * 0.22)
  s.quadraticCurveTo(width * 0.85, -height * 0.42, width, -height * 0.48)
  s.quadraticCurveTo(width * 1.12, 0, width * 0.96, height * 0.52)
  s.quadraticCurveTo(width * 0.72, height * 0.36, width * 0.35, height * 0.2)
  s.lineTo(0, height * 0.22)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.32,
    bevelSize: thickness * 0.32,
    bevelSegments: 2,
    curveSegments: 10,
  })
  g.translate(0, 0, -thickness * 0.5)
  return g
}

function makeCurvedBowLimbGeo(halfSpan, depthX, radius, segments = 16) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -halfSpan, 0),
    new THREE.Vector3(-depthX * 0.55, -halfSpan * 0.72, 0),
    new THREE.Vector3(-depthX * 0.12, -halfSpan * 0.35, 0),
    new THREE.Vector3(0.015, 0, 0),
    new THREE.Vector3(-depthX * 0.12, halfSpan * 0.35, 0),
    new THREE.Vector3(-depthX * 0.55, halfSpan * 0.72, 0),
    new THREE.Vector3(0, halfSpan, 0),
  ])
  return new THREE.TubeGeometry(curve, segments * 2, radius, 10, false)
}

function makeRecurveBowGeo(halfSpan, depthX, radius) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(depthX * 0.15, -halfSpan, 0),
    new THREE.Vector3(-depthX * 0.72, -halfSpan * 0.82, 0),
    new THREE.Vector3(-depthX * 0.22, -halfSpan * 0.38, 0),
    new THREE.Vector3(0.012, 0, 0),
    new THREE.Vector3(-depthX * 0.22, halfSpan * 0.38, 0),
    new THREE.Vector3(-depthX * 0.72, halfSpan * 0.82, 0),
    new THREE.Vector3(depthX * 0.15, halfSpan, 0),
  ])
  return new THREE.TubeGeometry(curve, 32, radius, 10, false)
}

function makeBoltGeo(length, shaftR = 0.0045) {
  const b = new MeshBuilder()
  b.add(new THREE.CylinderGeometry(shaftR, shaftR, length, 8), MATS.woodDark, { pos: [0, length * 0.5, 0] })
  b.add(new THREE.ConeGeometry(shaftR * 2.2, 0.048, 4), MATS.steelBright, { pos: [0, length + 0.02, 0], rot: [0, Math.PI * 0.25, 0] })
  b.add(new THREE.BoxGeometry(0.026, 0.045, 0.002), MATS.feather, { pos: [0, 0.032, 0] })
  return b
}

function addCrossbowBase(b, opts = {}) {
  const stockLen = opts.stockLen ?? 0.52
  const limbSpan = opts.limbSpan ?? 0.56
  const steelMat = opts.steelMat ?? MATS.steelDark
  const woodMat = opts.woodMat ?? MATS.wood

  // Grip at origin
  b.add(new THREE.CylinderGeometry(0.019, 0.021, 0.12, 10), MATS.leatherDark, { pos: [0, 0, 0] })
  // Stock along +Y
  b.add(new THREE.BoxGeometry(0.042, stockLen, 0.052), woodMat, { pos: [0, stockLen * 0.42, 0.032] })
  // Rail groove strip
  b.add(new THREE.BoxGeometry(0.026, stockLen * 0.88, 0.012), steelMat, { pos: [0, stockLen * 0.46, 0.062] })
  // Trigger underneath
  b.add(new THREE.BoxGeometry(0.01, 0.075, 0.032), MATS.iron, { pos: [0, 0.065, -0.018], rot: [0.35, 0, 0] })
  // Bow prod across X at front
  const prodCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-limbSpan * 0.5, stockLen * 0.72, 0.04),
    new THREE.Vector3(-limbSpan * 0.25, stockLen * 0.88, 0.04),
    new THREE.Vector3(0, stockLen * 0.91, 0.04),
    new THREE.Vector3(limbSpan * 0.25, stockLen * 0.88, 0.04),
    new THREE.Vector3(limbSpan * 0.5, stockLen * 0.72, 0.04),
  ])
  b.add(new THREE.TubeGeometry(prodCurve, 22, 0.014, 8, false), steelMat)
  // Bowstring
  const stringCurve = new THREE.LineCurve3(
    new THREE.Vector3(-limbSpan * 0.49, stockLen * 0.72, 0.04),
    new THREE.Vector3(0, stockLen * 0.42, 0.062)
  )
  const stringCurveR = new THREE.LineCurve3(
    new THREE.Vector3(limbSpan * 0.49, stockLen * 0.72, 0.04),
    new THREE.Vector3(0, stockLen * 0.42, 0.062)
  )
  b.add(new THREE.TubeGeometry(stringCurve, 4, 0.0028, 6, false), MATS.rope)
  b.add(new THREE.TubeGeometry(stringCurveR, 4, 0.0028, 6, false), MATS.rope)
  // Front iron stirrup
  b.add(new THREE.TorusGeometry(0.055, 0.007, 8, 16, Math.PI), MATS.iron, {
    pos: [0, stockLen * 0.94, 0.036],
    rot: [0, 0, Math.PI],
  })
}

const EQUIPMENT_BUILDERS = {
  // === CORPO A CORPO (6) ===
  'espada-longa': () => {
    const b = new MeshBuilder()
    // Long two-handed blade (~0.98m) + fuller
    b.add(makeBladeGeo(0.98, 0.062, 0.016, 0.2), MATS.steelBright, { pos: [0, 0.145, 0] })
    b.add(new THREE.BoxGeometry(0.012, 0.62, 0.022), MATS.steelDark, { pos: [0, 0.49, 0] })
    // Curved metallic crossguard
    const guardCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.145, 0.135, 0),
      new THREE.Vector3(-0.06, 0.125, 0),
      new THREE.Vector3(0, 0.138, 0),
      new THREE.Vector3(0.06, 0.125, 0),
      new THREE.Vector3(0.145, 0.135, 0),
    ])
    b.add(new THREE.TubeGeometry(guardCurve, 16, 0.015, 8, false), MATS.steelDark)
    // Two-handed dark leather grip centered near (0,0,0)
    b.add(new THREE.CylinderGeometry(0.018, 0.02, 0.26, 12), MATS.leatherDark, { pos: [0, 0.0, 0] })
    for (let i = -3; i <= 3; i++) {
      b.add(new THREE.TorusGeometry(0.02, 0.0035, 6, 12), MATS.leather, { pos: [0, i * 0.032, 0], rot: [Math.PI * 0.5, 0, 0] })
    }
    // Rounded bronze pommel
    b.add(new THREE.SphereGeometry(0.032, 14, 12), MATS.bronze, { pos: [0, -0.15, 0] })
    return b
  },

  espada: () => {
    const b = new MeshBuilder()
    b.add(makeBladeGeo(0.71, 0.052, 0.013, 0.22), MATS.steel, { pos: [0, 0.095, 0] })
    b.add(new THREE.BoxGeometry(0.01, 0.44, 0.018), MATS.steelDark, { pos: [0, 0.34, 0] })
    // Straight twisted-look crossguard
    b.add(new THREE.BoxGeometry(0.21, 0.022, 0.028), MATS.steelDark, { pos: [0, 0.088, 0] })
    b.add(new THREE.SphereGeometry(0.018, 8, 8), MATS.steel, { pos: [-0.108, 0.088, 0] })
    b.add(new THREE.SphereGeometry(0.018, 8, 8), MATS.steel, { pos: [0.108, 0.088, 0] })
    // Dark leather grip
    b.add(new THREE.CylinderGeometry(0.017, 0.019, 0.16, 12), MATS.leatherDark, { pos: [0, 0, 0] })
    // Faceted steel pommel
    b.add(new THREE.OctahedronGeometry(0.029, 0), MATS.steelDark, { pos: [0, -0.1, 0] })
    return b
  },

  'espada-curta': () => {
    const b = new MeshBuilder()
    b.add(makeBladeGeo(0.49, 0.048, 0.012, 0.24), MATS.steelBright, { pos: [0, 0.085, 0] })
    // Compact guard
    b.add(new THREE.BoxGeometry(0.145, 0.02, 0.024), MATS.bronze, { pos: [0, 0.078, 0] })
    // Red grip with light cross straps
    b.add(new THREE.CylinderGeometry(0.016, 0.018, 0.145, 10), MATS.leatherRed, { pos: [0, 0, 0] })
    for (let i = -2; i <= 2; i++) {
      b.add(new THREE.TorusGeometry(0.018, 0.0032, 6, 10), MATS.clothBeige, {
        pos: [0, i * 0.024, 0],
        rot: [Math.PI * 0.5 + (i % 2 === 0 ? 0.3 : -0.3), 0, 0],
      })
    }
    // Circular pommel
    b.add(new THREE.CylinderGeometry(0.024, 0.024, 0.016, 14), MATS.bronze, {
      pos: [0, -0.09, 0],
      rot: [Math.PI * 0.5, 0, 0],
    })
    return b
  },

  adaga: () => {
    const b = new MeshBuilder()
    b.add(makeBladeGeo(0.25, 0.042, 0.01, 0.32), MATS.steelBright, { pos: [0, 0.072, 0] })
    b.add(new THREE.BoxGeometry(0.008, 0.13, 0.014), MATS.steelDark, { pos: [0, 0.145, 0] })
    // Pointed metal guard
    b.add(new THREE.BoxGeometry(0.105, 0.016, 0.02), MATS.steelDark, { pos: [0, 0.068, 0] })
    b.add(new THREE.ConeGeometry(0.01, 0.026, 6), MATS.steel, { pos: [-0.06, 0.068, 0], rot: [0, 0, Math.PI * 0.5] })
    b.add(new THREE.ConeGeometry(0.01, 0.026, 6), MATS.steel, { pos: [0.06, 0.068, 0], rot: [0, 0, -Math.PI * 0.5] })
    // Red leather grip with central steel ring
    b.add(new THREE.CylinderGeometry(0.014, 0.016, 0.115, 10), MATS.leatherRed, { pos: [0, 0, 0] })
    b.add(new THREE.TorusGeometry(0.0165, 0.004, 8, 12), MATS.steelBright, { pos: [0, 0, 0], rot: [Math.PI * 0.5, 0, 0] })
    b.add(new THREE.SphereGeometry(0.019, 10, 8), MATS.steelDark, { pos: [0, -0.072, 0] })
    return b
  },

  machado: () => {
    const b = new MeshBuilder()
    // Long wooden haft (~0.82m)
    b.add(new THREE.CylinderGeometry(0.017, 0.02, 0.8, 10), MATS.wood, { pos: [0, 0.25, 0] })
    // Riveted steel collar
    b.add(new THREE.CylinderGeometry(0.025, 0.024, 0.14, 10), MATS.steelDark, { pos: [0, 0.54, 0] })
    // Curved single battle axe blade (+Z front edge via rotation)
    b.add(makeAxeHeadGeo(0.21, 0.29, 0.02), MATS.steel, { pos: [0.01, 0.55, 0] })
    // Butt cap
    b.add(new THREE.CylinderGeometry(0.022, 0.019, 0.04, 10), MATS.iron, { pos: [0, -0.15, 0] })
    return b
  },

  martelo: () => {
    const b = new MeshBuilder()
    // Wooden shaft (~0.75m)
    b.add(new THREE.CylinderGeometry(0.019, 0.021, 0.72, 10), MATS.woodDark, { pos: [0, 0.22, 0] })
    // Beige cloth wrap grip
    b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 12), MATS.clothBeige, { pos: [0, 0.01, 0] })
    // Massive rectangular iron hammer head
    b.add(new THREE.BoxGeometry(0.22, 0.11, 0.11), MATS.iron, { pos: [0, 0.55, 0] })
    b.add(new THREE.BoxGeometry(0.025, 0.126, 0.126), MATS.steelDark, { pos: [-0.11, 0.55, 0] })
    b.add(new THREE.BoxGeometry(0.025, 0.126, 0.126), MATS.steelDark, { pos: [0.11, 0.55, 0] })
    b.add(new THREE.ConeGeometry(0.026, 0.065, 8), MATS.steelDark, { pos: [0, 0.63, 0] })
    b.add(new THREE.CylinderGeometry(0.024, 0.022, 0.04, 10), MATS.steelDark, { pos: [0, -0.145, 0] })
    return b
  },

  // === DEFESA & ARMADURAS (4) ===
  escudo: () => {
    const b = new MeshBuilder()
    const radius = 0.31
    // Round wooden planks face pointing +Z
    b.add(new THREE.CylinderGeometry(radius, radius, 0.03, 24), MATS.wood, {
      pos: [0, 0, 0.03],
      rot: [Math.PI * 0.5, 0, 0],
    })
    // Plank dividers
    for (let x = -0.18; x <= 0.18; x += 0.12) {
      b.add(new THREE.BoxGeometry(0.008, radius * 1.85, 0.034), MATS.woodDark, { pos: [x, 0, 0.03] })
    }
    // Outer steel rim
    b.add(new THREE.TorusGeometry(radius, 0.022, 10, 28), MATS.steelDark, { pos: [0, 0, 0.032] })
    // Central metallic boss (umbo) facing +Z
    b.add(new THREE.SphereGeometry(0.085, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), MATS.steelBright, {
      pos: [0, 0, 0.042],
      rot: [Math.PI * 0.5, 0, 0],
    })
    // Perimeter rivets
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      b.add(new THREE.SphereGeometry(0.01, 6, 6), MATS.steelBright, {
        pos: [Math.cos(a) * (radius - 0.004), Math.sin(a) * (radius - 0.004), 0.052],
      })
    }
    // Rear leather handle at origin (0,0,0)
    b.add(new THREE.BoxGeometry(0.032, 0.16, 0.024), MATS.leatherDark, { pos: [0, 0, 0] })
    return b
  },

  'armadura-de-couro': () => {
    const b = new MeshBuilder()
    b.add(new THREE.CylinderGeometry(0.22, 0.19, 0.44, 16), MATS.leather, { pos: [0, 0.02, 0], scale: [1.1, 1, 0.72] })
    // Shoulder pauldrons
    b.add(new THREE.SphereGeometry(0.11, 12, 10), MATS.leatherDark, { pos: [-0.25, 0.2, 0], scale: [1, 0.78, 0.9] })
    b.add(new THREE.SphereGeometry(0.11, 12, 10), MATS.leatherDark, { pos: [0.25, 0.2, 0], scale: [1, 0.78, 0.9] })
    // Cross straps & brass buckles
    b.add(new THREE.BoxGeometry(0.42, 0.045, 0.3), MATS.leatherDark, { pos: [0, -0.1, 0] })
    b.add(new THREE.BoxGeometry(0.06, 0.055, 0.02), MATS.brass, { pos: [0, -0.1, 0.155] })
    return b
  },

  'cota-de-malha': () => {
    const b = new MeshBuilder()
    b.add(new THREE.CylinderGeometry(0.225, 0.215, 0.52, 18), MATS.chainmail, { pos: [0, 0, 0], scale: [1.1, 1, 0.74] })
    // Sleeves / mantle
    b.add(new THREE.CylinderGeometry(0.1, 0.095, 0.2, 12), MATS.chainmail, { pos: [-0.28, 0.16, 0], rot: [0, 0, 1.1] })
    b.add(new THREE.CylinderGeometry(0.1, 0.095, 0.2, 12), MATS.chainmail, { pos: [0.28, 0.16, 0], rot: [0, 0, -1.1] })
    // Leather belt
    b.add(new THREE.BoxGeometry(0.44, 0.05, 0.32), MATS.leatherDark, { pos: [0, -0.06, 0] })
    b.add(new THREE.BoxGeometry(0.065, 0.06, 0.02), MATS.iron, { pos: [0, -0.06, 0.165] })
    return b
  },

  'armadura-de-placas': () => {
    const b = new MeshBuilder()
    // Breastplate
    b.add(new THREE.CylinderGeometry(0.24, 0.2, 0.42, 16), MATS.steelBright, { pos: [0, 0.05, 0], scale: [1.12, 1, 0.78] })
    // Gorget
    b.add(new THREE.TorusGeometry(0.125, 0.025, 10, 18), MATS.steelDark, { pos: [0, 0.26, 0], rot: [Math.PI * 0.5, 0, 0] })
    // Ornate shoulder pauldrons with brass trim
    b.add(new THREE.SphereGeometry(0.135, 14, 12), MATS.steel, { pos: [-0.28, 0.22, 0], scale: [1.1, 0.85, 0.95] })
    b.add(new THREE.SphereGeometry(0.135, 14, 12), MATS.steel, { pos: [0.28, 0.22, 0], scale: [1.1, 0.85, 0.95] })
    b.add(new THREE.TorusGeometry(0.115, 0.012, 8, 16), MATS.brass, { pos: [-0.28, 0.19, 0], rot: [Math.PI * 0.5, 0.35, 0] })
    b.add(new THREE.TorusGeometry(0.115, 0.012, 8, 16), MATS.brass, { pos: [0.28, 0.19, 0], rot: [Math.PI * 0.5, -0.35, 0] })
    // Articulated fauld segments
    for (let i = 0; i < 3; i++) {
      b.add(new THREE.CylinderGeometry(0.205 + i * 0.012, 0.215 + i * 0.012, 0.055, 16), MATS.steelDark, {
        pos: [0, -0.17 - i * 0.055, 0],
        scale: [1.1, 1, 0.74],
      })
    }
    return b
  },

  // === ARCOS & BESTAS (6) ===
  'arco-curto': () => {
    const b = new MeshBuilder()
    b.add(makeRecurveBowGeo(0.5, 0.16, 0.014), MATS.wood)
    b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 10), MATS.leatherDark, { pos: [0.01, 0, 0] })
    b.add(new THREE.CylinderGeometry(0.015, 0.015, 0.035, 8), MATS.clothBeige, { pos: [0.015, 0.48, 0] })
    b.add(new THREE.CylinderGeometry(0.015, 0.015, 0.035, 8), MATS.clothBeige, { pos: [0.015, -0.48, 0] })
    b.add(new THREE.CylinderGeometry(0.0028, 0.0028, 0.96, 6), MATS.rope, { pos: [-0.015, 0, 0] })
    return b
  },

  'arco-longo': () => {
    const b = new MeshBuilder()
    b.add(makeCurvedBowLimbGeo(0.725, 0.2, 0.016), MATS.woodLight)
    b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.15, 10), MATS.leather, { pos: [0.012, 0, 0] })
    b.add(new THREE.ConeGeometry(0.017, 0.045, 8), MATS.bronze, { pos: [0, 0.72, 0] })
    b.add(new THREE.ConeGeometry(0.017, 0.045, 8), MATS.bronze, { pos: [0, -0.72, 0], rot: [Math.PI, 0, 0] })
    b.add(new THREE.CylinderGeometry(0.003, 0.003, 1.42, 6), MATS.rope, { pos: [-0.025, 0, 0] })
    return b
  },

  besta: () => {
    const b = new MeshBuilder()
    addCrossbowBase(b, { stockLen: 0.56, limbSpan: 0.58 })
    const bolt = makeBoltGeo(0.32, 0.0045)
    for (const p of bolt.parts) b.add(p.geometry, p.material, { pos: [0, 0.22, 0.072] })
    return b
  },

  'besta-de-mao': () => {
    const b = new MeshBuilder()
    addCrossbowBase(b, { stockLen: 0.34, limbSpan: 0.34 })
    // Dual parallel bolts (faithful to card)
    const boltL = makeBoltGeo(0.24, 0.004)
    for (const p of boltL.parts) b.add(p.geometry, p.material, { pos: [-0.015, 0.11, 0.072] })
    const boltR = makeBoltGeo(0.24, 0.004)
    for (const p of boltR.parts) b.add(p.geometry, p.material, { pos: [0.015, 0.11, 0.072] })
    return b
  },

  'besta-de-repeticao': () => {
    const b = new MeshBuilder()
    addCrossbowBase(b, { stockLen: 0.56, limbSpan: 0.54, woodMat: MATS.woodDark })
    // Angled top bolt magazine box
    b.add(new THREE.BoxGeometry(0.052, 0.26, 0.095), MATS.woodDark, { pos: [0, 0.26, 0.115], rot: [-0.14, 0, 0] })
    b.add(new THREE.BoxGeometry(0.058, 0.03, 0.1), MATS.steelDark, { pos: [0, 0.37, 0.105] })
    // Metallic cocking lever on side
    b.add(new THREE.BoxGeometry(0.014, 0.22, 0.022), MATS.steel, { pos: [0.038, 0.14, 0.03], rot: [0.45, 0, 0] })
    return b
  },

  'besta-orc': () => {
    const b = new MeshBuilder()
    addCrossbowBase(b, { stockLen: 0.6, limbSpan: 0.64, steelMat: MATS.iron, woodMat: MATS.woodDark })
    // Reinforced steel plates & thick rope bindings
    b.add(new THREE.BoxGeometry(0.058, 0.28, 0.068), MATS.iron, { pos: [0, 0.28, 0.034] })
    b.add(new THREE.TorusGeometry(0.042, 0.01, 6, 10), MATS.rope, { pos: [-0.14, 0.48, 0.04], rot: [0, Math.PI * 0.5, 0] })
    b.add(new THREE.TorusGeometry(0.042, 0.01, 6, 10), MATS.rope, { pos: [0.14, 0.48, 0.04], rot: [0, Math.PI * 0.5, 0] })
    // Dual front melee blades
    b.add(makeBladeGeo(0.24, 0.055, 0.01, 0.35), MATS.steelDark, { pos: [-0.055, 0.52, 0.045], rot: [0, 0, 0.18] })
    b.add(makeBladeGeo(0.24, 0.055, 0.01, 0.35), MATS.steelDark, { pos: [0.055, 0.52, 0.045], rot: [0, 0, -0.18] })
    return b
  },

  // === MAGIA & PERGAMINHOS (3) ===
  'pergaminho-feitico': () => {
    const b = new MeshBuilder()
    // Unrolled aged parchment
    b.add(new THREE.BoxGeometry(0.24, 0.3, 0.008), MATS.doubleSidedParchment, { pos: [0, 0.1, 0] })
    // Red rune strips
    b.add(new THREE.BoxGeometry(0.16, 0.02, 0.011), MATS.runeRed, { pos: [0, 0.16, 0] })
    b.add(new THREE.BoxGeometry(0.12, 0.018, 0.011), MATS.runeRed, { pos: [0, 0.11, 0] })
    b.add(new THREE.BoxGeometry(0.15, 0.018, 0.011), MATS.runeRed, { pos: [0, 0.06, 0] })
    // Rolled top & bottom cylinders with bronze caps
    b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.27, 12), MATS.parchmentOld, { pos: [0, 0.25, 0], rot: [0, 0, Math.PI * 0.5] })
    b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.27, 12), MATS.parchmentOld, { pos: [0, -0.05, 0], rot: [0, 0, Math.PI * 0.5] })
    b.add(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 12), MATS.bronze, { pos: [-0.14, 0.25, 0], rot: [0, 0, Math.PI * 0.5] })
    b.add(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 12), MATS.bronze, { pos: [0.14, 0.25, 0], rot: [0, 0, Math.PI * 0.5] })
    // Red wax skull seal + ribbon
    b.add(new THREE.CylinderGeometry(0.028, 0.03, 0.012, 14), MATS.waxRed, { pos: [0, -0.015, 0.01], rot: [Math.PI * 0.5, 0, 0] })
    b.add(new THREE.BoxGeometry(0.018, 0.09, 0.004), MATS.waxRed, { pos: [0, -0.065, 0.01] })
    return b
  },

  'pergaminho-encantamento': () => {
    const b = new MeshBuilder()
    b.add(new THREE.BoxGeometry(0.24, 0.3, 0.008), MATS.doubleSidedParchment, { pos: [0, 0.1, 0] })
    // Rods with metallic end-caps
    b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.32, 12), MATS.woodDark, { pos: [0, 0.25, 0], rot: [0, 0, Math.PI * 0.5] })
    b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.32, 12), MATS.woodDark, { pos: [0, -0.05, 0], rot: [0, 0, Math.PI * 0.5] })
    b.add(new THREE.SphereGeometry(0.024, 10, 8), MATS.brass, { pos: [-0.165, 0.25, 0] })
    b.add(new THREE.SphereGeometry(0.024, 10, 8), MATS.brass, { pos: [0.165, 0.25, 0] })
    // Purple cords and pendant charms
    b.add(new THREE.BoxGeometry(0.14, 0.018, 0.011), MATS.purple, { pos: [0, 0.13, 0] })
    b.add(new THREE.BoxGeometry(0.1, 0.018, 0.011), MATS.purple, { pos: [0, 0.08, 0] })
    b.add(new THREE.OctahedronGeometry(0.026, 0), MATS.purple, { pos: [-0.14, -0.1, 0] })
    b.add(new THREE.OctahedronGeometry(0.026, 0), MATS.purple, { pos: [0.14, -0.1, 0] })
    return b
  },

  pergaminho: () => {
    const b = new MeshBuilder()
    // Classic rolled parchment scroll
    b.add(new THREE.CylinderGeometry(0.036, 0.036, 0.3, 16), MATS.parchment, { pos: [0, 0.06, 0] })
    b.add(new THREE.CylinderGeometry(0.038, 0.038, 0.024, 16), MATS.leather, { pos: [0, 0.06, 0] })
    b.add(new THREE.CylinderGeometry(0.04, 0.04, 0.022, 16), MATS.brass, { pos: [0, 0.21, 0] })
    b.add(new THREE.CylinderGeometry(0.04, 0.04, 0.022, 16), MATS.brass, { pos: [0, -0.09, 0] })
    b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 12), MATS.waxRed, { pos: [0, 0.06, 0.038], rot: [Math.PI * 0.5, 0, 0] })
    return b
  },

  // === ITENS, MUNIÇÕES & SUPRIMENTOS (7) ===
  tocha: () => {
    const b = new MeshBuilder()
    // Named `Cabo` node preserved per previews/equipamentos/README.md
    b.add(new THREE.CylinderGeometry(0.022, 0.016, 0.44, 10), MATS.woodDark, { pos: [0, 0.14, 0], nodeName: 'Cabo' })
    b.add(new THREE.CylinderGeometry(0.038, 0.026, 0.1, 10), MATS.clothBeige, { pos: [0, 0.38, 0], nodeName: 'Cabo' })
    b.add(new THREE.TorusGeometry(0.03, 0.008, 6, 12), MATS.iron, { pos: [0, 0.34, 0], rot: [Math.PI * 0.5, 0, 0], nodeName: 'Cabo' })
    // Separate emissive flame node
    b.add(new THREE.ConeGeometry(0.048, 0.16, 10), MATS.flameOuter, { pos: [0, 0.49, 0], nodeName: 'Chama' })
    b.add(new THREE.ConeGeometry(0.028, 0.1, 8), MATS.flameCore, { pos: [0, 0.47, 0], nodeName: 'Chama' })
    return b
  },

  'bilis-de-dragao': () => {
    const b = new MeshBuilder()
    // Bulbous ribbed beige/grey ceramic flask wrapped in hemp rope + cloth stopper
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.068, 0.008),
      new THREE.Vector2(0.092, 0.075),
      new THREE.Vector2(0.088, 0.135),
      new THREE.Vector2(0.036, 0.19),
      new THREE.Vector2(0.038, 0.24),
      new THREE.Vector2(0.045, 0.255),
    ]
    b.add(new THREE.LatheGeometry(pts, 18), MATS.ceramic, { pos: [0, -0.04, 0] })
    // Ribbed rings
    b.add(new THREE.TorusGeometry(0.09, 0.008, 6, 18), MATS.ceramicDark, { pos: [0, 0.05, 0], rot: [Math.PI * 0.5, 0, 0] })
    b.add(new THREE.TorusGeometry(0.088, 0.008, 6, 18), MATS.ceramicDark, { pos: [0, 0.095, 0], rot: [Math.PI * 0.5, 0, 0] })
    // Hemp rope wrapping
    b.add(new THREE.TorusGeometry(0.086, 0.009, 6, 18), MATS.rope, { pos: [0, 0.072, 0], rot: [Math.PI * 0.5 + 0.25, 0, 0] })
    b.add(new THREE.TorusGeometry(0.038, 0.009, 6, 14), MATS.rope, { pos: [0, 0.165, 0], rot: [Math.PI * 0.5, 0, 0] })
    // Cloth-sealed neck
    b.add(new THREE.CylinderGeometry(0.048, 0.04, 0.05, 12), MATS.clothBeige, { pos: [0, 0.22, 0] })
    return b
  },

  flecha: () => {
    const b = new MeshBuilder()
    b.add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.72, 8), MATS.woodLight, { pos: [0, 0.36, 0] })
    b.add(new THREE.ConeGeometry(0.015, 0.058, 4), MATS.steelBright, { pos: [0, 0.74, 0], rot: [0, Math.PI * 0.25, 0] })
    for (let i = 0; i < 3; i++) {
      b.add(new THREE.BoxGeometry(0.028, 0.09, 0.002), MATS.feather, {
        pos: [0, 0.055, 0],
        rot: [0, (i * Math.PI * 2) / 3, 0],
      })
    }
    return b
  },

  virote: () => makeBoltGeo(0.36, 0.0055),

  agua: () => {
    const b = new MeshBuilder()
    b.add(new THREE.CylinderGeometry(0.068, 0.075, 0.16, 14), MATS.leather, { pos: [0, 0.04, 0], scale: [1, 1, 0.78] })
    b.add(new THREE.CylinderGeometry(0.028, 0.036, 0.06, 12), MATS.waterGlass, { pos: [0, 0.145, 0] })
    b.add(new THREE.CylinderGeometry(0.026, 0.022, 0.035, 10), MATS.woodLight, { pos: [0, 0.185, 0] })
    b.add(new THREE.TorusGeometry(0.072, 0.008, 6, 14), MATS.rope, { pos: [0, 0.06, 0], rot: [Math.PI * 0.5, 0, 0] })
    return b
  },

  'carne-seca': () => {
    const b = new MeshBuilder()
    b.add(new THREE.BoxGeometry(0.11, 0.22, 0.045), MATS.meat, { pos: [0, 0.06, 0], rot: [0, 0, 0.12] })
    b.add(new THREE.BoxGeometry(0.095, 0.04, 0.05), MATS.meatFat, { pos: [0, 0.09, 0], rot: [0, 0, 0.12] })
    b.add(new THREE.TorusGeometry(0.06, 0.006, 6, 14), MATS.rope, { pos: [0, 0.04, 0], rot: [Math.PI * 0.5, 0, 0.12] })
    b.add(new THREE.TorusGeometry(0.056, 0.006, 6, 14), MATS.rope, { pos: [0, 0.11, 0], rot: [Math.PI * 0.5, 0, 0.12] })
    return b
  },

  macas: () => {
    const b = new MeshBuilder()
    const apples = [
      { pos: [-0.05, 0.045, 0.02], mat: MATS.appleRed },
      { pos: [0.052, 0.045, 0.01], mat: MATS.appleGold },
      { pos: [0.0, 0.045, -0.058], mat: MATS.appleRed },
    ]
    for (const a of apples) {
      b.add(new THREE.SphereGeometry(0.05, 12, 10), a.mat, { pos: a.pos, scale: [1, 0.92, 1] })
      b.add(new THREE.CylinderGeometry(0.004, 0.005, 0.032, 6), MATS.woodDark, {
        pos: [a.pos[0], a.pos[1] + 0.048, a.pos[2]],
        rot: [0.2, 0, 0.15],
      })
      b.add(new THREE.BoxGeometry(0.028, 0.004, 0.015), MATS.leaf, {
        pos: [a.pos[0] + 0.015, a.pos[1] + 0.058, a.pos[2]],
        rot: [0.3, 0.2, 0.35],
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

  // Group parts by optional nodeName (default: single root mesh)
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
        mode: 4, // TRIANGLES
      })
    }
    const meshIdx = meshes.length
    meshes.push({ name: nodeName, primitives })
    const nodeIdx = nodes.length
    nodes.push({ name: nodeName, mesh: meshIdx })
    rootIndices.push(nodeIdx)
  }

  const gltf = {
    asset: { version: '2.0', generator: 'vigilia-equipment-builder' },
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
  for (const [id, buildFn] of Object.entries(EQUIPMENT_BUILDERS)) {
    const outPath = path.join(OUT_DIR, `${id}.glb`)
    const builder = buildFn()
    writeGlbFromBuilder(outPath, builder)
    const kb = (fs.statSync(outPath).size / 1024).toFixed(1)
    console.log(`[equipment] ${id.padEnd(24)} -> ${kb.padStart(6)} KB | parts: ${builder.parts.length}`)
    count++
  }
  console.log(`[equipment] Done! Generated ${count} independent equipment GLBs.`)
}

main()
