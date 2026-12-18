import * as THREE from 'three'
import {
  DEFAULT_MINIATURE_BASE_HEIGHT,
  DEFAULT_MINIATURE_BASE_RADIUS,
} from './constants'

export interface ProceduralGeometryLibrary {
  readonly basePlinth: THREE.CylinderGeometry
  readonly baseRing: THREE.CylinderGeometry
  readonly baseTopCap: THREE.CylinderGeometry
  readonly selectionRing: THREE.RingGeometry
  readonly activeTurnRing: THREE.RingGeometry
  readonly activeBeacon: THREE.OctahedronGeometry
  readonly leg: THREE.BoxGeometry
  readonly torso: THREE.CylinderGeometry
  readonly belt: THREE.CylinderGeometry
  readonly shoulder: THREE.DodecahedronGeometry
  readonly cloak: THREE.ConeGeometry
  readonly arm: THREE.BoxGeometry
  readonly head: THREE.DodecahedronGeometry
  readonly hood: THREE.ConeGeometry
  readonly helmetCrest: THREE.BoxGeometry
  readonly visor: THREE.BoxGeometry
  readonly swordBlade: THREE.BoxGeometry
  readonly swordGuard: THREE.BoxGeometry
  readonly swordHilt: THREE.CylinderGeometry
  readonly daggerBlade: THREE.ConeGeometry
  readonly shieldBody: THREE.CylinderGeometry
  readonly shieldBoss: THREE.SphereGeometry
  readonly staffShaft: THREE.CylinderGeometry
  readonly staffCrystal: THREE.OctahedronGeometry
  readonly hammerHead: THREE.BoxGeometry
  readonly bowArc: THREE.TorusGeometry
}

export interface ProceduralResourcePool {
  readonly geometries: ProceduralGeometryLibrary
  readonly dispose: () => void
}

/**
 * Cria um pool de geometrias reutilizáveis para miniaturas procedurais.
 * Sem estado global mutável: o chamador (SurvivorGroup ou SurvivorMiniature)
 * instancia o pool via useMemo e chama pool.dispose() no desmontar.
 *
 * Todas as dimensões de base garantem apoio exato em Y = 0.
 */
export function createProceduralResourcePool(
  baseRadius: number = DEFAULT_MINIATURE_BASE_RADIUS,
): ProceduralResourcePool {
  const r = Math.max(0.18, baseRadius)
  const plinthH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.56
  const ringH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.34
  const capH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.14

  const geometries: ProceduralGeometryLibrary = {
    // Base circular chanfrada apoiada em Y = 0
    basePlinth: new THREE.CylinderGeometry(r * 0.96, r, plinthH, 24),
    baseRing: new THREE.CylinderGeometry(r * 0.94, r * 0.96, ringH, 24),
    baseTopCap: new THREE.CylinderGeometry(r * 0.84, r * 0.88, capH, 24),

    // Anéis de indicação no plano XZ (rotacionados -PI/2 no eixo X ao renderizar)
    selectionRing: new THREE.RingGeometry(r * 1.08, r * 1.24, 32),
    activeTurnRing: new THREE.RingGeometry(r * 1.24, r * 1.44, 32),
    activeBeacon: new THREE.OctahedronGeometry(0.11, 0),

    // Corpo estilizado medieval (proporção compatível com DEFAULT_TILE_SIZE = 5)
    leg: new THREE.BoxGeometry(0.13, 0.36, 0.16),
    torso: new THREE.CylinderGeometry(0.21, 0.24, 0.48, 10),
    belt: new THREE.CylinderGeometry(0.235, 0.235, 0.08, 12),
    shoulder: new THREE.DodecahedronGeometry(0.14, 0),
    cloak: new THREE.ConeGeometry(0.28, 0.62, 8, 1, true),
    arm: new THREE.BoxGeometry(0.11, 0.34, 0.12),
    head: new THREE.DodecahedronGeometry(0.16, 1),
    hood: new THREE.ConeGeometry(0.2, 0.28, 8),
    helmetCrest: new THREE.BoxGeometry(0.06, 0.16, 0.26),
    visor: new THREE.BoxGeometry(0.22, 0.07, 0.06),

    // Armas medievais
    swordBlade: new THREE.BoxGeometry(0.06, 0.72, 0.025),
    swordGuard: new THREE.BoxGeometry(0.24, 0.05, 0.06),
    swordHilt: new THREE.CylinderGeometry(0.025, 0.025, 0.18, 8),
    daggerBlade: new THREE.ConeGeometry(0.04, 0.36, 4),
    shieldBody: new THREE.CylinderGeometry(0.26, 0.26, 0.06, 16),
    shieldBoss: new THREE.SphereGeometry(0.08, 10, 8),
    staffShaft: new THREE.CylinderGeometry(0.028, 0.032, 1.28, 8),
    staffCrystal: new THREE.OctahedronGeometry(0.1, 0),
    hammerHead: new THREE.BoxGeometry(0.28, 0.16, 0.16),
    bowArc: new THREE.TorusGeometry(0.32, 0.024, 8, 18, Math.PI * 1.15),
  }

  let disposed = false
  const dispose = (): void => {
    if (disposed) return
    disposed = true
    for (const geometry of Object.values(geometries)) {
      geometry.dispose()
    }
  }

  return { geometries, dispose }
}

/**
 * Descarta recursivamente geometrias, materiais e texturas de um Object3D
 * (usado no unmount de cenas GLB/GLTF carregadas).
 */
export function disposeObject3DResources(root: THREE.Object3D): void {
  const seenTextures = new Set<THREE.Texture>()
  const seenMaterials = new Set<THREE.Material>()
  const seenGeometries = new Set<THREE.BufferGeometry>()

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return

    if (obj.geometry instanceof THREE.BufferGeometry && !seenGeometries.has(obj.geometry)) {
      seenGeometries.add(obj.geometry)
      obj.geometry.dispose()
    }

    const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const mat of materials) {
      if (!(mat instanceof THREE.Material) || seenMaterials.has(mat)) continue
      seenMaterials.add(mat)

      const record = mat as unknown as Record<string, unknown>
      for (const value of Object.values(record)) {
        if (value instanceof THREE.Texture && !seenTextures.has(value)) {
          seenTextures.add(value)
          value.dispose()
        }
      }
      mat.dispose()
    }
  })
}
