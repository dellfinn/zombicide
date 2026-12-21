import type { AssetManifestEntry } from "./manifestTypes.ts";

function eq(id: string): AssetManifestEntry {
  return {
    id,
    path: `equipamentos/${id}.glb`,
    category: "equipment",
    scale: 1,
    rotationY: 0,
    yOffset: 0,
  };
}

function env(id: string): AssetManifestEntry {
  return {
    id,
    path: `cenario/${id}.glb`,
    category: "environment",
    scale: 0.46,
    rotationY: 0,
    yOffset: 0,
  };
}

function anim(id: string): AssetManifestEntry {
  return {
    id: `anim:${id}`,
    path: `animacoes/${id}.glb`,
    category: "animation",
    scale: 1,
    rotationY: 0,
    yOffset: 0,
  };
}

export const EQUIPMENT_MANIFEST = {
  adaga: eq("adaga"),
  agua: eq("agua"),
  "arco-curto": eq("arco-curto"),
  "arco-longo": eq("arco-longo"),
  "armadura-de-couro": eq("armadura-de-couro"),
  "armadura-de-placas": eq("armadura-de-placas"),
  "besta-de-mao": eq("besta-de-mao"),
  "besta-de-repeticao": eq("besta-de-repeticao"),
  "besta-orc": eq("besta-orc"),
  besta: eq("besta"),
  "bilis-de-dragao": eq("bilis-de-dragao"),
  "carne-seca": eq("carne-seca"),
  "cota-de-malha": eq("cota-de-malha"),
  escudo: eq("escudo"),
  "espada-curta": eq("espada-curta"),
  "espada-longa": eq("espada-longa"),
  espada: eq("espada"),
  flecha: eq("flecha"),
  "grimorio-azul": eq("grimorio-azul"),
  grimorio: eq("grimorio"),
  macas: eq("macas"),
  "machado-duplo": eq("machado-duplo"),
  machado: eq("machado"),
  martelo: eq("martelo"),
  pao: eq("pao"),
  "pergaminho-encantamento": eq("pergaminho-encantamento"),
  "pergaminho-feitico": eq("pergaminho-feitico"),
  pergaminho: eq("pergaminho"),
  suprimentos: eq("suprimentos"),
  tocha: eq("tocha"),
  virote: eq("virote"),
} as const satisfies Readonly<Record<string, AssetManifestEntry>>;

export type EquipmentAssetId = keyof typeof EQUIPMENT_MANIFEST;

export const ENVIRONMENT_MANIFEST = {
  abrigo: env("abrigo"),
  barril: env("barril"),
  cadeira: env("cadeira"),
  caixa: env("caixa"),
  carroca: env("carroca"),
  escombros: env("escombros"),
  estante: env("estante"),
  mesa: env("mesa"),
  muralha: env("muralha"),
  poco: env("poco"),
  tumulo: env("tumulo"),
} as const satisfies Readonly<Record<string, AssetManifestEntry>>;

export type EnvironmentAssetId = keyof typeof ENVIRONMENT_MANIFEST;

export const ANIMATION_MANIFEST = {
  aberracao: anim("aberracao"),
  abominacao: anim("abominacao"),
  ann: anim("ann"),
  baldric: anim("baldric"),
  "balofo-monge": anim("balofo-monge"),
  balofo: anim("balofo"),
  clovis: anim("clovis"),
  "corredor-esguio": anim("corredor-esguio"),
  corredor: anim("corredor"),
  cripta: anim("cripta"),
  "lerda-touca": anim("lerda-touca"),
  "lerda-vestido": anim("lerda-vestido"),
  "lerdo-guarda": anim("lerdo-guarda"),
  "lerdo-tunica": anim("lerdo-tunica"),
  lerdo: anim("lerdo"),
  necromante: anim("necromante"),
  nelly: anim("nelly"),
  porta: anim("porta"),
  samson: anim("samson"),
  silas: anim("silas"),
} as const satisfies Readonly<Record<string, AssetManifestEntry>>;

export type AnimationAssetId = keyof typeof ANIMATION_MANIFEST;
