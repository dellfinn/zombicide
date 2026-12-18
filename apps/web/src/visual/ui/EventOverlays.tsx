import { AlertTriangle, Backpack, Dices, Flame, Shield, Skull, Sparkles, Swords, Trash2 } from '../icons'
import { OrnateButton } from './OrnateButton'
import { OrnateFrame } from './OrnateFrame'
import {
  DANGER_META,
  classifyRollOutcomes,
  type DangerLevel,
} from './uiKitHelpers'
import styles from './uiKit.module.css'

/* ---------- 1 & 2. Spawn Normal e Double Spawn (x2 / x4) ---------- */

export interface SpawnCardData {
  readonly cardCode: string
  readonly rows: Readonly<Record<DangerLevel, string>>
}

export interface SpawnCardOverlayProps {
  readonly activeLevel: DangerLevel
  readonly zoneLabel: string
  readonly cards: readonly SpawnCardData[]
  readonly multiplier?: 1 | 2 | 4
  readonly onContinue?: () => void
}

const LEVELS_ORDER: readonly DangerLevel[] = ['blue', 'yellow', 'orange', 'red']

export function SpawnCardOverlay({
  activeLevel,
  zoneLabel,
  cards,
  multiplier = 1,
  onContinue,
}: SpawnCardOverlayProps) {
  const isDouble = multiplier > 1
  return (
    <div className={styles.overlayStage} role="status" aria-live="polite">
      {isDouble ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className={styles.multiplierSeal}>×{multiplier}</span>
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontFamily: 'Georgia, serif', fontWeight: 800, color: '#fde047', fontSize: '0.96rem' }}>
              DOUBLE SPAWN ATIVADO
            </div>
            <div style={{ fontSize: '0.76rem', color: '#e9d8ba' }}>
              Nenhum zumbi na zona anterior · {multiplier} cartas em <strong>{zoneLabel}</strong>
            </div>
          </div>
        </div>
      ) : null}

      <div className={isDouble ? styles.fanCards : undefined}>
        {cards.map((card, idx) => (
          <OrnateFrame
            key={card.cardCode}
            variant={isDouble ? 'crimson' : 'bronze'}
            padding="md"
            glow={!isDouble}
            className={`${styles.cardFlipIn} ${
              isDouble ? (idx === 0 ? styles.fanLeft : styles.fanRight) : ''
            }`}
            style={{ width: 252, animationDelay: `${idx * 110}ms` }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontFamily: 'Georgia, serif', fontWeight: 700, color: '#f5d996', fontSize: '0.88rem' }}>
                Carta de Zumbi {card.cardCode}
              </span>
              <Skull size={15} color="#f87171" aria-hidden="true" />
            </div>
            <div style={{ fontSize: '0.7rem', color: '#b6a68d', marginTop: 2 }}>
              Portal: {zoneLabel}
            </div>

            <div className={styles.spawnRows}>
              {LEVELS_ORDER.map(level => {
                const isActive = level === activeLevel
                const meta = DANGER_META[level]
                return (
                  <div
                    key={level}
                    className={isActive ? `${styles.spawnRow} ${styles.spawnRowActive}` : styles.spawnRow}
                    style={{ background: meta.colorHex }}
                  >
                    <span>{meta.label}</span>
                    <span>{card.rows[level]}</span>
                  </div>
                )
              })}
            </div>
          </OrnateFrame>
        ))}
      </div>

      {onContinue ? (
        <OrnateButton variant="primary" size="sm" onClick={onContinue}>
          Resolver Spawn
        </OrnateButton>
      ) : null}
    </div>
  )
}

/* ---------- 3. Ativação Extra ---------- */

export interface ExtraActivationBannerProps {
  readonly zombieTypeLabel: string
  readonly reason?: string
  readonly onDismiss?: () => void
}

export function ExtraActivationBanner({
  zombieTypeLabel,
  reason = 'Todos os zumbis deste tipo ativam imediatamente mais uma vez.',
  onDismiss,
}: ExtraActivationBannerProps) {
  return (
    <div className={styles.overlayStage} role="alert">
      <OrnateFrame variant="crimson" padding="md" className={styles.aaahhShake} style={{ width: 'min(100%, 460px)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <AlertTriangle size={28} color="#fca5a5" aria-hidden="true" />
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: 'Georgia, serif', fontWeight: 800, color: '#fecaca', fontSize: '1rem', letterSpacing: '0.05em' }}>
              ATIVAÇÃO EXTRA — {zombieTypeLabel.toUpperCase()}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#f5d0d0', marginTop: 3 }}>{reason}</div>
          </div>
          {onDismiss ? (
            <OrnateButton variant="danger" size="sm" onClick={onDismiss}>
              OK
            </OrnateButton>
          ) : null}
        </div>
      </OrnateFrame>
    </div>
  )
}

/* ---------- 4. Aparição do Necromante ---------- */

export interface NecromancerSpawnOverlayProps {
  readonly zoneLabel: string
  readonly bonusEscortText: string
  readonly activeNecromancersCount?: number
  readonly onConfirm?: () => void
}

export function NecromancerSpawnOverlay({
  zoneLabel,
  bonusEscortText,
  activeNecromancersCount = 1,
  onConfirm,
}: NecromancerSpawnOverlayProps) {
  return (
    <div className={styles.overlayStage} role="alert">
      <div className={styles.fanCards}>
        <OrnateFrame variant="arcane" padding="md" className={`${styles.cardFlipIn} ${styles.fanLeft}`} style={{ width: 256 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#e9d5ff' }}>
            <Sparkles size={18} color="#6ee7b7" aria-hidden="true" />
            <span style={{ fontFamily: 'Georgia, serif', fontWeight: 800, fontSize: '0.95rem' }}>
              NECROMANTE SURGIU!
            </span>
          </div>
          <p style={{ margin: '8px 0 6px', fontSize: '0.78rem', color: '#d8b4fe', lineHeight: 1.45 }}>
            Um novo <strong>Portal de Necromante</strong> foi aberto em <strong>{zoneLabel}</strong>.
            {activeNecromancersCount > 1 ? ' Necromantes já na mesa ganham ativação extra!' : ''}
          </p>
          <div style={{ fontSize: '0.72rem', color: '#6ee7b7', fontWeight: 700 }}>
            Elimine-o antes que fuja para remover 1 Zona de Spawn.
          </div>
        </OrnateFrame>

        <OrnateFrame
          variant="arcane"
          padding="md"
          className={`${styles.cardFlipIn} ${styles.fanRight}`}
          style={{ width: 210, animationDelay: '140ms' }}
        >
          <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#6ee7b7', fontWeight: 800 }}>
            +1 Spawn Bônus
          </div>
          <div style={{ fontFamily: 'Georgia, serif', fontWeight: 700, color: '#f3e8ff', fontSize: '0.92rem', marginTop: 6 }}>
            {bonusEscortText}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#c4b5fd', marginTop: 4 }}>
            Entram imediatamente na escolta do Necromante.
          </div>
        </OrnateFrame>
      </div>

      {onConfirm ? (
        <OrnateButton variant="arcane" size="sm" onClick={onConfirm}>
          Confirmar Aparição
        </OrnateButton>
      ) : null}
    </div>
  )
}

/* ---------- 5 & 7. Busca de Equipamento + Armadilha Aaahh!! ---------- */

export interface SearchRevealOverlayProps {
  readonly itemName: string
  readonly categoryLabel: string
  readonly isTrapAaahh?: boolean
  readonly stats?: {
    readonly range: string
    readonly dice: string
    readonly accuracy: string
    readonly damage: string
  }
  readonly description?: string
  readonly onEquipHand?: () => void
  readonly onStoreBackpack?: () => void
  readonly onDiscard?: () => void
}

export function SearchRevealOverlay({
  itemName,
  categoryLabel,
  isTrapAaahh = false,
  stats,
  description,
  onEquipHand,
  onStoreBackpack,
  onDiscard,
}: SearchRevealOverlayProps) {
  if (isTrapAaahh) {
    return (
      <div className={styles.overlayStage} role="alert">
        <OrnateFrame variant="crimson" padding="lg" className={styles.aaahhShake} style={{ width: 296, textAlign: 'center' }}>
          <Skull size={34} color="#fca5a5" aria-hidden="true" />
          <div style={{ fontFamily: 'Georgia, serif', fontSize: '1.45rem', fontWeight: 900, color: '#fecaca', marginTop: 6 }}>
            AAAHH!!
          </div>
          <div style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.1em', color: '#fca5a5', textTransform: 'uppercase', marginTop: 4 }}>
            Emboscada na Busca
          </div>
          <p style={{ margin: '10px 0 14px', fontSize: '0.8rem', color: '#fde2e2', lineHeight: 1.45 }}>
            Um <strong>Walker</strong> salta das sombras e entra imediatamente na zona do sobrevivente!
          </p>
          {onDiscard ? (
            <OrnateButton variant="danger" size="md" onClick={onDiscard}>
              Entendi (+1 Walker)
            </OrnateButton>
          ) : null}
        </OrnateFrame>
      </div>
    )
  }

  return (
    <div className={styles.overlayStage} role="dialog" aria-label={`Carta encontrada: ${itemName}`}>
      <OrnateFrame variant="parchment" padding="lg" glow className={styles.cardFlipIn} style={{ width: 300, textAlign: 'center' }}>
        <div style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#d6a853' }}>
          {categoryLabel}
        </div>
        <div style={{ fontFamily: 'Georgia, serif', fontSize: '1.22rem', fontWeight: 800, color: '#fff3d1', marginTop: 4 }}>
          {itemName}
        </div>
        {description ? (
          <p style={{ margin: '8px 0 0', fontSize: '0.76rem', color: '#d5c5a8', lineHeight: 1.4 }}>
            {description}
          </p>
        ) : null}
        {stats ? (
          <div className={styles.statGrid}>
            <div className={styles.statCell}>
              <span className={styles.statLabel}>Alc.</span>
              <span>{stats.range}</span>
            </div>
            <div className={styles.statCell}>
              <span className={styles.statLabel}>Dados</span>
              <span>{stats.dice}</span>
            </div>
            <div className={styles.statCell}>
              <span className={styles.statLabel}>Prec.</span>
              <span>{stats.accuracy}</span>
            </div>
            <div className={styles.statCell}>
              <span className={styles.statLabel}>Dano</span>
              <span>{stats.damage}</span>
            </div>
          </div>
        ) : null}
      </OrnateFrame>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        {onEquipHand ? (
          <OrnateButton variant="primary" size="sm" icon={<Swords size={14} />} onClick={onEquipHand}>
            Equipar Mão
          </OrnateButton>
        ) : null}
        {onStoreBackpack ? (
          <OrnateButton variant="default" size="sm" icon={<Backpack size={14} />} onClick={onStoreBackpack}>
            Guardar na Mochila
          </OrnateButton>
        ) : null}
        {onDiscard ? (
          <OrnateButton variant="ghost" size="sm" icon={<Trash2 size={14} />} onClick={onDiscard}>
            Descartar
          </OrnateButton>
        ) : null}
      </div>
    </div>
  )
}

/* ---------- 6. Rolagem de Dados em Combate ---------- */

export interface CombatDiceOverlayProps {
  readonly attackerName: string
  readonly weaponName: string
  readonly accuracy: number
  readonly rolls: readonly number[]
  readonly xpGained?: number
  readonly onClose?: () => void
}

export function CombatDiceOverlay({
  attackerName,
  weaponName,
  accuracy,
  rolls,
  xpGained = 0,
  onClose,
}: CombatDiceOverlayProps) {
  const outcomes = classifyRollOutcomes(rolls, accuracy)
  const hits = outcomes.filter(o => o.success).length

  return (
    <div className={styles.overlayStage} role="status" aria-live="polite">
      <OrnateFrame variant="bronze" padding="md" glow style={{ minWidth: 320, textAlign: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#d6a853' }}>
          <Dices size={14} aria-hidden="true" />
          <span>
            {attackerName} · {weaponName} ({accuracy}+)
          </span>
        </div>

        <div className={styles.diceRow}>
          {outcomes.map((die, idx) => (
            <div key={idx} className={styles.dieCell} style={{ animationDelay: `${idx * 95}ms` }}>
              <span className={die.success ? `${styles.dieFace} ${styles.dieHit}` : `${styles.dieFace} ${styles.dieMiss}`}>
                {die.value}
              </span>
              <span className={die.success ? `${styles.dieTag} ${styles.dieTagHit}` : `${styles.dieTag} ${styles.dieTagMiss}`}>
                {die.success ? 'Acerto' : 'Erro'}
              </span>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 8, fontSize: '0.8rem', fontWeight: 700, color: '#f5d996', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <span>
            {hits} acerto{hits === 1 ? '' : 's'}
          </span>
          {xpGained > 0 ? (
            <span style={{ color: '#fde047' }}>
              <Flame size={12} style={{ verticalAlign: 'middle', marginRight: 3 }} />+{xpGained} XP
            </span>
          ) : null}
          {onClose ? (
            <OrnateButton variant="ghost" size="sm" onClick={onClose}>
              Fechar
            </OrnateButton>
          ) : null}
        </div>
      </OrnateFrame>
    </div>
  )
}

/* ---------- 8. Rolagem de Armadura / Rerrolar com Escudo ---------- */

export interface ArmorRollOverlayProps {
  readonly survivorName: string
  readonly armorTarget: number
  readonly rolls: readonly number[]
  readonly canRerollWithShield?: boolean
  readonly onRerollShield?: () => void
  readonly onAccept?: () => void
}

export function ArmorRollOverlay({
  survivorName,
  armorTarget,
  rolls,
  canRerollWithShield = false,
  onRerollShield,
  onAccept,
}: ArmorRollOverlayProps) {
  const outcomes = classifyRollOutcomes(rolls, armorTarget)
  const wounds = outcomes.filter(o => !o.success).length

  return (
    <div className={styles.overlayStage} role="dialog" aria-label={`Rolagem de armadura de ${survivorName}`}>
      <OrnateFrame variant="bronze" padding="md" glow style={{ minWidth: 340, textAlign: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#bae6fd' }}>
          <Shield size={15} aria-hidden="true" />
          <span>
            Ataque Zumbi · Armadura de {survivorName} ({armorTarget}+)
          </span>
        </div>

        <div className={styles.diceRow}>
          {outcomes.map((die, idx) => (
            <div key={idx} className={styles.dieCell} style={{ animationDelay: `${idx * 100}ms` }}>
              <span className={die.success ? `${styles.dieFace} ${styles.dieBlocked}` : `${styles.dieFace} ${styles.dieWound}`}>
                {die.value}
              </span>
              <span className={die.success ? `${styles.dieTag} ${styles.dieTagBlocked}` : `${styles.dieTag} ${styles.dieTagWound}`}>
                {die.success ? 'Bloqueado' : '1 Ferimento'}
              </span>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 10, flexWrap: 'wrap' }}>
          {canRerollWithShield && onRerollShield ? (
            <OrnateButton variant="shield" size="sm" icon={<Shield size={14} />} onClick={onRerollShield}>
              Rerrolar com Escudo (1x)
            </OrnateButton>
          ) : null}
          {onAccept ? (
            <OrnateButton variant={wounds > 0 ? 'danger' : 'primary'} size="sm" onClick={onAccept}>
              {wounds > 0 ? `Aceitar (${wounds} ferimento${wounds > 1 ? 's' : ''})` : 'Sem ferimentos!'}
            </OrnateButton>
          ) : null}
        </div>
      </OrnateFrame>
    </div>
  )
}
