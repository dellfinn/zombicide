import type { EnemyVisualTransition, WorldVec3 } from "./types";

interface VinishPreset {
  readonly filename: string;
  readonly motion: { readonly name: "Walk" | "Run"; readonly rate: number };
  readonly seconds: number;
}

const presets: Readonly<Record<string, VinishPreset>> = {
  walker: { filename: "zombie-woman.glb", motion: { name: "Walk", rate: 0.8 }, seconds: 0.92 },
  runner: { filename: "zombie-runner.glb", motion: { name: "Run", rate: 1.2 }, seconds: 0.47 },
  fatty: { filename: "zombie-bloated.glb", motion: { name: "Walk", rate: 0.58 }, seconds: 1.12 },
};

// Keep original GLBs ~80k triangles, but limit detail cost for large hordes.
export const MAX_VINISH_ON_BOARD = 12;
export const getVinishPreset = (type: string) =>
  Object.hasOwn(presets, type) ? presets[type] : undefined;

export function projectVinishMovement(
  preset: VinishPreset,
  from: WorldVec3,
  to: WorldVec3,
  round: number,
):
  | {
      readonly facingRadians: number;
      readonly transition: EnemyVisualTransition;
    }
  | undefined {
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
  if (Math.hypot(dx, dz) < 0.001) return undefined;
  return {
    facingRadians: Math.atan2(dx, dz),
    transition: {
      state: "moving",
      eventKey: round,
      fromPosition: from,
      durationSec: preset.seconds,
    },
  };
}
