/* oxlint-disable max-lines-per-function -- Projeção declarativa da matriz de ações disponíveis da ficha */
import {
  canUseTypedFreeAction,
  getSurvivorFreeActions,
  getUnlockedSkills,
} from "../characters/index.ts";
import { COMBAT_ERROR_CODES } from "../combat/index.ts";
import { INVENTORY_ERROR_CODES } from "../inventory/index.ts";
import { compareIds, getAccessibleZones, NAVIGATION_ERROR_CODES } from "../navigation/index.ts";
import type {
  ActionAvailability,
  BoardProjectionInput,
  BoardViewModel,
  CharacterSheetProjectionInput,
  CharacterSheetViewModel,
  DoorBadgeView,
  EquippedItemView,
  ZoneViewModel,
} from "./types.ts";

function sortCopy<T>(items: readonly T[], compareFn: (a: T, b: T) => number): T[] {
  const copy = [...items];
  Array.prototype.sort.call(copy, compareFn);
  return copy;
}

function groupIdsByZone(
  items: Iterable<{ readonly id: string; readonly zoneId: string }>,
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const item of items) {
    const list = map.get(item.zoneId) ?? [];
    list.push(item.id);
    map.set(item.zoneId, list);
  }
  return map;
}

function buildZoneViewModel(
  zoneId: string,
  input: BoardProjectionInput,
  accessibleSet: ReadonlySet<string>,
  entitiesByZone: ReadonlyMap<string, string[]>,
  enemiesByZone: ReadonlyMap<string, string[]>,
  litSet: ReadonlySet<string>,
  beaconSet: ReadonlySet<string>,
): ZoneViewModel {
  const { navigation, selectedZoneId } = input;
  const zone = navigation.graph.zones[zoneId];
  const entityIds = sortCopy(entitiesByZone.get(zoneId) ?? [], compareIds);
  const enemyIds = sortCopy(enemiesByZone.get(zoneId) ?? [], compareIds);
  const totalMiniatures = entityIds.length + enemyIds.length;

  const doors: DoorBadgeView[] = sortCopy(
    Object.values(navigation.graph.doors).filter(
      (d) => d.zones[0] === zoneId || d.zones[1] === zoneId,
    ),
    (a, b) => compareIds(a.id, b.id),
  ).map((d) => ({
    doorId: d.id,
    state: d.state,
    connectsZoneId: d.zones[0] === zoneId ? d.zones[1] : d.zones[0],
  }));

  const isCrowded = totalMiniatures > 1;
  return {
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
  };
}

/**
 * Projeta o estado do motor em um `BoardViewModel` pronto para Canvas 2D / Three.js / React,
 * destacando destinos acessíveis, zona selecionada e contagem de aglomerações (C02).
 */
export function projectBoardView(input: BoardProjectionInput): BoardViewModel {
  const { navigation, activeEntityId, mission, enemies = [] } = input;
  const hasActiveEntityId = activeEntityId !== undefined && activeEntityId !== "";
  const activeEntity = hasActiveEntityId ? navigation.entities[activeEntityId] : undefined;
  const accessibleSet = new Set(
    activeEntity ? getAccessibleZones(navigation.graph, activeEntity.zoneId) : [],
  );

  const entitiesByZone = groupIdsByZone(Object.values(navigation.entities));
  const enemiesByZone = groupIdsByZone(enemies.filter((enemy) => enemy.health > 0));
  const litSet = new Set(mission?.litZones ?? []);
  const beaconSet = new Set(mission?.activeBeaconZones ?? []);

  const sortedZoneIds = sortCopy(Object.keys(navigation.graph.zones), compareIds);
  const zones = sortedZoneIds.map((zoneId) =>
    buildZoneViewModel(
      zoneId,
      input,
      accessibleSet,
      entitiesByZone,
      enemiesByZone,
      litSet,
      beaconSet,
    ),
  );
  const totalMiniaturesOnBoard = zones.reduce((sum, z) => sum + z.totalMiniatures, 0);

  return {
    zones,
    selectedZone: zones.find((z) => z.selected) ?? null,
    accessibleDestinationIds: sortCopy([...accessibleSet], compareIds),
    totalMiniaturesOnBoard,
  };
}

function makeActionEntry(
  action: ActionAvailability["action"],
  block: string | null,
  condition: boolean,
  conditionDisabledReason: string,
): ActionAvailability {
  return {
    action,
    enabled: block === null && condition,
    disabledReason: block ?? (condition ? null : conditionDisabledReason),
  };
}

function buildActionAvailabilities(
  input: CharacterSheetProjectionInput,
  isActiveTurn: boolean,
): ActionAvailability[] {
  const { state } = input;
  const hasActions = state.actionsRemaining > 0;
  const freePool = getSurvivorFreeActions(state);
  const hasFreeMove =
    input.hasFreeMove === true ||
    canUseTypedFreeAction(freePool, "move") ||
    (state.pendingHitAndRunMoves ?? 0) > 0 ||
    (state.pendingBlitzMoves ?? 0) > 0;
  const hasFreeAttack =
    canUseTypedFreeAction(freePool, "melee") ||
    canUseTypedFreeAction(freePool, "ranged") ||
    canUseTypedFreeAction(freePool, "magic");

  const blockReason = (hasTypedFree: boolean): string | null =>
    !isActiveTurn
      ? "Aguarde o seu turno."
      : !hasActions && !hasTypedFree
        ? "Sem ações restantes neste turno."
        : null;

  return [
    makeActionEntry(
      "move",
      blockReason(hasFreeMove),
      input.hasAccessibleMoves ?? true,
      "Nenhum destino acessível adjacente.",
    ),
    makeActionEntry(
      "open_door",
      blockReason(canUseTypedFreeAction(freePool, "open_door")),
      input.hasAdjacentClosedDoor === true,
      "Nenhuma porta fechada adjacente.",
    ),
    makeActionEntry(
      "search",
      blockReason(canUseTypedFreeAction(freePool, "search")),
      input.canSearchDeck ?? true,
      "Baralho de busca esgotado.",
    ),
    makeActionEntry(
      "attack",
      blockReason(hasFreeAttack),
      input.hasValidAttackTarget === true,
      "Nenhum alvo válido no alcance/visão.",
    ),
    makeActionEntry(
      "trade",
      blockReason(false),
      input.hasAllyInSameZone === true,
      "Nenhum aliado na mesma zona para trocar.",
    ),
    {
      action: "end_turn",
      enabled: isActiveTurn,
      disabledReason: isActiveTurn ? null : "Aguarde o seu turno.",
    },
  ];
}

/**
 * Projeta a ficha de personagem completa (vida, ações, XP, pressão, habilidades, inventário
 * e ações disponíveis com motivo de bloqueio) pronta para consulta no desktop e celular (C03).
 */
export function projectCharacterSheet(
  input: CharacterSheetProjectionInput,
): CharacterSheetViewModel {
  const { definition, state, inventory, itemDefinitions, activePlayerId } = input;

  const resolveItem = (instance: {
    readonly instanceId: string;
    readonly definitionId: string;
  }): EquippedItemView => {
    const def = itemDefinitions[instance.definitionId];
    return {
      instanceId: instance.instanceId,
      definitionId: instance.definitionId,
      name: def?.name ?? instance.definitionId,
      category: def?.category ?? "utility",
    };
  };

  const isActiveTurn = activePlayerId === undefined || activePlayerId === state.controllerId;
  const unlockedSkills = getUnlockedSkills(definition, state.dangerLevel).map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
  }));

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
    ...(definition.bodySlotEquipmentId !== undefined
      ? { bodySlotEquipmentId: definition.bodySlotEquipmentId }
      : {}),
    handCapacity: inventory.handCapacity,
    backpackCapacity: inventory.backpackCapacity,
    actions: buildActionAvailabilities(input, isActiveTurn),
  };
}

const REJECTION_MESSAGES: Readonly<Record<string, string>> = {
  [NAVIGATION_ERROR_CODES.DOOR_CLOSED]: "A porta está fechada. Abra o portão antes de atravessar.",
  [NAVIGATION_ERROR_CODES.DOOR_LOCKED]: "Esta porta está trancada.",
  [NAVIGATION_ERROR_CODES.PATH_BLOCKED]: "Passagem bloqueada por parede ou obstáculo.",
  [NAVIGATION_ERROR_CODES.NOT_ADJACENT]: "Destino não é adjacente à zona atual.",
  [NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS]:
    "Saldo de ações insuficiente para executar esta ação.",
  [NAVIGATION_ERROR_CODES.INVALID_PLAYER]:
    "Ação fora do turno ou entidade controlada por outro jogador.",
  [INVENTORY_ERROR_CODES.DECK_EXHAUSTED]: "Baralho e pilha de descarte esgotados.",
  [INVENTORY_ERROR_CODES.INVENTORY_FULL]: "Inventário sem espaço disponível.",
  [INVENTORY_ERROR_CODES.NOT_SAME_ZONE]: "Os personagens precisam estar na mesma zona para trocar.",
  [COMBAT_ERROR_CODES.OUT_OF_RANGE]: "Alvo fora do alcance da arma equipada.",
  [COMBAT_ERROR_CODES.NO_LINE_OF_SIGHT]: "Sem linha de visão até o alvo.",
  [COMBAT_ERROR_CODES.TARGET_ALREADY_DEFEATED]: "Este inimigo já foi derrotado.",
  NO_DOOR_OPENER: "Equipe uma arma ou ferramenta compatível na mão para abrir portas.",
  NO_WEAPON_EQUIPPED: "Equipe uma arma ou magia na mão antes de atacar.",
  SEARCH_NOT_IN_BUILDING: "Só é possível buscar equipamentos dentro de um edifício ou câmara.",
  SEARCH_ZOMBIES_IN_ZONE: "Não é possível buscar equipamentos com zumbis na mesma zona.",
  SEARCH_ALREADY_USED: "Este sobrevivente já realizou uma busca neste turno.",
};

export function explainCommandRejection(
  code: string | undefined,
  fallback = "Ação não permitida no estado atual.",
): string {
  if (code === undefined || code === "") return fallback;
  return REJECTION_MESSAGES[code] ?? fallback;
}
