export {
  FLOOR_DECAL_Y,
  FLOOR_MANIFEST_PATH,
  FLOOR_NAVIGATION_OVERLAY_MIN_Y,
  FLOOR_SURFACE_Y,
  FLOOR_TEXTURES_BASE_PATH,
  FLOOR_TRANSITION_MAX_Y,
  RESERVED_FLOOR_DECAL_IDS,
  RESERVED_FLOOR_VARIANT_IDS,
} from "./contractTypes";

export type {
  BoardFloorPlan,
  BoardGridMetrics,
  BoardTileData,
  CardinalDirection,
  DisposableTexture,
  DoorExclusionZone,
  EdgeAxis,
  EdgeTransitionKind,
  EdgeTransitionSpec,
  FloorCategory,
  FloorDecalManifestEntry,
  FloorDecalPlacement,
  FloorRenderMode,
  FloorTextureManifest,
  FloorVariantManifestEntry,
  FloorVariantMetrics,
  MaterialFamily,
  ModularTextureLoadState,
  ModularTextureStateEvent,
  QuarterTurn,
  ReservedFloorDecalId,
  ReservedFloorVariantId,
  WorldVec3,
  ZoneFloorSpec,
} from "./contractTypes";

export {
  applyZoneUvTransformToPoint,
  cardinalDirectionToYaw,
  computeDecalWorldTransform,
  computeEdgeTransitionTransform,
  computeZoneUvTransform,
  computeZoneWorldTransform,
  globalZoneCoordToWorldXZ,
} from "./layoutMath";

export type {
  DecalWorldTransform,
  EdgeTransitionTransform,
  ZoneUvTransform,
  ZoneWorldTransform,
} from "./layoutMath";

export {
  createPbrResourcePool,
  createThreePbrMaterialPool,
  createThreePbrTextureLoader,
  resolveFallbackMaterialStyle,
} from "./pbrMaterialPool";

export type {
  CreatePbrResourcePoolOptions,
  CreateThreePbrMaterialPoolOptions,
  DisposableMaterial,
  FallbackMaterialStyle,
  PbrMaterialFactory,
  PbrResourcePool,
  PbrResourcePoolStats,
  PbrTextureChannel,
  PbrTextureLoaderFn,
} from "./pbrMaterialPool";

export { ModularZoneMesh } from "./ModularZoneMesh";
export type { ModularZoneMeshProps } from "./ModularZoneMesh";

export { FloorDecalLayer } from "./FloorDecalLayer";
export type { FloorDecalLayerProps } from "./FloorDecalLayer";

export { EdgeTransitionLayer } from "./EdgeTransitionLayer";
export type { EdgeTransitionLayerProps } from "./EdgeTransitionLayer";

export {
  INTERIOR_WALL_MODEL_BASE_URL,
  INTERIOR_WALL_MODELS,
  INTERIOR_WALL_REFERENCE_CELL_SIZE,
  computeInteriorWallPlacements,
  fnv1aHash32,
} from "./interiorWallLayout";
export type { InteriorWallKind, InteriorWallPlacement } from "./interiorWallLayout";

export { InteriorWallLayer } from "./InteriorWallLayer";
export type { InteriorWallLayerProps } from "./InteriorWallLayer";

export {
  ROAD_MASK_EAST,
  ROAD_MASK_NORTH,
  ROAD_MASK_SOUTH,
  ROAD_MASK_WEST,
  ROAD_NETWORK_Y,
  ROAD_TEXTURE_BASE_URL,
  ROAD_VARIANT_IDS,
  computeRoadNetworkPlacements,
  getRoadVariantPbrUrls,
  resolveRoadVariantAndRotation,
} from "./roadOverlayMath";
export type {
  RoadExteriorCategory,
  RoadNetworkPlacement,
  RoadPbrUrls,
  RoadVariantId,
  RoadVariantResolution,
} from "./roadOverlayMath";

export { RoadNetworkLayer } from "./RoadNetworkLayer";
export type { RoadNetworkLayerProps } from "./RoadNetworkLayer";

export { ModularFloorRenderer } from "./ModularFloorRenderer";
export type { ModularFloorRendererProps } from "./ModularFloorRenderer";
