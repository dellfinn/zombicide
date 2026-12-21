import {
  DEFAULT_ITEM_DEFINITIONS,
  listScenarioSummaries,
  type ScenarioNumber,
} from "../../../../../packages/engine/scenarios";
import type { ItemDefinition, ItemInstance } from "../../../../../packages/engine/equipment";
import type { DebugStepSummary, SoloMatchState } from "../../../../../packages/engine/singleplayer";
import type { EnemyTypeId } from "../../../../../packages/engine/spawning";
import { EQUIPMENT_STANCE_LABELS } from "../survivors/GltfSurvivorModel";
import {
  getStudioEquipmentOption,
  resolveStudioEquipmentAssetId,
  resolveStudioEquipmentStance,
  type StudioEquipmentId,
} from "./studioCatalog";

export interface DebugArsenalSelection {
  readonly rightHandItemId: string;
  readonly leftHandItemId: string;
}

export interface DebugArsenalPreset {
  readonly id: string;
  readonly label: string;
  readonly rightHandItemId: StudioEquipmentId | "";
  readonly leftHandItemId: StudioEquipmentId | "";
}

export const DANGER_LABELS_PT: Readonly<Record<string, string>> = {
  blue: "Azul",
  yellow: "Amarelo",
  orange: "Laranja",
  red: "Vermelho",
};

export const DEBUG_ARSENAL_QUICK_PRESETS: readonly DebugArsenalPreset[] = [
  { id: "sword", label: "Espada", rightHandItemId: "espada", leftHandItemId: "" },
  {
    id: "sword-shield",
    label: "Espada + Escudo",
    rightHandItemId: "espada",
    leftHandItemId: "escudo",
  },
  { id: "longsword", label: "Espada Longa", rightHandItemId: "espada-longa", leftHandItemId: "" },
  { id: "dual-daggers", label: "Adagas Duplas", rightHandItemId: "adaga", leftHandItemId: "adaga" },
  { id: "axe", label: "Machado", rightHandItemId: "machado", leftHandItemId: "" },
  { id: "hammer", label: "Martelo", rightHandItemId: "martelo", leftHandItemId: "" },
  { id: "long-bow", label: "Arco Longo", rightHandItemId: "arco-longo", leftHandItemId: "" },
  { id: "orc-crossbow", label: "Besta Orc", rightHandItemId: "besta-orc", leftHandItemId: "" },
  {
    id: "spell-scroll",
    label: "Feitiço",
    rightHandItemId: "pergaminho-feitico",
    leftHandItemId: "",
  },
  {
    id: "torch-bile",
    label: "Tocha + Bile",
    rightHandItemId: "tocha",
    leftHandItemId: "bilis-de-dragao",
  },
];

const VALID_ENEMY_TYPES: readonly EnemyTypeId[] = [
  "walker",
  "runner",
  "fatty",
  "abomination",
  "necromancer",
];

export function isEnemyTypeId(value: string): value is EnemyTypeId {
  return VALID_ENEMY_TYPES.some((typeId) => typeId === value);
}

export function resolveScenarioNumber(rawValue: string): ScenarioNumber | null {
  const numeric = Number(rawValue);
  const found = listScenarioSummaries().find((sc) => sc.number === numeric);
  return found ? found.number : null;
}

function mergeSort<T>(items: readonly T[], compare: (a: T, b: T) => number): T[] {
  if (items.length <= 1) return [...items];
  const mid = Math.floor(items.length / 2);
  const left = mergeSort(items.slice(0, mid), compare);
  const right = mergeSort(items.slice(mid), compare);
  const merged: T[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (compare(left[i], right[j]) <= 0) {
      merged.push(left[i]);
      i += 1;
    } else {
      merged.push(right[j]);
      j += 1;
    }
  }
  while (i < left.length) {
    merged.push(left[i]);
    i += 1;
  }
  while (j < right.length) {
    merged.push(right[j]);
    j += 1;
  }
  return merged;
}

export function sortZoneIds(zoneIds: readonly string[]): string[] {
  return mergeSort(zoneIds, (a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function sortZombieCards<T extends { readonly id: string }>(cards: readonly T[]): T[] {
  return mergeSort(cards, (a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}

export function buildTopDeckPreview(
  drawPile: readonly string[],
): readonly { readonly key: string; readonly label: string }[] {
  const counts = new Map<string, number>();
  return drawPile.slice(0, 5).map((cid, pos) => {
    const seen = (counts.get(cid) ?? 0) + 1;
    counts.set(cid, seen);
    return { key: `${cid}#${seen}`, label: `${pos + 1}. ${cid}` };
  });
}

function ensureEquipmentDefinition(
  nextDefinitions: Record<string, ItemDefinition>,
  rawId: string,
): { readonly defId: string; readonly label: string; readonly isArmor: boolean } {
  const option = getStudioEquipmentOption(rawId);
  const fallbackAssetId = resolveStudioEquipmentAssetId(rawId) ?? rawId;
  const engineId = option?.engineItemId ?? fallbackAssetId;
  const hasEngineDef =
    nextDefinitions[engineId] !== undefined || DEFAULT_ITEM_DEFINITIONS[engineId] !== undefined;
  const defId = hasEngineDef ? engineId : fallbackAssetId;

  if (nextDefinitions[defId] === undefined) {
    const defaultDef = DEFAULT_ITEM_DEFINITIONS[defId];
    nextDefinitions[defId] = defaultDef ?? {
      id: defId,
      name: option?.label ?? rawId,
      category: option?.slotKind === "armor" ? "armor" : "weapon",
      equippableInArmorSlot: option?.slotKind === "armor",
      slotRestriction: option?.slotKind === "armor" ? "body" : "hand",
      handsRequired: option?.slotKind === "armor" ? 0 : 1,
    };
  }

  return { defId, label: option?.label ?? rawId, isArmor: option?.slotKind === "armor" };
}

function buildMissingSurvivorSummary(
  soloState: SoloMatchState,
  characterId: string,
): DebugStepSummary {
  return {
    ok: false,
    state: soloState,
    message: `Sobrevivente "${characterId}" não encontrado no tabuleiro.`,
    events: [],
    drawnCards: [],
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies: [],
    newlyDeadSurvivorIds: [],
    extraActivations: [],
  };
}

function resolveUpdatedInventory(
  soloState: SoloMatchState,
  characterId: string,
  requestedIds: readonly string[],
  nextRevision: number,
) {
  const existingInv = soloState.match.inventories[characterId];
  const nextDefinitions: Record<string, ItemDefinition> = {
    ...soloState.match.equipmentDeck.definitions,
  };
  const nextHands: ItemInstance[] = [];
  let nextArmor: ItemInstance | null = existingInv.armor;
  const appliedLabels: string[] = [];

  requestedIds.forEach((rawId, idx) => {
    const { defId, label, isArmor } = ensureEquipmentDefinition(nextDefinitions, rawId);
    const instance: ItemInstance = {
      instanceId: `debug-equip-${characterId}-${idx}-${rawId}-${nextRevision}`,
      definitionId: defId,
    };
    appliedLabels.push(label);
    if (isArmor) {
      nextArmor = instance;
    } else if (nextHands.length < existingInv.handCapacity) {
      nextHands.push(instance);
    }
  });

  if (requestedIds.length === 0) {
    nextArmor = null;
  }

  return {
    nextDefinitions,
    nextInventory: { ...existingInv, hands: nextHands, armor: nextArmor },
    appliedLabels,
  };
}

function buildEquippedSummary(
  nextState: SoloMatchState,
  characterId: string,
  survivorName: string,
  requestedIds: readonly string[],
  appliedLabels: readonly string[],
  nextRevision: number,
): DebugStepSummary {
  const stance = resolveStudioEquipmentStance(requestedIds);
  const stanceLabel = EQUIPMENT_STANCE_LABELS[stance];
  const isEmpty = requestedIds.length === 0;
  const message = isEmpty
    ? `Mãos e armadura de ${survivorName} limpas (postura: ${stanceLabel}).`
    : `${survivorName} equipado com ${appliedLabels.join(" + ")} (postura: ${stanceLabel}).`;

  return {
    ok: true,
    state: nextState,
    message,
    events: [
      {
        id: `debug-equip-ev-${nextRevision}`,
        category: "sandbox",
        title: isEmpty ? `Arsenal limpo: ${survivorName}` : `Arsenal equipado: ${survivorName}`,
        detail: message,
        survivorId: characterId,
      },
    ],
    drawnCards: [],
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies: [],
    newlyDeadSurvivorIds: [],
    extraActivations: [],
  };
}

/**
 * Equipa diretamente itens da caixa base nas mãos (ou slot de armadura) de um sobrevivente
 * no modo Debug Loop 3D, atualizando imediatamente o modelo 3D e a postura no tabuleiro.
 */
export function applyDebugSurvivorEquipment(
  soloState: SoloMatchState,
  characterId: string,
  selection: DebugArsenalSelection,
): DebugStepSummary {
  const existingInv = soloState.match.inventories[characterId];
  if (existingInv === undefined) {
    return buildMissingSurvivorSummary(soloState, characterId);
  }

  const survivorName = soloState.match.characterDefinitions[characterId]?.name ?? characterId;
  const nextRevision = soloState.match.revision + 1;
  const requestedIds = [selection.rightHandItemId, selection.leftHandItemId]
    .map((id) => id.trim().toLowerCase())
    .filter((id) => id.length > 0);

  const { nextDefinitions, nextInventory, appliedLabels } = resolveUpdatedInventory(
    soloState,
    characterId,
    requestedIds,
    nextRevision,
  );

  const nextState: SoloMatchState = {
    ...soloState,
    match: {
      ...soloState.match,
      revision: nextRevision,
      inventories: { ...soloState.match.inventories, [characterId]: nextInventory },
      equipmentDeck: { ...soloState.match.equipmentDeck, definitions: nextDefinitions },
    },
  };

  return buildEquippedSummary(
    nextState,
    characterId,
    survivorName,
    requestedIds,
    appliedLabels,
    nextRevision,
  );
}
