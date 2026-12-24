import type { CharacterClipName } from "../animations/types.ts";
import { EQUIPMENT_MANIFEST, type EquipmentAssetId } from "../assets/assetManifest.ts";
import {
  STUDIO_EQUIPMENT_OPTIONS,
  STUDIO_MODELS,
  type ClipCoverageReport,
  type StudioCategoryFilter,
  type StudioEquipmentOption,
  type StudioEquipmentStance,
  type StudioModelEntry,
  type StudioRightTab,
  type WeaponTestAnimationResolution,
} from "./studioCatalogData.ts";

export {
  STUDIO_CAMERA_PRESETS,
  STUDIO_EQUIPMENT_CATEGORIES,
  STUDIO_EQUIPMENT_GROUPS,
  STUDIO_EQUIPMENT_OPTIONS,
  STUDIO_LIGHTING_PRESETS,
  STUDIO_MODELS,
  STUDIO_SPEED_PRESETS,
  STUDIO_VISUAL_STATES,
  type ClipCoverageReport,
  type StudioCameraPreset,
  type StudioCameraPresetId,
  type StudioCategoryFilter,
  type StudioClipInfo,
  type StudioEquipmentCategory,
  type StudioEquipmentCategoryId,
  type StudioEquipmentGroup,
  type StudioEquipmentId,
  type StudioEquipmentOption,
  type StudioEquipmentStance,
  type StudioLightingPreset,
  type StudioLightingPresetId,
  type StudioLoadoutPreset,
  type StudioModelEntry,
  type StudioModelKind,
  type StudioModelTelemetry,
  type StudioRightTab,
  type StudioVisualStateOption,
  type WeaponTestAnimationResolution,
} from "./studioCatalogData.ts";

const EQUIPMENT_OPTION_BY_ID: Readonly<Record<string, StudioEquipmentOption>> = Object.fromEntries(
  STUDIO_EQUIPMENT_OPTIONS.map((opt) => [opt.id, opt]),
);

function isEquipmentAssetId(id: string): id is EquipmentAssetId {
  return Object.prototype.hasOwnProperty.call(EQUIPMENT_MANIFEST, id);
}

export function getStudioEquipmentOption(
  id: string | null | undefined,
): StudioEquipmentOption | undefined {
  if (id === undefined || id === null || id.length === 0) return undefined;
  const key = id.trim().toLowerCase();
  return key in EQUIPMENT_OPTION_BY_ID ? EQUIPMENT_OPTION_BY_ID[key] : undefined;
}

export function resolveStudioEquipmentAssetId(itemId: string): EquipmentAssetId | null {
  const normalized = itemId.trim().toLowerCase();
  if (normalized.length === 0) return null;
  if (isEquipmentAssetId(normalized)) return normalized;
  if (normalized in EQUIPMENT_OPTION_BY_ID) {
    const opt = EQUIPMENT_OPTION_BY_ID[normalized];
    if (isEquipmentAssetId(opt.fallbackAssetId)) return opt.fallbackAssetId;
  }
  return null;
}

const SWORD_1H_STUDIO_ITEMS = new Set(["espada", "espada-curta", "adaga", "machado"]);
const HEAVY_2H_STUDIO_ITEMS = new Set(["espada-longa", "martelo", "machado-duplo"]);
const BOW_STUDIO_ITEMS = new Set(["arco-curto", "arco-longo"]);
const CROSSBOW_STUDIO_ITEMS = new Set(["besta", "besta-de-mao", "besta-de-repeticao", "besta-orc"]);
const MAGIC_CAST_STUDIO_ITEMS = new Set([
  "grimorio",
  "grimorio-azul",
  "pergaminho",
  "pergaminho-feitico",
  "pergaminho-encantamento",
]);
const MAGIC_STANCE_STUDIO_ITEMS = new Set([...MAGIC_CAST_STUDIO_ITEMS, "tocha", "bilis-de-dragao"]);

export function resolveStudioEquipmentStance(
  equippedItemIds: readonly string[] | undefined,
): StudioEquipmentStance {
  const items = (equippedItemIds ?? [])
    .map((id) => id.trim().toLowerCase())
    .filter((id) => id.length > 0);
  if (items.length === 0) return "unarmed";
  if (items.some((id) => CROSSBOW_STUDIO_ITEMS.has(id))) return "crossbow";
  if (items.some((id) => BOW_STUDIO_ITEMS.has(id))) return "bow";
  if (items.some((id) => HEAVY_2H_STUDIO_ITEMS.has(id))) return "heavy_2h";
  if (items.includes("escudo")) return "sword_shield";
  if (items.some((id) => MAGIC_STANCE_STUDIO_ITEMS.has(id))) return "magic";
  if (items.some((id) => SWORD_1H_STUDIO_ITEMS.has(id))) return "sword_1h";
  return "unarmed";
}

export function resolveWeaponTestClip(
  equippedItemIds: readonly string[] | undefined,
  availableClipNames: readonly string[] = [],
): WeaponTestAnimationResolution {
  const items = (equippedItemIds ?? [])
    .map((id) => id.trim().toLowerCase())
    .filter((id) => id.length > 0);
  const stance = resolveStudioEquipmentStance(items);
  const isSpellcasterLoadout =
    stance === "magic" && items.some((id) => MAGIC_CAST_STUDIO_ITEMS.has(id));
  const baseClip: CharacterClipName = isSpellcasterLoadout ? "magia" : "atacar";

  if (availableClipNames.length === 0) return { baseClip, resolvedClip: baseClip, stance };

  const byLower = new Map(availableClipNames.map((name) => [name.trim().toLowerCase(), name]));
  const candidates: string[] = [];
  if (stance !== "unarmed") {
    candidates.push(`${baseClip}_${stance}`, `${baseClip}-${stance}`);
    if (baseClip === "magia") candidates.push(`atacar_${stance}`, `atacar-${stance}`);
  }
  candidates.push(baseClip);
  if (baseClip === "magia") candidates.push("atacar");

  for (const candidate of candidates) {
    const match = byLower.get(candidate);
    if (match !== undefined && match.length > 0) return { baseClip, resolvedClip: match, stance };
  }
  return { baseClip, resolvedClip: baseClip, stance };
}

export function getStudioModelById(id: string | null | undefined): StudioModelEntry {
  if (id !== undefined && id !== null && id.length > 0) {
    const normalized = id.trim().toLowerCase();
    const found = STUDIO_MODELS.find((m) => m.id === normalized);
    if (found) return found;
  }
  return STUDIO_MODELS[0];
}

export function filterStudioModels(
  models: readonly StudioModelEntry[],
  category: StudioCategoryFilter,
  query: string,
): readonly StudioModelEntry[] {
  const normalizedQuery = query.trim().toLowerCase();
  return models.filter((entry) => {
    if (category !== "all" && entry.kind !== category) return false;
    if (normalizedQuery.length === 0) return true;
    return (
      entry.id.toLowerCase().includes(normalizedQuery) ||
      entry.label.toLowerCase().includes(normalizedQuery) ||
      entry.subtitle.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function evaluateClipCoverage(
  expectedClips: readonly CharacterClipName[],
  availableClipNames: readonly string[],
): ClipCoverageReport {
  const availableLower = new Set(availableClipNames.map((name) => name.trim().toLowerCase()));
  const expectedLower = new Set<string>(expectedClips);
  const present: CharacterClipName[] = [];
  const missing: CharacterClipName[] = [];

  for (const clip of expectedClips) {
    if (availableLower.has(clip)) present.push(clip);
    else missing.push(clip);
  }
  const extra = availableClipNames.filter((name) => !expectedLower.has(name.trim().toLowerCase()));
  const coverageRatio = expectedClips.length > 0 ? present.length / expectedClips.length : 1;
  return { present, missing, extra, coverageRatio };
}

export function formatTimeSec(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0.00s";
  return `${seconds.toFixed(2)}s`;
}

export function isDebugStudioPath(pathname: string, search = ""): boolean {
  const normalized = pathname.replace(/\/+$/, "").toLowerCase();
  if (normalized === "/studio" || normalized === "/debug/studio" || normalized === "/debug")
    return true;
  if (search.length > 0) {
    const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    const studioParam = params.get("studio");
    if (studioParam === "1" || studioParam === "true") return true;
  }
  return false;
}

export function parseStudioModelIdFromSearch(search: string): string | null {
  if (search.length === 0) return null;
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const raw = params.get("modelo") ?? params.get("model");
  if (raw === null || raw.length === 0) return null;
  const normalized = raw.trim().toLowerCase();
  return STUDIO_MODELS.some((m) => m.id === normalized) ? normalized : null;
}

export function parseStudioTabFromSearch(search: string): StudioRightTab {
  if (search.length === 0) return "inspector";
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const raw = (params.get("aba") ?? params.get("tab") ?? "").trim().toLowerCase();
  if (raw === "pipeline" || raw === "qa") return "pipeline";
  if (raw === "simulator" || raw === "simulador" || raw === "loop" || raw === "gameplay")
    return "simulator";
  if (raw === "vfx" || raw === "efeitos" || raw === "effects") return "vfx";
  return "inspector";
}

export function buildStudioUrl(modelId?: string, tab: StudioRightTab = "inspector"): string {
  const params = new URLSearchParams();
  if (modelId !== undefined && modelId.length > 0) params.set("modelo", modelId);
  if (tab === "pipeline" || tab === "simulator" || tab === "vfx") params.set("aba", tab);
  const qs = params.toString();
  return qs.length > 0 ? `/debug/studio?${qs}` : "/debug/studio";
}
