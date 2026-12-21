import idAnn from "../../../../../references/characters/id-ann.webp";
import idBaldric from "../../../../../references/characters/id-baldric.webp";
import idClovis from "../../../../../references/characters/id-clovis.webp";
import idNelly from "../../../../../references/characters/id-nelly.webp";
import idSamson from "../../../../../references/characters/id-samson.webp";
import idSilas from "../../../../../references/characters/id-silas.webp";
import portraitAnn from "../../../../../references/characters/portrait-ann.webp";
import portraitBaldric from "../../../../../references/characters/portrait-baldric.webp";
import portraitClovis from "../../../../../references/characters/portrait-clovis.webp";
import portraitNelly from "../../../../../references/characters/portrait-nelly.webp";
import portraitSamson from "../../../../../references/characters/portrait-samson.webp";
import portraitSilas from "../../../../../references/characters/portrait-silas.webp";
import type { EquippedItemView } from "./types";

export interface SurvivorCardAsset {
  readonly id: string;
  readonly displayName: string;
  readonly idCardUrl: string;
  readonly portraitUrl: string;
  readonly pegColor: string;
  readonly pegGlow: string;
  readonly bodySpecialization: string;
}

export const SURVIVOR_CARD_ASSETS: Readonly<Record<string, SurvivorCardAsset>> = {
  clovis: {
    id: "clovis",
    displayName: "Clovis",
    idCardUrl: idClovis,
    portraitUrl: portraitClovis,
    pegColor: "#2563eb",
    pegGlow: "rgba(59, 130, 246, 0.55)",
    bodySpecialization: "Escudo",
  },
  nelly: {
    id: "nelly",
    displayName: "Nelly",
    idCardUrl: idNelly,
    portraitUrl: portraitNelly,
    pegColor: "#d97706",
    pegGlow: "rgba(245, 158, 11, 0.55)",
    bodySpecialization: "Adaga",
  },
  baldric: {
    id: "baldric",
    displayName: "Baldric",
    idCardUrl: idBaldric,
    portraitUrl: portraitBaldric,
    pegColor: "#7c3aed",
    pegGlow: "rgba(139, 92, 246, 0.55)",
    bodySpecialization: "Espada",
  },
  ann: {
    id: "ann",
    displayName: "Ann",
    idCardUrl: idAnn,
    portraitUrl: portraitAnn,
    pegColor: "#dc2626",
    pegGlow: "rgba(239, 68, 68, 0.55)",
    bodySpecialization: "Adaga",
  },
  samson: {
    id: "samson",
    displayName: "Samson",
    idCardUrl: idSamson,
    portraitUrl: portraitSamson,
    pegColor: "#16a34a",
    pegGlow: "rgba(34, 197, 94, 0.55)",
    bodySpecialization: "Escudo",
  },
  silas: {
    id: "silas",
    displayName: "Silas",
    idCardUrl: idSilas,
    portraitUrl: portraitSilas,
    pegColor: "#0891b2",
    pegGlow: "rgba(6, 182, 212, 0.55)",
    bodySpecialization: "Espada",
  },
};

const FALLBACK_COLORS = ["#2563eb", "#d97706", "#7c3aed", "#dc2626", "#16a34a", "#0891b2"] as const;

export function getSurvivorCardAsset(characterId: string, index = 0): SurvivorCardAsset | null {
  const normalizedId = characterId.toLowerCase();
  if (Object.hasOwn(SURVIVOR_CARD_ASSETS, normalizedId)) return SURVIVOR_CARD_ASSETS[normalizedId];
  const keys = Object.keys(SURVIVOR_CARD_ASSETS);
  const fallbackKey = keys[index % keys.length];
  if (fallbackKey === undefined || !Object.hasOwn(SURVIVOR_CARD_ASSETS, fallbackKey)) return null;
  const fallback = SURVIVOR_CARD_ASSETS[fallbackKey];
  return {
    ...fallback,
    pegColor: FALLBACK_COLORS[index % FALLBACK_COLORS.length],
  };
}

export interface EquipmentCardStats {
  readonly range: string;
  readonly dice: string;
  readonly accuracy: string;
  readonly damage: string;
  readonly armorText: string | null;
  readonly categoryLabel: string;
  readonly noisy: boolean;
}

import { DEFAULT_ITEM_DEFINITIONS } from "../../../../../packages/engine/scenarios";

export function getEquipmentCardStats(item: EquippedItemView): EquipmentCardStats {
  const def = DEFAULT_ITEM_DEFINITIONS[item.definitionId];
  const meta = def?.metadata as Record<string, unknown> | undefined;
  const categoryLabels: Record<string, string> = {
    weapon: "Arma",
    armor: "Armadura",
    spell: "Magia",
    utility: "Utilitário",
    consumable: "Consumível",
  };

  let range = item.category === "weapon" || item.category === "spell" ? "0" : "—";
  let dice = item.category === "weapon" || item.category === "spell" ? "1" : "—";
  let accuracy = item.category === "weapon" || item.category === "spell" ? "4+" : "—";
  let damage = item.category === "weapon" || item.category === "spell" ? "1" : "—";
  let armorText: string | null = null;

  if (meta) {
    const armorRoll = meta.armorRoll ?? meta.armorValue ?? meta.armor ?? meta.saveThreshold;
    if (typeof armorRoll === "number" || typeof armorRoll === "string") {
      armorText = `ARMADURA ${armorRoll}+`;
    } else if (meta.illuminates === true) {
      armorText = "ILUMINA ZONA";
    } else if (typeof meta.heal === "number") {
      armorText = `CURA +${meta.heal} VIDA`;
    } else if (typeof meta.xpBonus === "number") {
      armorText = `+${meta.xpBonus} XP`;
    } else if (meta.enchantment === true) {
      armorText = "ENCANTAMENTO";
    } else if (meta.ammoReroll === "arrows") {
      armorText = "RERROLA FLECHAS";
    } else if (meta.ammoReroll === "bolts") {
      armorText = "RERROLA VIROTES";
    }

    if (typeof meta.rangeMin === "number" && typeof meta.rangeMax === "number") {
      range =
        meta.rangeMin === meta.rangeMax ? `${meta.rangeMin}` : `${meta.rangeMin}-${meta.rangeMax}`;
    }
    if (typeof meta.dice === "number" || typeof meta.dice === "string") {
      dice = String(meta.dice);
    }
    if (typeof meta.accuracy === "number" || typeof meta.accuracy === "string") {
      accuracy = `${meta.accuracy}+`;
    }
    if (typeof meta.damage === "number" || typeof meta.damage === "string") {
      damage = String(meta.damage);
    }
  }

  return {
    range,
    dice,
    accuracy,
    damage,
    armorText,
    categoryLabel: categoryLabels[item.category] ?? item.category,
    noisy: Boolean(def?.noisy),
  };
}
