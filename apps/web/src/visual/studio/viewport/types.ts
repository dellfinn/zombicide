import type * as THREE from "three";
import type { EquipmentStance } from "../../survivors/GltfSurvivorModel";
import type {
  StudioCameraPresetId,
  StudioLightingPresetId,
  StudioModelEntry,
  StudioModelTelemetry,
} from "../studioCatalog";

export type StudioQaHandSide = "Right" | "Left";

export type StudioQaHandAngle = "front" | "back" | "left" | "right" | "top" | "iso";

export interface StudioQaInfo {
  readonly modelId: string;
  readonly clip: string | null;
  readonly time: number;
  readonly duration: number;
  readonly bones: string[];
}

export interface StudioQaHandFocusResult {
  readonly ok: boolean;
  readonly target?: number[];
  readonly pos?: number[];
  readonly bone?: string;
}

export interface StudioQaBridge {
  modelId: string;
  getInfo: () => StudioQaInfo;
  seekFraction: (frac: number) => boolean;
  focusHand: (
    side: StudioQaHandSide,
    angle: StudioQaHandAngle,
    dist?: number,
  ) => StudioQaHandFocusResult;
}

declare global {
  interface Window {
    __STUDIO_QA__?: StudioQaBridge;
  }
}

export interface StudioModelMetrics {
  readonly meshCount: number;
  readonly triangleCount: number;
  readonly boneCount: number;
  readonly foundBones: readonly string[];
}

export interface StudioOrbitControlsLike {
  readonly target: THREE.Vector3;
  update: () => void;
}

export interface StudioViewport3DProps {
  readonly model: StudioModelEntry;
  readonly selectedClipName: string | null;
  readonly isPlaying: boolean;
  readonly forceLoop: boolean;
  readonly playbackSpeed: number;
  readonly seekTimeSec: number | null;
  readonly seekVersion: number;
  readonly clipReplayVersion?: number;
  readonly equippedItemIds: readonly string[];
  readonly activeStance?: EquipmentStance;
  readonly hidePresentationNodes: boolean;
  readonly showBase: boolean;
  readonly showGrid: boolean;
  readonly showSkeleton: boolean;
  readonly showWireframe: boolean;
  readonly showBounds: boolean;
  readonly autoRotate: boolean;
  readonly lightingPreset: StudioLightingPresetId;
  readonly cameraPreset: StudioCameraPresetId;
  readonly cameraResetVersion: number;
  readonly onTelemetryChange: (telemetry: StudioModelTelemetry) => void;
  readonly onPlaybackProgress: (currentTimeSec: number, durationSec: number) => void;
  readonly onClipEnded?: () => void;
}
