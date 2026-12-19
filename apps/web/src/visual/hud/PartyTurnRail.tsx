import { useState } from 'react'
import { Skull, Sparkles } from '../icons'
import {
  ActionPips,
  DANGER_META,
  HealthPips,
  OrnatePopover,
  resolveDangerLevelFromXp,
} from '../ui'
import { getSurvivorCardAsset } from './survivorCardAssets'
import styles from './PartyTurnRail.module.css'
import type { PartyTurnRailProps } from './types'

const SKILL_TIER_COLORS = ['#60a5fa', '#facc15', '#fb923c', '#f87171'] as const

export function PartyTurnRail({
  sheets,
  selectedCharacterId,
  onSelectCharacter,
  className,
}: PartyTurnRailProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  if (sheets.length === 0) return null

  return (
    <nav
      className={className ? `${styles.rail} ${className}` : styles.rail}
      aria-label="Ordem de turno da companhia"
    >
      {sheets.map((sheet, idx) => {
        const asset = getSurvivorCardAsset(sheet.characterId, idx)
        const isSelected = sheet.characterId === selectedCharacterId
        const isDefeated = sheet.health <= 0
        const hasActed = !isDefeated && !sheet.isActiveTurn && sheet.actionsRemaining <= 0
        const dangerLevel = resolveDangerLevelFromXp(sheet.xp)
        const dangerMeta = DANGER_META[dangerLevel]
        const maxActions = Math.max(3, sheet.actionsRemaining, sheet.xp >= 7 ? 4 : 3)
        const isHovered = hoveredId === sheet.characterId

        const stateLabel = isDefeated
          ? 'Derrotado'
          : sheet.isActiveTurn
            ? `Turno ativo · ${sheet.actionsRemaining} PA`
            : hasActed
              ? 'Já agiu neste turno'
              : `Aguardando · ${sheet.actionsRemaining} PA`

        const cardClass = [
          styles.memberRow,
          sheet.isActiveTurn ? styles.activeTurn : '',
          isSelected ? styles.selected : '',
          hasActed ? styles.acted : '',
          isDefeated ? styles.defeated : '',
        ]
          .filter(Boolean)
          .join(' ')

        return (
          <div
            key={sheet.characterId}
            className={styles.memberAnchor}
            onMouseEnter={() => setHoveredId(sheet.characterId)}
            onMouseLeave={() => setHoveredId(prev => (prev === sheet.characterId ? null : prev))}
          >
            <button
              type="button"
              className={cardClass}
              onClick={() => onSelectCharacter(sheet.characterId)}
              onFocus={() => setHoveredId(sheet.characterId)}
              onBlur={() => setHoveredId(prev => (prev === sheet.characterId ? null : prev))}
              aria-pressed={isSelected}
              aria-label={`${sheet.name} — ${stateLabel}`}
              title={`${sheet.name} (${stateLabel})`}
            >
              <span className={styles.portraitFrame}>
                {asset ? (
                  <img
                    src={asset.portraitUrl}
                    alt={sheet.name}
                    className={styles.portraitImg}
                    draggable={false}
                  />
                ) : (
                  <span className={styles.portraitInitial}>
                    {sheet.name.slice(0, 1).toUpperCase()}
                  </span>
                )}

                <span className={styles.orderBadge} aria-hidden="true">
                  {idx + 1}
                </span>

                <span
                  className={styles.xpDiamond}
                  style={{ borderColor: dangerMeta.colorHex, color: dangerMeta.colorHex }}
                  aria-hidden="true"
                >
                  {isDefeated ? <Skull size={9} /> : sheet.xp}
                </span>
              </span>

              <span className={styles.memberInfo}>
                <span className={styles.memberName}>{sheet.name}</span>

                <span className={styles.pipsRow}>
                  <HealthPips current={sheet.health} max={sheet.maxHealth} />
                </span>

                <span className={styles.pipsRow}>
                  <ActionPips remaining={sheet.actionsRemaining} max={maxActions} />
                </span>

                <span className={styles.skillsStrip} aria-hidden="true">
                  {sheet.unlockedSkills.length > 0 ? (
                    sheet.unlockedSkills.slice(0, 4).map((skill, sIdx) => (
                      <span
                        key={skill.id}
                        className={styles.skillChip}
                        style={{
                          borderColor: SKILL_TIER_COLORS[Math.min(sIdx, 3)],
                          color: SKILL_TIER_COLORS[Math.min(sIdx, 3)],
                        }}
                      >
                        <Sparkles size={9} />
                      </span>
                    ))
                  ) : (
                    <span className={styles.skillChipMuted}>
                      <Sparkles size={9} />
                    </span>
                  )}
                </span>
              </span>
            </button>

            {isHovered ? (
              <div className={styles.skillsTooltip} role="tooltip">
                <OrnatePopover
                  title={`${sheet.name.toUpperCase()} — HABILIDADES`}
                  badge={`${dangerMeta.label} · ${sheet.xp} XP`}
                  variant="bronze"
                >
                  {sheet.unlockedSkills.length > 0 ? (
                    <ul className={styles.tooltipList}>
                      {sheet.unlockedSkills.map((skill, sIdx) => (
                        <li key={skill.id} className={styles.tooltipItem}>
                          <span
                            className={styles.tooltipDot}
                            style={{
                              backgroundColor: SKILL_TIER_COLORS[Math.min(sIdx, 3)],
                            }}
                            aria-hidden="true"
                          />
                          <span>
                            <strong className={styles.tooltipSkillName}>{skill.name}:</strong>{' '}
                            {skill.description}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={styles.tooltipEmpty}>
                      Nenhuma habilidade adicional desbloqueada ainda. Ganhe XP (7 / 19 / 43) para evoluir.
                    </p>
                  )}
                </OrnatePopover>
              </div>
            ) : null}
          </div>
        )
      })}
    </nav>
  )
}
