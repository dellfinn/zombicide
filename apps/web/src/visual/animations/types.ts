export type VisualAnimationState =
  | 'IDLE'
  | 'WALKING'
  | 'RUNNING'
  | 'ATTACKING'
  | 'TAKING_DAMAGE'
  | 'DYING'
  | 'DEAD'
  | 'OPENING'
  | 'CASTING'

export type CharacterClipName =
  | 'repouso'
  | 'andar'
  | 'correr'
  | 'atacar'
  | 'dano'
  | 'morrer'
  | 'abrir'
  | 'magia'

export type ObjectClipName = 'abrir' | 'fechar'

export const VISUAL_STATE_TO_CLIP: Readonly<Record<VisualAnimationState, CharacterClipName>> = {
  IDLE: 'repouso',
  WALKING: 'andar',
  RUNNING: 'correr',
  ATTACKING: 'atacar',
  TAKING_DAMAGE: 'dano',
  DYING: 'morrer',
  DEAD: 'morrer',
  OPENING: 'abrir',
  CASTING: 'magia',
}

export const LOOPING_CLIP_NAMES: ReadonlySet<string> = new Set([
  'repouso',
  'andar',
  'correr',
])

export interface PlayAnimationOptions {
  readonly loop?: boolean
  readonly speed?: number
  readonly fadeInSec?: number
  readonly startTimeSec?: number
  readonly clampWhenFinished?: boolean
  readonly returnToIdle?: boolean
  readonly onComplete?: () => void
}
