import { useCallback, useState } from "react";
import type { StudioCameraPresetId, StudioLightingPresetId } from "../studioCatalog";

export interface UseStudioViewportControlsResult {
  readonly cameraPreset: StudioCameraPresetId;
  readonly cameraResetVersion: number;
  readonly lightingPreset: StudioLightingPresetId;
  readonly autoRotate: boolean;
  readonly showGrid: boolean;
  readonly showBase: boolean;
  readonly showSkeleton: boolean;
  readonly showWireframe: boolean;
  readonly showBounds: boolean;
  readonly hidePresentationNodes: boolean;
  readonly selectCameraPreset: (preset: StudioCameraPresetId) => void;
  readonly resetCamera: () => void;
  readonly setLightingPreset: (preset: StudioLightingPresetId) => void;
  readonly toggleAutoRotate: () => void;
  readonly toggleShowGrid: () => void;
  readonly toggleShowBase: () => void;
  readonly toggleShowSkeleton: () => void;
  readonly toggleShowWireframe: () => void;
  readonly toggleShowBounds: () => void;
  readonly toggleHidePresentationNodes: () => void;
}

function useBooleanToggle(initial: boolean): readonly [boolean, () => void] {
  const [value, setValue] = useState(initial);
  const toggle = useCallback(() => {
    setValue((prev) => !prev);
  }, []);
  return [value, toggle] as const;
}

export function useStudioViewportControls(): UseStudioViewportControlsResult {
  const [cameraPreset, setCameraPreset] = useState<StudioCameraPresetId>("front");
  const [cameraResetVersion, setCameraResetVersion] = useState(0);
  const [lightingPreset, setLightingPreset] = useState<StudioLightingPresetId>("studio");
  const [autoRotate, toggleAutoRotate] = useBooleanToggle(false);
  const [showGrid, toggleShowGrid] = useBooleanToggle(true);
  const [showBase, toggleShowBase] = useBooleanToggle(true);
  const [showSkeleton, toggleShowSkeleton] = useBooleanToggle(false);
  const [showWireframe, toggleShowWireframe] = useBooleanToggle(false);
  const [showBounds, toggleShowBounds] = useBooleanToggle(false);
  const [hidePresentationNodes, toggleHidePresentationNodes] = useBooleanToggle(true);

  const selectCameraPreset = useCallback((preset: StudioCameraPresetId) => {
    setCameraPreset(preset);
    setCameraResetVersion((v) => v + 1);
  }, []);
  const resetCamera = useCallback(() => {
    setCameraResetVersion((v) => v + 1);
  }, []);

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
  };
}
