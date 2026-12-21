import type {
  FloorCategory,
  FloorDecalSpec,
  FloorTextureManifest,
  FloorVariantMetrics,
  FloorVariantSpec,
  MaterialFamily,
} from "./types.ts";

export const FLOOR_CATEGORIES: readonly FloorCategory[] = [
  "street",
  "building",
  "corridor",
  "vault",
  "spawn",
  "exit",
];

export const MATERIAL_FAMILIES: readonly MaterialFamily[] = [
  "cobblestone",
  "packed-earth",
  "wood-planks",
  "interior-stone",
  "carved-stone",
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertNonEmptyString(value: unknown, fieldPath: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Manifesto inválido: "${fieldPath}" deve ser uma string não vazia.`);
  }
  return value.trim();
}

function assertPositiveInteger(value: unknown, fieldPath: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new Error(`Manifesto inválido: "${fieldPath}" deve ser um inteiro positivo.`);
  }
  return value;
}

function assertPositiveFiniteNumber(value: unknown, fieldPath: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(`Manifesto inválido: "${fieldPath}" deve ser um número finito positivo.`);
  }
  return value;
}

function assertFloorCategory(value: unknown, fieldPath: string): FloorCategory {
  const matched =
    typeof value === "string" ? FLOOR_CATEGORIES.find((cat) => cat === value) : undefined;
  if (matched === undefined) {
    throw new Error(
      `Manifesto inválido: "${fieldPath}" contém categoria desconhecida ("${String(value)}").`,
    );
  }
  return matched;
}

function assertMaterialFamily(value: unknown, fieldPath: string): MaterialFamily {
  const matched =
    typeof value === "string" ? MATERIAL_FAMILIES.find((fam) => fam === value) : undefined;
  if (matched === undefined) {
    throw new Error(
      `Manifesto inválido: "${fieldPath}" contém família de material desconhecida ("${String(value)}").`,
    );
  }
  return matched;
}

function parseMetrics(raw: unknown, fieldPath: string): FloorVariantMetrics {
  if (!isPlainObject(raw)) {
    throw new Error(`Manifesto inválido: "${fieldPath}" deve ser um objeto.`);
  }
  const { meanLuminance, meanSaturation, maxEdgeSeamDelta } = raw;

  if (
    typeof meanLuminance !== "number" ||
    !Number.isFinite(meanLuminance) ||
    meanLuminance < 0 ||
    meanLuminance > 1
  ) {
    throw new Error(`Manifesto inválido: "${fieldPath}.meanLuminance" deve estar em [0, 1].`);
  }
  if (
    typeof meanSaturation !== "number" ||
    !Number.isFinite(meanSaturation) ||
    meanSaturation < 0 ||
    meanSaturation > 1
  ) {
    throw new Error(`Manifesto inválido: "${fieldPath}.meanSaturation" deve estar em [0, 1].`);
  }
  if (
    typeof maxEdgeSeamDelta !== "number" ||
    !Number.isFinite(maxEdgeSeamDelta) ||
    maxEdgeSeamDelta < 0
  ) {
    throw new Error(`Manifesto inválido: "${fieldPath}.maxEdgeSeamDelta" deve ser >= 0.`);
  }

  return { meanLuminance, meanSaturation, maxEdgeSeamDelta };
}

function parseVariantEntry(
  entry: unknown,
  index: number,
  seenVariantIds: Set<string>,
): FloorVariantSpec {
  const prefix = `variants[${index}]`;
  if (!isPlainObject(entry)) {
    throw new Error(`Manifesto inválido: "${prefix}" deve ser um objeto.`);
  }

  const id = assertNonEmptyString(entry.id, `${prefix}.id`);
  if (seenVariantIds.has(id)) {
    throw new Error(`Manifesto inválido: ID de variante duplicado "${id}".`);
  }
  seenVariantIds.add(id);

  const category = assertFloorCategory(entry.category, `${prefix}.category`);
  const materialFamily = assertMaterialFamily(entry.materialFamily, `${prefix}.materialFamily`);
  const weight = assertPositiveFiniteNumber(entry.weight, `${prefix}.weight`);
  if (typeof entry.allowMirror !== "boolean") {
    throw new TypeError(`Manifesto inválido: "${prefix}.allowMirror" deve ser booleano.`);
  }
  const albedo = assertNonEmptyString(entry.albedo, `${prefix}.albedo`);
  const normal = assertNonEmptyString(entry.normal, `${prefix}.normal`);
  const roughness = assertNonEmptyString(entry.roughness, `${prefix}.roughness`);
  const metrics =
    entry.metrics !== undefined ? parseMetrics(entry.metrics, `${prefix}.metrics`) : undefined;

  return {
    id,
    category,
    materialFamily,
    weight,
    allowMirror: entry.allowMirror,
    albedo,
    normal,
    roughness,
    ...(metrics ? { metrics } : {}),
  };
}

function parseDecalCategories(rawCategories: unknown, prefix: string): FloorCategory[] {
  if (!Array.isArray(rawCategories) || rawCategories.length === 0) {
    throw new Error(
      `Manifesto inválido: "${prefix}.allowedCategories" deve ser um array não vazio.`,
    );
  }
  const allowedCategories: FloorCategory[] = [];
  const seenCats = new Set<FloorCategory>();
  for (let j = 0; j < rawCategories.length; j++) {
    const item: unknown = rawCategories[j];
    const cat = assertFloorCategory(item, `${prefix}.allowedCategories[${j}]`);
    if (!seenCats.has(cat)) {
      seenCats.add(cat);
      allowedCategories.push(cat);
    }
  }
  return allowedCategories;
}

function parseDecalEntry(entry: unknown, index: number, seenDecalIds: Set<string>): FloorDecalSpec {
  const prefix = `decals[${index}]`;
  if (!isPlainObject(entry)) {
    throw new Error(`Manifesto inválido: "${prefix}" deve ser um objeto.`);
  }

  const id = assertNonEmptyString(entry.id, `${prefix}.id`);
  if (seenDecalIds.has(id)) {
    throw new Error(`Manifesto inválido: ID de decalque duplicado "${id}".`);
  }
  seenDecalIds.add(id);

  const allowedCategories = parseDecalCategories(entry.allowedCategories, prefix);
  const albedo = assertNonEmptyString(entry.albedo, `${prefix}.albedo`);
  const minScale = assertPositiveFiniteNumber(entry.minScale, `${prefix}.minScale`);
  const maxScale = assertPositiveFiniteNumber(entry.maxScale, `${prefix}.maxScale`);
  if (maxScale < minScale) {
    throw new Error(`Manifesto inválido: "${prefix}.maxScale" deve ser >= minScale.`);
  }
  const opacity = assertPositiveFiniteNumber(entry.opacity, `${prefix}.opacity`);
  if (opacity > 1) {
    throw new Error(`Manifesto inválido: "${prefix}.opacity" deve estar em (0, 1].`);
  }

  return { id, allowedCategories, albedo, minScale, maxScale, opacity };
}

/**
 * Valida rigorosamente um objeto JSON de manifesto de texturas de piso,
 * garantindo schema íntegro e IDs únicos de variantes e decalques.
 */
export function parseFloorManifest(raw: unknown): FloorTextureManifest {
  if (!isPlainObject(raw)) {
    throw new Error("Manifesto inválido: raiz deve ser um objeto JSON.");
  }

  const version = assertPositiveInteger(raw.version, "version");
  const resolution = assertPositiveInteger(raw.resolution, "resolution");
  const decalResolution = assertPositiveInteger(raw.decalResolution, "decalResolution");
  const texelScaleMeters = assertPositiveFiniteNumber(raw.texelScaleMeters, "texelScaleMeters");

  if (!Array.isArray(raw.variants) || raw.variants.length === 0) {
    throw new Error('Manifesto inválido: "variants" deve ser um array não vazio.');
  }
  if (!Array.isArray(raw.decals)) {
    throw new TypeError('Manifesto inválido: "decals" deve ser um array.');
  }

  const seenVariantIds = new Set<string>();
  const variants = raw.variants.map((entry: unknown, i) =>
    parseVariantEntry(entry, i, seenVariantIds),
  );

  const seenDecalIds = new Set<string>();
  const decals = raw.decals.map((entry: unknown, i) => parseDecalEntry(entry, i, seenDecalIds));

  return {
    version,
    resolution,
    decalResolution,
    texelScaleMeters,
    variants,
    decals,
  };
}
