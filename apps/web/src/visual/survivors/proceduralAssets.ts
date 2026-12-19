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
  readonly leg: THREE.CapsuleGeometry
  readonly boot: THREE.SphereGeometry
  readonly detail: THREE.SphereGeometry
  readonly pin: THREE.CylinderGeometry
  readonly strap: THREE.BoxGeometry
  readonly torso: THREE.LatheGeometry
  readonly belt: THREE.CylinderGeometry
  readonly shoulder: THREE.SphereGeometry
  readonly cloak: THREE.BufferGeometry
  readonly arm: THREE.CapsuleGeometry
  readonly head: THREE.SphereGeometry
  readonly hood: THREE.SphereGeometry
  readonly fold: THREE.CapsuleGeometry
  readonly swordBlade: THREE.BufferGeometry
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
/** Shoulder-to-hem flared cloth, open at the face with five folds. */
function createCloak(): THREE.BufferGeometry {
  const rows = 9, columns = 20
  const points: number[] = [], indices: number[] = []
  for (let y=0;y<=rows;y++) {
    const t=y/rows
    for (let x=0;x<=columns;x++) {
      const u=x/columns, angle=(u-.5)*Math.PI*1.18
      const flare=.168+.15*t
      const ripple=.023*Math.sin(u*Math.PI*9)*t
      points.push(Math.sin(angle)*(flare+ripple),.33-.66*t+.075*t*(2*u-1),-Math.cos(angle)*(.18+.07*t+ripple)-.065*t)
      if(y>0&&x>0){
        const a=y*(columns+1)+x,b=a-1,c=a-columns-1,d=c-1
        indices.push(a,b,c,b,d,c)
      }
    }
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function createSwordBlade(): THREE.ExtrudeGeometry {
  const outline=new THREE.Shape()
  outline.moveTo(-.028,0); outline.lineTo(.028,0); outline.lineTo(.020,.54)
  outline.lineTo(0,.69); outline.lineTo(-.020,.54); outline.closePath()
  return new THREE.ExtrudeGeometry(outline,{depth:.014,bevelEnabled:true,
    bevelSize:.006,bevelThickness:.004,bevelSegments:1})
}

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
    activeBeacon: new THREE.OctahedronGeometry(0.075, 0),

    // Corpo estilizado medieval (proporção compatível com DEFAULT_TILE_SIZE = 5)
    leg: new THREE.CapsuleGeometry(.058,.16,5,10),
    boot: new THREE.SphereGeometry(1,12,8),
    detail: new THREE.SphereGeometry(1,12,10),
    pin: new THREE.CylinderGeometry(.022,.022,.022,10),
    strap: new THREE.BoxGeometry(.055,.33,.018),
    torso: new THREE.LatheGeometry([
       [0,-.22],[.14,-.22],[.145,-.155],[.153,-.08],[.171,.03],[.198,.12],[.178,.19],[.098,.225],[0,.225],
    ].map(([r,y])=>new THREE.Vector2(r,y)),20),
    belt: new THREE.CylinderGeometry(.151,.147,.055,20),
    shoulder: new THREE.SphereGeometry(1,16,10,0,Math.PI*2,0,Math.PI*.67),
    cloak: createCloak(),
    arm: new THREE.CapsuleGeometry(.053,.09,5,10),
    head: new THREE.SphereGeometry(.125,18,14),
    hood: new THREE.SphereGeometry(.152,20,16,Math.PI*.83,Math.PI*1.34,0,Math.PI*.86),
    fold: new THREE.CapsuleGeometry(.021,.19,4,8),

    // Armas medievais
    swordBlade: createSwordBlade(),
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
