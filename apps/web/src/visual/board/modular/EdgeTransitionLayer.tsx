import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { BoardGridMetrics, EdgeTransitionSpec } from './contractTypes.ts'
import {
  computeEdgeTransitionTransform,
  type EdgeTransitionTransform,
} from './layoutMath.ts'

export interface EdgeTransitionLayerProps {
  readonly transitions: readonly EdgeTransitionSpec[]
  readonly boardMetrics: BoardGridMetrics
  readonly gridSize: number
  readonly sharedUnitBox: THREE.BoxGeometry
  readonly receiveShadow?: boolean
  readonly castShadow?: boolean
}

interface TransitionMaterials {
  readonly thresholdStone: THREE.MeshStandardMaterial
  readonly interiorThreshold: THREE.MeshStandardMaterial
  readonly wallTrim: THREE.MeshStandardMaterial
  readonly archPilaster: THREE.MeshStandardMaterial
  readonly stairsStone: THREE.MeshStandardMaterial
  readonly outerBevel: THREE.MeshStandardMaterial
}

function renderTransitionGeometry(
  item: EdgeTransitionTransform,
  sharedUnitBox: THREE.BoxGeometry,
  materials: TransitionMaterials,
  receiveShadow: boolean,
  castShadow: boolean,
) {
  const { edgeKey, kind, position, rotationY, length, width, height } = item
  if (kind === 'seamless-blend' || height <= 0) return null

  if (kind === 'door-threshold-step') {
    const slabHeight = height
    const stepHeight = height * 0.52
    const slabWidth = width * 0.56
    const stepWidth = width

    return (
      <group
        key={edgeKey}
        name={`transition-${edgeKey}`}
        position={[position[0], 0, position[2]]}
        rotation={[0, rotationY, 0]}
      >
        {/* Degrau inferior mais largo */}
        <mesh
          geometry={sharedUnitBox}
          material={materials.thresholdStone}
          position={[0, stepHeight / 2, 0]}
          scale={[length * 0.88, stepHeight, stepWidth]}
          receiveShadow={receiveShadow}
          castShadow={castShadow}
        />
        {/* Soleira superior chanfrada */}
        <mesh
          geometry={sharedUnitBox}
          material={materials.archPilaster}
          position={[0, slabHeight / 2, 0]}
          scale={[length * 0.78, slabHeight, slabWidth]}
          receiveShadow={receiveShadow}
          castShadow={castShadow}
        />
      </group>
    )
  }

  if (kind === 'interior-door-threshold') {
    return (
      <mesh
        key={edgeKey}
        name={`transition-${edgeKey}`}
        geometry={sharedUnitBox}
        material={materials.interiorThreshold}
        position={[position[0], height / 2, position[2]]}
        rotation={[0, rotationY, 0]}
        scale={[length * 0.82, height, width]}
        receiveShadow={receiveShadow}
      />
    )
  }

  if (kind === 'interior-arch') {
    const pilasterSpan = Math.min(length * 0.16, width * 1.15)
    const offsetX = length / 2 - pilasterSpan / 2
    const runnerHeight = height * 0.45

    return (
      <group
        key={edgeKey}
        name={`transition-${edgeKey}`}
        position={[position[0], 0, position[2]]}
        rotation={[0, rotationY, 0]}
      >
        {/* Marcação rasa de piso entre cômodos */}
        <mesh
          geometry={sharedUnitBox}
          material={materials.interiorThreshold}
          position={[0, runnerHeight / 2, 0]}
          scale={[length, runnerHeight, width * 0.65]}
          receiveShadow={receiveShadow}
        />
        {/* Pilastra baixa esquerda */}
        <mesh
          geometry={sharedUnitBox}
          material={materials.archPilaster}
          position={[-offsetX, height / 2, 0]}
          scale={[pilasterSpan, height, width]}
          receiveShadow={receiveShadow}
          castShadow={castShadow}
        />
        {/* Pilastra baixa direita */}
        <mesh
          geometry={sharedUnitBox}
          material={materials.archPilaster}
          position={[offsetX, height / 2, 0]}
          scale={[pilasterSpan, height, width]}
          receiveShadow={receiveShadow}
          castShadow={castShadow}
        />
      </group>
    )
  }

  if (kind === 'stairs-module') {
    const stepDepth = width / 3
    const h1 = height * 0.34
    const h2 = height * 0.67
    const h3 = height

    return (
      <group
        key={edgeKey}
        name={`transition-${edgeKey}`}
        position={[position[0], 0, position[2]]}
        rotation={[0, rotationY, 0]}
      >
        <mesh
          geometry={sharedUnitBox}
          material={materials.stairsStone}
          position={[0, h1 / 2, stepDepth]}
          scale={[length * 0.86, h1, stepDepth * 0.96]}
          receiveShadow={receiveShadow}
          castShadow={castShadow}
        />
        <mesh
          geometry={sharedUnitBox}
          material={materials.stairsStone}
          position={[0, h2 / 2, 0]}
          scale={[length * 0.86, h2, stepDepth * 0.96]}
          receiveShadow={receiveShadow}
          castShadow={castShadow}
        />
        <mesh
          geometry={sharedUnitBox}
          material={materials.archPilaster}
          position={[0, h3 / 2, -stepDepth]}
          scale={[length * 0.86, h3, stepDepth * 0.96]}
          receiveShadow={receiveShadow}
          castShadow={castShadow}
        />
      </group>
    )
  }

  if (kind === 'outer-bevel-border') {
    const outerHeight = height
    const bevelHeight = height * 0.55

    return (
      <group
        key={edgeKey}
        name={`transition-${edgeKey}`}
        position={[position[0], 0, position[2]]}
        rotation={[0, rotationY, 0]}
      >
        <mesh
          geometry={sharedUnitBox}
          material={materials.outerBevel}
          position={[0, outerHeight / 2, 0]}
          scale={[length, outerHeight, width * 0.62]}
          receiveShadow={receiveShadow}
        />
        <mesh
          geometry={sharedUnitBox}
          material={materials.wallTrim}
          position={[0, bevelHeight / 2, 0]}
          scale={[length, bevelHeight, width]}
          receiveShadow={receiveShadow}
        />
      </group>
    )
  }

  // `cutaway-wall-trim` e `interior-wall-trim`
  return (
    <mesh
      key={edgeKey}
      name={`transition-${edgeKey}`}
      geometry={sharedUnitBox}
      material={materials.wallTrim}
      position={[position[0], height / 2, position[2]]}
      rotation={[0, rotationY, 0]}
      scale={[length, height, width]}
      receiveShadow={receiveShadow}
      castShadow={castShadow}
    />
  )
}

/**
 * Camada 3 — Transições arquitetônicas de piso (soleiras, degraus, pilastras e frisos)
 * estritamente dentro de `Y ∈ [0, 0.016]` (`< NAVIGATION_OVERLAY_MIN_Y = 0.02`).
 */
export function EdgeTransitionLayer({
  transitions,
  boardMetrics,
  gridSize,
  sharedUnitBox,
  receiveShadow = true,
  castShadow = true,
}: EdgeTransitionLayerProps) {
  const materials = useMemo<TransitionMaterials>(
    () => ({
      thresholdStone: new THREE.MeshStandardMaterial({
        color: '#635c52',
        roughness: 0.84,
        metalness: 0.06,
      }),
      interiorThreshold: new THREE.MeshStandardMaterial({
        color: '#574a3c',
        roughness: 0.82,
        metalness: 0.05,
      }),
      wallTrim: new THREE.MeshStandardMaterial({
        color: '#342e28',
        roughness: 0.9,
        metalness: 0.06,
      }),
      archPilaster: new THREE.MeshStandardMaterial({
        color: '#6e675d',
        roughness: 0.8,
        metalness: 0.08,
      }),
      stairsStone: new THREE.MeshStandardMaterial({
        color: '#585a60',
        roughness: 0.82,
        metalness: 0.08,
      }),
      outerBevel: new THREE.MeshStandardMaterial({
        color: '#28221d',
        roughness: 0.88,
        metalness: 0.1,
      }),
    }),
    [],
  )

  useEffect(() => {
    return () => {
      materials.thresholdStone.dispose()
      materials.interiorThreshold.dispose()
      materials.wallTrim.dispose()
      materials.archPilaster.dispose()
      materials.stairsStone.dispose()
      materials.outerBevel.dispose()
    }
  }, [materials])

  const transforms = useMemo(
    () =>
      transitions
        .filter(t => t.kind !== 'seamless-blend')
        .map(transition =>
          computeEdgeTransitionTransform(transition, boardMetrics, gridSize),
        ),
    [transitions, boardMetrics, gridSize],
  )

  if (transforms.length === 0) return null

  return (
    <group name="modular-floor-layer-3-transitions">
      {transforms.map(item =>
        renderTransitionGeometry(
          item,
          sharedUnitBox,
          materials,
          receiveShadow,
          castShadow,
        ),
      )}
    </group>
  )
}
