import type {
  AnimationTransformSample,
  CharacterSheetViewCompatible,
  QuarterTurn,
  ResolvedSurvivorVisualFlags,
  SurvivorAnimationEvent,
  SurvivorAnimationKind,
  SurvivorModelSpec,
  SurvivorVisualState,
} from './types'

const DEFEATED_RING_COLOR = '#4a4745'
const ACTIVE_HALO_COLOR = '#f2c15a'
const SELECTED_HALO_COLOR = '#7de0d0'
const DAMAGE_HALO_COLOR = '#d9483b'

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/**
 * Deriva uma sigla curta e legível (2 a 3 caracteres) para identificar a miniatura
 * na mesa sem poluir a visão do tabuleiro.
 */
export function deriveShortTag(name: string, explicitShortTag?: string): string {
  const custom = explicitShortTag?.trim()
  if (custom && custom.length > 0) {
    return custom.slice(0, 4).toUpperCase()
  }
  const cleaned = name.trim()
  if (!cleaned) return 'SV'
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
  }
  return cleaned.slice(0, 3).toUpperCase()
}

/**
 * Valida se `modelUrl` aponta para um recurso GLB/GLTF utilizável.
 * Quando retorna false, o componente aplica fallback automático para a miniatura procedural.
 */
export function isValidModelUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string') return false
  const trimmed = url.trim()
  if (trimmed.length === 0) return false
  if (/^(javascript|vbscript):/i.test(trimmed)) return false
  if (/^blob:/i.test(trimmed)) return true
  if (/^data:model\/gltf(-binary|\+json)/i.test(trimmed)) return true

  const withoutQuery = trimmed.split(/[?#]/)[0]
  return /\.(glb|gltf)$/i.test(withoutQuery)
}

/**
 * Converte QuarterTurn (horário olhando de +Y para baixo) para rotation.y em Three.js.
 */
export function resolveFacingRadians(
  facingRad: number | undefined,
  facing: QuarterTurn | undefined,
): number {
  if (typeof facingRad === 'number' && Number.isFinite(facingRad)) {
    return facingRad === 0 ? 0 : facingRad
  }
  if (facing === 0) return 0
  if (facing === 90 || facing === 180 || facing === 270) {
    return -(facing * Math.PI) / 180
  }
  return 0
}

/**
 * Resolve todos os indicadores e estados puramente visuais a partir do estado do domínio
 * e da especificação do modelo.
 */
export function resolveSurvivorVisualFlags(
  state: SurvivorVisualState,
  model?: Pick<SurvivorModelSpec, 'modelUrl'>,
): ResolvedSurvivorVisualFlags {
  const safeMaxHealth = Math.max(1, Math.floor(state.maxHealth))
  const clampedHealth = clamp(Math.floor(state.health), 0, safeMaxHealth)
  const isDefeated = Boolean(state.isDefeated) || clampedHealth <= 0
  const healthRatio = clampedHealth / safeMaxHealth
  const isWounded = !isDefeated && clampedHealth < safeMaxHealth
  const isCritical = !isDefeated && clampedHealth <= 1 && safeMaxHealth > 1

  const safeMaxActions = Math.max(
    1,
    Math.floor(state.maxActions ?? Math.max(3, state.actionsRemaining)),
  )
  const clampedActions = isDefeated
    ? 0
    : clamp(Math.floor(state.actionsRemaining), 0, safeMaxActions)
  const isExhausted = !isDefeated && clampedActions <= 0

  const animationKind: SurvivorAnimationKind = isDefeated
    ? 'defeated'
    : state.activeAnimation?.kind ?? 'idle'

  const baseRingColor = isDefeated ? DEFEATED_RING_COLOR : state.playerColor

  let statusHaloColor: string | null = null
  if (animationKind === 'damage') {
    statusHaloColor = DAMAGE_HALO_COLOR
  } else if (state.isActiveTurn && !isDefeated) {
    statusHaloColor = ACTIVE_HALO_COLOR
  } else if (state.isSelected) {
    statusHaloColor = SELECTED_HALO_COLOR
  }

  let accentEmissiveIntensity = 0.08
  if (isDefeated) {
    accentEmissiveIntensity = 0
  } else if (animationKind === 'damage') {
    accentEmissiveIntensity = 0.7
  } else if (state.isActiveTurn) {
    accentEmissiveIntensity = 0.45
  } else if (state.isSelected) {
    accentEmissiveIntensity = 0.32
  } else if (state.isHovered) {
    accentEmissiveIntensity = 0.22
  } else if (isExhausted) {
    accentEmissiveIntensity = 0.02
  }

  return {
    isDefeated,
    isWounded,
    isCritical,
    isExhausted,
    healthRatio,
    clampedHealth,
    safeMaxHealth,
    clampedActions,
    safeMaxActions,
    shortTag: deriveShortTag(state.name, state.shortTag),
    baseRingColor,
    statusHaloColor,
    accentEmissiveIntensity,
    animationKind,
    facingRad: resolveFacingRadians(state.facingRad, state.facing),
    modelSource: isValidModelUrl(model?.modelUrl) ? 'gltf' : 'procedural',
  }
}

/**
 * Calcula a pose visual instantânea para uma animação no progresso `progress ∈ [0, 1]`.
 * Pura e sem alocações externas — usada em testes e no loop de renderização.
 */
export function computeAnimationSample(
  kind: SurvivorAnimationKind,
  progress: number,
): AnimationTransformSample {
  const t = clamp(progress, 0, 1)

  switch (kind) {
    case 'idle':
      return {
        yOffset: 0,
        forwardOffset: 0,
        pitchRad: 0,
        rollRad: 0,
        yawOffsetRad: 0,
        scaleY: 1,
        damageFlash: 0,
        active: false,
      }
    case 'move': {
      // Arco curto de passo (hop suave) ao deslocar entre zonas
      const arc = Math.sin(t * Math.PI)
      return {
        yOffset: arc * 0.16,
        forwardOffset: 0,
        pitchRad: arc * 0.1,
        rollRad: Math.sin(t * Math.PI * 2) * 0.06,
        yawOffsetRad: 0,
        scaleY: 1 + arc * 0.04,
        damageFlash: 0,
        active: t < 1,
      }
    }
    case 'attack': {
      // Avanço rápido + giro de golpe + recuo elástico
      const lunge = t < 0.4 ? Math.sin((t / 0.4) * Math.PI * 0.5) : Math.cos(((t - 0.4) / 0.6) * Math.PI * 0.5)
      return {
        yOffset: lunge * 0.08,
        forwardOffset: lunge * 0.34,
        pitchRad: lunge * 0.24,
        rollRad: 0,
        yawOffsetRad: Math.sin(t * Math.PI) * 0.28,
        scaleY: 1,
        damageFlash: 0,
        active: t < 1,
      }
    }
    case 'interact': {
      // Inclinação breve de inspeção/abertura de porta/busca
      const pulse = Math.sin(t * Math.PI)
      return {
        yOffset: pulse * 0.05,
        forwardOffset: pulse * 0.12,
        pitchRad: pulse * 0.22,
        rollRad: 0,
        yawOffsetRad: 0,
        scaleY: 1 - pulse * 0.06,
        damageFlash: 0,
        active: t < 1,
      }
    }
    case 'damage': {
      // Recuo lateral com tremor e flash carmesim
      const decay = 1 - t
      const shake = Math.sin(t * Math.PI * 5) * decay
      return {
        yOffset: Math.sin(t * Math.PI) * 0.09,
        forwardOffset: -decay * 0.14,
        pitchRad: -decay * 0.22,
        rollRad: shake * 0.18,
        yawOffsetRad: 0,
        scaleY: 1 - decay * 0.08,
        damageFlash: decay,
        active: t < 1,
      }
    }
    case 'defeated': {
      // Queda progressiva mantendo a base apoiada em Y = 0
      const easeOut = 1 - Math.pow(1 - t, 3)
      return {
        yOffset: 0,
        forwardOffset: 0,
        pitchRad: easeOut * (Math.PI * 0.44),
        rollRad: easeOut * 0.16,
        yawOffsetRad: 0,
        scaleY: 1,
        damageFlash: 0,
        active: t < 1,
      }
    }
  }
}

export interface AdaptCharacterSheetOptions {
  readonly playerColor: string
  readonly isSelected?: boolean
  readonly isHovered?: boolean
  readonly shortTag?: string
  readonly maxActions?: number
  readonly facing?: QuarterTurn
  readonly facingRad?: number
  readonly activeAnimation?: SurvivorAnimationEvent | null
}

/**
 * Adaptador puro que converte `CharacterSheetViewModel` (packages/engine/view)
 * para `SurvivorVisualState`, sem acoplar lógica de domínio à cena 3D.
 */
export function adaptCharacterSheetToVisualState(
  sheet: CharacterSheetViewCompatible,
  options: AdaptCharacterSheetOptions,
): SurvivorVisualState {
  return {
    entityId: sheet.characterId,
    name: sheet.name,
    shortTag: options.shortTag,
    controllerId: sheet.controllerId,
    zoneId: sheet.zoneId,
    playerColor: options.playerColor,
    health: sheet.health,
    maxHealth: sheet.maxHealth,
    actionsRemaining: sheet.actionsRemaining,
    maxActions: options.maxActions,
    dangerLevel: sheet.dangerLevel,
    isActiveTurn: sheet.isActiveTurn,
    isSelected: Boolean(options.isSelected),
    isHovered: Boolean(options.isHovered),
    isDefeated: sheet.health <= 0,
    facing: options.facing,
    facingRad: options.facingRad,
    activeAnimation: options.activeAnimation ?? null,
  }
}
