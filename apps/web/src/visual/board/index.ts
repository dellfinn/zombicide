export type {
  AssembledZoneLayout,
  BoardBounds,
  BoardGridMetrics,
  BoardLightingConfig,
  BoardLightingPreset,
  BoardTileData,
  BoardTileInteractionEvent,
  BoardTileLoadingChangeEvent,
  DisposableTexture,
  LoadedTextureAsset,
  PlacedTile,
  QuarterTurn,
  ReferenceFaceMetadata,
  TextureCacheEntry,
  TextureCacheStats,
  TileDefinition,
  TileGridCoord,
  TileSurfaceLayout,
  TileTextureLoadingState,
  WorldVec3,
  ZoneWorldBounds,
} from "./types";

export {
  BOARD_SURFACE_Y,
  BOARD_TILE_SCALE,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  MINIATURE_BASE_Y,
  NAVIGATION_OVERLAY_MAX_Y,
  NAVIGATION_OVERLAY_MIN_Y,
  REFERENCE_TILE_SIZE,
  buildBoardZonesWorldBounds,
  computeBoardBounds,
  computeBoardGridMetrics,
  computeTextureSurfaceLayout,
  getArchitecturalScale,
  getTileScaleRatio,
  localZoneToWorldBounds,
  normalizeQuarterTurn,
  quarterTurnToRadians,
  resolveTileSize,
  rotateLocalCoord,
  rotateLocalOffsetXZ,
  tileCoordToWorldCenter,
  unrotateLocalCoord,
  unrotateLocalOffsetXZ,
  worldToLocalZone,
  worldToTileCoord,
  type LocalZoneToWorldParams,
  type WorldToLocalZoneParams,
} from "./coordinates";

export {
  createBoardTextureCache,
  type BoardTextureCache,
  type BoardTextureCacheOptions,
  type TextureCacheListener,
  type TextureLoaderFn,
} from "./textureCache";

export {
  createThreeBoardTextureCache,
  createThreeTextureLoader,
  type ThreeTextureLoaderOptions,
} from "./threeTextureLoader";

export {
  createPlaceholderTextureStore,
  type PlaceholderTextureKind,
  type PlaceholderTextureStore,
} from "./placeholderTextures";

export { DEFAULT_REFERENCE_TEXTURES, resolveReferenceTextures } from "./referenceTextures";

export {
  REFERENCE_FACES_METADATA,
  createBoardFixture2x2,
  createBoardFixture2x3,
  createBoardFixture3x3,
  createBoardTilesFromPlacements,
} from "./fixtures";

export { BoardLighting, type BoardLightingProps } from "./BoardLighting";
export { BoardTile, type BoardTileProps } from "./BoardTile";
export { BoardRenderer, type BoardRendererProps } from "./BoardRenderer";

export * from "./floor";

export {
  FLOOR_MANIFEST_PATH,
  FLOOR_TEXTURES_BASE_PATH,
  applyZoneUvTransformToPoint,
  cardinalDirectionToYaw,
  computeDecalWorldTransform,
  computeEdgeTransitionTransform,
  computeZoneUvTransform,
  computeZoneWorldTransform,
  createPbrResourcePool,
  createThreePbrMaterialPool,
  createThreePbrTextureLoader,
  globalZoneCoordToWorldXZ,
  resolveFallbackMaterialStyle,
  ModularZoneMesh,
  FloorDecalLayer,
  EdgeTransitionLayer,
  ModularFloorRenderer,
} from "./modular";

export type {
  CardinalDirection,
  CreatePbrResourcePoolOptions,
  CreateThreePbrMaterialPoolOptions,
  DecalWorldTransform,
  DisposableMaterial,
  EdgeTransitionLayerProps,
  EdgeTransitionTransform,
  FallbackMaterialStyle,
  FloorDecalLayerProps,
  FloorDecalManifestEntry,
  FloorVariantManifestEntry,
  ModularFloorRendererProps,
  ModularTextureLoadState,
  ModularTextureStateEvent,
  ModularZoneMeshProps,
  PbrMaterialFactory,
  PbrResourcePool,
  PbrResourcePoolStats,
  PbrTextureChannel,
  PbrTextureLoaderFn,
  ReservedFloorDecalId,
  ReservedFloorVariantId,
  ZoneUvTransform,
  ZoneWorldTransform,
} from "./modular";
