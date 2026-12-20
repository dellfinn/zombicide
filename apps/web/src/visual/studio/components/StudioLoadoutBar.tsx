import { memo, type ReactNode } from 'react'
import type { StudioLoadoutPreset } from '../DebugStudio'
import { isLoadoutPresetActive } from '../hooks/studioStateHelpers'
import { STUDIO_EQUIPMENT_OPTIONS } from '../studioCatalog'
import styles from '../DebugStudio.module.css'

export interface StudioLoadoutBarProps {
  readonly presets: readonly StudioLoadoutPreset[]
  readonly rightHandItem: string
  readonly leftHandItem: string
  readonly stanceBadge: ReactNode
  readonly onApplyPreset: (preset: StudioLoadoutPreset) => void
  readonly onChangeRightHand: (itemId: string) => void
  readonly onChangeLeftHand: (itemId: string) => void
  readonly onClear: () => void
}

export const StudioLoadoutBar = memo(function StudioLoadoutBar({
  presets,
  rightHandItem,
  leftHandItem,
  stanceBadge,
  onApplyPreset,
  onChangeRightHand,
  onChangeLeftHand,
  onClear,
}: StudioLoadoutBarProps) {
  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Equipamentos (Ossos)</h3>
        <button type="button" className={styles.pillBtn} onClick={onClear}>
          Limpar
        </button>
      </div>

      {stanceBadge}

      <div className={styles.toggleGrid} role="group" aria-label="Presets rápidos de equipamento">
        {presets.map((preset) => {
          const isActivePreset = isLoadoutPresetActive(preset, rightHandItem, leftHandItem)
          return (
            <button
              key={preset.id}
              type="button"
              className={`${styles.ctrlBtn} ${isActivePreset ? styles.ctrlBtnActive : ''}`}
              aria-pressed={isActivePreset}
              data-testid={`preset-${preset.id}`}
              onClick={() => onApplyPreset(preset)}
            >
              {preset.label}
            </button>
          )
        })}
      </div>

      <div className={styles.equipGrid}>
        <label className={styles.fieldLabel}>
          Mão Direita (Slot 1)
          <select
            className={styles.selectInput}
            value={rightHandItem}
            onChange={(e) => onChangeRightHand(e.target.value)}
          >
            <option value="">— Sem equipamento —</option>
            {STUDIO_EQUIPMENT_OPTIONS.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.label} ({eq.id})
              </option>
            ))}
          </select>
        </label>

        <label className={styles.fieldLabel}>
          Mão Esquerda (Slot 2)
          <select
            className={styles.selectInput}
            value={leftHandItem}
            onChange={(e) => onChangeLeftHand(e.target.value)}
          >
            <option value="">— Sem equipamento —</option>
            {STUDIO_EQUIPMENT_OPTIONS.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.label} ({eq.id})
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  )
})
