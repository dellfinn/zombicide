import { RoomShadows } from "./visual/effects/RoomShadows";
import { Scenery } from "./visual/effects/Scenery";
import { EventEffects } from "./visual/effects/EventEffects";
import { Atmosphere } from "./visual/effects/Atmosphere";
import { ActiveHeroLight } from "./visual/effects/ActiveHeroLight";
import { BoardDecalsLayer } from "./visual/effects/BoardDecalsLayer";
import { SceneEnvironmentAndPost } from "./visual/effects/SceneEnvironmentAndPost";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { Menu, Volume2 } from "./visual/icons";
import { useCallback, useEffect, useState } from "react";
import {
  BoardRenderer,
  DEFAULT_GAME_FLOOR_RENDER_MODE,
  DEFAULT_TILE_SIZE,
  getTileScaleRatio,
  type FloorRenderMode,
} from "./visual/board";
import { CameraController, CameraProvider } from "./visual/camera";
import {
  BoardToken3D,
  DiceTrayOverlay,
  DoorMarker3D,
  ObjectiveBeacon3D,
  SpawnZoneMarker3D,
} from "./visual/effects";
import { EnemyHordeGroup, type EnemySelectIntent } from "./visual/enemies";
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
} from "./visual/hud";
import { NavigationLayer } from "./visual/navigation";
import { SoloOutcomeModal } from "./visual/singleplayer";
import { SurvivorsLayer } from "./visual/survivors";
import {
  DEFAULT_ITEM_DEFINITIONS,
  type PlayableMatchState,
  type ScenarioNumber,
} from "../../../packages/engine/scenarios";
import type { SpecialSkillActionRequest } from "../../../packages/engine/characters";
import {
  dispatchSoloCommand,
  executeSoloCommandSequence,
  formatZombieCardEffect,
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
  getDistance,
  hasLineOfSight,
  type DoorId,
  type ZoneId,
} from "../../../packages/engine/navigation";
import { explainCommandRejection } from "../../../packages/engine/view";
import {
  DEFAULT_GAME_SETTINGS,
  dispatchSoloCommandWithAutoEnd,
  getSoloFreeActionOptions,
  shouldAutoEndTurn,
  type GameSettings,
} from "./gameSettings";
import styles from "./GameApp.module.css";
import hudLayoutStyles from "./visual/hud/GameHudLayout.module.css";
import { GameLoadingOverlay } from "./visual/ui/GameLoadingOverlay";
import { DebugDirectorDrawer } from "./visual/studio/DebugDirectorDrawer";
import {
  RoundEventPresentation,
  buildRoundPresentationQueue,
} from "./visual/studio/RoundEventPresentation";
import { RenderCounterProbe, useRenderCounter } from "./perf/renderProfiler";
import {
  GAME_TABLE_CAMERA_CONFIG,
  buildCombatDiceRoll,
  computeEnemyMovements,
  hordeNotice,
} from "./gameTable/helpers";
import { ActiveTurnCameraFocus, PresentationCameraFocus } from "./gameTable/CameraFocusControllers";
import { useGameTableState } from "./gameTable/useGameTableState";
import { useGameTableViewModels } from "./gameTable/useGameTableViewModels";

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
  const state = useGameTableState({
    scenarioNumber,
    roomCode,
    playerNames,
    soloConfig,
    initialSoloState,
    initialMatch,
    onSoloStateChange,
    settings,
  });
  const {
    soloState,
    setSoloState,
    match,
    audio,
    emitAudio,
    audioRevisionGate,
    cameraControllerRef,
    interactionMode,
    setInteractionMode,
    activeSkillId,
    setActiveSkillId,
    zombiePhaseNotice,
    setZombiePhaseNotice,
    setEnemyMovements,
    setMovementSeq,
    presentationQueue,
    setPresentationQueue,
    handleAdvancePresentation,
    handleDismissAllPresentation,
    selectedZoneId,
    setSelectedZoneId,
    hoveredZoneId,
    setHoveredZoneId,
    setHoveredEnemyId,
    selectedCharacterId,
    setSelectedCharacterId,
    targetedEnemyId,
    setTargetedEnemyId,
    setIsDraggingBoard,
    isSceneReady,
    setIsSceneReady,
    diceRoll,
    setDiceRoll,
    isTradeModalOpen,
    setIsTradeModalOpen,
    logs,
    appendLog,
    floorManifest,
  } = state;
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isLogCollapsed, setIsLogCollapsed] = useState(true);

  const {
    boardTiles,
    floorPlan,
    boardBounds,
    zoneBoundsById,
    cues,
    finish,
    activeCharacterId,
    activeCharacterName,
    activeZoneId,
    activeHeroPosition,
    boardView,
    validAttackTargetIds,
    validAttackTargetSet,
    adjacentClosedDoorIds,
    tradeEligibleAllyIds,
    activeDoorOpener,
    activatableSkills,
    activeSkill,
    activeSkillZoneSet,
    interactableEnemyIdSet,
    targetedEnemyIds,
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
  } = useGameTableViewModels({ state, roomCode, initialMatch });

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
    [setEnemyMovements, setPresentationQueue],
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
    [
      soloState.match.enemies,
      selectedCharacterId,
      appendLog,
      setEnemyMovements,
      setPresentationQueue,
      setMovementSeq,
      setSoloState,
      setSelectedCharacterId,
      setZombiePhaseNotice,
    ],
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
    audioRevisionGate,
    setEnemyMovements,
    setMovementSeq,
    setZombiePhaseNotice,
    setSoloState,
    setSelectedCharacterId,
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
      audioRevisionGate,
      setDiceRoll,
      setEnemyMovements,
      setMovementSeq,
      setSoloState,
      setSelectedCharacterId,
      setZombiePhaseNotice,
      setSelectedZoneId,
      setInteractionMode,
      setTargetedEnemyId,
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
      audioRevisionGate,
      setInteractionMode,
      setDiceRoll,
      setTargetedEnemyId,
      setSelectedZoneId,
      setEnemyMovements,
      setMovementSeq,
      setSoloState,
      setSelectedCharacterId,
      setZombiePhaseNotice,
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
      audioRevisionGate,
      setInteractionMode,
      setActiveSkillId,
      setSelectedZoneId,
      setEnemyMovements,
      setMovementSeq,
      setSoloState,
      setZombiePhaseNotice,
      setDiceRoll,
      setTargetedEnemyId,
      setSelectedCharacterId,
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
      setInteractionMode,
      setActiveSkillId,
      setTargetedEnemyId,
    ],
  );

  const handleRequestMove = useCallback(
    (targetZoneId: ZoneId) => {
      // Proteção definitiva contra Bug #7: em modo ataque, porta ou habilidade, clique em zona NUNCA move!
      if (interactionMode !== "move") return;
      setInteractionMode("inspect");
      executeCommand({ type: "move", targetZoneId });
    },
    [interactionMode, executeCommand, setInteractionMode],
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
      setSelectedZoneId,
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
      setTargetedEnemyId,
      setSelectedZoneId,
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
      setInteractionMode,
      setTargetedEnemyId,
      setIsTradeModalOpen,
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
    [executeCommand, setIsTradeModalOpen],
  );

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
                targetedEnemyIds={targetedEnemyIds}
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
