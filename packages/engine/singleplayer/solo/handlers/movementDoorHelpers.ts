import type { CharacterState } from "../../../characters/index.ts";
import type { EnemyState } from "../../../enemies/index.ts";
import { compareIds, type NavigationState, type ZoneId } from "../../../navigation/index.ts";
import { resolveBuildingSpawn } from "../../../spawning/index.ts";
import { sortImmutable } from "../../sortHelper.ts";
import type {
  SoloCommand,
  SoloCommandResult,
  SoloDoorAttemptSummary,
  SoloDrawnSpawnCardRecord,
  SoloMatchState,
  SoloSpawnedEnemySummary,
} from "../../types.ts";
import { collectBuildingComponent } from "../queries.ts";
import { highestDangerLevel, syncNavigationEntities } from "../stateSync.ts";
import { getBestDoorOpener, type DoorOpenerCapability } from "../weapons.ts";
import type { SoloCommandContext } from "./context.ts";
import { buildDrawnSpawnCards } from "./turnRoundPhaseHelpers.ts";

export type DoorValidationResult =
  | { readonly ok: false; readonly errorCode: string; readonly message: string }
  | {
      readonly ok: true;
      readonly door: SoloMatchState["match"]["navigation"]["graph"]["doors"][string];
      readonly coloredDoorDef:
        | NonNullable<SoloMatchState["match"]["missionDefinition"]["coloredDoors"]>[number]
        | undefined;
      readonly isColoredUnlocked: boolean;
      readonly actorZone: ZoneId;
      readonly opener: DoorOpenerCapability;
    };

function checkDoorLockAndAdjacency(
  state: SoloMatchState,
  doorId: string,
  door: SoloMatchState["match"]["navigation"]["graph"]["doors"][string],
  ctx: SoloCommandContext,
) {
  const coloredDoorDef = (state.match.missionDefinition.coloredDoors ?? []).find(
    (d) => d.doorId === doorId,
  );
  const isColoredUnlocked =
    coloredDoorDef !== undefined &&
    (coloredDoorDef.unlockCondition.kind === "always_openable" ||
      (state.match.mission.unlockedDoorIds ?? []).includes(doorId));
  if (door.state === "locked" && !isColoredUnlocked) {
    return {
      error: {
        ok: false as const,
        errorCode: "DOOR_LOCKED",
        message: `A porta "${doorId}" está trancada até cumprir o objetivo correspondente da Quest.`,
      },
    };
  }
  const actorZone =
    state.match.navigation.entities[ctx.activeCharId]?.zoneId ?? ctx.activeChar.zoneId;
  if (door.zones[0] !== actorZone && door.zones[1] !== actorZone) {
    return {
      error: {
        ok: false as const,
        errorCode: "NOT_ADJACENT",
        message: `${ctx.actorName} precisa estar adjacente à porta para abri-la.`,
      },
    };
  }
  return { coloredDoorDef, isColoredUnlocked, actorZone };
}

export function validateDoorOpenRequest(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "open_door" }>,
  ctx: SoloCommandContext,
): DoorValidationResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx;
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes neste turno.`,
    };
  }
  const door = state.match.navigation.graph.doors[command.doorId];
  if (door === undefined) {
    return {
      ok: false,
      errorCode: "INVALID_DOOR",
      message: `Porta "${command.doorId}" não encontrada.`,
    };
  }
  if (door.state === "open") {
    return {
      ok: false,
      errorCode: "DOOR_ALREADY_OPEN",
      message: `A porta "${command.doorId}" já está aberta.`,
    };
  }
  const checked = checkDoorLockAndAdjacency(state, command.doorId, door, ctx);
  if ("error" in checked && checked.error !== undefined) return checked.error;
  const opener = getBestDoorOpener(
    state.match.inventories[activeCharId],
    state.match.equipmentDeck.definitions,
    activeDef?.bodySlotEquipmentId,
  );
  if (opener === null) {
    return {
      ok: false,
      errorCode: "NO_DOOR_OPENER",
      message: `${actorName} não possui equipamento nas mãos capaz de abrir portas (equipe uma arma corpo a corpo como Espada, Adaga, Machado ou Martelo).`,
    };
  }
  return { ok: true, door, ...checked, opener };
}

function createFailedDoorAttempt(
  state: SoloMatchState,
  doorId: string,
  ctx: SoloCommandContext,
  opener: DoorOpenerCapability,
  actorZone: ZoneId,
  rolls: readonly number[],
): SoloDoorAttemptSummary {
  return {
    attemptId: `solo-door-${state.match.revision + 1}`,
    actorId: ctx.activeCharId,
    actorName: ctx.actorName,
    doorId,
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
  };
}

export function buildFailedDoorAttemptResult(params: {
  readonly state: SoloMatchState;
  readonly command: Extract<SoloCommand, { type: "open_door" }>;
  readonly ctx: SoloCommandContext;
  readonly opener: DoorOpenerCapability;
  readonly actorZone: ZoneId;
  readonly rolls: readonly number[];
  readonly nextCharacters: Record<string, CharacterState>;
  readonly nextNoise: Readonly<Record<ZoneId, number>>;
  readonly rngCallsConsumed: number;
}): SoloCommandResult {
  const { state, command, ctx, opener, actorZone, rolls, nextCharacters, nextNoise } = params;
  const attempt = createFailedDoorAttempt(state, command.doorId, ctx, opener, actorZone, rolls);
  return {
    ok: true,
    state: {
      ...state,
      rngCallsConsumed: params.rngCallsConsumed,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        characters: nextCharacters,
        noiseByZone: nextNoise,
      },
      lastDoorAttempt: attempt,
    },
    doorAttempt: attempt,
    message: `${ctx.actorName} tentou arrombar a porta com ${opener.itemName} (dados: [${rolls.join(", ")}], precisava ${opener.accuracy}+) e falhou${opener.noisy ? " — gerou barulho!" : ""} (-1 ação).`,
  };
}

export function computeRevealedBuildingZones(
  state: SoloMatchState,
  syncedAfterOpen: NavigationState,
  doorZones: readonly [ZoneId, ZoneId],
) {
  const buildingZones = collectBuildingComponent(syncedAfterOpen.graph, [
    doorZones[0],
    doorZones[1],
  ]);
  const prevRevealed = new Set(state.match.revealedZones ?? []);
  const newlyRevealed = buildingZones.filter((z) => !prevRevealed.has(z));
  const nextRevealed = sortImmutable([...new Set([...prevRevealed, ...newlyRevealed])], compareIds);
  return { newlyRevealed, nextRevealed };
}

function mapBuildingSpawnedEnemies(
  state: SoloMatchState,
  bRes: ReturnType<typeof resolveBuildingSpawn>,
): EnemyState[] {
  return bRes.spawnedEnemies.map((rec) => {
    const def = state.match.enemyDefinitions[rec.typeId];
    const necroToken =
      rec.typeId === "necromancer"
        ? bRes.spawnTokens.find((t) => t.ownerNecromancerId === rec.id)
        : undefined;
    return {
      id: rec.id,
      typeId: rec.typeId,
      zoneId: rec.zoneId,
      health: def?.maxHealth ?? 1,
      ...(rec.typeId === "necromancer" ? { entrySpawnZoneId: rec.zoneId } : {}),
      ...(necroToken !== undefined ? { necromancerSpawnTokenId: necroToken.id } : {}),
    };
  });
}

export function resolveRevealedBuildingSpawns(params: {
  readonly state: SoloMatchState;
  readonly command: Extract<SoloCommand, { type: "open_door" }>;
  readonly syncedAfterOpen: NavigationState;
  readonly newlyRevealed: readonly ZoneId[];
  readonly nextCharacters: Readonly<Record<string, CharacterState>>;
  readonly rngNext: () => number;
}) {
  const { state, command, syncedAfterOpen, newlyRevealed, nextCharacters, rngNext } = params;
  if (newlyRevealed.length === 0) {
    return {
      nextSpawning: state.match.spawning,
      nextZombieDeck: state.zombieDeck,
      nextSpawnTokens: state.spawnTokens,
      nextEnemies: state.match.enemies,
      spawnedInRooms: [] as SoloSpawnedEnemySummary[],
      skippedVaultZones: [] as readonly ZoneId[],
      drawnSpawnCardIds: [] as readonly string[],
      drawnSpawnCards: [] as readonly SoloDrawnSpawnCardRecord[],
      extraActivationTypes: [] as readonly string[],
    };
  }
  const roomOrder = command.roomOrder;
  const orderedRooms =
    roomOrder !== undefined && roomOrder.length > 0
      ? [
          ...roomOrder.filter((z) => newlyRevealed.includes(z)),
          ...newlyRevealed.filter((z) => !roomOrder.includes(z)),
        ]
      : newlyRevealed;
  const bRes = resolveBuildingSpawn(
    { spawnState: state.match.spawning, deck: state.zombieDeck, spawnTokens: state.spawnTokens },
    orderedRooms,
    {
      dangerLevel: highestDangerLevel(Object.values(nextCharacters)),
      random: rngNext,
      graph: syncedAfterOpen.graph,
    },
  );
  const addedEnemies = mapBuildingSpawnedEnemies(state, bRes);
  return {
    nextSpawning: bRes.spawnState,
    nextZombieDeck: bRes.deck,
    nextSpawnTokens: bRes.spawnTokens,
    nextEnemies: [...state.match.enemies, ...addedEnemies],
    spawnedInRooms: addedEnemies.map((e) => ({ id: e.id, typeId: e.typeId, zoneId: e.zoneId })),
    skippedVaultZones: bRes.skippedVaultZoneIds,
    drawnSpawnCardIds: bRes.drawnCards.map((c) => c.cardId),
    drawnSpawnCards: buildDrawnSpawnCards(bRes),
    extraActivationTypes: bRes.extraActivations.map((ea) => ea.enemyTypeId),
  };
}
