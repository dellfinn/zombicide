import { useCallback, useMemo, useState } from 'react'
import {
  EQUIPMENT_STANCE_LABELS,
  resolveEquipmentStanceWithFallback,
  type EquipmentStance,
} from '../../survivors/GltfSurvivorModel'
import type { StudioModelEntry } from '../studioCatalog'
import { formatActiveStanceLabel } from './studioStateHelpers'

export interface LoadoutPresetSpec {
  readonly rightHandItem: string
  readonly leftHandItem: string
}

export interface UseStudioLoadoutResult {
  readonly rightHandItem: string
  readonly leftHandItem: string
  readonly setRightHandItem: (itemId: string) => void
  readonly setLeftHandItem: (itemId: string) => void
  readonly equippedItemIds: readonly string[]
  readonly activeStance: EquipmentStance
  readonly activeStanceLabel: string
  readonly applyPreset: (preset: LoadoutPresetSpec) => void
  readonly clearLoadout: () => void
  readonly resetForModel: (model: StudioModelEntry) => void
}

export function useStudioLoadout(selectedModel: StudioModelEntry): UseStudioLoadoutResult {
  const [rightHandItem, setRightHandItem] = useState<string>(
    () => selectedModel.defaultEquipmentIds[0] ?? '',
  )
  const [leftHandItem, setLeftHandItem] = useState<string>(
    () => selectedModel.defaultEquipmentIds[1] ?? '',
  )

  const equippedItemIds = useMemo(
    () => [rightHandItem, leftHandItem].filter(Boolean),
    [rightHandItem, leftHandItem],
  )

  const activeStance = useMemo<EquipmentStance>(
    () =>
      selectedModel.kind === 'hero'
        ? resolveEquipmentStanceWithFallback(equippedItemIds)
        : 'unarmed',
    [selectedModel.kind, equippedItemIds],
  )

  const activeStanceLabel = useMemo(
    () => formatActiveStanceLabel(EQUIPMENT_STANCE_LABELS[activeStance], activeStance),
    [activeStance],
  )

  const applyPreset = useCallback((preset: LoadoutPresetSpec) => {
    setRightHandItem(preset.rightHandItem)
    setLeftHandItem(preset.leftHandItem)
  }, [])

  const clearLoadout = useCallback(() => {
    setRightHandItem('')
    setLeftHandItem('')
  }, [])

  const resetForModel = useCallback((model: StudioModelEntry) => {
    setRightHandItem(model.defaultEquipmentIds[0] ?? '')
    setLeftHandItem(model.defaultEquipmentIds[1] ?? '')
  }, [])

  return {
    rightHandItem,
    leftHandItem,
    setRightHandItem,
    setLeftHandItem,
    equippedItemIds,
    activeStance,
    activeStanceLabel,
    applyPreset,
    clearLoadout,
    resetForModel,
  }
}
