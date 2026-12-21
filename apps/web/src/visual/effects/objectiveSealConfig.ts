import { DEFAULT_TILE_SIZE, getTileScaleRatio } from "./types.ts";

export type ObjectiveSealKind =
  | "red"
  | "blue"
  | "green"
  | "exit"
  | "vault_yellow"
  | "vault_violet"
  | "black_book"
  | "beacon";

export const OBJECTIVE_SEAL_TEXTURE_URLS: Readonly<Record<ObjectiveSealKind, string>> = {
  red: "/assets/effects/objective-seal-red.svg",
  blue: "/assets/effects/objective-seal-blue.svg",
  green: "/assets/effects/objective-seal-green.svg",
  exit: "/assets/effects/objective-seal-exit.svg",
  vault_yellow: "/assets/effects/objective-seal-ring-only.svg",
  vault_violet: "/assets/effects/objective-seal-ring-only.svg",
  black_book: "/assets/effects/objective-seal-ring-only.svg",
  beacon: "/assets/effects/objective-seal-ring-only.svg",
};

/** Lista canônica dos 5 arquivos SVG de selos de objetivos em apps/web/public/assets/effects/. */
export const OBJECTIVE_SEAL_SVG_FILES = [
  "/assets/effects/objective-seal-red.svg",
  "/assets/effects/objective-seal-blue.svg",
  "/assets/effects/objective-seal-green.svg",
  "/assets/effects/objective-seal-exit.svg",
  "/assets/effects/objective-seal-ring-only.svg",
] as const;

/** Diâmetro base do selo rúnico de objetivo no piso para DEFAULT_TILE_SIZE = 5. */
export const OBJECTIVE_SEAL_BASE_DIAMETER = 1.56;

/** Quantidade determinística de faíscas ascendentes leves por marcador de objetivo. */
export const OBJECTIVE_SEAL_SPARK_COUNT = 22;

export interface ObjectiveSealPalette {
  readonly kind: ObjectiveSealKind;
  readonly textureUrl: string;
  readonly useNativeSealColors: boolean;
  readonly sealTint: string;
  readonly glowColor: string;
  readonly sparkCoreColor: string;
  readonly sparkEdgeColor: string;
  readonly lightColor: string;
  readonly lightIntensity: number;
}

export interface ObjectiveSealMetrics {
  readonly scaleFactor: number;
  readonly sealDiameter: number;
  readonly sealElevationY: number;
  readonly sparkRadiusMin: number;
  readonly sparkRadiusMax: number;
  readonly sparkRiseHeight: number;
  readonly lightHeight: number;
  readonly lightDistance: number;
  readonly hitboxRadius: number;
}

const OBJECTIVE_SEAL_PALETTES: Readonly<Record<ObjectiveSealKind, ObjectiveSealPalette>> = {
  red: {
    kind: "red",
    textureUrl: OBJECTIVE_SEAL_TEXTURE_URLS.red,
    useNativeSealColors: true,
    sealTint: "#ff5a45",
    glowColor: "#c9382e",
    sparkCoreColor: "#ffd0a8",
    sparkEdgeColor: "#ff4830",
    lightColor: "#ff5a45",
    lightIntensity: 1.35,
  },
  blue: {
    kind: "blue",
    textureUrl: OBJECTIVE_SEAL_TEXTURE_URLS.blue,
    useNativeSealColors: true,
    sealTint: "#58b8ff",
    glowColor: "#2c6ec9",
    sparkCoreColor: "#d9f4ff",
    sparkEdgeColor: "#3a95ff",
    lightColor: "#58b8ff",
    lightIntensity: 1.35,
  },
  green: {
    kind: "green",
    textureUrl: OBJECTIVE_SEAL_TEXTURE_URLS.green,
    useNativeSealColors: true,
    sealTint: "#56e88a",
    glowColor: "#288a4e",
    sparkCoreColor: "#dbffe6",
    sparkEdgeColor: "#2ed66e",
    lightColor: "#56e88a",
    lightIntensity: 1.35,
  },
  exit: {
    kind: "exit",
    textureUrl: OBJECTIVE_SEAL_TEXTURE_URLS.exit,
    useNativeSealColors: true,
    sealTint: "#f4c862",
    glowColor: "#c88a2e",
    sparkCoreColor: "#ffdf8e",
    sparkEdgeColor: "#e8a838",
    lightColor: "#f4c862",
    lightIntensity: 1.45,
  },
  vault_yellow: {
    kind: "vault_yellow",
    textureUrl: OBJECTIVE_SEAL_TEXTURE_URLS.vault_yellow,
    useNativeSealColors: false,
    sealTint: "#f5b942",
    glowColor: "#c8841e",
    sparkCoreColor: "#fff1c2",
    sparkEdgeColor: "#f5a623",
    lightColor: "#f5b942",
    lightIntensity: 1.25,
  },
  vault_violet: {
    kind: "vault_violet",
    textureUrl: OBJECTIVE_SEAL_TEXTURE_URLS.vault_violet,
    useNativeSealColors: false,
    sealTint: "#c084fc",
    glowColor: "#7e3af2",
    sparkCoreColor: "#f3d9ff",
    sparkEdgeColor: "#a855f7",
    lightColor: "#c084fc",
    lightIntensity: 1.3,
  },
  black_book: {
    kind: "black_book",
    textureUrl: OBJECTIVE_SEAL_TEXTURE_URLS.black_book,
    useNativeSealColors: false,
    sealTint: "#ff5240",
    glowColor: "#a81c18",
    sparkCoreColor: "#ffd4a8",
    sparkEdgeColor: "#e83828",
    lightColor: "#ff4d3b",
    lightIntensity: 1.45,
  },
  beacon: {
    kind: "beacon",
    textureUrl: OBJECTIVE_SEAL_TEXTURE_URLS.beacon,
    useNativeSealColors: false,
    sealTint: "#f4c862",
    glowColor: "#c88a2e",
    sparkCoreColor: "#fff2c4",
    sparkEdgeColor: "#f5a623",
    lightColor: "#f4c862",
    lightIntensity: 1.35,
  },
};

export function getObjectiveSealPalette(
  kind: ObjectiveSealKind = "red",
  active: boolean = true,
): ObjectiveSealPalette {
  const base = OBJECTIVE_SEAL_PALETTES[kind];
  if (active) return base;
  return {
    ...base,
    useNativeSealColors: false,
    sealTint: "#6e6462",
    glowColor: "#261e1d",
    sparkCoreColor: "#7a706d",
    sparkEdgeColor: "#3a3230",
    lightColor: "#3a2a28",
    lightIntensity: 0,
  };
}

export function computeObjectiveSealMetrics(
  tileSize: number = DEFAULT_TILE_SIZE,
  zoneBounds?: { readonly width: number; readonly depth: number },
  diameterScale: number = 1,
): ObjectiveSealMetrics {
  const safeTileSize = Number.isFinite(tileSize) && tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
  const safeDiameterScale = Number.isFinite(diameterScale) && diameterScale > 0 ? diameterScale : 1;
  const scaleFactor = getTileScaleRatio(safeTileSize);

  // Folga segura para o selo jamais entrar sob paredes ou arcos de porta mesmo em células 3×3 (1.667m)
  const wallClearance = 0.5 * scaleFactor;
  const desiredDiameter = OBJECTIVE_SEAL_BASE_DIAMETER * scaleFactor * safeDiameterScale;
  const maxSafeDiameter =
    zoneBounds && Number.isFinite(zoneBounds.width) && Number.isFinite(zoneBounds.depth)
      ? Math.max(0.45 * scaleFactor, Math.min(zoneBounds.width, zoneBounds.depth) - wallClearance)
      : desiredDiameter;
  const sealDiameter = Math.min(desiredDiameter, maxSafeDiameter);
  const diameterRatio = sealDiameter / OBJECTIVE_SEAL_BASE_DIAMETER;

  return {
    scaleFactor,
    sealDiameter,
    sealElevationY: 0.026,
    sparkRadiusMin: 0.14 * diameterRatio,
    sparkRadiusMax: 0.52 * diameterRatio,
    sparkRiseHeight: 1.28 * diameterRatio,
    lightHeight: 0.52 * scaleFactor,
    lightDistance: 2.35 * scaleFactor,
    hitboxRadius: sealDiameter * 0.44,
  };
}

/**
 * Gera seeds determinísticas [angle, phase, radialRatio] para cada faísca ascendente,
 * sem utilizar Math.random().
 */
export function generateObjectiveSparkSeeds(
  count: number = OBJECTIVE_SEAL_SPARK_COUNT,
): Float32Array {
  const safeCount = Math.max(0, Math.floor(count));
  const out = new Float32Array(safeCount * 3);
  for (let i = 0; i < safeCount; i++) {
    out[i * 3] = i * 2.399963229728653; // ângulo áureo
    out[i * 3 + 1] = (i * 0.6180339887498949) % 1; // fase vertical [0..1)
    out[i * 3 + 2] = (i * 0.3157894736842105 + 0.17) % 1; // raio relativo [0..1)
  }
  return out;
}
