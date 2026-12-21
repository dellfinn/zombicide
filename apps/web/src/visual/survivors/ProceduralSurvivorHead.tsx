import type { ProceduralGeometryLibrary } from "./proceduralAssets";
import type { SurvivorMaterialSet } from "./proceduralSurvivorMaterials";
import type { SurvivorModelSpec } from "./types";

interface HeadProps {
  readonly model: SurvivorModelSpec;
  readonly g: ProceduralGeometryLibrary;
  readonly materials: SurvivorMaterialSet;
  readonly hasHood: boolean;
  readonly isSilas: boolean;
}

function SurvivorHairAndEars({ model, g, materials, hasHood, isSilas }: HeadProps) {
  const showLocks = !hasHood && model.archetype !== "smith";
  return (
    <>
      {showLocks && (
        <mesh
          geometry={g.detail}
          material={materials.hair}
          position={[-0.027, 1.028, 0.072]}
          rotation={[0, -0.22, 0.31]}
          scale={[0.088, 0.036, 0.052]}
          castShadow
        />
      )}
      {showLocks &&
        [-1, 1].map((side) => (
          <mesh
            key={side}
            geometry={g.fold}
            material={materials.hair}
            position={[side * 0.078, 0.925, -0.005]}
            rotation={[0.22, 0, side * 0.18]}
            scale={[1.25, model.archetype === "duelist" || isSilas ? 0.93 : 0.6, 1.25]}
            castShadow
          />
        ))}
      {isSilas &&
        [-1, 1].map((side) => (
          <mesh
            key={side}
            geometry={g.detail}
            material={materials.skin}
            position={[side * 0.097, 0.954, 0.004]}
            rotation={[0, 0, -side * 0.77]}
            scale={[0.015, 0.046, 0.019]}
            castShadow
          />
        ))}
    </>
  );
}

function SurvivorBeard({ model, g, materials }: Pick<HeadProps, "model" | "g" | "materials">) {
  if (model.archetype !== "smith" && model.archetype !== "mage") return null;
  return (
    <>
      <mesh
        geometry={g.detail}
        material={materials.hair}
        position={[0, 0.831, 0.107]}
        rotation={[-0.21, 0, -0.09]}
        scale={[0.075, model.archetype === "mage" ? 0.104 : 0.079, 0.038]}
        castShadow
      />
      {[-1, 0, 1].map((side) => (
        <mesh
          key={side}
          geometry={g.fold}
          material={materials.hair}
          position={[side * 0.039, 0.821 + (side !== 0 ? 0.031 : 0), 0.126]}
          rotation={[0.26, 0, side * 0.18]}
          scale={[0.78, side !== 0 ? 0.4 : 0.67, 0.88]}
          castShadow
        />
      ))}
    </>
  );
}

export function SurvivorHead(props: HeadProps) {
  const { g, materials, hasHood } = props;
  return (
    <>
      <mesh
        geometry={g.head}
        material={materials.skin}
        position={[0, 0.921, 0.018]}
        scale={[0.83, 1.08, 0.81]}
        castShadow
      />
      <mesh
        geometry={g.detail}
        material={materials.skin}
        position={[0, 0.917, 0.12]}
        scale={[0.025, 0.035, 0.027]}
        castShadow
      />
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          geometry={g.detail}
          material={materials.wood}
          position={[side * 0.036, 0.951, 0.111]}
          scale={[0.016, 0.007, 0.009]}
        />
      ))}
      <mesh
        geometry={hasHood ? g.hood : g.head}
        material={hasHood ? materials.cloak : materials.hair}
        position={hasHood ? [0, 0.967, -0.019] : [0, 0.972, -0.031]}
        scale={hasHood ? [0.91, 1.11, 0.91] : [0.93, 0.86, 1.01]}
        castShadow
      />
      <SurvivorHairAndEars {...props} />
      <SurvivorBeard model={props.model} g={g} materials={materials} />
    </>
  );
}
