import { useEffect, useMemo, useRef, useState } from "react";
import { getSurvivorCombatModifiers } from "../../../../packages/engine/characters";
import {
  findShortestPath,
  getDistance,
  hasLineOfSight,
  type DoorId,
  type ZoneId,
} from "../../../../packages/engine/navigation";
import {
  DEFAULT_ITEM_DEFINITIONS,
  TILE_DEFINITIONS,
  type PlayableMatchState,
} from "../../../../packages/engine/scenarios";
import {
  canSurvivorSearch,
  getActivatableSkills,
  getAdjacentClosedDoors,
  getBestDoorOpener,
  getEquippedWeaponProfiles,
  getInteractableEnemyIds,
  getMovementCostForZone,
  getTradeEligibleAllies,
  getValidAttackTargetIds,
  hasFreeMoveAvailable,
  planMultiStepMove,
} from "../../../../packages/engine/singleplayer";
import {
  projectBoardView,
  projectCharacterSheet,
  type CharacterSheetViewModel,
} from "../../../../packages/engine/view";
import { resolveEnemyVariantAsset, resolveEntryUrls } from "../visual/assets";
import { equippedModels } from "../visual/assets/assetRegistry";
import {
  DEFAULT_REFERENCE_TEXTURES,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  buildBoardZonesWorldBounds,
  computeBoardBounds,
  createBoardTilesFromPlacements,
  type BoardBounds,
  type ZoneWorldBounds,
} from "../visual/board";
import {
  deserializeSortedSetKey,
  resolveCachedMatchFloorPlan,
  serializeSortedSetKey,
} from "./floorPlanMemo";
import {
  TILE_ZONE_REGIONS_BY_FACE,
  computeEdgeMidpoint,
  resolveBoardDoorPlacement,
  type EdgeMidpointResult,
} from "../visual/effects";
import { useReducedMotion } from "../visual/effects/Atmosphere";
import { useBoardEffects } from "../visual/effects/EventEffects";
import { darkInteriorZones, darkInteriors } from "../visual/effects/roomLight";
import type { EnemyVisualInstance } from "../visual/enemies";
import {
  SPAWN_REVEAL_DELAY_MS,
  computeHiddenSpawnEnemyIds,
  computePresentationEnemyState,
} from "../visual/studio/RoundEventPresentation";
import {
  DEFAULT_MINIATURE_BASE_RADIUS,
  DEFAULT_PLAYER_COLORS,
  SURVIVOR_MODEL_PRESETS,
  buildSurvivorOccupiedSlotsByZone,
  type SurvivorVisualEntry,
} from "../visual/survivors";
import { resolveGameCursor } from "../visual/ui/cursor";
import {
  getEnchantmentDisplayName,
  getEnchantmentTargetSurvivorIds,
  getEnchantmentTargetZoneIds,
} from "./enchantmentHelpers";
import { resolvePresentationGate } from "./presentationGate";
import { resolveSurvivorPathWaypoints } from "./helpers";
import { getRepulseDestinationZoneIds, getRepulseTargetZoneIds } from "./repulseHelpers";
import type { GameTableState } from "./useGameTableState";
import { buildVaultZoneBounds, expandBoundsForVaults } from "./vaultHelpers";
import {
  buildMissionStatusView,
  computeAttackPriorityHint,
  computeContextualInteraction,
  computeModeHint,
  resolveEffectiveExitZoneId,
} from "./viewModelHelpers";
import {
  formatAttackModeBadge,
  getCharacterWeaponPreference,
  resolveActiveAttackWeapon,
} from "./weaponSelection";

const PRESET_KEYS = Object.keys(SURVIVOR_MODEL_PRESETS);

export interface DoorPlacementView {
  readonly doorId: DoorId;
  readonly state: "open" | "closed" | "locked";
  readonly color: "neutral" | "blue" | "green";
  readonly fromZoneId: ZoneId;
  readonly toZoneId: ZoneId;
  readonly fromZone: ZoneWorldBounds;
  readonly toZone: ZoneWorldBounds;
  readonly placement: EdgeMidpointResult;
}

export interface NoiseEntryView {
  readonly zoneId: ZoneId;
  readonly count: number;
  readonly bounds: ZoneWorldBounds;
}

export function useGameTableViewModels(params: {
  readonly state: GameTableState;
  readonly roomCode?: string | null;
  readonly initialMatch?: PlayableMatchState;
}) {
  const { state, roomCode, initialMatch } = params;
  const {
    soloState,
    match,
    scenarioSpec,
    emitAudio,
    interactionMode,
    activeSkillId,
    repulsePending,
    enchantmentTargetPending,
    enemyMovements,
    survivorMovePaths,
    movementSeq,
    presentationQueue,
    diceRoll,
    selectedZoneId,
    hoveredZoneId,
    hoveredEnemyId,
    selectedCharacterId,
    targetedEnemyId,
    weaponPreferencesByChar,
    isDraggingBoard,
    floorManifest,
  } = state;

  const boardTiles = useMemo(
    () =>
      createBoardTilesFromPlacements(
        match.board.placements,
        TILE_DEFINITIONS,
        DEFAULT_REFERENCE_TEXTURES,
        { tileSize: DEFAULT_TILE_SIZE },
      ),
    [match.board.placements],
  );

  const floorPlan = useMemo(
    () => resolveCachedMatchFloorPlan(match, floorManifest),
    [match, floorManifest],
  );

  const boardBounds = useMemo<BoardBounds>(
    () => computeBoardBounds(boardTiles, DEFAULT_TILE_SIZE, DEFAULT_TILE_THICKNESS),
    [boardTiles],
  );

  const boardZoneBoundsById = useMemo(
    () =>
      buildBoardZonesWorldBounds(TILE_DEFINITIONS, match.board.placements, {
        tileSize: DEFAULT_TILE_SIZE,
        tileThickness: DEFAULT_TILE_THICKNESS,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      }),
    [match.board.placements],
  );

  const vaultZoneBoundsById = useMemo(
    () =>
      buildVaultZoneBounds(match.missionDefinition.vaults ?? [], boardBounds, DEFAULT_TILE_SIZE),
    [match.missionDefinition.vaults, boardBounds],
  );

  const zoneBoundsById = useMemo(
    () => ({ ...boardZoneBoundsById, ...vaultZoneBoundsById }),
    [boardZoneBoundsById, vaultZoneBoundsById],
  );

  const cameraBoardBounds = useMemo(
    () => expandBoundsForVaults(boardBounds, vaultZoneBoundsById),
    [boardBounds, vaultZoneBoundsById],
  );

  const { cues, finish, triggerWaveCue, showCommandEffects } = useBoardEffects(
    match,
    zoneBoundsById,
    {
      suppressAutoWave: presentationQueue.length > 0,
    },
  );

  const activeParticipant = useMemo(
    () =>
      match.participants.find((p) => p.playerId === match.activePlayerId) ?? match.participants[0],
    [match.participants, match.activePlayerId],
  );

  const activeCharacterId = activeParticipant?.characterId ?? selectedCharacterId;
  const activeCharacterName =
    match.characterDefinitions[activeCharacterId]?.name ??
    activeParticipant?.displayName ??
    activeCharacterId;
  const activeCharacterActions = match.characters[activeCharacterId]?.actionsRemaining ?? 0;

  const boardView = useMemo(
    () =>
      projectBoardView({
        navigation: match.navigation,
        activeEntityId: activeCharacterId,
        selectedZoneId,
        mission: match.mission,
        enemies: match.enemies,
      }),
    [match.navigation, match.mission, match.enemies, activeCharacterId, selectedZoneId],
  );

  const activeWeaponProfiles = useMemo(
    () =>
      getEquippedWeaponProfiles(
        match.inventories[activeCharacterId],
        match.equipmentDeck.definitions,
        match.characterDefinitions[activeCharacterId]?.bodySlotEquipmentId,
      ),
    [
      match.inventories,
      match.equipmentDeck.definitions,
      match.characterDefinitions,
      activeCharacterId,
    ],
  );

  const activeWeaponPreference = getCharacterWeaponPreference(
    weaponPreferencesByChar,
    activeCharacterId,
  );

  const activeWeaponResolution = useMemo(
    () =>
      resolveActiveAttackWeapon({
        equippedWeapons: activeWeaponProfiles,
        selectedWeaponInstanceId: activeWeaponPreference.weaponInstanceId,
        selectedAttackMode: activeWeaponPreference.attackMode,
      }),
    [
      activeWeaponProfiles,
      activeWeaponPreference.weaponInstanceId,
      activeWeaponPreference.attackMode,
    ],
  );

  const {
    activeWeapon,
    activeWeaponInstanceId,
    activeAttackMode,
    supportedModes,
    isDualModeWeapon,
  } = activeWeaponResolution;

  const validAttackTargetIds = useMemo(
    () =>
      getValidAttackTargetIds(soloState, activeCharacterId, activeWeaponInstanceId ?? undefined),
    [soloState, activeCharacterId, activeWeaponInstanceId],
  );

  const validAttackTargetSet = useMemo(() => new Set(validAttackTargetIds), [validAttackTargetIds]);

  const preferredModeAttackTargetSet = useMemo(() => {
    if (!isDualModeWeapon || activeAttackMode === null) {
      return validAttackTargetSet;
    }
    return new Set(
      getValidAttackTargetIds(
        soloState,
        activeCharacterId,
        activeWeaponInstanceId ?? undefined,
        activeAttackMode,
      ),
    );
  }, [
    isDualModeWeapon,
    activeAttackMode,
    validAttackTargetSet,
    soloState,
    activeCharacterId,
    activeWeaponInstanceId,
  ]);

  const adjacentClosedDoorIds = useMemo(
    () => getAdjacentClosedDoors(soloState, activeCharacterId),
    [soloState, activeCharacterId],
  );

  const tradeEligibleAllyIds = useMemo(
    () => getTradeEligibleAllies(soloState, activeCharacterId),
    [soloState, activeCharacterId],
  );

  const activeDoorOpener = useMemo(
    () =>
      getBestDoorOpener(
        match.inventories[activeCharacterId],
        match.equipmentDeck.definitions,
        match.characterDefinitions[activeCharacterId]?.bodySlotEquipmentId,
      ),
    [
      match.inventories,
      match.equipmentDeck.definitions,
      match.characterDefinitions,
      activeCharacterId,
    ],
  );

  const activatableSkills = useMemo(
    () => getActivatableSkills(soloState, selectedCharacterId),
    [soloState, selectedCharacterId],
  );

  const activeSkill = useMemo(
    () =>
      interactionMode === "skill" && activeSkillId
        ? (activatableSkills.find((s) => s.skillId === activeSkillId) ?? null)
        : null,
    [interactionMode, activeSkillId, activatableSkills],
  );

  const activeSkillZoneSet = useMemo(
    () => new Set(activeSkill?.validTargetZoneIds ?? []),
    [activeSkill],
  );

  const activeSkillEnemyIds = useMemo(() => {
    if (!activeSkill) return [];
    return match.enemies
      .filter((e) => e.health > 0 && activeSkillZoneSet.has(e.zoneId))
      .map((e) => e.id);
  }, [activeSkill, activeSkillZoneSet, match.enemies]);

  const interactableEnemyIds = useMemo(
    () =>
      getInteractableEnemyIds(soloState, {
        characterId: activeCharacterId,
        mode:
          interactionMode === "dragon_bile" ||
          interactionMode === "dragon_fire" ||
          interactionMode === "repulse_source" ||
          interactionMode === "repulse_destination" ||
          interactionMode === "enchantment_target"
            ? "inspect"
            : interactionMode,
        skillTargetZoneIds: activeSkill?.validTargetZoneIds,
      }),
    [soloState, activeCharacterId, interactionMode, activeSkill?.validTargetZoneIds],
  );

  const interactableEnemyIdSet = useMemo(
    () => new Set(interactableEnemyIds),
    [interactableEnemyIds],
  );

  const targetedEnemyIds = useMemo(() => {
    if (interactionMode === "skill") return activeSkillEnemyIds;
    if (interactionMode === "attack") return [...validAttackTargetIds];
    if (
      targetedEnemyId !== null &&
      targetedEnemyId !== "" &&
      interactableEnemyIdSet.has(targetedEnemyId)
    ) {
      return [targetedEnemyId];
    }
    return [];
  }, [
    interactionMode,
    activeSkillEnemyIds,
    validAttackTargetIds,
    targetedEnemyId,
    interactableEnemyIdSet,
  ]);

  const dragonBileTargetZoneIds = useMemo<readonly ZoneId[]>(() => {
    const originZone = match.navigation.entities[activeCharacterId]?.zoneId;
    if (originZone === undefined || originZone === "") return [];
    const valid: ZoneId[] = [];
    for (const zoneId of Object.keys(match.navigation.graph.zones)) {
      const dist = getDistance(match.navigation.graph, originZone, zoneId);
      if (dist === null || dist > 1) continue;
      if (
        zoneId === originZone ||
        hasLineOfSight(match.navigation.graph, originZone, zoneId, { maxRange: 1 })
      ) {
        valid.push(zoneId);
      }
    }
    return valid;
  }, [match.navigation, activeCharacterId]);

  const dragonFireTargetZoneIds = useMemo<readonly ZoneId[]>(() => {
    if (soloState.dragonBileTokens.length === 0) return [];
    const bileSet = new Set(soloState.dragonBileTokens.map((t) => t.zoneId));
    return dragonBileTargetZoneIds.filter((zoneId) => bileSet.has(zoneId));
  }, [soloState.dragonBileTokens, dragonBileTargetZoneIds]);

  const repulseTargetZoneIds = useMemo<readonly ZoneId[]>(() => {
    return getRepulseTargetZoneIds(match, activeCharacterId);
  }, [match, activeCharacterId]);

  const repulseDestinationZoneIds = useMemo<readonly ZoneId[]>(() => {
    if (repulsePending?.sourceZoneId === undefined || repulsePending.sourceZoneId === null) {
      return [];
    }
    return getRepulseDestinationZoneIds(match, repulsePending.sourceZoneId);
  }, [match, repulsePending]);

  const healingTargetSurvivorIds = useMemo<readonly string[]>(() => {
    return getEnchantmentTargetSurvivorIds(match, activeCharacterId, "healing");
  }, [match, activeCharacterId]);

  const invisibilityTargetSurvivorIds = useMemo<readonly string[]>(() => {
    return getEnchantmentTargetSurvivorIds(match, activeCharacterId, "invisibility");
  }, [match, activeCharacterId]);

  const speedTargetSurvivorIds = useMemo<readonly string[]>(() => {
    return getEnchantmentTargetSurvivorIds(match, activeCharacterId, "speed");
  }, [match, activeCharacterId]);

  const activeEnchantmentTargetSurvivorIds = useMemo<readonly string[]>(() => {
    if (enchantmentTargetPending === null) return [];
    if (enchantmentTargetPending.enchantmentId === "healing") return healingTargetSurvivorIds;
    if (enchantmentTargetPending.enchantmentId === "invisibility") {
      return invisibilityTargetSurvivorIds;
    }
    return speedTargetSurvivorIds;
  }, [
    enchantmentTargetPending,
    healingTargetSurvivorIds,
    invisibilityTargetSurvivorIds,
    speedTargetSurvivorIds,
  ]);

  const activeEnchantmentTargetZoneIds = useMemo<readonly ZoneId[]>(() => {
    if (activeEnchantmentTargetSurvivorIds.length === 0) return [];
    return getEnchantmentTargetZoneIds(match, activeEnchantmentTargetSurvivorIds);
  }, [match, activeEnchantmentTargetSurvivorIds]);

  const hasFreeReload = useMemo(() => {
    const activeChar = match.characters[activeCharacterId];
    if (activeChar === undefined) return false;
    return getSurvivorCombatModifiers(activeChar, { actionType: "ranged" }).freeReload;
  }, [match.characters, activeCharacterId]);

  const firstPlayerCharacterId = useMemo(
    () => match.participants[soloState.firstPlayerIndex]?.characterId ?? null,
    [match.participants, soloState.firstPlayerIndex],
  );

  const pendingSkillChoiceCharacterIds = useMemo(
    () =>
      match.participants
        .filter((p) => {
          const ch = match.characters[p.characterId];
          return ch !== undefined && ch.health > 0 && (ch.pendingSkillChoices?.length ?? 0) > 0;
        })
        .map((p) => p.characterId),
    [match.participants, match.characters],
  );

  const rangeZoneIds = useMemo(() => {
    if (interactionMode === "skill" && activeSkill) {
      return [...activeSkill.validTargetZoneIds];
    }
    if (interactionMode === "dragon_bile") {
      return [...dragonBileTargetZoneIds];
    }
    if (interactionMode === "dragon_fire") {
      return [...dragonFireTargetZoneIds];
    }
    if (interactionMode === "repulse_source") {
      return [...repulseTargetZoneIds];
    }
    if (interactionMode === "repulse_destination") {
      return [...repulseDestinationZoneIds];
    }
    if (interactionMode === "enchantment_target") {
      return [...activeEnchantmentTargetZoneIds];
    }
    if (interactionMode !== "attack") {
      const noZones: ZoneId[] | undefined = undefined;
      return noZones;
    }
    const zones = new Set<ZoneId>();
    for (const enemy of match.enemies) {
      if (enemy.health > 0 && validAttackTargetSet.has(enemy.id)) {
        zones.add(enemy.zoneId);
      }
    }
    return [...zones];
  }, [
    interactionMode,
    activeSkill,
    dragonBileTargetZoneIds,
    dragonFireTargetZoneIds,
    repulseTargetZoneIds,
    repulseDestinationZoneIds,
    activeEnchantmentTargetZoneIds,
    match.enemies,
    validAttackTargetSet,
  ]);

  const movementCosts = useMemo(() => {
    const costs: Record<ZoneId, number> = {};
    for (const destId of boardView.accessibleDestinationIds) {
      costs[destId] = getMovementCostForZone(soloState, activeCharacterId, destId).apCost;
    }
    return costs;
  }, [boardView.accessibleDestinationIds, soloState, activeCharacterId]);

  const sheets = useMemo<readonly CharacterSheetViewModel[]>(() => {
    return match.participants.map((participant) => {
      const charId = participant.characterId;
      const charState = match.characters[charId];
      const charDef = match.characterDefinitions[charId];
      const inventory = match.inventories[charId];
      const isTurn =
        participant.playerId === match.activePlayerId && match.mission.status === "in_progress";
      const charDoors = isTurn ? getAdjacentClosedDoors(soloState, charId) : [];
      const charOpener = isTurn
        ? getBestDoorOpener(
            inventory,
            match.equipmentDeck.definitions,
            charDef?.bodySlotEquipmentId,
          )
        : null;
      const charTargets = isTurn
        ? getValidAttackTargetIds(
            soloState,
            charId,
            charId === activeCharacterId ? (activeWeaponInstanceId ?? undefined) : undefined,
          )
        : [];
      const charSearch = isTurn ? canSurvivorSearch(soloState, charId) : { allowed: false };
      const charTradeAllies = isTurn ? getTradeEligibleAllies(soloState, charId) : [];
      return projectCharacterSheet({
        definition: charDef,
        state: charState,
        inventory,
        itemDefinitions: DEFAULT_ITEM_DEFINITIONS,
        activePlayerId:
          match.mission.status === "in_progress" ? match.activePlayerId : "closed:match",
        hasAccessibleMoves: isTurn && boardView.accessibleDestinationIds.length > 0,
        hasFreeMove: isTurn && hasFreeMoveAvailable(soloState, charId),
        hasAdjacentClosedDoor: isTurn && charDoors.length > 0 && charOpener !== null,
        hasValidAttackTarget: isTurn && charTargets.length > 0,
        canSearchDeck: isTurn && charSearch.allowed,
        hasAllyInSameZone: isTurn && charTradeAllies.length > 0,
      });
    });
  }, [
    match,
    soloState,
    boardView.accessibleDestinationIds.length,
    activeCharacterId,
    activeWeaponInstanceId,
  ]);

  const selectedSheet = useMemo(
    () => sheets.find((s) => s.characterId === activeCharacterId) ?? sheets[0] ?? null,
    [sheets, activeCharacterId],
  );

  const activeSheet = useMemo(
    () => sheets.find((s) => s.characterId === activeCharacterId) ?? null,
    [sheets, activeCharacterId],
  );

  const tradeAllySheets = useMemo(
    () =>
      tradeEligibleAllyIds
        .map((id) => sheets.find((s) => s.characterId === id))
        .filter((s): s is CharacterSheetViewModel => s !== undefined),
    [sheets, tradeEligibleAllyIds],
  );

  const escapedCharacterIds = useMemo(
    () =>
      Object.values(match.mission.survivors)
        .filter((s) => s.escaped === true)
        .map((s) => s.id),
    [match.mission.survivors],
  );

  const survivorEntries = useMemo<readonly SurvivorVisualEntry[]>(() => {
    return match.participants
      .map((participant, idx) => ({ participant, idx }))
      .filter(
        ({ participant }) => match.mission.survivors[participant.characterId]?.escaped !== true,
      )
      .map(({ participant, idx }) => {
        const charState = match.characters[participant.characterId];
        const charDef = match.characterDefinitions[participant.characterId];
        const inventory = match.inventories[participant.characterId];
        const entity = match.navigation.entities[participant.characterId];
        const currentZoneId = entity?.zoneId ?? scenarioSpec.startZoneId;
        const pathWaypoints = resolveSurvivorPathWaypoints(
          survivorMovePaths[participant.characterId],
          currentZoneId,
          zoneBoundsById,
        );
        const presetKey = PRESET_KEYS[idx % PRESET_KEYS.length];
        const preset =
          SURVIVOR_MODEL_PRESETS[participant.characterId] ?? SURVIVOR_MODEL_PRESETS[presetKey];
        return {
          state: {
            entityId: participant.characterId,
            name: charDef?.name ?? participant.displayName,
            controllerId: participant.playerId,
            zoneId: currentZoneId,
            playerColor: DEFAULT_PLAYER_COLORS[idx % DEFAULT_PLAYER_COLORS.length],
            health: charState.health,
            maxHealth: charState.maxHealth,
            actionsRemaining: charState.actionsRemaining,
            maxActions: charDef?.baseActionsPerTurn ?? 3,
            dangerLevel: charState.dangerLevel,
            isActiveTurn: participant.playerId === match.activePlayerId,
            isSelected: participant.characterId === selectedCharacterId,
            isDefeated: charState.health <= 0,
            equippedHandItemIds: equippedModels(inventory),
            pathWaypoints,
          },
          model: preset,
        };
      });
  }, [match, scenarioSpec.startZoneId, selectedCharacterId, survivorMovePaths, zoneBoundsById]);

  const matchSeed = roomCode ?? `${match.matchId}:${match.seed}`;

  const reducedMotion = useReducedMotion();
  const [revealedPresentationItemId, setRevealedPresentationItemId] = useState<string | null>(null);
  const { activePresentationItem, activeSpawnRevealId, isHeadSpawnRevealed } = useMemo(
    () =>
      resolvePresentationGate({
        diceRoll,
        presentationQueue,
        revealedPresentationItemId,
      }),
    [diceRoll, presentationQueue, revealedPresentationItemId],
  );

  useEffect(() => {
    if (activeSpawnRevealId === null) {
      return () => {
        /* no-op */
      };
    }
    const delayMs = reducedMotion ? 0 : SPAWN_REVEAL_DELAY_MS;
    const timer = window.setTimeout(() => {
      setRevealedPresentationItemId(activeSpawnRevealId);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [activeSpawnRevealId, reducedMotion]);

  const lastSpawnFeedbackItemIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isHeadSpawnRevealed || activePresentationItem === null) return;
    if (
      activePresentationItem.kind !== "spawn_card" &&
      activePresentationItem.kind !== "necromancer"
    ) {
      return;
    }
    if (activePresentationItem.revealedEnemyIds.length === 0) return;
    if (lastSpawnFeedbackItemIdRef.current === activePresentationItem.id) return;
    lastSpawnFeedbackItemIdRef.current = activePresentationItem.id;
    triggerWaveCue([activePresentationItem.zoneId]);
    const revealedIdSet = new Set(activePresentationItem.revealedEnemyIds);
    const revealedTypes = match.enemies
      .filter((enemy) => revealedIdSet.has(enemy.id))
      .map((enemy) => enemy.typeId);
    if (revealedTypes.length > 0) {
      emitAudio({ type: "horde", enemies: revealedTypes });
    }
  }, [isHeadSpawnRevealed, activePresentationItem, triggerWaveCue, match.enemies, emitAudio]);

  const hiddenSpawnEnemyIds = useMemo(
    () => computeHiddenSpawnEnemyIds(presentationQueue, { revealHead: isHeadSpawnRevealed }),
    [presentationQueue, isHeadSpawnRevealed],
  );

  const presentationEnemyState = useMemo(
    () => computePresentationEnemyState(presentationQueue),
    [presentationQueue],
  );

  const enemyInstances = useMemo<readonly EnemyVisualInstance[]>(() => {
    const isPresenting = presentationQueue.length > 0;
    return match.enemies
      .filter((enemy) => enemy.health > 0 && !hiddenSpawnEnemyIds.has(enemy.id))
      .map((enemy) => {
        const variantAsset = resolveEnemyVariantAsset(enemy.typeId, enemy.id, matchSeed);
        const urls = variantAsset ? resolveEntryUrls(variantAsset) : undefined;
        const effectiveZoneId = presentationEnemyState.zoneOverrides[enemy.id] ?? enemy.zoneId;
        const moveFromZoneId = isPresenting
          ? presentationEnemyState.activeMoveFromZones[enemy.id]
          : enemyMovements[enemy.id];
        const from =
          moveFromZoneId !== undefined &&
          moveFromZoneId !== "" &&
          Object.hasOwn(zoneBoundsById, moveFromZoneId)
            ? zoneBoundsById[moveFromZoneId].center
            : undefined;
        const to = Object.hasOwn(zoneBoundsById, effectiveZoneId)
          ? zoneBoundsById[effectiveZoneId].center
          : undefined;
        const dx = from !== undefined && to !== undefined ? to[0] - from[0] : 0;
        const dz = from !== undefined && to !== undefined ? to[2] - from[2] : 0;
        const moved = Math.hypot(dx, dz) > 0.001;
        const isHighlightedTarget =
          targetedEnemyId === enemy.id ||
          (interactionMode === "attack" && validAttackTargetSet.has(enemy.id)) ||
          (interactionMode === "skill" && activeSkillZoneSet.has(effectiveZoneId));
        return {
          id: enemy.id,
          typeId: enemy.typeId,
          zoneId: effectiveZoneId,
          health: enemy.health,
          maxHealth: match.enemyDefinitions[enemy.typeId]?.maxHealth ?? enemy.health,
          visualState: isHighlightedTarget ? "targeted" : "idle",
          isTargeted: isHighlightedTarget,
          variantId: variantAsset?.id,
          modelUrl: urls?.modelUrl,
          animationUrl: urls?.animationUrl,
          facingRadians: moved ? Math.atan2(dx, dz) : initialMatch ? Math.PI / 5 : undefined,
          transition:
            moved && from
              ? {
                  state: "moving",
                  eventKey: isPresenting
                    ? (presentationEnemyState.activeWaveKey ?? movementSeq)
                    : movementSeq,
                  fromPosition: from,
                  durationSec: enemy.typeId === "runner" ? 0.65 : 0.95,
                }
              : undefined,
        };
      });
  }, [
    match.enemies,
    match.enemyDefinitions,
    movementSeq,
    matchSeed,
    targetedEnemyId,
    interactionMode,
    validAttackTargetSet,
    activeSkillZoneSet,
    enemyMovements,
    zoneBoundsById,
    initialMatch,
    hiddenSpawnEnemyIds,
    presentationEnemyState,
    presentationQueue.length,
  ]);

  const contestedZoneIds = useMemo(() => {
    const enemyZones = new Set<string>();
    for (const enemy of enemyInstances) {
      enemyZones.add(enemy.zoneId);
    }
    const contested = new Set<string>();
    for (const entry of survivorEntries) {
      if (enemyZones.has(entry.state.zoneId)) {
        contested.add(entry.state.zoneId);
      }
    }
    return contested;
  }, [enemyInstances, survivorEntries]);

  const survivorOccupiedSlotsByZone = useMemo(
    () =>
      buildSurvivorOccupiedSlotsByZone(
        survivorEntries,
        zoneBoundsById,
        contestedZoneIds,
        DEFAULT_MINIATURE_BASE_RADIUS,
      ),
    [survivorEntries, zoneBoundsById, contestedZoneIds],
  );

  const pathPreview = useMemo(() => {
    if (interactionMode !== "move") return null;
    if (hoveredZoneId === null || hoveredZoneId === "" || !activeCharacterId) return null;
    const originZone = match.navigation.entities[activeCharacterId]?.zoneId;
    if (originZone === undefined || originZone === "" || originZone === hoveredZoneId) return null;
    const shortest = findShortestPath(match.navigation.graph, originZone, hoveredZoneId);
    if (!shortest.reachable) return shortest;
    const plan = planMultiStepMove(soloState, hoveredZoneId, activeCharacterId);
    return {
      ...shortest,
      totalCost: plan.path.length >= 2 ? plan.totalApCost : shortest.totalCost,
    };
  }, [interactionMode, hoveredZoneId, activeCharacterId, match.navigation, soloState]);

  const activeZoneId = match.navigation.entities[activeCharacterId]?.zoneId ?? null;
  const activeHeroPosition = useMemo(
    () =>
      activeZoneId !== null && activeZoneId !== "" && Object.hasOwn(zoneBoundsById, activeZoneId)
        ? zoneBoundsById[activeZoneId].center
        : null,
    [activeZoneId, zoneBoundsById],
  );

  const darkTilesKey = useMemo(() => serializeSortedSetKey(darkInteriors(match)), [match]);
  const darkZonesKey = useMemo(() => serializeSortedSetKey(darkInteriorZones(match)), [match]);
  const darkTiles = useMemo(() => deserializeSortedSetKey(darkTilesKey), [darkTilesKey]);
  const darkZones = useMemo(() => deserializeSortedSetKey(darkZonesKey), [darkZonesKey]);

  const noiseEntries = useMemo<readonly NoiseEntryView[]>(() => {
    const entries: NoiseEntryView[] = [];
    for (const [zoneId, count] of Object.entries(match.noiseByZone ?? {})) {
      if (count > 0 && Object.hasOwn(zoneBoundsById, zoneId)) {
        entries.push({ zoneId, count, bounds: zoneBoundsById[zoneId] });
      }
    }
    return entries;
  }, [match.noiseByZone, zoneBoundsById]);

  const navigationThemeOverrides = useMemo(
    () => ({
      opacity: {
        zoneFill: 0,
        zoneFillHover: 0.08,
        zoneFillSelected: 0.04,
        pattern: 0.2,
        border: 0.56,
        path: 0.82,
        los: 0.8,
      },
      showAccessibilityPatterns: false,
    }),
    [],
  );

  const doorPlacements = useMemo<readonly DoorPlacementView[]>(() => {
    const list: DoorPlacementView[] = [];
    for (const door of Object.values(match.navigation.graph.doors)) {
      if (door.metadata?.isVaultDoor === true) continue;
      const conn = Object.values(match.navigation.graph.connections).find(
        (c) => c.doorId === door.id,
      );
      if (!conn) continue;
      if (!Object.hasOwn(zoneBoundsById, conn.from) || !Object.hasOwn(zoneBoundsById, conn.to))
        continue;
      const fromBounds = zoneBoundsById[conn.from];
      const toBounds = zoneBoundsById[conn.to];
      const doorState: "open" | "closed" | "locked" =
        door.state === "open" ? "open" : door.state === "locked" ? "locked" : "closed";
      const rawColor = door.metadata?.color;
      const color: "neutral" | "blue" | "green" =
        rawColor === "blue" ? "blue" : rawColor === "green" ? "green" : "neutral";
      const placement =
        resolveBoardDoorPlacement(door.id, boardTiles, DEFAULT_TILE_SIZE) ??
        computeEdgeMidpoint(fromBounds, toBounds, 0);
      list.push({
        doorId: door.id,
        state: doorState,
        color,
        fromZoneId: conn.from,
        toZoneId: conn.to,
        fromZone: fromBounds,
        toZone: toBounds,
        placement,
      });
    }
    return list;
  }, [match.navigation.graph, zoneBoundsById, boardTiles]);

  const contextualInteraction = useMemo(
    () =>
      computeContextualInteraction({
        match,
        selectedCharacterId,
        activeCharacterId,
        activeCharacterActions,
        activeZoneId,
      }),
    [match, selectedCharacterId, activeCharacterId, activeCharacterActions, activeZoneId],
  );

  const effectiveExitZoneId = useMemo(() => resolveEffectiveExitZoneId(match), [match]);

  const missionStatusView = useMemo(
    () =>
      buildMissionStatusView({
        match,
        activeCharacterName,
        roomCode,
        difficulty: soloState.difficulty,
      }),
    [match, activeCharacterName, roomCode, soloState.difficulty],
  );

  const activeHoveredEnemyId =
    hoveredEnemyId !== null && interactableEnemyIdSet.has(hoveredEnemyId) ? hoveredEnemyId : null;

  const canvasCursor = resolveGameCursor({
    isDraggingBoard,
    hasTargetedEnemy:
      interactionMode === "attack" ||
      interactionMode === "skill" ||
      (targetedEnemyId !== null && interactableEnemyIdSet.has(targetedEnemyId)) ||
      activeHoveredEnemyId !== null,
  });

  const hasRangedOrMagicWeapon = activeAttackMode === "ranged" || activeAttackMode === "magic";
  const hasMeleeWeapon = activeAttackMode === "melee";
  const activeWeaponLabel =
    activeWeapon !== null
      ? isDualModeWeapon && activeAttackMode !== null
        ? `${activeWeapon.name} · ${formatAttackModeBadge(activeAttackMode)}`
        : activeWeapon.name
      : null;
  const attackPriorityHint = useMemo(
    () =>
      computeAttackPriorityHint({
        match,
        activeCharacterId,
        activeZoneId,
        interactionMode,
        hasRangedOrMagicWeapon,
        hasMeleeWeapon,
        hoveredEnemyId: activeHoveredEnemyId,
        isHoveredEnemyValidAttackTarget:
          activeHoveredEnemyId !== null && validAttackTargetSet.has(activeHoveredEnemyId),
      }),
    [
      match,
      activeCharacterId,
      activeZoneId,
      interactionMode,
      hasRangedOrMagicWeapon,
      hasMeleeWeapon,
      activeHoveredEnemyId,
      validAttackTargetSet,
    ],
  );

  const modeHint = computeModeHint({
    activeCharacterName,
    activeCharacterActions,
    interactionMode,
    activeSkillName: activeSkill?.name,
    activeEnchantmentName:
      enchantmentTargetPending !== null
        ? getEnchantmentDisplayName(enchantmentTargetPending.enchantmentId)
        : null,
    activeWeaponLabel,
    attackPriorityHint,
  });

  return {
    boardTiles,
    floorPlan,
    boardBounds,
    cameraBoardBounds,
    zoneBoundsById,
    cues,
    finish,
    showCommandEffects,
    activeParticipant,
    activeCharacterId,
    activeCharacterName,
    activeCharacterActions,
    activeZoneId,
    activeHeroPosition,
    boardView,
    activeWeaponInstanceId,
    activeAttackMode,
    supportedAttackModes: supportedModes,
    isDualModeWeapon,
    validAttackTargetIds,
    validAttackTargetSet,
    preferredModeAttackTargetSet,
    adjacentClosedDoorIds,
    tradeEligibleAllyIds,
    activeDoorOpener,
    activatableSkills,
    activeSkill,
    activeSkillZoneSet,
    activeSkillEnemyIds,
    interactableEnemyIds,
    interactableEnemyIdSet,
    targetedEnemyIds,
    dragonBileTargetZoneIds,
    dragonFireTargetZoneIds,
    repulseTargetZoneIds,
    repulseDestinationZoneIds,
    healingTargetSurvivorIds,
    invisibilityTargetSurvivorIds,
    speedTargetSurvivorIds,
    activeEnchantmentTargetSurvivorIds,
    activeEnchantmentTargetZoneIds,
    hasFreeReload,
    firstPlayerCharacterId,
    pendingSkillChoiceCharacterIds,
    rangeZoneIds,
    movementCosts,
    sheets,
    selectedSheet,
    activeSheet,
    tradeAllySheets,
    escapedCharacterIds,
    survivorEntries,
    matchSeed,
    activePresentationItem,
    enemyInstances,
    contestedZoneIds,
    survivorOccupiedSlotsByZone,
    pathPreview,
    reducedMotion,
    darkTiles,
    darkZones,
    noiseEntries,
    navigationThemeOverrides,
    doorPlacements,
    contextualInteraction,
    effectiveExitZoneId,
    missionStatusView,
    activeHoveredEnemyId,
    canvasCursor,
    modeHint,
  };
}

export type GameTableViewModels = ReturnType<typeof useGameTableViewModels>;
