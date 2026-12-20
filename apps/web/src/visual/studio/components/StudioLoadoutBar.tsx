import { memo, type ReactNode } from 'react'
import { Play } from '../../icons'
import type { EquipmentStance } from '../../survivors/GltfSurvivorModel'
import { isLoadoutPresetActive } from '../hooks/studioStateHelpers'
import { STUDIO_EQUIPMENT_GROUPS, type StudioLoadoutPreset } from '../studioCatalog'
import styles from '../DebugStudio.module.css'

export interface StudioLoadoutBarProps {
  readonly presets: readonly StudioLoadoutPreset[]
  readonly rightHandItem: string
  readonly leftHandItem: string
  readonly activeStance: EquipmentStance
  readonly weaponTestClip: string
  readonly canTestWeaponAnimation: boolean
  readonly stanceBadge: ReactNode
  readonly onApplyPreset: (preset: StudioLoadoutPreset) => void
  readonly onTestWeaponAnimation: () => void
  readonly onChangeRightHand: (itemId: string) => void
  readonly onChangeLeftHand: (itemId: string) => void
  readonly onClear: () => void
}

export const StudioLoadoutBar = memo(function StudioLoadoutBar({
  presets,
  rightHandItem,
  leftHandItem,
  activeStance,
  weaponTestClip,
  canTestWeaponAnimation,
  stanceBadge,
  onApplyPreset,
  onTestWeaponAnimation,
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

      <button
        type="button"
        className={`${styles.ctrlBtn} ${styles.ctrlBtnPrimary}`}
        data-testid="btn-test-weapon-animation"
        disabled={!canTestWeaponAnimation}
        onClick={onTestWeaponAnimation}
        title={`Executa o clipe ${weaponTestClip} para a postura ${activeStance}`}
      >
        <Play size={12} aria-hidden="true" />
        Testar Animação da Arma ({weaponTestClip})
      </button>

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
            data-testid="select-right-hand"
            value={rightHandItem}
            onChange={(e) => onChangeRightHand(e.target.value)}
          >
            <option value="">— Sem equipamento —</option>
            {STUDIO_EQUIPMENT_GROUPS.map((group) => (
              <optgroup key={group.id} label={group.label}>
                {group.options.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.label} ({eq.id})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <label className={styles.fieldLabel}>
          Mão Esquerda (Slot 2)
          <select
            className={styles.selectInput}
            data-testid="select-left-hand"
            value={leftHandItem}
            onChange={(e) => onChangeLeftHand(e.target.value)}
          >
            <option value="">— Sem equipamento —</option>
            {STUDIO_EQUIPMENT_GROUPS.map((group) => (
              <optgroup key={group.id} label={group.label}>
                {group.options.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.label} ({eq.id})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
    </div>
  )
})
