import type {
  CharacterSheetViewModel,
  FormattedCharacterSheet,
  FormattedEquipmentSlot,
} from "../types.ts";
import { DANGER_LEVEL_MAP } from "./labels.ts";

export function selectSurvivorSheet(
  sheets: readonly CharacterSheetViewModel[],
  selectedCharacterId: string | null,
): CharacterSheetViewModel | null {
  if (sheets.length === 0) return null;
  if (selectedCharacterId !== null) {
    const exact = sheets.find((sheet) => sheet.characterId === selectedCharacterId);
    if (exact) return exact;
  }
  const active = sheets.find((sheet) => sheet.isActiveTurn);
  return active ?? sheets[0] ?? null;
}

export function formatCharacterSheet(sheet: CharacterSheetViewModel): FormattedCharacterSheet {
  const safeMaxHealth = Math.max(sheet.maxHealth, 1);
  const clampedHealth = Math.max(0, Math.min(sheet.health, safeMaxHealth));
  const healthPercent = Math.round((clampedHealth / safeMaxHealth) * 100);

  const handCount = Math.max(sheet.handCapacity, sheet.hands.length);
  const handSlots: FormattedEquipmentSlot[] = Array.from({ length: handCount }, (_, index) => ({
    slotIndex: index,
    item: sheet.hands[index] ?? null,
    emptyLabel: `Mão ${index + 1} vazia`,
  }));

  const backpackCount = Math.max(sheet.backpackCapacity, sheet.backpack.length);
  const backpackSlots: FormattedEquipmentSlot[] = Array.from(
    { length: backpackCount },
    (_, index) => ({
      slotIndex: index,
      item: sheet.backpack[index] ?? null,
      emptyLabel: `Espaço ${index + 1} livre`,
    }),
  );

  const pressureLevel = Math.max(0, sheet.pressureLevel);

  return {
    characterId: sheet.characterId,
    name: sheet.name,
    controllerId: sheet.controllerId,
    zoneId: sheet.zoneId,
    health: clampedHealth,
    maxHealth: sheet.maxHealth,
    healthText: `${clampedHealth}/${sheet.maxHealth}`,
    healthPercent,
    isHealthCritical: clampedHealth > 0 && clampedHealth <= 1,
    isDefeated: clampedHealth <= 0,
    actionsRemaining: sheet.actionsRemaining,
    actionsText: String(sheet.actionsRemaining),
    xp: sheet.xp,
    danger: DANGER_LEVEL_MAP[sheet.dangerLevel],
    pressureLevel,
    pressureLabel: pressureLevel === 0 ? "Estável (0)" : `Pressão ${pressureLevel}`,
    isActiveTurn: sheet.isActiveTurn,
    unlockedSkills: sheet.unlockedSkills,
    handSlots,
    armor: sheet.armor,
    backpackSlots,
    handSummary: `${sheet.hands.length}/${sheet.handCapacity}`,
    backpackSummary: `${sheet.backpack.length}/${sheet.backpackCapacity}`,
  };
}
