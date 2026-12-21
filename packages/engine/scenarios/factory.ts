/* oxlint-disable max-lines, max-lines-per-function, import/max-dependencies -- Fábrica determinística de partida que orquestra todos os subsistemas do motor em um ponto único */
import { assembleBoardGraph } from "../board/index.ts";
import {
  createCharacterState,
  createPressureState,
  type CharacterDefinition,
  type CharacterState,
} from "../characters/index.ts";
import {
  createEquipmentDeck,
  type CreateDeckEntry,
  type ItemDefinition,
  type ItemInstance,
} from "../equipment/index.ts";
import {
  checkInventoryConservation,
  createInventory,
  type InventoryState,
} from "../inventory/index.ts";
import {
  createMissionState,
  validateMissionDefinition,
  type ColoredDoorDefinition,
  type MissionDefinition,
  type VaultDefinition,
} from "../missions/index.ts";
import {
  compareIds,
  createNavigationState,
  getZone,
  validateGraph,
  type Connection,
  type Door,
  type MovingEntity,
  type NavigationGraph,
  type Zone,
} from "../navigation/index.ts";
import { createSeededRandom } from "../random/index.ts";
import { checkPoolConservation, createSpawnState } from "../spawning/index.ts";
import { getScenarioSpec } from "./catalog.ts";
import {
  computeSpawnScalingRule,
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ENEMY_DEFINITIONS,
  DEFAULT_EQUIPMENT_ENTRIES,
  DEFAULT_ITEM_DEFINITIONS,
  distributeStartingEquipment,
  VAULT_EQUIPMENT_ENTRIES,
} from "./defaults.ts";
import { TILE_DEFINITIONS } from "./tiles.ts";
import type { CreatePlayableMatchInput, MatchParticipant, PlayableMatchState } from "./types.ts";

function createExtraSurvivorDefinition(index: number): CharacterDefinition {
  const id = `extra-survivor-${index}`;
  return {
    id,
    name: `Sobrevivente ${index}`,
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: ["short-sword"],
    skills: [
      {
        id: `${id}-blue-action`,
        name: "+1 dado: Combate",
        description: "Adiciona +1 dado em ataques de combate.",
        trigger: "before_attack",
        unlockAt: "blue",
        effect: { kind: "bonus_dice", value: 1 },
      },
      {
        id: `${id}-yellow-action`,
        name: "+1 Ação",
        description: "+1 ação no início do turno.",
        trigger: "on_turn_start",
        unlockAt: "yellow",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: `${id}-orange-move`,
        name: "+1 Ação Grátis: Movimento",
        description: "1 movimento gratuito por turno.",
        trigger: "before_move",
        unlockAt: "orange",
        effect: { kind: "free_move", value: 1 },
      },
      {
        id: `${id}-red-roll`,
        name: "+1 na Rolagem: Combate",
        description: "+1 em todas as rolagens de combate.",
        trigger: "before_attack",
        unlockAt: "red",
        effect: { kind: "accuracy_modifier", value: 1 },
      },
    ],
  };
}

function resolveParticipants(
  input: CreatePlayableMatchInput,
  catalog: readonly CharacterDefinition[],
): {
  readonly participants: readonly MatchParticipant[];
  readonly definitionsById: Readonly<Record<string, CharacterDefinition>>;
} {
  if (input.participants.length === 0) {
    throw new Error("É necessário ao menos um participante para iniciar a partida.");
  }
  if (catalog.length === 0) {
    throw new Error("Catálogo de personagens não pode ser vazio.");
  }

  const catalogById: Record<string, CharacterDefinition> = {};
  for (const def of catalog) {
    if (Object.hasOwn(catalogById, def.id)) {
      throw new Error(`Personagem duplicado no catálogo: "${def.id}".`);
    }
    catalogById[def.id] = def;
  }

  const usedPlayerIds = new Set<string>();
  const usedCharacterIds = new Set<string>();
  const participants: MatchParticipant[] = [];
  const definitionsById: Record<string, CharacterDefinition> = {};

  // Primeiro reserva explicitamente os characterIds informados para evitar colisão com seleção automática
  for (const p of input.participants) {
    const playerId = p.playerId.trim();
    if (!playerId) {
      throw new Error("playerId não pode ser vazio.");
    }
    if (usedPlayerIds.has(playerId)) {
      throw new Error(`playerId duplicado na partida: "${playerId}".`);
    }
    usedPlayerIds.add(playerId);

    if (p.characterId !== undefined) {
      if (!Object.hasOwn(catalogById, p.characterId)) {
        throw new Error(`Personagem não encontrado no catálogo: "${p.characterId}".`);
      }
      if (usedCharacterIds.has(p.characterId)) {
        throw new Error(`Personagem duplicado entre participantes: "${p.characterId}".`);
      }
      usedCharacterIds.add(p.characterId);
    }
  }

  const autoPool = catalog.filter((def) => !usedCharacterIds.has(def.id));
  let autoCursor = 0;
  let extraIndex = catalog.length + 1;

  for (const p of input.participants) {
    const playerId = p.playerId.trim();
    let selectedDef: CharacterDefinition;

    if (p.characterId !== undefined) {
      selectedDef = catalogById[p.characterId];
    } else if (autoCursor < autoPool.length) {
      selectedDef = autoPool[autoCursor];
      autoCursor++;
      usedCharacterIds.add(selectedDef.id);
    } else {
      // Suporte oficial a 7+ sobreviventes (p. 37): gera sobreviventes adicionais determinísticos sem teto de 6
      while (usedCharacterIds.has(`extra-survivor-${extraIndex}`)) {
        extraIndex++;
      }
      selectedDef = createExtraSurvivorDefinition(extraIndex);
      extraIndex++;
      usedCharacterIds.add(selectedDef.id);
    }

    definitionsById[selectedDef.id] = structuredClone(selectedDef);
    const trimmedDisplayName = p.displayName?.trim();
    participants.push({
      playerId,
      characterId: selectedDef.id,
      displayName:
        trimmedDisplayName !== undefined && trimmedDisplayName !== ""
          ? trimmedDisplayName
          : selectedDef.name,
    });
  }

  return { participants, definitionsById };
}

function resolveColoredDoorId(
  doors: Readonly<Record<string, Door>>,
  cd: ColoredDoorDefinition,
): string | null {
  if (Object.hasOwn(doors, cd.doorId)) return cd.doorId;
  // O assembler gera IDs no formato "<tileId>:door:<localId>", enquanto o catálogo pode usar "<tileId>:<localId>"
  const shortMatch = /^([^:]+):([^:]+)$/.exec(cd.doorId);
  if (shortMatch) {
    const assembledId = `${shortMatch[1]}:door:${shortMatch[2]}`;
    if (Object.hasOwn(doors, assembledId)) return assembledId;
  }
  return null;
}

function attachVaultsAndColoredDoors(
  baseGraph: NavigationGraph,
  vaults: readonly VaultDefinition[] = [],
  coloredDoors: readonly ColoredDoorDefinition[] = [],
): {
  readonly graph: NavigationGraph;
  readonly resolvedColoredDoors: readonly ColoredDoorDefinition[];
} {
  if (vaults.length === 0 && coloredDoors.length === 0) {
    return { graph: baseGraph, resolvedColoredDoors: coloredDoors };
  }

  const zones: Record<string, Zone> = { ...baseGraph.zones };
  const connections: Record<string, Connection> = { ...baseGraph.connections };
  const doors: Record<string, Door> = { ...baseGraph.doors };

  const coloredDoorById = new Map<string, ColoredDoorDefinition>();
  for (const cd of coloredDoors) {
    coloredDoorById.set(cd.doorId, cd);
  }

  for (const vault of vaults) {
    zones[vault.zoneId] = {
      id: vault.zoneId,
      tileId: "vault",
      category: "vault",
      metadata: {
        vaultId: vault.id,
        vaultColor: vault.color,
        searchable: false,
      },
    };

    vault.linkedBoardZones.forEach((boardZoneId, idx) => {
      const doorId = vault.doorIds[idx] ?? `vault-door-${vault.color}-${idx + 1}`;
      const doorDef = coloredDoorById.get(doorId);
      const isLocked = doorDef !== undefined && doorDef.unlockCondition.kind !== "always_openable";

      doors[doorId] = {
        id: doorId,
        state: isLocked ? "locked" : "closed",
        zones: [boardZoneId, vault.zoneId],
        metadata: {
          color: vault.color,
          isVaultDoor: true,
          vaultId: vault.id,
        },
      };

      const connId = `vault-conn:${vault.id}:${idx + 1}`;
      connections[connId] = {
        id: connId,
        from: boardZoneId,
        to: vault.zoneId,
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        bidirectional: true,
        doorId,
        cost: 1,
        metadata: {
          isVaultDoor: true,
          vaultColor: vault.color,
          noLineOfSight: true,
        },
      };
    });
  }

  // Atualiza metadados/estado de portas coloridas não-Vault no grafo e normaliza o doorId
  const resolvedColoredDoors: ColoredDoorDefinition[] = coloredDoors.map((cd) => {
    if (cd.isVaultDoor === true) return cd;
    const resolvedId = resolveColoredDoorId(doors, cd);
    if (resolvedId === null) return cd;
    const existing = doors[resolvedId];
    doors[resolvedId] = {
      ...existing,
      state: cd.unlockCondition.kind === "always_openable" ? existing.state : "locked",
      metadata: {
        ...existing.metadata,
        color: cd.color,
      },
    };
    return resolvedId === cd.doorId ? cd : { ...cd, doorId: resolvedId };
  });

  return {
    graph: { zones, connections, doors },
    resolvedColoredDoors,
  };
}

function buildCompleteDeckEntries(
  baseEntries: readonly CreateDeckEntry[],
  characterDefinitions: Readonly<Record<string, CharacterDefinition>>,
  assignedStartingItems: Readonly<Record<string, readonly ItemInstance[]>>,
  excludeDeckCardIds: readonly string[] = [],
): readonly CreateDeckEntry[] {
  const excludedSet = new Set(excludeDeckCardIds);
  const entries: CreateDeckEntry[] = baseEntries.map((entry) =>
    excludedSet.has(entry.definition.id) ? { definition: entry.definition, copies: 0 } : entry,
  );
  const knownIds = new Set(entries.map((e) => e.definition.id));

  // Registra definições de Vault (com 0 cópias no drawPile) para que artefatos de Vault sejam resolvíveis
  for (const vaultEntry of VAULT_EQUIPMENT_ENTRIES) {
    if (!knownIds.has(vaultEntry.definition.id)) {
      entries.push({ definition: vaultEntry.definition, copies: 0 });
      knownIds.add(vaultEntry.definition.id);
    }
  }

  for (const def of Object.values(characterDefinitions)) {
    for (const itemId of def.startingItemIds) {
      if (!knownIds.has(itemId)) {
        if (!Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, itemId)) {
          throw new Error(
            `Item inicial "${itemId}" do personagem "${def.id}" não possui definição no baralho.`,
          );
        }
        const fallbackDef: ItemDefinition = DEFAULT_ITEM_DEFINITIONS[itemId];
        entries.push({ definition: fallbackDef, copies: 0 });
        knownIds.add(itemId);
      }
    }
  }

  for (const items of Object.values(assignedStartingItems)) {
    for (const item of items) {
      if (!knownIds.has(item.definitionId)) {
        if (!Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, item.definitionId)) {
          throw new Error(
            `Item inicial atribuído "${item.definitionId}" não possui definição no baralho.`,
          );
        }
        const fallbackDef: ItemDefinition = DEFAULT_ITEM_DEFINITIONS[item.definitionId];
        entries.push({ definition: fallbackDef, copies: 0 });
        knownIds.add(item.definitionId);
      }
    }
  }

  return entries;
}

/**
 * Fábrica pura e determinística de partida jogável.
 * Monta o tabuleiro modular, acopla Vaults e portas coloridas, valida grafo e missão,
 * distribui personagens e equipamentos iniciais (cooperativo ou determinístico) com suporte a 1..9+ sobreviventes,
 * embaralha o baralho de equipamentos uma única vez e inicializa as reservas de miniaturas.
 */
export function createPlayableMatch(input: CreatePlayableMatchInput): PlayableMatchState {
  if (!Number.isInteger(input.seed)) {
    throw new TypeError(`Seed inválida para criação de partida: ${String(input.seed)}.`);
  }

  const spec = getScenarioSpec(input.scenarioId);
  const tileDefinitions = input.tileDefinitions ?? TILE_DEFINITIONS;
  const assembled = assembleBoardGraph(tileDefinitions, spec.board.placements);

  if (assembled.mismatches.length > 0) {
    const details = assembled.mismatches.map((m) => m.reason).join(" | ");
    throw new Error(
      `Cenário "${spec.id}" apresentou ${assembled.mismatches.length} mismatch(es) de borda: ${details}`,
    );
  }

  const { graph, resolvedColoredDoors } = attachVaultsAndColoredDoors(
    assembled.graph,
    spec.vaults,
    spec.coloredDoors,
  );
  const graphValidation = validateGraph(graph);
  if (!graphValidation.valid) {
    const details = graphValidation.issues.map((i) => i.message).join(" | ");
    throw new Error(`Grafo inválido no cenário "${spec.id}": ${details}`);
  }

  for (const spawnZoneId of spec.spawnZones) {
    if (!getZone(graph, spawnZoneId)) {
      throw new Error(
        `Zona de spawn "${spawnZoneId}" não existe no grafo do cenário "${spec.id}".`,
      );
    }
  }
  for (const beaconZoneId of spec.beaconZones) {
    if (!getZone(graph, beaconZoneId)) {
      throw new Error(
        `Zona de farol "${beaconZoneId}" não existe no grafo do cenário "${spec.id}".`,
      );
    }
  }
  if (spec.exitZoneId !== null && !getZone(graph, spec.exitZoneId)) {
    throw new Error(
      `Zona de saída "${spec.exitZoneId}" não existe no grafo do cenário "${spec.id}".`,
    );
  }

  const characterCatalog = input.characterCatalog ?? DEFAULT_CHARACTER_CATALOG;
  const { participants, definitionsById } = resolveParticipants(input, characterCatalog);
  const spawnScalingRule = computeSpawnScalingRule(participants.length);

  const missionDefinition: MissionDefinition = {
    id: spec.id,
    level: spec.level,
    name: spec.name,
    description: spec.description,
    experimental: spec.experimental,
    graph,
    startZoneId: spec.startZoneId,
    initialLitZones: [...spec.initialLitZones],
    initialResources: { ...spec.initialResources },
    objective: structuredClone(spec.objective),
    officialQuest: structuredClone(spec.officialQuest),
    ...(spec.objectiveTokens ? { objectiveTokens: structuredClone(spec.objectiveTokens) } : {}),
    ...(spec.coloredDoors ? { coloredDoors: structuredClone(resolvedColoredDoors) } : {}),
    ...(spec.vaults ? { vaults: structuredClone(spec.vaults) } : {}),
    ...(spec.coloredSpawnZones
      ? { coloredSpawnZones: structuredClone(spec.coloredSpawnZones) }
      : {}),
    activeSpawnZones: [...spec.spawnZones],
    necromancerEscapeSpawnLimit: spawnScalingRule.necromancerEscapeSpawnLimit,
  };

  const missionValidation = validateMissionDefinition(missionDefinition);
  if (!missionValidation.valid) {
    throw new Error(
      `Definição de missão inválida no cenário "${spec.id}": ${missionValidation.issues.join(" | ")}`,
    );
  }

  const survivorIds = participants.map((p) => p.characterId);
  const startingDistribution = distributeStartingEquipment(
    survivorIds,
    input.startingEquipmentAssignment,
  );

  const rng = input.random ?? createSeededRandom(input.seed);
  const deckEntries = buildCompleteDeckEntries(
    input.equipmentEntries ?? DEFAULT_EQUIPMENT_ENTRIES,
    definitionsById,
    startingDistribution.assignments,
    input.equipmentEntries ? [] : spec.excludeDeckCardIds,
  );
  const equipmentDeck = createEquipmentDeck(deckEntries, rng);

  const characters: Record<string, CharacterState> = {};
  const inventories: Record<string, InventoryState> = {};
  const navEntities: MovingEntity[] = [];
  let totalStartingItems = 0;

  for (const participant of participants) {
    const def = definitionsById[participant.characterId];
    const charState = createCharacterState(def, {
      controllerId: participant.playerId,
      zoneId: spec.startZoneId,
    });
    characters[def.id] = charState;

    const hands: ItemInstance[] = [];
    const backpack: ItemInstance[] = [];
    let armor: ItemInstance | null = null;

    const assignedItems = startingDistribution.assignments[def.id] ?? [];
    for (const instance of assignedItems) {
      const itemDef = equipmentDeck.definitions[instance.definitionId];
      totalStartingItems++;
      if (itemDef?.equippableInArmorSlot === true && armor === null) {
        armor = instance;
      } else if (hands.length < 2) {
        hands.push(instance);
      } else {
        backpack.push(instance);
      }
    }

    inventories[def.id] = createInventory(def.id, undefined, {
      hands,
      backpack,
      armor,
    });

    navEntities.push({
      id: def.id,
      zoneId: spec.startZoneId,
      actionsRemaining: charState.actionsRemaining,
      controllerId: participant.playerId,
    });
  }

  const expectedEquipmentCards = equipmentDeck.drawPile.length + totalStartingItems;
  const cardConservation = checkInventoryConservation(
    equipmentDeck,
    Object.values(inventories),
    expectedEquipmentCards,
  );
  if (!cardConservation.valid) {
    throw new Error(
      `Falha de conservação de cartas na criação da partida (encontradas=${cardConservation.totalFound}, esperadas=${expectedEquipmentCards}, duplicadas=${cardConservation.duplicateInstanceIds.join(",")}).`,
    );
  }

  const activePlayerId = participants[0].playerId;
  const navigation = createNavigationState({
    graph,
    entities: navEntities,
    activePlayerId,
  });

  const baseMission = createMissionState(missionDefinition, survivorIds);
  const mission =
    spawnScalingRule.additionalSpawnTokens > 0
      ? {
          ...baseMission,
          activeSpawnTokenCount:
            (baseMission.activeSpawnTokenCount ?? spec.spawnZones.length) +
            spawnScalingRule.additionalSpawnTokens,
        }
      : baseMission;

  const spawning = createSpawnState(spec.initialResources);
  const poolCheck = checkPoolConservation(spawning);
  if (!poolCheck.valid) {
    throw new Error(`Falha de conservação de miniaturas: ${poolCheck.violations.join(" | ")}`);
  }

  const doorIds = Object.keys(graph.doors);
  Array.prototype.sort.call(doorIds, compareIds);
  const trimmedMatchId = input.matchId?.trim();
  const matchId =
    trimmedMatchId !== undefined && trimmedMatchId !== ""
      ? trimmedMatchId
      : `${spec.id}-seed-${input.seed}`;

  return {
    matchId,
    scenarioNumber: spec.number,
    scenarioId: spec.id,
    seed: input.seed,
    revision: 0,
    phase: "player_turn",
    round: mission.round,
    activePlayerId,
    turnOrder: participants.map((p) => p.playerId),
    board: {
      cols: spec.board.cols,
      rows: spec.board.rows,
      tileFaces: [...spec.tileFaces],
      placements: spec.board.placements.map((p) => ({ ...p })),
      zonesLayout: assembled.zonesLayout,
      crossTileConnectionsCount: assembled.crossTileConnectionsCount,
      mismatches: assembled.mismatches,
    },
    navigation,
    missionDefinition,
    mission,
    pressure: createPressureState(spec.id),
    participants,
    characterDefinitions: definitionsById,
    characters,
    inventories,
    equipmentDeck,
    spawnZones: [...spec.spawnZones],
    spawnScalingRule,
    beaconZones: [...spec.beaconZones],
    exitZoneId: spec.exitZoneId,
    doorIds,
    enemyDefinitions: structuredClone(DEFAULT_ENEMY_DEFINITIONS),
    spawning,
    enemies: [],
    conservation: {
      expectedEquipmentCards,
      expectedMiniaturesByType: { ...spec.initialResources },
    },
    noiseByZone: {},
    revealedZones: (() => {
      const ids = Object.values(graph.zones)
        .filter(
          (z) => (z.category !== "building" && z.category !== "vault") || z.id === spec.startZoneId,
        )
        .map((z) => z.id);
      Array.prototype.sort.call(ids, compareIds);
      return ids;
    })(),
    completedTurnPlayerIds: [],
    searchedThisTurnByChar: {},
    freeMoveUsedByChar: {},
  };
}
