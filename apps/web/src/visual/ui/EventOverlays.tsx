import {
  Backpack,
  Dices,
  Flame,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Target,
  Trash2,
  X,
} from '../icons'
import { OrnateButton } from './OrnateButton'
import { OrnateFrame } from './OrnateFrame'
import {
  DANGER_META,
  classifyRollOutcomes,
  type DangerLevel,
} from './uiKitHelpers'
import { resolveEquipmentCardArt } from '../hud/equipmentCardCatalog'
import aaahhZombieArt from './assets/overlays/aaahh-zombie-art.webp'
import extraActivationSkullArt from './assets/overlays/extra-activation-skull.webp'
import necromancerCardArt from './assets/overlays/necromancer-card-art.webp'
import silhouetteAbominationArt from './assets/overlays/silhouette-abomination.webp'
import silhouetteFattyArt from './assets/overlays/silhouette-fatty.webp'
import silhouetteNecromancerArt from './assets/overlays/silhouette-necromancer.webp'
import silhouetteRunnerArt from './assets/overlays/silhouette-runner.webp'
import silhouetteWalkerArt from './assets/overlays/silhouette-walker.webp'
import styles from './uiKit.module.css'

/* ---------- Dado 3D SVG Realista (Combate e Armadura) ---------- */

type Die3DVariant = 'hit' | 'miss' | 'blocked' | 'wound'

const PIP_POSITIONS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[50, 50]],
  2: [[34, 34], [66, 66]],
  3: [[34, 34], [50, 50], [66, 66]],
  4: [[34, 34], [66, 34], [34, 66], [66, 66]],
  5: [[34, 34], [66, 34], [50, 50], [34, 66], [66, 66]],
  6: [[34, 30], [66, 30], [34, 50], [66, 50], [34, 70], [66, 70]],
}

function Die3D({
  value,
  variant,
  size = 64,
}: {
  readonly value: number
  readonly variant: Die3DVariant
  readonly size?: number
}) {
  const clamped = Math.max(1, Math.min(6, Math.round(value)))
  const pips = PIP_POSITIONS[clamped] ?? PIP_POSITIONS[1]

  if (variant === 'blocked' || variant === 'wound') {
    const isBlocked = variant === 'blocked'
    const uid = `armor-die-${variant}-${clamped}`
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 88 88"
        className={isBlocked ? styles.die3dBlockedSvg : styles.die3dWoundSvg}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-top`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isBlocked ? '#9bd0f5' : '#9c3a2d'} />
            <stop offset="100%" stopColor={isBlocked ? '#3a6289' : '#4a1814'} />
          </linearGradient>
          <linearGradient id={`${uid}-left`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isBlocked ? '#43698e' : '#4f1e1a'} />
            <stop offset="100%" stopColor={isBlocked ? '#1b2b3d' : '#1f0b0a'} />
          </linearGradient>
          <linearGradient id={`${uid}-right`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isBlocked ? '#2d4966' : '#381311'} />
            <stop offset="100%" stopColor={isBlocked ? '#111c28' : '#140606'} />
          </linearGradient>
        </defs>
        {/* Sombra de contato */}
        <ellipse cx="44" cy="78" rx="28" ry="6" fill="rgba(0,0,0,0.65)" />
        {/* Face superior isométrica */}
        <path
          d="M44 8 L76 23 L44 39 L12 23 Z"
          fill={`url(#${uid}-top)`}
          stroke={isBlocked ? '#bae6fd' : '#f87171'}
          strokeOpacity="0.6"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Face esquerda */}
        <path
          d="M12 23 L44 39 L44 74 L12 58 Z"
          fill={`url(#${uid}-left)`}
          stroke={isBlocked ? '#7dd3fc' : '#dc2626'}
          strokeOpacity="0.45"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        {/* Face direita */}
        <path
          d="M76 23 L44 39 L44 74 L76 58 Z"
          fill={`url(#${uid}-right)`}
          stroke={isBlocked ? '#60a5fa' : '#b91c1c'}
          strokeOpacity="0.45"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        {/* Detalhe face esquerda: número gravado */}
        <text
          x="28"
          y="56"
          textAnchor="middle"
          fontFamily="Georgia, serif"
          fontWeight="800"
          fontSize="24"
          fill={isBlocked ? '#e0f2fe' : '#fecaca'}
          style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.85))' }}
        >
          {value}
        </text>
        {/* Detalhe face direita: escudo (bloqueado) ou marcas de garra (ferimento) */}
        {isBlocked ? (
          <path
            d="M60 44 L69 47 V54 C69 60 64.5 64 60 66 C55.5 64 51 60 51 54 V47 Z"
            fill="#60a5fa"
            fillOpacity="0.35"
            stroke="#bae6fd"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        ) : (
          <g stroke="#ef4444" strokeWidth="2.1" strokeLinecap="round" opacity="0.9">
            <path d="M53 45 L67 62" />
            <path d="M58 43 L70 57" />
            <path d="M50 51 L62 65" />
          </g>
        )}
        {/* Número sutil no topo */}
        <text
          x="44"
          y="27"
          textAnchor="middle"
          fontFamily="Georgia, serif"
          fontWeight="700"
          fontSize="13"
          fill={isBlocked ? '#e0f2fe' : '#fca5a5'}
          opacity="0.72"
        >
          {value}
        </text>
      </svg>
    )
  }

  const isHit = variant === 'hit'
  const uid = `combat-die-${variant}-${clamped}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 88 88"
      className={isHit ? styles.die3dHitSvg : styles.die3dMissSvg}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-top`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isHit ? '#fff9db' : '#73685c'} />
          <stop offset="55%" stopColor={isHit ? '#f3d082' : '#524940'} />
          <stop offset="100%" stopColor={isHit ? '#c99234' : '#3a332c'} />
        </linearGradient>
        <linearGradient id={`${uid}-left`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isHit ? '#e4b85e' : '#4a423a'} />
          <stop offset="100%" stopColor={isHit ? '#9c6a1f' : '#26211c'} />
        </linearGradient>
        <linearGradient id={`${uid}-right`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={isHit ? '#b98229' : '#36302a'} />
          <stop offset="100%" stopColor={isHit ? '#6a430f' : '#191512'} />
        </linearGradient>
      </defs>
      {/* Sombra de contato */}
      <ellipse cx="44" cy="79" rx="28" ry="6" fill="rgba(0,0,0,0.68)" />
      {/* Cubo 3D isométrico chanfrado */}
      <path
        d="M44 8 L76 23 L44 38 L12 23 Z"
        fill={`url(#${uid}-top)`}
        stroke={isHit ? '#fff5cc' : '#85786a'}
        strokeOpacity={isHit ? '0.88' : '0.45'}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M12 23 L44 38 L44 74 L12 58 Z"
        fill={`url(#${uid}-left)`}
        stroke={isHit ? '#f5d080' : '#5e544a'}
        strokeOpacity={isHit ? '0.65' : '0.4'}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M76 23 L44 38 L44 74 L76 58 Z"
        fill={`url(#${uid}-right)`}
        stroke={isHit ? '#d49d3b' : '#473f37'}
        strokeOpacity={isHit ? '0.6' : '0.4'}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Pips na face superior (projetados em perspectiva isométrica) */}
      {pips.map(([px, py], i) => {
        const nx = (px - 50) / 36
        const ny = (py - 50) / 36
        const isoX = 44 + (nx - ny) * 14
        const isoY = 23 + (nx + ny) * 7
        return (
          <ellipse
            key={i}
            cx={isoX}
            cy={isoY}
            rx={3.2}
            ry={1.9}
            fill={isHit ? '#4b2d07' : '#171411'}
            stroke={isHit ? '#fff1bd' : '#6c6054'}
            strokeWidth="0.45"
            strokeOpacity="0.55"
          />
        )
      })}
      {/* Pips decorativos nas faces laterais */}
      <circle cx="23" cy="43" r="2.6" fill={isHit ? '#3f2405' : '#14110f'} opacity="0.82" />
      <circle cx="33" cy="56" r="2.6" fill={isHit ? '#3f2405' : '#14110f'} opacity="0.82" />
      <circle cx="56" cy="48" r="2.5" fill={isHit ? '#381f04' : '#110f0d'} opacity="0.78" />
      <circle cx="65" cy="43" r="2.5" fill={isHit ? '#381f04' : '#110f0d'} opacity="0.78" />
      <circle cx="60" cy="59" r="2.5" fill={isHit ? '#381f04' : '#110f0d'} opacity="0.78" />
      {/* Badge numérico discreto no canto inferior do dado para leitura instantânea */}
      <g transform="translate(64, 64)">
        <circle
          cx="0"
          cy="0"
          r="11"
          fill={isHit ? '#231606' : '#161310'}
          stroke={isHit ? '#fde68a' : '#786c5e'}
          strokeWidth="1.4"
        />
        <text
          x="0"
          y="4.2"
          textAnchor="middle"
          fontFamily="Georgia, serif"
          fontWeight="800"
          fontSize="12"
          fill={isHit ? '#fff3c4' : '#b8ab9a'}
        >
          {value}
        </text>
      </g>
    </svg>
  )
}

/* ---------- 1 & 2. Spawn Normal e Double Spawn (x2 / x4) ---------- */

export type SpawnCardSilhouetteKind =
  | 'walker'
  | 'runner'
  | 'fatty'
  | 'abomination'
  | 'necromancer'

export interface SpawnCardData {
  readonly cardCode: string
  readonly title?: string
  readonly rows: Readonly<Record<DangerLevel, string>>
  readonly rowEnemies?: Readonly<Record<DangerLevel, SpawnCardSilhouetteKind | null>>
}

export interface SpawnCardOverlayProps {
  readonly activeLevel: DangerLevel
  readonly zoneLabel: string
  readonly cards: readonly SpawnCardData[]
  readonly multiplier?: 1 | 2 | 4
  /**
   * 'combined' (padrão): exibe carta Entrada em Dobro + cartas alvo juntas.
   * 'origin': exibe somente a carta Entrada em Dobro na zona de origem (0 zumbis ali).
   * 'target': exibe somente as cartas recebidas em dobro na zona destino com selo ×2/×4.
   */
  readonly doubleSpawnStage?: 'origin' | 'target' | 'combined'
  readonly onContinue?: () => void
}

/** Ordem oficial da carta física de Zombicide (topo → base): Vermelho, Laranja, Amarelo, Azul */
const OFFICIAL_BANDS_ORDER: readonly DangerLevel[] = ['red', 'orange', 'yellow', 'blue']

const SPAWN_BAND_COLOR_CLASS: Readonly<Record<DangerLevel, string>> = {
  red: styles.spawnBandRed,
  orange: styles.spawnBandOrange,
  yellow: styles.spawnBandYellow,
  blue: styles.spawnBandBlue,
}

const SILHOUETTE_ASSETS: Readonly<Record<SpawnCardSilhouetteKind, string>> = {
  walker: silhouetteWalkerArt,
  runner: silhouetteRunnerArt,
  fatty: silhouetteFattyArt,
  abomination: silhouetteAbominationArt,
  necromancer: silhouetteNecromancerArt,
}

function formatCardStamp(cardCode: string): string {
  const digits = cardCode.match(/\d+/)?.[0]
  return digits ? `#${digits}` : `#${cardCode}`
}

function inferSilhouetteFromText(text: string): SpawnCardSilhouetteKind | null {
  const normalized = text.toLowerCase()
  if (
    normalized.includes('nenhum') ||
    normalized.includes('nada') ||
    normalized.includes('still cool') ||
    normalized.includes('double spawn') ||
    normalized.includes('entrada em dobro')
  ) {
    return null
  }
  if (normalized.includes('abomina')) return 'abomination'
  if (normalized.includes('necromant')) return 'necromancer'
  if (normalized.includes('balofo') || normalized.includes('fatty')) return 'fatty'
  if (normalized.includes('corredor') || normalized.includes('runner')) return 'runner'
  if (normalized.includes('lerdo') || normalized.includes('walker')) return 'walker'
  return null
}

function SpawnCardFace({
  card,
  activeLevel,
  zoneLabel,
  compact = false,
  className = '',
  animationDelayMs = 0,
}: {
  readonly card: SpawnCardData
  readonly activeLevel: DangerLevel
  readonly zoneLabel: string
  readonly compact?: boolean
  readonly className?: string
  readonly animationDelayMs?: number
}) {
  const stamp = formatCardStamp(card.cardCode)
  const heading = (card.title ?? 'INVASÃO DE ZUMBIS').toUpperCase()

  return (
    <div
      className={`${styles.zombicideCard} ${compact ? styles.zombicideCardCompact : ''} ${styles.cardFlipIn} ${className}`}
      style={{ animationDelay: `${animationDelayMs}ms` }}
    >
      <span className={styles.zombicideCardScratches} aria-hidden="true" />
      <span className={styles.zombicideCardStamp} aria-hidden="true">
        {stamp}
      </span>

      <div className={styles.zombicideCardHeader}>
        <div className={styles.zombicideCardTitle}>{heading}</div>
        <div className={styles.zombicideCardZone}>{zoneLabel}</div>
      </div>

      <div className={styles.zombicideBands}>
        {OFFICIAL_BANDS_ORDER.map(level => {
          const isActive = level === activeLevel
          const rowText = card.rows[level]
          const silhouette =
            card.rowEnemies !== undefined
              ? card.rowEnemies[level]
              : inferSilhouetteFromText(rowText)
          const dangerLabel = DANGER_META[level].label

          return (
            <div
              key={level}
              aria-label={`${dangerLabel}: ${rowText}`}
              className={`${styles.zombicideBand} ${
                isActive ? styles.zombicideBandActive : styles.zombicideBandInactive
              }`}
            >
              <div className={styles.zombicideBandTextPane}>
                <span className={styles.zombicideBandValue}>{rowText}</span>
              </div>
              <div className={`${styles.zombicideBandArtPane} ${SPAWN_BAND_COLOR_CLASS[level]}`}>
                {silhouette ? (
                  <img
                    src={SILHOUETTE_ASSETS[silhouette]}
                    alt=""
                    aria-hidden="true"
                    className={styles.zombicideSilhouette}
                  />
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function SpawnCardOverlay({
  activeLevel,
  zoneLabel,
  cards,
  multiplier = 1,
  doubleSpawnStage = 'combined',
  onContinue,
}: SpawnCardOverlayProps) {
  const isDouble = multiplier > 1

  if (isDouble && doubleSpawnStage === 'origin') {
    return (
      <div className={styles.overlayStage} role="status" aria-live="polite">
        <div className={`${styles.zombicideCard} ${styles.cardFlipIn} ${styles.doubleSpawnOriginCard}`}>
          <span className={styles.zombicideCardScratches} aria-hidden="true" />
          <span className={styles.zombicideCardStamp} aria-hidden="true">
            ×{multiplier}
          </span>
          <div className={styles.doubleSpawnHeader}>
            <div className={styles.doubleSpawnTitle}>ENTRADA EM DOBRO!</div>
            <div className={styles.zombicideCardZone}>{zoneLabel}</div>
          </div>
          <div className={styles.doubleSpawnSealWrap}>
            <span className={styles.multiplierSeal}>×{multiplier}</span>
          </div>
          <div className={styles.doubleSpawnFoot}>
            NENHUM ZUMBI AQUI · PRÓXIMO SPAWN ×{multiplier}
          </div>
        </div>

        {onContinue ? (
          <OrnateButton variant="primary" size="sm" onClick={onContinue}>
            Próximo Spawn
          </OrnateButton>
        ) : null}
      </div>
    )
  }

  if (isDouble && doubleSpawnStage === 'target') {
    return (
      <div className={styles.overlayStage} role="status" aria-live="polite">
        <div className={styles.doubleSpawnTargets}>
          <div className={`${styles.fanCards} ${cards.length > 2 ? styles.fanCardsWide : ''}`}>
            {cards.map((card, idx) => (
              <SpawnCardFace
                key={`${card.cardCode}-${idx}`}
                card={card}
                activeLevel={activeLevel}
                zoneLabel={zoneLabel}
                compact
                className={idx % 2 === 0 ? styles.fanLeft : styles.fanRight}
                animationDelayMs={idx * 110}
              />
            ))}
          </div>
          <span className={styles.doubleSpawnOverlaySeal} aria-hidden="true">
            ×{multiplier}
          </span>
        </div>

        {onContinue ? (
          <OrnateButton variant="primary" size="sm" onClick={onContinue}>
            Resolver Spawn
          </OrnateButton>
        ) : null}
      </div>
    )
  }

  if (isDouble) {
    return (
      <div className={styles.overlayStage} role="status" aria-live="polite">
        <div className={styles.doubleSpawnArena}>
          {/* Carta esquerda: Carta oficial de Entrada em Dobro (×2 / ×4) */}
          <div className={`${styles.zombicideCard} ${styles.cardFlipIn} ${styles.doubleSpawnOriginCard}`}>
            <span className={styles.zombicideCardScratches} aria-hidden="true" />
            <span className={styles.zombicideCardStamp} aria-hidden="true">
              ×{multiplier}
            </span>
            <div className={styles.doubleSpawnHeader}>
              <div className={styles.doubleSpawnTitle}>ENTRADA EM DOBRO!</div>
              <div className={styles.zombicideCardZone}>DOUBLE SPAWN</div>
            </div>
            <div className={styles.doubleSpawnSealWrap}>
              <span className={styles.multiplierSeal}>×{multiplier}</span>
            </div>
            <div className={styles.doubleSpawnFoot}>NENHUM ZUMBI AQUI</div>
          </div>

          {/* Arco de energia flamejante */}
          <div className={styles.doubleSpawnArc} aria-hidden="true">
            <Flame size={20} color="#fde047" />
          </div>

          {/* Cartas duplicadas em leque à direita */}
          <div className={styles.doubleSpawnTargets}>
            <div className={`${styles.fanCards} ${cards.length > 2 ? styles.fanCardsWide : ''}`}>
              {cards.map((card, idx) => (
                <SpawnCardFace
                  key={`${card.cardCode}-${idx}`}
                  card={card}
                  activeLevel={activeLevel}
                  zoneLabel={zoneLabel}
                  compact
                  className={idx % 2 === 0 ? styles.fanLeft : styles.fanRight}
                  animationDelayMs={(idx + 1) * 110}
                />
              ))}
            </div>
            <span className={styles.doubleSpawnOverlaySeal} aria-hidden="true">
              ×{multiplier}
            </span>
          </div>
        </div>

        {onContinue ? (
          <OrnateButton variant="primary" size="sm" onClick={onContinue}>
            Resolver Spawn
          </OrnateButton>
        ) : null}
      </div>
    )
  }

  return (
    <div className={styles.overlayStage} role="status" aria-live="polite">
      <div className={styles.spawnCardsRow}>
        {cards.map((card, idx) => (
          <SpawnCardFace
            key={`${card.cardCode}-${idx}`}
            card={card}
            activeLevel={activeLevel}
            zoneLabel={zoneLabel}
            animationDelayMs={idx * 110}
          />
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
      <div className={`${styles.extraActivationWrap} ${styles.aaahhShake}`}>
        {/* Carta de caveira carmesim à esquerda */}
        <div className={styles.extraActivationCard} aria-hidden="true">
          <img
            src={extraActivationSkullArt}
            alt=""
            className={styles.extraActivationArt}
          />
          <span className={styles.extraActivationCardFrame} />
        </div>

        {/* Faixa heráldica carmesim horizontal */}
        <div className={styles.extraActivationRibbon}>
          <div className={styles.extraActivationRibbonInner}>
            <div className={styles.extraActivationHeadline}>
              ATIVAÇÃO EXTRA — TODOS OS {zombieTypeLabel.toUpperCase()}
            </div>
            <div className={styles.extraActivationSub}>{reason}</div>
          </div>
          {onDismiss ? (
            <OrnateButton variant="danger" size="sm" onClick={onDismiss}>
              OK
            </OrnateButton>
          ) : null}
        </div>
      </div>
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
      {/* Faixa superior ornamental */}
      <div className={styles.necromancerTopBanner}>
        <Sparkles size={15} color="#6ee7b7" aria-hidden="true" />
        <span>NECROMANTE SURGIU!</span>
        <Sparkles size={15} color="#c084fc" aria-hidden="true" />
      </div>

      {/* Cartas em leque com aura violeta/esmeralda */}
      <div className={styles.necromancerFan}>
        <OrnateFrame
          variant="arcane"
          padding="none"
          className={`${styles.cardFlipIn} ${styles.necromancerMainCard}`}
        >
          <div className={styles.necromancerCardTop}>
            <div className={styles.necromancerCardName}>NECROMANTE</div>
            <div className={styles.necromancerCardType}>{zoneLabel}</div>
          </div>
          <div className={styles.necromancerArtBox}>
            <img
              src={necromancerCardArt}
              alt="Ilustração do Necromante"
              className={styles.necromancerArt}
            />
            <div className={styles.necromancerArtCaption}>
              {activeNecromancersCount > 1
                ? 'Necromantes ativos ganham ativação extra!'
                : 'Elimine-o antes que fuja para fechar 1 Zona de Spawn.'}
            </div>
          </div>
        </OrnateFrame>

        <OrnateFrame
          variant="arcane"
          padding="sm"
          className={`${styles.cardFlipIn} ${styles.necromancerBonusCard}`}
          style={{ animationDelay: '140ms' }}
        >
          <div className={styles.necromancerBonusBadge}>+1 SPAWN BÔNUS</div>
          <div className={styles.necromancerBonusBody}>
            <Skull size={26} color="#a7f3d0" aria-hidden="true" />
            <div className={styles.necromancerBonusText}>{bonusEscortText}</div>
            <div className={styles.necromancerBonusHint}>
              Entram imediatamente na escolta do Necromante.
            </div>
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

/* ---------- 5 & 6. Busca de Equipamento + Armadilha Aaahh!! ---------- */

export interface SearchRevealOverlayProps {
  readonly itemId?: string
  readonly itemName: string
  readonly categoryLabel: string
  readonly imageSrc?: string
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
  itemId,
  itemName,
  categoryLabel,
  imageSrc,
  isTrapAaahh = false,
  stats,
  description,
  onEquipHand,
  onStoreBackpack,
  onDiscard,
}: SearchRevealOverlayProps) {
  const resolvedArtSrc =
    imageSrc ?? resolveEquipmentCardArt({ definitionId: itemId, name: itemName }).src
  if (isTrapAaahh) {
    return (
      <div className={styles.overlayStage} role="alert">
        <div className={`${styles.aaahhGlowWrap} ${styles.aaahhShake}`}>
          <div className={styles.aaahhCard}>
            <div className={styles.aaahhHeader}>
              <div className={styles.aaahhTitle}>AAAHH!!</div>
              <div className={styles.aaahhSub}>CARTA ARMADILHA (EMBOSCADA NA BUSCA)</div>
            </div>

            <div className={styles.aaahhArtWrap}>
              <img
                src={aaahhZombieArt}
                alt="Emboscada de zumbi"
                className={styles.aaahhArt}
              />
            </div>

            <div className={styles.aaahhRibbon}>EMBOSCADA!</div>
            <div className={styles.aaahhFoot}>+1 WALKER SURGE AQUI</div>
          </div>
        </div>

        {onDiscard ? (
          <OrnateButton variant="danger" size="md" onClick={onDiscard}>
            Entendi (+1 Walker)
          </OrnateButton>
        ) : null}
      </div>
    )
  }

  return (
    <div className={styles.overlayStage} role="dialog" aria-label={`Carta encontrada: ${itemName}`}>
      <div className={`${styles.searchCard} ${styles.cardFlipIn}`}>
        <span className={`${styles.popoverCorner} ${styles.popoverCornerTL} ${styles.cornerGold}`} aria-hidden="true" />
        <span className={`${styles.popoverCorner} ${styles.popoverCornerTR} ${styles.cornerGold}`} aria-hidden="true" />
        <span className={`${styles.popoverCorner} ${styles.popoverCornerBL} ${styles.cornerGold}`} aria-hidden="true" />
        <span className={`${styles.popoverCorner} ${styles.popoverCornerBR} ${styles.cornerGold}`} aria-hidden="true" />

        <div className={styles.searchCardHeader}>
          <span className={styles.searchCardTitle}>{itemName.toUpperCase()}</span>
        </div>

        <div className={styles.searchCardCategory}>{categoryLabel}</div>

        <div className={styles.searchCardArtWrap}>
          <img
            src={resolvedArtSrc}
            alt={itemName}
            className={styles.searchCardArt}
          />
        </div>

        {description ? (
          <p className={styles.searchCardDesc}>{description}</p>
        ) : null}

        <div className={styles.searchCardDivider} aria-hidden="true">
          <span className={styles.searchCardDiamond} />
        </div>

        {stats ? (
          <div className={styles.searchStatRow}>
            <div className={styles.searchStatCell}>
              <Target size={15} color="#4d3419" aria-hidden="true" />
              <span className={styles.searchStatLabel}>Alcance</span>
              <span className={styles.searchStatValue}>{stats.range}</span>
            </div>
            <div className={styles.searchStatCell}>
              <Dices size={15} color="#4d3419" aria-hidden="true" />
              <span className={styles.searchStatLabel}>Dados</span>
              <span className={styles.searchStatValue}>{stats.dice}</span>
            </div>
            <div className={styles.searchStatCell}>
              <Sparkles size={15} color="#4d3419" aria-hidden="true" />
              <span className={styles.searchStatLabel}>Precisão</span>
              <span className={styles.searchStatValue}>{stats.accuracy}</span>
            </div>
            <div className={styles.searchStatCell}>
              <Swords size={15} color="#4d3419" aria-hidden="true" />
              <span className={styles.searchStatLabel}>Dano</span>
              <span className={styles.searchStatValue}>{stats.damage}</span>
            </div>
          </div>
        ) : null}
      </div>

      <div className={styles.searchActionsRow}>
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

/* ---------- 7. Rolagem de Dados em Combate ---------- */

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
      <div className={styles.combatTrayShell}>
        <OrnateFrame variant="bronze" padding="md" glow={hits > 0} className={styles.combatTrayFrame}>
          {onClose ? (
            <button
              type="button"
              className={styles.overlayCornerClose}
              onClick={onClose}
              aria-label="Fechar rolagem de combate"
            >
              <X size={13} aria-hidden="true" />
            </button>
          ) : null}

          <div className={styles.combatDiceGrid}>
            {outcomes.map((die, idx) => (
              <div
                key={idx}
                className={styles.combatDieSlot}
                style={{ animationDelay: `${idx * 95}ms` }}
              >
                <span
                  className={
                    die.success
                      ? `${styles.combatSeal} ${styles.combatSealHit}`
                      : `${styles.combatSeal} ${styles.combatSealMiss}`
                  }
                >
                  {die.success ? 'ACERTO' : 'ERRO'}
                </span>
                <div className={die.success ? styles.combatDieAuraHit : styles.combatDieAuraMiss}>
                  <Die3D value={die.value} variant={die.success ? 'hit' : 'miss'} size={68} />
                </div>
              </div>
            ))}
          </div>
        </OrnateFrame>

        {/* Fita inferior escura com resumo */}
        <div className={styles.combatSummaryRibbon}>
          <span className={styles.combatRibbonText}>
            {attackerName.toUpperCase()} · {weaponName.toUpperCase()} ({accuracy}+)
          </span>
          <span className={styles.combatRibbonArrow}>→</span>
          <span className={styles.combatRibbonHits}>
            {hits} ACERTO{hits === 1 ? '' : 'S'}
          </span>
          {xpGained > 0 ? (
            <span className={styles.combatRibbonXp}>· +{xpGained} XP</span>
          ) : null}
        </div>
      </div>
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
      <div className={styles.armorModalShell}>
        {/* Placa de título elevada no topo */}
        <div className={styles.armorTitlePlaque}>
          ATAQUE ZUMBI · ARMADURA DE {survivorName.toUpperCase()} ({armorTarget}+)
        </div>

        <OrnateFrame variant="bronze" padding="lg" glow className={styles.armorModalFrame}>
          <div className={styles.armorCardsRow}>
            {outcomes.map((die, idx) => (
              <div
                key={idx}
                className={
                  die.success
                    ? `${styles.armorDieCard} ${styles.armorDieCardBlocked}`
                    : `${styles.armorDieCard} ${styles.armorDieCardWound}`
                }
                style={{ animationDelay: `${idx * 100}ms` }}
              >
                <Die3D
                  value={die.value}
                  variant={die.success ? 'blocked' : 'wound'}
                  size={74}
                />
                <span
                  className={
                    die.success
                      ? `${styles.armorPill} ${styles.armorPillBlocked}`
                      : `${styles.armorPill} ${styles.armorPillWound}`
                  }
                >
                  {die.success ? (
                    <>
                      <Shield size={11} aria-hidden="true" />
                      BLOQUEADO
                    </>
                  ) : (
                    <>
                      <Flame size={11} aria-hidden="true" />
                      1 FERIMENTO
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>

          <div className={styles.armorActionsRow}>
            {canRerollWithShield && onRerollShield ? (
              <OrnateButton variant="shield" size="sm" icon={<Shield size={14} />} onClick={onRerollShield}>
                Rerrolar com Escudo (1x)
              </OrnateButton>
            ) : null}
            {onAccept ? (
              <OrnateButton variant={wounds > 0 ? 'default' : 'primary'} size="sm" onClick={onAccept}>
                {wounds > 0 ? `Aceitar (${wounds} ferimento${wounds > 1 ? 's' : ''})` : 'Sem ferimentos!'}
              </OrnateButton>
            ) : null}
          </div>
        </OrnateFrame>
      </div>
    </div>
  )
}
