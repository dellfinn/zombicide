import { memo } from 'react'
import { Backpack } from '../../icons'
import type { DangerLevel } from '../../ui/uiKitHelpers'
import styles from '../ActionBar.module.css'
import type { ActivatableSkillView, HudActionKind } from '../types'
import type { TacticalActionSlotDescriptor } from './helpers'
import { TacticalActionIcon } from './icons'
import { SkillsSection } from './SkillsSection'

export interface TacticalActionsSectionProps {
  readonly xp: number
  readonly dangerLevel: DangerLevel
  readonly xpMarkerPercent: number
  readonly actionSlots: readonly TacticalActionSlotDescriptor[]
  readonly activatableSkills: readonly ActivatableSkillView[]
  readonly pendingAction: HudActionKind | null
  readonly activeMode: HudActionKind | null
  readonly isBackpackOpen: boolean
  readonly backpackUsed: number
  readonly backpackMax: number
  readonly onTriggerAction: (kind: HudActionKind | undefined, enabled: boolean | undefined) => void
  readonly onActivateSkill?: (skillId: string) => void
  readonly onToggleBackpack: () => void
}

export const TacticalActionsSection = memo(function TacticalActionsSection({
  xp,
  dangerLevel,
  xpMarkerPercent,
  actionSlots,
  activatableSkills,
  pendingAction,
  activeMode,
  isBackpackOpen,
  backpackUsed,
  backpackMax,
  onTriggerAction,
  onActivateSkill,
  onToggleBackpack,
}: TacticalActionsSectionProps) {
  return (
    <div className={styles.actionsSection}>
      {/* Integrated 4-Color Danger Track along the top bevel + Floating XP Shield */}
      <div
        className={styles.dangerTrackBevel}
        aria-label={`Experiência: ${xp} XP`}
      >
        <div
          className={styles.xpShieldAnchor}
          style={{ left: `${xpMarkerPercent}%` }}
        >
          <div className={styles.xpShieldTag}>
            <span>XP: {xp}</span>
          </div>
          <span className={styles.xpShieldPointer} aria-hidden="true" />
        </div>

        <div className={styles.dangerTrackSegments}>
          <span
            className={`${styles.dangerSeg} ${styles.segBlue} ${
              dangerLevel === 'blue' ? styles.dangerSegActive : ''
            }`}
          >
            AZUL 0–6
          </span>
          <span
            className={`${styles.dangerSeg} ${styles.segYellow} ${
              dangerLevel === 'yellow' ? styles.dangerSegActive : ''
            }`}
          >
            AMARELO 7–18
          </span>
          <span
            className={`${styles.dangerSeg} ${styles.segOrange} ${
              dangerLevel === 'orange' ? styles.dangerSegActive : ''
            }`}
          >
            LARANJA 19–42
          </span>
          <span
            className={`${styles.dangerSeg} ${styles.segRed} ${
              dangerLevel === 'red' ? styles.dangerSegActive : ''
            }`}
          >
            VERMELHO 43+
          </span>
        </div>
      </div>

      {/* Row of Sculpted Action Buttons with Labels Below Squares */}
      <div className={styles.actionsRow}>
        {actionSlots.map(slot => {
          const disabled = !slot.btn?.enabled || pendingAction !== null
          const isModeActive = slot.btn?.kind !== undefined && activeMode === slot.btn.kind
          return (
            <button
              key={slot.id}
              type="button"
              className={`${styles.actionBtn} ${slot.highlight && !disabled ? styles.actionBtnPrimary : ''} ${isModeActive ? styles.actionBtnActive : ''}`}
              disabled={disabled}
              aria-disabled={disabled}
              aria-pressed={isModeActive ? true : undefined}
              aria-keyshortcuts={slot.shortcut}
              title={`${slot.label} [${slot.shortcut}] — ${slot.btn?.disabledReason ?? 'Executar ação (1 PA)'}`}
              onClick={() => onTriggerAction(slot.btn?.kind, slot.btn?.enabled)}
            >
              <span className={styles.actionSquare}>
                <kbd className={styles.keyBadge} aria-hidden="true">
                  {slot.shortcut}
                </kbd>
                <span className={styles.actionIcon}>
                  <TacticalActionIcon id={slot.id} />
                </span>
              </span>
              <span className={styles.actionLabel}>{slot.label}</span>
            </button>
          )
        })}

        <SkillsSection
          activatableSkills={activatableSkills}
          pendingAction={pendingAction}
          onActivateSkill={onActivateSkill}
        />

        <button
          type="button"
          className={`${styles.actionBtn} ${isBackpackOpen ? styles.actionBtnActive : ''}`}
          aria-expanded={isBackpackOpen}
          aria-label={`Abrir mochila (${backpackUsed}/${backpackMax})`}
          title={`Mochila (${backpackUsed}/${backpackMax}) — clique para abrir e equipar itens`}
          onClick={onToggleBackpack}
        >
          <span className={styles.actionSquare}>
            <kbd className={styles.keyBadge} aria-hidden="true">
              I
            </kbd>
            <span className={styles.actionIcon}>
              <Backpack size={25} aria-hidden="true" />
            </span>
          </span>
          <span className={styles.actionLabel}>
            MOCHILA
            <span className={styles.actionSubLabel}>
              ({backpackUsed}/{backpackMax})
            </span>
          </span>
        </button>
      </div>
    </div>
  )
})
