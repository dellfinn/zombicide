export type PipelineGateStatus = "PASS" | "WARN" | "FAIL";

export interface PipelineStageGate {
  readonly stage: string;
  readonly name: string;
  readonly status: PipelineGateStatus;
  readonly summary: string;
}

export interface PipelineColorSignatureCheck {
  readonly bucket: string;
  readonly label: string;
  readonly actualRatio: number;
  readonly minRatio: number;
  readonly maxRatio: number;
  readonly status: PipelineGateStatus;
}

export interface PipelineVisualLandmark {
  readonly id: string;
  readonly label: string;
  readonly critical: boolean;
  readonly status: PipelineGateStatus;
  readonly note: string;
}

export interface PipelineIterationEntry {
  readonly iteration: number;
  readonly exposure: number;
  readonly compareUrl: string;
  readonly frontRgbDistance: number;
  readonly isoRgbDistance: number;
  readonly histDistance?: number;
  readonly signatureFailCount?: number;
  readonly frontLumaDelta: number;
  readonly frontSatDelta: number;
  readonly paletteStatus: string;
  readonly avgRgbDistance: number;
}

export interface PipelineAnimationReport {
  readonly clip: string;
  readonly isLoop: boolean;
  readonly status: PipelineGateStatus;
  readonly maxMotionDelta: number;
  readonly meanMotionDelta: number;
  readonly loopSeamDelta: number;
  readonly groundingMinZ: number;
  readonly groundingMaxZ: number;
  readonly bboxExplosionRatio: number;
  readonly issues: readonly string[];
  readonly warnings: readonly string[];
  readonly contactSheetUrl: string;
  readonly frameCount: number;
  readonly frameRange?: readonly [number, number];
}

export interface PipelineCharacterQaReport {
  readonly id: string;
  readonly label: string;
  readonly archetype: string;
  readonly archetypeLabel: string;
  readonly generatedAt: string;
  readonly overallStatus: PipelineGateStatus;
  readonly iterationsRun: number;
  readonly iterationPolicy: { readonly min: number; readonly max: number };
  readonly bestIteration: number;
  readonly referenceUrl: string;
  readonly miniatureUrl?: string | null;
  readonly panelCount?: number;
  readonly turnaroundCompareUrl: string;
  readonly backViewUrl: string;
  readonly sideViewUrl: string;
  readonly telemetry: {
    readonly meshCount: number;
    readonly triangleCount: number;
    readonly materialCount: number;
    readonly uvLayers: readonly string[];
    readonly boneCount: number;
    readonly maxBoneInfluences: number;
    readonly boundsMeters: {
      readonly width: number;
      readonly depth: number;
      readonly height: number;
      readonly minZ: number;
    };
  };
  readonly colorSignatureChecks?: readonly PipelineColorSignatureCheck[];
  readonly silhouetteBands?: {
    readonly head: number;
    readonly shoulders: number;
    readonly waist: number;
    readonly hips: number;
    readonly feet: number;
    readonly waist_to_shoulder_ratio: number;
  };
  readonly silhouetteChecks?: {
    readonly maxWaistToShoulderRatio?: number;
    readonly notes?: string;
  };
  readonly visualLandmarks?: readonly PipelineVisualLandmark[];
  readonly stageGates: readonly PipelineStageGate[];
  readonly iterations: readonly PipelineIterationEntry[];
  readonly animations: readonly PipelineAnimationReport[];
}

export interface PipelinePilotManifest {
  readonly schemaVersion: string;
  readonly generatedAt: string;
  readonly pipelineSpecPath: string;
  readonly iterationPolicy: { readonly min: number; readonly max: number };
  readonly pilotIds: readonly string[];
  readonly characters: Readonly<Record<string, PipelineCharacterQaReport>>;
}

export function isPipelinePilotManifest(value: unknown): value is PipelinePilotManifest {
  if (typeof value !== "object" || value === null) return false;
  return (
    "pilotIds" in value &&
    Array.isArray(value.pilotIds) &&
    "characters" in value &&
    typeof value.characters === "object" &&
    value.characters !== null
  );
}
