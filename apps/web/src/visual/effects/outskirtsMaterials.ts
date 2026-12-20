import * as THREE from 'three'

export const OUTSKIRTS_GROUND_Y = -0.165

export interface OutskirtsMaterialTheme {
  readonly color: string
  readonly roughness: number
  readonly metalness: number
  readonly bumpScale: number
  readonly grainPattern: 'stone' | 'wood' | 'plaster' | 'metal' | 'none'
  readonly emissive?: string
  readonly emissiveIntensity?: number
}

/**
 * Shared dark medieval PBR palette matching references/outskirts/target_reference.jpeg
 * and tools/blender-outskirts/style_kit.py.
 */
export const OUTSKIRTS_MATERIAL_PALETTE: Readonly<Record<string, OutskirtsMaterialTheme>> = {
  Mat_Outskirts_StoneDark: {
    color: '#2f353c',
    roughness: 0.92,
    metalness: 0.02,
    bumpScale: 0.045,
    grainPattern: 'stone',
  },
  Mat_Outskirts_StoneMid: {
    color: '#464e57',
    roughness: 0.88,
    metalness: 0.02,
    bumpScale: 0.04,
    grainPattern: 'stone',
  },
  Mat_Outskirts_StoneMoss: {
    color: '#314233',
    roughness: 0.95,
    metalness: 0.0,
    bumpScale: 0.05,
    grainPattern: 'stone',
  },
  Mat_Outskirts_PlasterAged: {
    color: '#635b50',
    roughness: 0.91,
    metalness: 0.0,
    bumpScale: 0.024,
    grainPattern: 'plaster',
  },
  Mat_Outskirts_WoodDark: {
    color: '#422e1f',
    roughness: 0.86,
    metalness: 0.0,
    bumpScale: 0.032,
    grainPattern: 'wood',
  },
  Mat_Outskirts_WoodCharred: {
    color: '#231d19',
    roughness: 0.94,
    metalness: 0.0,
    bumpScale: 0.038,
    grainPattern: 'wood',
  },
  Mat_Outskirts_RoofSlate: {
    color: '#2b323d',
    roughness: 0.80,
    metalness: 0.05,
    bumpScale: 0.035,
    grainPattern: 'stone',
  },
  Mat_Outskirts_IronDark: {
    color: '#31353c',
    roughness: 0.50,
    metalness: 0.82,
    bumpScale: 0.018,
    grainPattern: 'metal',
  },
  Mat_Outskirts_BarkDead: {
    color: '#382e26',
    roughness: 0.96,
    metalness: 0.0,
    bumpScale: 0.055,
    grainPattern: 'wood',
  },
  Mat_Outskirts_Ember: {
    color: '#c94e18',
    roughness: 0.38,
    metalness: 0.0,
    bumpScale: 0.0,
    grainPattern: 'none',
    emissive: '#ff842e',
    emissiveIntensity: 3.2,
  },
}

const bumpTextureCache = new Map<string, THREE.DataTexture>()
const roughnessTextureCache = new Map<string, THREE.DataTexture>()

function hash2D(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * Deterministic bilinear value noise over hash2D for smooth organic dampness patches.
 */
function smoothNoise2D(x: number, y: number, scale: number, seed: number): number {
  const sx = x / scale
  const sy = y / scale
  const x0 = Math.floor(sx)
  const y0 = Math.floor(sy)
  const fx = sx - x0
  const fy = sy - y0
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)

  const period = Math.max(1, Math.round(64 / scale))
  const ix0 = ((x0 % period) + period) % period
  const iy0 = ((y0 % period) + period) % period
  const ix1 = (ix0 + 1) % period
  const iy1 = (iy0 + 1) % period

  const n00 = hash2D(ix0, iy0, seed)
  const n10 = hash2D(ix1, iy0, seed)
  const n01 = hash2D(ix0, iy1, seed)
  const n11 = hash2D(ix1, iy1, seed)

  const nx0 = n00 + (n10 - n00) * u
  const nx1 = n01 + (n11 - n01) * u
  return nx0 + (nx1 - nx0) * v
}

/**
 * Generates a tileable procedural roughnessMap for damp stone and rain-slicked slate roofs.
 * Lower values create wet specular sheen under moonlight/torches; higher values stay dry/matte.
 */
export function getProceduralRoughnessMap(kind: 'stone' | 'roof'): THREE.DataTexture {
  const existing = roughnessTextureCache.get(kind)
  if (existing) return existing

  const size = 64
  const data = new Uint8Array(size * size * 4)
  const seed = kind === 'roof' ? 193 : 137

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let roughnessFactor: number
      if (kind === 'roof') {
        // Rain runoff streaks + wet slate sheen variation
        const runoff = smoothNoise2D(x, y * 0.35, 8, seed)
        const broad = smoothNoise2D(x, y, 16, seed + 11)
        const micro = hash2D(x, y, seed + 23)
        const dampMask = runoff * 0.55 + broad * 0.35 + micro * 0.10
        // Damp patches drop to ~0.36 (wet specular), dry slate stays ~0.96
        roughnessFactor = dampMask < 0.44
          ? 0.36 + (dampMask / 0.44) * 0.24
          : 0.60 + ((dampMask - 0.44) / 0.56) * 0.38
      } else {
        // Organic stone dampness: dark wet seepage patches vs dry rough masonry
        const broad = smoothNoise2D(x, y, 16, seed)
        const mid = smoothNoise2D(x, y, 8, seed + 7)
        const micro = hash2D(x, y, seed + 19)
        const dampMask = broad * 0.55 + mid * 0.33 + micro * 0.12
        roughnessFactor = dampMask < 0.42
          ? 0.40 + (dampMask / 0.42) * 0.25
          : 0.65 + ((dampMask - 0.42) / 0.58) * 0.35
      }

      const byte = Math.max(0, Math.min(255, Math.round(roughnessFactor * 255)))
      const idx = (y * size + x) * 4
      data[idx] = byte
      data[idx + 1] = byte
      data[idx + 2] = byte
      data[idx + 3] = 255
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 2)
  tex.needsUpdate = true
  roughnessTextureCache.set(kind, tex)
  return tex
}

function getProceduralBumpMap(pattern: OutskirtsMaterialTheme['grainPattern']): THREE.DataTexture | null {
  if (pattern === 'none') return null
  const existing = bumpTextureCache.get(pattern)
  if (existing) return existing

  const size = 64
  const data = new Uint8Array(size * size * 4)
  const seed = pattern === 'stone' ? 11 : pattern === 'wood' ? 29 : pattern === 'plaster' ? 47 : 73

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0.5
      if (pattern === 'wood') {
        const streak = hash2D(Math.floor(x / 6), y, seed) * 0.65 + hash2D(x, y, seed + 5) * 0.35
        v = 0.35 + streak * 0.65
      } else if (pattern === 'stone') {
        const coarse = hash2D(Math.floor(x / 4), Math.floor(y / 4), seed)
        const fine = hash2D(x, y, seed + 3)
        v = coarse * 0.6 + fine * 0.4
      } else if (pattern === 'plaster') {
        const broad = hash2D(Math.floor(x / 8), Math.floor(y / 8), seed)
        const grit = hash2D(x, y, seed + 7)
        v = 0.45 + (broad * 0.5 + grit * 0.5) * 0.35
      } else {
        v = 0.42 + hash2D(x, y, seed) * 0.25
      }
      const byte = Math.max(0, Math.min(255, Math.round(v * 255)))
      const idx = (y * size + x) * 4
      data[idx] = byte
      data[idx + 1] = byte
      data[idx + 2] = byte
      data[idx + 3] = 255
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 2)
  tex.needsUpdate = true
  bumpTextureCache.set(pattern, tex)
  return tex
}

/**
 * Applies the dark medieval PBR theme and procedural surface grain to every named
 * Mat_Outskirts_* material in a loaded GLB instance.
 */
export function applyOutskirtsThemeMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh || !mesh.material) return

    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const mat of materials) {
      const std = mat as THREE.MeshStandardMaterial
      const baseName = (std.name ?? '')
        .replace(/\.\d+$/, '')
        .replace(/^Mat_Shared_/, 'Mat_Outskirts_')
      const theme = OUTSKIRTS_MATERIAL_PALETTE[baseName] ?? OUTSKIRTS_MATERIAL_PALETTE.Mat_Outskirts_StoneDark

      std.color.set(theme.color)
      std.roughness = theme.roughness
      std.metalness = theme.metalness

      const bump = getProceduralBumpMap(theme.grainPattern)
      if (bump && theme.bumpScale > 0) {
        std.bumpMap = bump
        std.bumpScale = theme.bumpScale
      }

      if (baseName === 'Mat_Outskirts_RoofSlate') {
        std.roughnessMap = getProceduralRoughnessMap('roof')
      } else if (theme.grainPattern === 'stone') {
        std.roughnessMap = getProceduralRoughnessMap('stone')
      }

      if (std.aoMap) {
        std.aoMapIntensity = 0.9
      }

      if (theme.emissive) {
        std.emissive.set(theme.emissive)
        std.emissiveIntensity = theme.emissiveIntensity ?? 1.8
        std.toneMapped = false
      } else {
        std.emissive.set('#000000')
        std.emissiveIntensity = 0
        // Ground height-fog blending so the base of ruins/houses merges into the rolling mist
        std.onBeforeCompile = (shader) => {
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              '#include <common>\nvarying vec3 vOutskirtsWorldPos;',
            )
            .replace(
              '#include <worldpos_vertex>',
              '#include <worldpos_vertex>\nvOutskirtsWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
            )
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              '#include <common>\nvarying vec3 vOutskirtsWorldPos;',
            )
            .replace(
              '#include <dithering_fragment>',
              `#include <dithering_fragment>
               float _outskirtsH = clamp((vOutskirtsWorldPos.y - (${OUTSKIRTS_GROUND_Y.toFixed(3)})) / 2.2, 0.0, 1.0);
               float _groundMist = pow(1.0 - _outskirtsH, 1.8) * 0.30;
               vec3 _mistTint = vec3(0.018, 0.028, 0.040);
               gl_FragColor.rgb = mix(gl_FragColor.rgb, _mistTint, _groundMist);`,
            )
        }
        std.customProgramCacheKey = () => 'outskirts-height-fog-v2'
      }

      std.needsUpdate = true
    }
  })
}
