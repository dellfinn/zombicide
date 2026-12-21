import type { EnemyArchetypeMaterials, EnemySharedGeometries } from "./geometryCache";
import type { EnemyArchetype, WorldVec3 } from "./types";

type GeoKey = Exclude<keyof EnemySharedGeometries, "targetRing">;
type MatKey = Exclude<keyof EnemyArchetypeMaterials, "targetRing">;

interface SculptPart {
  readonly id: string;
  readonly geo: GeoKey;
  readonly mat: MatKey;
  readonly pos: WorldVec3;
  readonly rot?: WorldVec3;
  readonly scale: WorldVec3;
  readonly castShadow?: boolean;
}

function p(
  id: string,
  geo: GeoKey,
  mat: MatKey,
  pos: WorldVec3,
  scale: WorldVec3,
  castShadow = true,
  rot?: WorldVec3,
): SculptPart {
  return { id, geo, mat, pos, scale, castShadow, rot };
}

const ARCHETYPE_PARTS: Readonly<Record<EnemyArchetype, readonly SculptPart[]>> = {
  walker: [
    p("leg-l", "box", "plinth", [-0.1, 0.2, 0], [0.12, 0.4, 0.16]),
    p("leg-r", "box", "plinth", [0.1, 0.2, 0.03], [0.12, 0.4, 0.16]),
    p("torso", "cylinder8", "garment", [0, 0.56, 0.02], [0.2, 0.44, 0.17], true, [0.14, 0, 0]),
    p("arm-l", "box", "skin", [-0.22, 0.64, 0.2], [0.09, 0.1, 0.42], true, [-0.18, 0, 0.12]),
    p("arm-r", "box", "skin", [0.22, 0.61, 0.22], [0.09, 0.1, 0.44], true, [-0.12, 0, -0.1]),
    p("head", "dodeca", "skin", [0, 0.92, 0.06], [0.17, 0.18, 0.17]),
    p("eye-l", "box", "eyeGlow", [-0.055, 0.93, 0.2], [0.04, 0.03, 0.025], false),
    p("eye-r", "box", "eyeGlow", [0.055, 0.93, 0.2], [0.04, 0.03, 0.025], false),
  ],
  runner: [
    p("leg-l", "box", "plinth", [-0.08, 0.18, -0.07], [0.09, 0.38, 0.12], true, [-0.38, 0, 0]),
    p("leg-r", "box", "plinth", [0.08, 0.18, 0.09], [0.09, 0.38, 0.12], true, [0.42, 0, 0]),
    p("torso", "cylinder8", "garment", [0, 0.5, 0.1], [0.15, 0.4, 0.13], true, [0.45, 0, 0]),
    p("arm-l", "box", "skin", [-0.18, 0.52, 0.12], [0.07, 0.08, 0.36], true, [0.35, 0.2, 0.2]),
    p("arm-r", "box", "skin", [0.18, 0.52, 0.14], [0.07, 0.08, 0.36], true, [0.3, -0.2, -0.2]),
    p("head", "dodeca", "skin", [0, 0.78, 0.22], [0.14, 0.15, 0.15]),
    p("eye-l", "box", "eyeGlow", [-0.045, 0.79, 0.35], [0.042, 0.025, 0.025], false),
    p("eye-r", "box", "eyeGlow", [0.045, 0.79, 0.35], [0.042, 0.025, 0.025], false),
  ],
  fatty: [
    p("leg-l", "cylinder8", "plinth", [-0.16, 0.2, 0], [0.13, 0.4, 0.13]),
    p("leg-r", "cylinder8", "plinth", [0.16, 0.2, 0], [0.13, 0.4, 0.13]),
    p("belly", "dodeca", "skin", [0, 0.62, 0.04], [0.36, 0.38, 0.34]),
    p("belt", "cylinder12", "accent", [0, 0.56, 0.03], [0.35, 0.12, 0.33]),
    p("arm-l", "box", "garment", [-0.36, 0.68, 0.14], [0.16, 0.18, 0.44], true, [-0.22, 0, 0.18]),
    p("arm-r", "box", "garment", [0.36, 0.68, 0.14], [0.16, 0.18, 0.44], true, [-0.22, 0, -0.18]),
    p("head", "dodeca", "skin", [0, 1.06, 0.08], [0.2, 0.19, 0.2]),
    p("eye-l", "box", "eyeGlow", [-0.065, 1.07, 0.25], [0.045, 0.03, 0.025], false),
    p("eye-r", "box", "eyeGlow", [0.065, 1.07, 0.25], [0.045, 0.03, 0.025], false),
  ],
  necromancer: [
    p("robe", "cone8", "garment", [0, 0.52, 0], [0.28, 1.04, 0.28]),
    p("collar", "cylinder8", "accent", [0, 0.94, 0], [0.24, 0.1, 0.22]),
    p("hood", "cone6", "garment", [0, 1.24, -0.02], [0.2, 0.38, 0.2], true, [-0.18, 0, 0]),
    p("face", "dodeca", "skin", [0, 1.12, 0.05], [0.13, 0.14, 0.13]),
    p("eye-l", "box", "eyeGlow", [-0.045, 1.13, 0.16], [0.035, 0.026, 0.02], false),
    p("eye-r", "box", "eyeGlow", [0.045, 1.13, 0.16], [0.035, 0.026, 0.02], false),
    p(
      "staff",
      "cylinder8",
      "plinth",
      [0.28, 0.68, 0.12],
      [0.032, 1.36, 0.032],
      true,
      [0.08, 0, -0.06],
    ),
    p("crystal", "octa", "eyeGlow", [0.32, 1.4, 0.17], [0.095, 0.14, 0.095], false),
  ],
  abomination: [
    p("leg-l", "cylinder8", "garment", [-0.22, 0.28, 0], [0.17, 0.56, 0.18]),
    p("leg-r", "cylinder8", "garment", [0.22, 0.28, 0], [0.17, 0.56, 0.18]),
    p("torso", "dodeca", "skin", [0, 0.88, 0.05], [0.48, 0.52, 0.42]),
    p("spike-l", "cone6", "accent", [-0.36, 1.38, -0.04], [0.11, 0.36, 0.11], true, [0, 0, 0.45]),
    p("spike-r", "cone6", "accent", [0.38, 1.44, -0.02], [0.13, 0.44, 0.13], true, [0, 0, -0.38]),
    p("arm-l", "box", "skin", [-0.5, 0.9, 0.22], [0.22, 0.24, 0.68], true, [-0.3, 0.15, 0.22]),
    p("arm-r", "box", "skin", [0.5, 0.84, 0.26], [0.24, 0.26, 0.72], true, [-0.18, -0.15, -0.22]),
    p("head", "dodeca", "skin", [0, 1.44, 0.16], [0.25, 0.24, 0.25]),
    p("horn-l", "cone6", "accent", [-0.16, 1.66, 0.14], [0.06, 0.24, 0.06], true, [0.15, 0, 0.45]),
    p("horn-r", "cone6", "accent", [0.16, 1.66, 0.14], [0.06, 0.24, 0.06], true, [0.15, 0, -0.45]),
    p("eye-l", "box", "eyeGlow", [-0.085, 1.46, 0.37], [0.065, 0.04, 0.03], false),
    p("eye-r", "box", "eyeGlow", [0.085, 1.46, 0.37], [0.065, 0.04, 0.03], false),
  ],
  generic: [
    p("body", "cylinder8", "garment", [0, 0.44, 0], [0.21, 0.88, 0.2]),
    p("head", "dodeca", "skin", [0, 0.96, 0.02], [0.16, 0.17, 0.16]),
    p("eye-l", "box", "eyeGlow", [-0.05, 0.97, 0.16], [0.038, 0.026, 0.02], false),
    p("eye-r", "box", "eyeGlow", [0.05, 0.97, 0.16], [0.038, 0.026, 0.02], false),
  ],
};

export interface ProceduralSculptProps {
  readonly archetype: EnemyArchetype;
  readonly baseRadius: number;
  readonly baseHeight: number;
  readonly geometries: EnemySharedGeometries;
  readonly materials: EnemyArchetypeMaterials;
}

export function ProceduralEnemySculpt({
  archetype,
  baseRadius,
  baseHeight,
  geometries,
  materials,
}: ProceduralSculptProps) {
  const parts = ARCHETYPE_PARTS[archetype];
  return (
    <group>
      <mesh
        geometry={geometries.cylinder12}
        material={materials.plinth}
        position={[0, baseHeight * 0.45, 0]}
        scale={[baseRadius, baseHeight * 0.9, baseRadius]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={geometries.cylinder12}
        material={materials.baseRing}
        position={[0, baseHeight * 0.92, 0]}
        scale={[baseRadius * 0.96, baseHeight * 0.24, baseRadius * 0.96]}
        castShadow
        receiveShadow
      />
      <group position={[0, baseHeight, 0]}>
        {parts.map((part) => (
          <mesh
            key={part.id}
            geometry={geometries[part.geo]}
            material={materials[part.mat]}
            position={part.pos}
            rotation={part.rot}
            scale={part.scale}
            castShadow={part.castShadow}
          />
        ))}
      </group>
    </group>
  );
}
