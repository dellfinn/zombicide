import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { BoardBounds } from '../board'
import {
  computeOutskirtsPlacements,
  extractOutskirtsLights,
  type OutskirtsPlacement,
} from './outskirtsLayout'
import {
  OUTSKIRTS_GROUND_Y,
  applyOutskirtsThemeMaterials,
} from './outskirtsMaterials'
import { OutskirtsWindowGlows } from './OutskirtsWindowGlows'

export interface OutskirtsRingProps {
  readonly bounds: BoardBounds
  readonly seed?: number
  readonly placements?: readonly OutskirtsPlacement[]
  readonly reducedMotion?: boolean
}

const loader = new GLTFLoader()
const glbCache = new Map<string, Promise<THREE.Group | null>>()

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.geometry) {
      mesh.geometry.dispose()
    }
    const material = mesh.material
    if (Array.isArray(material)) {
      for (const m of material) m.dispose()
    } else if (material) {
      material.dispose()
    }
  })
}

function cloneForPlacement(template: THREE.Group): THREE.Group {
  const cloned = template.clone(true)
  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.isMesh) {
      mesh.castShadow = true
      mesh.receiveShadow = true
      if (mesh.geometry) {
        mesh.geometry = mesh.geometry.clone()
      }
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => m.clone())
      } else if (mesh.material) {
        mesh.material = mesh.material.clone()
      }
    }
  })
  applyOutskirtsThemeMaterials(cloned)
  return cloned
}

/**
 * Loads a GLB from public/models/outskirts with per-URL caching and silent fallback
 * when a model is not yet present on disk (parallel Wave 1 resilience).
 */
function loadOutskirtsGlb(url: string): Promise<THREE.Group | null> {
  const cached = glbCache.get(url)
  if (cached) return cached

  const promise = (async (): Promise<THREE.Group | null> => {
    try {
      const response = await fetch(url, { method: 'GET' })
      if (!response.ok) return null
      const contentType = response.headers.get('content-type') ?? ''
      if (contentType.includes('text/html')) return null

      const buffer = await response.arrayBuffer()
      if (buffer.byteLength < 12) return null
      // Verify glTF binary magic header "glTF" (0x46546C67)
      const header = new Uint8Array(buffer, 0, 4)
      const isGlb =
        header[0] === 0x67 &&
        header[1] === 0x6c &&
        header[2] === 0x54 &&
        header[3] === 0x46
      if (!isGlb) return null

      return await new Promise<THREE.Group | null>((resolve) => {
        loader.parse(
          buffer,
          '',
          (gltf) => {
            const scene = gltf.scene
            scene.updateMatrixWorld(true)
            const box = new THREE.Box3().setFromObject(scene)
            if (!box.isEmpty()) {
              scene.position.y -= box.min.y
            }
            const wrapper = new THREE.Group()
            wrapper.add(scene)
            resolve(wrapper)
          },
          () => resolve(null),
        )
      })
    } catch {
      return null
    }
  })()

  glbCache.set(url, promise)
  return promise
}

function OutskirtsAssetInstance({ placement }: { readonly placement: OutskirtsPlacement }) {
  const invalidate = useThree((state) => state.invalidate)
  const [instance, setInstance] = useState<THREE.Group | null>(null)

  useEffect(() => {
    let cancelled = false
    let localClone: THREE.Group | null = null

    loadOutskirtsGlb(placement.modelUrl).then((template) => {
      if (cancelled || !template) return
      localClone = cloneForPlacement(template)
      setInstance(localClone)
      invalidate()
    })

    return () => {
      cancelled = true
      if (localClone) {
        disposeObject3D(localClone)
      }
      setInstance(null)
    }
  }, [placement.modelUrl, invalidate])

  if (!instance) return null

  return (
    <group
      name={`outskirts-${placement.id}`}
      position={[placement.position[0], placement.position[1] + OUTSKIRTS_GROUND_Y, placement.position[2]]}
      rotation={[0, placement.rotationY, 0]}
      scale={placement.scale}
    >
      <primitive object={instance} />
    </group>
  )
}

/**
 * Renders the deterministic medieval outskirts ring (ruined houses, broken walls, dead trees,
 * and up to 4 warm amber torch/brazier point lights) around the active board.
 */
export function OutskirtsRing({
  bounds,
  seed = 1337,
  placements: providedPlacements,
  reducedMotion = false,
}: OutskirtsRingProps) {
  const placements = useMemo(
    () => providedPlacements ?? computeOutskirtsPlacements(bounds, seed),
    [providedPlacements, bounds, seed],
  )
  const lights = useMemo(() => extractOutskirtsLights(placements), [placements])
  const lightRefs = useRef<Array<THREE.PointLight | null>>([])

  useFrame((state) => {
    if (reducedMotion) return
    const t = state.clock.elapsedTime
    for (let i = 0; i < lights.length; i++) {
      const ref = lightRefs.current[i]
      if (!ref) continue
      const phase = i * 2.17
      const flicker =
        1.0 +
        0.07 * Math.sin(t * 4.3 + phase) +
        0.04 * Math.sin(t * 9.7 + phase * 1.9)
      ref.intensity = lights[i].intensity * flicker
    }
  })

  return (
    <group name="outskirts-ring">
      {placements.map((placement) => (
        <OutskirtsAssetInstance key={placement.id} placement={placement} />
      ))}
      <OutskirtsWindowGlows placements={placements} reducedMotion={reducedMotion} />
      {lights.map((light, index) => (
        <pointLight
          key={light.id}
          ref={(el) => {
            lightRefs.current[index] = el
          }}
          position={[light.position[0], light.position[1] + OUTSKIRTS_GROUND_Y, light.position[2]]}
          color={light.color}
          intensity={light.intensity}
          distance={light.distance}
          decay={1.6}
        />
      ))}
    </group>
  )
}
