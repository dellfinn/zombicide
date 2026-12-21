import {
  createCharacterState,
  type CharacterDefinition,
  type CharacterState,
} from "../../characters/index.ts";
import type { EquipmentDeck, ItemInstance } from "../../equipment/index.ts";
import { createInventory, type InventoryState } from "../../inventory/index.ts";
import {
  validateMissionDefinition,
  type ColoredDoorDefinition,
  type MissionDefinition,
} from "../../missions/index.ts";
import {
  compareIds,
  getZone,
  validateGraph,
  type MovingEntity,
  type NavigationGraph,
} from "../../navigation/index.ts";
import type { MatchParticipant, ScenarioSpec, SpawnScalingRule } from "../types.ts";

export function validateScenarioGraphAndZones(graph: NavigationGraph, spec: ScenarioSpec): void {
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
}

export function buildValidatedMissionDefinition(
  spec: ScenarioSpec,
  graph: NavigationGraph,
  resolvedColoredDoors: readonly ColoredDoorDefinition[],
  spawnScalingRule: SpawnScalingRule,
): MissionDefinition {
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

  return missionDefinition;
}

export function initializeParticipantEntities(params: {
  readonly participants: readonly MatchParticipant[];
  readonly definitionsById: Readonly<Record<string, CharacterDefinition>>;
  readonly startZoneId: string;
  readonly assignments: Readonly<Record<string, readonly ItemInstance[]>>;
  readonly equipmentDeck: EquipmentDeck;
}): {
  readonly characters: Record<string, CharacterState>;
  readonly inventories: Record<string, InventoryState>;
  readonly navEntities: MovingEntity[];
  readonly totalStartingItems: number;
} {
  const characters: Record<string, CharacterState> = {};
  const inventories: Record<string, InventoryState> = {};
  const navEntities: MovingEntity[] = [];
  let totalStartingItems = 0;

  for (const participant of params.participants) {
    const def = params.definitionsById[participant.characterId];
    const charState = createCharacterState(def, {
      controllerId: participant.playerId,
      zoneId: params.startZoneId,
    });
    characters[def.id] = charState;

    const hands: ItemInstance[] = [];
    const backpack: ItemInstance[] = [];
    let armor: ItemInstance | null = null;

    const assignedItems = params.assignments[def.id] ?? [];
    for (const instance of assignedItems) {
      const itemDef = params.equipmentDeck.definitions[instance.definitionId];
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
      zoneId: params.startZoneId,
      actionsRemaining: charState.actionsRemaining,
      controllerId: participant.playerId,
    });
  }

  return { characters, inventories, navEntities, totalStartingItems };
}

export function computeInitialRevealedZones(
  graph: NavigationGraph,
  startZoneId: string,
): readonly string[] {
  const ids = Object.values(graph.zones)
    .filter((z) => (z.category !== "building" && z.category !== "vault") || z.id === startZoneId)
    .map((z) => z.id);
  Array.prototype.sort.call(ids, compareIds);
  return ids;
}
