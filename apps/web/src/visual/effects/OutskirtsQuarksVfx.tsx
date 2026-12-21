import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { extractOutskirtsLights, type OutskirtsPlacement } from "./outskirtsLayout";
import { buildOutskirtsQuarksBundle, type QuarksVfxBundle } from "./outskirtsQuarksBuilder";

export interface OutskirtsQuarksVfxProps {
  readonly placements: readonly OutskirtsPlacement[];
  readonly reducedMotion?: boolean;
}

export function OutskirtsQuarksVfx({ placements, reducedMotion = false }: OutskirtsQuarksVfxProps) {
  const lights = useMemo(() => extractOutskirtsLights(placements), [placements]);

  const bundle = useMemo<QuarksVfxBundle | null>(() => {
    if (reducedMotion || lights.length === 0 || typeof document === "undefined") {
      return null;
    }
    return buildOutskirtsQuarksBundle(lights);
  }, [lights, reducedMotion]);

  useEffect(() => {
    if (!bundle) return () => {};
    return () => {
      for (const ps of bundle.systems) {
        bundle.batchRenderer.deleteSystem(ps);
        ps.dispose();
      }
      for (const batch of bundle.batchRenderer.batches) {
        batch.dispose();
      }
      bundle.batchRenderer.batches.length = 0;
      bundle.batchRenderer.clear();
      bundle.emittersGroup.clear();
      bundle.smokeMaterial.dispose();
      bundle.emberMaterial.dispose();
      bundle.smokeTexture.dispose();
      bundle.emberTexture.dispose();
    };
  }, [bundle]);

  useFrame((_, delta) => {
    if (reducedMotion || !bundle) return;
    bundle.batchRenderer.update(Math.min(delta, 0.05));
  });

  if (!bundle) return null;

  return (
    <group name="outskirts-quarks-vfx">
      <primitive object={bundle.batchRenderer} />
      <primitive object={bundle.emittersGroup} />
    </group>
  );
}
