import {
  awardCharacterXp,
  getSkillsForTrigger,
  recordLightLost,
  type CharacterDefinition,
  type CharacterState,
  type DangerLevel,
} from '../characters/index.ts'
import {
  type AttackKind,
  type WeaponProfile,
} from '../combat/index.ts'
import { activateHorde, type EnemyState } from '../enemies/index.ts'
import type { ItemDefinition } from '../equipment/index.ts'
import {
  checkInventoryConservation,
  discardItem,
  equipItem,
  searchItem,
  unequipItem,
  type InventoryState,
} from '../inventory/index.ts'
import {
  applyMissionCommand,
  evaluateMissionOutcome,
  type MissionState,
} from '../missions/index.ts'
import {
  compareIds,
  getDistance,
  hasLineOfSight,
  moveEntity,
  openDoor,
  type DoorId,
  type NavigationGraph,
  type NavigationState,
  type ZoneId,
} from '../navigation/index.ts'
import { createTrackedSeededRandom } from '../persistence/index.ts'
import { rollDice } from '../random/index.ts'
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
  createPlayableMatch,
} from '../scenarios/index.ts'
import {
  checkPoolConservation,
  resolveSpawn,
  returnSpawnedEnemyToReserve,
  type SpawnState,
} from '../spawning/index.ts'
import type {
  SerializedSoloMatch,
  SoloCombatSummary,
  SoloCommand,
  SoloCommandResult,
  SoloDifficulty,
  SoloDifficultyMeta,
  SoloDoorAttemptSummary,
  SoloEnemyAttackRecord,
  SoloMatchConfig,
  SoloMatchState,
  SoloRoundResolution,
  SoloSpawnedEnemySummary,
} from './types.ts'

export const SOLO_SCHEMA_VERSION = 1 as const

export const SOLO_DIFFICULTY_META: Readonly<Record<SoloDifficulty, SoloDifficultyMeta>> = {
  normal: {
    id: 'normal',
    label: 'Normal',
    summary: 'Hordas equilibradas para explorar o cenário e aprender o ritmo tático.',
    initialWalkersPerZone: 1,
    initialRunners: 0,
    extraSpawnsPerWave: 0,
  },
  veteran: {
    id: 'veteran',
    label: 'Veterano',
    summary: 'Mais zumbis desde a rodada 1 e ondas mais intensas em níveis maiores.',
    initialWalkersPerZone: 1,
    initialRunners: 1,
    extraSpawnsPerWave: 1,
  },
  nightmare: {
    id: 'nightmare',
    label: 'Pesadelo',
    summary: 'Cerco implacável desde o início; exige coordenação precisa do esquadrão.',
    initialWalkersPerZone: 2,
    initialRunners: 1,
    extraSpawnsPerWave: 2,
  },
}

export function getSoloDifficultyMeta(difficulty: SoloDifficulty): SoloDifficultyMeta {
  return SOLO_DIFFICULTY_META[difficulty]
}

export interface DoorOpenerCapability {
  readonly itemId: string
  readonly itemName: string
  readonly mode: 'auto' | 'roll'
  readonly accuracy: number | null
  readonly noisy: boolean
}

export interface SearchEligibility {
  readonly allowed: boolean
  readonly code?: string
  readonly reason?: string
}

interface ExtendedWeaponProfile extends WeaponProfile {
  readonly noisy: boolean
  readonly dual: boolean
  readonly meleeBonusDice: number
}

const DANGER_ORDER: readonly DangerLevel[] = ['blue', 'yellow', 'orange', 'red']

const RANGED_TARGET_PRIORITY: Readonly<Record<string, number>> = {
  walker: 0,
  fatty: 1,
  abomination: 1,
  runner: 2,
  necromancer: 3,
}

function highestDangerLevel(characters: readonly CharacterState[]): DangerLevel {
  let maxRank = 0
  for (const ch of characters) {
    if (ch.health <= 0) continue
    const rank = DANGER_ORDER.indexOf(ch.dangerLevel)
    if (rank > maxRank) {
      maxRank = rank
    }
  }
  return DANGER_ORDER[maxRank] ?? 'blue'
}

function resolveItemDef(
  state: SoloMatchState,
  definitionId: string,
): ItemDefinition | undefined {
  return state.match.equipmentDeck.definitions[definitionId] ?? DEFAULT_ITEM_DEFINITIONS[definitionId]
}

function toWeaponProfile(itemDef: ItemDefinition): ExtendedWeaponProfile | null {
  if (itemDef.category !== 'weapon' && itemDef.category !== 'spell') {
    return null
  }
  const meta = (itemDef.metadata ?? {}) as Record<string, unknown>
  if (meta.enchantment === true) {
    return null
  }
  const minRange = typeof meta.rangeMin === 'number' ? meta.rangeMin : 0
  const maxRange = typeof meta.rangeMax === 'number' ? meta.rangeMax : 0
  const dice = typeof meta.dice === 'number' ? meta.dice : 1
  const accuracy = typeof meta.accuracy === 'number' ? meta.accuracy : 4
  const damage = typeof meta.damage === 'number' ? meta.damage : 1
  const kind: AttackKind =
    itemDef.category === 'spell' ? 'magic' : maxRange > 0 ? 'ranged' : 'melee'
  return {
    id: itemDef.id,
    name: itemDef.name,
    kind,
    minRange,
    maxRange,
    dice,
    accuracy,
    damage,
    actionCost: 1,
    requiresLineOfSight: maxRange > 0,
    noisy: Boolean(itemDef.noisy),
    dual: Boolean(meta.dual),
    meleeBonusDice: typeof meta.meleeBonusDice === 'number' ? meta.meleeBonusDice : 0,
  }
}

export function getEquippedWeaponProfiles(
  inventory: InventoryState | undefined,
  definitions: Readonly<Record<string, ItemDefinition>> = DEFAULT_ITEM_DEFINITIONS,
): readonly ExtendedWeaponProfile[] {
  if (!inventory) return []
  const profiles: ExtendedWeaponProfile[] = []
  const seen = new Set<string>()
  for (const handItem of inventory.hands) {
    const def = definitions[handItem.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[handItem.definitionId]
    if (!def) continue
    const profile = toWeaponProfile(def)
    if (profile && !seen.has(profile.id)) {
      seen.add(profile.id)
      profiles.push(profile)
    }
  }
  return profiles
}

/**
 * Avalia os equipamentos nas mãos do sobrevivente conforme Zombicide: Black Plague:
 * - Machado / Martelo: abertura automática (`auto`), barulhenta.
 * - Espadas / Adaga: exige rolagem de dado 4+ (`roll`), silenciosa na Adaga e barulhenta nas Espadas.
 * - Arcos, Bestas, Feitiços e mãos vazias: não abrem portas (`null`).
 */
export function getBestDoorOpener(
  inventory: InventoryState | undefined,
  definitions: Readonly<Record<string, ItemDefinition>> = DEFAULT_ITEM_DEFINITIONS,
): DoorOpenerCapability | null {
  if (!inventory) return null
  let best: DoorOpenerCapability | null = null

  for (const handItem of inventory.hands) {
    const def = definitions[handItem.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[handItem.definitionId]
    if (!def) continue
    const meta = (def.metadata ?? {}) as Record<string, unknown>
    if (meta.opensDoor !== true) continue

    const rawMode = meta.doorOpenMode
    const mode: 'auto' | 'roll' = rawMode === 'auto' ? 'auto' : 'roll'
    const accuracy = mode === 'roll' ? (typeof meta.doorAccuracy === 'number' ? meta.doorAccuracy : 4) : null
    const noisy = typeof meta.doorNoisy === 'boolean' ? meta.doorNoisy : true

    const candidate: DoorOpenerCapability = {
      itemId: def.id,
      itemName: def.name,
      mode,
      accuracy,
      noisy,
    }

    if (
      best === null ||
      (candidate.mode === 'auto' && best.mode === 'roll') ||
      (candidate.mode === best.mode && !candidate.noisy && best.noisy)
    ) {
      best = candidate
    }
  }

  return best
}

function getActiveParticipant(state: SoloMatchState) {
  const found = state.match.participants.find(p => p.playerId === state.match.activePlayerId)
  return found ?? state.match.participants[0]
}

function syncNavigationEntities(
  navigation: NavigationState,
  characters: Readonly<Record<string, CharacterState>>,
  activePlayerId?: string,
): NavigationState {
  const nextEntities = { ...navigation.entities }
  for (const [charId, charState] of Object.entries(characters)) {
    const existing = nextEntities[charId]
    if (existing) {
      nextEntities[charId] = {
        ...existing,
        zoneId: charState.zoneId,
        actionsRemaining: charState.actionsRemaining,
      }
    }
  }
  return {
    ...navigation,
    ...(activePlayerId !== undefined ? { activePlayerId } : {}),
    entities: nextEntities,
  }
}

function addNoise(
  noiseByZone: Readonly<Record<ZoneId, number>> | undefined,
  zoneId: ZoneId,
  amount = 1,
): Readonly<Record<ZoneId, number>> {
  const next = { ...(noiseByZone ?? {}) }
  next[zoneId] = (next[zoneId] ?? 0) + amount
  return next
}

function hasFreeMoveAvailable(
  state: SoloMatchState,
  characterId: string,
): boolean {
  if (state.match.freeMoveUsedByChar?.[characterId]) return false
  const def = state.match.characterDefinitions[characterId]
  const ch = state.match.characters[characterId]
  if (!def || !ch) return false
  const skills = getSkillsForTrigger(ch, def, 'before_move')
  return skills.some(s => s.effect.kind === 'free_move' && s.effect.value > 0)
}

export function getMovementCostForZone(
  state: SoloMatchState,
  characterId: string,
  targetZoneId: ZoneId,
): {
  readonly baseCost: number
  readonly zombiePenalty: number
  readonly usesFreeMove: boolean
  readonly apCost: number
} {
  const originZone =
    state.match.navigation.entities[characterId]?.zoneId ??
    state.match.characters[characterId]?.zoneId ??
    ''
  const zombiesInOrigin = state.match.enemies.filter(
    e => e.health > 0 && e.zoneId === originZone,
  ).length
  const baseCost = 1 + zombiesInOrigin
  const freeAvailable = hasFreeMoveAvailable(state, characterId)
  const usesFreeMove = freeAvailable && targetZoneId !== originZone
  const apCost = usesFreeMove ? Math.max(0, baseCost - 1) : baseCost
  return {
    baseCost,
    zombiePenalty: zombiesInOrigin,
    usesFreeMove,
    apCost,
  }
}

export function getAdjacentClosedDoors(
  state: SoloMatchState,
  characterId?: string,
): readonly DoorId[] {
  const activeId = characterId ?? getActiveParticipant(state).characterId
  const zoneId =
    state.match.navigation.entities[activeId]?.zoneId ??
    state.match.characters[activeId]?.zoneId
  if (!zoneId) return []

  return Object.values(state.match.navigation.graph.doors)
    .filter(d => d.state === 'closed' && (d.zones[0] === zoneId || d.zones[1] === zoneId))
    .map(d => d.id)
    .sort(compareIds)
}

export function canSurvivorSearch(
  state: SoloMatchState,
  characterId?: string,
): SearchEligibility {
  const activeId = characterId ?? getActiveParticipant(state).characterId
  const ch = state.match.characters[activeId]
  if (!ch || ch.health <= 0) {
    return { allowed: false, code: 'INVALID_ACTOR', reason: 'Sobrevivente derrotado.' }
  }
  const zoneId = state.match.navigation.entities[activeId]?.zoneId ?? ch.zoneId
  const zone = state.match.navigation.graph.zones[zoneId]
  if (!zone || (zone.category !== 'building' && zone.category !== 'vault')) {
    return {
      allowed: false,
      code: 'SEARCH_NOT_IN_BUILDING',
      reason: 'Só é possível buscar equipamentos dentro de cômodos de edifícios (não na rua).',
    }
  }
  const hasZombiesInZone = state.match.enemies.some(e => e.health > 0 && e.zoneId === zoneId)
  if (hasZombiesInZone) {
    return {
      allowed: false,
      code: 'SEARCH_ZOMBIES_IN_ZONE',
      reason: 'Não é possível buscar equipamentos enquanto houver zumbis na mesma zona.',
    }
  }
  if (state.match.searchedThisTurnByChar?.[activeId]) {
    return {
      allowed: false,
      code: 'SEARCH_ALREADY_USED',
      reason: 'Cada sobrevivente só pode realizar 1 ação de Busca por turno.',
    }
  }
  if (
    state.match.equipmentDeck.drawPile.length === 0 &&
    state.match.equipmentDeck.discardPile.length === 0
  ) {
    return {
      allowed: false,
      code: 'DECK_EXHAUSTED',
      reason: 'Baralho de equipamentos esgotado.',
    }
  }
  return { allowed: true }
}

export function getValidAttackTargetIds(
  state: SoloMatchState,
  characterId?: string,
  weaponId?: string,
): readonly string[] {
  const activeId = characterId ?? getActiveParticipant(state).characterId
  const inv = state.match.inventories[activeId]
  const weapons = getEquippedWeaponProfiles(inv, state.match.equipmentDeck.definitions)
  if (weapons.length === 0) return []

  const selectedWeapons = weaponId
    ? weapons.filter(w => w.id === weaponId)
    : weapons
  if (selectedWeapons.length === 0) return []

  const attackerZone =
    state.match.navigation.entities[activeId]?.zoneId ??
    state.match.characters[activeId]?.zoneId
  if (!attackerZone) return []

  const validIds: string[] = []
  for (const enemy of state.match.enemies) {
    if (enemy.health <= 0) continue
    const dist = getDistance(state.match.navigation.graph, attackerZone, enemy.zoneId)
    if (dist === null || !Number.isFinite(dist)) continue

    const reachableByAny = selectedWeapons.some(weapon => {
      if (dist < weapon.minRange || dist > weapon.maxRange) return false
      if (weapon.requiresLineOfSight && dist > 0) {
        return hasLineOfSight(state.match.navigation.graph, attackerZone, enemy.zoneId, {
          maxRange: weapon.maxRange,
        })
      }
      return true
    })

    if (reachableByAny) {
      validIds.push(enemy.id)
    }
  }

  return validIds.sort(compareIds)
}

function collectBuildingComponent(
  graph: NavigationGraph,
  seedZoneIds: readonly ZoneId[],
): readonly ZoneId[] {
  const visited = new Set<ZoneId>()
  const queue: ZoneId[] = []

  for (const id of seedZoneIds) {
    const zone = graph.zones[id]
    if (zone && (zone.category === 'building' || zone.category === 'vault')) {
      visited.add(id)
      queue.push(id)
    }
  }

  while (queue.length > 0) {
    const current = queue.pop()!
    for (const conn of Object.values(graph.connections)) {
      if (conn.passage !== 'open') continue
      const next = conn.from === current ? conn.to : conn.to === current ? conn.from : null
      if (!next || visited.has(next)) continue
      const nextZone = graph.zones[next]
      if (nextZone && (nextZone.category === 'building' || nextZone.category === 'vault')) {
        visited.add(next)
        queue.push(next)
      }
    }
  }

  return [...visited].sort(compareIds)
}

function computeBonusActions(def: CharacterDefinition, charState: CharacterState): number {
  const skills = getSkillsForTrigger(charState, def, 'on_turn_start')
  let bonus = 0
  for (const skill of skills) {
    if (skill.effect.kind === 'bonus_actions') {
      bonus += skill.effect.value
    }
  }
  return bonus
}

function computeDamageReduction(def: CharacterDefinition, charState: CharacterState): number {
  const skills = getSkillsForTrigger(charState, def, 'before_damage')
  let reduction = 0
  for (const skill of skills) {
    if (skill.effect.kind === 'damage_reduction') {
      reduction += skill.effect.value
    }
  }
  return reduction
}

function computeAttackModifiers(
  def: CharacterDefinition,
  charState: CharacterState,
  weaponKind: AttackKind,
): {
  readonly diceBonus: number
  readonly accuracyModifier: number
} {
  const skills = getSkillsForTrigger(charState, def, 'before_attack')
  let diceBonus = 0
  let accuracyModifier = 0
  for (const skill of skills) {
    const text = `${skill.id} ${skill.name}`.toLowerCase()
    const meleeOnly = text.includes('melee') || text.includes('corpo a corpo')
    const rangedOnly = text.includes('ranged') || text.includes('distância') || text.includes('distancia')
    const magicOnly = text.includes('magic') || text.includes('magia') || text.includes('spell')

    if (meleeOnly && weaponKind !== 'melee') continue
    if (rangedOnly && weaponKind !== 'ranged') continue
    if (magicOnly && weaponKind !== 'magic') continue

    if (skill.effect.kind === 'bonus_dice') {
      diceBonus += skill.effect.value
    } else if (skill.effect.kind === 'accuracy_modifier') {
      accuracyModifier += skill.effect.value
    }
  }
  return { diceBonus, accuracyModifier }
}

function resolveArmorSave(
  inventory: InventoryState | undefined,
  definitions: Readonly<Record<string, ItemDefinition>>,
  rngNext: () => number,
  ignoresArmor: boolean,
): {
  readonly saved: boolean
  readonly rolls: readonly number[]
  readonly threshold: number | null
} {
  if (ignoresArmor || !inventory) {
    return { saved: false, rolls: [], threshold: null }
  }

  let bestThreshold: number | null = null
  let hasShieldReroll = false

  const checkItem = (defId: string, isArmorSlot: boolean) => {
    const def = definitions[defId] ?? DEFAULT_ITEM_DEFINITIONS[defId]
    const meta = (def?.metadata ?? {}) as Record<string, unknown>
    const armorRoll = typeof meta.armorRoll === 'number' ? meta.armorRoll : null
    if (armorRoll !== null) {
      if (bestThreshold === null || armorRoll < bestThreshold) {
        bestThreshold = armorRoll
      }
    }
    if (!isArmorSlot && meta.shieldReroll === true) {
      hasShieldReroll = true
    }
  }

  if (inventory.armor) {
    checkItem(inventory.armor.definitionId, true)
  }
  for (const item of inventory.hands) {
    checkItem(item.definitionId, false)
  }

  if (bestThreshold === null) {
    return { saved: false, rolls: [], threshold: null }
  }

  const firstRoll = rollDice(1, rngNext, { sides: 6, accuracy: bestThreshold })
  if (firstRoll.hits > 0) {
    return { saved: true, rolls: firstRoll.rolls, threshold: bestThreshold }
  }

  // Escudo na mão permite rerrolar falha de outra armadura equipada
  if (hasShieldReroll && inventory.armor) {
    const reroll = rollDice(1, rngNext, { sides: 6, accuracy: bestThreshold })
    return {
      saved: reroll.hits > 0,
      rolls: [...firstRoll.rolls, ...reroll.rolls],
      threshold: bestThreshold,
    }
  }

  return { saved: false, rolls: firstRoll.rolls, threshold: bestThreshold }
}

function syncMissionSurvivors(
  mission: MissionState,
  state: SoloMatchState['match'],
): MissionState {
  const nextSurvivors: Record<string, MissionState['survivors'][string]> = {}
  for (const p of state.participants) {
    const ch = state.characters[p.characterId]
    const entity = state.navigation.entities[p.characterId]
    nextSurvivors[p.characterId] = {
      id: p.characterId,
      zoneId: entity?.zoneId ?? state.missionDefinition.startZoneId,
      alive: ch.health > 0,
    }
  }
  return {
    ...mission,
    survivors: nextSurvivors,
  }
}

function spawnEnemyWave(params: {
  readonly spawning: SpawnState
  readonly existingEnemies: readonly EnemyState[]
  readonly enemyDefinitions: SoloMatchState['match']['enemyDefinitions']
  readonly spawnZones: readonly string[]
  readonly dangerLevel: DangerLevel
  readonly difficulty: SoloDifficulty
  readonly rngNext: () => number
}): {
  readonly spawning: SpawnState
  readonly enemies: readonly EnemyState[]
  readonly spawned: readonly SoloSpawnedEnemySummary[]
  readonly exhaustedTypes: readonly string[]
} {
  let spawning = params.spawning
  const enemies = [...params.existingEnemies]
  const spawned: SoloSpawnedEnemySummary[] = []
  const exhaustedTypes: string[] = []
  const meta = SOLO_DIFFICULTY_META[params.difficulty]

  if (params.spawnZones.length === 0) {
    return { spawning, enemies, spawned, exhaustedTypes }
  }

  for (const zoneId of params.spawnZones) {
    const roll = Math.floor(params.rngNext() * 6) + 1
    let typeId = 'walker'
    let count = 1 + meta.extraSpawnsPerWave

    if (params.dangerLevel === 'blue') {
      typeId = roll >= 6 && params.difficulty !== 'normal' ? 'runner' : 'walker'
      count = Math.max(1, 1 + (meta.extraSpawnsPerWave > 0 && roll >= 5 ? 1 : 0))
    } else if (params.dangerLevel === 'yellow') {
      typeId = roll >= 5 ? 'runner' : 'walker'
      count = 1 + (roll >= 4 ? 1 : 0) + (meta.extraSpawnsPerWave > 0 ? 1 : 0)
    } else if (params.dangerLevel === 'orange') {
      typeId = roll === 6 ? 'fatty' : roll >= 4 ? 'runner' : 'walker'
      count = typeId === 'fatty' ? 1 : 2 + meta.extraSpawnsPerWave
    } else {
      typeId = roll === 6 ? 'abomination' : roll >= 5 ? 'fatty' : roll >= 3 ? 'runner' : 'walker'
      count = typeId === 'abomination' ? 1 : 2 + meta.extraSpawnsPerWave
    }

    const res = resolveSpawn(spawning, {
      typeId,
      zoneId,
      count,
      exhaustionPolicy: 'partial_and_extra_activation',
    })
    if (res.ok) {
      spawning = res.state
      for (const rec of res.spawnedEnemies) {
        const def = params.enemyDefinitions[rec.typeId]
        enemies.push({
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
          health: def?.maxHealth ?? 1,
        })
        spawned.push({
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
        })
      }
      if ((res.shortage > 0 || res.extraActivationTriggered) && !exhaustedTypes.includes(typeId)) {
        exhaustedTypes.push(typeId)
      }
    }
  }

  return { spawning, enemies, spawned, exhaustedTypes }
}

/**
 * Cria uma partida Single Player pura, determinística e pronta para jogar,
 * com 1 a 6 sobreviventes controlados pelo mesmo jogador e onda inicial de inimigos.
 */
export function createSoloMatch(config: SoloMatchConfig): SoloMatchState {
  const difficulty: SoloDifficulty = config.difficulty ?? 'normal'
  const meta = SOLO_DIFFICULTY_META[difficulty]

  const requestedIds =
    config.characterIds.length > 0
      ? config.characterIds
      : DEFAULT_CHARACTER_CATALOG.slice(0, 3).map(c => c.id)

  if (requestedIds.length < 1 || requestedIds.length > 6) {
    throw new Error('Modo single player aceita entre 1 e 6 sobreviventes.')
  }

  const uniqueIds = new Set(requestedIds)
  if (uniqueIds.size !== requestedIds.length) {
    throw new Error('Não é permitido selecionar sobreviventes duplicados no modo single player.')
  }

  const seed = Number.isInteger(config.seed) ? (config.seed as number) : 2026
  const participants = requestedIds.map((characterId, idx) => ({
    playerId: `solo-${idx + 1}`,
    characterId,
  }))

  const baseMatch = createPlayableMatch({
    scenarioId: config.scenarioId,
    seed,
    participants,
    matchId: config.matchId ?? `solo-${String(config.scenarioId)}-${seed}`,
  })

  // Spawna onda inicial nas zonas de spawn respeitando o estoque finito
  let spawning = baseMatch.spawning
  const initialEnemies: EnemyState[] = []
  const activeSpawnZones = baseMatch.spawnZones.slice(0, 2)

  for (const zoneId of activeSpawnZones) {
    const walkerSpawn = resolveSpawn(spawning, {
      typeId: 'walker',
      zoneId,
      count: meta.initialWalkersPerZone,
      exhaustionPolicy: 'cap_to_available',
    })
    if (walkerSpawn.ok) {
      spawning = walkerSpawn.state
      for (const rec of walkerSpawn.spawnedEnemies) {
        initialEnemies.push({
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
          health: baseMatch.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
        })
      }
    }
  }

  if (meta.initialRunners > 0 && baseMatch.spawnZones.length > 0) {
    const runnerZone = baseMatch.spawnZones[baseMatch.spawnZones.length - 1]
    const runnerSpawn = resolveSpawn(spawning, {
      typeId: 'runner',
      zoneId: runnerZone,
      count: meta.initialRunners,
      exhaustionPolicy: 'cap_to_available',
    })
    if (runnerSpawn.ok) {
      spawning = runnerSpawn.state
      for (const rec of runnerSpawn.spawnedEnemies) {
        initialEnemies.push({
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
          health: baseMatch.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
        })
      }
    }
  }

  const poolCheck = checkPoolConservation(spawning)
  if (!poolCheck.valid) {
    throw new Error(`Falha de conservação de miniaturas no setup solo: ${poolCheck.violations.join(' | ')}`)
  }

  const cardCheck = checkInventoryConservation(
    baseMatch.equipmentDeck,
    Object.values(baseMatch.inventories),
    baseMatch.conservation.expectedEquipmentCards,
  )
  if (!cardCheck.valid) {
    throw new Error(`Falha de conservação de cartas no setup solo.`)
  }

  return {
    mode: 'singleplayer',
    difficulty,
    match: {
      ...baseMatch,
      spawning,
      enemies: initialEnemies,
    },
    rngCallsConsumed: 0,
    stats: {
      enemiesEliminated: 0,
      totalXpEarned: 0,
      searchesPerformed: 0,
      doorsOpened: 0,
      roundsCompleted: 0,
    },
    lastCombat: null,
    lastDoorAttempt: null,
    lastRoundResolution: null,
  }
}

/**
 * Despacha um comando no modo Single Player preservando todas as invariantes do motor
 * e as regras oficiais de Zombicide: Black Plague.
 */
export function dispatchSoloCommand(
  state: SoloMatchState,
  command: SoloCommand,
): SoloCommandResult {
  if (state.match.mission.status !== 'in_progress') {
    return {
      ok: false,
      state,
      errorCode: 'MATCH_ALREADY_ENDED',
      message: `A partida já foi encerrada (${state.match.mission.status === 'victory' ? 'Vitória' : 'Derrota'}).`,
    }
  }

  const activeParticipant = getActiveParticipant(state)
  const activeCharId = activeParticipant.characterId
  const activeChar = state.match.characters[activeCharId]
  const activeDef = state.match.characterDefinitions[activeCharId]
  const actorName = activeDef?.name ?? activeParticipant.displayName

  // --- MOVER ---
  if (command.type === 'move') {
    const moveCost = getMovementCostForZone(state, activeCharId, command.targetZoneId)
    if (activeChar.actionsRemaining < moveCost.apCost) {
      const reason =
        moveCost.zombiePenalty > 0
          ? `${actorName} precisa de ${moveCost.apCost} PA para sair desta zona (${moveCost.zombiePenalty} zumbi(s) bloqueando), mas possui apenas ${activeChar.actionsRemaining} PA.`
          : `${actorName} não tem ações restantes neste turno.`
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: reason,
      }
    }

    // Garante que navigation.entities esteja 100% sincronizado com characters antes de validar o movimento
    const syncedNav = syncNavigationEntities(
      state.match.navigation,
      state.match.characters,
      state.match.activePlayerId,
    )

    const res = moveEntity(
      syncedNav,
      {
        commandId: `solo-move-${state.match.revision + 1}`,
        entityId: activeCharId,
        playerId: state.match.activePlayerId,
        targetZoneId: command.targetZoneId,
      },
      {
        defaultCost: moveCost.apCost,
      },
    )

    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_MOVE',
        message: res.errorMessage ?? 'Movimento inválido.',
      }
    }

    const spent = Math.max(0, moveCost.apCost)
    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        zoneId: command.targetZoneId,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - spent),
      },
    }

    const nextNav = syncNavigationEntities(res.state, nextCharacters, state.match.activePlayerId)
    const nextFreeMoveUsed = moveCost.usesFreeMove
      ? { ...(state.match.freeMoveUsedByChar ?? {}), [activeCharId]: true }
      : state.match.freeMoveUsedByChar

    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: nextNav,
      characters: nextCharacters,
      freeMoveUsedByChar: nextFreeMoveUsed,
    }

    const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase)
    const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

    const nextState: SoloMatchState = {
      ...state,
      match: {
        ...nextMatchBase,
        mission: outcome.state,
      },
    }

    const suffix =
      outcome.state.status === 'victory'
        ? ` Vitória: ${outcome.state.outcomeReason ?? 'Missão concluída!'}`
        : ''
    const costLabel = moveCost.usesFreeMove && spent === 0
      ? 'movimento gratuito'
      : `-${spent} ação`

    return {
      ok: true,
      state: nextState,
      message: `${actorName} moveu para ${command.targetZoneId} (${costLabel}).${suffix}`,
    }
  }

  // --- ABRIR PORTA (Regras Oficiais Black Plague: equipamento, rolagem/automático, barulho, revelação e spawn) ---
  if (command.type === 'open_door') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes neste turno.`,
      }
    }

    const door = state.match.navigation.graph.doors[command.doorId]
    if (!door) {
      return {
        ok: false,
        state,
        errorCode: 'INVALID_DOOR',
        message: `Porta "${command.doorId}" não encontrada.`,
      }
    }
    if (door.state === 'open') {
      return {
        ok: false,
        state,
        errorCode: 'DOOR_ALREADY_OPEN',
        message: `A porta "${command.doorId}" já está aberta.`,
      }
    }
    if (door.state === 'locked') {
      return {
        ok: false,
        state,
        errorCode: 'DOOR_LOCKED',
        message: `A porta "${command.doorId}" está trancada.`,
      }
    }

    const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    if (door.zones[0] !== actorZone && door.zones[1] !== actorZone) {
      return {
        ok: false,
        state,
        errorCode: 'NOT_ADJACENT',
        message: `${actorName} precisa estar adjacente à porta para abri-la.`,
      }
    }

    const inv = state.match.inventories[activeCharId]
    const opener = getBestDoorOpener(inv, state.match.equipmentDeck.definitions)
    if (!opener) {
      return {
        ok: false,
        state,
        errorCode: 'NO_DOOR_OPENER',
        message: `${actorName} não possui equipamento nas mãos capaz de abrir portas (equipe uma arma corpo a corpo como Espada, Adaga, Machado ou Martelo).`,
      }
    }

    const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
    let rolls: readonly number[] = []
    let opened = true

    if (opener.mode === 'roll') {
      const accuracy = opener.accuracy ?? 4
      const rollRes = rollDice(1, rng.next, { sides: 6, accuracy })
      rolls = rollRes.rolls
      opened = rollRes.hits > 0
    }

    const nextNoise = opener.noisy
      ? addNoise(state.match.noiseByZone, actorZone, 1)
      : (state.match.noiseByZone ?? {})

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
      },
    }

    // Tentativa malsucedida: consome 1 ação, gera barulho (se ruidoso), mas a porta continua fechada
    if (!opened) {
      const syncedNav = syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      )
      const attempt: SoloDoorAttemptSummary = {
        attemptId: `solo-door-${state.match.revision + 1}`,
        actorId: activeCharId,
        actorName,
        doorId: command.doorId,
        itemId: opener.itemId,
        itemName: opener.itemName,
        mode: opener.mode,
        rolls,
        accuracy: opener.accuracy,
        opened: false,
        noisy: opener.noisy,
        noiseZoneId: opener.noisy ? actorZone : null,
        revealedZones: [],
        spawnedEnemies: [],
      }

      return {
        ok: true,
        state: {
          ...state,
          rngCallsConsumed: rng.checkpoint().callsConsumed,
          match: {
            ...state.match,
            revision: state.match.revision + 1,
            navigation: syncedNav,
            characters: nextCharacters,
            noiseByZone: nextNoise,
          },
          lastDoorAttempt: attempt,
        },
        doorAttempt: attempt,
        message: `${actorName} tentou arrombar a porta com ${opener.itemName} (dado: [${rolls.join(', ')}], precisava ${opener.accuracy}+) e falhou${opener.noisy ? ' — gerou barulho!' : ''} (-1 ação).`,
      }
    }

    // Abertura bem-sucedida: abre a porta no grafo, revela cômodos do edifício e spawna zumbis nos cômodos recém-revelados
    const syncedBeforeOpen = syncNavigationEntities(
      state.match.navigation,
      state.match.characters,
      state.match.activePlayerId,
    )
    const openRes = openDoor(syncedBeforeOpen, {
      commandId: `solo-door-${state.match.revision + 1}`,
      entityId: activeCharId,
      playerId: state.match.activePlayerId,
      doorId: command.doorId,
    })

    if (!openRes.ok) {
      return {
        ok: false,
        state,
        errorCode: openRes.errorCode ?? 'INVALID_DOOR',
        message: openRes.errorMessage ?? 'Não foi possível abrir a porta.',
      }
    }

    const syncedAfterOpen = syncNavigationEntities(
      openRes.state,
      nextCharacters,
      state.match.activePlayerId,
    )

    const buildingZones = collectBuildingComponent(syncedAfterOpen.graph, [
      door.zones[0],
      door.zones[1],
    ])
    const prevRevealed = new Set(state.match.revealedZones ?? [])
    const newlyRevealed = buildingZones.filter(z => !prevRevealed.has(z))
    const nextRevealed = [...new Set([...prevRevealed, ...newlyRevealed])].sort(compareIds)

    let nextSpawning = state.match.spawning
    let nextEnemies = state.match.enemies
    let spawnedInRooms: readonly SoloSpawnedEnemySummary[] = []

    if (newlyRevealed.length > 0) {
      const topDanger = highestDangerLevel(Object.values(nextCharacters))
      const roomSpawnRes = spawnEnemyWave({
        spawning: nextSpawning,
        existingEnemies: nextEnemies,
        enemyDefinitions: state.match.enemyDefinitions,
        spawnZones: newlyRevealed,
        dangerLevel: topDanger,
        difficulty: state.difficulty,
        rngNext: rng.next,
      })
      nextSpawning = roomSpawnRes.spawning
      nextEnemies = roomSpawnRes.enemies
      spawnedInRooms = roomSpawnRes.spawned
    }

    const attempt: SoloDoorAttemptSummary = {
      attemptId: `solo-door-${state.match.revision + 1}`,
      actorId: activeCharId,
      actorName,
      doorId: command.doorId,
      itemId: opener.itemId,
      itemName: opener.itemName,
      mode: opener.mode,
      rolls,
      accuracy: opener.accuracy,
      opened: true,
      noisy: opener.noisy,
      noiseZoneId: opener.noisy ? actorZone : null,
      revealedZones: newlyRevealed,
      spawnedEnemies: spawnedInRooms,
    }

    const rollText = opener.mode === 'roll' ? ` (dado: [${rolls.join(', ')}])` : ' (automático)'
    const spawnText =
      spawnedInRooms.length > 0
        ? ` ${spawnedInRooms.length} zumbi(s) surgiram nos cômodos revelados!`
        : ''
    const noiseText = opener.noisy ? ' Barulho gerado.' : ''

    return {
      ok: true,
      state: {
        ...state,
        rngCallsConsumed: rng.checkpoint().callsConsumed,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncedAfterOpen,
          characters: nextCharacters,
          noiseByZone: nextNoise,
          revealedZones: nextRevealed,
          spawning: nextSpawning,
          enemies: nextEnemies,
        },
        stats: {
          ...state.stats,
          doorsOpened: state.stats.doorsOpened + 1,
        },
        lastDoorAttempt: attempt,
      },
      doorAttempt: attempt,
      message: `${actorName} abriu a porta com ${opener.itemName}${rollText}.${noiseText}${spawnText} (-1 ação).`,
    }
  }

  // --- BUSCAR EQUIPAMENTOS (sem dados; apenas em cômodo sem zumbis, 1x por turno) ---
  if (command.type === 'search') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes neste turno.`,
      }
    }

    const eligibility = canSurvivorSearch(state, activeCharId)
    if (!eligibility.allowed) {
      return {
        ok: false,
        state,
        errorCode: eligibility.code ?? 'SEARCH_NOT_ALLOWED',
        message: eligibility.reason ?? 'Não é possível buscar equipamentos aqui.',
      }
    }

    const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
    const inv = state.match.inventories[activeCharId]
    const hasTorch = inv.hands.some(item => {
      const def = resolveItemDef(state, item.definitionId)
      return Boolean((def?.metadata as Record<string, unknown> | undefined)?.searchBonusCards)
    })

    const drawsTarget = hasTorch ? 2 : 1
    let currentDeck = state.match.equipmentDeck
    let currentInv = inv
    const foundNames: string[] = []

    for (let i = 0; i < drawsTarget; i++) {
      const searchRes = searchItem(currentDeck, currentInv, {
        random: rng.next,
        preferSlot: command.preferSlot ?? 'backpack',
      })
      if (!searchRes.ok || !searchRes.item) {
        if (i === 0) {
          return {
            ok: false,
            state,
            errorCode: searchRes.errorCode ?? 'DECK_EXHAUSTED',
            message: searchRes.errorMessage ?? 'Não foi possível buscar equipamentos nesta zona.',
          }
        }
        break
      }
      currentDeck = searchRes.deck
      currentInv = searchRes.inventory
      const itemDef = resolveItemDef(state, searchRes.item.definitionId)
      foundNames.push(itemDef?.name ?? searchRes.item.definitionId)
    }

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
      },
    }

    const nextState: SoloMatchState = {
      ...state,
      rngCallsConsumed: rng.checkpoint().callsConsumed,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        equipmentDeck: currentDeck,
        inventories: {
          ...state.match.inventories,
          [activeCharId]: currentInv,
        },
        characters: nextCharacters,
        searchedThisTurnByChar: {
          ...(state.match.searchedThisTurnByChar ?? {}),
          [activeCharId]: true,
        },
      },
      stats: {
        ...state.stats,
        searchesPerformed: state.stats.searchesPerformed + 1,
      },
    }

    return {
      ok: true,
      state: nextState,
      message: `${actorName} vasculhou o cômodo e encontrou ${foundNames.join(' e ')} (-1 ação).`,
    }
  }

  // --- EQUIPAR ---
  if (command.type === 'equip') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para equipar.`,
      }
    }
    const res = equipItem(
      state.match.inventories[activeCharId],
      command.instanceId,
      command.targetSlot ?? 'hands',
      state.match.equipmentDeck.definitions,
    )
    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_EQUIP',
        message: res.errorMessage ?? 'Não foi possível equipar o item.',
      }
    }
    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
      },
    }
    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncNavigationEntities(
            state.match.navigation,
            nextCharacters,
            state.match.activePlayerId,
          ),
          inventories: {
            ...state.match.inventories,
            [activeCharId]: res.inventory,
          },
          characters: nextCharacters,
        },
      },
      message: `${actorName} equipou um item (-1 ação).`,
    }
  }

  // --- DESEQUIPAR ---
  if (command.type === 'unequip') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para guardar o item.`,
      }
    }
    const res = unequipItem(state.match.inventories[activeCharId], command.instanceId)
    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_UNEQUIP',
        message: res.errorMessage ?? 'Não foi possível desequipar o item.',
      }
    }
    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
      },
    }
    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncNavigationEntities(
            state.match.navigation,
            nextCharacters,
            state.match.activePlayerId,
          ),
          inventories: {
            ...state.match.inventories,
            [activeCharId]: res.inventory,
          },
          characters: nextCharacters,
        },
      },
      message: `${actorName} guardou o item na mochila (-1 ação).`,
    }
  }

  // --- DESCARTAR ---
  if (command.type === 'discard') {
    const res = discardItem(
      state.match.inventories[activeCharId],
      state.match.equipmentDeck,
      command.instanceId,
    )
    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_DISCARD',
        message: res.errorMessage ?? 'Não foi possível descartar o item.',
      }
    }
    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          equipmentDeck: res.deck ?? state.match.equipmentDeck,
          inventories: {
            ...state.match.inventories,
            [activeCharId]: res.inventory,
          },
        },
      },
      message: `${actorName} descartou um item.`,
    }
  }

  // --- ATACAR (Corpo a Corpo, À Distância, Mágico, Prioridade de Alvos, Barulho, Multi-Kill, Fogo Amigo) ---
  if (command.type === 'attack') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para atacar.`,
      }
    }

    const livingEnemies = state.match.enemies.filter(e => e.health > 0)
    if (livingEnemies.length === 0) {
      return {
        ok: false,
        state,
        errorCode: 'TARGET_NOT_FOUND',
        message: 'Não há inimigos vivos no tabuleiro para atacar.',
      }
    }

    const inv = state.match.inventories[activeCharId]
    const equippedWeapons = getEquippedWeaponProfiles(inv, state.match.equipmentDeck.definitions)
    if (equippedWeapons.length === 0) {
      return {
        ok: false,
        state,
        errorCode: 'NO_WEAPON_EQUIPPED',
        message: `${actorName} precisa ter uma arma ou feitiço de combate equipado nas mãos para atacar.`,
      }
    }

    const attackerZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const chosenWeapon =
      (command.weaponId
        ? equippedWeapons.find(w => w.id === command.weaponId)
        : undefined) ?? equippedWeapons[0]

    const target =
      (command.targetEnemyId
        ? livingEnemies.find(e => e.id === command.targetEnemyId)
        : undefined) ??
      livingEnemies.find(e => {
        const d = getDistance(state.match.navigation.graph, attackerZone, e.zoneId)
        if (d === null || d < chosenWeapon.minRange || d > chosenWeapon.maxRange) return false
        if (chosenWeapon.requiresLineOfSight && d > 0) {
          return hasLineOfSight(state.match.navigation.graph, attackerZone, e.zoneId, {
            maxRange: chosenWeapon.maxRange,
          })
        }
        return true
      }) ??
      livingEnemies[0]

    if (!target) {
      return {
        ok: false,
        state,
        errorCode: 'TARGET_NOT_FOUND',
        message: 'Alvo selecionado não encontrado.',
      }
    }

    // Valida alcance e linha de visão ANTES de consumir RNG ou ações
    const distance = getDistance(state.match.navigation.graph, attackerZone, target.zoneId)
    if (
      distance === null ||
      !Number.isFinite(distance) ||
      distance < chosenWeapon.minRange ||
      distance > chosenWeapon.maxRange
    ) {
      return {
        ok: false,
        state,
        errorCode: 'OUT_OF_RANGE',
        message: `Alvo fora do alcance de ${chosenWeapon.name} (distância ${distance ?? '∞'}, alcance ${chosenWeapon.minRange}–${chosenWeapon.maxRange}).`,
      }
    }

    if (
      chosenWeapon.requiresLineOfSight &&
      distance > 0 &&
      !hasLineOfSight(state.match.navigation.graph, attackerZone, target.zoneId, {
        maxRange: chosenWeapon.maxRange,
      })
    ) {
      return {
        ok: false,
        state,
        errorCode: 'NO_LINE_OF_SIGHT',
        message: `Sem linha de visão até a zona ${target.zoneId}.`,
      }
    }

    // Calcula bônus de dados: Empunhadura Dupla (2 armas idênticas dual), Adaga na outra mão (+1 dado melee), e habilidades
    const sameWeaponInBothHands =
      chosenWeapon.dual &&
      inv.hands.filter(item => item.definitionId === chosenWeapon.id).length >= 2
    const daggerBonus =
      chosenWeapon.kind === 'melee' &&
      chosenWeapon.id !== 'dagger' &&
      inv.hands.some(item => item.definitionId === 'dagger')
        ? 1
        : 0

    const { diceBonus, accuracyModifier } = computeAttackModifiers(
      activeDef,
      activeChar,
      chosenWeapon.kind,
    )
    const baseDice = sameWeaponInBothHands ? chosenWeapon.dice * 2 : chosenWeapon.dice
    const totalDice = Math.max(1, baseDice + daggerBonus + diceBonus)

    const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
    const roll = rollDice(totalDice, rng.next, {
      sides: 6,
      accuracy: chosenWeapon.accuracy,
      modifier: accuracyModifier,
    })

    // Ordena inimigos na zona alvo:
    // - Corpo a corpo: alvo escolhido primeiro, depois restantes da zona
    // - À distância / Mágico: Prioridade de Alvos oficial (Lerdo -> Balofo/Abominação -> Corredor -> Necromante)
    const enemiesInTargetZone = livingEnemies.filter(e => e.zoneId === target.zoneId)
    const orderedTargets =
      chosenWeapon.kind === 'melee'
        ? [
            target,
            ...enemiesInTargetZone
              .filter(e => e.id !== target.id)
              .sort((a, b) => compareIds(a.id, b.id)),
          ]
        : [...enemiesInTargetZone].sort((a, b) => {
            const pa = RANGED_TARGET_PRIORITY[a.typeId] ?? 99
            const pb = RANGED_TARGET_PRIORITY[b.typeId] ?? 99
            if (pa !== pb) return pa - pb
            return compareIds(a.id, b.id)
          })

    let hitsRemaining = roll.hits
    let totalDamage = 0
    let armorBlocked = false
    const eliminatedEnemies: Array<{ readonly id: string; readonly name: string; readonly xp: number }> = []
    const eliminatedIds = new Set<string>()

    for (const enemy of orderedTargets) {
      if (hitsRemaining <= 0) break
      const def = state.match.enemyDefinitions[enemy.typeId]
      const enemyArmor = def?.armor ?? 1
      if (chosenWeapon.damage < enemyArmor) {
        // Em Black Plague, acertos com dano insuficiente não ferem Balofo/Abominação e ainda consomem o acerto (bloqueio de prioridade)
        armorBlocked = true
        hitsRemaining -= 1
        continue
      }
      hitsRemaining -= 1
      totalDamage += chosenWeapon.damage
      eliminatedIds.add(enemy.id)
      eliminatedEnemies.push({
        id: enemy.id,
        name: def?.name ?? enemy.typeId,
        xp: def?.rewardXp ?? 1,
      })
    }

    // Fogo Amigo oficial: em ataques À Distância ou Mágicos numa zona com outro sobrevivente, cada erro acerta um aliado
    let friendlyFireHits = 0
    const nextCharacters: Record<string, CharacterState> = { ...state.match.characters }
    if (chosenWeapon.kind !== 'melee') {
      const alliesInZone = state.match.participants
        .filter(p => p.characterId !== activeCharId)
        .filter(p => {
          const ch = nextCharacters[p.characterId]
          const z = state.match.navigation.entities[p.characterId]?.zoneId ?? ch.zoneId
          return ch.health > 0 && z === target.zoneId
        })
        .sort((a, b) => compareIds(a.characterId, b.characterId))

      const misses = Math.max(0, roll.rolls.length - roll.hits)
      if (alliesInZone.length > 0 && misses > 0) {
        for (let m = 0; m < misses; m++) {
          const victim = alliesInZone[m % alliesInZone.length]
          const victimChar = nextCharacters[victim.characterId]
          if (!victimChar || victimChar.health <= 0) continue
          const save = resolveArmorSave(
            state.match.inventories[victim.characterId],
            state.match.equipmentDeck.definitions,
            rng.next,
            false,
          )
          if (!save.saved) {
            friendlyFireHits += 1
            nextCharacters[victim.characterId] = {
              ...victimChar,
              health: Math.max(0, victimChar.health - chosenWeapon.damage),
            }
          }
        }
      }
    }

    const totalXpGained = eliminatedEnemies.reduce((sum, item) => sum + item.xp, 0)
    const nextAttackerWithXp = awardCharacterXp(activeChar, activeDef, totalXpGained)
    nextCharacters[activeCharId] = {
      ...nextAttackerWithXp,
      actionsRemaining: Math.max(0, nextAttackerWithXp.actionsRemaining - 1),
    }

    let nextSpawning = state.match.spawning
    for (const elim of eliminatedEnemies) {
      nextSpawning = returnSpawnedEnemyToReserve(nextSpawning, elim.id)
    }
    const nextEnemies = state.match.enemies.filter(e => !eliminatedIds.has(e.id))

    const nextNoise = chosenWeapon.noisy
      ? addNoise(state.match.noiseByZone, attackerZone, 1)
      : (state.match.noiseByZone ?? {})

    const primaryTargetDef = state.match.enemyDefinitions[orderedTargets[0]?.typeId ?? target.typeId]
    const primaryTargetName = primaryTargetDef?.name ?? target.typeId
    const primaryEliminated = eliminatedEnemies.length > 0

    const combatSummary: SoloCombatSummary = {
      attackId: `solo-atk-${state.match.revision + 1}`,
      attackerId: activeCharId,
      attackerName: actorName,
      weaponId: chosenWeapon.id,
      weaponName: sameWeaponInBothHands ? `${chosenWeapon.name} (Dupla)` : chosenWeapon.name,
      targetEnemyId: orderedTargets[0]?.id ?? target.id,
      targetName: primaryTargetName,
      rolls: roll.rolls,
      accuracy: Math.max(2, chosenWeapon.accuracy - accuracyModifier),
      hits: roll.hits,
      totalDamage,
      enemyDefeated: primaryEliminated,
      xpGained: totalXpGained,
      eliminatedEnemies: eliminatedEnemies.map(e => ({ id: e.id, name: e.name })),
      armorBlocked,
      friendlyFireHits,
      noisy: chosenWeapon.noisy,
      noiseZoneId: chosenWeapon.noisy ? attackerZone : null,
    }

    const nextNav = syncNavigationEntities(
      state.match.navigation,
      nextCharacters,
      state.match.activePlayerId,
    )

    const nextState: SoloMatchState = {
      ...state,
      rngCallsConsumed: rng.checkpoint().callsConsumed,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: nextNav,
        spawning: nextSpawning,
        enemies: nextEnemies,
        characters: nextCharacters,
        noiseByZone: nextNoise,
      },
      stats: {
        ...state.stats,
        enemiesEliminated: state.stats.enemiesEliminated + eliminatedEnemies.length,
        totalXpEarned: state.stats.totalXpEarned + totalXpGained,
      },
      lastCombat: combatSummary,
    }

    const elimText =
      eliminatedEnemies.length > 0
        ? ` (${eliminatedEnemies.length} eliminado(s), +${totalXpGained} XP!)`
        : armorBlocked
          ? ' (dano insuficiente contra armadura!)'
          : ''
    const ffText = friendlyFireHits > 0 ? ` Fogo amigo: ${friendlyFireHits} ferimento(s) em aliado!` : ''
    const noiseText = chosenWeapon.noisy ? ' [Barulho]' : ''

    return {
      ok: true,
      state: nextState,
      combat: combatSummary,
      message: `${actorName} atacou ${primaryTargetName} com ${combatSummary.weaponName}: [${combatSummary.rolls.join(', ')}] → ${combatSummary.hits} acerto(s)${elimText}${ffText}${noiseText}`,
    }
  }

  // --- INTERAGIR (Farol / Objetivo) ---
  if (command.type === 'interact') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para interagir.`,
      }
    }

    const currentZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const syncedMission = syncMissionSurvivors(state.match.mission, state.match)
    const missionRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
      type: 'LIGHT_BEACON',
      survivorId: activeCharId,
      zoneId: currentZone,
    })

    if (!missionRes.ok) {
      return {
        ok: false,
        state,
        errorCode: missionRes.errorCode ?? 'INTERACT_FAILED',
        message: missionRes.errorMessage ?? 'Não há interação disponível nesta zona.',
      }
    }

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
      },
    }

    const nextState: SoloMatchState = {
      ...state,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        mission: missionRes.state,
        characters: nextCharacters,
      },
    }

    return {
      ok: true,
      state: nextState,
      message: `${actorName} acendeu o farol na zona ${currentZone}!`,
    }
  }

  // --- END TURN (e Fase dos Zumbis + Spawn + Ativação Extra quando a rodada completa) ---
  const livingTurnOrder = state.match.turnOrder.filter(playerId => {
    const p = state.match.participants.find(item => item.playerId === playerId)
    return p ? state.match.characters[p.characterId].health > 0 : false
  })

  if (livingTurnOrder.length === 0) {
    const defeatedMission = evaluateMissionOutcome(
      state.match.missionDefinition,
      syncMissionSurvivors(state.match.mission, state.match),
      true,
    )
    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          mission: defeatedMission.state,
        },
      },
      message: 'Todos os sobreviventes foram derrotados.',
    }
  }

  const currentPos = livingTurnOrder.indexOf(state.match.activePlayerId)
  const nextPos = currentPos === -1 ? 0 : (currentPos + 1) % livingTurnOrder.length
  const wrappedRound = nextPos === 0
  const nextPlayerId = livingTurnOrder[nextPos]
  const nextParticipant = state.match.participants.find(p => p.playerId === nextPlayerId)!

  if (!wrappedRound) {
    const completed = [
      ...new Set([...(state.match.completedTurnPlayerIds ?? []), state.match.activePlayerId]),
    ]
    const nextState: SoloMatchState = {
      ...state,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        activePlayerId: nextPlayerId,
        completedTurnPlayerIds: completed,
        navigation: syncNavigationEntities(
          state.match.navigation,
          state.match.characters,
          nextPlayerId,
        ),
      },
    }
    return {
      ok: true,
      state: nextState,
      message: `Turno de ${actorName} encerrado. Próximo sobrevivente: ${nextParticipant.displayName}.`,
    }
  }

  // --- FASE DOS ZUMBIS ---
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
  const allSpawnZones = [
    ...new Set([...state.match.spawnZones, ...(state.match.necromancerSpawnZones ?? [])]),
  ]

  const livingEnemyRecord = Object.fromEntries(
    state.match.enemies.filter(e => e.health > 0).map(e => [e.id, e]),
  )
  const survivorRecord = Object.fromEntries(
    state.match.participants.map(p => [
      p.characterId,
      {
        id: p.characterId,
        zoneId:
          state.match.navigation.entities[p.characterId]?.zoneId ??
          state.match.missionDefinition.startZoneId,
        health: state.match.characters[p.characterId].health,
      },
    ]),
  )

  const hordeRes = activateHorde({
    graph: state.match.navigation.graph,
    enemies: livingEnemyRecord,
    definitions: state.match.enemyDefinitions,
    survivors: survivorRecord,
    litZones: state.match.mission.litZones,
    noiseByZone: state.match.noiseByZone ?? {},
    spawnZones: allSpawnZones,
  })

  const updatedCharacters: Record<string, CharacterState> = { ...state.match.characters }
  const enemyAttacks: SoloEnemyAttackRecord[] = []
  const extinguishedLights: string[] = []

  const applyHordeDecisions = (
    decisions: typeof hordeRes.decisions,
    enemiesMap: Readonly<Record<string, EnemyState>>,
  ) => {
    for (const decision of decisions) {
      if (decision.action.kind === 'attack_survivor') {
        const targetId = decision.action.targetSurvivorId
        const targetChar = updatedCharacters[targetId]
        const targetDef = state.match.characterDefinitions[targetId]
        const attackingEnemy = enemiesMap[decision.action.enemyId]
        const ignoresArmor = attackingEnemy?.typeId === 'abomination'

        if (targetChar && targetChar.health > 0) {
          const armorSave = resolveArmorSave(
            state.match.inventories[targetId],
            state.match.equipmentDeck.definitions,
            rng.next,
            ignoresArmor,
          )
          const reduction = targetDef ? computeDamageReduction(targetDef, targetChar) : 0
          const applied = armorSave.saved ? 0 : Math.max(0, decision.action.damage - reduction)
          const remainingHealth = Math.max(0, targetChar.health - applied)
          updatedCharacters[targetId] = {
            ...targetChar,
            health: remainingHealth,
          }
          enemyAttacks.push({
            enemyId: decision.action.enemyId,
            targetSurvivorId: targetId,
            zoneId: decision.action.zoneId,
            damageApplied: applied,
            remainingHealth,
            armorRolls: armorSave.rolls,
            armorThreshold: armorSave.threshold,
            blockedByArmor: armorSave.saved,
          })
        }
      } else if (decision.action.kind === 'extinguish_light') {
        if (!extinguishedLights.includes(decision.action.zoneId)) {
          extinguishedLights.push(decision.action.zoneId)
        }
      }
    }
  }

  applyHordeDecisions(hordeRes.decisions, livingEnemyRecord)

  let nextMission = syncMissionSurvivors(state.match.mission, {
    ...state.match,
    characters: updatedCharacters,
  })
  let nextPressure = state.match.pressure

  for (const zoneId of extinguishedLights) {
    const extRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'EXTINGUISH_LIGHT',
      zoneId,
    })
    if (extRes.ok) {
      nextMission = extRes.state
      const pressureRes = recordLightLost(nextPressure, updatedCharacters, 1)
      nextPressure = pressureRes.pressure
      for (const [cid, cstate] of Object.entries(pressureRes.characters)) {
        updatedCharacters[cid] = cstate
      }
    }
  }

  // Spawn de novos inimigos usando RNG rastreável
  const topDanger = highestDangerLevel(Object.values(updatedCharacters))
  const waveRes = spawnEnemyWave({
    spawning: state.match.spawning,
    existingEnemies: Object.values(hordeRes.state.enemies),
    enemyDefinitions: state.match.enemyDefinitions,
    spawnZones: allSpawnZones,
    dangerLevel: topDanger,
    difficulty: state.difficulty,
    rngNext: rng.next,
  })

  // Regra oficial Black Plague: se o estoque de miniaturas de um tipo se esgotar, todos desse tipo no tabuleiro ganham Ativação Extra!
  let finalEnemies: readonly EnemyState[] = waveRes.enemies
  const extraActivations: string[] = []
  let extraActivatedCount = 0

  for (const exhaustedType of waveRes.exhaustedTypes) {
    const matchingEnemies = finalEnemies.filter(e => e.health > 0 && e.typeId === exhaustedType)
    if (matchingEnemies.length === 0) continue

    extraActivations.push(exhaustedType)
    const matchingRecord = Object.fromEntries(matchingEnemies.map(e => [e.id, e]))
    const currentSurvivors = Object.fromEntries(
      state.match.participants.map(p => [
        p.characterId,
        {
          id: p.characterId,
          zoneId:
            state.match.navigation.entities[p.characterId]?.zoneId ??
            state.match.missionDefinition.startZoneId,
          health: updatedCharacters[p.characterId].health,
        },
      ]),
    )
    const extraRes = activateHorde({
      graph: state.match.navigation.graph,
      enemies: matchingRecord,
      definitions: state.match.enemyDefinitions,
      survivors: currentSurvivors,
      litZones: nextMission.litZones,
      noiseByZone: state.match.noiseByZone ?? {},
      spawnZones: allSpawnZones,
    })
    extraActivatedCount += extraRes.activatedEnemyIds.length
    applyHordeDecisions(extraRes.decisions, matchingRecord)

    // Atualiza posições dos zumbis que receberam ativação extra
    finalEnemies = finalEnemies.map(e => extraRes.state.enemies[e.id] ?? e)
  }

  // Re-sincroniza sobreviventes após possíveis ataques de ativação extra
  nextMission = syncMissionSurvivors(nextMission, {
    ...state.match,
    characters: updatedCharacters,
  })

  // Avalia fim da rodada na missão (vitória primeiro, depois derrota)
  const endRoundRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
    type: 'END_ROUND',
  })
  const finalMission = endRoundRes.ok ? endRoundRes.state : nextMission

  // Restaura ações dos sobreviventes vivos para a nova rodada (em characters E navigation.entities!)
  for (const p of state.match.participants) {
    const ch = updatedCharacters[p.characterId]
    const def = state.match.characterDefinitions[p.characterId]
    if (ch && ch.health > 0 && def) {
      updatedCharacters[p.characterId] = {
        ...ch,
        actionsRemaining: def.baseActionsPerTurn + computeBonusActions(def, ch),
      }
    }
  }

  // Encontra primeiro sobrevivente vivo da nova rodada
  const nextLivingPlayerId =
    state.match.turnOrder.find(pid => {
      const p = state.match.participants.find(item => item.playerId === pid)
      return p ? updatedCharacters[p.characterId].health > 0 : false
    }) ?? nextPlayerId

  const syncedNavNewRound = syncNavigationEntities(
    state.match.navigation,
    updatedCharacters,
    nextLivingPlayerId,
  )

  const roundResolution: SoloRoundResolution = {
    roundCompleted: state.match.round,
    nextRound: finalMission.round,
    activatedEnemyCount: hordeRes.activatedEnemyIds.length + extraActivatedCount,
    enemyAttacks,
    extinguishedLights,
    spawnedEnemies: waveRes.spawned,
    extraActivations,
    pressureLevel: nextPressure.level,
    missionStatus: finalMission.status,
  }

  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      round: finalMission.round,
      activePlayerId: nextLivingPlayerId,
      navigation: syncedNavNewRound,
      mission: finalMission,
      pressure: nextPressure,
      characters: updatedCharacters,
      spawning: waveRes.spawning,
      enemies: finalEnemies,
      noiseByZone: {},
      completedTurnPlayerIds: [],
      searchedThisTurnByChar: {},
      freeMoveUsedByChar: {},
    },
    stats: {
      ...state.stats,
      roundsCompleted: state.stats.roundsCompleted + 1,
    },
    lastRoundResolution: roundResolution,
  }

  const attackSummary =
    enemyAttacks.length > 0 ? ` ${enemyAttacks.length} ataque(s) contra sobreviventes.` : ''
  const spawnSummary =
    waveRes.spawned.length > 0 ? ` ${waveRes.spawned.length} reforço(s) surgiram.` : ''
  const extraSummary =
    extraActivations.length > 0 ? ` Ativação extra: ${extraActivations.join(', ')}!` : ''

  return {
    ok: true,
    state: nextState,
    roundResolution,
    message: `Fim da Rodada ${state.match.round}. Fase dos Zumbis (${roundResolution.activatedEnemyCount} ativação(ões)).${attackSummary}${spawnSummary}${extraSummary}`,
  }
}

export function serializeSoloMatch(state: SoloMatchState, savedAt = new Date().toISOString()): string {
  const payload: SerializedSoloMatch = {
    schemaVersion: SOLO_SCHEMA_VERSION,
    savedAt,
    state,
  }
  return JSON.stringify(payload)
}

export function deserializeSoloMatch(raw: string): SoloMatchState {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('JSON de partida single player inválido.')
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as SerializedSoloMatch).schemaVersion !== SOLO_SCHEMA_VERSION ||
    typeof (parsed as SerializedSoloMatch).state !== 'object' ||
    (parsed as SerializedSoloMatch).state === null ||
    (parsed as SerializedSoloMatch).state.mode !== 'singleplayer'
  ) {
    throw new Error('Formato ou versão incompatível de partida single player.')
  }

  return (parsed as SerializedSoloMatch).state
}
