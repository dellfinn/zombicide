import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  cloneSkinnedGltfScene,
  loadGltfAsset,
  resolveAssetUrl,
} from '../assets'

export interface GltfPieceModelProps {
  /** Caminho relativo em previews/ (ex.: "pecas/porta-neutra-fechada.glb") */
  readonly previewPath: string
  readonly scale?: number
  readonly rotationY?: number
  readonly yOffset?: number
  /** Opcional: callback executado uma vez sobre a cena clonada ao carregar */
  readonly onSceneReady?: (scene: THREE.Object3D) => void
  /** Opcional: callback chamado a cada frame enquanto ativo (retorna true para continuar invalidando) */
  readonly onFrameUpdate?: (scene: THREE.Object3D, delta: number) => boolean
  /** Fallback procedural exibido durante carregamento ou em caso de erro */
  readonly fallback: ReactNode
}

/**
 * Componente genérico reutilizável para renderizar qualquer GLB de `previews/pecas/`
 * ou `previews/cenario/` apoiado exatamente em Y = 0, com cache compartilhado,
 * fallback procedural automático e compatibilidade com `frameloop="demand"`.
 */
export function GltfPieceModel({
  previewPath,
  scale = 1,
  rotationY = 0,
  yOffset = 0,
  onSceneReady,
  onFrameUpdate,
  fallback,
}: GltfPieceModelProps) {
  const invalidate = useThree((state) => state.invalidate)
  const [sceneRoot, setSceneRoot] = useState<THREE.Group | null>(null)
  const clonedSceneRef = useRef<THREE.Object3D | null>(null)
  const onSceneReadyRef = useRef(onSceneReady)
  const onFrameUpdateRef = useRef(onFrameUpdate)
  onSceneReadyRef.current = onSceneReady
  onFrameUpdateRef.current = onFrameUpdate

  useEffect(() => {
    let cancelled = false
    const url = resolveAssetUrl(previewPath)

    loadGltfAsset(url)
      .then((gltf) => {
        if (cancelled) return
        const cloned = cloneSkinnedGltfScene(gltf)

        // Centraliza em XZ e apoia a base do modelo exatamente em Y = 0
        cloned.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(cloned)
        if (!box.isEmpty()) {
          const center = new THREE.Vector3()
          box.getCenter(center)
          cloned.position.x -= center.x
          cloned.position.z -= center.z
          cloned.position.y -= box.min.y
        }

        const wrapper = new THREE.Group()
        wrapper.scale.setScalar(scale)
        wrapper.position.y = yOffset
        wrapper.rotation.y = rotationY
        wrapper.add(cloned)

        clonedSceneRef.current = cloned
        onSceneReadyRef.current?.(cloned)
        setSceneRoot(wrapper)
        invalidate()
      })
      .catch(() => {
        if (cancelled) return
        clonedSceneRef.current = null
        setSceneRoot(null)
        invalidate()
      })

    return () => {
      cancelled = true
      clonedSceneRef.current = null
      setSceneRoot(null)
    }
  }, [previewPath, scale, rotationY, yOffset, invalidate])

  useFrame((_, delta) => {
    const cloned = clonedSceneRef.current
    const updater = onFrameUpdateRef.current
    if (!cloned || !updater) return
    const keepAnimating = updater(cloned, Math.min(delta, 0.05))
    if (keepAnimating) {
      invalidate()
    }
  })

  if (!sceneRoot) {
    return <>{fallback}</>
  }

  return <primitive object={sceneRoot} />
}
