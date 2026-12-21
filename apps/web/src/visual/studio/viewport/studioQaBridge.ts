import * as THREE from "three";
import type {
  StudioOrbitControlsLike,
  StudioQaBridge,
  StudioQaHandAngle,
  StudioQaHandSide,
} from "./types.ts";

export interface StudioQaBridgeContext {
  readonly modelId: string;
  readonly getScene: () => THREE.Object3D | null;
  readonly getMixer: () => THREE.AnimationMixer | null;
  readonly getActiveAction: () => THREE.AnimationAction | null;
  readonly getCamera: () => Pick<THREE.Camera, "position" | "lookAt">;
  readonly getControls: () => StudioOrbitControlsLike | null;
  readonly onProgress: (currentTimeSec: number, durationSec: number) => void;
}

const HAND_BONE_PATTERN = /Hand|Finger|Thumb|Socket/;

function resolveFocusDirection(
  side: StudioQaHandSide,
  angle: StudioQaHandAngle,
): readonly [number, number, number] {
  const dirs: Readonly<Record<StudioQaHandAngle, readonly [number, number, number]>> = {
    front: [0, 0.04, 1],
    back: [0, 0.04, -1],
    left: [-1, 0.03, 0],
    right: [1, 0.03, 0],
    top: [0, 1, 0.15],
    iso: [side === "Left" ? 0.72 : -0.72, 0.45, 0.72],
  };
  return dirs[angle];
}

export function createStudioQaBridge(ctx: StudioQaBridgeContext): StudioQaBridge {
  return {
    modelId: ctx.modelId,
    getInfo: () => {
      const scene = ctx.getScene();
      const action = ctx.getActiveAction();
      const bones: string[] = [];
      scene?.traverse((node) => {
        if (node.name && HAND_BONE_PATTERN.test(node.name)) {
          bones.push(node.name);
        }
      });
      return {
        modelId: ctx.modelId,
        clip: action?.getClip().name ?? null,
        time: action ? Number(action.time.toFixed(3)) : 0,
        duration: action ? Number(action.getClip().duration.toFixed(3)) : 0,
        bones: [...new Set(bones)].toSorted((a, b) => a.localeCompare(b)),
      };
    },
    seekFraction: (frac: number) => {
      const mixer = ctx.getMixer();
      const action = ctx.getActiveAction();
      if (!mixer || !action) return false;
      const dur = action.getClip().duration;
      const clamped = Math.max(0, Math.min(frac * dur, dur));
      const wasPaused = action.paused;
      action.paused = false;
      action.time = clamped;
      mixer.update(0);
      action.paused = wasPaused;
      ctx.onProgress(clamped, dur);
      return true;
    },
    focusHand: (side, angle, dist = 0.42) => {
      const scene = ctx.getScene();
      if (!scene) return { ok: false };
      scene.updateMatrixWorld(true);
      const bone =
        scene.getObjectByName(`${side}HandSocket`) ?? scene.getObjectByName(`${side}Hand`);
      if (!bone) return { ok: false };
      const target = new THREE.Vector3();
      bone.getWorldPosition(target);
      const dir = resolveFocusDirection(side, angle);
      const offset = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(dist);
      const camPos = target.clone().add(offset);
      const camera = ctx.getCamera();
      camera.position.copy(camPos);
      const controls = ctx.getControls();
      if (controls) {
        controls.target.copy(target);
        controls.update();
      } else {
        camera.lookAt(target);
      }
      return {
        ok: true,
        bone: bone.name,
        target: target.toArray().map((v) => Number(v.toFixed(3))),
        pos: camPos.toArray().map((v) => Number(v.toFixed(3))),
      };
    },
  };
}

export function registerStudioQaBridge(
  bridge: StudioQaBridge,
  targetWindow?: { __STUDIO_QA__?: StudioQaBridge },
): () => void {
  const host = targetWindow ?? (typeof window !== "undefined" ? window : undefined);
  if (!host) {
    return () => {};
  }
  host.__STUDIO_QA__ = bridge;
  return () => {
    if (host.__STUDIO_QA__?.modelId === bridge.modelId) {
      delete host.__STUDIO_QA__;
    }
  };
}
