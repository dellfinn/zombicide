import type { DangerLevel } from '../../../../../packages/engine/characters/index.ts'
import {
  formatZombieCardEffect,
  getEnemyTypeLabelPt,
  type DebugDrawnCardView,
  type SoloEnemyAttackRecord,
  type SoloEnemyMoveRecord,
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

export type ZombieMovementWave = 'first_action' | 'runner_second_action'

export type RoundPresentationItem =
  | {
      readonly id: string
      readonly kind: 'armor_roll'
      readonly zoneId?: string
      readonly survivorName: string
      readonly armorTarget: number
      readonly rolls: readonly number[]
    }
  | {
      readonly id: string
      readonly kind: 'zombie_attack'
      readonly zoneId: string
      readonly survivorName: string
      readonly attackCount: number
      readonly totalDamage: number
      readonly remainingHealth: number
      readonly armorIgnored: boolean
      readonly killed: boolean
    }
  | {
      readonly id: string
      readonly kind: 'zombie_movement'
      readonly wave: ZombieMovementWave
      readonly waveIndex: number
      readonly waveTotal: number
      readonly zoneId: string
      readonly involvedZoneIds: readonly string[]
      readonly moves: readonly SoloEnemyMoveRecord[]
    }
  | {
      readonly id: string
      readonly kind: 'spawn_card'
      readonly zoneId: string
      readonly activeLevel: DangerLevel
      readonly zoneLabel: string
      readonly cards: readonly PresentationSpawnCardData[]
      readonly multiplier: 1 | 2 | 4
      readonly doubleSpawnStage?: 'origin' | 'target' | 'combined'
      readonly revealedEnemyIds: readonly string[]
      readonly spawnStepIndex?: number
      readonly spawnStepTotal?: number
    }
  | {
      readonly id: string
      readonly kind: 'necromancer'
      readonly zoneId: string
      readonly zoneLabel: string
      readonly bonusEscortText: string
      readonly activeNecromancersCount: number
      readonly revealedEnemyIds: readonly string[]
      readonly spawnStepIndex?: number
      readonly spawnStepTotal?: number
    }
  | {
      readonly id: string
      readonly kind: 'extra_activation'
      readonly zoneId?: string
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
  readonly enemyMoves?: readonly SoloEnemyMoveRecord[]
  readonly survivorNamesById?: Readonly<Record<string, string>>
  readonly drawnCards?: readonly DebugDrawnCardView[]
  readonly extraActivations?: readonly string[]
  readonly activeNecromancersCount?: number
}

export interface PresentationEnemyState {
  /** Zonas temporárias para manter zumbis em suas posições pré-onda até a onda tocar. */
  readonly zoneOverrides: Readonly<Record<string, string>>
  /** Mapa `enemyId -> fromZoneId` para animar suavemente a onda ativa de movimento. */
  readonly activeMoveFromZones: Readonly<Record<string, string>>
  /** Chave estável da onda ativa para disparar a transição em `EnemyHordeGroup`. */
  readonly activeWaveKey: string | null
}

/**
 * Calcula o posicionamento encenado dos zumbis no tabuleiro 3D durante a fila de apresentação:
 * - No Ato 1 (Ataques/Armadura), mantém os zumbis nas zonas de origem antes da movimentação.
 * - No Ato 2 (Onda 1 e Onda 2 de Corredores), libera e anima cada onda passo a passo.
 * - No Ato 3 (Spawns), todos os zumbis já estão em suas posições finais.
 */
export function computePresentationEnemyState(
  queue: readonly RoundPresentationItem[],
): PresentationEnemyState {
  if (queue.length === 0) {
    return {
      zoneOverrides: {},
      activeMoveFromZones: {},
      activeWaveKey: null,
    }
  }

  const zoneOverrides: Record<string, string> = {}
  for (let i = 1; i < queue.length; i++) {
    const item = queue[i]
    if (item.kind !== 'zombie_movement') continue
    for (const mv of item.moves) {
      if (!(mv.enemyId in zoneOverrides)) {
        zoneOverrides[mv.enemyId] = mv.fromZoneId
      }
    }
  }

  const head = queue[0]
  if (head.kind === 'zombie_movement') {
    const activeMoveFromZones: Record<string, string> = {}
    for (const mv of head.moves) {
      activeMoveFromZones[mv.enemyId] = mv.fromZoneId
      zoneOverrides[mv.enemyId] = mv.toZoneId
    }
    return {
      zoneOverrides,
      activeMoveFromZones,
      activeWaveKey: head.id,
    }
  }

  return {
    zoneOverrides,
    activeMoveFromZones: {},
    activeWaveKey: null,
  }
}

/**
 * Retorna os IDs de zumbis recém-spawnados pertencentes a etapas FUTURAS da fila de
 * revelação, para que cada spawn revele seus zumbis no tabuleiro somente quando a
 * câmera centralizar aquela zona e comprar sua carta.
 */
export function computeHiddenSpawnEnemyIds(
  queue: readonly RoundPresentationItem[],
): ReadonlySet<string> {
  if (queue.length <= 1) return new Set<string>()
  const revealedNow = new Set<string>()
  const head = queue[0]
  if (head && (head.kind === 'spawn_card' || head.kind === 'necromancer')) {
    for (const id of head.revealedEnemyIds) {
      revealedNow.add(id)
    }
  }
  const hidden = new Set<string>()
  for (let i = 1; i < queue.length; i++) {
    const item = queue[i]
    if (item.kind === 'spawn_card' || item.kind === 'necromancer') {
      for (const id of item.revealedEnemyIds) {
        if (!revealedNow.has(id)) {
          hidden.add(id)
        }
      }
    }
  }
  return hidden
}

/**
 * Converte ataques, movimentos em ondas (1ª ação + 2ª ação de Corredores) e cartas de
 * spawn compradas (Normal, Double Spawn x2/x4, Necromante e Ativação Extra) em uma fila
 * ordenada em 3 atos para exibição sobre o tabuleiro 3D.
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

  // ATO 1 — Ataques dos Zumbis (rolagens de armadura + ataques sem armadura / que ignoram armadura)
  const unarmoredByKey = new Map<
    string,
    {
      zoneId: string
      survivorName: string
      attackCount: number
      totalDamage: number
      remainingHealth: number
      armorIgnored: boolean
    }
  >()

  for (const atk of input.enemyAttacks ?? []) {
    const survivorName = input.survivorNamesById?.[atk.targetSurvivorId] ?? atk.targetSurvivorId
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
        zoneId: atk.zoneId,
        survivorName,
        armorTarget: atk.armorThreshold,
        rolls: atk.armorRolls,
      })
    } else {
      const key = `${atk.zoneId}::${atk.targetSurvivorId}`
      const prev = unarmoredByKey.get(key)
      if (prev) {
        prev.attackCount += 1
        prev.totalDamage += atk.damageApplied
        prev.remainingHealth = Math.min(prev.remainingHealth, atk.remainingHealth)
        prev.armorIgnored = prev.armorIgnored || Boolean(atk.armorIgnored)
      } else {
        unarmoredByKey.set(key, {
          zoneId: atk.zoneId,
          survivorName,
          attackCount: 1,
          totalDamage: atk.damageApplied,
          remainingHealth: atk.remainingHealth,
          armorIgnored: Boolean(atk.armorIgnored),
        })
      }
    }
  }

  for (const group of unarmoredByKey.values()) {
    items.push({
      id: nextId('attack'),
      kind: 'zombie_attack',
      zoneId: group.zoneId,
      survivorName: group.survivorName,
      attackCount: group.attackCount,
      totalDamage: group.totalDamage,
      remainingHealth: group.remainingHealth,
      armorIgnored: group.armorIgnored,
      killed: group.remainingHealth <= 0,
    })
  }

  // ATO 2 — Movimentação da Horda (Onda 1: movimento geral; Onda 2: 2ª ação de Corredores)
  const allMoves = (input.enemyMoves ?? []).filter(mv => mv.fromZoneId !== mv.toZoneId)
  const firstActionMoves = allMoves.filter(mv => mv.step !== 'runner_second_action')
  const runnerSecondMoves = allMoves.filter(mv => mv.step === 'runner_second_action')
  const waveEntries: { wave: ZombieMovementWave; moves: readonly SoloEnemyMoveRecord[] }[] = []
  if (firstActionMoves.length > 0) {
    waveEntries.push({ wave: 'first_action', moves: firstActionMoves })
  }
  if (runnerSecondMoves.length > 0) {
    waveEntries.push({ wave: 'runner_second_action', moves: runnerSecondMoves })
  }
  waveEntries.forEach((entry, idx) => {
    const involvedZones = new Set<string>()
    for (const mv of entry.moves) {
      involvedZones.add(mv.fromZoneId)
      involvedZones.add(mv.toZoneId)
    }
    const involvedZoneIds = [...involvedZones]
    items.push({
      id: nextId(entry.wave === 'runner_second_action' ? 'move-runner' : 'move-horde'),
      kind: 'zombie_movement',
      wave: entry.wave,
      waveIndex: idx + 1,
      waveTotal: waveEntries.length,
      zoneId: entry.moves[0].toZoneId,
      involvedZoneIds,
      moves: entry.moves,
    })
  })

  // ATO 3 — Cartas de Spawn (agrupa Double Spawn com as cartas seguintes)
  const drawn = input.drawnCards ?? []
  let i = 0
  while (i < drawn.length) {
    const entry = drawn[i]
    const card = entry.card

    if (card.category === 'double_spawn') {
      const doubleEntries: DebugDrawnCardView[] = []
      while (i < drawn.length && drawn[i].card.category === 'double_spawn') {
        doubleEntries.push(drawn[i])
        i += 1
      }
      const totalMultiplier: 2 | 4 = doubleEntries.length >= 2 ? 4 : 2

      // Cada ponto de spawn onde saiu Entrada em Dobro ganha seu próprio passo
      // centralizando a câmera ali (0 zumbis na zona de origem)
      doubleEntries.forEach((dblEntry, idx) => {
        const stepMultiplier: 2 | 4 = idx >= 1 ? 4 : 2
        items.push({
          id: nextId('double-origin'),
          kind: 'spawn_card',
          zoneId: dblEntry.zoneId,
          activeLevel: dblEntry.dangerLevel,
          zoneLabel: `Zona ${dblEntry.zoneId}`,
          cards: [toSpawnCardData(dblEntry.card)],
          multiplier: stepMultiplier,
          doubleSpawnStage: 'origin',
          revealedEnemyIds: [],
        })
      })

      // Em seguida, o próximo ponto de spawn recebe as cartas multiplicadas (×2 ou ×4)
      const followCards: PresentationSpawnCardData[] = []
      const collectedEnemyIds: string[] = []
      let targetZone: string | null = null
      let activeLevel = entry.dangerLevel
      while (
        i < drawn.length &&
        followCards.length < totalMultiplier &&
        drawn[i].card.category !== 'double_spawn'
      ) {
        const nextEntry = drawn[i]
        if (targetZone !== null && nextEntry.zoneId !== targetZone) break
        targetZone = nextEntry.zoneId
        activeLevel = nextEntry.dangerLevel
        followCards.push(toSpawnCardData(nextEntry.card))
        for (const eid of nextEntry.spawnedEnemyIds ?? []) {
          collectedEnemyIds.push(eid)
        }
        i += 1
      }
      if (followCards.length > 0 && targetZone) {
        items.push({
          id: nextId('double-target'),
          kind: 'spawn_card',
          zoneId: targetZone,
          activeLevel,
          zoneLabel: `Zona ${targetZone}`,
          cards: followCards,
          multiplier: totalMultiplier,
          doubleSpawnStage: 'target',
          revealedEnemyIds: [...new Set(collectedEnemyIds)],
        })
      }
      continue
    }

    if (card.category === 'necromancer') {
      const nextEntry = drawn[i + 1]
      const hasInlineEscort = Boolean(nextEntry && nextEntry.zoneId === entry.zoneId)
      const escortText = nextEntry
        ? `${nextEntry.card.id}: ${nextEntry.effectSummary}`
        : '1 carta imediata na Zona de Spawn do Necromante'
      const revealedEnemyIds = [
        ...(entry.spawnedEnemyIds ?? []),
        ...(hasInlineEscort ? (nextEntry?.spawnedEnemyIds ?? []) : []),
      ]
      items.push({
        id: nextId('necro'),
        kind: 'necromancer',
        zoneId: entry.zoneId,
        zoneLabel: `Zona ${entry.zoneId}`,
        bonusEscortText: escortText,
        activeNecromancersCount: Math.max(1, input.activeNecromancersCount ?? 1),
        revealedEnemyIds: [...new Set(revealedEnemyIds)],
      })
      if (hasInlineEscort) {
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
          zoneId: entry.zoneId,
          zombieTypeLabel: `${getEnemyTypeLabelPt(effect.enemyTypeId)}s`,
          reason: `Carta ${card.id} (${entry.dangerLevel.toUpperCase()}): todos os ${getEnemyTypeLabelPt(effect.enemyTypeId)}s no tabuleiro ativam novamente!`,
        })
      } else {
        items.push({
          id: nextId('spawn-blue'),
          kind: 'spawn_card',
          zoneId: entry.zoneId,
          activeLevel: entry.dangerLevel,
          zoneLabel: `Zona ${entry.zoneId}`,
          cards: [toSpawnCardData(card)],
          multiplier: 1,
          revealedEnemyIds: [...(entry.spawnedEnemyIds ?? [])],
        })
      }
      i += 1
      continue
    }

    items.push({
      id: nextId('spawn'),
      kind: 'spawn_card',
      zoneId: entry.zoneId,
      activeLevel: entry.dangerLevel,
      zoneLabel: `Zona ${entry.zoneId}`,
      cards: [toSpawnCardData(card)],
      multiplier: 1,
      revealedEnemyIds: [...(entry.spawnedEnemyIds ?? [])],
    })
    i += 1
  }

  // Extra Activations disparadas por esgotamento de miniaturas ou não cobertas acima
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

  // Numera sequencialmente os passos de Spawn (ex.: Spawn 1/3, 2/3, 3/3)
  const spawnStepsTotal = items.filter(
    it => it.kind === 'spawn_card' || it.kind === 'necromancer',
  ).length
  if (spawnStepsTotal === 0) return items

  let spawnStepCounter = 0
  return items.map(item => {
    if (item.kind === 'spawn_card' || item.kind === 'necromancer') {
      spawnStepCounter += 1
      return {
        ...item,
        spawnStepIndex: spawnStepCounter,
        spawnStepTotal: spawnStepsTotal,
      }
    }
    return item
  })
}
