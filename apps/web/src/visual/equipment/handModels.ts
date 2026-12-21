import type { EquipmentAssetId } from "../assets/assetManifest.ts";
import { getEquipmentAsset } from "../assets/assetRegistry.ts";
import {
  DEFAULT_EQUIPMENT_ATTACHMENTS,
  resolveEquipmentLoadout,
  type EquipmentAttachmentConfig,
  type EquipmentAttachmentStance,
} from "./attachmentConfig.ts";

export interface EquipmentLoadoutEntry {
  readonly itemId: string;
  readonly assetId: EquipmentAssetId;
  readonly config: EquipmentAttachmentConfig;
}

function isEquipmentAssetId(id: string): id is EquipmentAssetId {
  return Object.hasOwn(DEFAULT_EQUIPMENT_ATTACHMENTS, id);
}

/** A partida usa IDs de cartas. O estúdio também aceita IDs de modelos. */
export function resolveEquipmentLoadoutWithFallback(
  characterId: string,
  equippedItemIds: readonly string[] | undefined,
  stance: EquipmentAttachmentStance,
): readonly EquipmentLoadoutEntry[] {
  const models = (equippedItemIds ?? []).slice(0, 2).flatMap((itemId) => {
    const asset = itemId.length > 0 ? getEquipmentAsset(itemId) : undefined;
    return asset !== undefined && isEquipmentAssetId(asset.id)
      ? [{ itemId, assetId: asset.id }]
      : [];
  });
  const results: EquipmentLoadoutEntry[] = [];
  for (const slot of resolveEquipmentLoadout(
    characterId,
    models.map((m) => m.assetId),
    stance,
  )) {
    if (!slot.config.visibleWhenEquipped) continue;
    const model = models[slot.slotIndex];
    if (model !== undefined) {
      results.push({ itemId: model.itemId, assetId: model.assetId, config: slot.config });
    }
  }
  return results;
}
