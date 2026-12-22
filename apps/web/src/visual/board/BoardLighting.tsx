import { memo, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  attachShadowMapController,
  type ShadowMapControllerHandle,
} from "./shadowUpdateController";
import type { BoardBounds, BoardLightingConfig, BoardLightingPreset } from "./types";

export interface BoardLightingProps {
  readonly bounds: BoardBounds;
  readonly config?: BoardLightingConfig;
}

interface PresetValues {
  readonly skyColor: string;
  readonly groundColor: string;
  readonly hemiIntensity: number;
  readonly keyColor: string;
  readonly keyIntensity: number;
  readonly fillColor: string;
  readonly fillIntensity: number;
  readonly torchColor: string;
  readonly torchIntensity: number;
  readonly defaultTorches: boolean;
}

interface TorchSpec {
  readonly id: string;
  readonly position: readonly [number, number, number];
}

const PRESETS: Readonly<Record<BoardLightingPreset, PresetValues>> = {
  twilight: {
    skyColor: "#9dbce2",
    groundColor: "#4a3b34",
    hemiIntensity: 0.92,
    keyColor: "#ffe2b8",
    keyIntensity: 1.52,
    fillColor: "#8eb4eb",
    fillIntensity: 0.62,
    torchColor: "#ff8a38",
    torchIntensity: 9.5,
    defaultTorches: false,
  },
  "medieval-warm": {
    skyColor: "#f5e4cb",
    groundColor: "#1d222e",
    hemiIntensity: 0.52,
    keyColor: "#ffe4bc",
    keyIntensity: 1.0,
    fillColor: "#8ea4c8",
    fillIntensity: 0.24,
    torchColor: "#ff9e4a",
    torchIntensity: 1.4,
    defaultTorches: true,
  },
  torchlight: {
    skyColor: "#e8cfa8",
    groundColor: "#1b1d28",
    hemiIntensity: 0.72,
    keyColor: "#ffca82",
    keyIntensity: 1.35,
    fillColor: "#6f85ad",
    fillIntensity: 0.3,
    torchColor: "#ff8226",
    torchIntensity: 10,
    defaultTorches: true,
  },
  "neutral-inspection": {
    skyColor: "#ffffff",
    groundColor: "#d0d4dc",
    hemiIntensity: 1.4,
    keyColor: "#ffffff",
    keyIntensity: 1.3,
    fillColor: "#ffffff",
    fillIntensity: 0.35,
    torchColor: "#ffdfb0",
    torchIntensity: 0,
    defaultTorches: false,
  },
};

function buildCornerTorches(
  width: number,
  depth: number,
  enabled: boolean,
  intensity: number,
): readonly TorchSpec[] {
  if (!enabled || intensity <= 0) return [];
  const insetX = Math.max(width / 2 - 0.8, 1.5);
  const insetZ = Math.max(depth / 2 - 0.8, 1.5);
  return [
    { id: "torch-nw", position: [-insetX, 3.2, -insetZ] },
    { id: "torch-ne", position: [insetX, 3.2, -insetZ] },
    { id: "torch-sw", position: [-insetX, 3.2, insetZ] },
    { id: "torch-se", position: [insetX, 3.2, insetZ] },
  ];
}

function BoardDirectionalLights(props: {
  readonly preset: PresetValues;
  readonly shadowExtent: number;
  readonly lightHeight: number;
  readonly keyLightIntensity: number;
  readonly castShadows: boolean;
  readonly shadowMapSize: number;
}) {
  return (
    <>
      <directionalLight
        position={[-props.shadowExtent * 0.65, props.lightHeight, props.shadowExtent * 0.5]}
        intensity={props.keyLightIntensity}
        color={props.preset.keyColor}
        castShadow={props.castShadows}
        shadow-mapSize={[props.shadowMapSize, props.shadowMapSize]}
        shadow-radius={3.2}
        shadow-bias={-0.00025}
        shadow-normalBias={0.018}
        shadow-camera-near={1}
        shadow-camera-far={props.lightHeight * 3}
        shadow-camera-left={-props.shadowExtent}
        shadow-camera-right={props.shadowExtent}
        shadow-camera-top={props.shadowExtent}
        shadow-camera-bottom={-props.shadowExtent}
      />
      <directionalLight
        position={[props.shadowExtent * 0.7, props.lightHeight * 0.7, -props.shadowExtent * 0.6]}
        intensity={props.preset.fillIntensity}
        color={props.preset.fillColor}
      />
    </>
  );
}

export const BoardLighting = memo(function BoardLighting({ bounds, config }: BoardLightingProps) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const shadowControllerRef = useRef<ShadowMapControllerHandle | null>(null);
  const preset = PRESETS[config?.preset ?? "medieval-warm"];
  const castShadows = config?.castShadows ?? true;
  const shadowMapSize = config?.shadowMapSize ?? 1536;
  const ambientIntensity = config?.ambientIntensity ?? preset.hemiIntensity;
  const keyLightIntensity = config?.keyLightIntensity ?? preset.keyIntensity;
  const enableCornerTorches = config?.enableCornerTorches ?? preset.defaultTorches;
  const shadowExtent = Math.max(bounds.width, bounds.depth, 5) * 0.65;
  const lightHeight = Math.max(12, Math.max(bounds.width, bounds.depth) * 1.1);

  const cornerTorches = useMemo(
    () =>
      buildCornerTorches(bounds.width, bounds.depth, enableCornerTorches, preset.torchIntensity),
    [bounds.width, bounds.depth, enableCornerTorches, preset.torchIntensity],
  );

  useEffect(() => {
    if (!castShadows) {
      shadowControllerRef.current = null;
      return () => {};
    }
    const controller = attachShadowMapController(gl.shadowMap, {
      shadowMapType: THREE.PCFSoftShadowMap,
      onRefresh: invalidate,
    });
    shadowControllerRef.current = controller;
    invalidate();
    return () => {
      controller.dispose();
      shadowControllerRef.current = null;
    };
  }, [gl, castShadows, invalidate]);

  const lightingSignature = `${preset.keyColor}:${String(castShadows)}:${String(shadowMapSize)}:${String(ambientIntensity)}:${String(keyLightIntensity)}:${String(enableCornerTorches)}:${String(shadowExtent)}:${String(lightHeight)}`;
  const lastLightingSignatureRef = useRef<string>(lightingSignature);

  useEffect(() => {
    if (lastLightingSignatureRef.current === lightingSignature) {
      return;
    }
    lastLightingSignatureRef.current = lightingSignature;
    shadowControllerRef.current?.requestRefresh();
    invalidate();
  }, [lightingSignature, invalidate]);

  useFrame((_, delta) => {
    shadowControllerRef.current?.step(delta);
  });

  return (
    <group name="board-lighting">
      <hemisphereLight args={[preset.skyColor, preset.groundColor, ambientIntensity]} />
      <BoardDirectionalLights
        preset={preset}
        shadowExtent={shadowExtent}
        lightHeight={lightHeight}
        keyLightIntensity={keyLightIntensity}
        castShadows={castShadows}
        shadowMapSize={shadowMapSize}
      />
      {cornerTorches.map((torch) => (
        <pointLight
          key={torch.id}
          position={[torch.position[0], torch.position[1], torch.position[2]]}
          color={preset.torchColor}
          intensity={preset.torchIntensity}
          distance={Math.max(bounds.tileSize * 1.8, 7)}
          decay={2}
        />
      ))}
    </group>
  );
});
