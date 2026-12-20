import { useCallback, useState } from 'react'
import type { StudioCameraPresetId, StudioLightingPresetId } from '../studioCatalog'

export interface UseStudioViewportControlsResult {
  readonly cameraPreset: StudioCameraPresetId
  readonly cameraResetVersion: number
  readonly lightingPreset: StudioLightingPresetId
  readonly autoRotate: boolean
  readonly showGrid: boolean
  readonly showBase: boolean
  readonly showSkeleton: boolean
  readonly showWireframe: boolean
  readonly showBounds: boolean
  readonly hidePresentationNodes: boolean
  readonly selectCameraPreset: (preset: StudioCameraPresetId) => void
  readonly resetCamera: () => void
  readonly setLightingPreset: (preset: StudioLightingPresetId) => void
  readonly toggleAutoRotate: () => void
  readonly toggleShowGrid: () => void
  readonly toggleShowBase: () => void
  readonly toggleShowSkeleton: () => void
  readonly toggleShowWireframe: () => void
  readonly toggleShowBounds: () => void
  readonly toggleHidePresentationNodes: () => void
}

export function useStudioViewportControls(): UseStudioViewportControlsResult {
  const [cameraPreset, setCameraPreset] = useState<StudioCameraPresetId>('front')
  const [cameraResetVersion, setCameraResetVersion] = useState(0)
  const [lightingPreset, setLightingPreset] = useState<StudioLightingPresetId>('studio')
  const [autoRotate, setAutoRotate] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [showBase, setShowBase] = useState(true)
  const [showSkeleton, setShowSkeleton] = useState(false)
  const [showWireframe, setShowWireframe] = useState(false)
  const [showBounds, setShowBounds] = useState(false)
  const [hidePresentationNodes, setHidePresentationNodes] = useState(true)

  const selectCameraPreset = useCallback((preset: StudioCameraPresetId) => {
    setCameraPreset(preset)
    setCameraResetVersion((v) => v + 1)
  }, [])

  const resetCamera = useCallback(() => {
    setCameraResetVersion((v) => v + 1)
  }, [])

  const toggleAutoRotate = useCallback(() => setAutoRotate((v) => !v), [])
  const toggleShowGrid = useCallback(() => setShowGrid((v) => !v), [])
  const toggleShowBase = useCallback(() => setShowBase((v) => !v), [])
  const toggleShowSkeleton = useCallback(() => setShowSkeleton((v) => !v), [])
  const toggleShowWireframe = useCallback(() => setShowWireframe((v) => !v), [])
  const toggleShowBounds = useCallback(() => setShowBounds((v) => !v), [])
  const toggleHidePresentationNodes = useCallback(() => setHidePresentationNodes((v) => !v), [])

  return {
    cameraPreset,
    cameraResetVersion,
    lightingPreset,
    autoRotate,
    showGrid,
    showBase,
    showSkeleton,
    showWireframe,
    showBounds,
    hidePresentationNodes,
    selectCameraPreset,
    resetCamera,
    setLightingPreset,
    toggleAutoRotate,
    toggleShowGrid,
    toggleShowBase,
    toggleShowSkeleton,
    toggleShowWireframe,
    toggleShowBounds,
    toggleHidePresentationNodes,
  }
}
