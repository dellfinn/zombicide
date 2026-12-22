import { useEffect, useMemo } from "react";
import { DEFAULT_MINIATURE_BASE_HEIGHT, MINIATURE_BASE_Y } from "./constants";
import type { ProceduralGeometryLibrary, ProceduralResourcePool } from "./proceduralAssets";
import {
  createSurvivorMaterialSet,
  syncSurvivorMaterialFlash,
  type SurvivorMaterialSet,
} from "./proceduralSurvivorMaterials";
import { SurvivorArms, SurvivorHead, SurvivorLegs, SurvivorTorso } from "./ProceduralSurvivorBody";
import { ProceduralSurvivorWeapons } from "./ProceduralSurvivorWeapons";
import type { ResolvedSurvivorVisualFlags, SurvivorModelSpec } from "./types";

export interface ProceduralSurvivorMeshProps {
  readonly model: SurvivorModelSpec;
  readonly flags: ResolvedSurvivorVisualFlags;
  readonly pool: ProceduralResourcePool;
  readonly damageFlash: number;
  readonly baseOnly?: boolean;
}

function SurvivorBasePlinth({
  g,
  materials,
}: {
  readonly g: ProceduralGeometryLibrary;
  readonly materials: SurvivorMaterialSet;
}) {
  const plinthH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.56;
  const ringH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.34;
  const capH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.14;
  return (
    <>
      <mesh
        geometry={g.basePlinth}
        material={materials.plinth}
        position={[0, MINIATURE_BASE_Y + plinthH * 0.5, 0]}
        castShadow={false}
        receiveShadow
      />
      <mesh
        geometry={g.baseRing}
        material={materials.baseRing}
        position={[0, MINIATURE_BASE_Y + plinthH + ringH * 0.5, 0]}
        castShadow={false}
        receiveShadow
      />
      <mesh
        geometry={g.baseTopCap}
        material={materials.baseCap}
        position={[0, MINIATURE_BASE_Y + plinthH + ringH + capH * 0.5, 0]}
        castShadow={false}
        receiveShadow
      />
    </>
  );
}

const CLOAK_ARCHETYPES = new Set(["mage", "warrior", "ranger", "cleric"]);

function SurvivorBodyFigure({
  model,
  g,
  materials,
}: {
  readonly model: SurvivorModelSpec;
  readonly g: ProceduralGeometryLibrary;
  readonly materials: SurvivorMaterialSet;
}) {
  const isHeavy = model.archetype === "warrior" || model.archetype === "smith";
  const isSilas = model.modelId === "preset-silas";
  const hasHood = model.archetype === "cleric" || (model.archetype === "ranger" && !isSilas);
  const hasCloak = CLOAK_ARCHETYPES.has(model.archetype);
  const torsoScaleX = isHeavy ? 1.18 : model.archetype === "duelist" ? 0.88 : 1;
  const scale = model.modelScale ?? 1;

  return (
    <group
      position={[0, MINIATURE_BASE_Y + DEFAULT_MINIATURE_BASE_HEIGHT, 0]}
      scale={[scale, scale, scale]}
    >
      <SurvivorLegs g={g} materials={materials} isHeavy={isHeavy} />
      <SurvivorTorso
        model={model}
        g={g}
        materials={materials}
        isHeavy={isHeavy}
        hasCloak={hasCloak}
        torsoScaleX={torsoScaleX}
      />
      <SurvivorArms
        model={model}
        g={g}
        materials={materials}
        isHeavy={isHeavy}
        torsoScaleX={torsoScaleX}
      />
      <SurvivorHead model={model} g={g} materials={materials} hasHood={hasHood} isSilas={isSilas} />
      <ProceduralSurvivorWeapons
        weapon={model.weapon}
        g={g}
        materials={materials}
        torsoScaleX={torsoScaleX}
      />
    </group>
  );
}

export function ProceduralSurvivorMesh({
  model,
  flags,
  pool,
  damageFlash,
  baseOnly = false,
}: ProceduralSurvivorMeshProps) {
  const materials = useMemo(
    () =>
      createSurvivorMaterialSet(model, flags.baseRingColor, flags.isDefeated, flags.isExhausted),
    [model, flags.baseRingColor, flags.isDefeated, flags.isExhausted],
  );
  useEffect(
    () => () => {
      materials.dispose();
    },
    [materials],
  );
  useEffect(() => {
    syncSurvivorMaterialFlash(materials, flags.accentEmissiveIntensity, damageFlash);
  }, [materials, flags.accentEmissiveIntensity, damageFlash]);

  return (
    <group name={`survivor-procedural-${model.modelId}`}>
      <SurvivorBasePlinth g={pool.geometries} materials={materials} />
      {!baseOnly && <SurvivorBodyFigure model={model} g={pool.geometries} materials={materials} />}
    </group>
  );
}
