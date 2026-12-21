import { useEffect, useRef, type ComponentRef, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { STUDIO_CAMERA_PRESETS, type StudioCameraPresetId } from "../studioCatalog";

export interface CameraRigProps {
  readonly presetId: StudioCameraPresetId;
  readonly resetVersion: number;
  readonly autoRotate: boolean;
  readonly externalControlsRef?: RefObject<ComponentRef<typeof OrbitControls> | null>;
}

export function CameraRig({
  presetId,
  resetVersion,
  autoRotate,
  externalControlsRef,
}: CameraRigProps) {
  const { camera } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);

  useEffect(() => {
    if (externalControlsRef) {
      externalControlsRef.current = controlsRef.current;
    }
    return () => {
      if (externalControlsRef) {
        externalControlsRef.current = null;
      }
    };
  }, [externalControlsRef]);

  useEffect(() => {
    if (resetVersion < 0) return;
    const preset = STUDIO_CAMERA_PRESETS.find((p) => p.id === presetId) ?? STUDIO_CAMERA_PRESETS[0];
    camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
    const controls = controlsRef.current;
    if (controls) {
      controls.target.set(preset.target[0], preset.target[1], preset.target[2]);
      controls.update();
    } else {
      camera.lookAt(preset.target[0], preset.target[1], preset.target[2]);
    }
  }, [camera, presetId, resetVersion]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={0.12}
      maxDistance={9}
      maxPolarAngle={Math.PI * 0.65}
      autoRotate={autoRotate}
      autoRotateSpeed={2.2}
    />
  );
}
