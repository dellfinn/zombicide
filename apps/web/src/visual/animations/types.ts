export type EquipmentStance =
  | 'unarmed'       // Sem arma equipada
  | 'sword_1h'      // espada, espada-curta, adaga, machado (1 mão)
  | 'heavy_2h'      // martelo, machado-duplo, espada-longa (arma pesada / 2 mãos)
  | 'sword_shield'  // qualquer arma 1M + escudo, ou apenas escudo na mão esquerda
  | 'bow'           // arco-curto, arco-longo (arco na LeftHand, saque na RightHand)
  | 'crossbow'      // besta, besta-de-mao, besta-de-repeticao, besta-orc
  | 'magic'         // pergaminho-feitico, pergaminho-encantamento, pergaminho, grimorio, grimorio-azul, tocha, bilis-de-dragao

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
  | 'beber_pocao'
  | 'comer'
  | 'buscar'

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

export const LOOPING_CLIP_PREFIXES: readonly string[] = [
  'repouso',
  'andar',
  'correr',
]

export interface PlayAnimationOptions {
  readonly loop?: boolean
  readonly speed?: number
  readonly fadeInSec?: number
  readonly startTimeSec?: number
  readonly clampWhenFinished?: boolean
  readonly returnToIdle?: boolean
  readonly onComplete?: () => void
}
