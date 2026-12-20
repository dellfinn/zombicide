import type { EquipmentAssetId } from '../assets/assetManifest.ts'
import { getEquipmentAsset } from '../assets/assetRegistry.ts'
import {
  resolveEquipmentLoadout,
  type EquipmentAttachmentConfig,
  type EquipmentAttachmentStance,
} from './attachmentConfig.ts'

export interface EquipmentLoadoutEntry {
  readonly itemId: string
  readonly assetId: EquipmentAssetId
  readonly config: EquipmentAttachmentConfig
}

/** A partida usa IDs de cartas. O estúdio também aceita IDs de modelos. */
export function resolveEquipmentLoadoutWithFallback(
  characterId: string,
  equippedItemIds: readonly string[] | undefined,
  stance: EquipmentAttachmentStance,
): readonly EquipmentLoadoutEntry[] {
  const models = (equippedItemIds ?? []).slice(0, 2).flatMap(itemId => {
    const asset = itemId && getEquipmentAsset(itemId)
    return asset ? [{ itemId, assetId: asset.id as EquipmentAssetId }] : []
  })
  return resolveEquipmentLoadout(characterId, models.map(m => m.assetId), stance)
    .filter(slot => slot.config.visibleWhenEquipped)
    .map(({ slotIndex, config }) => ({ ...models[slotIndex], config }))
}
