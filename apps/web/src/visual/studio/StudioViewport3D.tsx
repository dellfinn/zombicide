import { useRef, type ComponentRef } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, type OrbitControls } from "@react-three/drei";
import { createVigiliaWebGpuRenderer, resolveR3fCanvas } from "../renderer/webgpuRenderer";
import { CameraRig } from "./viewport/CameraRig";
import { StudioCanvasErrorBoundary } from "./viewport/StudioCanvasErrorBoundary";
import { StudioCharacterStage } from "./viewport/StudioCharacterStage";
import { StudioLights } from "./viewport/StudioLights";
import type { StudioViewport3DProps } from "./viewport/types";

export type { StudioQaBridge, StudioViewport3DProps } from "./viewport/types";

function createStudioRenderer(defaultProps: { readonly canvas: HTMLCanvasElement | EventTarget }) {
  return createVigiliaWebGpuRenderer({
    canvas: resolveR3fCanvas(defaultProps.canvas),
    antialias: true,
    alpha: true,
    shadows: true,
  });
}

export function StudioViewport3D(props: StudioViewport3DProps) {
  const externalControlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);

  return (
    <StudioCanvasErrorBoundary>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 1.35, 3.1], fov: 38, near: 0.05, far: 60 }}
        gl={createStudioRenderer}
      >
        <StudioLights preset={props.lightingPreset} />

        {props.showGrid ? (
          <>
            <Grid
              args={[10, 10]}
              cellSize={0.5}
              cellThickness={0.5}
              cellColor="#473c2d"
              sectionSize={2}
              sectionThickness={1}
              sectionColor="#8e7448"
              fadeDistance={14}
              position={[0, -0.002, 0]}
            />
            <axesHelper args={[1.2]} />
          </>
        ) : null}

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} receiveShadow>
          <planeGeometry args={[20, 20]} />
          <shadowMaterial transparent opacity={0.35} />
        </mesh>

        <StudioCharacterStage
          model={props.model}
          selectedClipName={props.selectedClipName}
          isPlaying={props.isPlaying}
          forceLoop={props.forceLoop}
          playbackSpeed={props.playbackSpeed}
          seekTimeSec={props.seekTimeSec}
          seekVersion={props.seekVersion}
          clipReplayVersion={props.clipReplayVersion}
          equippedItemIds={props.equippedItemIds}
          activeStance={props.activeStance}
          hidePresentationNodes={props.hidePresentationNodes}
          showBase={props.showBase}
          showSkeleton={props.showSkeleton}
          showWireframe={props.showWireframe}
          showBounds={props.showBounds}
          onTelemetryChange={props.onTelemetryChange}
          onPlaybackProgress={props.onPlaybackProgress}
          onClipEnded={props.onClipEnded}
          externalControlsRef={externalControlsRef}
        />

        <CameraRig
          presetId={props.cameraPreset}
          resetVersion={props.cameraResetVersion}
          autoRotate={props.autoRotate}
          externalControlsRef={externalControlsRef}
        />
      </Canvas>
    </StudioCanvasErrorBoundary>
  );
}
