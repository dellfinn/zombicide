import { ANIMATION_MANIFEST, ENVIRONMENT_MANIFEST, EQUIPMENT_MANIFEST } from "./manifestCatalog.ts";
import { ENEMY_MANIFEST, HERO_MANIFEST } from "./manifestCharacters.ts";
import { PIECE_MANIFEST } from "./manifestPieces.ts";
import type { AssetManifestEntry } from "./manifestTypes.ts";

export type { AssetCategory, AssetManifestEntry } from "./manifestTypes.ts";
export {
  ENEMY_BOARD_SCALE,
  ENEMY_MANIFEST,
  HERO_BOARD_SCALE,
  HERO_MANIFEST,
} from "./manifestCharacters.ts";
export { PIECE_MANIFEST } from "./manifestPieces.ts";
export {
  ANIMATION_MANIFEST,
  ENVIRONMENT_MANIFEST,
  EQUIPMENT_MANIFEST,
  type AnimationAssetId,
  type EnvironmentAssetId,
  type EquipmentAssetId,
} from "./manifestCatalog.ts";

/**
 * Resolve o URL completo de um asset em previews/, respeitando import.meta.env.BASE_URL
 * (funciona em dev, build, Docker e subpaths configuráveis).
 */
export function resolveAssetUrl(relativePreviewPath: string, baseUrl?: string): string {
  const rawBase =
    baseUrl ??
    (import.meta !== undefined &&
    typeof (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL === "string"
      ? (import.meta as { env: { BASE_URL: string } }).env.BASE_URL
      : "/");
  const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
  const cleanedRel = relativePreviewPath.replace(/^\/+/, "").replace(/^previews\//, "");
  return `${normalizedBase}previews/${cleanedRel}`;
}

export const ALL_ASSET_MANIFEST_ENTRIES: readonly AssetManifestEntry[] = [
  ...Object.values(HERO_MANIFEST),
  ...Object.values(ENEMY_MANIFEST),
  ...Object.values(PIECE_MANIFEST),
  ...Object.values(EQUIPMENT_MANIFEST),
  ...Object.values(ENVIRONMENT_MANIFEST),
  ...Object.values(ANIMATION_MANIFEST),
];
