import {
  canUseTypedFreeAction,
  getSurvivorFreeActions,
  getUnlockedSkills,
} from '../characters/index.ts'
import { COMBAT_ERROR_CODES } from '../combat/index.ts'
import { INVENTORY_ERROR_CODES } from '../inventory/index.ts'
import {
  compareIds,
  getAccessibleZones,
  NAVIGATION_ERROR_CODES,
} from '../navigation/index.ts'
import type {
  ActionAvailability,
  BoardProjectionInput,
  BoardViewModel,
  CharacterSheetProjectionInput,
  CharacterSheetViewModel,
  DoorBadgeView,
  EquippedItemView,
  ZoneViewModel,
} from './types.ts'

/**
 * Projeta o estado do motor em um `BoardViewModel` pronto para Canvas 2D / Three.js / React,
 * destacando destinos acessíveis, zona selecionada e contagem de aglomerações (C02).
 */
export function projectBoardView(input: BoardProjectionInput): BoardViewModel {
  const { navigation, activeEntityId, selectedZoneId, mission, enemies = [] } = input
  const activeEntity = activeEntityId ? navigation.entities[activeEntityId] : undefined
  const accessibleSet = new Set(
    activeEntity
      ? getAccessibleZones(navigation.graph, activeEntity.zoneId)
      : [],
  )

  const entitiesByZone = new Map<string, string[]>()
  for (const entity of Object.values(navigation.entities)) {
    const list = entitiesByZone.get(entity.zoneId) ?? []
    list.push(entity.id)
    entitiesByZone.set(entity.zoneId, list)
  }

  const enemiesByZone = new Map<string, string[]>()
  for (const enemy of enemies) {
    if (enemy.health <= 0) continue
    const list = enemiesByZone.get(enemy.zoneId) ?? []
    list.push(enemy.id)
    enemiesByZone.set(enemy.zoneId, list)
  }

  const litSet = new Set(mission?.litZones ?? [])
  const beaconSet = new Set(mission?.activeBeaconZones ?? [])

  const sortedZoneIds = Object.keys(navigation.graph.zones).sort(compareIds)
  const zones: ZoneViewModel[] = []
  let totalMiniaturesOnBoard = 0

  for (const zoneId of sortedZoneIds) {
    const zone = navigation.graph.zones[zoneId]
    const entityIds = (entitiesByZone.get(zoneId) ?? []).sort(compareIds)
    const enemyIds = (enemiesByZone.get(zoneId) ?? []).sort(compareIds)
    const totalMiniatures = entityIds.length + enemyIds.length
    totalMiniaturesOnBoard += totalMiniatures

    const doors: DoorBadgeView[] = Object.values(navigation.graph.doors)
      .filter(d => d.zones[0] === zoneId || d.zones[1] === zoneId)
      .sort((a, b) => compareIds(a.id, b.id))
      .map(d => ({
        doorId: d.id,
        state: d.state,
        connectsZoneId: d.zones[0] === zoneId ? d.zones[1] : d.zones[0],
      }))

    const isCrowded = totalMiniatures > 1
    zones.push({
      zoneId,
      tileId: zone.tileId,
      category: zone.category,
      selected: selectedZoneId === zoneId,
      isAccessibleDestination: accessibleSet.has(zoneId),
      isLit: litSet.has(zoneId),
      isBeaconActive: beaconSet.has(zoneId),
      entityIds,
      enemyIds,
      totalMiniatures,
      isCrowded,
      crowdBadge: isCrowded ? `${totalMiniatures} peças` : null,
      doors,
    })
  }

  const selectedZone = zones.find(z => z.selected) ?? null
  return {
    zones,
    selectedZone,
    accessibleDestinationIds: [...accessibleSet].sort(compareIds),
    totalMiniaturesOnBoard,
  }
}

/**
 * Projeta a ficha de personagem completa (vida, ações, XP, pressão, habilidades, inventário
 * e ações disponíveis com motivo de bloqueio) pronta para consulta no desktop e celular (C03).
 */
export function projectCharacterSheet(
  input: CharacterSheetProjectionInput,
): CharacterSheetViewModel {
  const { definition, state, inventory, itemDefinitions, activePlayerId } = input

  const resolveItem = (instance: {
    readonly instanceId: string
    readonly definitionId: string
  }): EquippedItemView => {
    const def = itemDefinitions[instance.definitionId]
    return {
      instanceId: instance.instanceId,
      definitionId: instance.definitionId,
      name: def?.name ?? instance.definitionId,
      category: def?.category ?? 'utility',
    }
  }

  const isActiveTurn =
    activePlayerId === undefined || activePlayerId === state.controllerId
  const hasActions = state.actionsRemaining > 0
  const freePool = getSurvivorFreeActions(state)
  const hasFreeMove =
    canUseTypedFreeAction(freePool, 'move') ||
    (state.pendingHitAndRunMoves ?? 0) > 0 ||
    (state.pendingBlitzMoves ?? 0) > 0
  const hasFreeOpenDoor = canUseTypedFreeAction(freePool, 'open_door')
  const hasFreeSearch = canUseTypedFreeAction(freePool, 'search')
  const hasFreeAttack =
    canUseTypedFreeAction(freePool, 'melee') ||
    canUseTypedFreeAction(freePool, 'ranged') ||
    canUseTypedFreeAction(freePool, 'magic')

  const actionBlock = (hasTypedFree: boolean): string | null =>
    !isActiveTurn
      ? 'Aguarde o seu turno.'
      : !hasActions && !hasTypedFree
        ? 'Sem ações restantes neste turno.'
        : null

  const baseBlock = actionBlock(false)
  const moveBlock = actionBlock(hasFreeMove)
  const openDoorBlock = actionBlock(hasFreeOpenDoor)
  const searchBlock = actionBlock(hasFreeSearch)
  const attackBlock = actionBlock(hasFreeAttack)

  const actions: ActionAvailability[] = [
    {
      action: 'move',
      enabled: moveBlock === null && (input.hasAccessibleMoves ?? true),
      disabledReason:
        moveBlock ??
        (input.hasAccessibleMoves === false ? 'Nenhum destino acessível adjacente.' : null),
    },
    {
      action: 'open_door',
      enabled: openDoorBlock === null && (input.hasAdjacentClosedDoor ?? false),
      disabledReason:
        openDoorBlock ??
        (!input.hasAdjacentClosedDoor ? 'Nenhuma porta fechada adjacente.' : null),
    },
    {
      action: 'search',
      enabled: searchBlock === null && (input.canSearchDeck ?? true),
      disabledReason:
        searchBlock ??
        (input.canSearchDeck === false ? 'Baralho de busca esgotado.' : null),
    },
    {
      action: 'attack',
      enabled: attackBlock === null && (input.hasValidAttackTarget ?? false),
      disabledReason:
        attackBlock ??
        (!input.hasValidAttackTarget ? 'Nenhum alvo válido no alcance/visão.' : null),
    },
    {
      action: 'trade',
      enabled: baseBlock === null && (input.hasAllyInSameZone ?? false),
      disabledReason:
        baseBlock ??
        (!input.hasAllyInSameZone ? 'Nenhum aliado na mesma zona para trocar.' : null),
    },
    {
      action: 'end_turn',
      enabled: isActiveTurn,
      disabledReason: isActiveTurn ? null : 'Aguarde o seu turno.',
    },
  ]

  const unlockedSkills = getUnlockedSkills(definition, state.dangerLevel).map(s => ({
    id: s.id,
    name: s.name,
    description: s.description,
  }))

  return {
    characterId: definition.id,
    name: definition.name,
    controllerId: state.controllerId,
    zoneId: state.zoneId,
    health: state.health,
    maxHealth: state.maxHealth,
    actionsRemaining: state.actionsRemaining,
    xp: state.xp,
    dangerLevel: state.dangerLevel,
    pressureLevel: state.pressureLevel,
    isActiveTurn,
    unlockedSkills,
    hands: inventory.hands.map(resolveItem),
    backpack: inventory.backpack.map(resolveItem),
    armor: inventory.armor ? resolveItem(inventory.armor) : null,
    handCapacity: inventory.handCapacity,
    backpackCapacity: inventory.backpackCapacity,
    actions,
  }
}

const REJECTION_MESSAGES: Readonly<Record<string, string>> = {
  [NAVIGATION_ERROR_CODES.DOOR_CLOSED]: 'A porta está fechada. Abra o portão antes de atravessar.',
  [NAVIGATION_ERROR_CODES.DOOR_LOCKED]: 'Esta porta está trancada.',
  [NAVIGATION_ERROR_CODES.PATH_BLOCKED]: 'Passagem bloqueada por parede ou obstáculo.',
  [NAVIGATION_ERROR_CODES.NOT_ADJACENT]: 'Destino não é adjacente à zona atual.',
  [NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS]: 'Saldo de ações insuficiente para executar esta ação.',
  [NAVIGATION_ERROR_CODES.INVALID_PLAYER]: 'Ação fora do turno ou entidade controlada por outro jogador.',
  [INVENTORY_ERROR_CODES.DECK_EXHAUSTED]: 'Baralho e pilha de descarte esgotados.',
  [INVENTORY_ERROR_CODES.INVENTORY_FULL]: 'Inventário sem espaço disponível.',
  [INVENTORY_ERROR_CODES.NOT_SAME_ZONE]: 'Os personagens precisam estar na mesma zona para trocar.',
  [COMBAT_ERROR_CODES.OUT_OF_RANGE]: 'Alvo fora do alcance da arma equipada.',
  [COMBAT_ERROR_CODES.NO_LINE_OF_SIGHT]: 'Sem linha de visão até o alvo.',
  [COMBAT_ERROR_CODES.TARGET_ALREADY_DEFEATED]: 'Este inimigo já foi derrotado.',
  NO_DOOR_OPENER: 'Equipe uma arma ou ferramenta compatível na mão para abrir portas.',
  NO_WEAPON_EQUIPPED: 'Equipe uma arma ou magia na mão antes de atacar.',
  SEARCH_NOT_IN_BUILDING: 'Só é possível buscar equipamentos dentro de um edifício ou câmara.',
  SEARCH_ZOMBIES_IN_ZONE: 'Não é possível buscar equipamentos com zumbis na mesma zona.',
  SEARCH_ALREADY_USED: 'Este sobrevivente já realizou uma busca neste turno.',
}

export function explainCommandRejection(
  code: string | undefined,
  fallback = 'Ação não permitida no estado atual.',
): string {
  if (!code) return fallback
  return REJECTION_MESSAGES[code] ?? fallback
}
