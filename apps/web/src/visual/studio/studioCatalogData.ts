import type { CharacterClipName, VisualAnimationState } from "../animations/types.ts";
import { VISUAL_STATE_TO_CLIP } from "../animations/types.ts";
import {
  ENEMY_MANIFEST,
  EQUIPMENT_MANIFEST,
  HERO_MANIFEST,
  type AssetManifestEntry,
} from "../assets/assetManifest.ts";
import type { StudioEquipmentId } from "./studioCatalogEquipment.ts";

export {
  STUDIO_EQUIPMENT_CATEGORIES,
  STUDIO_EQUIPMENT_GROUPS,
  STUDIO_EQUIPMENT_OPTIONS,
  type StudioEquipmentCategory,
  type StudioEquipmentCategoryId,
  type StudioEquipmentGroup,
  type StudioEquipmentId,
  type StudioEquipmentOption,
} from "./studioCatalogEquipment.ts";

export type StudioModelKind = "hero" | "enemy" | "item";
export type StudioCategoryFilter = "all" | StudioModelKind;
export type StudioCameraPresetId = "front" | "isometric" | "side" | "back" | "face";
export type StudioLightingPresetId = "studio" | "tabletop" | "contrast";
export type StudioRightTab = "inspector" | "pipeline" | "simulator" | "vfx";

export type StudioEquipmentStance =
  | "unarmed"
  | "sword_1h"
  | "heavy_2h"
  | "sword_shield"
  | "bow"
  | "crossbow"
  | "magic";

export interface StudioModelEntry {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly kind: StudioModelKind;
  readonly manifest: AssetManifestEntry;
  readonly defaultEquipmentIds: readonly string[];
  readonly expectedClips: readonly CharacterClipName[];
}

export interface StudioVisualStateOption {
  readonly state: VisualAnimationState;
  readonly label: string;
  readonly clipName: CharacterClipName;
}

export interface StudioLoadoutPreset {
  readonly id: string;
  readonly label: string;
  readonly rightHandItem: StudioEquipmentId | "";
  readonly leftHandItem: StudioEquipmentId | "";
  readonly expectedStance: StudioEquipmentStance;
}

export interface WeaponTestAnimationResolution {
  readonly baseClip: CharacterClipName;
  readonly resolvedClip: string;
  readonly stance: StudioEquipmentStance;
}

export interface StudioCameraPreset {
  readonly id: StudioCameraPresetId;
  readonly label: string;
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

export interface StudioLightingPreset {
  readonly id: StudioLightingPresetId;
  readonly label: string;
}

export interface StudioClipInfo {
  readonly name: string;
  readonly duration: number;
  readonly tracks: number;
}

export interface StudioModelTelemetry {
  readonly status: "loading" | "loaded" | "error";
  readonly errorMessage?: string;
  readonly clips: readonly StudioClipInfo[];
  readonly meshCount: number;
  readonly triangleCount: number;
  readonly boneCount: number;
  readonly foundBones: readonly string[];
  readonly boundingBox: {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
    readonly minY: number;
  } | null;
  readonly modelUrl: string;
  readonly animationUrl?: string;
}

export interface ClipCoverageReport {
  readonly present: readonly CharacterClipName[];
  readonly missing: readonly CharacterClipName[];
  readonly extra: readonly string[];
  readonly coverageRatio: number;
}

const HERO_EXPECTED_CLIPS: readonly CharacterClipName[] = [
  "repouso",
  "andar",
  "correr",
  "atacar",
  "dano",
  "morrer",
  "abrir",
  "magia",
];
const ENEMY_EXPECTED_CLIPS: readonly CharacterClipName[] = [
  "repouso",
  "andar",
  "atacar",
  "dano",
  "morrer",
];

const HERO_LABELS: Readonly<
  Record<string, { label: string; subtitle: string; defaultEquipmentIds: readonly string[] }>
> = {
  ann: {
    label: "Ann",
    subtitle: "Herói · Sede de Sangue: Corpo a Corpo",
    defaultEquipmentIds: ["espada"],
  },
  baldric: {
    label: "Baldric",
    subtitle: "Herói · Conjurador (Explosão de Mana)",
    defaultEquipmentIds: ["grimorio-azul"],
  },
  clovis: {
    label: "Clovis",
    subtitle: "Herói · +1 Ação Gratuita de Combate",
    defaultEquipmentIds: ["espada"],
  },
  nelly: {
    label: "Nelly",
    subtitle: "Herói · +1 Ação Gratuita de Movimento",
    defaultEquipmentIds: ["adaga"],
  },
  samson: { label: "Samson", subtitle: "Herói · Pele de Ferro", defaultEquipmentIds: ["martelo"] },
  silas: {
    label: "Silas",
    subtitle: "Herói · +1 Ação Gratuita à Distância",
    defaultEquipmentIds: ["arco-curto"],
  },
};

const ENEMY_LABELS: Readonly<Record<string, { label: string; subtitle: string }>> = {
  lerdo: { label: "Lerdo", subtitle: "Inimigo Base · Walker" },
  "lerdo-guarda": { label: "Lerdo (Guarda)", subtitle: "Variante · Walker" },
  "lerda-touca": { label: "Lerda (Touca)", subtitle: "Variante · Walker" },
  "lerda-vestido": { label: "Lerda (Vestido)", subtitle: "Variante · Walker" },
  "lerdo-tunica": { label: "Lerdo (Túnica)", subtitle: "Variante · Walker" },
  "lerdo-01": { label: "Lerdo #01", subtitle: "Variante · Walker" },
  "lerdo-02": { label: "Lerdo #02", subtitle: "Variante · Walker" },
  "lerdo-03": { label: "Lerdo #03", subtitle: "Variante · Walker" },
  "lerdo-04": { label: "Lerdo #04", subtitle: "Variante · Walker" },
  "lerdo-05": { label: "Lerdo #05", subtitle: "Variante · Walker" },
  "lerdo-v1": { label: "Lerdo V1", subtitle: "Variante · Walker" },
  "lerdo-v3": { label: "Lerdo V3", subtitle: "Variante · Walker" },
  corredor: { label: "Corredor", subtitle: "Inimigo Base · Runner" },
  "corredor-esguio": { label: "Corredor (Esguio)", subtitle: "Variante · Runner" },
  "corredor-01": { label: "Corredor #01", subtitle: "Variante · Runner" },
  "corredor-02": { label: "Corredor #02", subtitle: "Variante · Runner" },
  "corredor-03": { label: "Corredor #03", subtitle: "Variante · Runner" },
  "corredor-04": { label: "Corredor #04", subtitle: "Variante · Runner" },
  "corredor-05": { label: "Corredor #05", subtitle: "Variante · Runner" },
  "corredor-v1": { label: "Corredor V1", subtitle: "Variante · Runner" },
  "corredor-v2": { label: "Corredor V2", subtitle: "Variante · Runner" },
  "corredor-v3": { label: "Corredor V3", subtitle: "Variante · Runner" },
  "corredor-v4": { label: "Corredor V4", subtitle: "Variante · Runner" },
  "corredor-v5": { label: "Corredor V5", subtitle: "Variante · Runner" },
  balofo: { label: "Balofo", subtitle: "Inimigo Base · Fatty" },
  "balofo-monge": { label: "Balofo (Monge)", subtitle: "Variante · Fatty" },
  "balofo-01": { label: "Balofo #01", subtitle: "Variante · Fatty" },
  "balofo-02": { label: "Balofo #02", subtitle: "Variante · Fatty" },
  "balofo-03": { label: "Balofo #03", subtitle: "Variante · Fatty" },
  "balofo-04": { label: "Balofo #04", subtitle: "Variante · Fatty" },
  "balofo-05": { label: "Balofo #05", subtitle: "Variante · Fatty" },
  "balofo-v1": { label: "Balofo V1", subtitle: "Variante · Fatty" },
  "balofo-v2": { label: "Balofo V2", subtitle: "Variante · Fatty" },
  "balofo-v3": { label: "Balofo V3", subtitle: "Variante · Fatty" },
  "balofo-v4": { label: "Balofo V4", subtitle: "Variante · Fatty" },
  abominacao: { label: "Abominação", subtitle: "Inimigo Chefe · Abomination" },
  aberracao: { label: "Aberração", subtitle: "Variante Chefe · Abomination" },
  "abominacao-01": { label: "Abominação #01", subtitle: "Variante Chefe · Abomination" },
  "abominacao-02": { label: "Abominação #02", subtitle: "Variante Chefe · Abomination" },
  "abominacao-03": { label: "Abominação #03", subtitle: "Variante Chefe · Abomination" },
  "abominacao-04": { label: "Abominação #04", subtitle: "Variante Chefe · Abomination" },
  "abominacao-05": { label: "Abominação #05", subtitle: "Variante Chefe · Abomination" },
  necromante: { label: "Necromante", subtitle: "Inimigo Especial · Necromancer" },
};

const ITEM_LABELS: Readonly<Record<string, { label: string; subtitle: string }>> = {
  adaga: { label: "Adaga", subtitle: "Arma Leve · Corpo a Corpo" },
  agua: { label: "Água", subtitle: "Provisão · Consumível" },
  "arco-curto": { label: "Arco Curto", subtitle: "Arma à Distância · Arco" },
  "arco-longo": { label: "Arco Longo", subtitle: "Arma à Distância · Arco" },
  "armadura-de-couro": { label: "Armadura de Couro", subtitle: "Proteção · Armadura" },
  "armadura-de-placas": { label: "Armadura de Placas", subtitle: "Proteção · Armadura" },
  besta: { label: "Besta", subtitle: "Arma à Distância · Besta" },
  "besta-de-mao": { label: "Besta de Mão", subtitle: "Arma à Distância · Besta" },
  "besta-de-repeticao": { label: "Besta de Repetição", subtitle: "Arma à Distância · Besta" },
  "besta-orc": { label: "Besta Orc", subtitle: "Arma à Distância · Besta" },
  "bilis-de-dragao": { label: "Bílis de Dragão", subtitle: "Utilitário · Fogo de Dragão" },
  "carne-seca": { label: "Carne Seca", subtitle: "Provisão · Consumível" },
  "cota-de-malha": { label: "Cota de Malha", subtitle: "Proteção · Armadura" },
  escudo: { label: "Escudo", subtitle: "Proteção · Mão Secundária" },
  espada: { label: "Espada", subtitle: "Arma 1M · Corpo a Corpo" },
  "espada-curta": { label: "Espada Curta", subtitle: "Arma 1M · Corpo a Corpo" },
  "espada-longa": { label: "Espada Longa", subtitle: "Arma 1M · Corpo a Corpo" },
  flecha: { label: "Flecha", subtitle: "Munição · Arco" },
  grimorio: { label: "Grimório", subtitle: "Magia · Encantamento" },
  "grimorio-azul": { label: "Grimório Azul", subtitle: "Magia · Combate" },
  macas: { label: "Maçãs", subtitle: "Provisão · Consumível" },
  machado: { label: "Machado", subtitle: "Arma Pesada · Corpo a Corpo" },
  "machado-duplo": { label: "Machado Duplo", subtitle: "Arma 2M · Corpo a Corpo" },
  martelo: { label: "Martelo", subtitle: "Arma Pesada · Corpo a Corpo" },
  pao: { label: "Pão", subtitle: "Provisão · Consumível" },
  pergaminho: { label: "Pergaminho", subtitle: "Magia · Pergaminho" },
  "pergaminho-encantamento": {
    label: "Pergaminho de Encantamento",
    subtitle: "Magia · Encantamento",
  },
  "pergaminho-feitico": { label: "Pergaminho de Feitiço", subtitle: "Magia · Combate" },
  suprimentos: { label: "Suprimentos", subtitle: "Provisão · Consumível" },
  tocha: { label: "Tocha", subtitle: "Utilitário · Iluminação" },
  virote: { label: "Virote", subtitle: "Munição · Besta" },
};

export const STUDIO_MODELS: readonly StudioModelEntry[] = [
  ...Object.values(HERO_MANIFEST).map((manifest): StudioModelEntry => {
    const info = HERO_LABELS[manifest.id];
    return {
      id: manifest.id,
      label: info?.label ?? manifest.id,
      subtitle: info?.subtitle ?? "Herói",
      kind: "hero",
      manifest,
      defaultEquipmentIds: info?.defaultEquipmentIds ?? [],
      expectedClips: HERO_EXPECTED_CLIPS,
    };
  }),
  ...Object.values(ENEMY_MANIFEST).map((manifest): StudioModelEntry => {
    const info = ENEMY_LABELS[manifest.id];
    return {
      id: manifest.id,
      label: info?.label ?? manifest.id,
      subtitle: info?.subtitle ?? "Inimigo",
      kind: "enemy",
      manifest,
      defaultEquipmentIds: [],
      expectedClips: ENEMY_EXPECTED_CLIPS,
    };
  }),
  ...Object.values(EQUIPMENT_MANIFEST).map((manifest): StudioModelEntry => {
    const info = ITEM_LABELS[manifest.id];
    return {
      id: manifest.id,
      label: info?.label ?? manifest.id,
      subtitle: info?.subtitle ?? "Item 3D",
      kind: "item",
      manifest,
      defaultEquipmentIds: [],
      expectedClips: [],
    };
  }),
];

export const STUDIO_VISUAL_STATES: readonly StudioVisualStateOption[] = [
  { state: "IDLE", label: "Repouso", clipName: VISUAL_STATE_TO_CLIP.IDLE },
  { state: "WALKING", label: "Andar", clipName: VISUAL_STATE_TO_CLIP.WALKING },
  { state: "RUNNING", label: "Correr", clipName: VISUAL_STATE_TO_CLIP.RUNNING },
  { state: "ATTACKING", label: "Atacar", clipName: VISUAL_STATE_TO_CLIP.ATTACKING },
  { state: "CASTING", label: "Magia", clipName: VISUAL_STATE_TO_CLIP.CASTING },
  { state: "OPENING", label: "Abrir", clipName: VISUAL_STATE_TO_CLIP.OPENING },
  { state: "TAKING_DAMAGE", label: "Dano", clipName: VISUAL_STATE_TO_CLIP.TAKING_DAMAGE },
  { state: "DYING", label: "Morrer", clipName: VISUAL_STATE_TO_CLIP.DYING },
  { state: "DEAD", label: "Morto (Final)", clipName: VISUAL_STATE_TO_CLIP.DEAD },
];

export const STUDIO_CAMERA_PRESETS: readonly StudioCameraPreset[] = [
  { id: "front", label: "Frontal", position: [0, 1.4, 3.65], target: [0, 0.95, 0] },
  { id: "isometric", label: "Mesa 3/4", position: [2.6, 2.35, 2.85], target: [0, 0.85, 0] },
  { id: "side", label: "Perfil", position: [3.65, 1.35, 0], target: [0, 0.95, 0] },
  { id: "back", label: "Costas", position: [0, 1.4, -3.65], target: [0, 0.95, 0] },
  { id: "face", label: "Close-up", position: [0.35, 1.55, 1.35], target: [0, 1.4, 0] },
];

export const STUDIO_LIGHTING_PRESETS: readonly StudioLightingPreset[] = [
  { id: "studio", label: "Estúdio" },
  { id: "tabletop", label: "Tabuleiro" },
  { id: "contrast", label: "Contraste" },
];

export const STUDIO_SPEED_PRESETS = [0.1, 0.25, 0.5, 1, 1.5, 2] as const;
