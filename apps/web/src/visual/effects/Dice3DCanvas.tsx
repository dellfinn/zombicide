import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { cloneSkinnedGltfScene, loadGltfAsset, resolveAssetUrl } from '../assets'

/**
 * Rotações Euler [x, y, z] que alinham cada face (1 a 6) de `previews/pecas/dado.glb`
 * voltada para a câmera frontal (+Z), garantindo correspondência exata com o resultado
 * sorteado pelo motor (nunca sorteia um segundo resultado no front-end).
 */
export const DIE_FACE_ROTATIONS: Readonly<Record<number, readonly [number, number, number]>> = {
  1: [0, 0, 0],
  2: [Math.PI / 2, 0, 0],
  3: [0, -Math.PI / 2, 0],
  4: [0, Math.PI / 2, 0],
  5: [-Math.PI / 2, 0, 0],
  6: [Math.PI, 0, 0],
}

export function getDieTargetRotation(faceValue: number): readonly [number, number, number] {
  const clamped = Math.max(1, Math.min(6, Math.round(faceValue)))
  return DIE_FACE_ROTATIONS[clamped] ?? DIE_FACE_ROTATIONS[1]
}

interface RollingDieMeshProps {
  readonly value: number
  readonly index: number
  readonly total: number
  readonly isHit: boolean
  readonly animate: boolean
  readonly durationSec: number
  readonly skipSignal: number
}

function RollingDieMesh({
  value,
  index,
  total,
  isHit,
  animate,
  durationSec,
  skipSignal,
}: RollingDieMeshProps) {
  const invalidate = useThree((s) => s.invalidate)
  const groupRef = useRef<THREE.Group>(null)
  const elapsedRef = useRef(0)
  const [dieScene, setDieScene] = useState<THREE.Object3D | null>(null)

  const targetRot = useMemo(() => getDieTargetRotation(value), [value])
  const spacing = 1.45
  const xPos = (index - (total - 1) / 2) * spacing

  useEffect(() => {
    let cancelled = false
    loadGltfAsset(resolveAssetUrl('pecas/dado.glb'))
      .then((gltf) => {
        if (cancelled) return
        const clone = cloneSkinnedGltfScene(gltf)
        clone.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(clone)
        if (!box.isEmpty()) {
          const size = box.getSize(new THREE.Vector3())
          const center = box.getCenter(new THREE.Vector3())
          const maxDim = Math.max(size.x, size.y, size.z, 0.001)
          const normScale = 0.9 / maxDim
          clone.position.set(-center.x * normScale, -center.y * normScale, -center.z * normScale)
          clone.scale.setScalar(normScale)
        }
        setDieScene(clone)
        invalidate()
      })
      .catch(() => {
        if (!cancelled) setDieScene(null)
      })
    return () => {
      cancelled = true
    }
  }, [invalidate])

  useEffect(() => {
    elapsedRef.current = animate && skipSignal === 0 ? 0 : durationSec
    invalidate()
  }, [value, animate, durationSec, skipSignal, invalidate])

  useFrame((_, delta) => {
    const group = groupRef.current
    if (!group) return

    if (!animate || skipSignal > 0 || elapsedRef.current >= durationSec) {
      group.rotation.set(targetRot[0], targetRot[1], targetRot[2])
      group.position.set(xPos, 0, 0)
      return
    }

    elapsedRef.current = Math.min(durationSec, elapsedRef.current + Math.min(delta, 0.05))
    const t = elapsedRef.current / Math.max(0.05, durationSec)
    const easeOut = 1 - Math.pow(1 - t, 3)

    // Rolagem com voltas inteiras + pequenos quiques desacelerando até o valor exato do motor
    const extraTurns = (2 + (index % 2)) * Math.PI * 2
    group.rotation.set(
      targetRot[0] + (1 - easeOut) * extraTurns,
      targetRot[1] + (1 - easeOut) * extraTurns * 0.75,
      targetRot[2] + (1 - easeOut) * Math.PI,
    )
    const bounce = Math.abs(Math.sin(t * Math.PI * 3)) * (1 - t) * 0.45
    group.position.set(xPos, bounce, 0)
    invalidate()
  })

  return (
    <group ref={groupRef} position={[xPos, 0, 0]}>
      {dieScene ? (
        <primitive object={dieScene} />
      ) : (
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.85, 0.85, 0.85]} />
          <meshStandardMaterial
            color={isHit ? '#d4a65a' : '#4a433e'}
            roughness={0.45}
            metalness={0.2}
          />
        </mesh>
      )}
    </group>
  )
}

class Dice3DBoundary extends Component<
  { readonly children: ReactNode; readonly fallback: ReactNode },
  { readonly failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export interface Dice3DCanvasProps {
  readonly rolls: readonly number[]
  readonly threshold: number
  readonly animate: boolean
  readonly durationMs: number
  readonly skipSignal: number
  readonly heightPx?: number
  readonly fallback?: ReactNode
}

export function Dice3DCanvas({
  rolls,
  threshold,
  animate,
  durationMs,
  skipSignal,
  heightPx = 108,
  fallback = null,
}: Dice3DCanvasProps) {
  if (rolls.length === 0) return null
  const visibleRolls = rolls.slice(0, 6)
  const durationSec = Math.max(0.2, durationMs / 1000)

  return (
    <Dice3DBoundary fallback={fallback}>
      <div
        style={{
          width: '100%',
          height: `${heightPx}px`,
          borderRadius: '7px',
          overflow: 'hidden',
          background: 'radial-gradient(circle at center, rgba(46,35,24,0.85), rgba(16,12,10,0.95))',
        }}
        aria-hidden="true"
      >
        <Canvas
          frameloop="demand"
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.5, 4.6], fov: 32 }}
          gl={{ antialias: true, alpha: true }}
        >
          <ambientLight intensity={1.1} />
          <directionalLight position={[3, 5, 5]} intensity={2.2} color="#fff1d6" />
          <directionalLight position={[-3, -2, 3]} intensity={0.9} color="#9ec2e6" />
          {visibleRolls.map((val, idx) => (
            <RollingDieMesh
              key={`${idx}-${val}`}
              value={val}
              index={idx}
              total={visibleRolls.length}
              isHit={val >= threshold}
              animate={animate}
              durationSec={durationSec}
              skipSignal={skipSignal}
            />
          ))}
        </Canvas>
      </div>
    </Dice3DBoundary>
  )
}
