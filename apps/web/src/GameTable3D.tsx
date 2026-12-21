import { RoomShadows } from "./visual/effects/RoomShadows";
import { darkInteriors, darkInteriorZones } from "./visual/effects/roomLight";
import { Scenery } from "./visual/effects/Scenery";
import { EventEffects, useBoardEffects } from "./visual/effects/EventEffects";
import { equippedModels } from "./visual/assets/assetRegistry";
import { Atmosphere, useReducedMotion } from "./visual/effects/Atmosphere";
import { ActiveHeroLight } from "./visual/effects/ActiveHeroLight";
import { BoardDecalsLayer } from "./visual/effects/BoardDecalsLayer";
import { SceneEnvironmentAndPost } from "./visual/effects/SceneEnvironmentAndPost";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { Menu, Volume2 } from "./visual/icons";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  BoardRenderer,
  DEFAULT_FLOOR_MANIFEST,
  DEFAULT_GAME_FLOOR_RENDER_MODE,
  DEFAULT_REFERENCE_TEXTURES,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  getTileScaleRatio,
  FLOOR_MANIFEST_PATH,
  buildBoardZonesWorldBounds,
  computeBoardBounds,
  createBoardTilesFromPlacements,
  parseFloorManifest,
  resolveMatchFloorPlan,
  type BoardBounds,
  type FloorRenderMode,
  type FloorTextureManifest,
  type ZoneWorldBounds,
} from "./visual/board";
import { CameraController, CameraProvider, type BoardCameraHandle } from "./visual/camera";
import { resolveEnemyVariantAsset, resolveEntryUrls } from "./visual/assets";
import {
  BoardToken3D,
  computeEdgeMidpoint,
  DiceTrayOverlay,
  DoorMarker3D,
  ObjectiveBeacon3D,
  resolveBoardDoorPlacement,
  SpawnZoneMarker3D,
  TILE_ZONE_REGIONS_BY_FACE,
  type DiceTrayCombatSummary,
  type EdgeMidpointResult,
} from "./visual/effects";
import {
  EnemyHordeGroup,
  type EnemySelectIntent,
  type EnemyVisualInstance,
} from "./visual/enemies";
import {
  ActionBar,
  CharacterSheetPanel,
  EventLogPanel,
  GameHudLayout,
  MissionStatusHud,
  ObjectiveTrackerHud,
  PartyTurnRail,
  TradeModal,
  type TradeConfirmPayload,
  type EquippedItemView,
  type HudActionIntent,
  type HudInventoryAction,
  type HudLogEntry,
  type MissionStatusView,
} from "./visual/hud";
import { NavigationLayer } from "./visual/navigation";
import { SoloOutcomeModal } from "./visual/singleplayer";
import {
  buildSurvivorOccupiedSlotsByZone,
  DEFAULT_MINIATURE_BASE_RADIUS,
  DEFAULT_PLAYER_COLORS,
  SURVIVOR_MODEL_PRESETS,
  SurvivorsLayer,
  type SurvivorVisualEntry,
} from "./visual/survivors";
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
  TILE_DEFINITIONS,
  getScenarioSpec,
  type PlayableMatchState,
  type ScenarioNumber,
} from "../../../packages/engine/scenarios";
import type { SkillId, SpecialSkillActionRequest } from "../../../packages/engine/characters";
import {
  SOLO_DIFFICULTY_META,
  canSurvivorSearch,
  createSoloMatch,
  dispatchSoloCommand,
  executeSoloCommandSequence,
  formatZombieCardEffect,
  getActivatableSkills,
  getAdjacentClosedDoors,
  getBestDoorOpener,
  getInteractableEnemyIds,
  getMovementCostForZone,
  getTradeEligibleAllies,
  getValidAttackTargetIds,
  planMeleeChargeAndAttack,
  planMoveAndPickupObjective,
  planMultiStepMove,
  type ActivatableSkillInfo,
  type DebugDrawnCardView,
  type DebugStepSummary,
  type SoloCommand,
  type SoloMatchConfig,
  type SoloMatchState,
  type SoloRoundResolution,
} from "../../../packages/engine/singleplayer";
import {
  findShortestPath,
  getDistance,
  hasLineOfSight,
  type DoorId,
  type ZoneId,
} from "../../../packages/engine/navigation";
import {
  explainCommandRejection,
  projectBoardView,
  projectCharacterSheet,
  type CharacterSheetViewModel,
} from "../../../packages/engine/view";
import {
  DEFAULT_GAME_SETTINGS,
  dispatchSoloCommandWithAutoEnd,
  getSoloFreeActionOptions,
  shouldAutoEndTurn,
  type GameSettings,
} from "./gameSettings";
import styles from "./GameApp.module.css";
import hudLayoutStyles from "./visual/hud/GameHudLayout.module.css";
import { resolveGameCursor } from "./visual/ui/cursor";
import { GameLoadingOverlay } from "./visual/ui/GameLoadingOverlay";
import { DebugDirectorDrawer } from "./visual/studio/DebugDirectorDrawer";
import {
  RoundEventPresentation,
  buildRoundPresentationQueue,
  computeHiddenSpawnEnemyIds,
  computePresentationEnemyState,
  type RoundPresentationItem,
} from "./visual/studio/RoundEventPresentation";
import { useGameAudio } from "./audio/useGameAudio";
import { createAudioRevisionGate } from "./audio/soloEvents";
import { RenderCounterProbe, useRenderCounter } from "./perf/renderProfiler";

export interface GameTable3DProps {
  readonly scenarioNumber: ScenarioNumber;
  readonly roomCode?: string | null;
  readonly playerNames?: readonly string[];
  readonly soloConfig?: SoloMatchConfig | null;
  readonly initialSoloState?: SoloMatchState | null;
  readonly initialMatch?: PlayableMatchState;
  readonly onSoloStateChange?: (state: SoloMatchState) => void;
  readonly onRestartSolo?: () => void;
  readonly onBackToSoloSetup?: () => void;
  readonly onOpenSystemMenu?: () => void;
  readonly settings?: GameSettings;
  readonly floorRenderMode?: FloorRenderMode;
  readonly debugDirectorEnabled?: boolean;
  readonly onDebugScenarioChange?: (scenario: ScenarioNumber, presetState: SoloMatchState) => void;
}

type InteractionMode = "inspect" | "move" | "attack" | "door" | "skill";

function hordeNotice(
  round: NonNullable<SoloMatchState["lastRoundResolution"]>,
  match: PlayableMatchState,
) {
  const damage = new Map<string, number>();
  for (const hit of round.enemyAttacks) {
    const id = hit.targetSurvivorId;
    damage.set(id, (damage.get(id) ?? 0) + hit.damageApplied);
  }
  const wounds = Array.from(
    damage,
    ([id, amount]) => `${match.characterDefinitions[id]?.name ?? id} −${amount} PV`,
  );
  return [
    `Horda · Rodada ${round.roundCompleted}`,
    ...wounds,
    `${round.enemyAttacks.length} ataque(s)`,
    `${round.spawnedEnemies.length} reforço(s)`,
  ].join(" · ");
}

interface ActiveDiceRoll {
  readonly id: string;
  readonly rolls: readonly number[];
  readonly threshold: number;
  readonly hits: number;
  readonly title?: string;
  readonly subtitle: string;
  readonly combatSummary?: DiceTrayCombatSummary;
}

function buildCombatDiceRoll(
  combat: {
    readonly attackId: string;
    readonly attackerName: string;
    readonly weaponName: string;
    readonly targetName: string;
    readonly rolls: readonly number[];
    readonly accuracy: number;
    readonly hits: number;
    readonly totalDamage: number;
    readonly armorBlocked?: boolean;
    readonly enemyDefeated: boolean;
    readonly targetEnemyId: string;
    readonly eliminatedEnemies?: readonly { readonly id: string; readonly name: string }[];
    readonly xpGained: number;
  },
  skillName?: string,
): ActiveDiceRoll {
  const eliminated =
    combat.eliminatedEnemies ??
    (combat.enemyDefeated ? [{ id: combat.targetEnemyId, name: combat.targetName }] : []);
  return {
    id: combat.attackId,
    rolls: combat.rolls,
    threshold: combat.accuracy,
    hits: combat.hits,
    title: `${combat.attackerName} atacou ${combat.targetName} com ${combat.weaponName}`,
    subtitle:
      skillName !== undefined && skillName !== ""
        ? `${combat.attackerName} (${skillName} · ${combat.weaponName}) → ${combat.targetName}`
        : `${combat.attackerName} (${combat.weaponName}) → ${combat.targetName}`,
    combatSummary: {
      weaponName: combat.weaponName,
      totalDamage: combat.totalDamage,
      armorBlocked: combat.armorBlocked ?? false,
      eliminatedCount: eliminated.length,
      eliminatedNames: eliminated.map((e) => e.name),
      xpGained: combat.xpGained,
    },
  };
}

const DEFAULT_SOLO_CHARACTER_IDS = DEFAULT_CHARACTER_CATALOG.slice(0, 3).map((char) => char.id);
const PRESET_KEYS = Object.keys(SURVIVOR_MODEL_PRESETS);
const GAME_TABLE_CAMERA_CONFIG = Object.freeze({
  defaultPolarAngle: 0.83,
  defaultAzimuthAngle: -0.49,
  fitPadding: 1.29,
});

function wrapInitialMatchAsSoloState(initialMatch: PlayableMatchState): SoloMatchState {
  const characterIds = initialMatch.participants.map((p) => p.characterId);
  const base = createSoloMatch({
    scenarioId: initialMatch.scenarioNumber,
    characterIds: characterIds.length > 0 ? characterIds : DEFAULT_SOLO_CHARACTER_IDS,
    difficulty: "normal",
    seed: initialMatch.seed,
    skipDifficultyInitialWave: true,
  });
  return {
    ...base,
    match: initialMatch,
  };
}

function computeEnemyMovements(
  prevEnemies: PlayableMatchState["enemies"],
  nextEnemies: PlayableMatchState["enemies"],
): Readonly<Record<string, ZoneId>> {
  const prevZoneById = new Map<string, ZoneId>();
  for (const enemy of prevEnemies) {
    if (enemy.health > 0) {
      prevZoneById.set(enemy.id, enemy.zoneId);
    }
  }
  const moves: Record<string, ZoneId> = {};
  for (const enemy of nextEnemies) {
    if (enemy.health <= 0) continue;
    const prevZone = prevZoneById.get(enemy.id);
    if (prevZone !== undefined && prevZone !== "" && prevZone !== enemy.zoneId) {
      moves[enemy.id] = prevZone;
    }
  }
  return moves;
}

function ActiveTurnCameraFocus({
  controllerRef,
  turnKey,
  position,
  reducedMotion,
  enabled,
}: {
  readonly controllerRef: RefObject<BoardCameraHandle | null>;
  readonly turnKey: string;
  readonly position: readonly [number, number, number] | null;
  readonly reducedMotion: boolean;
  readonly enabled: boolean;
}) {
  const lastFocusedTurnKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || !position)
      return () => {
        /* no-op */
      };
    if (lastFocusedTurnKeyRef.current === turnKey)
      return () => {
        /* no-op */
      };

    const applyFocus = () => {
      const handle = controllerRef.current;
      if (!handle) return false;
      lastFocusedTurnKeyRef.current = turnKey;
      const currentZoom = handle.getPose().zoom;
      handle.focusEntity(position, {
        durationMs: reducedMotion ? 0 : 520,
        easing: "easeInOutCubic",
        zoom: currentZoom,
        preserveZoomIfCloser: true,
      });
      return true;
    };

    if (applyFocus())
      return () => {
        /* no-op */
      };
    const rafId = window.requestAnimationFrame(() => {
      applyFocus();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [controllerRef, enabled, turnKey, position, reducedMotion]);

  return null;
}

function computeCombinedZoneBounds(
  zoneIds: readonly ZoneId[],
  zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>,
): ZoneWorldBounds | null {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  let first: ZoneWorldBounds | null = null;

  for (const zoneId of zoneIds) {
    if (!Object.hasOwn(zoneBoundsById, zoneId)) continue;
    const b = zoneBoundsById[zoneId];
    first ??= b;
    const halfW = b.width / 2;
    const halfD = b.depth / 2;
    if (b.center[0] - halfW < minX) minX = b.center[0] - halfW;
    if (b.center[0] + halfW > maxX) maxX = b.center[0] + halfW;
    if (b.center[2] - halfD < minZ) minZ = b.center[2] - halfD;
    if (b.center[2] + halfD > maxZ) maxZ = b.center[2] + halfD;
  }

  if (!first) return null;
  return {
    zoneId: zoneIds.join("+"),
    tileId: first.tileId,
    center: [(minX + maxX) / 2, first.center[1], (minZ + maxZ) / 2],
    width: Math.max(1, maxX - minX),
    depth: Math.max(1, maxZ - minZ),
  };
}

function PresentationCameraFocus({
  controllerRef,
  activeItem,
  zoneBoundsById,
  returnPosition,
  reducedMotion,
}: {
  readonly controllerRef: RefObject<BoardCameraHandle | null>;
  readonly activeItem: RoundPresentationItem | null;
  readonly zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>;
  readonly returnPosition: readonly [number, number, number] | null;
  readonly reducedMotion: boolean;
}) {
  const lastFocusKeyRef = useRef<string | null>(null);
  const preSequenceZoomRef = useRef<number | null>(null);

  useEffect(() => {
    const handle = controllerRef.current;
    if (!activeItem) {
      lastFocusKeyRef.current = null;
      if (preSequenceZoomRef.current !== null && handle && returnPosition) {
        const restoreZoom = preSequenceZoomRef.current;
        preSequenceZoomRef.current = null;
        handle.focusEntity(returnPosition, {
          durationMs: reducedMotion ? 0 : 520,
          easing: "easeInOutCubic",
          zoom: restoreZoom,
          preserveZoomIfCloser: false,
        });
      } else {
        preSequenceZoomRef.current = null;
      }
      return () => {
        /* no-op */
      };
    }
    if (lastFocusKeyRef.current === activeItem.id)
      return () => {
        /* no-op */
      };

    const applyFocus = () => {
      const currentHandle = controllerRef.current;
      if (!currentHandle) return false;
      preSequenceZoomRef.current ??= currentHandle.getPose().zoom;
      lastFocusKeyRef.current = activeItem.id;

      if (activeItem.kind === "zombie_movement") {
        const combined = computeCombinedZoneBounds(activeItem.involvedZoneIds, zoneBoundsById);
        if (combined) {
          currentHandle.focusZone(combined, {
            durationMs: reducedMotion ? 0 : 540,
            easing: "easeInOutCubic",
            padding: 1.55,
          });
        }
        return true;
      }

      const targetPos =
        activeItem.zoneId !== undefined && activeItem.zoneId !== ""
          ? (zoneBoundsById[activeItem.zoneId]?.center ?? null)
          : null;
      if (!targetPos) return true;

      if (activeItem.kind === "armor_roll" || activeItem.kind === "zombie_attack") {
        currentHandle.focusEntity(targetPos, {
          durationMs: reducedMotion ? 0 : 480,
          easing: "easeInOutCubic",
          zoomFactor: 2.35,
          preserveZoomIfCloser: true,
        });
        if (!reducedMotion) {
          currentHandle.shake?.(0.14, 280);
        }
        return true;
      }

      currentHandle.focusEntity(targetPos, {
        durationMs: reducedMotion ? 0 : 620,
        easing: "easeInOutCubic",
        zoomFactor: 2.85,
        preserveZoomIfCloser: true,
      });
      return true;
    };

    if (applyFocus())
      return () => {
        /* no-op */
      };
    const rafId = window.requestAnimationFrame(() => {
      applyFocus();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [controllerRef, activeItem, zoneBoundsById, returnPosition, reducedMotion]);

  return null;
}

export function GameTable3D({
  scenarioNumber,
  roomCode,
  playerNames,
  soloConfig,
  initialSoloState,
  initialMatch,
  onSoloStateChange,
  onRestartSolo,
  onBackToSoloSetup,
  onOpenSystemMenu,
  settings = DEFAULT_GAME_SETTINGS,
  floorRenderMode = DEFAULT_GAME_FLOOR_RENDER_MODE,
  debugDirectorEnabled = false,
  onDebugScenarioChange,
}: GameTable3DProps) {
  useRenderCounter("GameTable3D");
  const isSinglePlayer = roomCode === undefined || roomCode === "";

  const [soloState, setSoloState] = useState<SoloMatchState>(() => {
    if (initialSoloState) {
      return initialSoloState;
    }
    if (initialMatch) {
      return wrapInitialMatchAsSoloState(initialMatch);
    }
    if (soloConfig) {
      return createSoloMatch(soloConfig);
    }
    const fallbackCount =
      playerNames && playerNames.length > 0 ? Math.min(6, playerNames.length) : 3;
    const fallbackIds = DEFAULT_CHARACTER_CATALOG.slice(0, fallbackCount).map((c) => c.id);
    return createSoloMatch({
      scenarioId: scenarioNumber,
      characterIds: fallbackIds.length > 0 ? fallbackIds : DEFAULT_SOLO_CHARACTER_IDS,
      difficulty: "normal",
      seed: 2026 + scenarioNumber * 97,
    });
  });

  const match = soloState.match;
  const audio = useGameAudio(
    match.mission.status,
    match.enemies.filter((enemy) => enemy.health > 0).length,
    Object.values(match.characters).some(
      (character) => character.health > 0 && character.health <= 1,
    ),
    match.enemies.filter((enemy) => enemy.health > 0).map((enemy) => enemy.typeId),
  );
  const { changeVolume: changeAudioVolume, emit: emitAudio } = audio;
  useEffect(() => {
    changeAudioVolume(Math.max(0, Math.min(1, settings.masterVolume / 100)));
  }, [settings.masterVolume, changeAudioVolume]);
  const audioRevisionGate = useRef(createAudioRevisionGate());
  const cameraControllerRef = useRef<BoardCameraHandle | null>(null);
  const effectiveScenarioNumber = match.scenarioNumber;

  useEffect(() => {
    if (isSinglePlayer && onSoloStateChange) {
      onSoloStateChange(soloState);
    }
  }, [isSinglePlayer, onSoloStateChange, soloState]);

  const [interactionMode, setInteractionMode] = useState<InteractionMode>("inspect");
  const [activeSkillId, setActiveSkillId] = useState<SkillId | null>(null);
  const [zombiePhaseNotice, setZombiePhaseNotice] = useState<string | null>(null);
  const [enemyMovements, setEnemyMovements] = useState<Readonly<Record<string, ZoneId>>>({});
  const [movementSeq, setMovementSeq] = useState(0);
  const [presentationQueue, setPresentationQueue] = useState<readonly RoundPresentationItem[]>([]);
  const handleAdvancePresentation = useCallback(() => {
    setPresentationQueue((prev) => prev.slice(1));
  }, []);
  const handleDismissAllPresentation = useCallback(() => {
    setPresentationQueue([]);
  }, []);
  const [selectedZoneId, setSelectedZoneId] = useState<ZoneId | null>(null);
  const [hoveredZoneId, setHoveredZoneId] = useState<ZoneId | null>(null);
  const [hoveredEnemyId, setHoveredEnemyId] = useState<string | null>(null);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string>(
    () => match.participants[0]?.characterId ?? DEFAULT_CHARACTER_CATALOG[0].id,
  );
  const [targetedEnemyId, setTargetedEnemyId] = useState<string | null>(null);
  const [isDraggingBoard, setIsDraggingBoard] = useState(false);
  const [isSceneReady, setIsSceneReady] = useState(false);
  const [diceRoll, setDiceRoll] = useState<ActiveDiceRoll | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isTradeModalOpen, setIsTradeModalOpen] = useState(false);
  const [isLogCollapsed, setIsLogCollapsed] = useState(true);
  const [logs, setLogs] = useState<readonly HudLogEntry[]>(() => [
    {
      id: "log-init",
      sequence: 1,
      timestamp: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
      category: "mission",
      message: isSinglePlayer
        ? `Modo Solo (${SOLO_DIFFICULTY_META[soloState.difficulty].label}) iniciado — ${match.missionDefinition.name} com ${match.participants.length} sobrevivente(s) e ${match.enemies.length} zumbi(s) à espreita.`
        : `Cenário ${effectiveScenarioNumber} iniciado (${match.missionDefinition.name}).`,
      round: match.round,
    },
  ]);

  const scenarioSpec = useMemo(
    () => getScenarioSpec(effectiveScenarioNumber),
    [effectiveScenarioNumber],
  );

  const appendLog = useCallback(
    (
      category: HudLogEntry["category"],
      message: string,
      actorName?: string,
      rejectionCode?: string,
      roundOverride?: number,
    ) => {
      setLogs((prev) => [
        ...prev,
        {
          id: `log-${prev.length + 1}-${Date.now()}`,
          sequence: prev.length + 1,
          timestamp: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
          category,
          actorName,
          message,
          rejectionCode,
          round: roundOverride ?? match.round,
        },
      ]);
    },
    [match.round],
  );

  // Volta à inspeção ao trocar de turno ativo (sem setState em effect)
  const turnResetKey = `${match.activePlayerId}:${match.round}`;
  const [prevTurnResetKey, setPrevTurnResetKey] = useState(turnResetKey);
  if (prevTurnResetKey !== turnResetKey) {
    setPrevTurnResetKey(turnResetKey);
    setInteractionMode("inspect");
    setActiveSkillId(null);
    setTargetedEnemyId(null);
    setHoveredEnemyId(null);
    setIsTradeModalOpen(false);
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setInteractionMode("inspect");
        setActiveSkillId(null);
        setTargetedEnemyId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Limpa o aviso breve da Fase dos Zumbis automaticamente após 4.5s
  useEffect(() => {
    if (zombiePhaseNotice === null || zombiePhaseNotice === "")
      return () => {
        /* no-op */
      };
    const timer = window.setTimeout(() => {
      setZombiePhaseNotice(null);
    }, 4500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [zombiePhaseNotice]);

  const [floorManifest, setFloorManifest] = useState<FloorTextureManifest>(DEFAULT_FLOOR_MANIFEST);

  useEffect(() => {
    let cancelled = false;
    const manifestUrl = `${import.meta.env.BASE_URL}${FLOOR_MANIFEST_PATH.replace(/^\//, "")}`;
    const loadManifest = async () => {
      try {
        const res = await fetch(manifestUrl);
        if (!res.ok) return;
        const raw: unknown = await res.json();
        if (cancelled || raw === null || raw === undefined) return;
        setFloorManifest(parseFloorManifest(raw));
      } catch {
        // Mantém DEFAULT_FLOOR_MANIFEST como fallback seguro
      }
    };
    void loadManifest();
    return () => {
      cancelled = true;
    };
  }, []);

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
    () => resolveMatchFloorPlan(match, floorManifest),
    [match, floorManifest],
  );

  const boardBounds = useMemo<BoardBounds>(
    () => computeBoardBounds(boardTiles, DEFAULT_TILE_SIZE, DEFAULT_TILE_THICKNESS),
    [boardTiles],
  );

  const zoneBoundsById = useMemo(
    () =>
      buildBoardZonesWorldBounds(TILE_DEFINITIONS, match.board.placements, {
        tileSize: DEFAULT_TILE_SIZE,
        tileThickness: DEFAULT_TILE_THICKNESS,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      }),
    [match.board.placements],
  );

  const { cues, finish } = useBoardEffects(match, zoneBoundsById);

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

  const validAttackTargetIds = useMemo(
    () => getValidAttackTargetIds(soloState, activeCharacterId),
    [soloState, activeCharacterId],
  );

  const validAttackTargetSet = useMemo(() => new Set(validAttackTargetIds), [validAttackTargetIds]);

  const adjacentClosedDoorIds = useMemo(
    () => getAdjacentClosedDoors(soloState, activeCharacterId),
    [soloState, activeCharacterId],
  );

  const tradeEligibleAllyIds = useMemo(
    () => getTradeEligibleAllies(soloState, activeCharacterId),
    [soloState, activeCharacterId],
  );

  const activeDoorOpener = useMemo(
    () => getBestDoorOpener(match.inventories[activeCharacterId], match.equipmentDeck.definitions),
    [match.inventories, match.equipmentDeck.definitions, activeCharacterId],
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
        mode: interactionMode,
        skillTargetZoneIds: activeSkill?.validTargetZoneIds,
      }),
    [soloState, activeCharacterId, interactionMode, activeSkill?.validTargetZoneIds],
  );

  const interactableEnemyIdSet = useMemo(
    () => new Set(interactableEnemyIds),
    [interactableEnemyIds],
  );

  const rangeZoneIds = useMemo(() => {
    if (interactionMode === "skill" && activeSkill) {
      return [...activeSkill.validTargetZoneIds];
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
  }, [interactionMode, activeSkill, match.enemies, validAttackTargetSet]);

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
        ? getBestDoorOpener(inventory, match.equipmentDeck.definitions)
        : null;
      const charTargets = isTurn ? getValidAttackTargetIds(soloState, charId) : [];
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
        hasAdjacentClosedDoor: isTurn && charDoors.length > 0 && charOpener !== null,
        hasValidAttackTarget: isTurn && charTargets.length > 0,
        canSearchDeck: isTurn && charSearch.allowed,
        hasAllyInSameZone: isTurn && charTradeAllies.length > 0,
      });
    });
  }, [match, soloState, boardView.accessibleDestinationIds.length]);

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
        const presetKey = PRESET_KEYS[idx % PRESET_KEYS.length];
        const preset =
          SURVIVOR_MODEL_PRESETS[participant.characterId] ?? SURVIVOR_MODEL_PRESETS[presetKey];
        return {
          state: {
            entityId: participant.characterId,
            name: charDef?.name ?? participant.displayName,
            controllerId: participant.playerId,
            zoneId: entity?.zoneId ?? scenarioSpec.startZoneId,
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
          },
          model: preset,
        };
      });
  }, [match, scenarioSpec.startZoneId, selectedCharacterId]);

  const matchSeed = roomCode ?? `solo-${effectiveScenarioNumber}`;

  const hiddenSpawnEnemyIds = useMemo(
    () => computeHiddenSpawnEnemyIds(presentationQueue),
    [presentationQueue],
  );

  const presentationEnemyState = useMemo(
    () => computePresentationEnemyState(presentationQueue),
    [presentationQueue],
  );

  const activePresentationItem = presentationQueue[0] ?? null;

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

  const reducedMotion = useReducedMotion();
  const activeZoneId = match.navigation.entities[activeCharacterId]?.zoneId ?? null;
  const activeHeroPosition = useMemo(
    () =>
      activeZoneId !== null && activeZoneId !== "" && Object.hasOwn(zoneBoundsById, activeZoneId)
        ? zoneBoundsById[activeZoneId].center
        : null,
    [activeZoneId, zoneBoundsById],
  );

  const darkTiles = useMemo(() => darkInteriors(match), [match]);
  const darkZones = useMemo(() => darkInteriorZones(match), [match]);

  const noiseEntries = useMemo(() => {
    const entries: Array<{ zoneId: ZoneId; count: number; bounds: ZoneWorldBounds }> = [];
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

  const doorPlacements = useMemo(() => {
    const list: Array<{
      doorId: DoorId;
      state: "open" | "closed" | "locked";
      color: "neutral" | "blue" | "green";
      fromZoneId: ZoneId;
      toZoneId: ZoneId;
      fromZone: ZoneWorldBounds;
      toZone: ZoneWorldBounds;
      placement: EdgeMidpointResult;
    }> = [];
    for (const door of Object.values(match.navigation.graph.doors)) {
      const conn = Object.values(match.navigation.graph.connections).find(
        (c) => c.doorId === door.id,
      );
      if (!conn) continue;
      if (!Object.hasOwn(zoneBoundsById, conn.from) || !Object.hasOwn(zoneBoundsById, conn.to))
        continue;
      const fromBounds = zoneBoundsById[conn.from];
      const toBounds = zoneBoundsById[conn.to];
      const state: "open" | "closed" | "locked" =
        door.state === "open" ? "open" : door.state === "locked" ? "locked" : "closed";
      const rawColor = door.metadata?.color;
      const color: "neutral" | "blue" | "green" =
        rawColor === "blue" ? "blue" : rawColor === "green" ? "green" : "neutral";
      const placement =
        resolveBoardDoorPlacement(door.id, boardTiles, DEFAULT_TILE_SIZE) ??
        computeEdgeMidpoint(fromBounds, toBounds, 0);
      list.push({
        doorId: door.id,
        state,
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

  const enqueueRoundResolutionPresentation = useCallback(
    (rr: SoloRoundResolution, nextState: SoloMatchState) => {
      const survivorNamesById: Record<string, string> = {};
      for (const p of nextState.match.participants) {
        survivorNamesById[p.characterId] =
          nextState.match.characterDefinitions[p.characterId]?.name ?? p.displayName;
      }
      const dangerOrder = ["blue", "yellow", "orange", "red"] as const;
      let maxRank = 0;
      for (const ch of Object.values(nextState.match.characters)) {
        if (ch.health <= 0) continue;
        const r = dangerOrder.indexOf(ch.dangerLevel);
        if (r > maxRank) maxRank = r;
      }
      const dangerLevel = dangerOrder[maxRank] ?? "blue";
      const activeZones = nextState.spawnTokens.filter((t) => t.active).map((t) => t.zoneId);
      const drawnCards: DebugDrawnCardView[] = rr.drawnSpawnCards
        ? rr.drawnSpawnCards
            .map((rec): DebugDrawnCardView | null => {
              if (!Object.hasOwn(nextState.zombieDeck.cardsById, rec.cardId)) return null;
              const card = nextState.zombieDeck.cardsById[rec.cardId];
              return {
                card,
                zoneId: rec.zoneId,
                dangerLevel,
                wrapAroundPass: rec.wrapAroundPass,
                reshuffledBeforeDraw: rec.reshuffledBeforeDraw,
                effectSummary: formatZombieCardEffect(card, dangerLevel),
                spawnedCount: rec.spawnedEnemyIds.length,
                spawnedEnemyIds: rec.spawnedEnemyIds,
              };
            })
            .filter((item): item is DebugDrawnCardView => item !== null)
        : (rr.drawnSpawnCardIds ?? [])
            .map((cardId, idx): DebugDrawnCardView | null => {
              if (!Object.hasOwn(nextState.zombieDeck.cardsById, cardId)) return null;
              const card = nextState.zombieDeck.cardsById[cardId];
              const zoneId =
                activeZones[idx % Math.max(1, activeZones.length)] ??
                nextState.match.spawnZones[0] ??
                "";
              return {
                card,
                zoneId,
                dangerLevel,
                wrapAroundPass: idx >= activeZones.length,
                reshuffledBeforeDraw: false,
                effectSummary: formatZombieCardEffect(card, dangerLevel),
                spawnedCount: 0,
                spawnedEnemyIds: [],
              };
            })
            .filter((item): item is DebugDrawnCardView => item !== null);

      const activeNecromancersCount = nextState.match.enemies.filter(
        (e) => e.health > 0 && e.typeId === "necromancer",
      ).length;
      const queue = buildRoundPresentationQueue({
        enemyAttacks: rr.enemyAttacks,
        enemyMoves: rr.enemyMoves,
        survivorNamesById,
        drawnCards,
        extraActivations: rr.extraActivations,
        activeNecromancersCount,
      });
      if (queue.some((item) => item.kind === "zombie_movement")) {
        setEnemyMovements({});
      }
      if (queue.length > 0) {
        setPresentationQueue(queue);
      }
    },
    [],
  );

  const handleDebugApplyStep = useCallback(
    (summary: DebugStepSummary, isPresetReload = false) => {
      const survivorNamesById: Record<string, string> = {};
      for (const p of summary.state.match.participants) {
        survivorNamesById[p.characterId] =
          summary.state.match.characterDefinitions[p.characterId]?.name ?? p.displayName;
      }
      const activeNecromancersCount = summary.state.match.enemies.filter(
        (e) => e.health > 0 && e.typeId === "necromancer",
      ).length;
      const queue = !isPresetReload
        ? buildRoundPresentationQueue({
            enemyAttacks: summary.enemyAttacks,
            enemyMoves: summary.enemyMoves,
            survivorNamesById,
            drawnCards: summary.drawnCards,
            extraActivations: summary.extraActivations,
            activeNecromancersCount,
          })
        : [];

      if (isPresetReload || queue.some((item) => item.kind === "zombie_movement")) {
        setEnemyMovements({});
        if (isPresetReload) {
          setPresentationQueue([]);
        }
      } else {
        const moves = computeEnemyMovements(soloState.match.enemies, summary.state.match.enemies);
        if (Object.keys(moves).length > 0) {
          setEnemyMovements(moves);
          setMovementSeq((v) => v + 1);
        }
      }
      setSoloState(summary.state);
      const nextActive = summary.state.match.participants.find(
        (p) => p.playerId === summary.state.match.activePlayerId,
      );
      if (
        nextActive &&
        (isPresetReload || !Object.hasOwn(summary.state.match.characters, selectedCharacterId))
      ) {
        setSelectedCharacterId(nextActive.characterId);
      }
      setZombiePhaseNotice(summary.message);
      appendLog("system", summary.message, "Debug Loop", undefined, summary.state.match.round);

      if (queue.length > 0) {
        setPresentationQueue(queue);
      }
    },
    [soloState.match.enemies, selectedCharacterId, appendLog],
  );

  useEffect(() => {
    if (!shouldAutoEndTurn(soloState.match, settings, getSoloFreeActionOptions(soloState))) {
      return () => {
        /* no-op */
      };
    }
    const timer = window.setTimeout(() => {
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId;
      const autoEndResult = dispatchSoloCommand(soloState, { type: "end_turn" });
      if (!autoEndResult.ok) return;
      for (const event of audioRevisionGate.current(
        soloState.match,
        { type: "end_turn" },
        autoEndResult,
      ))
        emitAudio(event);
      const moves = computeEnemyMovements(
        soloState.match.enemies,
        autoEndResult.state.match.enemies,
      );
      if (Object.keys(moves).length > 0) {
        setEnemyMovements(moves);
        setMovementSeq((v) => v + 1);
      }
      if (autoEndResult.roundResolution) {
        const rr = autoEndResult.roundResolution;
        setZombiePhaseNotice(hordeNotice(rr, match));
        enqueueRoundResolutionPresentation(rr, autoEndResult.state);
      }
      setSoloState(autoEndResult.state);
      const nextActive = autoEndResult.state.match.participants.find(
        (p) => p.playerId === autoEndResult.state.match.activePlayerId,
      );
      if (nextActive) {
        setSelectedCharacterId(nextActive.characterId);
      }
      appendLog(
        "system",
        `Ações esgotadas — turno encerrado automaticamente. ${autoEndResult.message}`,
        actorName,
        undefined,
        autoEndResult.state.match.round,
      );
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    soloState,
    settings,
    match,
    activeCharacterId,
    appendLog,
    emitAudio,
    enqueueRoundResolutionPresentation,
  ]);

  const executeCommand = useCallback(
    (command: SoloCommand) => {
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId;
      const { result, autoEndResult, finalState } = dispatchSoloCommandWithAutoEnd(
        soloState,
        command,
        settings,
      );

      setDiceRoll(null);
      if (!result.ok) {
        const msg =
          result.errorCode !== undefined && result.errorCode !== ""
            ? explainCommandRejection(result.errorCode, result.message)
            : result.message;
        appendLog("rejection", msg, actorName, result.errorCode);
        return;
      }

      for (const event of audioRevisionGate.current(soloState.match, command, result))
        emitAudio(event);
      if (autoEndResult) {
        for (const event of audioRevisionGate.current(
          result.state.match,
          { type: "end_turn" },
          autoEndResult,
        ))
          emitAudio(event);
      }
      const moves = computeEnemyMovements(soloState.match.enemies, finalState.match.enemies);
      if (Object.keys(moves).length > 0) {
        setEnemyMovements(moves);
        setMovementSeq((v) => v + 1);
      }
      setSoloState(finalState);
      if (finalState.match.activePlayerId !== soloState.match.activePlayerId) {
        const nextActive = finalState.match.participants.find(
          (p) => p.playerId === finalState.match.activePlayerId,
        );
        if (nextActive) {
          setSelectedCharacterId(nextActive.characterId);
        }
      }

      const resolvedRound = result.roundResolution ?? autoEndResult?.roundResolution;
      if (resolvedRound) {
        setZombiePhaseNotice(hordeNotice(resolvedRound, match));
        enqueueRoundResolutionPresentation(resolvedRound, finalState);
      }

      if (command.type === "move") {
        setSelectedZoneId(command.targetZoneId);
        appendLog("action", result.message, actorName, undefined, result.state.match.round);
      } else if (command.type === "open_door") {
        setInteractionMode("inspect");
        if (result.doorAttempt && result.doorAttempt.mode === "roll") {
          const da = result.doorAttempt;
          setDiceRoll({
            id: da.attemptId,
            title: "Abrir porta",
            rolls: da.rolls,
            threshold: da.accuracy ?? 4,
            hits: da.rolls.filter((value) => value >= (da.accuracy ?? 4)).length,
            subtitle: da.opened
              ? `${da.actorName} (${da.itemName}) — Porta aberta${da.noisy ? " • +1 barulho" : ""}`
              : `${da.actorName} (${da.itemName}) — Falhou ao arrombar${da.noisy ? " (Barulho!)" : ""}`,
          });
        }
        appendLog("action", result.message, actorName, undefined, result.state.match.round);
      } else if (command.type === "attack" && result.combat) {
        const c = result.combat;
        setInteractionMode("inspect");
        setDiceRoll(buildCombatDiceRoll(c));
        if (c.enemyDefeated && targetedEnemyId === c.targetEnemyId) {
          setTargetedEnemyId(null);
        }
        appendLog("combat", result.message, actorName, undefined, result.state.match.round);
      } else if (command.type === "end_turn") {
        const nextActive = finalState.match.participants.find(
          (p) => p.playerId === finalState.match.activePlayerId,
        );
        if (nextActive) {
          setSelectedCharacterId(nextActive.characterId);
        }
        appendLog("system", result.message, actorName, undefined, finalState.match.round);
        return;
      } else if (
        command.type === "interact" ||
        command.type === "pickup_objective" ||
        command.type === "pickup_vault_artifact" ||
        command.type === "escape_exit"
      ) {
        appendLog("mission", result.message, actorName, undefined, result.state.match.round);
      } else {
        appendLog("action", result.message, actorName, undefined, result.state.match.round);
      }

      if (autoEndResult) {
        const nextActive = finalState.match.participants.find(
          (p) => p.playerId === finalState.match.activePlayerId,
        );
        if (nextActive) {
          setSelectedCharacterId(nextActive.characterId);
        }
        appendLog(
          "system",
          `Ações esgotadas — turno encerrado automaticamente. ${autoEndResult.message}`,
          actorName,
          undefined,
          finalState.match.round,
        );
      }
    },
    [
      soloState,
      settings,
      match,
      activeCharacterId,
      targetedEnemyId,
      appendLog,
      emitAudio,
      enqueueRoundResolutionPresentation,
    ],
  );

  const executeCommandSequence = useCallback(
    (commands: readonly SoloCommand[]) => {
      if (commands.length === 0) return;
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId;
      const execution = executeSoloCommandSequence(soloState, commands);
      if (!execution.ok && execution.steps.length === 0) {
        const failed = execution.failedStep?.result;
        if (failed) {
          const msg =
            failed.errorCode !== undefined && failed.errorCode !== ""
              ? explainCommandRejection(failed.errorCode, failed.message)
              : failed.message;
          appendLog("rejection", msg, actorName, failed.errorCode);
        }
        return;
      }

      let lastMovedZone: ZoneId | null = null;
      let latestRoundResolution = execution.steps.at(-1)?.result.roundResolution;

      for (const step of execution.steps) {
        if (!step.result.ok) {
          const msg =
            step.result.errorCode !== undefined && step.result.errorCode !== ""
              ? explainCommandRejection(step.result.errorCode, step.result.message)
              : step.result.message;
          appendLog("rejection", msg, actorName, step.result.errorCode);
          break;
        }
        for (const event of audioRevisionGate.current(
          step.prevState.match,
          step.command,
          step.result,
        )) {
          emitAudio(event);
        }
        if (step.result.roundResolution) {
          latestRoundResolution = step.result.roundResolution;
        }
        if (step.command.type === "move") {
          lastMovedZone = step.command.targetZoneId;
          appendLog(
            "action",
            step.result.message,
            actorName,
            undefined,
            step.result.state.match.round,
          );
        } else if (step.command.type === "attack" && step.result.combat) {
          const c = step.result.combat;
          setInteractionMode("inspect");
          setDiceRoll(buildCombatDiceRoll(c));
          if (c.enemyDefeated && targetedEnemyId === c.targetEnemyId) {
            setTargetedEnemyId(null);
          }
          appendLog(
            "combat",
            step.result.message,
            actorName,
            undefined,
            step.result.state.match.round,
          );
        } else if (
          step.command.type === "interact" ||
          step.command.type === "pickup_objective" ||
          step.command.type === "pickup_vault_artifact" ||
          step.command.type === "escape_exit"
        ) {
          appendLog(
            "mission",
            step.result.message,
            actorName,
            undefined,
            step.result.state.match.round,
          );
        } else {
          appendLog(
            "action",
            step.result.message,
            actorName,
            undefined,
            step.result.state.match.round,
          );
        }
      }

      if (lastMovedZone !== null && lastMovedZone !== "") {
        setSelectedZoneId(lastMovedZone);
      }

      let finalState = execution.finalState;
      let autoEndResult = null as ReturnType<typeof dispatchSoloCommand> | null;
      if (shouldAutoEndTurn(finalState.match, settings, getSoloFreeActionOptions(finalState))) {
        const candidate = dispatchSoloCommand(finalState, { type: "end_turn" });
        if (candidate.ok) {
          autoEndResult = candidate;
          for (const event of audioRevisionGate.current(
            finalState.match,
            { type: "end_turn" },
            candidate,
          )) {
            emitAudio(event);
          }
          finalState = candidate.state;
          if (candidate.roundResolution) {
            latestRoundResolution = candidate.roundResolution;
          }
        }
      }

      const moves = computeEnemyMovements(soloState.match.enemies, finalState.match.enemies);
      if (Object.keys(moves).length > 0) {
        setEnemyMovements(moves);
        setMovementSeq((v) => v + 1);
      }
      setSoloState(finalState);
      if (finalState.match.activePlayerId !== soloState.match.activePlayerId) {
        const nextActive = finalState.match.participants.find(
          (p) => p.playerId === finalState.match.activePlayerId,
        );
        if (nextActive) {
          setSelectedCharacterId(nextActive.characterId);
        }
      }

      if (latestRoundResolution) {
        setZombiePhaseNotice(
          `Fase dos Zumbis (Rodada ${latestRoundResolution.roundCompleted}): ${latestRoundResolution.activatedEnemyCount} ativação(ões), ${latestRoundResolution.enemyAttacks.length} ataque(s), ${latestRoundResolution.spawnedEnemies.length} reforço(s).`,
        );
        enqueueRoundResolutionPresentation(latestRoundResolution, finalState);
      }

      if (autoEndResult) {
        const nextActive = finalState.match.participants.find(
          (p) => p.playerId === finalState.match.activePlayerId,
        );
        if (nextActive) {
          setSelectedCharacterId(nextActive.characterId);
        }
        appendLog(
          "system",
          `Ações esgotadas — turno encerrado automaticamente. ${autoEndResult.message}`,
          actorName,
          undefined,
          finalState.match.round,
        );
      }
    },
    [
      soloState,
      settings,
      match.characterDefinitions,
      activeCharacterId,
      targetedEnemyId,
      appendLog,
      emitAudio,
      enqueueRoundResolutionPresentation,
    ],
  );

  const executeActiveSkillOnZone = useCallback(
    (skill: ActivatableSkillInfo, targetZoneId: ZoneId, preferredEnemyId?: string) => {
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId;
      const originZone =
        match.navigation.entities[activeCharacterId]?.zoneId ??
        match.characters[activeCharacterId]?.zoneId;
      if (!originZone) return;

      const distance = getDistance(match.navigation.graph, originZone, targetZoneId) ?? 0;
      const targetZoneZombieCount = match.enemies.filter(
        (e) => e.health > 0 && e.zoneId === targetZoneId,
      ).length;
      const zombiesInOrigin = match.enemies.filter(
        (e) => e.health > 0 && e.zoneId === originZone,
      ).length;
      const los =
        originZone === targetZoneId ||
        hasLineOfSight(match.navigation.graph, originZone, targetZoneId);

      let request: SpecialSkillActionRequest | null = null;
      if (
        skill.skillId === "bloodlust_melee" ||
        skill.skillId === "bloodlust_ranged" ||
        skill.skillId === "bloodlust_magic" ||
        skill.skillId === "bloodlust_combat"
      ) {
        request = {
          skillId: skill.skillId,
          targetZoneId,
          distance,
          targetZoneZombieCount,
        };
      } else if (skill.skillId === "charge") {
        request = {
          skillId: "charge",
          targetZoneId,
          distance,
          targetZoneZombieCount,
        };
      } else if (skill.skillId === "sprint") {
        request = {
          skillId: "sprint",
          targetZoneId,
          distance,
        };
      } else if (skill.skillId === "jump") {
        request = {
          skillId: "jump",
          targetZoneId,
          distance,
          hasLineOfSight: los,
          startingZoneZombieCount: zombiesInOrigin,
        };
      } else if (skill.skillId === "shove") {
        request = {
          skillId: "shove",
          targetZoneId,
          distance,
          hasClearPath: true,
          zombiesInCurrentZone: zombiesInOrigin,
        };
      } else if (skill.skillId === "taunt") {
        request = {
          skillId: "taunt",
          targetZoneId,
          hasLineOfSight: los,
          zombiesInTargetZone: targetZoneZombieCount,
        };
      } else if (skill.skillId === "loud") {
        request = { skillId: "loud" };
      }

      if (!request) {
        appendLog(
          "rejection",
          `Habilidade "${skill.name}" ainda não possui seletor interativo.`,
          actorName,
        );
        return;
      }

      const skillCommand: SoloCommand = { type: "use_skill_action", request };
      const skillRes = dispatchSoloCommand(soloState, skillCommand);
      if (!skillRes.ok) {
        appendLog("rejection", skillRes.message, actorName, skillRes.errorCode);
        return;
      }

      setInteractionMode("inspect");
      setActiveSkillId(null);
      setSelectedZoneId(targetZoneId);
      for (const event of audioRevisionGate.current(soloState.match, skillCommand, skillRes)) {
        emitAudio(event);
      }
      appendLog("action", skillRes.message, actorName, undefined, skillRes.state.match.round);

      // Para Bloodlust, encadeia imediatamente o ataque gratuito na zona de destino
      if (skill.skillId.startsWith("bloodlust_")) {
        const targetEnemy =
          (preferredEnemyId !== undefined && preferredEnemyId !== ""
            ? skillRes.state.match.enemies.find(
                (e) => e.id === preferredEnemyId && e.health > 0 && e.zoneId === targetZoneId,
              )
            : undefined) ??
          skillRes.state.match.enemies.find((e) => e.health > 0 && e.zoneId === targetZoneId);

        const attackMode =
          skill.skillId === "bloodlust_melee"
            ? "melee"
            : skill.skillId === "bloodlust_ranged"
              ? "ranged"
              : skill.skillId === "bloodlust_magic"
                ? "magic"
                : undefined;

        if (targetEnemy) {
          const attackCmd: SoloCommand = {
            type: "attack",
            targetEnemyId: targetEnemy.id,
            ...(attackMode ? { attackMode } : {}),
          };
          const chained = dispatchSoloCommandWithAutoEnd(skillRes.state, attackCmd, settings);
          if (!chained.result.ok) {
            appendLog("rejection", chained.result.message, actorName, chained.result.errorCode);
          } else {
            for (const event of audioRevisionGate.current(
              skillRes.state.match,
              attackCmd,
              chained.result,
            )) {
              emitAudio(event);
            }
            const autoEndEvents = chained.autoEndResult
              ? audioRevisionGate.current(
                  chained.result.state.match,
                  { type: "end_turn" },
                  chained.autoEndResult,
                )
              : [];
            for (const event of autoEndEvents) {
              emitAudio(event);
            }
            const moves = computeEnemyMovements(
              soloState.match.enemies,
              chained.finalState.match.enemies,
            );
            if (Object.keys(moves).length > 0) {
              setEnemyMovements(moves);
              setMovementSeq((v) => v + 1);
            }
            setSoloState(chained.finalState);
            const resolvedRound =
              chained.result.roundResolution ?? chained.autoEndResult?.roundResolution;
            if (resolvedRound) {
              setZombiePhaseNotice(
                `Fase dos Zumbis (Rodada ${resolvedRound.roundCompleted}): ${resolvedRound.activatedEnemyCount} ativação(ões), ${resolvedRound.enemyAttacks.length} ataque(s), ${resolvedRound.spawnedEnemies.length} reforço(s).`,
              );
              enqueueRoundResolutionPresentation(resolvedRound, chained.finalState);
            }
            if (chained.result.combat) {
              const c = chained.result.combat;
              setDiceRoll(buildCombatDiceRoll(c, skill.name));
              const shouldClearTarget = c.enemyDefeated && targetedEnemyId === c.targetEnemyId;
              setTargetedEnemyId((prev) => (shouldClearTarget ? null : prev));
            }
            appendLog(
              "combat",
              chained.result.message,
              actorName,
              undefined,
              chained.result.state.match.round,
            );
            if (chained.autoEndResult) {
              const nextActive = chained.finalState.match.participants.find(
                (p) => p.playerId === chained.finalState.match.activePlayerId,
              );
              setSelectedCharacterId((prev) => nextActive?.characterId ?? prev);
              appendLog(
                "system",
                `Ações esgotadas — turno encerrado automaticamente. ${chained.autoEndResult.message}`,
                actorName,
                undefined,
                chained.finalState.match.round,
              );
            }
            return;
          }
        }
      }

      // Sem ataque encadeado: aplica estado da skill (respeitando auto-end-turn se 0 PA e 0 ações livres)
      if (
        shouldAutoEndTurn(skillRes.state.match, settings, getSoloFreeActionOptions(skillRes.state))
      ) {
        const autoEnd = dispatchSoloCommand(skillRes.state, { type: "end_turn" });
        const finalState = autoEnd.ok ? autoEnd.state : skillRes.state;
        setSoloState(finalState);
        if (autoEnd.ok) {
          const nextActive = finalState.match.participants.find(
            (p) => p.playerId === finalState.match.activePlayerId,
          );
          if (nextActive) setSelectedCharacterId(nextActive.characterId);
          appendLog(
            "system",
            `Ações esgotadas — turno encerrado automaticamente. ${autoEnd.message}`,
            actorName,
            undefined,
            finalState.match.round,
          );
        }
      } else {
        setSoloState(skillRes.state);
      }
    },
    [
      soloState,
      settings,
      match.characterDefinitions,
      match.navigation,
      match.characters,
      match.enemies,
      activeCharacterId,
      targetedEnemyId,
      appendLog,
      emitAudio,
      enqueueRoundResolutionPresentation,
    ],
  );

  const handleActivateSkill = useCallback(
    (skillId: string) => {
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId;
      if (match.mission.status !== "in_progress") return;
      const skill = activatableSkills.find((s) => s.skillId === skillId);
      if (!skill) return;
      if (!skill.enabled) {
        appendLog(
          "rejection",
          skill.disabledReason ?? "Habilidade indisponível no momento.",
          actorName,
        );
        return;
      }
      if (skill.targeting === "self") {
        const originZone =
          match.navigation.entities[activeCharacterId]?.zoneId ??
          match.characters[activeCharacterId]?.zoneId;
        if (originZone) {
          executeActiveSkillOnZone(skill, originZone);
        }
        return;
      }
      if (interactionMode === "skill" && activeSkillId === skill.skillId) {
        setInteractionMode("inspect");
        setActiveSkillId(null);
      } else {
        setInteractionMode("skill");
        setActiveSkillId(skill.skillId);
        setTargetedEnemyId(null);
      }
    },
    [
      match.characterDefinitions,
      match.mission.status,
      match.navigation.entities,
      match.characters,
      activeCharacterId,
      activatableSkills,
      interactionMode,
      activeSkillId,
      executeActiveSkillOnZone,
      appendLog,
    ],
  );

  const handleRequestMove = useCallback(
    (targetZoneId: ZoneId) => {
      // Proteção definitiva contra Bug #7: em modo ataque, porta ou habilidade, clique em zona NUNCA move!
      if (interactionMode !== "move") return;
      setInteractionMode("inspect");
      executeCommand({ type: "move", targetZoneId });
    },
    [interactionMode, executeCommand],
  );

  const handleMoveToZone = useCallback(
    (targetZoneId: ZoneId) => {
      if (interactionMode !== "move" || match.mission.status !== "in_progress") return;
      if (targetZoneId === activeZoneId) return;
      if (boardView.accessibleDestinationIds.includes(targetZoneId)) {
        executeCommand({ type: "move", targetZoneId });
        return;
      }
      const movePlan = planMultiStepMove(soloState, targetZoneId, activeCharacterId);
      if (movePlan.ok && movePlan.commands.length > 0) {
        executeCommandSequence(movePlan.commands);
      } else if (
        movePlan.reasonCode !== undefined &&
        movePlan.reasonCode !== "" &&
        movePlan.reasonCode !== "SAME_ZONE"
      ) {
        appendLog("rejection", movePlan.message, activeCharacterName, movePlan.reasonCode);
      }
    },
    [
      interactionMode,
      match.mission.status,
      activeZoneId,
      boardView.accessibleDestinationIds,
      executeCommand,
      soloState,
      activeCharacterId,
      executeCommandSequence,
      appendLog,
      activeCharacterName,
    ],
  );

  const handleSelectZone = useCallback(
    (zoneId: ZoneId) => {
      setSelectedZoneId(zoneId);
      if (interactionMode === "skill" && activeSkill) {
        if (activeSkillZoneSet.has(zoneId)) {
          executeActiveSkillOnZone(activeSkill, zoneId);
        } else {
          appendLog(
            "rejection",
            `Zona fora do alcance de ${activeSkill.name}. Clique em um zumbi ou zona destacada, ou pressione ESC para cancelar.`,
            activeCharacterName,
          );
        }
        return;
      }
      if (interactionMode === "attack") {
        const validEnemyInZone = match.enemies.find(
          (e) => e.health > 0 && e.zoneId === zoneId && validAttackTargetSet.has(e.id),
        );
        if (validEnemyInZone) {
          executeCommand({ type: "attack", targetEnemyId: validEnemyInZone.id });
        } else {
          appendLog(
            "rejection",
            "Nenhum zumbi no alcance da arma equipada nesta zona. Clique em um alvo destacado ou pressione ESC para cancelar.",
            activeCharacterName,
          );
        }
        return;
      }
      if (interactionMode === "move" && match.mission.status === "in_progress") {
        if (zoneId === activeZoneId || boardView.accessibleDestinationIds.includes(zoneId)) {
          return;
        }
        const movePlan = planMultiStepMove(soloState, zoneId, activeCharacterId);
        if (movePlan.ok && movePlan.commands.length > 0) {
          executeCommandSequence(movePlan.commands);
        } else if (
          movePlan.reasonCode !== undefined &&
          movePlan.reasonCode !== "" &&
          movePlan.reasonCode !== "SAME_ZONE"
        ) {
          appendLog("rejection", movePlan.message, activeCharacterName, movePlan.reasonCode);
        }
      }
    },
    [
      interactionMode,
      activeSkill,
      activeSkillZoneSet,
      executeActiveSkillOnZone,
      match.enemies,
      match.mission.status,
      validAttackTargetSet,
      executeCommand,
      executeCommandSequence,
      activeZoneId,
      boardView.accessibleDestinationIds,
      soloState,
      activeCharacterId,
      appendLog,
      activeCharacterName,
    ],
  );

  const handleSelectEnemy = useCallback(
    (intent: EnemySelectIntent) => {
      if (match.mission.status !== "in_progress") return;
      if (!interactableEnemyIdSet.has(intent.enemyId)) return;
      setTargetedEnemyId(intent.enemyId);
      setSelectedZoneId(intent.zoneId);
      if (interactionMode === "skill" && activeSkill) {
        if (activeSkillZoneSet.has(intent.zoneId)) {
          executeActiveSkillOnZone(activeSkill, intent.zoneId, intent.enemyId);
        }
        return;
      }
      if (validAttackTargetSet.has(intent.enemyId)) {
        executeCommand({ type: "attack", targetEnemyId: intent.enemyId });
        return;
      }
      if (interactionMode === "move") {
        const chargePlan = planMeleeChargeAndAttack(soloState, intent.enemyId, activeCharacterId);
        if (chargePlan.ok && chargePlan.commands.length > 0) {
          executeCommandSequence(chargePlan.commands);
        }
      }
    },
    [
      match.mission.status,
      interactableEnemyIdSet,
      interactionMode,
      activeSkill,
      activeSkillZoneSet,
      executeActiveSkillOnZone,
      validAttackTargetSet,
      executeCommand,
      executeCommandSequence,
      soloState,
      activeCharacterId,
    ],
  );

  const handleRequestOpenDoor = useCallback(
    (doorId: DoorId) => {
      executeCommand({ type: "open_door", doorId });
    },
    [executeCommand],
  );

  const handleSelectItem = useCallback(
    (characterId: string, item: EquippedItemView) => {
      if (characterId !== activeCharacterId) return;
      if (!Object.hasOwn(match.inventories, characterId)) return;
      const inv = match.inventories[characterId];
      const isInBackpack = inv.backpack.some((i) => i.instanceId === item.instanceId);
      if (isInBackpack) {
        const targetSlot = item.category === "armor" ? "armor" : "hands";
        executeCommand({ type: "equip", instanceId: item.instanceId, targetSlot });
      } else {
        executeCommand({ type: "unequip", instanceId: item.instanceId });
      }
    },
    [activeCharacterId, match.inventories, executeCommand],
  );

  const handleInventoryAction = useCallback(
    (action: HudInventoryAction) => {
      if (action.characterId !== activeCharacterId) return;
      switch (action.type) {
        case "equip":
          if (action.targetSlot === "leftHand" || action.targetSlot === "rightHand") {
            executeCommand({
              type: "reorganize",
              operations: [
                {
                  type: "move",
                  instanceId: action.instanceId,
                  to: action.targetSlot,
                },
              ],
              free: soloState.freeReorganizeAllowedForCharId === activeCharacterId,
            });
            return;
          }
          executeCommand({
            type: "equip",
            instanceId: action.instanceId,
            targetSlot: action.targetSlot,
          });
          return;
        case "unequip":
          executeCommand({
            type: "unequip",
            instanceId: action.instanceId,
          });
          return;
        case "swap":
          executeCommand({
            type: "reorganize",
            operations: [
              {
                type: "swap",
                instanceIdA: action.instanceIdA,
                instanceIdB: action.instanceIdB,
              },
            ],
            free: soloState.freeReorganizeAllowedForCharId === activeCharacterId,
          });
          return;
        case "discard":
          executeCommand({
            type: "discard",
            instanceId: action.instanceId,
          });
          return;
        case "consume_food":
          executeCommand({
            type: "consume_food",
            instanceId: action.instanceId,
          });
          return;
        case "cast_enchantment":
          executeCommand({
            type: "cast_enchantment",
            enchantmentId: action.enchantmentId,
            copyInstanceId: action.copyInstanceId,
          });
          break;
      }
    },
    [activeCharacterId, soloState.freeReorganizeAllowedForCharId, executeCommand],
  );

  const contextualInteraction = useMemo<{
    readonly enabled: boolean;
    readonly label: string;
    readonly shortLabel: string;
    readonly disabledReason: string | null;
    readonly command: SoloCommand | null;
  }>(() => {
    const isActiveMatch = match.mission.status === "in_progress";
    const isViewingActive = selectedCharacterId === activeCharacterId;
    const hasActions = activeCharacterActions > 0;
    const hasObjectiveTokens = Object.keys(match.mission.objectiveTokens ?? {}).length > 0;

    const untakenObjectiveHere = activeZoneId
      ? Object.values(match.mission.objectiveTokens ?? {}).find(
          (t) => !t.taken && t.zoneId === activeZoneId,
        )
      : undefined;

    if (untakenObjectiveHere) {
      const enabled = isActiveMatch && isViewingActive && hasActions;
      return {
        enabled,
        label: "Coletar Objetivo (+5 XP)",
        shortLabel: "Objetivo",
        disabledReason: enabled
          ? null
          : !isViewingActive
            ? "Aguarde o turno deste sobrevivente."
            : "Sem ações restantes neste turno.",
        command: { type: "pickup_objective", objectiveId: untakenObjectiveHere.id },
      };
    }

    const vaultHere = activeZoneId
      ? Object.values(match.mission.vaults ?? {}).find(
          (v) => v.zoneId === activeZoneId && v.remainingArtifacts.length > 0,
        )
      : undefined;

    if (vaultHere) {
      const enabled = isActiveMatch && isViewingActive && hasActions;
      return {
        enabled,
        label: "Coletar Artefato do Cofre",
        shortLabel: "Artefato",
        disabledReason: enabled
          ? null
          : !isViewingActive
            ? "Aguarde o turno deste sobrevivente."
            : "Sem ações restantes neste turno.",
        command: { type: "pickup_vault_artifact", vaultId: vaultHere.id },
      };
    }

    if (match.exitZoneId !== null && activeZoneId === match.exitZoneId) {
      const zombiesAtExit = match.enemies.some(
        (e) => e.health > 0 && e.zoneId === match.exitZoneId,
      );
      const alreadyEscaped = match.mission.survivors[activeCharacterId]?.escaped === true;
      const enabled =
        isActiveMatch && isViewingActive && hasActions && !zombiesAtExit && !alreadyEscaped;
      return {
        enabled,
        label: "Escapar pela Saída",
        shortLabel: "Escapar",
        disabledReason: enabled
          ? null
          : alreadyEscaped
            ? "Este sobrevivente já escapou pela saída."
            : zombiesAtExit
              ? "Elimine os zumbis na zona de saída antes de escapar."
              : !isViewingActive
                ? "Aguarde o turno deste sobrevivente."
                : "Sem ações restantes neste turno.",
        command: { type: "escape_exit" },
      };
    }

    if (activeZoneId && match.beaconZones.includes(activeZoneId)) {
      const enabled = isActiveMatch && isViewingActive && hasActions;
      return {
        enabled,
        label: "Acender Farol",
        shortLabel: "Farol",
        disabledReason: enabled
          ? null
          : !isViewingActive
            ? "Aguarde o turno deste sobrevivente."
            : "Sem ações restantes neste turno.",
        command: { type: "interact" },
      };
    }

    return {
      enabled: false,
      label: hasObjectiveTokens ? "Coletar Objetivo" : "Acender Farol",
      shortLabel: hasObjectiveTokens ? "Objetivo" : "Farol",
      disabledReason: hasObjectiveTokens
        ? "Mova-se até uma zona com token de objetivo para coletá-lo."
        : "Nenhum farol ou ponto de interação nesta zona.",
      command: null,
    };
  }, [
    match.mission.status,
    match.mission.objectiveTokens,
    match.mission.vaults,
    match.mission.survivors,
    match.exitZoneId,
    match.beaconZones,
    match.enemies,
    selectedCharacterId,
    activeCharacterId,
    activeCharacterActions,
    activeZoneId,
  ]);

  const handleHudAction = useCallback(
    (intent: HudActionIntent) => {
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId;
      if (match.mission.status !== "in_progress") return;

      if (intent.type === "move") {
        setInteractionMode((prev) => (prev === "move" ? "inspect" : "move"));
        setTargetedEnemyId(null);
        if (boardView.accessibleDestinationIds.length === 0) {
          appendLog("rejection", "Nenhuma zona adjacente acessível no momento.", actorName);
        }
        return;
      }

      if (intent.type === "open_door") {
        if (adjacentClosedDoorIds.length === 0) {
          appendLog("rejection", "Nenhuma porta fechada adjacente a este sobrevivente.", actorName);
          return;
        }
        if (!activeDoorOpener) {
          appendLog(
            "rejection",
            `${actorName} precisa equipar uma arma corpo a corpo (Espada, Adaga, Machado ou Martelo) na mão para abrir portas.`,
            actorName,
            "NO_DOOR_OPENER",
          );
          return;
        }
        if (adjacentClosedDoorIds.length === 1) {
          executeCommand({ type: "open_door", doorId: adjacentClosedDoorIds[0] });
        } else {
          setInteractionMode("door");
        }
        return;
      }

      if (intent.type === "search") {
        setInteractionMode("inspect");
        executeCommand({ type: "search", preferSlot: "backpack" });
        return;
      }

      if (intent.type === "equip") {
        setInteractionMode("inspect");
        const inv = match.inventories[activeCharacterId];
        const firstBackpack = inv?.backpack[0];
        if (firstBackpack !== undefined) {
          const def = DEFAULT_ITEM_DEFINITIONS[firstBackpack.definitionId];
          executeCommand({
            type: "equip",
            instanceId: firstBackpack.instanceId,
            targetSlot: def?.equippableInArmorSlot === true ? "armor" : "hands",
          });
        } else {
          appendLog("rejection", "Nenhum item na mochila para equipar.", actorName);
        }
        return;
      }

      if (intent.type === "trade") {
        if (tradeEligibleAllyIds.length === 0) {
          appendLog(
            "rejection",
            "Nenhum aliado vivo na mesma zona para trocar equipamentos.",
            actorName,
            "NOT_SAME_ZONE",
          );
          return;
        }
        setInteractionMode("inspect");
        setIsTradeModalOpen(true);
        return;
      }

      if (intent.type === "attack") {
        if (validAttackTargetIds.length === 0) {
          appendLog(
            "rejection",
            "Nenhum zumbi no alcance/linha de visão da arma equipada.",
            actorName,
            "OUT_OF_RANGE",
          );
          return;
        }
        if (
          targetedEnemyId !== null &&
          targetedEnemyId !== "" &&
          validAttackTargetSet.has(targetedEnemyId)
        ) {
          executeCommand({ type: "attack", targetEnemyId: targetedEnemyId });
          return;
        }
        if (validAttackTargetIds.length === 1) {
          executeCommand({ type: "attack", targetEnemyId: validAttackTargetIds[0] });
          return;
        }
        // Múltiplos alvos válidos: entra em modo ataque sem mover o personagem
        setInteractionMode((prev) => (prev === "attack" ? "inspect" : "attack"));
        return;
      }

      if (intent.type === "interact") {
        setInteractionMode("inspect");
        executeCommand(contextualInteraction.command ?? { type: "interact" });
        return;
      }

      if (intent.type === "end_turn") {
        setInteractionMode("inspect");
        executeCommand({ type: "end_turn" });
      }
    },
    [
      match.characterDefinitions,
      match.mission.status,
      match.inventories,
      activeCharacterId,
      boardView.accessibleDestinationIds.length,
      adjacentClosedDoorIds,
      activeDoorOpener,
      tradeEligibleAllyIds.length,
      validAttackTargetIds,
      validAttackTargetSet,
      targetedEnemyId,
      contextualInteraction.command,
      executeCommand,
      appendLog,
    ],
  );

  const handleConfirmTrade = useCallback(
    (payload: TradeConfirmPayload) => {
      setIsTradeModalOpen(false);
      executeCommand({
        type: "trade",
        targetCharacterId: payload.targetCharacterId,
        giveToTarget: payload.giveToTarget,
        giveToActor: payload.giveToActor,
      });
    },
    [executeCommand],
  );

  const effectiveExitZoneId = useMemo<ZoneId | null>(() => {
    if (match.exitZoneId !== null) return match.exitZoneId;
    if (
      !match.missionDefinition.officialQuest &&
      match.missionDefinition.objective.kind === "beacon_and_exit"
    ) {
      return match.missionDefinition.objective.exitZoneId;
    }
    return null;
  }, [match.exitZoneId, match.missionDefinition]);

  const missionStatusView = useMemo<MissionStatusView>(
    () => ({
      missionId: match.missionDefinition.id,
      missionName:
        roomCode !== undefined && roomCode !== ""
          ? `${match.missionDefinition.name} · Sala ${roomCode}`
          : `${match.missionDefinition.name} · Solo (${SOLO_DIFFICULTY_META[soloState.difficulty].label})`,
      round: match.round,
      phase: match.mission.status === "in_progress" ? "players" : "ended",
      activePlayerId: match.activePlayerId,
      activePlayerName: activeCharacterName,
      status: match.mission.status,
      objective: match.missionDefinition.objective,
      officialQuest: match.missionDefinition.officialQuest,
      objectiveTokens: match.mission.objectiveTokens,
      killedEnemiesByType: match.mission.killedEnemiesByType,
      vaultArtifactsTakenCount: Object.values(match.mission.vaults ?? {}).reduce(
        (sum, vault) => sum + vault.takenArtifacts.length,
        0,
      ),
      activeBeaconZones: match.mission.activeBeaconZones,
      litZones: match.mission.litZones,
      pressureLevel: match.pressure.level,
      outcomeReason: match.mission.outcomeReason,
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

  const prompt =
    interactionMode === "skill" && activeSkill
      ? activeSkill.name
      : interactionMode === "attack"
        ? "Escolha um zumbi ao alcance"
        : interactionMode === "door"
          ? "Escolha a porta adjacente"
          : interactionMode === "move"
            ? "Escolha o destino"
            : "";
  const modeHint =
    `Vez de ${activeCharacterName} · ${activeCharacterActions} ${activeCharacterActions === 1 ? "ação" : "ações"}` +
    (prompt ? ` · ${prompt} (Esc cancela)` : "");

  return (
    <div className={styles.stage}>
      <div
        className={styles.canvasHost}
        data-cursor={canvasCursor}
        onPointerDown={() => {
          setIsDraggingBoard(true);
        }}
        onPointerUp={() => {
          setIsDraggingBoard(false);
        }}
        onPointerCancel={() => {
          setIsDraggingBoard(false);
        }}
        onPointerLeave={() => {
          setIsDraggingBoard(false);
        }}
      >
        <CameraProvider>
          <Canvas
            frameloop="demand"
            orthographic
            shadows={settings.shadowsEnabled}
            dpr={
              settings.graphicsQuality === "low"
                ? [1, 1]
                : settings.graphicsQuality === "medium"
                  ? [1, 1.5]
                  : [1, 2]
            }
            gl={{
              antialias: settings.graphicsQuality !== "low",
              toneMapping: THREE.AgXToneMapping,
              toneMappingExposure: 1.02,
            }}
            camera={{ position: [8, 22, 16], near: 0.1, far: 150 }}
            onCreated={() => {
              requestAnimationFrame(() => {
                setIsSceneReady(true);
              });
            }}
          >
            <RenderCounterProbe id="GameBoardCanvasTree" />
            <color attach="background" args={["#0c0a09"]} />
            <SceneEnvironmentAndPost />
            <CameraController
              boardBounds={boardBounds}
              controllerRef={cameraControllerRef}
              config={GAME_TABLE_CAMERA_CONFIG}
            />
            <ActiveTurnCameraFocus
              controllerRef={cameraControllerRef}
              turnKey={`${match.matchId}:${match.round}:${match.activePlayerId}`}
              position={activeHeroPosition}
              reducedMotion={reducedMotion}
              enabled={match.mission.status === "in_progress" && presentationQueue.length === 0}
            />
            <PresentationCameraFocus
              controllerRef={cameraControllerRef}
              activeItem={activePresentationItem}
              zoneBoundsById={zoneBoundsById}
              returnPosition={activeHeroPosition}
              reducedMotion={reducedMotion}
            />
            <Atmosphere bounds={boardBounds} />
            <BoardRenderer
              tiles={boardTiles}
              renderMode={floorRenderMode}
              floorPlan={floorPlan}
              floorManifest={floorManifest}
              lighting={{ preset: "twilight" }}
              showTableFrame={false}
            >
              <Scenery tiles={boardTiles} tileSize={DEFAULT_TILE_SIZE} />
              <BoardDecalsLayer
                bounds={boardBounds}
                zoneBoundsById={zoneBoundsById}
                spawnZones={match.spawnZones}
                beaconZones={match.beaconZones}
                seed={matchSeed}
              />
              <ActiveHeroLight position={activeHeroPosition} reducedMotion={reducedMotion} />
              <RoomShadows
                tiles={boardTiles}
                dark={darkTiles}
                darkZones={darkZones}
                tileSize={DEFAULT_TILE_SIZE}
              />
              {cues.map((cue) => (
                <EventEffects key={cue.id} cue={cue} finish={finish} />
              ))}
              {doorPlacements.slice(0, 4).map((door) => (
                <pointLight
                  key={door.doorId}
                  position={[door.placement.position[0], 1.05, door.placement.position[2]]}
                  color="#ff9340"
                  intensity={door.state === "open" ? 6.8 : 3.4}
                  distance={4.6 * getTileScaleRatio(DEFAULT_TILE_SIZE)}
                  decay={1.65}
                />
              ))}
              <NavigationLayer
                boardView={boardView}
                zoneBounds={zoneBoundsById}
                hoveredZoneId={
                  activeHoveredEnemyId !== null && activeHoveredEnemyId !== ""
                    ? null
                    : hoveredZoneId
                }
                selectedEntityId={activeCharacterId}
                rangeZoneIds={rangeZoneIds}
                movementCosts={movementCosts}
                pathPreview={
                  activeHoveredEnemyId !== null && activeHoveredEnemyId !== "" ? null : pathPreview
                }
                showDoorOverlays={false}
                allowMoveOnClick={interactionMode === "move"}
                themeOverrides={navigationThemeOverrides}
                onHoverZone={setHoveredZoneId}
                onSelectZone={handleSelectZone}
                onRequestMove={handleRequestMove}
                onRequestOpenDoor={handleRequestOpenDoor}
              />

              <SurvivorsLayer
                survivors={survivorEntries}
                zoneBoundsById={zoneBoundsById}
                contestedZoneIds={contestedZoneIds}
                onSelect={(entityId, zoneId) => {
                  setSelectedCharacterId(entityId);
                  setSelectedZoneId(zoneId);
                }}
              />

              <EnemyHordeGroup
                enemies={enemyInstances}
                zoneBoundsById={zoneBoundsById}
                definitions={match.enemyDefinitions}
                occupiedSlotsByZone={survivorOccupiedSlotsByZone}
                interactableEnemyIds={interactableEnemyIdSet}
                hoveredEnemyId={activeHoveredEnemyId}
                targetedEnemyIds={
                  interactionMode === "skill"
                    ? activeSkillEnemyIds
                    : interactionMode === "attack"
                      ? [...validAttackTargetIds]
                      : targetedEnemyId !== null &&
                          targetedEnemyId !== "" &&
                          interactableEnemyIdSet.has(targetedEnemyId)
                        ? [targetedEnemyId]
                        : []
                }
                onHoverEnemy={(intent) => {
                  if (intent && !interactableEnemyIdSet.has(intent.enemyId)) {
                    setHoveredEnemyId(null);
                    return;
                  }
                  setHoveredEnemyId(intent?.enemyId ?? null);
                }}
                onSelectEnemy={handleSelectEnemy}
              />

              {doorPlacements.map((door) => {
                const isAdjacentClosed =
                  door.state === "closed" &&
                  activeZoneId !== null &&
                  (door.fromZoneId === activeZoneId || door.toZoneId === activeZoneId);
                return (
                  <DoorMarker3D
                    key={door.doorId}
                    doorId={door.doorId}
                    state={door.state}
                    color={door.color}
                    fromZone={door.fromZone}
                    toZone={door.toZone}
                    placementOverride={door.placement}
                    tileSize={DEFAULT_TILE_SIZE}
                    highlighted={isAdjacentClosed}
                    onOpenDoorIntent={(intent) => {
                      handleRequestOpenDoor(intent.doorId);
                    }}
                  />
                );
              })}

              {match.beaconZones.map((zoneId) => {
                if (!Object.hasOwn(zoneBoundsById, zoneId)) return null;
                const bounds = zoneBoundsById[zoneId];
                const isLit = match.mission.activeBeaconZones.includes(zoneId);
                return (
                  <ObjectiveBeacon3D
                    key={`beacon-${zoneId}`}
                    id={`beacon-${zoneId}`}
                    zone={bounds}
                    status={isLit ? "lit" : "unlit"}
                    variant="beacon"
                    objectiveKind="beacon"
                    tileSize={DEFAULT_TILE_SIZE}
                  />
                );
              })}

              {Object.values(match.mission.objectiveTokens ?? {})
                .filter((token) => !token.taken)
                .map((token) => {
                  if (!Object.hasOwn(zoneBoundsById, token.zoneId)) return null;
                  const bounds = zoneBoundsById[token.zoneId];
                  const isBlackBook = token.id === "q2-black-book";
                  const displayColor = token.revealed ? token.color : "red";
                  const isHeroHere = activeZoneId === token.zoneId;
                  const colorSuffix = token.revealed
                    ? token.color === "blue"
                      ? " Azul"
                      : token.color === "green"
                        ? " Verde"
                        : " Vermelho"
                    : "";
                  const baseLabel = isBlackBook
                    ? "O Livro Negro (+5 XP)"
                    : `Objetivo${colorSuffix} (+5 XP)`;
                  const pickupPlan =
                    interactionMode === "move" && match.mission.status === "in_progress"
                      ? planMoveAndPickupObjective(soloState, token.id, activeCharacterId)
                      : null;
                  const tokenLabel = isHeroHere
                    ? `${baseLabel} · Clique para coletar (1 PA)`
                    : pickupPlan?.ok === true && pickupPlan.willPickup
                      ? `${baseLabel} · Clique para ir e coletar (${pickupPlan.totalApCost} PA)`
                      : pickupPlan?.ok === true
                        ? `${baseLabel} · Clique para mover até aqui (${pickupPlan.totalApCost} PA)`
                        : baseLabel;
                  return (
                    <ObjectiveBeacon3D
                      key={`objective-token-${token.id}`}
                      id={token.id}
                      zone={bounds}
                      status={isHeroHere ? "lit" : "unlit"}
                      variant="beacon"
                      objectiveColor={displayColor}
                      objectiveKind={isBlackBook ? "black_book" : "token"}
                      tileSize={DEFAULT_TILE_SIZE}
                      label={tokenLabel}
                      onSelect={() => {
                        if (match.mission.status !== "in_progress") return;
                        if (activeZoneId === token.zoneId) {
                          executeCommand({ type: "pickup_objective", objectiveId: token.id });
                        } else if (interactionMode === "move") {
                          const plan = planMoveAndPickupObjective(
                            soloState,
                            token.id,
                            activeCharacterId,
                          );
                          if (plan.ok && plan.commands.length > 0) {
                            executeCommandSequence(plan.commands);
                          } else {
                            appendLog(
                              "rejection",
                              plan.message,
                              activeCharacterName,
                              plan.reasonCode,
                            );
                          }
                        } else {
                          appendLog(
                            "rejection",
                            `Mova ${activeCharacterName} até a zona ${token.zoneId} para coletar este objetivo.`,
                            activeCharacterName,
                          );
                        }
                      }}
                    />
                  );
                })}

              {match.necromancerSpawnZones?.map((zoneId) => {
                if (!Object.hasOwn(zoneBoundsById, zoneId)) return null;
                const bounds = zoneBoundsById[zoneId];
                return (
                  <SpawnZoneMarker3D
                    key={`necromancer-spawn-${zoneId}`}
                    id={`necromancer-spawn-${zoneId}`}
                    zone={bounds}
                    active
                    variant="necromancer"
                    tileSize={DEFAULT_TILE_SIZE}
                    slot="center"
                  />
                );
              })}

              {soloState.spawnTokens
                .filter((token) => token.kind !== "necromancer")
                .map((token) => {
                  if (!Object.hasOwn(zoneBoundsById, token.zoneId)) return null;
                  const bounds = zoneBoundsById[token.zoneId];
                  const markerColor =
                    token.color === "blue" || token.color === "green" ? token.color : "red";
                  return (
                    <SpawnZoneMarker3D
                      key={`spawn-token-${token.id}`}
                      id={token.id}
                      zone={bounds}
                      matchSeed={matchSeed}
                      tileSize={DEFAULT_TILE_SIZE}
                      color={markerColor}
                      active={token.active}
                    />
                  );
                })}

              {(match.missionDefinition.vaults ?? []).flatMap((vault) =>
                vault.linkedBoardZones.map((entryZoneId, idx) => {
                  if (!Object.hasOwn(zoneBoundsById, entryZoneId)) return null;
                  const bounds = zoneBoundsById[entryZoneId];
                  const doorId = vault.doorIds[idx] ?? `vault-door-${vault.color}-${idx + 1}`;
                  const door = match.navigation.graph.doors[doorId];
                  const isOpen = door?.state === "open";
                  const kind =
                    vault.color === "yellow"
                      ? isOpen
                        ? "cripta-amarela-aberta"
                        : "cripta-amarela-fechada"
                      : isOpen
                        ? "cripta-violeta-aberta"
                        : "cripta-violeta-fechada";
                  const isHeroHere = activeZoneId === entryZoneId;
                  return (
                    <BoardToken3D
                      key={`vault-${vault.id}-${entryZoneId}`}
                      id={`${vault.id}-${entryZoneId}`}
                      kind={kind}
                      zone={bounds}
                      slot="center"
                      showLabel={isHeroHere}
                      onSelect={() => {
                        if (match.mission.status !== "in_progress") return;
                        if (!isOpen && isHeroHere) {
                          handleRequestOpenDoor(doorId);
                        } else if (interactionMode === "move") {
                          handleMoveToZone(entryZoneId);
                        }
                      }}
                    />
                  );
                }),
              )}

              {noiseEntries.map((entry) => (
                <BoardToken3D
                  key={`noise-${entry.zoneId}`}
                  id={`noise-${entry.zoneId}`}
                  kind="barulho"
                  zone={entry.bounds}
                  slot="southwest"
                />
              ))}

              {effectiveExitZoneId !== null &&
                effectiveExitZoneId !== "" &&
                Object.hasOwn(zoneBoundsById, effectiveExitZoneId) && (
                  <ObjectiveBeacon3D
                    id={`exit-${effectiveExitZoneId}`}
                    zone={zoneBoundsById[effectiveExitZoneId]}
                    status={
                      match.missionDefinition.officialQuest
                        ? activeZoneId === effectiveExitZoneId
                          ? "lit"
                          : "unlit"
                        : match.mission.activeBeaconZones.length > 0
                          ? "lit"
                          : "unlit"
                    }
                    variant="exit"
                    tileSize={DEFAULT_TILE_SIZE}
                    slot="center"
                    label={
                      activeZoneId === effectiveExitZoneId
                        ? "Saída · Clique para escapar"
                        : "Zona de Saída"
                    }
                    onSelect={() => {
                      if (match.mission.status !== "in_progress") return;
                      if (activeZoneId === effectiveExitZoneId && match.exitZoneId !== null) {
                        executeCommand({ type: "escape_exit" });
                      } else if (interactionMode === "move") {
                        handleMoveToZone(effectiveExitZoneId);
                      }
                    }}
                  />
                )}

              {match.participants.length > 0 &&
                Object.hasOwn(
                  zoneBoundsById,
                  match.navigation.entities[match.participants[0].characterId]?.zoneId ?? "",
                ) && (
                  <BoardToken3D
                    id={`first-player-${match.participants[0].characterId}`}
                    kind="primeiro-jogador"
                    zone={
                      zoneBoundsById[
                        match.navigation.entities[match.participants[0].characterId].zoneId
                      ]
                    }
                    slot="east"
                  />
                )}
            </BoardRenderer>
          </Canvas>
        </CameraProvider>
        {!isSceneReady ? (
          <GameLoadingOverlay
            variant="overlay"
            title="Preparando a mesa 3D..."
            subtitle={match.missionDefinition.name}
          />
        ) : null}
      </div>

      <GameHudLayout
        topLeftSlot={
          <>
            <RenderCounterProbe id="GameTableHudTree" />
            {onOpenSystemMenu ? (
              <button
                type="button"
                className={styles.menuTriggerBtn}
                onClick={onOpenSystemMenu}
                aria-label="Abrir menu da mesa"
                title="Menu da Mesa (Cenário, Solo/Multi, 3D/2D, Configurações)"
              >
                <Menu size={16} aria-hidden="true" />
              </button>
            ) : null}
            <div className={hudLayoutStyles.topLeftAudioGroup}>
              <button
                type="button"
                className={`${hudLayoutStyles.topLeftAudioBtn} ${
                  audio.enabled ? hudLayoutStyles.topLeftAudioBtnActive : ""
                }`}
                onClick={audio.toggle}
                aria-pressed={audio.enabled}
                aria-label={audio.enabled ? "Silenciar áudio" : "Ativar áudio"}
                title={audio.enabled ? "Silenciar áudio" : "Ativar áudio"}
              >
                <Volume2 size={15} aria-hidden="true" />
                {!audio.enabled ? (
                  <span className={hudLayoutStyles.topLeftAudioMutedSlash} aria-hidden="true" />
                ) : null}
              </button>
              {audio.enabled || audio.error ? (
                <div className={hudLayoutStyles.topLeftAudioTray}>
                  <input
                    aria-label="Volume do áudio"
                    className={hudLayoutStyles.topLeftAudioSlider}
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={audio.volume}
                    onChange={(event) => {
                      audio.changeVolume(Number(event.target.value));
                    }}
                  />
                  <a
                    className={hudLayoutStyles.topLeftAudioCredits}
                    href={`${import.meta.env.BASE_URL}audio/credits.txt`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Créditos
                  </a>
                  {audio.error ? (
                    <span className={hudLayoutStyles.topLeftAudioError} role="alert">
                      {audio.error}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          </>
        }
        topSlot={
          <MissionStatusHud
            mission={missionStatusView}
            sheets={sheets}
            selectedCharacterId={selectedCharacterId}
            onSelectCharacter={setSelectedCharacterId}
          />
        }
        leftSlot={
          <PartyTurnRail
            sheets={sheets}
            selectedCharacterId={selectedCharacterId}
            completedTurnPlayerIds={match.completedTurnPlayerIds}
            escapedCharacterIds={escapedCharacterIds}
            onSelectCharacter={setSelectedCharacterId}
          />
        }
        bannerSlot={
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
            <output
              aria-live="polite"
              style={{
                padding: "4px 12px",
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: "0.03em",
                color:
                  interactionMode === "attack"
                    ? "#ffdedb"
                    : interactionMode === "skill"
                      ? "#fff1d6"
                      : "#f9ebd2",
                background:
                  interactionMode === "attack"
                    ? "rgba(135, 24, 24, 0.92)"
                    : interactionMode === "skill"
                      ? "rgba(140, 62, 18, 0.94)"
                      : "rgba(24, 18, 13, 0.88)",
                border:
                  interactionMode === "attack"
                    ? "1px solid #f06a5c"
                    : interactionMode === "skill"
                      ? "1px solid #f5a623"
                      : "1px solid rgba(244, 200, 98, 0.55)",
                boxShadow: "0 3px 10px rgba(0, 0, 0, 0.5)",
                pointerEvents: "auto",
              }}
            >
              {modeHint}
            </output>
            {zombiePhaseNotice !== null && zombiePhaseNotice !== "" ? (
              <output
                style={{
                  padding: "4px 12px",
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#ffe2c7",
                  background: "rgba(66, 22, 16, 0.94)",
                  border: "1px solid #d46a4a",
                  boxShadow: "0 4px 12px rgba(0, 0, 0, 0.55)",
                }}
              >
                {zombiePhaseNotice}
              </output>
            ) : null}
          </div>
        }
        rightSlot={
          <>
            <ObjectiveTrackerHud
              mission={missionStatusView}
              isSheetOpen={isSheetOpen}
              onToggleSheet={() => {
                setIsSheetOpen((prev) => !prev);
              }}
            />
            {isSheetOpen ? (
              <CharacterSheetPanel
                sheets={sheets}
                selectedCharacterId={selectedCharacterId}
                onSelectCharacter={setSelectedCharacterId}
                onSelectItem={handleSelectItem}
                isOpen={isSheetOpen}
                onToggleOpen={setIsSheetOpen}
                hideSwitcher
              />
            ) : null}
          </>
        }
        logSlot={
          <EventLogPanel
            entries={logs}
            isCollapsed={isLogCollapsed}
            onToggleCollapse={setIsLogCollapsed}
            explainRejection={explainCommandRejection}
          />
        }
        bottomSlot={
          <ActionBar
            sheet={selectedSheet}
            activeMode={
              interactionMode === "attack"
                ? "attack"
                : interactionMode === "door"
                  ? "open_door"
                  : null
            }
            activatableSkills={activatableSkills.map((s) => ({
              skillId: s.skillId,
              name: s.name,
              shortLabel: s.shortLabel,
              description: s.description,
              apCost: s.apCost,
              enabled: s.enabled,
              disabledReason: s.disabledReason,
              isActive: interactionMode === "skill" && activeSkillId === s.skillId,
            }))}
            onActivateSkill={handleActivateSkill}
            onIntent={handleHudAction}
            onSelectItem={handleSelectItem}
            onInventoryAction={handleInventoryAction}
            freeReorganizeAllowed={soloState.freeReorganizeAllowedForCharId === selectedCharacterId}
            castEnchantmentCopyIdsThisTurn={soloState.castEnchantmentCopyIdsThisTurn}
            extraAvailability={{
              canInteract: contextualInteraction.enabled,
              interactLabel: contextualInteraction.label,
              interactShortLabel: contextualInteraction.shortLabel,
              interactDisabledReason: contextualInteraction.disabledReason,
            }}
          />
        }
      />

      {diceRoll ? (
        <div className={styles.diceDock}>
          <DiceTrayOverlay
            rollId={diceRoll.id}
            title={diceRoll.title}
            rolls={diceRoll.rolls}
            threshold={diceRoll.threshold}
            hits={diceRoll.hits}
            subtitle={diceRoll.subtitle}
            combatSummary={diceRoll.combatSummary}
            onClose={() => {
              setDiceRoll(null);
            }}
          />
        </div>
      ) : null}

      <TradeModal
        isOpen={
          isTradeModalOpen && tradeAllySheets.length > 0 && match.mission.status === "in_progress"
        }
        actorSheet={activeSheet}
        allySheets={tradeAllySheets}
        onConfirm={handleConfirmTrade}
        onClose={() => {
          setIsTradeModalOpen(false);
        }}
      />

      {debugDirectorEnabled ? (
        <DebugDirectorDrawer
          soloState={soloState}
          selectedZoneId={selectedZoneId}
          onApplyStep={handleDebugApplyStep}
          onScenarioChange={onDebugScenarioChange}
        />
      ) : null}

      {presentationQueue.length > 0 ? (
        <RoundEventPresentation
          queue={presentationQueue}
          onAdvance={handleAdvancePresentation}
          onDismissAll={handleDismissAllPresentation}
          rightOffsetPx={debugDirectorEnabled ? 348 : 28}
        />
      ) : null}

      {(match.mission.status === "victory" || match.mission.status === "defeat") &&
      onRestartSolo &&
      onBackToSoloSetup ? (
        <SoloOutcomeModal
          status={match.mission.status}
          missionName={match.missionDefinition.name}
          reason={match.mission.outcomeReason}
          round={match.round}
          stats={soloState.stats}
          survivorSummaries={match.participants.map((p) => {
            const c = match.characters[p.characterId];
            const def = match.characterDefinitions[p.characterId];
            return {
              characterId: p.characterId,
              name: def?.name ?? p.displayName,
              xp: c?.xp ?? 0,
              health: c?.health ?? 0,
              maxHealth: c?.maxHealth ?? 3,
            };
          })}
          backLabel={
            roomCode !== undefined && roomCode !== "" ? "Voltar ao Lobby" : "Alterar Setup Solo"
          }
          onRestart={onRestartSolo}
          onBackToSetup={onBackToSoloSetup}
        />
      ) : null}
    </div>
  );
}
