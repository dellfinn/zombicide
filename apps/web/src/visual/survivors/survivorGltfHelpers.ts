import * as THREE from "three";
import * as animationsModule from "../animations";
import { CharacterAnimationController, type VisualAnimationState } from "../animations";
import {
  cloneSkinnedGltfScene,
  getEquipmentAsset,
  loadGltfAsset,
  resolveAssetUrl,
} from "../assets";
import {
  attachEquipmentToSkeleton,
  clearAttachedEquipment,
  prepareCharacterGltfHierarchy,
} from "../equipment";
import type { EquipmentLoadoutEntry } from "../equipment/handModels";
import { DEFAULT_MINIATURE_BASE_HEIGHT } from "./constants";
import type { ProceduralResourcePool } from "./proceduralAssets";
import type { ModelLoadStatus, ResolvedSurvivorVisualFlags, SurvivorModelSpec } from "./types";
import { isValidModelUrl } from "./visualState";

export { clearAttachedEquipment, isValidModelUrl };

export type EquipmentStance =
  | "unarmed"
  | "sword_1h"
  | "heavy_2h"
  | "sword_shield"
  | "bow"
  | "crossbow"
  | "magic";

export const EQUIPMENT_STANCE_LABELS: Readonly<Record<EquipmentStance, string>> = {
  unarmed: "Desarmado",
  sword_1h: "Espada 1M",
  heavy_2h: "Arma Pesada 2M",
  sword_shield: "Espada + Escudo",
  bow: "Arco",
  crossbow: "Besta",
  magic: "Magia",
};

export type AnimationControllerWithStance = CharacterAnimationController & {
  setStance?: (stance: EquipmentStance) => unknown;
};

export interface GltfSurvivorModelProps {
  readonly model: SurvivorModelSpec;
  readonly flags: ResolvedSurvivorVisualFlags;
  readonly pool: ProceduralResourcePool;
  readonly damageFlash: number;
  readonly animationState?: VisualAnimationState;
  readonly equippedHandItemIds?: readonly string[];
  readonly reducedMotion?: boolean;
  readonly deferSecondaryAssets?: boolean;
  readonly deferModelLoad?: boolean;
  readonly onStatusChange?: (status: ModelLoadStatus) => void;
}

const SWORD_1H_ITEMS = new Set(["espada", "espada-curta", "adaga", "machado"]);
const HEAVY_2H_ITEMS = new Set(["martelo", "machado-duplo"]);
const BOW_ITEMS = new Set(["arco-curto", "arco-longo"]);
const CROSSBOW_ITEMS = new Set(["besta", "besta-de-mao", "besta-de-repeticao", "besta-orc"]);
const MAGIC_ITEMS = new Set([
  "grimorio",
  "grimorio-azul",
  "pergaminho",
  "tocha",
  "bilis-de-dragao",
]);

function hasExternalStanceResolver(
  mod: unknown,
): mod is { resolveEquipmentStance: (ids: readonly string[]) => EquipmentStance } {
  return (
    typeof mod === "object" &&
    mod !== null &&
    "resolveEquipmentStance" in mod &&
    typeof mod.resolveEquipmentStance === "function"
  );
}

export function resolveEquipmentStanceWithFallback(
  equippedItemIds: readonly string[] | undefined,
): EquipmentStance {
  const items = (equippedItemIds ?? [])
    .map((id) => {
      const trimmed = id.trim();
      if (trimmed.length === 0) return "";
      return getEquipmentAsset(trimmed)?.id ?? trimmed.toLowerCase();
    })
    .filter((id) => id.length > 0);

  if (hasExternalStanceResolver(animationsModule)) {
    return animationsModule.resolveEquipmentStance(items);
  }

  if (items.length === 0) return "unarmed";
  if (items.some((id) => CROSSBOW_ITEMS.has(id))) return "crossbow";
  if (items.some((id) => BOW_ITEMS.has(id))) return "bow";
  if (items.some((id) => HEAVY_2H_ITEMS.has(id))) return "heavy_2h";
  if (items.includes("escudo")) return "sword_shield";
  if (items.some((id) => MAGIC_ITEMS.has(id))) return "magic";
  if (items.some((id) => SWORD_1H_ITEMS.has(id))) return "sword_1h";
  return "unarmed";
}

export function buildNormalizedSurvivorScene(params: {
  scene: THREE.Object3D;
  animations: readonly THREE.AnimationClip[];
  presentationNodes?: readonly string[];
  baseNodeName?: string;
  modelScale?: number;
  modelYOffset?: number;
  facingOffsetRad?: number;
}): { root: THREE.Group; controller: AnimationControllerWithStance | null } {
  const {
    scene,
    animations,
    presentationNodes,
    baseNodeName,
    modelScale,
    modelYOffset,
    facingOffsetRad,
  } = params;
  prepareCharacterGltfHierarchy(scene, {
    presentationNodes,
    hideBaseNode: baseNodeName !== undefined && baseNodeName.length > 0,
    baseNodeName,
  });
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  scene.traverse((node) => {
    if (node instanceof THREE.Mesh && node.visible) box.expandByObject(node);
  });
  if (!box.isEmpty()) {
    const center = box.getCenter(new THREE.Vector3());
    scene.position.x -= center.x;
    scene.position.z -= center.z;
    scene.position.y -= box.min.y;
  }
  const root = new THREE.Group();
  const scale = modelScale ?? 1;
  root.scale.set(scale, scale, scale);
  root.position.y = DEFAULT_MINIATURE_BASE_HEIGHT + (modelYOffset ?? 0);
  if (facingOffsetRad !== undefined && facingOffsetRad !== 0) {
    root.rotation.y = facingOffsetRad;
  }
  root.add(scene);

  const controller: AnimationControllerWithStance | null =
    animations.length > 0
      ? new CharacterAnimationController(scene, animations, { defaultFadeSec: 0.14 })
      : null;
  return { root, controller };
}

export async function attachLoadoutToScene(
  scene: THREE.Object3D,
  loadout: readonly EquipmentLoadoutEntry[],
  isCancelled: () => boolean,
): Promise<void> {
  await Promise.all(
    loadout.map(async (entry) => {
      const assetEntry = getEquipmentAsset(entry.assetId);
      if (!assetEntry) return;
      try {
        const gltf = await loadGltfAsset(resolveAssetUrl(assetEntry.path));
        if (isCancelled()) return;
        const clone = cloneSkinnedGltfScene(gltf);
        attachEquipmentToSkeleton(scene, clone, assetEntry.id, entry.config);
      } catch {
        // Ignora silenciosamente item sem GLB carregável sem travar a miniatura
      }
    }),
  );
}
