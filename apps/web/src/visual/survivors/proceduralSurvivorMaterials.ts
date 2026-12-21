import * as THREE from "three";
import type { SurvivorModelSpec } from "./types";

export interface SurvivorMaterialSet {
  readonly plinth: THREE.MeshStandardMaterial;
  readonly baseRing: THREE.MeshStandardMaterial;
  readonly baseCap: THREE.MeshStandardMaterial;
  readonly primary: THREE.MeshStandardMaterial;
  readonly secondary: THREE.MeshStandardMaterial;
  readonly accent: THREE.MeshStandardMaterial;
  readonly metal: THREE.MeshStandardMaterial;
  readonly skin: THREE.MeshStandardMaterial;
  readonly cloak: THREE.MeshStandardMaterial;
  readonly hair: THREE.MeshStandardMaterial;
  readonly linen: THREE.MeshStandardMaterial;
  readonly wood: THREE.MeshStandardMaterial;
  readonly dispose: () => void;
}

function tintColor(hex: string, desat: number): THREE.Color {
  const color = new THREE.Color(hex);
  if (desat < 1) color.lerp(new THREE.Color("#423f3c"), 1 - desat);
  return color;
}

function createBaseMaterials(baseRingColor: string, isDefeated: boolean) {
  return {
    plinth: new THREE.MeshStandardMaterial({ color: "#252326", roughness: 0.78, metalness: 0.35 }),
    baseRing: new THREE.MeshStandardMaterial({
      color: baseRingColor,
      emissive: new THREE.Color(baseRingColor),
      emissiveIntensity: isDefeated ? 0.02 : 0.16,
      roughness: 0.45,
      metalness: 0.25,
    }),
    baseCap: new THREE.MeshStandardMaterial({ color: "#3c3734", roughness: 0.88, metalness: 0.15 }),
  };
}

function createBodyMaterials(model: SurvivorModelSpec, desat: number) {
  const hairColor =
    model.archetype === "smith" || model.archetype === "mage"
      ? "#b8ab98"
      : model.archetype === "duelist" || model.archetype === "ranger"
        ? "#9b4d36"
        : "#533328";
  return {
    primary: new THREE.MeshStandardMaterial({
      color: tintColor(model.palette.primary, desat),
      roughness: 0.65,
      metalness: 0.28,
    }),
    secondary: new THREE.MeshStandardMaterial({
      color: tintColor(model.palette.secondary, desat),
      roughness: 0.82,
      metalness: 0.08,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: tintColor(model.palette.accent, desat),
      emissive: new THREE.Color(model.palette.accent),
      emissiveIntensity: 0.08,
      roughness: 0.5,
      metalness: 0.2,
    }),
    metal: new THREE.MeshStandardMaterial({
      color: tintColor(model.palette.metal, desat),
      roughness: 0.35,
      metalness: 0.52,
    }),
    skin: new THREE.MeshStandardMaterial({
      color: tintColor(model.palette.skin, desat),
      roughness: 0.78,
      metalness: 0.04,
    }),
    cloak: new THREE.MeshStandardMaterial({
      color: tintColor(model.palette.cloak ?? model.palette.accent, desat),
      roughness: 0.88,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: tintColor("#583a27", desat),
      roughness: 0.85,
      metalness: 0.06,
    }),
    hair: new THREE.MeshStandardMaterial({ color: tintColor(hairColor, desat), roughness: 0.91 }),
    linen: new THREE.MeshStandardMaterial({ color: tintColor("#d8c8a8", desat), roughness: 0.94 }),
  };
}

export function createSurvivorMaterialSet(
  model: SurvivorModelSpec,
  baseRingColor: string,
  isDefeated: boolean,
  isExhausted: boolean,
): SurvivorMaterialSet {
  const desat = isDefeated ? 0.55 : isExhausted ? 0.82 : 1;
  const base = createBaseMaterials(baseRingColor, isDefeated);
  const body = createBodyMaterials(model, desat);
  const all = [...Object.values(base), ...Object.values(body)];

  return {
    ...base,
    ...body,
    dispose: () => {
      for (const mat of all) mat.dispose();
    },
  };
}

export function syncSurvivorMaterialFlash(
  materials: SurvivorMaterialSet,
  accentEmissiveIntensity: number,
  damageFlash: number,
): void {
  materials.baseRing.emissiveIntensity = Math.max(accentEmissiveIntensity, damageFlash * 0.75);
  if (damageFlash > 0.01) {
    materials.primary.emissive.set("#d93829");
    materials.primary.emissiveIntensity = damageFlash * 0.55;
  } else {
    materials.primary.emissive.set("#000000");
    materials.primary.emissiveIntensity = 0;
  }
}
