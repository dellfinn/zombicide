export {
  ALL_ASSET_MANIFEST_ENTRIES,
  ANIMATION_MANIFEST,
  ENEMY_BOARD_SCALE,
  ENEMY_MANIFEST,
  ENVIRONMENT_MANIFEST,
  EQUIPMENT_MANIFEST,
  HERO_BOARD_SCALE,
  HERO_MANIFEST,
  PIECE_MANIFEST,
  resolveAssetUrl,
  type AnimationAssetId,
  type AssetCategory,
  type AssetManifestEntry,
  type EnvironmentAssetId,
  type EquipmentAssetId,
} from "./assetManifest";

export {
  clearAssetCache,
  getAssetCacheStats,
  getCachedGltf,
  getCachedGltfPromise,
  setCachedGltfPromise,
  type CachedGltfEntry,
} from "./assetCache";

export {
  cloneSkinnedGltfScene,
  detachClonedScene,
  getLoadedGltfSync,
  getLoadedModelWithAnimationsSync,
  loadGltfAsset,
  loadModelWithAnimations,
} from "./assetLoader";

export {
  getAnimationAsset,
  getCryptPieceAsset,
  getDoorPieceAsset,
  getEnvironmentAsset,
  getEquipmentAsset,
  getHeroAsset,
  getNecromancerPortalAsset,
  getObjectivePieceAsset,
  getPieceAsset,
  getSpawnPieceAsset,
  listAllManifestPaths,
  resolveEnemyVariantAsset,
  resolveEntryUrls,
  stableHash32,
} from "./assetRegistry";
