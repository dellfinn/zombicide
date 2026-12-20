import type { DangerLevel } from '../../../../../packages/engine/characters/index.ts'
import {
  formatZombieCardEffect,
  getEnemyTypeLabelPt,
  type DebugDrawnCardView,
  type SoloEnemyAttackRecord,
} from '../../../../../packages/engine/singleplayer/index.ts'
import type { ZombieSpawnCard } from '../../../../../packages/engine/spawning/index.ts'

export type SpawnSilhouetteKind = 'walker' | 'runner' | 'fatty' | 'abomination' | 'necromancer'

export interface PresentationSpawnCardData {
  readonly cardCode: string
  readonly title?: string
  readonly rows: {
    readonly blue: string
    readonly yellow: string
    readonly orange: string
    readonly red: string
  }
  readonly rowEnemies?: {
    readonly blue: SpawnSilhouetteKind | null
    readonly yellow: SpawnSilhouetteKind | null
    readonly orange: SpawnSilhouetteKind | null
    readonly red: SpawnSilhouetteKind | null
  }
}

export type RoundPresentationItem =
  | {
      readonly id: string
      readonly kind: 'armor_roll'
      readonly survivorName: string
      readonly armorTarget: number
      readonly rolls: readonly number[]
    }
  | {
      readonly id: string
      readonly kind: 'spawn_card'
      readonly activeLevel: DangerLevel
      readonly zoneLabel: string
      readonly cards: readonly PresentationSpawnCardData[]
      readonly multiplier: 1 | 2 | 4
    }
  | {
      readonly id: string
      readonly kind: 'necromancer'
      readonly zoneLabel: string
      readonly bonusEscortText: string
      readonly activeNecromancersCount: number
    }
  | {
      readonly id: string
      readonly kind: 'extra_activation'
      readonly zombieTypeLabel: string
      readonly reason: string
    }

function resolveRowEnemy(card: ZombieSpawnCard, level: DangerLevel): SpawnSilhouetteKind | null {
  const eff = card.levels[level]
  if (eff.kind === 'spawn' || eff.kind === 'extra_activation') {
    return eff.enemyTypeId as SpawnSilhouetteKind
  }
  if (eff.kind === 'necromancer') return 'necromancer'
  return null
}

function resolveCardTitle(card: ZombieSpawnCard): string {
  switch (card.category) {
    case 'extra_activation':
      return 'QUANDO PARECIA QUE NÃO PODIA PIORAR!'
    case 'double_spawn':
      return 'ENTRADA EM DOBRO!'
    case 'necromancer':
      return 'APARIÇÃO DO NECROMANTE!'
    default:
      return 'INVASÃO DE ZUMBIS'
  }
}

function toSpawnCardData(card: ZombieSpawnCard): PresentationSpawnCardData {
  return {
    cardCode: card.id,
    title: resolveCardTitle(card),
    rows: {
      blue: formatZombieCardEffect(card, 'blue'),
      yellow: formatZombieCardEffect(card, 'yellow'),
      orange: formatZombieCardEffect(card, 'orange'),
      red: formatZombieCardEffect(card, 'red'),
    },
    rowEnemies: {
      blue: resolveRowEnemy(card, 'blue'),
      yellow: resolveRowEnemy(card, 'yellow'),
      orange: resolveRowEnemy(card, 'orange'),
      red: resolveRowEnemy(card, 'red'),
    },
  }
}

export interface BuildPresentationInput {
  readonly enemyAttacks?: readonly SoloEnemyAttackRecord[]
  readonly survivorNamesById?: Readonly<Record<string, string>>
  readonly drawnCards?: readonly DebugDrawnCardView[]
  readonly extraActivations?: readonly string[]
  readonly activeNecromancersCount?: number
}

/**
 * Converte ataques, cartas de spawn compradas (Normal, Double Spawn x2/x4,
 * Necromante e Ativação Extra) em uma fila ordenada de overlays visuais reais
 * para exibição sobre o tabuleiro 3D.
 */
export function buildRoundPresentationQueue(
  input: BuildPresentationInput,
): readonly RoundPresentationItem[] {
  const items: RoundPresentationItem[] = []
  let seq = 0
  const nextId = (prefix: string) => {
    seq += 1
    return `${prefix}-${seq}-${Date.now()}`
  }

  // 1. Rolagens de armadura de ataques de zumbi
  for (const atk of input.enemyAttacks ?? []) {
    if (
      !atk.armorIgnored &&
      atk.armorThreshold !== null &&
      atk.armorThreshold !== undefined &&
      atk.armorRolls &&
      atk.armorRolls.length > 0
    ) {
      items.push({
        id: nextId('armor'),
        kind: 'armor_roll',
        survivorName: input.survivorNamesById?.[atk.targetSurvivorId] ?? atk.targetSurvivorId,
        armorTarget: atk.armorThreshold,
        rolls: atk.armorRolls,
      })
    }
  }

  // 2. Cartas de Spawn (agrupa Double Spawn com as cartas seguintes)
  const drawn = input.drawnCards ?? []
  let i = 0
  while (i < drawn.length) {
    const entry = drawn[i]
    const card = entry.card

    if (card.category === 'double_spawn') {
      let doubleCount = 0
      while (i < drawn.length && drawn[i].card.category === 'double_spawn') {
        doubleCount += 1
        i += 1
      }
      const multiplier: 2 | 4 = doubleCount >= 2 ? 4 : 2
      const followCards: PresentationSpawnCardData[] = []
      let targetZone = entry.zoneId
      let activeLevel = entry.dangerLevel
      while (
        i < drawn.length &&
        followCards.length < multiplier &&
        drawn[i].card.category !== 'double_spawn'
      ) {
        const nextEntry = drawn[i]
        targetZone = nextEntry.zoneId
        activeLevel = nextEntry.dangerLevel
        followCards.push(toSpawnCardData(nextEntry.card))
        i += 1
      }
      items.push({
        id: nextId('double'),
        kind: 'spawn_card',
        activeLevel,
        zoneLabel: `Zona ${targetZone || entry.zoneId}`,
        cards: followCards.length > 0 ? followCards : [toSpawnCardData(card)],
        multiplier,
      })
      continue
    }

    if (card.category === 'necromancer') {
      const nextEntry = drawn[i + 1]
      const escortText = nextEntry
        ? `${nextEntry.card.id}: ${nextEntry.effectSummary}`
        : '1 carta imediata na Zona de Spawn do Necromante'
      items.push({
        id: nextId('necro'),
        kind: 'necromancer',
        zoneLabel: `Zona ${entry.zoneId}`,
        bonusEscortText: escortText,
        activeNecromancersCount: Math.max(1, input.activeNecromancersCount ?? 1),
      })
      if (nextEntry && nextEntry.zoneId === entry.zoneId) {
        i += 2
      } else {
        i += 1
      }
      continue
    }

    if (card.category === 'extra_activation') {
      const effect = card.levels[entry.dangerLevel]
      if (effect.kind === 'extra_activation') {
        items.push({
          id: nextId('extra-card'),
          kind: 'extra_activation',
          zombieTypeLabel: `${getEnemyTypeLabelPt(effect.enemyTypeId)}s`,
          reason: `Carta ${card.id} (${entry.dangerLevel.toUpperCase()}): todos os ${getEnemyTypeLabelPt(effect.enemyTypeId)}s no tabuleiro ativam novamente!`,
        })
      } else {
        items.push({
          id: nextId('spawn-blue'),
          kind: 'spawn_card',
          activeLevel: entry.dangerLevel,
          zoneLabel: `Zona ${entry.zoneId}`,
          cards: [toSpawnCardData(card)],
          multiplier: 1,
        })
      }
      i += 1
      continue
    }

    items.push({
      id: nextId('spawn'),
      kind: 'spawn_card',
      activeLevel: entry.dangerLevel,
      zoneLabel: `Zona ${entry.zoneId}`,
      cards: [toSpawnCardData(card)],
      multiplier: 1,
    })
    i += 1
  }

  // 3. Extra Activations disparadas por esgotamento de miniaturas ou não cobertas acima
  const existingExtraCount = items.filter(it => it.kind === 'extra_activation').length
  if (existingExtraCount === 0 && (input.extraActivations?.length ?? 0) > 0) {
    for (const typeId of input.extraActivations ?? []) {
      items.push({
        id: nextId('extra-pool'),
        kind: 'extra_activation',
        zombieTypeLabel: `${getEnemyTypeLabelPt(typeId)}s`,
        reason: `Ativação extra disparada para todos os ${getEnemyTypeLabelPt(typeId)}s no tabuleiro.`,
      })
    }
  }

  return items
}
