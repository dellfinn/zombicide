import {
  ChevronDown,
  ChevronUp,
  Flame,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Volume2,
  Wand2,
} from 'lucide-react'
import { formatCharacterSheet, selectSurvivorSheet } from './formatters'
import {
  getEquipmentCardStats,
  getSurvivorCardAsset,
} from './survivorCardAssets'
import styles from './CharacterSheetPanel.module.css'
import type { CharacterSheetPanelProps, DangerLevel, EquippedItemView } from './types'

const XP_TICKS = Array.from({ length: 44 }, (_, i) => i)
const WOUND_HOLES = [0, 1, 2, 3] as const

function dangerRank(level: DangerLevel): number {
  switch (level) {
    case 'blue':
      return 0
    case 'yellow':
      return 1
    case 'orange':
      return 2
    case 'red':
      return 3
  }
}

function getTickZoneClass(tick: number): string {
  if (tick <= 6) return styles.xpTickBlue
  if (tick <= 18) return styles.xpTickYellow
  if (tick <= 42) return styles.xpTickOrange
  return styles.xpTickRed
}

function renderItemIcon(category: EquippedItemView['category']) {
  switch (category) {
    case 'armor':
      return <Shield size={26} strokeWidth={1.7} aria-hidden="true" />
    case 'spell':
      return <Wand2 size={26} strokeWidth={1.7} aria-hidden="true" />
    case 'utility':
      return <Flame size={26} strokeWidth={1.7} aria-hidden="true" />
    case 'consumable':
      return <Sparkles size={26} strokeWidth={1.7} aria-hidden="true" />
    default:
      return <Swords size={26} strokeWidth={1.7} aria-hidden="true" />
  }
}

interface EquipmentCardProps {
  readonly item: EquippedItemView | null
  readonly emptyLabel: string
  readonly compact?: boolean
  readonly onClick?: () => void
}

function EquipmentCard({ item, emptyLabel, compact = false, onClick }: EquipmentCardProps) {
  if (!item) {
    return (
      <div className={compact ? `${styles.emptyBay} ${styles.emptyBayCompact}` : styles.emptyBay}>
        <span className={styles.emptyBayLabel}>{emptyLabel}</span>
      </div>
    )
  }

  const stats = getEquipmentCardStats(item)

  return (
    <button
      type="button"
      className={compact ? `${styles.equipCard} ${styles.equipCardCompact}` : styles.equipCard}
      onClick={onClick}
      title={`${item.name} (${stats.categoryLabel})`}
    >
      <div className={styles.equipHeader}>
        <span className={styles.equipRivet} aria-hidden="true" />
        <span className={styles.equipName}>{item.name}</span>
        <span className={styles.equipRivet} aria-hidden="true" />
      </div>

      <div className={styles.equipArt}>
        <div className={styles.equipIconMedallion}>{renderItemIcon(item.category)}</div>
        {stats.noisy ? (
          <span className={styles.noisyBadge} title="Arma barulhenta">
            <Volume2 size={10} aria-hidden="true" />
          </span>
        ) : null}
      </div>

      {stats.armorText ? (
        <div className={styles.equipBanner}>{stats.armorText}</div>
      ) : (
        <div className={styles.equipStatsRow} aria-label="Atributos da carta">
          <div className={styles.equipStatCell} title="Alcance">
            <span className={styles.equipStatVal}>{stats.range}</span>
          </div>
          <div className={styles.equipStatCell} title="Dados">
            <span className={styles.equipStatVal}>{stats.dice}</span>
          </div>
          <div className={styles.equipStatCell} title="Precisão">
            <span className={styles.equipStatVal}>{stats.accuracy}</span>
          </div>
          <div className={styles.equipStatCell} title="Dano">
            <span className={styles.equipStatVal}>{stats.damage}</span>
          </div>
        </div>
      )}
    </button>
  )
}

export function CharacterSheetPanel({
  sheets,
  selectedCharacterId,
  onSelectCharacter,
  isOpen = true,
  onToggleOpen,
  onSelectItem,
  className,
}: CharacterSheetPanelProps) {
  const activeSheet = selectSurvivorSheet(sheets, selectedCharacterId)
  const formatted = activeSheet ? formatCharacterSheet(activeSheet) : null
  const activeIndex = Math.max(
    0,
    sheets.findIndex(s => s.characterId === formatted?.characterId),
  )
  const cardAsset = formatted
    ? getSurvivorCardAsset(formatted.characterId, activeIndex)
    : null

  const pegStyle = cardAsset
    ? ({
        '--peg-color': cardAsset.pegColor,
        '--peg-glow': cardAsset.pegGlow,
      } as React.CSSProperties)
    : undefined

  if (!isOpen) {
    return (
      <div
        className={
          className ? `${styles.collapsedDock} ${className}` : styles.collapsedDock
        }
      >
        {sheets.map((sheet, idx) => {
          const asset = getSurvivorCardAsset(sheet.characterId, idx)
          const isSelected = sheet.characterId === formatted?.characterId
          return (
            <button
              key={sheet.characterId}
              type="button"
              className={
                isSelected
                  ? `${styles.switcherTab} ${styles.switcherTabActive}`
                  : styles.switcherTab
              }
              onClick={() => {
                onSelectCharacter(sheet.characterId)
                onToggleOpen?.(true)
              }}
            >
              {asset ? (
                <img
                  src={asset.portraitUrl}
                  alt=""
                  className={styles.tabAvatar}
                  style={{ borderColor: asset.pegColor }}
                />
              ) : null}
              <span>{sheet.name}</span>
              {sheet.isActiveTurn ? <span className={styles.turnDot} /> : null}
            </button>
          )
        })}
        <button
          type="button"
          className={styles.toggleBtn}
          onClick={() => onToggleOpen?.(true)}
          aria-expanded={false}
          aria-label="Abrir dashboard do sobrevivente"
        >
          <ChevronUp size={15} aria-hidden="true" />
          <span>Dashboard</span>
        </button>
      </div>
    )
  }

  const woundsTaken = formatted
    ? Math.max(0, Math.min(3, formatted.maxHealth - formatted.health))
    : 0
  const maxActionPegs = Math.max(3, formatted?.actionsRemaining ?? 3)
  const rank = formatted ? dangerRank(formatted.danger.level) : 0
  const clampedXp = formatted ? Math.max(0, Math.min(43, formatted.xp)) : 0
  const xpPercent = (clampedXp / 43) * 100

  const leftHandItem = formatted?.handSlots[0]?.item ?? null
  const rightHandItem = formatted?.handSlots[1]?.item ?? null
  const backpackItems = formatted?.backpackSlots ?? []

  return (
    <aside
      className={className ? `${styles.dockShell} ${className}` : styles.dockShell}
      aria-label="Dashboard do sobrevivente"
      style={pegStyle}
    >
      {/* Barra superior de troca de sobrevivente + recolher */}
      <div className={styles.switcherBar}>
        <div className={styles.switcherTabs} role="tablist" aria-label="Alternar sobrevivente">
          {sheets.map((sheet, idx) => {
            const asset = getSurvivorCardAsset(sheet.characterId, idx)
            const isSelected = sheet.characterId === formatted?.characterId
            return (
              <button
                key={sheet.characterId}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={
                  isSelected
                    ? `${styles.switcherTab} ${styles.switcherTabActive}`
                    : styles.switcherTab
                }
                onClick={() => onSelectCharacter(sheet.characterId)}
              >
                {asset ? (
                  <img
                    src={asset.portraitUrl}
                    alt=""
                    className={styles.tabAvatar}
                    style={{ borderColor: asset.pegColor }}
                  />
                ) : null}
                <span>{sheet.name}</span>
                {sheet.isActiveTurn ? (
                  <span className={styles.turnDot} title="Turno ativo" />
                ) : null}
              </button>
            )
          })}
        </div>

        {onToggleOpen ? (
          <button
            type="button"
            className={styles.toggleBtn}
            onClick={() => onToggleOpen(false)}
            aria-label="Recolher dashboard mantendo o mapa"
            title="Recolher dashboard"
          >
            <ChevronDown size={14} aria-hidden="true" />
            <span>Recolher</span>
          </button>
        ) : null}
      </div>

      {!formatted ? (
        <div className={styles.boardTray}>
          <div className={styles.emptyState}>
            Nenhum sobrevivente disponível para consulta.
          </div>
        </div>
      ) : (
        <div
          className={styles.boardTray}
          role="tabpanel"
          aria-label={`Dashboard de ${formatted.name}`}
        >
          {/* Faixa superior do molde plástico: Ferimentos (0-3) + Pinos de Ação + Status */}
          <div className={styles.topPegStrip}>
            <div className={styles.woundsBlock} aria-label={`Ferimentos: ${woundsTaken} de ${formatted.maxHealth}`}>
              <span className={styles.skullMedallion} title={`Vida: ${formatted.healthText}`}>
                <Skull size={13} aria-hidden="true" />
              </span>
              <div className={styles.woundHoles}>
                {WOUND_HOLES.map(hole => {
                  const hasPeg = hole === woundsTaken
                  return (
                    <div key={hole} className={styles.woundSlot}>
                      <span
                        className={hasPeg ? `${styles.pegHole} ${styles.pegActive}` : styles.pegHole}
                        title={
                          hole === 0
                            ? '0 ferimentos (Ileso)'
                            : hole === 3
                              ? '3 ferimentos (Derrotado)'
                              : `${hole} ferimento(s)`
                        }
                      />
                      <span className={styles.woundNum}>{hole}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className={styles.actionsBlock} aria-label={`Ações restantes: ${formatted.actionsRemaining}`}>
              <span className={styles.stripLabel}>Ações</span>
              <div className={styles.actionPegs}>
                {Array.from({ length: maxActionPegs }, (_, idx) => {
                  const active = idx < formatted.actionsRemaining
                  return (
                    <span
                      key={idx}
                      className={active ? `${styles.pegHole} ${styles.pegActive}` : styles.pegHole}
                    />
                  )
                })}
              </div>
              <span className={styles.stripValue}>{formatted.actionsRemaining}</span>
            </div>

            <div className={styles.zonePlate}>
              <span className={styles.zoneTag}>Zona {formatted.zoneId}</span>
              <span className={styles.turnTag}>
                {formatted.isActiveTurn ? 'Turno ativo' : 'Aguardando'}
              </span>
            </div>
          </div>

          {/* Bandeja física 3 colunas idêntica ao bp-dashboard.webp */}
          <div className={styles.trayGrid}>
            {/* Coluna Esquerda: Mão Esquerda */}
            <div className={styles.handColumn}>
              <span className={styles.bayCaption}>Mão Esquerda</span>
              <EquipmentCard
                item={leftHandItem}
                emptyLabel="Mão Esquerda"
                onClick={
                  leftHandItem
                    ? () => onSelectItem?.(formatted.characterId, leftHandItem)
                    : undefined
                }
              />
            </div>

            {/* Coluna Central: Pinos Esquerda + ID Card Oficial + Overlay Armadura + Pinos Direita */}
            <div className={styles.idCardCenter}>
              <div className={styles.skillPegRailLeft} aria-label="Pinos de habilidade (Azul, Amarelo, Laranja)">
                <span
                  className={rank >= 0 ? `${styles.skillHole} ${styles.pegActive}` : styles.skillHole}
                  title="Nível Azul"
                />
                <span
                  className={rank >= 1 ? `${styles.skillHole} ${styles.pegActive}` : styles.skillHole}
                  title="Nível Amarelo (7+ XP)"
                />
                <span
                  className={rank >= 2 ? `${styles.skillHole} ${styles.pegActive}` : styles.skillHole}
                  title="Nível Laranja (19+ XP)"
                />
                <span className={styles.skillHole} title="Opção 2 Laranja" />
              </div>

              <div className={styles.idCardFrame}>
                {cardAsset ? (
                  <img
                    src={cardAsset.idCardUrl}
                    alt={`ID Card oficial de ${formatted.name}`}
                    className={styles.idCardImg}
                    draggable={false}
                  />
                ) : (
                  <div className={styles.idCardFallback}>{formatted.name}</div>
                )}

                {/* Slot de Corpo / Armadura sobreposto exatamente no canto superior direito do ID Card */}
                {formatted.armor ? (
                  <div className={styles.bodyArmorOverlay}>
                    <EquipmentCard
                      item={formatted.armor}
                      emptyLabel="Corpo"
                      compact
                      onClick={() => onSelectItem?.(formatted.characterId, formatted.armor!)}
                    />
                  </div>
                ) : null}
              </div>

              <div className={styles.skillPegRailRight} aria-label="Pinos de habilidade (Vermelho)">
                <span
                  className={rank >= 3 ? `${styles.skillHole} ${styles.pegActive}` : styles.skillHole}
                  title="Nível Vermelho (43+ XP)"
                />
                <span className={styles.skillHole} title="Opção 2 Vermelho" />
                <span className={styles.skillHole} title="Opção 3 Vermelho" />
              </div>
            </div>

            {/* Coluna Direita: Mochila (leque superior) + Mão Direita (inferior) */}
            <div className={styles.rightColumn}>
              <div className={styles.backpackBay} aria-label="Mochila">
                <span className={styles.bayCaption}>
                  Mochila ({formatted.backpackSummary})
                </span>
                <div className={styles.backpackFan}>
                  {backpackItems.map(slot =>
                    slot.item ? (
                      <button
                        key={slot.item.instanceId}
                        type="button"
                        className={styles.backpackCardTab}
                        onClick={() => onSelectItem?.(formatted.characterId, slot.item!)}
                        title={slot.item.name}
                      >
                        <span className={styles.backpackCardTitle}>{slot.item.name}</span>
                      </button>
                    ) : (
                      <div
                        key={`bag-slot-${slot.slotIndex}`}
                        className={styles.backpackSlotEmpty}
                        title={slot.emptyLabel}
                      >
                        <span>Ranhura {slot.slotIndex + 1}</span>
                      </div>
                    ),
                  )}
                </div>
              </div>

              <div className={styles.rightHandBay}>
                <span className={styles.bayCaption}>Mão Direita</span>
                <EquipmentCard
                  item={rightHandItem}
                  emptyLabel="Mão Direita"
                  onClick={
                    rightHandItem
                      ? () => onSelectItem?.(formatted.characterId, rightHandItem)
                      : undefined
                  }
                />
              </div>
            </div>
          </div>

          {/* Base inteira: Régua oficial de Experiência 0–43 com chamas e seta deslizante */}
          <div
            className={styles.xpTrackSection}
            aria-label={`Experiência: ${formatted.xp} XP (${formatted.danger.label})`}
          >
            <div className={styles.xpGroove}>
              <div
                className={styles.xpSliderArrow}
                style={{ left: `calc(${xpPercent}% )` }}
                title={`${formatted.xp} XP · Nível ${formatted.danger.label}`}
              />
            </div>
            <div className={styles.xpRuler}>
              {XP_TICKS.map(tick => (
                <span
                  key={tick}
                  className={`${styles.xpTick} ${getTickZoneClass(tick)} ${
                    tick === clampedXp ? styles.xpTickCurrent : ''
                  }`}
                >
                  {tick}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
