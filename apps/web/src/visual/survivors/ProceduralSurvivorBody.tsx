import type { ProceduralGeometryLibrary } from "./proceduralAssets";
import type { SurvivorMaterialSet } from "./proceduralSurvivorMaterials";
import type { SurvivorModelSpec } from "./types";

export { SurvivorHead } from "./ProceduralSurvivorHead";

interface BodyPartProps {
  readonly model: SurvivorModelSpec;
  readonly g: ProceduralGeometryLibrary;
  readonly materials: SurvivorMaterialSet;
  readonly isHeavy: boolean;
  readonly torsoScaleX: number;
}

export function SurvivorLegs({
  g,
  materials,
  isHeavy,
}: Omit<BodyPartProps, "model" | "torsoScaleX">) {
  return (
    <>
      {[-1, 1].map((side) => (
        <group
          key={side}
          position={[side * 0.118, 0, side * 0.055]}
          rotation={[side * 0.09, side * 0.19, side * 0.09]}
        >
          <mesh
            geometry={g.boot}
            material={materials.wood}
            position={[0, 0.056, 0.036]}
            scale={[0.076, 0.055, 0.135]}
            castShadow
          />
          <mesh
            geometry={g.leg}
            material={materials.secondary}
            position={[0, 0.246, -0.022]}
            scale={[1, 1.22, 0.98]}
            castShadow
          />
          <mesh
            geometry={g.leg}
            material={isHeavy ? materials.metal : materials.wood}
            position={[0, 0.142, 0.02]}
            scale={[1.18, 0.62, 1.07]}
            castShadow
          />
          {isHeavy && (
            <mesh
              geometry={g.detail}
              material={materials.metal}
              position={[0, 0.245, 0.055]}
              scale={[0.067, 0.055, 0.03]}
              castShadow
            />
          )}
        </group>
      ))}
    </>
  );
}

function SurvivorTorsoDetails({ model, g, materials, isHeavy, torsoScaleX }: BodyPartProps) {
  return (
    <>
      {isHeavy &&
        [0.5, 0.55, 0.6].map((y) => (
          <mesh
            key={y}
            geometry={g.detail}
            material={materials.metal}
            position={[0, y, 0.095]}
            scale={[0.15 * torsoScaleX, 0.052, 0.061]}
            castShadow
          />
        ))}
      <mesh
        geometry={g.strap}
        material={materials.wood}
        position={[0, 0.585, 0.148]}
        rotation={[0, 0, -0.55]}
        castShadow
      />
      {(model.archetype === "duelist" || model.archetype === "cleric") &&
        [-1, 1].map((side) => (
          <mesh
            key={side}
            geometry={g.detail}
            material={model.archetype === "duelist" ? materials.linen : materials.cloak}
            position={[side * 0.104, 0.357, 0.088]}
            rotation={[0, 0, side * 0.38]}
            scale={[0.077, 0.14, 0.055]}
            castShadow
          />
        ))}
      {(model.archetype === "cleric" || model.archetype === "mage") &&
        [-1, 1].map((side) => (
          <mesh
            key={side}
            geometry={g.detail}
            material={materials.linen}
            position={[side * 0.07, 0.77, 0.088]}
            rotation={[0, 0, side * 0.46]}
            scale={[0.105, 0.035, 0.067]}
            castShadow
          />
        ))}
    </>
  );
}

export function SurvivorTorso(props: BodyPartProps & { readonly hasCloak: boolean }) {
  const { g, materials, hasCloak, torsoScaleX } = props;
  return (
    <>
      {hasCloak && (
        <mesh
          geometry={g.cloak}
          material={materials.cloak}
          position={[0.014, 0.47, -0.045]}
          scale={[torsoScaleX, 1, 1]}
          rotation={[0.09, 0.1, -0.055]}
          castShadow
          receiveShadow
        />
      )}
      <mesh
        geometry={g.torso}
        material={materials.primary}
        position={[0, 0.565, 0]}
        scale={[torsoScaleX, 1, 0.81]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={g.belt}
        material={materials.wood}
        position={[0, 0.427, 0]}
        scale={[torsoScaleX, 1, 0.84]}
        castShadow
      />
      <mesh
        geometry={g.pin}
        material={materials.accent}
        position={[0, 0.43, 0.135]}
        rotation={[Math.PI / 2, 0, 0]}
      />
      <mesh
        geometry={g.detail}
        material={materials.wood}
        position={[0.122 * torsoScaleX, 0.393, 0.086]}
        scale={[0.048, 0.059, 0.036]}
        castShadow
      />
      <SurvivorTorsoDetails {...props} />
    </>
  );
}

interface ArmSideProps {
  readonly side: -1 | 1;
  readonly g: ProceduralGeometryLibrary;
  readonly materials: SurvivorMaterialSet;
  readonly sleeve: SurvivorMaterialSet["primary"];
  readonly isHeavy: boolean;
}

function SurvivorShoulderMeshes({ side, g, materials, sleeve, isHeavy }: ArmSideProps) {
  return (
    <>
      <mesh
        geometry={g.shoulder}
        material={isHeavy ? materials.metal : sleeve}
        position={[side * 0.014, 0.014, 0.005]}
        scale={isHeavy ? [0.102, 0.077, 0.098] : [0.073, 0.056, 0.071]}
        rotation={[0, side * 0.14, -side * 0.24]}
        castShadow
      />
      {isHeavy && (
        <mesh
          geometry={g.shoulder}
          material={materials.primary}
          position={[side * 0.038, -0.034, 0.002]}
          scale={[0.084, 0.064, 0.085]}
          rotation={[0, 0, -side * 0.24]}
          castShadow
        />
      )}
    </>
  );
}

function SurvivorArmSide(props: ArmSideProps & { readonly torsoScaleX: number }) {
  const { side, g, materials, sleeve, isHeavy, torsoScaleX } = props;
  return (
    <group position={[side * 0.193 * torsoScaleX, 0.722, 0.01]}>
      <SurvivorShoulderMeshes {...props} />
      <mesh
        geometry={g.arm}
        material={sleeve}
        position={[side * 0.043, -0.098, 0.031]}
        rotation={[-0.23, 0, side * 0.22]}
        castShadow
      />
      <mesh
        geometry={g.arm}
        material={isHeavy ? materials.metal : materials.wood}
        position={[side * 0.072, -0.174, 0.12]}
        rotation={[-0.94, 0, side * 0.18]}
        scale={[0.84, 0.88, 0.93]}
        castShadow
      />
      <mesh
        geometry={g.detail}
        material={materials.skin}
        position={[side * 0.076, -0.212, 0.192]}
        scale={[0.046, 0.045, 0.048]}
        castShadow
      />
    </group>
  );
}

export function SurvivorArms({ model, g, materials, isHeavy, torsoScaleX }: BodyPartProps) {
  const sleeve =
    model.archetype === "duelist"
      ? materials.linen
      : model.archetype === "smith"
        ? materials.skin
        : materials.primary;
  return (
    <>
      <SurvivorArmSide
        side={-1}
        g={g}
        materials={materials}
        sleeve={sleeve}
        isHeavy={isHeavy}
        torsoScaleX={torsoScaleX}
      />
      <SurvivorArmSide
        side={1}
        g={g}
        materials={materials}
        sleeve={sleeve}
        isHeavy={isHeavy}
        torsoScaleX={torsoScaleX}
      />
    </>
  );
}
