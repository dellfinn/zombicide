import {
  Backpack,
  ChevronRight,
  Flame,
  Heart,
  Shield,
  Sparkles,
  Swords,
  User,
  X,
  Zap,
} from 'lucide-react'
import { formatCharacterSheet, selectSurvivorSheet } from './formatters'
import styles from './CharacterSheetPanel.module.css'
import type { CharacterSheetPanelProps, DangerLevel } from './types'

function getDangerClassName(level: DangerLevel): string {
  switch (level) {
    case 'blue':
      return styles.dangerBlue
    case 'yellow':
      return styles.dangerYellow
    case 'orange':
      return styles.dangerOrange
    case 'red':
      return styles.dangerRed
  }
}

export function CharacterSheetPanel({
  sheets,
  selectedCharacterId,
  onSelectCharacter,
  isOpen = true,
  onToggleOpen,
  onSelectItem,
  className,
  referenceNote,
}: CharacterSheetPanelProps) {
  const activeSheet = selectSurvivorSheet(sheets, selectedCharacterId)
  const formatted = activeSheet ? formatCharacterSheet(activeSheet) : null

  if (!isOpen) {
    return (
      <button
        type="button"
        className={
          className
            ? `${styles.collapsedTrigger} ${className}`
            : styles.collapsedTrigger
        }
        onClick={() => onToggleOpen?.(true)}
        aria-expanded={false}
        aria-label="Abrir ficha do sobrevivente"
      >
        <User size={16} color="#e6be79" aria-hidden="true" />
        <span>{formatted ? `Ficha · ${formatted.name}` : 'Abrir ficha'}</span>
        <ChevronRight size={15} aria-hidden="true" />
      </button>
    )
  }

  return (
    <aside
      className={className ? `${styles.shell} ${className}` : styles.shell}
      aria-label="Ficha do sobrevivente"
    >
      <div className={styles.topBar}>
        <span className={styles.kicker}>Companhia &amp; Ficha</span>
        {onToggleOpen ? (
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => onToggleOpen(false)}
            aria-label="Recolher ficha mantendo o mapa"
            title="Recolher ficha"
          >
            <X size={15} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {sheets.length > 0 ? (
        <div
          className={styles.switcher}
          role="tablist"
          aria-label="Alternar sobrevivente"
        >
          {sheets.map(sheet => {
            const isSelected = sheet.characterId === formatted?.characterId
            return (
              <button
                key={sheet.characterId}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={
                  isSelected
                    ? `${styles.tabButton} ${styles.tabActive}`
                    : styles.tabButton
                }
                onClick={() => onSelectCharacter(sheet.characterId)}
              >
                <span className={styles.tabName}>{sheet.name}</span>
                {sheet.isActiveTurn ? (
                  <span
                    className={styles.turnDot}
                    title="Turno ativo"
                    aria-label="Turno ativo"
                  />
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}

      {!formatted ? (
        <div className={styles.emptyState}>
          Nenhum sobrevivente disponível para consulta.
        </div>
      ) : (
        <div className={styles.content} role="tabpanel" aria-label={`Ficha de ${formatted.name}`}>
          <div className={styles.heroHeader}>
            <div className={styles.heroMeta}>
              <h2 className={styles.heroName}>{formatted.name}</h2>
              <p className={styles.heroSub}>
                Zona {formatted.zoneId} ·{' '}
                {formatted.isActiveTurn ? 'Turno ativo' : 'Aguardando turno'}
              </p>
            </div>
            <span
              className={`${styles.dangerBadge} ${getDangerClassName(formatted.danger.level)}`}
              aria-label={`Nível de perigo ${formatted.danger.label}`}
            >
              {formatted.danger.label}
            </span>
          </div>

          {referenceNote && <div className={styles.skillDesc}>{referenceNote}</div>}
          <div className={styles.statsGrid}>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>
                <Heart size={13} color="#e67c66" aria-hidden="true" />
                Vida
              </span>
              <span
                className={
                  formatted.isHealthCritical || formatted.isDefeated
                    ? `${styles.statValue} ${styles.healthCritical}`
                    : styles.statValue
                }
              >
                {formatted.healthText}
              </span>
              <div className={styles.healthTrack} aria-hidden="true">
                <div
                  className={styles.healthFill}
                  style={{ width: `${formatted.healthPercent}%` }}
                />
              </div>
            </div>

            <div className={styles.statCard}>
              <span className={styles.statLabel}>
                <Zap size={13} color="#e6be79" aria-hidden="true" />
                Ações
              </span>
              <span className={styles.statValue}>{formatted.actionsText}</span>
            </div>

            <div className={styles.statCard}>
              <span className={styles.statLabel}>
                <Sparkles size={13} color="#e6be79" aria-hidden="true" />
                Experiência
              </span>
              <span className={styles.statValue}>{formatted.xp} XP</span>
            </div>

            <div className={styles.statCard}>
              <span className={styles.statLabel}>
                <Flame size={13} color="#eb9657" aria-hidden="true" />
                Pressão
              </span>
              <span className={styles.statValue}>{formatted.pressureLabel}</span>
            </div>
          </div>

          <section className={styles.section} aria-label="Equipamento nas mãos">
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>
                <Swords size={12} aria-hidden="true" /> Mãos
              </h3>
              <span className={styles.sectionCount}>{formatted.handSummary}</span>
            </div>
            <div className={styles.slotList}>
              {formatted.handSlots.map(slot =>
                slot.item ? (
                  <button
                    key={slot.item.instanceId}
                    type="button"
                    className={styles.slotButton}
                    onClick={() =>
                      onSelectItem?.(formatted.characterId, slot.item!)
                    }
                  >
                    <span className={styles.itemName}>{slot.item.name}</span>
                    <span className={styles.itemCategory}>
                      {slot.item.category}
                    </span>
                  </button>
                ) : (
                  <div
                    key={`hand-empty-${slot.slotIndex}`}
                    className={styles.slotEmpty}
                  >
                    {slot.emptyLabel}
                  </div>
                ),
              )}
            </div>
          </section>

          <section className={styles.section} aria-label="Armadura equipada">
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>
                <Shield size={12} aria-hidden="true" /> Armadura
              </h3>
            </div>
            <div className={styles.slotList}>
              {formatted.armor ? (
                <button
                  type="button"
                  className={`${styles.slotButton} ${styles.armorSlot}`}
                  onClick={() =>
                    onSelectItem?.(formatted.characterId, formatted.armor!)
                  }
                >
                  <span className={styles.itemName}>{formatted.armor.name}</span>
                  <span className={styles.itemCategory}>
                    {formatted.armor.category}
                  </span>
                </button>
              ) : (
                <div className={`${styles.slotEmpty} ${styles.armorSlot}`}>
                  Sem armadura equipada
                </div>
              )}
            </div>
          </section>

          <section className={styles.section} aria-label="Mochila">
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>
                <Backpack size={12} aria-hidden="true" /> Mochila
              </h3>
              <span className={styles.sectionCount}>
                {formatted.backpackSummary}
              </span>
            </div>
            <div className={styles.slotList}>
              {formatted.backpackSlots.map(slot =>
                slot.item ? (
                  <button
                    key={slot.item.instanceId}
                    type="button"
                    className={styles.slotButton}
                    onClick={() =>
                      onSelectItem?.(formatted.characterId, slot.item!)
                    }
                  >
                    <span className={styles.itemName}>{slot.item.name}</span>
                    <span className={styles.itemCategory}>
                      {slot.item.category}
                    </span>
                  </button>
                ) : (
                  <div
                    key={`bag-empty-${slot.slotIndex}`}
                    className={styles.slotEmpty}
                  >
                    {slot.emptyLabel}
                  </div>
                ),
              )}
            </div>
          </section>

          <section className={styles.section} aria-label="Habilidades desbloqueadas">
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>Habilidades</h3>
              <span className={styles.sectionCount}>
                {formatted.unlockedSkills.length}
              </span>
            </div>
            {formatted.unlockedSkills.length === 0 ? (
              <div className={styles.slotEmpty}>
                Nenhuma habilidade desbloqueada neste nível.
              </div>
            ) : (
              <ul className={styles.skillList}>
                {formatted.unlockedSkills.map(skill => (
                  <li key={skill.id} className={styles.skillItem}>
                    <span className={styles.skillName}>{skill.name}</span>
                    <p className={styles.skillDesc}>{skill.description}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </aside>
  )
}
