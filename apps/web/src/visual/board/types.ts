import type {
  AssembledZoneLayout,
  PlacedTile,
  QuarterTurn,
  TileDefinition,
} from "../../../../../packages/engine/board/types";

export type { AssembledZoneLayout, PlacedTile, QuarterTurn, TileDefinition };

/** Coordenada 3D no espaço global Three.js ([x, y, z], plano XZ, altura +Y). */
export type WorldVec3 = readonly [number, number, number];

/** Limites globais de uma zona interna no plano XZ do tabuleiro. */
export interface ZoneWorldBounds {
  readonly zoneId: string;
  readonly tileId: string;
  readonly center: WorldVec3;
  readonly width: number;
  readonly depth: number;
  readonly polygon?: readonly WorldVec3[];
}

/** Posição discreta de uma peça na grade do tabuleiro. */
export interface TileGridCoord {
  readonly col: number;
  readonly row: number;
}

/** Estado de carregamento da textura de uma peça. */
export type TileTextureLoadingState = "idle" | "loading" | "loaded" | "missing" | "error";

/** Contrato público de dados de cada peça renderizada pelo BoardRenderer. */
export interface BoardTileData {
  readonly id: string;
  readonly face: string;
  readonly coord: TileGridCoord;
  readonly orientation: QuarterTurn;
  readonly textureRef: string | null;
  /** Dimensão física da peça em unidades Three.js (padrão: DEFAULT_TILE_SIZE = 5). */
  readonly size?: number;
  /** Alias semântico de dimensão da peça, caso fornecido por consumidores. */
  readonly dimension?: number;
  readonly loadingState?: TileTextureLoadingState;
  /** Grade interna quadrada de zonas (ex.: 2 para 2×2, 3 para 3×3). */
  readonly gridSize?: number;
  /** Indica se a referência da imagem é parcial (sem esticar). */
  readonly isPartialReference?: boolean;
  readonly label?: string;
}

/** Limites físicos globais do tabuleiro (consumido por CameraController e overlays). */
export interface BoardBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly width: number;
  readonly depth: number;
  readonly center: WorldVec3;
  readonly cols: number;
  readonly rows: number;
  readonly tileSize: number;
  readonly tileThickness: number;
}

/** Métricas completas de grade + limites mundiais para conversões determinísticas. */
export interface BoardGridMetrics extends BoardBounds {
  readonly minCol: number;
  readonly maxCol: number;
  readonly minRow: number;
  readonly maxRow: number;
}

/** Layout proporcional da superfície texturizada dentro de uma peça quadrada. */
export interface TileSurfaceLayout {
  readonly width: number;
  readonly depth: number;
  readonly offsetX: number;
  readonly offsetZ: number;
  readonly isPartial: boolean;
  readonly aspectRatio: number;
}

/** Presets de iluminação medieval configurável. */
export type BoardLightingPreset =
  | "twilight"
  | "medieval-warm"
  | "torchlight"
  | "neutral-inspection";

export interface BoardLightingConfig {
  readonly preset?: BoardLightingPreset;
  readonly castShadows?: boolean;
  readonly shadowMapSize?: 512 | 1024 | 1536 | 2048;
  readonly ambientIntensity?: number;
  readonly keyLightIntensity?: number;
  readonly enableCornerTorches?: boolean;
}

/** Evento de interação emitido pelo tabuleiro (sem regras de negócio). */
export interface BoardTileInteractionEvent {
  readonly tileId: string;
  readonly face: string;
  readonly coord: TileGridCoord;
  readonly orientation: QuarterTurn;
  readonly worldPoint: WorldVec3;
}

/** Evento emitido quando o estado de carregamento da textura de uma peça muda. */
export interface BoardTileLoadingChangeEvent {
  readonly tileId: string;
  readonly face: string;
  readonly textureRef: string | null;
  readonly state: TileTextureLoadingState;
  readonly error?: string;
}

/** Interface mínima de textura descartável (compatível com THREE.Texture). */
export interface DisposableTexture {
  dispose(): void;
}

/** Metadados de imagem carregada para cálculo proporcional sem distorção. */
export interface LoadedTextureAsset<TTexture extends DisposableTexture = DisposableTexture> {
  readonly texture: TTexture;
  readonly naturalWidth: number;
  readonly naturalHeight: number;
}

/** Entrada observável do cache de texturas. */
export interface TextureCacheEntry<TTexture extends DisposableTexture = DisposableTexture> {
  readonly ref: string;
  readonly state: TileTextureLoadingState;
  readonly asset: LoadedTextureAsset<TTexture> | null;
  readonly error: string | null;
  readonly refCount: number;
}

/** Estatísticas do cache de texturas (diagnóstico e testes). */
export interface TextureCacheStats {
  readonly entryCount: number;
  readonly loadedCount: number;
  readonly loadingCount: number;
  readonly errorCount: number;
  readonly missingCount: number;
  readonly disposedCount: number;
}

/** Metadados de uma face de referência do tabuleiro. */
export interface ReferenceFaceMetadata {
  readonly face: string;
  readonly status: "complete" | "partial" | "missing";
  readonly naturalWidth: number | null;
  readonly naturalHeight: number | null;
  readonly sourceFile: string | null;
  readonly notes: string;
}
