import { useEffect, useMemo, useRef } from "react";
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

  const uTimeRef = useRef<{ value: number } | null>(null);

  useEffect(() => {
    uTimeRef.current = bundle ? bundle.uTime : null;
    if (!bundle) return () => {};
    return () => {
      uTimeRef.current = null;
      bundle.smokeMesh.dispose();
      bundle.emberMesh.dispose();
      bundle.smokeGeometry.dispose();
      bundle.emberGeometry.dispose();
      bundle.smokeMaterial.dispose();
      bundle.emberMaterial.dispose();
      bundle.smokeTexture.dispose();
      bundle.emberTexture.dispose();
    };
  }, [bundle]);

  useFrame((state) => {
    if (reducedMotion || !uTimeRef.current) return;
    uTimeRef.current.value = state.clock.elapsedTime;
  });

  if (!bundle) return null;

  return (
    <group name="outskirts-quarks-vfx">
      <primitive object={bundle.smokeMesh} />
      <primitive object={bundle.emberMesh} />
    </group>
  );
}
