import { Component, Suspense, useEffect, useMemo, type ReactNode } from 'react'
import { useGLTF } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'
import { applyOutskirtsThemeMaterials } from '../../effects/outskirtsMaterials'
import type { BoardGridMetrics, EdgeTransitionSpec } from './contractTypes.ts'
import {
  computeInteriorWallPlacements,
  type InteriorWallPlacement,
} from './interiorWallLayout.ts'

export interface InteriorWallLayerProps {
  readonly transitions: readonly EdgeTransitionSpec[]
  readonly boardMetrics: BoardGridMetrics
  readonly gridSize: number
  readonly seed?: number
  readonly receiveShadow?: boolean
  readonly castShadow?: boolean
}

interface ModelErrorBoundaryProps {
  readonly modelUrl: string
  readonly children: ReactNode
}

interface ModelErrorBoundaryState {
  readonly hasError: boolean
}

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => null

/**
 * ErrorBoundary isolado por URL de modelo `.glb`.
 * Se algum arquivo ainda não existir em disco antes do merge das branches paralelas,
 * faz fallback silencioso sem interromper a renderização dos demais modelos ou da cena.
 */
class InteriorWallModelErrorBoundary extends Component<
  ModelErrorBoundaryProps,
  ModelErrorBoundaryState
> {
  override state: ModelErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ModelErrorBoundaryState {
    return { hasError: true }
  }

  override componentDidUpdate(prevProps: ModelErrorBoundaryProps): void {
    if (prevProps.modelUrl !== this.props.modelUrl && this.state.hasError) {
      this.setState({ hasError: false })
    }
  }

  override componentDidCatch(): void {
    // Fallback silencioso intencional para resiliência quando um GLB ainda não está presente.
  }

  override render(): ReactNode {
    if (this.state.hasError) return null
    return this.props.children
  }
}

function disposeClonedMaterials(root: THREE.Object3D): void {
  root.traverse(obj => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh || !mesh.material) return
    if (Array.isArray(mesh.material)) {
      for (const material of mesh.material) {
        material.dispose()
      }
    } else {
      mesh.material.dispose()
    }
  })
}

function cloneWallScene(
  source: THREE.Object3D,
  castShadow: boolean,
  receiveShadow: boolean,
): THREE.Object3D {
  const cloned = SkeletonUtils.clone(source)

  cloned.traverse(obj => {
    obj.raycast = NOOP_RAYCAST
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return

    mesh.castShadow = castShadow
    mesh.receiveShadow = receiveShadow
    mesh.raycast = NOOP_RAYCAST

    // Clona materiais para isolar aplicação de tema e descarte sem afetar o cache do useGLTF,
    // preservando aoMap assado na malha.
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(m => m.clone())
    } else if (mesh.material) {
      mesh.material = mesh.material.clone()
    }
  })

  applyOutskirtsThemeMaterials(cloned)
  return cloned
}

interface InteriorWallModelGroupProps {
  readonly modelUrl: string
  readonly placements: readonly InteriorWallPlacement[]
  readonly castShadow: boolean
  readonly receiveShadow: boolean
}

function InteriorWallModelGroup({
  modelUrl,
  placements,
  castShadow,
  receiveShadow,
}: InteriorWallModelGroupProps) {
  const invalidate = useThree(state => state.invalidate)
  const gltf = useGLTF(modelUrl)

  const instances = useMemo(
    () =>
      placements.map(placement => ({
        placement,
        scene: cloneWallScene(gltf.scene, castShadow, receiveShadow),
      })),
    [gltf.scene, placements, castShadow, receiveShadow],
  )

  useEffect(() => {
    invalidate()
    return () => {
      for (const item of instances) {
        disposeClonedMaterials(item.scene)
      }
    }
  }, [instances, invalidate])

  return (
    <group name={`interior-wall-group-${modelUrl}`} raycast={NOOP_RAYCAST}>
      {instances.map(({ placement, scene }) => (
        <group
          key={placement.id}
          name={`interior-wall-${placement.id}`}
          position={[placement.position[0], placement.position[1], placement.position[2]]}
          rotation={[0, placement.rotationY, 0]}
          scale={[placement.scale[0], placement.scale[1], placement.scale[2]]}
          raycast={NOOP_RAYCAST}
        >
          <primitive object={scene} />
        </group>
      ))}
    </group>
  )
}

/**
 * Camada 3D de paredes internas modulares (retas, janelas, portas, arcos e cantos em L)
 * montada sobre as transições do tabuleiro modular.
 *
 * - Carregamento resiliente por modelo via `useGLTF` + `Suspense` + `ErrorBoundary`.
 * - Materiais `Mat_Outskirts_*` tematizados via `applyOutskirtsThemeMaterials` preservando `aoMap`.
 * - `raycast={() => null}` para nunca bloquear cliques em zonas, portas ou miniaturas.
 * - Compatível com `frameloop="demand"`.
 */
export function InteriorWallLayer({
  transitions,
  boardMetrics,
  gridSize,
  seed = 0,
  receiveShadow = true,
  castShadow = true,
}: InteriorWallLayerProps) {
  const invalidate = useThree(state => state.invalidate)

  const placements = useMemo(
    () => computeInteriorWallPlacements(transitions, boardMetrics, gridSize, seed),
    [transitions, boardMetrics, gridSize, seed],
  )

  const groupedByModel = useMemo(() => {
    const groups = new Map<string, InteriorWallPlacement[]>()
    for (const placement of placements) {
      let list = groups.get(placement.modelUrl)
      if (!list) {
        list = []
        groups.set(placement.modelUrl, list)
      }
      list.push(placement)
    }
    return Array.from(groups.entries())
  }, [placements])

  useEffect(() => {
    invalidate()
  }, [invalidate, placements])

  if (groupedByModel.length === 0) return null

  return (
    <group name="modular-floor-layer-interior-walls" raycast={NOOP_RAYCAST}>
      {groupedByModel.map(([modelUrl, modelPlacements]) => (
        <InteriorWallModelErrorBoundary key={modelUrl} modelUrl={modelUrl}>
          <Suspense fallback={null}>
            <InteriorWallModelGroup
              modelUrl={modelUrl}
              placements={modelPlacements}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
            />
          </Suspense>
        </InteriorWallModelErrorBoundary>
      ))}
    </group>
  )
}
