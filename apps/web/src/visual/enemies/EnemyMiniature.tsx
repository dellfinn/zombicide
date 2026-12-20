import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import {
  CharacterAnimationController,
  type VisualAnimationState,
} from '../animations'
import {
  ENEMY_BOARD_SCALE,
  loadModelWithAnimations,
  stableHash32,
} from '../assets'
import {
  attachNecromancerSignatureProps,
  prepareCharacterGltfHierarchy,
} from '../equipment'
import { sampleEnemyAnimation } from './animation'
import { getEnemyVisualSpec, quarterTurnToRadians } from './archetypes'
import {
  createEnemyAssetCache,
  type EnemyArchetypeMaterials,
  type EnemyAssetCache,
  type EnemySharedGeometries,
} from './geometryCache'
import {
  MINIATURE_BASE_Y,
  type EnemyArchetype,
  type EnemyHoverIntent,
  type EnemySelectIntent,
  type EnemyVisualInstance,
  type WorldVec3,
} from './types'

export interface EnemyMiniatureProps {
  readonly enemy: EnemyVisualInstance
  readonly position?: WorldVec3
  readonly facingRadians?: number
  readonly assetCache?: EnemyAssetCache
  readonly isHovered?: boolean
  readonly isInteractable?: boolean
  readonly onSelectEnemy?: (intent: EnemySelectIntent) => void
  readonly onHoverEnemy?: (intent: EnemyHoverIntent | null) => void
}

interface ModelErrorBoundaryProps {
  readonly fallback: ReactNode
  readonly children: ReactNode
}

interface ModelErrorBoundaryState {
  readonly hasError: boolean
}

class ModelErrorBoundary extends Component<
  ModelErrorBoundaryProps,
  ModelErrorBoundaryState
> {
  constructor(props: ModelErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(): ModelErrorBoundaryState {
    return { hasError: true }
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback
    }
    return this.props.children
  }
}

interface GltfEnemyModelProps {
  readonly enemyId: string
  readonly archetype: EnemyArchetype
  readonly modelUrl: string
  readonly animationUrl?: string
  readonly targetHeight: number
  readonly baseHeight: number
  readonly targetDiameter: number
  readonly animationState: VisualAnimationState
  readonly fallback: ReactNode
}

function GltfEnemyModel({
  enemyId,
  archetype,
  modelUrl,
  animationUrl,
  targetHeight,
  baseHeight,
  targetDiameter,
  animationState,
  fallback,
}: GltfEnemyModelProps) {
  const invalidate = useThree((state) => state.invalidate)
  const [loadedRoot, setLoadedRoot] = useState<THREE.Group | null>(null)
  const controllerRef = useRef<CharacterAnimationController | null>(null)
  const lastStateRef = useRef<VisualAnimationState | null>(null)

  // Fase inicial determinística por ID para que os Lerdos da horda não caminhem sincronizados
  const phaseOffsetSec = useMemo(
    () => (stableHash32(enemyId) % 1000) / 1000 * 2.4,
    [enemyId],
  )

  useEffect(() => {
    let cancelled = false

    loadModelWithAnimations(modelUrl, animationUrl)
      .then(({ scene, animations }) => {
        if (cancelled) return

        // Oculta acessórios soltos do Necromante antes de calcular bounds
        if (archetype === 'necromancer') {
          prepareCharacterGltfHierarchy(scene, {
            presentationNodes: ['Cajado', 'Caveira'],
            hideBaseNode: false,
          })
        }

        scene.updateMatrixWorld(true)
        const box = new THREE.Box3()
        scene.traverse((node) => {
          if (node instanceof THREE.Mesh && node.visible) {
            box.expandByObject(node)
          }
        })

        const size = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        const diameter = Math.hypot(size.x, size.z)

        // Usa escala uniforme ENEMY_BOARD_SCALE para os GLBs oficiais em metros (mantendo Abominação > Lerdo)
        const isOfficialPreview = modelUrl.includes('/previews/')
        const scale = isOfficialPreview
          ? ENEMY_BOARD_SCALE
          : box.isEmpty() || !Number.isFinite(size.y) || size.y <= 1e-4
            ? ENEMY_BOARD_SCALE
            : Math.min(targetHeight / size.y, targetDiameter / Math.max(diameter, 1e-4))

        const wrapper = new THREE.Group()
        scene.position.set(-center.x, -box.min.y, -center.z)
        wrapper.scale.setScalar(scale)
        wrapper.position.y = baseHeight
        wrapper.add(scene)

        // Encaixa Cajado em RightHand e Caveira em LeftHand no Necromante após bounds
        if (archetype === 'necromancer') {
          attachNecromancerSignatureProps(scene)
        }

        const controller =
          animations.length > 0
            ? new CharacterAnimationController(scene, animations, {
                defaultFadeSec: 0.14,
                idlePhaseOffsetSec: phaseOffsetSec,
              })
            : null

        if (controller) {
          controller.transitionTo(animationState, { fadeInSec: 0 })
          controller.update(0)
          lastStateRef.current = animationState
        }

        controllerRef.current = controller
        setLoadedRoot(wrapper)
        invalidate()
      })
      .catch(() => {
        if (cancelled) return
        controllerRef.current = null
        setLoadedRoot(null)
        invalidate()
      })

    return () => {
      cancelled = true
      if (controllerRef.current) {
        controllerRef.current.dispose()
        controllerRef.current = null
      }
      lastStateRef.current = null
      setLoadedRoot(null)
    }
  }, [
    modelUrl,
    animationUrl,
    archetype,
    targetHeight,
    baseHeight,
    targetDiameter,
    phaseOffsetSec,
    invalidate,
  ])

  useEffect(() => {
    const controller = controllerRef.current
    if (!controller) return
    if (lastStateRef.current === animationState) return
    lastStateRef.current = animationState
    controller.transitionTo(animationState)
    invalidate()
  }, [animationState, invalidate])

  useFrame((_, delta) => {
    const controller = controllerRef.current
    if (!controller || !controller.isAnimating()) return
    controller.update(delta)
    if (controller.getState() !== 'DEAD') {
      invalidate()
    }
  })

  if (!loadedRoot) {
    return <>{fallback}</>
  }

  return <primitive object={loadedRoot} />
}

interface ProceduralSculptProps {
  readonly archetype: EnemyArchetype
  readonly baseRadius: number
  readonly baseHeight: number
  readonly geometries: EnemySharedGeometries
  readonly materials: EnemyArchetypeMaterials
}

/**
 * Silhuetas procedurais medievais distintas por arquétipo.
 * Todas as bases (plinth) apoiam-se exatamente em Y = 0 (fundo do cilindro em y = 0).
 */
function ProceduralEnemySculpt({
  archetype,
  baseRadius,
  baseHeight,
  geometries,
  materials,
}: ProceduralSculptProps) {
  const plinthY = baseHeight * 0.45
  const ringY = baseHeight * 0.92
  const feetY = baseHeight

  return (
    <group>
      {/* Plinto metálico apoiado exatamente em Y = 0 */}
      <mesh
        geometry={geometries.cylinder12}
        material={materials.plinth}
        position={[0, plinthY, 0]}
        scale={[baseRadius, baseHeight * 0.9, baseRadius]}
        castShadow
        receiveShadow
      />
      {/* Aro colorido identificador de arquétipo */}
      <mesh
        geometry={geometries.cylinder12}
        material={materials.baseRing}
        position={[0, ringY, 0]}
        scale={[baseRadius * 0.96, baseHeight * 0.24, baseRadius * 0.96]}
        castShadow
        receiveShadow
      />

      {archetype === 'walker' && (
        <group position={[0, feetY, 0]}>
          {/* Pernas */}
          <mesh
            geometry={geometries.box}
            material={materials.plinth}
            position={[-0.1, 0.2, 0]}
            scale={[0.12, 0.4, 0.16]}
            castShadow
          />
          <mesh
            geometry={geometries.box}
            material={materials.plinth}
            position={[0.1, 0.2, 0.03]}
            scale={[0.12, 0.4, 0.16]}
            castShadow
          />
          {/* Tronco encurvado */}
          <mesh
            geometry={geometries.cylinder8}
            material={materials.garment}
            position={[0, 0.56, 0.02]}
            rotation={[0.14, 0, 0]}
            scale={[0.2, 0.44, 0.17]}
            castShadow
          />
          {/* Braços estendidos */}
          <mesh
            geometry={geometries.box}
            material={materials.skin}
            position={[-0.22, 0.64, 0.2]}
            rotation={[-0.18, 0, 0.12]}
            scale={[0.09, 0.1, 0.42]}
            castShadow
          />
          <mesh
            geometry={geometries.box}
            material={materials.skin}
            position={[0.22, 0.61, 0.22]}
            rotation={[-0.12, 0, -0.1]}
            scale={[0.09, 0.1, 0.44]}
            castShadow
          />
          {/* Cabeça + olhos */}
          <mesh
            geometry={geometries.dodeca}
            material={materials.skin}
            position={[0, 0.92, 0.06]}
            scale={[0.17, 0.18, 0.17]}
            castShadow
          />
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[-0.055, 0.93, 0.2]}
            scale={[0.04, 0.03, 0.025]}
          />
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[0.055, 0.93, 0.2]}
            scale={[0.04, 0.03, 0.025]}
          />
        </group>
      )}

      {archetype === 'runner' && (
        <group position={[0, feetY, 0]}>
          {/* Passada inclinada em corrida */}
          <mesh
            geometry={geometries.box}
            material={materials.plinth}
            position={[-0.08, 0.18, -0.07]}
            rotation={[-0.38, 0, 0]}
            scale={[0.09, 0.38, 0.12]}
            castShadow
          />
          <mesh
            geometry={geometries.box}
            material={materials.plinth}
            position={[0.08, 0.18, 0.09]}
            rotation={[0.42, 0, 0]}
            scale={[0.09, 0.38, 0.12]}
            castShadow
          />
          {/* Tronco esguio projetado para frente */}
          <mesh
            geometry={geometries.cylinder8}
            material={materials.garment}
            position={[0, 0.5, 0.1]}
            rotation={[0.45, 0, 0]}
            scale={[0.15, 0.4, 0.13]}
            castShadow
          />
          {/* Garras/braços tensos */}
          <mesh
            geometry={geometries.box}
            material={materials.skin}
            position={[-0.18, 0.52, 0.12]}
            rotation={[0.35, 0.2, 0.2]}
            scale={[0.07, 0.08, 0.36]}
            castShadow
          />
          <mesh
            geometry={geometries.box}
            material={materials.skin}
            position={[0.18, 0.52, 0.14]}
            rotation={[0.3, -0.2, -0.2]}
            scale={[0.07, 0.08, 0.36]}
            castShadow
          />
          {/* Cabeça baixa e avançada */}
          <mesh
            geometry={geometries.dodeca}
            material={materials.skin}
            position={[0, 0.78, 0.22]}
            scale={[0.14, 0.15, 0.15]}
            castShadow
          />
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[-0.045, 0.79, 0.35]}
            scale={[0.042, 0.025, 0.025]}
          />
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[0.045, 0.79, 0.35]}
            scale={[0.042, 0.025, 0.025]}
          />
        </group>
      )}

      {archetype === 'fatty' && (
        <group position={[0, feetY, 0]}>
          {/* Pernas robustas */}
          <mesh
            geometry={geometries.cylinder8}
            material={materials.plinth}
            position={[-0.16, 0.2, 0]}
            scale={[0.13, 0.4, 0.13]}
            castShadow
          />
          <mesh
            geometry={geometries.cylinder8}
            material={materials.plinth}
            position={[0.16, 0.2, 0]}
            scale={[0.13, 0.4, 0.13]}
            castShadow
          />
          {/* Barriga/tronco volumoso */}
          <mesh
            geometry={geometries.dodeca}
            material={materials.skin}
            position={[0, 0.62, 0.04]}
            scale={[0.36, 0.38, 0.34]}
            castShadow
          />
          {/* Cinta de armadura enferrujada */}
          <mesh
            geometry={geometries.cylinder12}
            material={materials.accent}
            position={[0, 0.56, 0.03]}
            scale={[0.35, 0.12, 0.33]}
            castShadow
          />
          {/* Braços pesados */}
          <mesh
            geometry={geometries.box}
            material={materials.garment}
            position={[-0.36, 0.68, 0.14]}
            rotation={[-0.22, 0, 0.18]}
            scale={[0.16, 0.18, 0.44]}
            castShadow
          />
          <mesh
            geometry={geometries.box}
            material={materials.garment}
            position={[0.36, 0.68, 0.14]}
            rotation={[-0.22, 0, -0.18]}
            scale={[0.16, 0.18, 0.44]}
            castShadow
          />
          {/* Cabeça embutida nos ombros */}
          <mesh
            geometry={geometries.dodeca}
            material={materials.skin}
            position={[0, 1.06, 0.08]}
            scale={[0.2, 0.19, 0.2]}
            castShadow
          />
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[-0.065, 1.07, 0.25]}
            scale={[0.045, 0.03, 0.025]}
          />
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[0.065, 1.07, 0.25]}
            scale={[0.045, 0.03, 0.025]}
          />
        </group>
      )}

      {archetype === 'necromancer' && (
        <group position={[0, feetY, 0]}>
          {/* Manto longo cônico */}
          <mesh
            geometry={geometries.cone8}
            material={materials.garment}
            position={[0, 0.52, 0]}
            scale={[0.28, 1.04, 0.28]}
            castShadow
          />
          {/* Gola / ombreiras cerimoniais */}
          <mesh
            geometry={geometries.cylinder8}
            material={materials.accent}
            position={[0, 0.94, 0]}
            scale={[0.24, 0.1, 0.22]}
            castShadow
          />
          {/* Capuz pontudo */}
          <mesh
            geometry={geometries.cone6}
            material={materials.garment}
            position={[0, 1.24, -0.02]}
            rotation={[-0.18, 0, 0]}
            scale={[0.2, 0.38, 0.2]}
            castShadow
          />
          {/* Rosto pálido sob o capuz */}
          <mesh
            geometry={geometries.dodeca}
            material={materials.skin}
            position={[0, 1.12, 0.05]}
            scale={[0.13, 0.14, 0.13]}
            castShadow
          />
          {/* Olhos arcanos */}
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[-0.045, 1.13, 0.16]}
            scale={[0.035, 0.026, 0.02]}
          />
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[0.045, 1.13, 0.16]}
            scale={[0.035, 0.026, 0.02]}
          />
          {/* Cajado arcano com cristal brilhante */}
          <mesh
            geometry={geometries.cylinder8}
            material={materials.plinth}
            position={[0.28, 0.68, 0.12]}
            rotation={[0.08, 0, -0.06]}
            scale={[0.032, 1.36, 0.032]}
            castShadow
          />
          <mesh
            geometry={geometries.octa}
            material={materials.eyeGlow}
            position={[0.32, 1.4, 0.17]}
            scale={[0.095, 0.14, 0.095]}
          />
        </group>
      )}

      {archetype === 'abomination' && (
        <group position={[0, feetY, 0]}>
          {/* Pernas colossais */}
          <mesh
            geometry={geometries.cylinder8}
            material={materials.garment}
            position={[-0.22, 0.28, 0]}
            scale={[0.17, 0.56, 0.18]}
            castShadow
          />
          <mesh
            geometry={geometries.cylinder8}
            material={materials.garment}
            position={[0.22, 0.28, 0]}
            scale={[0.17, 0.56, 0.18]}
            castShadow
          />
          {/* Torso monstruoso assimétrico */}
          <mesh
            geometry={geometries.dodeca}
            material={materials.skin}
            position={[0, 0.88, 0.05]}
            scale={[0.48, 0.52, 0.42]}
            castShadow
          />
          {/* Ombreiras ósseas com espinhos */}
          <mesh
            geometry={geometries.cone6}
            material={materials.accent}
            position={[-0.36, 1.38, -0.04]}
            rotation={[0, 0, 0.45]}
            scale={[0.11, 0.36, 0.11]}
            castShadow
          />
          <mesh
            geometry={geometries.cone6}
            material={materials.accent}
            position={[0.38, 1.44, -0.02]}
            rotation={[0, 0, -0.38]}
            scale={[0.13, 0.44, 0.13]}
            castShadow
          />
          {/* Braços colossais com garras */}
          <mesh
            geometry={geometries.box}
            material={materials.skin}
            position={[-0.5, 0.9, 0.22]}
            rotation={[-0.3, 0.15, 0.22]}
            scale={[0.22, 0.24, 0.68]}
            castShadow
          />
          <mesh
            geometry={geometries.box}
            material={materials.skin}
            position={[0.5, 0.84, 0.26]}
            rotation={[-0.18, -0.15, -0.22]}
            scale={[0.24, 0.26, 0.72]}
            castShadow
          />
          {/* Cabeça com chifres */}
          <mesh
            geometry={geometries.dodeca}
            material={materials.skin}
            position={[0, 1.44, 0.16]}
            scale={[0.25, 0.24, 0.25]}
            castShadow
          />
          <mesh
            geometry={geometries.cone6}
            material={materials.accent}
            position={[-0.16, 1.66, 0.14]}
            rotation={[0.15, 0, 0.45]}
            scale={[0.06, 0.24, 0.06]}
            castShadow
          />
          <mesh
            geometry={geometries.cone6}
            material={materials.accent}
            position={[0.16, 1.66, 0.14]}
            rotation={[0.15, 0, -0.45]}
            scale={[0.06, 0.24, 0.06]}
            castShadow
          />
          {/* Olhos rubros */}
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[-0.085, 1.46, 0.37]}
            scale={[0.065, 0.04, 0.03]}
          />
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[0.085, 1.46, 0.37]}
            scale={[0.065, 0.04, 0.03]}
          />
        </group>
      )}

      {archetype === 'generic' && (
        <group position={[0, feetY, 0]}>
          <mesh
            geometry={geometries.cylinder8}
            material={materials.garment}
            position={[0, 0.44, 0]}
            scale={[0.21, 0.88, 0.2]}
            castShadow
          />
          <mesh
            geometry={geometries.dodeca}
            material={materials.skin}
            position={[0, 0.96, 0.02]}
            scale={[0.16, 0.17, 0.16]}
            castShadow
          />
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[-0.05, 0.97, 0.16]}
            scale={[0.038, 0.026, 0.02]}
          />
          <mesh
            geometry={geometries.box}
            material={materials.eyeGlow}
            position={[0.05, 0.97, 0.16]}
            scale={[0.038, 0.026, 0.02]}
          />
        </group>
      )}
    </group>
  )
}

/**
 * Miniatura 3D individual de um inimigo em React Three Fiber.
 * - Base apoiada exatamente em Y = 0.
 * - Suporta `modelUrl` GLB/GLTF com fallback procedural automático.
 * - Compatível com `frameloop="demand"` (chama `invalidate()` apenas enquanto animando).
 */
export function EnemyMiniature({
  enemy,
  position = [0, MINIATURE_BASE_Y, 0],
  facingRadians,
  assetCache,
  isHovered = false,
  isInteractable = true,
  onSelectEnemy,
  onHoverEnemy,
}: EnemyMiniatureProps) {
  const invalidate = useThree(state => state.invalidate)

  // Cache local apenas quando o componente é montado fora de `EnemyHordeGroup`
  const ownCache = useMemo(
    () => (assetCache ? null : createEnemyAssetCache()),
    [assetCache],
  )

  useEffect(() => {
    return () => {
      ownCache?.dispose()
    }
  }, [ownCache])

  const cache = assetCache ?? ownCache!
  const spec = useMemo(() => getEnemyVisualSpec(enemy.typeId), [enemy.typeId])
  const matSet = cache.materials[spec.archetype]

  const rootRef = useRef<THREE.Group>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const elapsedRef = useRef<number>(0)

  const visualState = enemy.transition?.state ?? enemy.visualState ?? 'idle'
  const isTargeted = Boolean(enemy.isTargeted || visualState === 'targeted')
  const transitionKey = `${visualState}:${enemy.transition?.eventKey ?? ''}:${position[0]},${position[2]}`
  const skeletalState: VisualAnimationState = useMemo(() => {
    if (visualState === 'eliminated') return 'DYING'
    if (visualState === 'damaged') return 'TAKING_DAMAGE'
    if (visualState === 'attacking') {
      return spec.archetype === 'necromancer' ? 'CASTING' : 'ATTACKING'
    }
    if (visualState === 'moving') {
      return spec.archetype === 'runner' ? 'RUNNING' : 'WALKING'
    }
    return 'IDLE'
  }, [visualState, spec.archetype])

  useEffect(() => {
    elapsedRef.current = 0
    invalidate()
  }, [transitionKey, invalidate])

  const resolvedFacing =
    facingRadians ??
    enemy.facingRadians ??
    (enemy.facing !== undefined ? quarterTurnToRadians(enemy.facing) : 0)

  useFrame((_, delta) => {
    const group = rootRef.current
    if (!group) return

    const clampedDelta = Math.min(delta, 0.05)
    elapsedRef.current += clampedDelta

    const sample = sampleEnemyAnimation({
      state: visualState,
      elapsedSec: elapsedRef.current,
      durationSec: enemy.transition?.durationSec,
      fromPosition: enemy.transition?.fromPosition,
      toPosition: position,
      targetPosition: enemy.transition?.targetPosition,
      isTargeted,
    })

    group.visible = sample.visible
    const hasGltf = Boolean(enemy.modelUrl)
    group.position.set(
      position[0] + sample.offsetX,
      MINIATURE_BASE_Y + (hasGltf ? 0 : sample.offsetY),
      position[2] + sample.offsetZ,
    )
    group.rotation.set(hasGltf ? 0 : sample.tiltX, resolvedFacing, hasGltf ? 0 : sample.tiltZ)
    group.scale.setScalar(sample.scale)

    const ring = ringRef.current
    if (ring) {
      const showRing = isInteractable && (isTargeted || isHovered)
      ring.visible = showRing && sample.visible
      if (showRing) {
        const pulseScale = spec.baseRadius * (1.16 + sample.targetPulse * 0.14)
        ring.scale.set(pulseScale, pulseScale, 1)
      }
    }

    if (sample.active) {
      invalidate()
    }
  })

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isInteractable || !onSelectEnemy) return
    event.stopPropagation()
    if (event.delta >= 8) return
    onSelectEnemy({
      kind: 'select_enemy',
      enemyId: enemy.id,
      zoneId: enemy.zoneId,
      typeId: enemy.typeId,
    })
  }

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    if (!isInteractable || !onHoverEnemy) return
    event.stopPropagation()
    onHoverEnemy({
      kind: 'hover_enemy',
      enemyId: enemy.id,
      zoneId: enemy.zoneId,
      typeId: enemy.typeId,
    })
  }

  const handlePointerOut = () => {
    if (!onHoverEnemy) return
    onHoverEnemy(null)
  }

  const hitColliderRadius = Math.max(0.46, spec.baseRadius * 1.45)
  const hitColliderHeight = Math.max(1.45, spec.bodyHeight * 1.15)

  const proceduralFallback = (
    <ProceduralEnemySculpt
      archetype={spec.archetype}
      baseRadius={spec.baseRadius}
      baseHeight={spec.baseHeight}
      geometries={cache.geometries}
      materials={matSet}
    />
  )

  return (
    <group
      ref={rootRef}
      name={`enemy-miniature-${enemy.id}`}
      position={[position[0], MINIATURE_BASE_Y, position[2]]}
      rotation={[0, resolvedFacing, 0]}
      onClick={isInteractable ? handleClick : undefined}
      onPointerOver={isInteractable ? handlePointerOver : undefined}
      onPointerOut={isInteractable ? handlePointerOut : undefined}
    >
      {/* Cilindro invisível de hitbox confiável apenas quando o inimigo é um alvo clicável,
          permitindo que cliques/hovers atravessem inimigos não atacáveis até o piso da zona */}
      {isInteractable ? (
        <mesh
          name={`enemy-hitbox-${enemy.id}`}
          geometry={cache.geometries.cylinder12}
          material={cache.hitColliderMaterial}
          position={[0, hitColliderHeight * 0.5, 0]}
          scale={[hitColliderRadius, hitColliderHeight, hitColliderRadius]}
        />
      ) : null}

      {/* Anel de alvo em combate na camada de overlay (Y = 0.04 ∈ [0.02, 0.06]) */}
      <mesh
        ref={ringRef}
        geometry={cache.geometries.targetRing}
        material={matSet.targetRing}
        position={[0, 0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[spec.baseRadius * 1.2, spec.baseRadius * 1.2, 1]}
        visible={isInteractable && (isTargeted || isHovered)}
      />

      {enemy.modelUrl ? (
        <ModelErrorBoundary key={enemy.modelUrl} fallback={proceduralFallback}>
          <GltfEnemyModel
            enemyId={enemy.id}
            archetype={spec.archetype}
            modelUrl={enemy.modelUrl}
            animationUrl={enemy.animationUrl}
            targetHeight={spec.bodyHeight}
            targetDiameter={spec.baseRadius * (spec.archetype === 'necromancer' ? 4.5 : 6)}
            baseHeight={0}
            animationState={skeletalState}
            fallback={proceduralFallback}
          />
        </ModelErrorBoundary>
      ) : (
        proceduralFallback
      )}
    </group>
  )
}
