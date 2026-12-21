import type { ProceduralGeometryLibrary } from "./proceduralAssets";
import type { SurvivorMaterialSet } from "./proceduralSurvivorMaterials";
import type { SurvivorModelSpec } from "./types";

interface WeaponProps {
  readonly g: ProceduralGeometryLibrary;
  readonly materials: SurvivorMaterialSet;
  readonly torsoScaleX: number;
}

function SwordAndShieldMeshes({
  g,
  materials,
  torsoScaleX,
  withShield,
}: WeaponProps & { readonly withShield: boolean }) {
  return (
    <>
      <group position={[0.193 * torsoScaleX + 0.076, 0.54, 0.202]} rotation={[0.13, 0, -0.29]}>
        <mesh
          geometry={g.swordHilt}
          material={materials.wood}
          position={[0, -0.06, 0]}
          castShadow
        />
        <mesh
          geometry={g.swordGuard}
          material={materials.accent}
          position={[0, 0.04, 0]}
          castShadow
        />
        <mesh
          geometry={g.swordBlade}
          material={materials.metal}
          position={[0, 0.057, 0]}
          castShadow
        />
      </group>
      {withShield && (
        <group
          position={[-0.193 * torsoScaleX - 0.102, 0.5, 0.222]}
          rotation={[Math.PI / 2, 0, 0.23]}
        >
          <mesh geometry={g.shieldBody} material={materials.wood} castShadow receiveShadow />
          <mesh
            geometry={g.shieldBoss}
            material={materials.metal}
            position={[0, 0.04, 0]}
            castShadow
          />
        </group>
      )}
    </>
  );
}

function BowAndQuiverMeshes({ g, materials }: Pick<WeaponProps, "g" | "materials">) {
  return (
    <>
      <group position={[-0.27, 0.55, 0.22]} rotation={[0, -0.19, 0.22]}>
        <mesh
          geometry={g.bowArc}
          material={materials.wood}
          position={[-0.076, 0, 0]}
          rotation={[0, 0, -Math.PI * 0.575]}
          castShadow
        />
        <mesh
          geometry={g.swordHilt}
          material={materials.linen}
          position={[-0.148, 0, 0]}
          scale={[0.12, 3.42, 0.12]}
          castShadow
        />
        <mesh
          geometry={g.swordHilt}
          material={materials.accent}
          position={[0.245, 0, 0]}
          scale={[0.92, 0.44, 0.92]}
          castShadow
        />
      </group>
      <group position={[0.14, 0.68, -0.154]} rotation={[0, -0.35, -0.35]}>
        <mesh
          geometry={g.staffShaft}
          material={materials.wood}
          scale={[1.73, 0.34, 1.73]}
          castShadow
        />
        {[-0.027, 0.012, 0.029].map((x, i) => (
          <mesh
            key={x}
            geometry={g.swordHilt}
            material={materials.linen}
            position={[x, 0.18 + i * 0.018, 0]}
            scale={[0.21, 1.36, 0.21]}
            castShadow
          />
        ))}
      </group>
    </>
  );
}

function DaggerMeshes({ g, materials }: Pick<WeaponProps, "g" | "materials">) {
  return (
    <>
      <mesh
        geometry={g.daggerBlade}
        material={materials.metal}
        position={[0.28, 0.558, 0.207]}
        rotation={[0.7, 0, -0.15]}
        castShadow
      />
      <mesh
        geometry={g.daggerBlade}
        material={materials.metal}
        position={[-0.276, 0.56, 0.2]}
        rotation={[0.65, 0, 0.2]}
        castShadow
      />
    </>
  );
}

function StaffOrHammerMeshes({
  g,
  materials,
  torsoScaleX,
  isHammer,
}: WeaponProps & { readonly isHammer: boolean }) {
  if (!isHammer) {
    return (
      <group position={[0.27, 0.512, 0.207]} rotation={[0.035, 0, -0.17]}>
        <mesh
          geometry={g.staffShaft}
          material={materials.wood}
          position={[0, 0.113, 0]}
          castShadow
        />
        <mesh
          geometry={g.staffCrystal}
          material={materials.accent}
          position={[0, 0.781, 0]}
          castShadow
        />
      </group>
    );
  }
  return (
    <group position={[0.193 * torsoScaleX + 0.075, 0.516, 0.208]} rotation={[0.25, 0, -0.27]}>
      <mesh
        geometry={g.staffShaft}
        material={materials.wood}
        position={[0, 0.15, 0]}
        scale={[1.1, 0.72, 1.1]}
        castShadow
      />
      <mesh
        geometry={g.hammerHead}
        material={materials.metal}
        position={[0, 0.605, 0]}
        rotation={[0, 0.18, 0.045]}
        castShadow
      />
    </group>
  );
}

export function ProceduralSurvivorWeapons({
  weapon,
  g,
  materials,
  torsoScaleX,
}: WeaponProps & { readonly weapon: SurvivorModelSpec["weapon"] }) {
  if (weapon === "sword" || weapon === "shield_sword") {
    return (
      <SwordAndShieldMeshes
        g={g}
        materials={materials}
        torsoScaleX={torsoScaleX}
        withShield={weapon === "shield_sword"}
      />
    );
  }
  if (weapon === "dagger") return <DaggerMeshes g={g} materials={materials} />;
  if (weapon === "staff" || weapon === "hammer") {
    return (
      <StaffOrHammerMeshes
        g={g}
        materials={materials}
        torsoScaleX={torsoScaleX}
        isHammer={weapon === "hammer"}
      />
    );
  }
  if (weapon === "bow") return <BowAndQuiverMeshes g={g} materials={materials} />;
  return null;
}
