#!/usr/bin/env node
/**
 * Procedural 3D PBR GLB builder for the 10 melee weapons, shield, and armor models
 * in `previews/equipamentos/*.glb`.
 *
 * Calibrated to real-world proportions coherent with the 6 hero models (1.37m–1.92m)
 * and faithful to the official equipment cards in `references/cards/clean/equipment/`.
 *
 * Shared Contract (meters):
 *   - adaga:              length Y 0.32–0.40m | grip at (0,0,0), blade +Y, width X, thickness Z
 *   - espada-curta:       length Y 0.58–0.68m | grip at (0,0,0), blade +Y, width X, thickness Z
 *   - espada:             length Y 0.82–0.92m | grip at (0,0,0), blade +Y, width X, thickness Z
 *   - espada-longa:       length Y 1.08–1.20m | grip at (0,0,0), blade +Y, width X, thickness Z
 *   - machado:            length Y 0.68–0.78m | grip at (0,0,0), head +Y, blade +X, thickness Z
 *   - martelo:            length Y 0.65–0.75m | grip at (0,0,0), head +Y, width X, thickness Z
 *   - escudo:             diameter X/Y 0.52–0.60m, depth Z < 0.08m | rear handle at (0,0,0), front +Z
 *   - armadura-de-couro:  centered torso, width X 0.42–0.50m, height Y 0.48–0.56m
 *   - cota-de-malha:      centered torso, width X 0.42–0.50m, height Y 0.48–0.56m
 *   - armadura-de-placas: centered torso, width X 0.42–0.50m, height Y 0.48–0.56m
 *
 * Usage:
 *   node tools/blender-equipment/build_melee_defense_models.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '../..')
const OUT_DIR = path.join(ROOT_DIR, 'previews/equipamentos')

function mat(name, hex, metallic = 0.0, roughness = 0.65) {
  const c = new THREE.Color(hex)
  return {
    name,
    pbrMetallicRoughness: {
      baseColorFactor: [c.r, c.g, c.b, 1.0],
      metallicFactor: metallic,
      roughnessFactor: roughness,
    },
    doubleSided: false,
  }
}

const MATS = {
  steel: mat('Steel', 0xb2bbc6, 0.92, 0.28),
  steelBright: mat('SteelBright', 0xd2d9e2, 0.95, 0.22),
  steelDark: mat('SteelDark', 0x58606b, 0.88, 0.40),
  steelGothic: mat('SteelGothic', 0x707884, 0.90, 0.30),
  iron: mat('Iron', 0x41464f, 0.84, 0.52),
  bronze: mat('Bronze', 0x9f7541, 0.86, 0.34),
  bronzeDark: mat('BronzeDark', 0x6c4c34, 0.78, 0.42),
  brass: mat('Brass', 0xb7964d, 0.88, 0.30),
  wood: mat('Wood', 0x734b2b, 0.0, 0.78),
  woodDark: mat('WoodDark', 0x482c18, 0.0, 0.84),
  woodPlank: mat('WoodPlank', 0x7b5234, 0.0, 0.76),
  leather: mat('Leather', 0x6b3e22, 0.0, 0.72),
  leatherDark: mat('LeatherDark', 0x2c1c14, 0.0, 0.76),
  leatherOlive: mat('LeatherOlive', 0x4b4232, 0.0, 0.76),
  leatherRed: mat('LeatherRed', 0x7c231e, 0.0, 0.68),
  leatherTrim: mat('LeatherTrim', 0x9b8e7b, 0.0, 0.80),
  clothBeige: mat('ClothBeige', 0xd1c19f, 0.0, 0.86),
  chainmail: mat('Chainmail', 0x6f747e, 0.86, 0.48),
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
        new THREE.Euler(opts.rot[0], opts.rot[1], opts.rot[2], 'XYZ'),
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
 * Tapered double-edged diamond-section blade along +Y, width along X, thickness along Z.
 * Base sits at y = 0, tip at y = length.
 */
function makeTaperedBladeGeo(length, baseWidth, tipWidth, thickness, tipRatio = 0.2) {
  const s = new THREE.Shape()
  const hw0 = baseWidth * 0.5
  const hw1 = tipWidth * 0.5
  const shoulderY = length * (1 - tipRatio)

  s.moveTo(-hw0, 0)
  s.lineTo(hw0, 0)
  s.lineTo(hw1, shoulderY)
  s.lineTo(0, length)
  s.lineTo(-hw1, shoulderY)
  s.closePath()

  const g = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.25,
    bevelSize: Math.min(baseWidth * 0.04, thickness * 0.45),
    bevelSegments: 2,
    curveSegments: 4,
  })
  g.translate(0, 0, -thickness * 0.5)

  // Sculpt crisp diamond cross-section so cutting edges are thin and spine is sturdy
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const tY = Math.max(0, Math.min(1, y / Math.max(length, 1e-4)))
    const localHalfW =
      y <= shoulderY
        ? hw0 + (hw1 - hw0) * (y / Math.max(shoulderY, 1e-4))
        : hw1 * (1 - (y - shoulderY) / Math.max(length - shoulderY, 1e-4))
    const edgeFactor = Math.min(1, Math.abs(x) / Math.max(localHalfW, 1e-4))
    const distalTaper = 1 - 0.35 * tY
    const edgeTaper = 1 - 0.72 * Math.pow(edgeFactor, 1.35)
    pos.setZ(i, z * distalTaper * edgeTaper)
  }
  pos.needsUpdate = true
  return g
}

/**
 * Bearded medieval battle-axe blade extending along +X, cutting edge curving from bottom to top.
 * Root sits at x = 0 (embedded inside steel socket).
 */
function makeBeardedAxeBladeGeo(width, height, thickness) {
  const s = new THREE.Shape()
  // Socket junction on left (x = 0)
  s.moveTo(0, -height * 0.14)
  // Neck curving smoothly into the bearded lower heel
  s.quadraticCurveTo(width * 0.48, -height * 0.22, width * 0.26, -height * 0.56)
  // Sweeping crescent cutting edge (+X)
  s.quadraticCurveTo(width * 0.92, -height * 0.46, width * 1.0, height * 0.02)
  s.quadraticCurveTo(width * 1.04, height * 0.34, width * 0.96, height * 0.46)
  // Upper concave spine returning to socket top
  s.quadraticCurveTo(width * 0.52, height * 0.28, 0, height * 0.34)
  s.closePath()

  const g = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.28,
    bevelSize: thickness * 0.25,
    bevelSegments: 2,
    curveSegments: 12,
  })
  g.translate(0, 0, -thickness * 0.5)

  // Taper Z toward the +X cutting edge for a realistic forged bevel
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const edgeT = Math.max(0, Math.min(1, x / Math.max(width, 1e-4)))
    pos.setZ(i, z * (1 - 0.76 * edgeT * edgeT))
  }
  pos.needsUpdate = true
  return g
}

/**
 * Contoured medieval torso shell (oval cylinder tapered from chest to waist).
 */
function makeTorsoGeo(chestRx, waistRx, chestRz, waistRz, height, radialSegments = 20) {
  const g = new THREE.CylinderGeometry(1, 1, height, radialSegments, 6, false)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const t = (y + height * 0.5) / height // 0 = bottom, 1 = top
    // Slight athletic taper: narrower at waist (t ~ 0.25), fuller at chest (t ~ 0.78)
    const waistCurve = 0.5 - 0.5 * Math.cos(Math.min(1, Math.max(0, (t - 0.12) / 0.78)) * Math.PI)
    const rx = waistRx + (chestRx - waistRx) * waistCurve
    const rz = waistRz + (chestRz - waistRz) * waistCurve
    // Slightly flatter back (-Z) and fuller chest (+Z)
    const zScale = z >= 0 ? rz * 1.06 : rz * 0.94
    pos.setXYZ(i, x * rx, y, z * zScale)
  }
  pos.needsUpdate = true
  return g
}

export const MELEE_DEFENSE_BUILDERS = {
  // ===========================================================================
  // CORPO A CORPO (6)
  // ===========================================================================

  /**
   * Espada Longa (great-sword.webp)
   * Target length Y: ~1.14m (contract: 1.08–1.20m), grip centered at (0,0,0).
   */
  'espada-longa': () => {
    const b = new MeshBuilder()

    // Two-handed dark leather grip: y in [-0.125, +0.125] (length 0.25m)
    b.add(new THREE.CylinderGeometry(0.014, 0.0155, 0.25, 14), MATS.leatherDark, { pos: [0, 0, 0] })
    // Central raised waist ring (visible in great-sword.webp)
    b.add(new THREE.TorusGeometry(0.0155, 0.0032, 8, 14), MATS.leather, {
      pos: [0, 0, 0],
      rot: [Math.PI * 0.5, 0, 0],
    })
    // Tight leather cord wraps flush with grip
    for (const y of [-0.095, -0.065, -0.035, 0.035, 0.065, 0.095]) {
      b.add(new THREE.TorusGeometry(0.0148, 0.0018, 6, 12), MATS.leather, {
        pos: [0, y, 0],
        rot: [Math.PI * 0.5, 0, 0],
      })
    }

    // Bronze stepped collar & teardrop pommel: y in [-0.170, -0.118]
    b.add(new THREE.CylinderGeometry(0.0165, 0.013, 0.022, 12), MATS.bronze, { pos: [0, -0.128, 0] })
    b.add(new THREE.SphereGeometry(0.0205, 14, 12), MATS.bronze, {
      pos: [0, -0.152, 0],
      scale: [1.0, 0.92, 0.88],
    })
    b.add(new THREE.TorusGeometry(0.017, 0.0028, 8, 12), MATS.brass, {
      pos: [0, -0.138, 0],
      rot: [Math.PI * 0.5, 0, 0],
    })

    // Curved steel crossguard with upturned quillon tips and central diamond langet
    const guardCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.108, 0.148, 0),
      new THREE.Vector3(-0.068, 0.128, 0),
      new THREE.Vector3(0, 0.126, 0),
      new THREE.Vector3(0.068, 0.128, 0),
      new THREE.Vector3(0.108, 0.148, 0),
    ])
    b.add(new THREE.TubeGeometry(guardCurve, 18, 0.0085, 8, false), MATS.steelDark)
    // Flared quillon tips
    b.add(new THREE.BoxGeometry(0.014, 0.016, 0.012), MATS.steel, {
      pos: [-0.108, 0.151, 0],
      rot: [0, 0, 0.35],
    })
    b.add(new THREE.BoxGeometry(0.014, 0.016, 0.012), MATS.steel, {
      pos: [0.108, 0.151, 0],
      rot: [0, 0, -0.35],
    })
    // Central diamond collar / langet overlapping grip top & blade base
    b.add(new THREE.CylinderGeometry(0.022, 0.018, 0.036, 4), MATS.steel, {
      pos: [0, 0.132, 0],
      rot: [0, Math.PI * 0.25, 0],
      scale: [1.25, 1.0, 0.62],
    })

    // Long slender double-edged steel blade: starts inside guard at y = 0.125, tip at y = 0.975 (0.85m blade)
    b.add(makeTaperedBladeGeo(0.85, 0.048, 0.030, 0.008, 0.18), MATS.steelBright, { pos: [0, 0.125, 0] })
    // Subtle dark fuller embedded cleanly inside blade center
    b.add(new THREE.BoxGeometry(0.011, 0.62, 0.0086), MATS.steelDark, { pos: [0, 0.455, 0] })

    return b
  },

  /**
   * Espada (sword.webp)
   * Target length Y: ~0.87m (contract: 0.82–0.92m), grip centered at (0,0,0).
   */
  espada: () => {
    const b = new MeshBuilder()

    // Single-handed dark olive-brown leather grip: y in [-0.075, +0.075] (0.15m)
    b.add(new THREE.CylinderGeometry(0.0135, 0.0145, 0.15, 14), MATS.leatherOlive, { pos: [0, 0, 0] })
    for (const y of [-0.056, -0.028, 0, 0.028, 0.056]) {
      b.add(new THREE.TorusGeometry(0.0144, 0.0022, 6, 12), MATS.leatherDark, {
        pos: [0, y, 0],
        rot: [Math.PI * 0.5 + 0.16, 0, 0],
      })
    }

    // Faceted steel pear/octagonal pommel: y in [-0.112, -0.070]
    b.add(new THREE.CylinderGeometry(0.0145, 0.012, 0.014, 10), MATS.steelDark, { pos: [0, -0.076, 0] })
    b.add(new THREE.OctahedronGeometry(0.0195, 0), MATS.steelDark, {
      pos: [0, -0.094, 0],
      scale: [0.96, 1.0, 0.82],
    })
    b.add(new THREE.SphereGeometry(0.0055, 8, 6), MATS.steel, { pos: [0, -0.110, 0] })

    // Straight slender crossguard with twisted look and flared end caps: y = 0.078
    b.add(new THREE.BoxGeometry(0.164, 0.012, 0.016), MATS.steelDark, { pos: [0, 0.078, 0] })
    // Central bolster overlapping grip & blade
    b.add(new THREE.BoxGeometry(0.052, 0.020, 0.020), MATS.steel, { pos: [0, 0.078, 0] })
    // Twisted ribs along quillons
    for (const x of [-0.058, -0.044, 0.044, 0.058]) {
      b.add(new THREE.TorusGeometry(0.0085, 0.0024, 6, 10), MATS.steel, {
        pos: [x, 0.078, 0],
        rot: [0, Math.PI * 0.5, 0.35],
      })
    }
    // Flared square quillon caps
    b.add(new THREE.BoxGeometry(0.016, 0.017, 0.017), MATS.steel, { pos: [-0.084, 0.078, 0] })
    b.add(new THREE.BoxGeometry(0.016, 0.017, 0.017), MATS.steel, { pos: [0.084, 0.078, 0] })

    // Classic tapering arming sword blade: y = 0.078 to 0.758 (0.68m blade) -> total Y = 0.870m
    b.add(makeTaperedBladeGeo(0.68, 0.043, 0.026, 0.0072, 0.2), MATS.steel, { pos: [0, 0.078, 0] })
    b.add(new THREE.BoxGeometry(0.0095, 0.47, 0.0078), MATS.steelDark, { pos: [0, 0.33, 0] })

    return b
  },

  /**
   * Espada Curta (short-sword.webp)
   * Target length Y: ~0.63m (contract: 0.58–0.68m), grip centered at (0,0,0).
   */
  'espada-curta': () => {
    const b = new MeshBuilder()

    // Crimson leather grip with beige criss-cross straps: y in [-0.065, +0.065]
    b.add(new THREE.CylinderGeometry(0.0128, 0.0138, 0.13, 12), MATS.leatherRed, { pos: [0, 0, 0] })
    for (let i = -2; i <= 2; i++) {
      b.add(new THREE.TorusGeometry(0.0138, 0.0022, 6, 10), MATS.clothBeige, {
        pos: [0, i * 0.021, 0],
        rot: [Math.PI * 0.5 + 0.34, 0, 0],
      })
      b.add(new THREE.TorusGeometry(0.0138, 0.0022, 6, 10), MATS.clothBeige, {
        pos: [0, i * 0.021, 0],
        rot: [Math.PI * 0.5 - 0.34, 0, 0],
      })
    }

    // Steel disc / wheel pommel (faithful to short-sword.webp): y in [-0.104, -0.062]
    b.add(new THREE.CylinderGeometry(0.013, 0.011, 0.014, 10), MATS.steelDark, { pos: [0, -0.068, 0] })
    b.add(new THREE.CylinderGeometry(0.019, 0.019, 0.013, 16), MATS.steel, {
      pos: [0, -0.085, 0],
      rot: [Math.PI * 0.5, 0, 0],
    })
    b.add(new THREE.TorusGeometry(0.012, 0.0025, 6, 14), MATS.steelDark, {
      pos: [0, -0.085, 0.006],
    })
    b.add(new THREE.TorusGeometry(0.012, 0.0025, 6, 14), MATS.steelDark, {
      pos: [0, -0.085, -0.006],
    })

    // Steel flat quillons + rounded lobed central bolster (distinctive feature of short-sword.webp)
    b.add(new THREE.BoxGeometry(0.116, 0.011, 0.013), MATS.steel, { pos: [0, 0.068, 0] })
    b.add(new THREE.SphereGeometry(0.0155, 10, 8), MATS.steelBright, {
      pos: [-0.012, 0.070, 0],
      scale: [1.0, 0.9, 0.72],
    })
    b.add(new THREE.SphereGeometry(0.0155, 10, 8), MATS.steelBright, {
      pos: [0.012, 0.070, 0],
      scale: [1.0, 0.9, 0.72],
    })
    b.add(new THREE.BoxGeometry(0.028, 0.020, 0.018), MATS.steelDark, { pos: [0, 0.068, 0] })

    // Crisp straight short-sword blade: y = 0.068 to 0.526 (0.458m blade) -> total Y = 0.630m
    b.add(makeTaperedBladeGeo(0.458, 0.036, 0.024, 0.0065, 0.22), MATS.steelBright, { pos: [0, 0.068, 0] })
    b.add(new THREE.BoxGeometry(0.008, 0.32, 0.0071), MATS.steelDark, { pos: [0, 0.24, 0] })

    return b
  },

  /**
   * Adaga (dagger.webp)
   * Target length Y: ~0.36m (contract: 0.32–0.40m), grip centered at (0,0,0).
   */
  adaga: () => {
    const b = new MeshBuilder()

    // Deep red leather grip with central steel ring: y in [-0.050, +0.050] (0.10m)
    b.add(new THREE.CylinderGeometry(0.0112, 0.0122, 0.10, 12), MATS.leatherRed, { pos: [0, 0, 0] })
    // Prominent central steel grip ring (visible in dagger.webp)
    b.add(new THREE.CylinderGeometry(0.0142, 0.0142, 0.014, 12), MATS.steelBright, { pos: [0, -0.004, 0] })
    // Lower collar + tapered steel pommel: y in [-0.084, -0.046]
    b.add(new THREE.CylinderGeometry(0.0135, 0.015, 0.012, 12), MATS.steel, { pos: [0, -0.052, 0] })
    b.add(new THREE.CylinderGeometry(0.0145, 0.0185, 0.022, 12), MATS.steelDark, { pos: [0, -0.068, 0] })
    b.add(new THREE.SphereGeometry(0.013, 10, 8), MATS.steel, {
      pos: [0, -0.077, 0],
      scale: [1.1, 0.65, 0.9],
    })

    // Forward-swept pointed steel crossguard (dagger.webp): y ~ 0.055
    const guardCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.046, 0.076, 0),
      new THREE.Vector3(-0.026, 0.056, 0),
      new THREE.Vector3(0, 0.052, 0),
      new THREE.Vector3(0.026, 0.056, 0),
      new THREE.Vector3(0.046, 0.076, 0),
    ])
    b.add(new THREE.TubeGeometry(guardCurve, 16, 0.0052, 8, false), MATS.steel)
    // Pointed diamond quillon finials
    b.add(new THREE.ConeGeometry(0.0062, 0.015, 4), MATS.steelBright, {
      pos: [-0.049, 0.080, 0],
      rot: [0, 0, 0.58],
    })
    b.add(new THREE.ConeGeometry(0.0062, 0.015, 4), MATS.steelBright, {
      pos: [0.049, 0.080, 0],
      rot: [0, 0, -0.58],
    })
    // Central diamond guard boss overlapping grip top & blade base
    b.add(new THREE.CylinderGeometry(0.016, 0.014, 0.022, 4), MATS.steelBright, {
      pos: [0, 0.055, 0],
      rot: [0, Math.PI * 0.25, 0],
      scale: [1.15, 1.0, 0.65],
    })

    // Broad triangular dagger blade: y = 0.052 to 0.276 (0.224m blade) -> total Y = 0.360m
    b.add(makeTaperedBladeGeo(0.224, 0.034, 0.016, 0.0054, 0.32), MATS.steelBright, { pos: [0, 0.052, 0] })
    // Short triangular base fuller
    b.add(new THREE.BoxGeometry(0.007, 0.095, 0.0058), MATS.steelDark, { pos: [0, 0.11, 0] })

    return b
  },

  /**
   * Machado (axe.webp)
   * Target length Y: ~0.73m (contract: 0.68–0.78m), grip centered at (0,0,0).
   */
  machado: () => {
    const b = new MeshBuilder()

    // Gently contoured wooden haft: y in [-0.180, +0.545] (0.725m)
    // Grip zone covers (0, 0, 0) cleanly
    const haftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.006, -0.180, 0),
      new THREE.Vector3(-0.002, -0.090, 0),
      new THREE.Vector3(0.0, 0.0, 0),
      new THREE.Vector3(0.002, 0.180, 0),
      new THREE.Vector3(0.001, 0.380, 0),
      new THREE.Vector3(0.0, 0.542, 0),
    ])
    b.add(new THREE.TubeGeometry(haftCurve, 20, 0.0155, 12, false), MATS.wood)
    // Rounded wooden butt end & top cap
    b.add(new THREE.SphereGeometry(0.0155, 10, 8), MATS.woodDark, {
      pos: [-0.006, -0.180, 0],
      scale: [1.0, 0.65, 1.0],
    })
    b.add(new THREE.CylinderGeometry(0.016, 0.0155, 0.016, 12), MATS.woodDark, { pos: [0, 0.540, 0] })

    // Steel socket collar wrapping upper haft: y in [0.445, 0.548]
    b.add(new THREE.BoxGeometry(0.044, 0.102, 0.036), MATS.steelDark, { pos: [0.002, 0.497, 0] })
    // Side socket rivets (visible in axe.webp)
    b.add(new THREE.SphereGeometry(0.006, 8, 6), MATS.steelBright, { pos: [0.004, 0.515, 0.018] })
    b.add(new THREE.SphereGeometry(0.006, 8, 6), MATS.steelBright, { pos: [0.004, 0.515, -0.018] })

    // Riveted steel langet strip descending down +X side of haft below socket (axe.webp)
    b.add(new THREE.BoxGeometry(0.012, 0.115, 0.022), MATS.steelDark, { pos: [0.016, 0.398, 0] })
    b.add(new THREE.SphereGeometry(0.0048, 8, 6), MATS.steelBright, { pos: [0.021, 0.422, 0] })
    b.add(new THREE.SphereGeometry(0.0048, 8, 6), MATS.steelBright, { pos: [0.021, 0.372, 0] })

    // Bearded crescent battle-axe blade extending along +X, anchored inside socket
    b.add(makeBeardedAxeBladeGeo(0.165, 0.188, 0.011), MATS.steel, { pos: [0.008, 0.468, 0] })
    // Bright bevelled edge highlight strip along the crescent belly
    b.add(makeBeardedAxeBladeGeo(0.168, 0.186, 0.005), MATS.steelBright, { pos: [0.008, 0.468, 0] })

    return b
  },

  /**
   * Martelo (hammer.webp)
   * Target length Y: ~0.70m (contract: 0.65–0.75m), grip centered at (0,0,0).
   */
  martelo: () => {
    const b = new MeshBuilder()

    // Straight dark brown wooden shaft: y in [-0.182, +0.512]
    b.add(new THREE.CylinderGeometry(0.0165, 0.0155, 0.694, 12), MATS.woodDark, { pos: [0, 0.165, 0] })
    // Rounded wooden butt end
    b.add(new THREE.SphereGeometry(0.0155, 10, 8), MATS.woodDark, {
      pos: [0, -0.182, 0],
      scale: [1.0, 0.55, 1.0],
    })
    // Protruding wooden tenon wedge on top of the hammer head (matches hammer.webp)
    b.add(new THREE.BoxGeometry(0.036, 0.018, 0.026), MATS.wood, { pos: [0, 0.509, 0] })

    // Cream/beige cloth bandage grip wrap centered at (0,0,0): y in [-0.095, +0.095]
    b.add(new THREE.CylinderGeometry(0.0185, 0.0182, 0.19, 14), MATS.clothBeige, { pos: [0, 0, 0] })
    for (const y of [-0.075, -0.045, -0.015, 0.015, 0.045, 0.075]) {
      b.add(new THREE.TorusGeometry(0.0184, 0.0024, 6, 12), MATS.leatherTrim, {
        pos: [0, y, 0],
        rot: [Math.PI * 0.5 + 0.12, 0, 0],
      })
    }

    // Proportional chamfered rectangular iron hammer head: centered at y = 0.458
    // Width 0.164m (X), height 0.086m (Y), depth 0.082m (Z)
    b.add(new THREE.BoxGeometry(0.148, 0.086, 0.082), MATS.iron, { pos: [0, 0.458, 0] })
    // Chamfered steel striking faces on both ends
    b.add(new THREE.BoxGeometry(0.016, 0.080, 0.076), MATS.steel, { pos: [-0.076, 0.458, 0] })
    b.add(new THREE.BoxGeometry(0.016, 0.080, 0.076), MATS.steel, { pos: [0.076, 0.458, 0] })
    // Subtle forged edge bevel bands
    b.add(new THREE.BoxGeometry(0.152, 0.010, 0.084), MATS.steelDark, { pos: [0, 0.496, 0] })
    b.add(new THREE.BoxGeometry(0.152, 0.010, 0.084), MATS.steelDark, { pos: [0, 0.420, 0] })

    return b
  },

  // ===========================================================================
  // ESCUDO & ARMADURAS (4)
  // ===========================================================================

  /**
   * Escudo (shield.webp)
   * Target diameter X/Y: ~0.56m (contract: 0.52–0.60m), total thickness Z < 0.08m (~0.071m).
   * Origin (0,0,0) at rear internal handle, flush against wooden board, front face +Z.
   */
  escudo: () => {
    const b = new MeshBuilder()
    const discRadius = 0.268

    // Rear internal leather handle centered at origin (0, 0, 0): z in [-0.010, +0.008]
    b.add(new THREE.BoxGeometry(0.026, 0.145, 0.018), MATS.leatherDark, { pos: [0, 0, -0.001] })
    // Horizontal leather mounting brackets flush against rear face of wood: z in [0.002, 0.009]
    b.add(new THREE.BoxGeometry(0.12, 0.026, 0.007), MATS.leather, { pos: [0, 0.062, 0.0055] })
    b.add(new THREE.BoxGeometry(0.12, 0.026, 0.007), MATS.leather, { pos: [0, -0.062, 0.0055] })

    // Round wooden board flush behind handle: z in [0.006, 0.024] (thickness 0.018m)
    b.add(new THREE.CylinderGeometry(discRadius, discRadius, 0.018, 28), MATS.woodPlank, {
      pos: [0, 0, 0.015],
      rot: [Math.PI * 0.5, 0, 0],
    })

    // Vertical wooden plank seam dividers clipped cleanly inside disc radius
    for (const x of [-0.155, -0.052, 0.052, 0.155]) {
      const chordLen = 2 * Math.sqrt(Math.max(0.01, discRadius * discRadius - x * x)) - 0.008
      b.add(new THREE.BoxGeometry(0.0055, chordLen, 0.0195), MATS.woodDark, { pos: [x, 0, 0.015] })
    }

    // Outer steel rim band: outer radius 0.280m -> diameter 0.560m, z in [0.0045, 0.0265]
    b.add(new THREE.TorusGeometry(0.269, 0.011, 10, 32), MATS.steelDark, { pos: [0, 0, 0.0155] })

    // 16 low-profile steel perimeter rivets seated cleanly into the rim
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      b.add(new THREE.SphereGeometry(0.0046, 8, 6), MATS.steelBright, {
        pos: [Math.cos(a) * 0.269, Math.sin(a) * 0.269, 0.0255],
        scale: [1.0, 1.0, 0.55],
      })
    }

    // Central dark-steel boss flange (ring plate): z in [0.022, 0.029]
    b.add(new THREE.CylinderGeometry(0.088, 0.090, 0.007, 22), MATS.steelDark, {
      pos: [0, 0, 0.0255],
      rot: [Math.PI * 0.5, 0, 0],
    })
    // 4 small rivets on the boss flange (exact match to shield.webp)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2
      b.add(new THREE.SphereGeometry(0.0052, 8, 6), MATS.steelBright, {
        pos: [Math.cos(a) * 0.068, Math.sin(a) * 0.068, 0.029],
        scale: [1.0, 1.0, 0.6],
      })
    }

    // Central metallic umbo dome facing +Z: base at z = 0.027, peak at z = 0.060 -> total Z = 0.070m < 0.08m
    b.add(new THREE.SphereGeometry(0.052, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), MATS.steelBright, {
      pos: [0, 0, 0.027],
      rot: [Math.PI * 0.5, 0, 0],
      scale: [1.0, 0.64, 1.0],
    })

    return b
  },

  /**
   * Armadura de Couro (leather-armor.webp)
   * Centered on torso, width X ~0.47m (0.42–0.50m), height Y ~0.51m (0.48–0.56m).
   */
  'armadura-de-couro': () => {
    const b = new MeshBuilder()

    // Quilted brown leather torso cuirass: y in [-0.245, +0.235], width X ~0.30m, depth Z ~0.22m
    b.add(makeTorsoGeo(0.150, 0.132, 0.114, 0.102, 0.48, 20), MATS.leather, { pos: [0, -0.005, 0] })

    // Collar stitched beige rim: y top ~ +0.254 -> total height ~0.508m
    b.add(new THREE.TorusGeometry(0.084, 0.013, 8, 18), MATS.clothBeige, {
      pos: [0, 0.240, 0],
      rot: [Math.PI * 0.5, 0, 0],
      scale: [1.08, 0.92, 1.0],
    })

    // Short fitted quilted sleeves angled downward: X spans ~[-0.238, +0.238] -> width ~0.476m
    for (const sign of [-1, 1]) {
      b.add(new THREE.CylinderGeometry(0.056, 0.048, 0.125, 14), MATS.leather, {
        pos: [sign * 0.156, 0.125, 0],
        rot: [0, 0, sign * -0.62],
        scale: [1.0, 1.0, 0.92],
      })
      // Shoulder seam strap (grey-beige trim around armhole, visible in leather-armor.webp)
      b.add(new THREE.TorusGeometry(0.060, 0.009, 8, 14), MATS.leatherTrim, {
        pos: [sign * 0.132, 0.155, 0],
        rot: [0, Math.PI * 0.5, sign * 0.32],
      })
      // Light grey-beige sleeve cuff rim
      b.add(new THREE.TorusGeometry(0.049, 0.008, 8, 14), MATS.leatherTrim, {
        pos: [sign * 0.192, 0.075, 0],
        rot: [Math.PI * 0.5, sign * 0.62, 0],
      })
    }

    // Horizontal grey-beige chest yoke strap across upper chest
    b.add(new THREE.BoxGeometry(0.255, 0.030, 0.022), MATS.leatherTrim, { pos: [0, 0.135, 0.110] })
    // Vertical center stitched placket along front opening
    b.add(new THREE.BoxGeometry(0.018, 0.45, 0.020), MATS.clothBeige, { pos: [0, -0.01, 0.108] })

    // 4 dark leather front closure straps with metallic buckles (exact match to leather-armor.webp)
    for (const y of [0.19, 0.055, -0.055, -0.165]) {
      b.add(new THREE.BoxGeometry(0.110, 0.022, 0.018), MATS.leatherDark, { pos: [0, y, 0.118] })
      b.add(new THREE.BoxGeometry(0.025, 0.027, 0.022), MATS.steel, { pos: [0.012, y, 0.122] })
    }

    // Bottom stitched hem trim
    b.add(new THREE.TorusGeometry(0.134, 0.011, 8, 18), MATS.clothBeige, {
      pos: [0, -0.244, 0],
      rot: [Math.PI * 0.5, 0, 0],
      scale: [1.02, 0.78, 1.0],
    })

    return b
  },

  /**
   * Cota de Malha (chainmail-armor.webp)
   * Centered on torso, width X ~0.48m (0.42–0.50m), height Y ~0.52m (0.48–0.56m).
   */
  'cota-de-malha': () => {
    const b = new MeshBuilder()

    // Mail hauberk torso: y in [-0.255, +0.235]
    b.add(makeTorsoGeo(0.150, 0.142, 0.112, 0.108, 0.49, 20), MATS.chainmail, { pos: [0, -0.01, 0] })

    // Dark bronze-iron neck gorget (visible in chainmail-armor.webp): top at y ~ +0.264 -> total H ~0.528m
    b.add(new THREE.CylinderGeometry(0.090, 0.128, 0.072, 18), MATS.bronzeDark, {
      pos: [0, 0.222, 0],
      scale: [1.05, 1.0, 0.90],
    })
    b.add(new THREE.TorusGeometry(0.089, 0.010, 8, 18), MATS.steelDark, {
      pos: [0, 0.256, 0],
      rot: [Math.PI * 0.5, 0, 0],
      scale: [1.05, 0.90, 1.0],
    })

    // Short mail sleeves + rounded bronze-brown shoulder pauldrons + besagews: X spans ~[-0.239, +0.239]
    for (const sign of [-1, 1]) {
      // Mail sleeve
      b.add(new THREE.CylinderGeometry(0.056, 0.050, 0.125, 14), MATS.chainmail, {
        pos: [sign * 0.155, 0.112, 0],
        rot: [0, 0, sign * -0.62],
      })
      // Cream cloth sleeve cuff
      b.add(new THREE.TorusGeometry(0.051, 0.008, 8, 14), MATS.clothBeige, {
        pos: [sign * 0.192, 0.062, 0],
        rot: [Math.PI * 0.5, sign * 0.62, 0],
      })
      // Rounded bronze-brown pauldron cap
      b.add(new THREE.SphereGeometry(0.070, 14, 10), MATS.bronzeDark, {
        pos: [sign * 0.148, 0.188, 0],
        scale: [1.0, 0.74, 0.94],
      })
      // Round besagew disc on front shoulder
      b.add(new THREE.CylinderGeometry(0.030, 0.030, 0.012, 14), MATS.bronzeDark, {
        pos: [sign * 0.105, 0.175, 0.092],
        rot: [Math.PI * 0.5, 0, 0],
      })
    }

    // Beige cloth lining placket along front split & bottom hem
    b.add(new THREE.BoxGeometry(0.034, 0.44, 0.020), MATS.clothBeige, { pos: [0, -0.025, 0.108] })
    b.add(new THREE.TorusGeometry(0.142, 0.011, 8, 20), MATS.clothBeige, {
      pos: [0, -0.252, 0],
      rot: [Math.PI * 0.5, 0, 0],
      scale: [1.02, 0.76, 1.0],
    })

    // Double horizontal steel waist belt bands (distinctive feature of chainmail-armor.webp)
    for (const y of [-0.015, -0.062]) {
      b.add(new THREE.CylinderGeometry(0.150, 0.150, 0.034, 20), MATS.steel, {
        pos: [0, y, 0],
        scale: [1.02, 1.0, 0.78],
      })
    }

    // Front brown leather buckle straps
    for (const y of [0.11, 0.045, -0.015, -0.062, -0.145]) {
      b.add(new THREE.BoxGeometry(0.105, 0.020, 0.018), MATS.leather, { pos: [0, y, 0.120] })
      b.add(new THREE.BoxGeometry(0.023, 0.024, 0.022), MATS.steelBright, { pos: [-0.008, y, 0.124] })
    }

    return b
  },

  /**
   * Armadura de Placas (plate-armor.webp)
   * Centered on torso, width X ~0.47m (0.42–0.50m), height Y ~0.52m (0.48–0.56m).
   */
  'armadura-de-placas': () => {
    const b = new MeshBuilder()

    // Gothic polished dark-steel breastplate: y in [-0.14, +0.20]
    b.add(makeTorsoGeo(0.154, 0.128, 0.118, 0.100, 0.34, 20), MATS.steelGothic, { pos: [0, 0.03, 0] })
    // Central vertical gothic chest ridge
    b.add(new THREE.BoxGeometry(0.014, 0.30, 0.022), MATS.steelBright, { pos: [0, 0.03, 0.114] })
    // Chevron plackart plate accent across lower chest
    b.add(new THREE.CylinderGeometry(0.142, 0.130, 0.11, 18), MATS.steel, {
      pos: [0, -0.045, 0.008],
      scale: [1.02, 1.0, 0.78],
    })

    // High standing riveted steel gorget + rope-twisted rim: top at y = +0.265
    b.add(new THREE.CylinderGeometry(0.084, 0.120, 0.078, 18), MATS.steelDark, {
      pos: [0, 0.222, 0],
      scale: [1.04, 1.0, 0.90],
    })
    b.add(new THREE.TorusGeometry(0.084, 0.009, 8, 18), MATS.steelBright, {
      pos: [0, 0.258, 0],
      rot: [Math.PI * 0.5, 0, 0],
      scale: [1.04, 0.90, 1.0],
    })
    // Lower gorget rope border
    b.add(new THREE.TorusGeometry(0.116, 0.008, 8, 18), MATS.steelBright, {
      pos: [0, 0.186, 0],
      rot: [Math.PI * 0.5, 0, 0],
      scale: [1.04, 0.88, 1.0],
    })

    // Ornate layered steel pauldrons + laminated upper-arm lames: X spans ~[-0.236, +0.236] -> width ~0.472m
    for (const sign of [-1, 1]) {
      // Main sculpted pauldron dome
      b.add(new THREE.SphereGeometry(0.072, 14, 12), MATS.steelGothic, {
        pos: [sign * 0.145, 0.172, 0],
        scale: [1.0, 0.78, 0.96],
      })
      // Raised bright-steel pauldron trim ridge
      b.add(new THREE.TorusGeometry(0.066, 0.007, 8, 16), MATS.steelBright, {
        pos: [sign * 0.145, 0.155, 0],
        rot: [Math.PI * 0.5, sign * 0.35, 0],
      })
      // 3 overlapping upper-arm rerebrace lames (short armored sleeves)
      for (let i = 0; i < 3; i++) {
        b.add(
          new THREE.CylinderGeometry(0.050 - i * 0.003, 0.053 - i * 0.003, 0.036, 14),
          i % 2 === 0 ? MATS.steel : MATS.steelDark,
          {
            pos: [sign * (0.166 + i * 0.012), 0.112 - i * 0.028, 0],
            rot: [0, 0, sign * -0.40],
          },
        )
      }
    }

    // Flared gothic fauld / waist skirt plates: bottom at y = -0.255 -> total H = 0.520m
    for (let i = 0; i < 3; i++) {
      b.add(
        new THREE.CylinderGeometry(0.130 + i * 0.011, 0.140 + i * 0.012, 0.044, 18),
        i % 2 === 0 ? MATS.steelDark : MATS.steelGothic,
        {
          pos: [0, -0.148 - i * 0.040, 0],
          scale: [1.04, 1.0, 0.76],
        },
      )
    }
    // Bright bottom rim trim
    b.add(new THREE.TorusGeometry(0.158, 0.008, 8, 20), MATS.steelBright, {
      pos: [0, -0.248, 0],
      rot: [Math.PI * 0.5, 0, 0],
      scale: [1.04, 0.76, 1.0],
    })

    return b
  },
}

export const MELEE_DEFENSE_IDS = Object.keys(MELEE_DEFENSE_BUILDERS)

export function writeGlbFromBuilder(outPath, builder) {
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
    asset: { version: '2.0', generator: 'vigilia-melee-defense-builder' },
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
  for (const [id, buildFn] of Object.entries(MELEE_DEFENSE_BUILDERS)) {
    const outPath = path.join(OUT_DIR, `${id}.glb`)
    const builder = buildFn()
    writeGlbFromBuilder(outPath, builder)
    const kb = (fs.statSync(outPath).size / 1024).toFixed(1)
    console.log(`[melee-defense] ${id.padEnd(20)} -> ${kb.padStart(6)} KB | parts: ${builder.parts.length}`)
    count++
  }
  console.log(`[melee-defense] Done! Generated ${count} melee/shield/armor GLBs.`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main()
}
