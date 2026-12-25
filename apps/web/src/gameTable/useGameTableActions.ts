import { useCallback, useEffect } from "react";
import type { SkillId, SkillTierWithChoice } from "../../../../packages/engine/characters";
import { DEFAULT_ITEM_DEFINITIONS } from "../../../../packages/engine/scenarios";
import {
  dispatchSoloCommand,
  executeSoloCommandSequence,
  planMeleeChargeAndAttack,
  planMoveAndPickupObjective,
  planMultiStepMove,
  type ActivatableSkillInfo,
  type DebugStepSummary,
  type SoloCommand,
  type SoloDoorAttemptSummary,
  type SoloMatchState,
  type SoloRoundResolution,
} from "../../../../packages/engine/singleplayer";
import {
  getDistance,
  hasLineOfSight,
  type DoorId,
  type ZoneId,
} from "../../../../packages/engine/navigation";
import { explainCommandRejection } from "../../../../packages/engine/view";
import { getSoloFreeActionOptions, shouldAutoEndTurn, type GameSettings } from "../gameSettings";
import type { EnemyHoverIntent, EnemySelectIntent } from "../visual/enemies";
import type {
  EquippedItemView,
  HudActionIntent,
  HudInventoryAction,
  TradeConfirmPayload,
} from "../visual/hud";
import { buildRoundPresentationQueue } from "../visual/studio/RoundEventPresentation";
import { buildCombatDiceRoll, computeEnemyMovements, hordeNotice } from "./helpers";
import {
  buildRoundDrawnCardsView,
  buildSpecialSkillActionRequest,
  buildSurvivorNamesById,
  formatZombiePhaseSummary,
} from "./actionHelpers";
import type { GameTableState } from "./useGameTableState";
import type { GameTableViewModels } from "./useGameTableViewModels";
import { recordDevFlightEvent } from "./flightRecorder";
import { resolveObjectiveTokenClickAction } from "./objectiveHelpers";
import {
  hasBlockingTableDialog,
  hasPendingRulesDecision,
  shouldDeferAutoEndTurn,
} from "./presentationGate";
import {
  resolveEnchantmentZoneClick,
  resolveSurvivorEnchantmentCastStep,
} from "./enchantmentHelpers";
import { getRepulseDestinationZoneIds, resolveRepulseCastStep } from "./repulseHelpers";
import { buildMatchTransitionPresentationItems } from "./transitionEvents";
import { resolveVaultDoorClickAction } from "./vaultHelpers";
import { getNextAttackMode, setCharacterWeaponPreference } from "./weaponSelection";
import { collectPendingWoundAllocationZones } from "./woundAllocationHelpers";

export interface UseGameTableActionsParams {
  readonly state: GameTableState;
  readonly viewModels: GameTableViewModels;
  readonly settings: GameSettings;
}

export function useGameTableActions({ state, viewModels, settings }: UseGameTableActionsParams) {
  const {
    soloState,
    setSoloState,
    isRestoredFromHistory,
    match,
    emitAudio,
    audioRevisionGate,
    interactionMode,
    setInteractionMode,
    activeSkillId,
    setActiveSkillId,
    repulsePending,
    setRepulsePending,
    enchantmentTargetPending,
    setEnchantmentTargetPending,
    setZombiePhaseNotice,
    setEnemyMovements,
    setSurvivorMovePaths,
    setMovementSeq,
    presentationQueue,
    setPresentationQueue,
    selectedZoneId,
    setSelectedZoneId,
    setHoveredEnemyId,
    selectedCharacterId,
    setSelectedCharacterId,
    targetedEnemyId,
    setTargetedEnemyId,
    setWeaponPreferencesByChar,
    diceRoll,
    setDiceRoll,
    isTradeModalOpen,
    setIsTradeModalOpen,
    pendingWoundAllocation,
    setPendingWoundAllocation,
    appendLog,
  } = state;

  const hasBlockingDialog = hasBlockingTableDialog({
    diceRoll,
    presentationQueueLength: presentationQueue.length,
    isTradeModalOpen,
    hasPendingRulesDecision: hasPendingRulesDecision(soloState),
    hasPendingWoundAllocation: pendingWoundAllocation !== null,
  });

  const {
    activeCharacterId,
    activeCharacterName,
    activeZoneId,
    boardView,
    activeWeaponInstanceId,
    activeAttackMode,
    supportedAttackModes,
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
    interactableEnemyIdSet,
    dragonBileTargetZoneIds,
    dragonFireTargetZoneIds,
    repulseTargetZoneIds,
    repulseDestinationZoneIds,
    healingTargetSurvivorIds,
    invisibilityTargetSurvivorIds,
    speedTargetSurvivorIds,
    activeEnchantmentTargetSurvivorIds,
    contextualInteraction,
    showCommandEffects,
    zoneBoundsById,
  } = viewModels;

  const buildRoundQueue = useCallback(
    (rr: SoloRoundResolution, nextState: SoloMatchState) => {
      const survivorNamesById = buildSurvivorNamesById(nextState.match);
      const drawnCards = buildRoundDrawnCardsView(rr, nextState);
      const activeNecromancersCount = nextState.match.enemies.filter(
        (e) => e.health > 0 && e.typeId === "necromancer",
      ).length;
      return buildRoundPresentationQueue({
        enemyAttacks: rr.enemyAttacks,
        enemyMoves: rr.enemyMoves,
        survivorNamesById,
        drawnCards,
        extraActivations: rr.extraActivations,
        activeNecromancersCount,
        zonePositionsById: zoneBoundsById,
      });
    },
    [zoneBoundsById],
  );

  const buildDoorSpawnQueue = useCallback(
    (doorAttempt: SoloDoorAttemptSummary, nextState: SoloMatchState) => {
      if (!doorAttempt.opened) return [];
      const drawnCards = buildRoundDrawnCardsView(doorAttempt, nextState);
      if (drawnCards.length === 0 && (doorAttempt.extraActivations?.length ?? 0) === 0) return [];
      const survivorNamesById = buildSurvivorNamesById(nextState.match);
      const activeNecromancersCount = nextState.match.enemies.filter(
        (e) => e.health > 0 && e.typeId === "necromancer",
      ).length;
      return buildRoundPresentationQueue({
        enemyAttacks: doorAttempt.enemyAttacks,
        enemyMoves: doorAttempt.enemyMoves,
        survivorNamesById,
        drawnCards,
        extraActivations: doorAttempt.extraActivations,
        activeNecromancersCount,
        zonePositionsById: zoneBoundsById,
      });
    },
    [zoneBoundsById],
  );

  const enqueueRoundResolutionPresentation = useCallback(
    (rr: SoloRoundResolution, nextState: SoloMatchState) => {
      const queue = buildRoundQueue(rr, nextState);
      if (queue.some((item) => item.kind === "zombie_movement")) {
        setEnemyMovements({});
      }
      if (queue.length > 0) {
        setPresentationQueue(queue);
      }
    },
    [buildRoundQueue, setEnemyMovements, setPresentationQueue],
  );

  const handleDebugApplyStep = useCallback(
    (summary: DebugStepSummary, isPresetReload = false) => {
      const survivorNamesById = buildSurvivorNamesById(summary.state.match);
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
            zonePositionsById: zoneBoundsById,
          })
        : [];

      if (isPresetReload || queue.some((item) => item.kind === "zombie_movement")) {
        setEnemyMovements({});
        if (isPresetReload) {
          setSurvivorMovePaths({});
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
      zoneBoundsById,
      appendLog,
      setEnemyMovements,
      setSurvivorMovePaths,
      setPresentationQueue,
      setMovementSeq,
      setSoloState,
      setSelectedCharacterId,
      setZombiePhaseNotice,
    ],
  );

  useEffect(() => {
    if (
      isRestoredFromHistory ||
      hasBlockingDialog ||
      !shouldAutoEndTurn(soloState.match, settings, getSoloFreeActionOptions(soloState))
    ) {
      return () => {
        /* no-op */
      };
    }
    const timer = window.setTimeout(() => {
      const woundZones = collectPendingWoundAllocationZones(soloState);
      if (woundZones.length > 0) {
        setPendingWoundAllocation(woundZones);
        return;
      }
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId;
      const autoEndCmd: SoloCommand = { type: "end_turn", pauseForExtraActivationWounds: true };
      const autoEndResult = dispatchSoloCommand(soloState, autoEndCmd);
      if (!autoEndResult.ok) return;
      const deferAutoEndSpawnAudio =
        (autoEndResult.roundResolution?.drawnSpawnCards?.length ?? 0) > 0 ||
        (autoEndResult.roundResolution?.drawnSpawnCardIds?.length ?? 0) > 0;
      for (const event of audioRevisionGate.current(soloState.match, autoEndCmd, autoEndResult, {
        deferSpawnHorde: deferAutoEndSpawnAudio,
      }))
        emitAudio(event);
      showCommandEffects(autoEndCmd, autoEndResult, soloState.match, {
        deferWave: deferAutoEndSpawnAudio,
      });
      const moves = computeEnemyMovements(
        soloState.match.enemies,
        autoEndResult.state.match.enemies,
      );
      if (Object.keys(moves).length > 0) {
        setEnemyMovements(moves);
        setMovementSeq((v) => v + 1);
      }
      const autoEndTransitions = buildMatchTransitionPresentationItems(
        soloState.match,
        autoEndResult.state.match,
      );
      if (autoEndResult.roundResolution) {
        const rr = autoEndResult.roundResolution;
        setZombiePhaseNotice(hordeNotice(rr, match));
        const roundQueue = buildRoundQueue(rr, autoEndResult.state);
        const combined = [...roundQueue, ...autoEndTransitions];
        if (combined.some((item) => item.kind === "zombie_movement")) {
          setEnemyMovements({});
        }
        if (combined.length > 0) {
          setPresentationQueue(combined);
        }
      } else if (autoEndTransitions.length > 0) {
        setPresentationQueue(autoEndTransitions);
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
    isRestoredFromHistory,
    hasBlockingDialog,
    soloState,
    settings,
    match,
    activeCharacterId,
    appendLog,
    emitAudio,
    showCommandEffects,
    buildRoundQueue,
    setPresentationQueue,
    audioRevisionGate,
    setEnemyMovements,
    setMovementSeq,
    setZombiePhaseNotice,
    setSoloState,
    setSelectedCharacterId,
    setPendingWoundAllocation,
  ]);

  // Abre o modal de alocação de ferimentos assim que a apresentação de cartas terminar
  // e houver uma Ativação Extra pausada aguardando escolha do jogador.
  useEffect(() => {
    if (
      soloState.pendingExtraActivationWounds === null ||
      soloState.pendingExtraActivationWounds === undefined ||
      presentationQueue.length > 0 ||
      diceRoll !== null ||
      pendingWoundAllocation !== null
    ) {
      return;
    }
    const extraZones = collectPendingWoundAllocationZones(soloState);
    if (extraZones.length > 0) {
      setPendingWoundAllocation(extraZones);
    }
  }, [
    soloState,
    presentationQueue.length,
    diceRoll,
    pendingWoundAllocation,
    setPendingWoundAllocation,
  ]);

  const executeCommand = useCallback(
    (command: SoloCommand) => {
      if (command.type === "end_turn" && command.woundAllocation === undefined) {
        const woundZones = collectPendingWoundAllocationZones(soloState);
        if (woundZones.length > 0) {
          setPendingWoundAllocation(woundZones);
          return;
        }
      }
      const effectiveCommand: SoloCommand =
        command.type === "end_turn" || command.type === "open_door"
          ? { ...command, pauseForExtraActivationWounds: true }
          : command;
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId;
      const beforeChar = soloState.match.characters[activeCharacterId];
      const beforeZone =
        soloState.match.navigation.entities[activeCharacterId]?.zoneId ??
        beforeChar?.zoneId ??
        null;
      const result = dispatchSoloCommand(soloState, effectiveCommand);

      setDiceRoll(null);
      if (!result.ok) {
        const msg =
          result.errorCode !== undefined && result.errorCode !== ""
            ? explainCommandRejection(result.errorCode, result.message)
            : result.message;
        recordDevFlightEvent("rejection", `${actorName}: ${command.type} rejeitado (${msg})`, {
          command,
          actorId: activeCharacterId,
          beforeZone,
          actionsBefore: beforeChar?.actionsRemaining ?? 0,
          errorCode: result.errorCode ?? null,
          rawMessage: result.message,
          explainedMessage: msg,
        });
        appendLog("rejection", msg, actorName, result.errorCode);
        return;
      }

      const doorQueue =
        command.type === "open_door" && result.doorAttempt
          ? buildDoorSpawnQueue(result.doorAttempt, result.state)
          : [];
      const opensDiceDialog =
        (command.type === "open_door" && result.doorAttempt?.mode === "roll") ||
        (command.type === "attack" && result.combat !== undefined);
      const deferAutoEnd = shouldDeferAutoEndTurn({
        opensDiceDialog,
        hasPendingPresentation: doorQueue.length > 0 || presentationQueue.length > 0,
        isTradeModalOpen,
        hasPendingRulesDecision: hasPendingRulesDecision(result.state),
        hasPendingWoundAllocation:
          pendingWoundAllocation !== null ||
          collectPendingWoundAllocationZones(result.state).length > 0,
      });

      let finalState = result.state;
      let autoEndResult: ReturnType<typeof dispatchSoloCommand> | null = null;
      if (
        !deferAutoEnd &&
        command.type !== "end_turn" &&
        shouldAutoEndTurn(result.state.match, settings, getSoloFreeActionOptions(result.state))
      ) {
        const candidate = dispatchSoloCommand(result.state, {
          type: "end_turn",
          pauseForExtraActivationWounds: true,
        });
        if (candidate.ok) {
          autoEndResult = candidate;
          finalState = candidate.state;
        }
      }

      const afterChar = finalState.match.characters[activeCharacterId];
      const afterZone =
        finalState.match.navigation.entities[activeCharacterId]?.zoneId ??
        afterChar?.zoneId ??
        null;
      recordDevFlightEvent("command", `${actorName}: ${command.type} ok`, {
        command,
        actorId: activeCharacterId,
        beforeZone,
        afterZone,
        actionsBefore: beforeChar?.actionsRemaining ?? 0,
        actionsAfter: afterChar?.actionsRemaining ?? 0,
        autoEndedTurn: autoEndResult !== null,
        message: result.message,
      });
      const deferCommandSpawnAudio =
        doorQueue.length > 0 ||
        (result.roundResolution?.drawnSpawnCards?.length ?? 0) > 0 ||
        (result.roundResolution?.drawnSpawnCardIds?.length ?? 0) > 0;
      for (const event of audioRevisionGate.current(soloState.match, command, result, {
        deferSpawnHorde: deferCommandSpawnAudio,
      }))
        emitAudio(event);
      showCommandEffects(command, result, soloState.match, {
        deferWave: deferCommandSpawnAudio,
      });
      if (autoEndResult) {
        const deferAutoEndSpawnAudio =
          (autoEndResult.roundResolution?.drawnSpawnCards?.length ?? 0) > 0 ||
          (autoEndResult.roundResolution?.drawnSpawnCardIds?.length ?? 0) > 0;
        for (const event of audioRevisionGate.current(
          result.state.match,
          { type: "end_turn" },
          autoEndResult,
          { deferSpawnHorde: deferAutoEndSpawnAudio },
        ))
          emitAudio(event);
        showCommandEffects({ type: "end_turn" }, autoEndResult, result.state.match, {
          deferWave: deferAutoEndSpawnAudio,
        });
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
      const roundQueue = resolvedRound ? buildRoundQueue(resolvedRound, finalState) : [];
      const transitionQueue = buildMatchTransitionPresentationItems(
        soloState.match,
        finalState.match,
      );
      if (resolvedRound) {
        setZombiePhaseNotice(hordeNotice(resolvedRound, match));
      }
      const combinedQueue = [...doorQueue, ...roundQueue, ...transitionQueue];
      if (combinedQueue.some((item) => item.kind === "zombie_movement")) {
        setEnemyMovements({});
      }
      if (combinedQueue.length > 0) {
        setPresentationQueue(combinedQueue);
      }

      if (command.type === "move") {
        setSurvivorMovePaths((prev) => {
          if (!Object.hasOwn(prev, activeCharacterId)) return prev;
          const next = { ...prev };
          delete next[activeCharacterId];
          return next;
        });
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
      showCommandEffects,
      buildDoorSpawnQueue,
      buildRoundQueue,
      audioRevisionGate,
      presentationQueue.length,
      isTradeModalOpen,
      pendingWoundAllocation,
      setPendingWoundAllocation,
      setPresentationQueue,
      setDiceRoll,
      setEnemyMovements,
      setSurvivorMovePaths,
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
      const movedZonePath: ZoneId[] = [];
      let openedDiceDialog = false;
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
        showCommandEffects(step.command, step.result, step.prevState.match);
        if (step.result.roundResolution) {
          latestRoundResolution = step.result.roundResolution;
        }
        if (step.command.type === "move") {
          const actualZone =
            step.result.state.match.navigation.entities[activeCharacterId]?.zoneId ??
            step.result.state.match.characters[activeCharacterId]?.zoneId ??
            step.command.targetZoneId;
          lastMovedZone = actualZone;
          if (step.command.pathZoneIds !== undefined && step.command.pathZoneIds.length > 0) {
            for (const stepZone of step.command.pathZoneIds) {
              movedZonePath.push(stepZone);
              if (stepZone === actualZone) break;
            }
          } else {
            movedZonePath.push(actualZone);
          }
          appendLog(
            "action",
            step.result.message,
            actorName,
            undefined,
            step.result.state.match.round,
          );
        } else if (step.command.type === "attack" && step.result.combat) {
          const c = step.result.combat;
          openedDiceDialog = true;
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
        setSurvivorMovePaths((prev) => {
          if (movedZonePath.length >= 2) {
            return { ...prev, [activeCharacterId]: movedZonePath };
          }
          if (!Object.hasOwn(prev, activeCharacterId)) return prev;
          const next = { ...prev };
          delete next[activeCharacterId];
          return next;
        });
      }

      let finalState = execution.finalState;
      let autoEndResult = null as ReturnType<typeof dispatchSoloCommand> | null;
      const deferSeqAutoEnd = shouldDeferAutoEndTurn({
        opensDiceDialog: openedDiceDialog,
        hasPendingPresentation: presentationQueue.length > 0,
        isTradeModalOpen,
        hasPendingRulesDecision: hasPendingRulesDecision(finalState),
        hasPendingWoundAllocation:
          pendingWoundAllocation !== null ||
          collectPendingWoundAllocationZones(finalState).length > 0,
      });
      if (
        !deferSeqAutoEnd &&
        shouldAutoEndTurn(finalState.match, settings, getSoloFreeActionOptions(finalState))
      ) {
        const candidate = dispatchSoloCommand(finalState, {
          type: "end_turn",
          pauseForExtraActivationWounds: true,
        });
        if (candidate.ok) {
          autoEndResult = candidate;
          const deferSeqAutoEndSpawnAudio =
            (candidate.roundResolution?.drawnSpawnCards?.length ?? 0) > 0 ||
            (candidate.roundResolution?.drawnSpawnCardIds?.length ?? 0) > 0;
          for (const event of audioRevisionGate.current(
            finalState.match,
            { type: "end_turn" },
            candidate,
            { deferSpawnHorde: deferSeqAutoEndSpawnAudio },
          )) {
            emitAudio(event);
          }
          showCommandEffects({ type: "end_turn" }, candidate, finalState.match, {
            deferWave: deferSeqAutoEndSpawnAudio,
          });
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

      const seqTransitions = buildMatchTransitionPresentationItems(
        soloState.match,
        finalState.match,
      );
      if (latestRoundResolution) {
        setZombiePhaseNotice(formatZombiePhaseSummary(latestRoundResolution));
        const roundQueue = buildRoundQueue(latestRoundResolution, finalState);
        const combined = [...roundQueue, ...seqTransitions];
        if (combined.some((item) => item.kind === "zombie_movement")) {
          setEnemyMovements({});
        }
        if (combined.length > 0) {
          setPresentationQueue(combined);
        }
      } else if (seqTransitions.length > 0) {
        setPresentationQueue(seqTransitions);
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
      showCommandEffects,
      buildRoundQueue,
      setPresentationQueue,
      audioRevisionGate,
      presentationQueue.length,
      isTradeModalOpen,
      pendingWoundAllocation,
      setInteractionMode,
      setDiceRoll,
      setTargetedEnemyId,
      setSelectedZoneId,
      setEnemyMovements,
      setSurvivorMovePaths,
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

      const request = buildSpecialSkillActionRequest({
        skillId: skill.skillId,
        targetZoneId,
        distance,
        targetZoneZombieCount,
        zombiesInOrigin,
        hasLineOfSight: los,
      });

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
          const attackRes = dispatchSoloCommand(skillRes.state, attackCmd);
          if (!attackRes.ok) {
            appendLog("rejection", attackRes.message, actorName, attackRes.errorCode);
          } else {
            const deferChainedAutoEnd = shouldDeferAutoEndTurn({
              opensDiceDialog: attackRes.combat !== undefined,
              hasPendingPresentation: presentationQueue.length > 0,
              isTradeModalOpen,
              hasPendingRulesDecision: hasPendingRulesDecision(attackRes.state),
              hasPendingWoundAllocation:
                pendingWoundAllocation !== null ||
                collectPendingWoundAllocationZones(attackRes.state).length > 0,
            });
            let chainedAutoEndResult: ReturnType<typeof dispatchSoloCommand> | null = null;
            let chainedFinalState = attackRes.state;
            if (
              !deferChainedAutoEnd &&
              shouldAutoEndTurn(
                attackRes.state.match,
                settings,
                getSoloFreeActionOptions(attackRes.state),
              )
            ) {
              const candidate = dispatchSoloCommand(attackRes.state, {
                type: "end_turn",
                pauseForExtraActivationWounds: true,
              });
              if (candidate.ok) {
                chainedAutoEndResult = candidate;
                chainedFinalState = candidate.state;
              }
            }
            for (const event of audioRevisionGate.current(
              skillRes.state.match,
              attackCmd,
              attackRes,
            )) {
              emitAudio(event);
            }
            const deferChainedSpawnAudio =
              (chainedAutoEndResult?.roundResolution?.drawnSpawnCards?.length ?? 0) > 0 ||
              (chainedAutoEndResult?.roundResolution?.drawnSpawnCardIds?.length ?? 0) > 0;
            const autoEndEvents = chainedAutoEndResult
              ? audioRevisionGate.current(
                  attackRes.state.match,
                  { type: "end_turn" },
                  chainedAutoEndResult,
                  { deferSpawnHorde: deferChainedSpawnAudio },
                )
              : [];
            for (const event of autoEndEvents) {
              emitAudio(event);
            }
            const moves = computeEnemyMovements(
              soloState.match.enemies,
              chainedFinalState.match.enemies,
            );
            if (Object.keys(moves).length > 0) {
              setEnemyMovements(moves);
              setMovementSeq((v) => v + 1);
            }
            setSoloState(chainedFinalState);
            const resolvedRound =
              attackRes.roundResolution ?? chainedAutoEndResult?.roundResolution;
            if (resolvedRound) {
              setZombiePhaseNotice(formatZombiePhaseSummary(resolvedRound));
              enqueueRoundResolutionPresentation(resolvedRound, chainedFinalState);
            }
            if (attackRes.combat) {
              const c = attackRes.combat;
              setDiceRoll(buildCombatDiceRoll(c, skill.name));
              const shouldClearTarget = c.enemyDefeated && targetedEnemyId === c.targetEnemyId;
              setTargetedEnemyId((prev) => (shouldClearTarget ? null : prev));
            }
            appendLog(
              "combat",
              attackRes.message,
              actorName,
              undefined,
              attackRes.state.match.round,
            );
            if (chainedAutoEndResult) {
              const nextActive = chainedFinalState.match.participants.find(
                (p) => p.playerId === chainedFinalState.match.activePlayerId,
              );
              setSelectedCharacterId((prev) => nextActive?.characterId ?? prev);
              appendLog(
                "system",
                `Ações esgotadas — turno encerrado automaticamente. ${chainedAutoEndResult.message}`,
                actorName,
                undefined,
                chainedFinalState.match.round,
              );
            }
            return;
          }
        }
      }

      // Sem ataque encadeado: aplica estado da skill (respeitando auto-end-turn se 0 PA e 0 ações livres)
      if (
        !hasBlockingDialog &&
        !hasPendingRulesDecision(skillRes.state) &&
        collectPendingWoundAllocationZones(skillRes.state).length === 0 &&
        shouldAutoEndTurn(skillRes.state.match, settings, getSoloFreeActionOptions(skillRes.state))
      ) {
        const autoEnd = dispatchSoloCommand(skillRes.state, {
          type: "end_turn",
          pauseForExtraActivationWounds: true,
        });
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
      hasBlockingDialog,
      presentationQueue.length,
      isTradeModalOpen,
      pendingWoundAllocation,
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
      recordDevFlightEvent("ui_click", `Clique mover para ${targetZoneId}`, {
        target: "zone_move",
        targetZoneId,
        interactionMode,
        activeCharacterId,
        activeZoneId,
      });
      // Proteção definitiva contra Bug #7: em modo ataque, porta ou habilidade, clique em zona NUNCA move!
      if (interactionMode !== "move") return;
      setInteractionMode("inspect");
      executeCommand({ type: "move", targetZoneId });
    },
    [interactionMode, activeCharacterId, activeZoneId, executeCommand, setInteractionMode],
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
      recordDevFlightEvent("ui_click", `Clique zona ${zoneId}`, {
        target: "zone",
        zoneId,
        interactionMode,
        activeCharacterId,
        activeZoneId,
        isAccessibleDestination: boardView.accessibleDestinationIds.includes(zoneId),
      });
      setSelectedZoneId(zoneId);
      if (interactionMode === "dragon_bile") {
        if (dragonBileTargetZoneIds.includes(zoneId)) {
          setInteractionMode("inspect");
          const replaceTokenId =
            soloState.dragonBileTokens.length >= 2 ? soloState.dragonBileTokens[0]?.id : undefined;
          executeCommand({
            type: "throw_dragon_bile",
            targetZoneId: zoneId,
            ...(replaceTokenId !== undefined ? { replaceTokenId } : {}),
          });
        } else {
          appendLog(
            "rejection",
            "Zona fora do alcance da Bílis de Dragão (0–1 com linha de visão). Clique em uma zona destacada ou pressione ESC.",
            activeCharacterName,
          );
        }
        return;
      }
      if (interactionMode === "dragon_fire") {
        if (dragonFireTargetZoneIds.includes(zoneId)) {
          setInteractionMode("inspect");
          executeCommand({ type: "ignite_dragon_fire", targetZoneId: zoneId });
        } else {
          appendLog(
            "rejection",
            "Nenhuma Bílis de Dragão nesta zona ao alcance da Tocha (0–1 com linha de visão). Clique em uma zona destacada ou pressione ESC.",
            activeCharacterName,
          );
        }
        return;
      }
      if (interactionMode === "repulse_source") {
        if (repulsePending !== null && repulseTargetZoneIds.includes(zoneId)) {
          const destinations = getRepulseDestinationZoneIds(match, zoneId);
          if (destinations.length === 1) {
            const copyInstanceId = repulsePending.copyInstanceId;
            setRepulsePending(null);
            setInteractionMode("inspect");
            executeCommand({
              type: "cast_enchantment",
              enchantmentId: "repulse",
              copyInstanceId,
              targetZoneId: zoneId,
              repulseDestinationZoneId: destinations[0],
            });
          } else if (destinations.length > 1) {
            setRepulsePending({
              copyInstanceId: repulsePending.copyInstanceId,
              sourceZoneId: zoneId,
            });
            setInteractionMode("repulse_destination");
          } else {
            appendLog(
              "rejection",
              "Esta zona não possui nenhuma saída acessível para empurrar os zumbis.",
              activeCharacterName,
            );
          }
        } else {
          appendLog(
            "rejection",
            "Selecione uma zona destacada com zumbis em alcance 0–1 (com linha de visão), ou pressione ESC para cancelar.",
            activeCharacterName,
          );
        }
        return;
      }
      if (interactionMode === "repulse_destination") {
        if (
          repulsePending !== null &&
          repulsePending.sourceZoneId !== null &&
          repulseDestinationZoneIds.includes(zoneId)
        ) {
          const { copyInstanceId, sourceZoneId } = repulsePending;
          setRepulsePending(null);
          setInteractionMode("inspect");
          executeCommand({
            type: "cast_enchantment",
            enchantmentId: "repulse",
            copyInstanceId,
            targetZoneId: sourceZoneId,
            repulseDestinationZoneId: zoneId,
          });
        } else {
          appendLog(
            "rejection",
            "Escolha uma zona adjacente destacada (sem parede nem porta fechada) para empurrar os zumbis, ou pressione ESC para cancelar.",
            activeCharacterName,
          );
        }
        return;
      }
      if (interactionMode === "enchantment_target" && enchantmentTargetPending !== null) {
        const zoneClick = resolveEnchantmentZoneClick({
          match,
          targetSurvivorIds: activeEnchantmentTargetSurvivorIds,
          zoneId,
        });
        if (zoneClick.kind === "cast_now") {
          const { enchantmentId, copyInstanceId } = enchantmentTargetPending;
          setEnchantmentTargetPending(null);
          setInteractionMode("inspect");
          executeCommand({
            type: "cast_enchantment",
            enchantmentId,
            copyInstanceId,
            targetSurvivorId: zoneClick.targetSurvivorId,
          });
        } else if (zoneClick.kind === "ambiguous") {
          appendLog(
            "rejection",
            "Há mais de um sobrevivente válido nesta zona. Clique diretamente na miniatura ou no retrato do sobrevivente desejado.",
            activeCharacterName,
          );
        } else {
          appendLog(
            "rejection",
            enchantmentTargetPending.enchantmentId === "healing"
              ? "Nenhum sobrevivente ferido nesta zona ao alcance da Cura (0–1 com linha de visão). Pressione ESC para cancelar."
              : "Nenhum sobrevivente válido nesta zona (alcance 0–1 com linha de visão). Pressione ESC para cancelar.",
            activeCharacterName,
          );
        }
        return;
      }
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
          const resolvedAttackMode =
            isDualModeWeapon &&
            activeAttackMode !== null &&
            preferredModeAttackTargetSet.has(validEnemyInZone.id)
              ? activeAttackMode
              : undefined;
          executeCommand({
            type: "attack",
            targetEnemyId: validEnemyInZone.id,
            ...(activeWeaponInstanceId !== null ? { weaponId: activeWeaponInstanceId } : {}),
            ...(resolvedAttackMode !== undefined ? { attackMode: resolvedAttackMode } : {}),
          });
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
      dragonBileTargetZoneIds,
      dragonFireTargetZoneIds,
      repulsePending,
      repulseTargetZoneIds,
      repulseDestinationZoneIds,
      setRepulsePending,
      enchantmentTargetPending,
      activeEnchantmentTargetSurvivorIds,
      setEnchantmentTargetPending,
      match,
      setInteractionMode,
      activeSkill,
      activeSkillZoneSet,
      executeActiveSkillOnZone,
      validAttackTargetSet,
      preferredModeAttackTargetSet,
      activeWeaponInstanceId,
      isDualModeWeapon,
      activeAttackMode,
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
        const resolvedAttackMode =
          isDualModeWeapon &&
          activeAttackMode !== null &&
          preferredModeAttackTargetSet.has(intent.enemyId)
            ? activeAttackMode
            : undefined;
        executeCommand({
          type: "attack",
          targetEnemyId: intent.enemyId,
          ...(activeWeaponInstanceId !== null ? { weaponId: activeWeaponInstanceId } : {}),
          ...(resolvedAttackMode !== undefined ? { attackMode: resolvedAttackMode } : {}),
        });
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
      preferredModeAttackTargetSet,
      activeWeaponInstanceId,
      isDualModeWeapon,
      activeAttackMode,
      executeCommand,
      executeCommandSequence,
      soloState,
      activeCharacterId,
      setTargetedEnemyId,
      setSelectedZoneId,
    ],
  );

  const handleHoverEnemy = useCallback(
    (intent: EnemyHoverIntent | null) => {
      if (intent && !interactableEnemyIdSet.has(intent.enemyId)) {
        setHoveredEnemyId(null);
        return;
      }
      setHoveredEnemyId(intent?.enemyId ?? null);
    },
    [interactableEnemyIdSet, setHoveredEnemyId],
  );

  const handleSelectEnchantmentTargetSurvivor = useCallback(
    (characterId: string) => {
      if (interactionMode !== "enchantment_target" || enchantmentTargetPending === null) return;
      if (!activeEnchantmentTargetSurvivorIds.includes(characterId)) {
        appendLog(
          "rejection",
          enchantmentTargetPending.enchantmentId === "healing"
            ? "Escolha um sobrevivente ferido em alcance 0–1 com linha de visão, ou pressione ESC para cancelar."
            : "Escolha um sobrevivente vivo em alcance 0–1 com linha de visão, ou pressione ESC para cancelar.",
          activeCharacterName,
        );
        return;
      }
      const { enchantmentId, copyInstanceId } = enchantmentTargetPending;
      setEnchantmentTargetPending(null);
      setInteractionMode("inspect");
      executeCommand({
        type: "cast_enchantment",
        enchantmentId,
        copyInstanceId,
        targetSurvivorId: characterId,
      });
    },
    [
      interactionMode,
      enchantmentTargetPending,
      activeEnchantmentTargetSurvivorIds,
      appendLog,
      activeCharacterName,
      setEnchantmentTargetPending,
      setInteractionMode,
      executeCommand,
    ],
  );

  const handleSelectSurvivor = useCallback(
    (entityId: string, zoneId: ZoneId) => {
      if (interactionMode === "enchantment_target") {
        handleSelectEnchantmentTargetSurvivor(entityId);
        return;
      }
      setSelectedCharacterId(entityId);
      setSelectedZoneId(zoneId);
    },
    [
      interactionMode,
      handleSelectEnchantmentTargetSurvivor,
      setSelectedCharacterId,
      setSelectedZoneId,
    ],
  );

  const handleRequestOpenDoor = useCallback(
    (doorId: DoorId) => {
      recordDevFlightEvent("ui_click", `Clique porta ${doorId}`, {
        target: "door",
        doorId,
        interactionMode,
        activeCharacterId,
        activeZoneId,
      });
      executeCommand({ type: "open_door", doorId });
    },
    [interactionMode, activeCharacterId, activeZoneId, executeCommand],
  );

  const handleSelectObjectiveToken = useCallback(
    (tokenId: string, tokenZoneId: ZoneId) => {
      const isAccessibleDestination = boardView.accessibleDestinationIds.includes(tokenZoneId);
      const action = resolveObjectiveTokenClickAction({
        matchStatus: match.mission.status,
        interactionMode,
        activeZoneId,
        tokenId,
        tokenZoneId,
        isAccessibleDestination,
      });
      recordDevFlightEvent(
        "ui_click",
        `Clique objetivo ${tokenId} (${tokenZoneId}) -> ${action.kind}`,
        {
          target: "objective",
          tokenId,
          tokenZoneId,
          interactionMode,
          activeCharacterId,
          activeZoneId,
          isAccessibleDestination,
          resolvedAction: action.kind,
        },
      );
      if (action.kind === "none") return;
      if (action.kind === "pickup") {
        executeCommand({ type: "pickup_objective", objectiveId: action.objectiveId });
        return;
      }
      if (action.kind === "move_and_pickup") {
        const plan = planMoveAndPickupObjective(soloState, action.objectiveId, activeCharacterId);
        if (plan.ok && plan.commands.length > 0) {
          setInteractionMode("inspect");
          executeCommandSequence(plan.commands);
        } else if (isAccessibleDestination) {
          setInteractionMode("inspect");
          executeCommand({ type: "move", targetZoneId: action.targetZoneId });
        } else {
          appendLog("rejection", plan.message, activeCharacterName, plan.reasonCode);
        }
        return;
      }
      if (action.kind === "move_only") {
        setInteractionMode("inspect");
        executeCommand({ type: "move", targetZoneId: action.targetZoneId });
        return;
      }
      appendLog(
        "rejection",
        `Mova ${activeCharacterName} até a zona ${action.targetZoneId} (ative Mover [M]) para coletar este objetivo.`,
        activeCharacterName,
      );
    },
    [
      boardView.accessibleDestinationIds,
      match.mission.status,
      activeZoneId,
      interactionMode,
      soloState,
      activeCharacterId,
      activeCharacterName,
      setInteractionMode,
      executeCommand,
      executeCommandSequence,
      appendLog,
    ],
  );

  const handleSelectVaultDoor = useCallback(
    (doorId: DoorId, entryZoneId: ZoneId, vaultZoneId: ZoneId, isOpen: boolean) => {
      const action = resolveVaultDoorClickAction({
        matchStatus: match.mission.status,
        interactionMode,
        doorId,
        entryZoneId,
        vaultZoneId,
        isOpen,
        activeZoneId,
      });
      recordDevFlightEvent(
        "ui_click",
        `Clique cripta ${doorId} (${entryZoneId} -> ${vaultZoneId}) -> ${action.kind}`,
        {
          target: "vault_door",
          doorId,
          entryZoneId,
          vaultZoneId,
          isOpen,
          interactionMode,
          activeCharacterId,
          activeZoneId,
          resolvedAction: action.kind,
        },
      );
      if (action.kind === "open_door") {
        handleRequestOpenDoor(action.doorId);
      } else if (action.kind === "move") {
        setInteractionMode("inspect");
        executeCommand({ type: "move", targetZoneId: action.targetZoneId });
      } else if (action.kind === "move_to_entry") {
        handleMoveToZone(action.targetZoneId);
      }
    },
    [
      match.mission.status,
      interactionMode,
      activeCharacterId,
      activeZoneId,
      handleRequestOpenDoor,
      setInteractionMode,
      executeCommand,
      handleMoveToZone,
    ],
  );

  const handlePickupVaultArtifact = useCallback(
    (vaultId: string) => {
      if (match.mission.status !== "in_progress") return;
      executeCommand({ type: "pickup_vault_artifact", vaultId });
    },
    [match.mission.status, executeCommand],
  );

  const handleSelectExitZone = useCallback(
    (exitZoneId: ZoneId) => {
      if (match.mission.status !== "in_progress") return;
      if (activeZoneId === exitZoneId && match.exitZoneId !== null) {
        executeCommand({ type: "escape_exit" });
      } else if (interactionMode === "move") {
        handleMoveToZone(exitZoneId);
      }
    },
    [
      match.mission.status,
      match.exitZoneId,
      activeZoneId,
      interactionMode,
      executeCommand,
      handleMoveToZone,
    ],
  );

  const handleSelectItem = useCallback(
    (characterId: string, item: EquippedItemView) => {
      if (characterId !== activeCharacterId) return;
      if (!Object.hasOwn(match.inventories, characterId)) return;
      const inv = match.inventories[characterId];
      const isInBackpack = inv.backpack.some((i) => i.instanceId === item.instanceId);
      if (isInBackpack) {
        const def =
          match.equipmentDeck.definitions[item.definitionId] ??
          DEFAULT_ITEM_DEFINITIONS[item.definitionId];
        const isHandRestricted =
          def?.slotRestriction === "hand" || def?.metadata?.shieldReroll === true;
        const targetSlot =
          !isHandRestricted &&
          (def?.equippableInArmorSlot === true ||
            def?.slotRestriction === "body" ||
            item.category === "armor")
            ? "armor"
            : "hands";
        executeCommand({ type: "equip", instanceId: item.instanceId, targetSlot });
      } else {
        executeCommand({ type: "unequip", instanceId: item.instanceId });
      }
    },
    [activeCharacterId, match.inventories, match.equipmentDeck.definitions, executeCommand],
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
          if (action.enchantmentId === "repulse") {
            const step = resolveRepulseCastStep({
              match,
              targetZoneIds: repulseTargetZoneIds,
              selectedZoneId,
            });
            if (step.kind === "unavailable") {
              appendLog("rejection", step.reason, activeCharacterName);
              return;
            }
            if (step.kind === "cast_now") {
              setRepulsePending(null);
              setInteractionMode("inspect");
              executeCommand({
                type: "cast_enchantment",
                enchantmentId: "repulse",
                copyInstanceId: action.copyInstanceId,
                targetZoneId: step.targetZoneId,
                repulseDestinationZoneId: step.destinationZoneId,
              });
              return;
            }
            if (step.kind === "pick_destination") {
              setRepulsePending({
                copyInstanceId: action.copyInstanceId,
                sourceZoneId: step.sourceZoneId,
              });
              setSelectedZoneId(step.sourceZoneId);
              setInteractionMode("repulse_destination");
              return;
            }
            setRepulsePending({
              copyInstanceId: action.copyInstanceId,
              sourceZoneId: null,
            });
            setInteractionMode("repulse_source");
            return;
          }
          {
            const targetSurvivorIds =
              action.enchantmentId === "healing"
                ? healingTargetSurvivorIds
                : action.enchantmentId === "invisibility"
                  ? invisibilityTargetSurvivorIds
                  : speedTargetSurvivorIds;
            const step = resolveSurvivorEnchantmentCastStep({
              targetSurvivorIds,
              enchantmentId: action.enchantmentId,
            });
            if (step.kind === "unavailable") {
              appendLog("rejection", step.reason, activeCharacterName);
              return;
            }
            if (step.kind === "cast_now") {
              setEnchantmentTargetPending(null);
              setInteractionMode("inspect");
              executeCommand({
                type: "cast_enchantment",
                enchantmentId: action.enchantmentId,
                copyInstanceId: action.copyInstanceId,
                targetSurvivorId: step.targetSurvivorId,
              });
              return;
            }
            setEnchantmentTargetPending({
              enchantmentId: action.enchantmentId,
              copyInstanceId: action.copyInstanceId,
            });
            setInteractionMode("enchantment_target");
            return;
          }
        case "reload_weapon":
          executeCommand({
            type: "reload_weapon",
            ...(action.weaponInstanceId !== undefined
              ? { weaponInstanceId: action.weaponInstanceId }
              : {}),
          });
          return;
        case "throw_dragon_bile":
          if (dragonBileTargetZoneIds.length === 1) {
            const replaceTokenId =
              soloState.dragonBileTokens.length >= 2
                ? soloState.dragonBileTokens[0]?.id
                : undefined;
            executeCommand({
              type: "throw_dragon_bile",
              targetZoneId: dragonBileTargetZoneIds[0],
              ...(replaceTokenId !== undefined ? { replaceTokenId } : {}),
            });
          } else if (dragonBileTargetZoneIds.length > 1) {
            setInteractionMode("dragon_bile");
          } else {
            appendLog(
              "rejection",
              "Nenhuma zona válida ao alcance da Bílis de Dragão.",
              activeCharacterName,
            );
          }
          return;
        case "ignite_dragon_fire":
          if (dragonFireTargetZoneIds.length === 1) {
            executeCommand({
              type: "ignite_dragon_fire",
              targetZoneId: dragonFireTargetZoneIds[0],
            });
          } else if (dragonFireTargetZoneIds.length > 1) {
            setInteractionMode("dragon_fire");
          } else {
            appendLog(
              "rejection",
              "Nenhuma zona com Bílis de Dragão ao alcance da Tocha (0–1 com linha de visão).",
              activeCharacterName,
            );
          }
          break;
      }
    },
    [
      activeCharacterId,
      soloState.freeReorganizeAllowedForCharId,
      soloState.dragonBileTokens,
      match,
      selectedZoneId,
      dragonBileTargetZoneIds,
      dragonFireTargetZoneIds,
      repulseTargetZoneIds,
      healingTargetSurvivorIds,
      invisibilityTargetSurvivorIds,
      speedTargetSurvivorIds,
      setRepulsePending,
      setEnchantmentTargetPending,
      setSelectedZoneId,
      setInteractionMode,
      appendLog,
      activeCharacterName,
      executeCommand,
    ],
  );

  const handleHudAction = useCallback(
    (intent: HudActionIntent) => {
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId;
      recordDevFlightEvent("ui_click", `HUD: ${intent.type}`, {
        target: "hud",
        intentType: intent.type,
        interactionMode,
        activeCharacterId,
        activeZoneId,
      });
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
          const resolvedAttackMode =
            isDualModeWeapon &&
            activeAttackMode !== null &&
            preferredModeAttackTargetSet.has(targetedEnemyId)
              ? activeAttackMode
              : undefined;
          executeCommand({
            type: "attack",
            targetEnemyId: targetedEnemyId,
            ...(activeWeaponInstanceId !== null ? { weaponId: activeWeaponInstanceId } : {}),
            ...(resolvedAttackMode !== undefined ? { attackMode: resolvedAttackMode } : {}),
          });
          return;
        }
        if (validAttackTargetIds.length === 1) {
          const onlyTargetId = validAttackTargetIds[0];
          const resolvedAttackMode =
            isDualModeWeapon &&
            activeAttackMode !== null &&
            preferredModeAttackTargetSet.has(onlyTargetId)
              ? activeAttackMode
              : undefined;
          executeCommand({
            type: "attack",
            targetEnemyId: onlyTargetId,
            ...(activeWeaponInstanceId !== null ? { weaponId: activeWeaponInstanceId } : {}),
            ...(resolvedAttackMode !== undefined ? { attackMode: resolvedAttackMode } : {}),
          });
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

      if (intent.type === "make_noise") {
        setInteractionMode("inspect");
        executeCommand({ type: "make_noise" });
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
      interactionMode,
      activeCharacterId,
      activeZoneId,
      boardView.accessibleDestinationIds.length,
      adjacentClosedDoorIds,
      activeDoorOpener,
      tradeEligibleAllyIds.length,
      validAttackTargetIds,
      validAttackTargetSet,
      preferredModeAttackTargetSet,
      activeWeaponInstanceId,
      isDualModeWeapon,
      activeAttackMode,
      targetedEnemyId,
      contextualInteraction.command,
      executeCommand,
      appendLog,
      setInteractionMode,
      setTargetedEnemyId,
      setIsTradeModalOpen,
    ],
  );

  const handleSelectAttackWeapon = useCallback(
    (instanceId: string) => {
      if (instanceId === activeWeaponInstanceId && isDualModeWeapon) {
        const nextMode = getNextAttackMode(supportedAttackModes, activeAttackMode);
        setWeaponPreferencesByChar((prev) =>
          setCharacterWeaponPreference(prev, activeCharacterId, {
            weaponInstanceId: activeWeaponInstanceId,
            attackMode: nextMode,
          }),
        );
        setTargetedEnemyId(null);
        return;
      }
      setWeaponPreferencesByChar((prev) =>
        setCharacterWeaponPreference(prev, activeCharacterId, {
          weaponInstanceId: instanceId,
          attackMode: null,
        }),
      );
      setTargetedEnemyId(null);
    },
    [
      activeCharacterId,
      activeWeaponInstanceId,
      isDualModeWeapon,
      supportedAttackModes,
      activeAttackMode,
      setWeaponPreferencesByChar,
      setTargetedEnemyId,
    ],
  );

  const handleCycleAttackMode = useCallback(() => {
    if (!isDualModeWeapon) return;
    const nextMode = getNextAttackMode(supportedAttackModes, activeAttackMode);
    setWeaponPreferencesByChar((prev) =>
      setCharacterWeaponPreference(prev, activeCharacterId, {
        weaponInstanceId: activeWeaponInstanceId,
        attackMode: nextMode,
      }),
    );
    setTargetedEnemyId(null);
  }, [
    activeCharacterId,
    activeWeaponInstanceId,
    isDualModeWeapon,
    supportedAttackModes,
    activeAttackMode,
    setWeaponPreferencesByChar,
    setTargetedEnemyId,
  ]);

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

  const handleReloadWeapon = useCallback(
    (weaponInstanceId?: string) => {
      if (match.mission.status !== "in_progress") return;
      executeCommand({
        type: "reload_weapon",
        ...(weaponInstanceId !== undefined ? { weaponInstanceId } : {}),
      });
    },
    [match.mission.status, executeCommand],
  );

  const handleSwitchActiveSurvivor = useCallback(
    (characterId: string) => {
      if (match.mission.status !== "in_progress") return;
      setInteractionMode("inspect");
      executeCommand({ type: "select_active_survivor", characterId });
    },
    [match.mission.status, setInteractionMode, executeCommand],
  );

  const handleResolveSearchLoot = useCallback(
    (discardCardId: string) => {
      executeCommand({ type: "resolve_search_loot", discardCardId });
    },
    [executeCommand],
  );

  const handleChooseNecromancerSpawnRemoval = useCallback(
    (tokenId: string) => {
      executeCommand({ type: "choose_necromancer_spawn_removal", tokenId });
    },
    [executeCommand],
  );

  const handleChooseSkill = useCallback(
    (characterId: string, tier: SkillTierWithChoice, skillId: SkillId) => {
      executeCommand({ type: "choose_skill", characterId, tier, skillId });
    },
    [executeCommand],
  );

  const handleConfirmWoundAllocation = useCallback(
    (woundAllocation: Readonly<Record<ZoneId, readonly string[]>>) => {
      setPendingWoundAllocation(null);
      if (
        soloState.pendingExtraActivationWounds !== null &&
        soloState.pendingExtraActivationWounds !== undefined
      ) {
        executeCommand({ type: "resolve_extra_activation_wounds", woundAllocation });
        return;
      }
      executeCommand({
        type: "end_turn",
        woundAllocation,
        pauseForExtraActivationWounds: true,
      });
    },
    [soloState.pendingExtraActivationWounds, executeCommand, setPendingWoundAllocation],
  );

  const handleCancelWoundAllocation = useCallback(() => {
    setPendingWoundAllocation(null);
  }, [setPendingWoundAllocation]);

  return {
    handleDebugApplyStep,
    executeCommand,
    executeCommandSequence,
    handleActivateSkill,
    handleRequestMove,
    handleMoveToZone,
    handleSelectZone,
    handleSelectEnemy,
    handleHoverEnemy,
    handleSelectEnchantmentTargetSurvivor,
    handleSelectSurvivor,
    handleRequestOpenDoor,
    handleSelectObjectiveToken,
    handleSelectVaultDoor,
    handlePickupVaultArtifact,
    handleSelectExitZone,
    handleSelectItem,
    handleInventoryAction,
    handleSelectAttackWeapon,
    handleCycleAttackMode,
    handleHudAction,
    handleConfirmTrade,
    handleReloadWeapon,
    handleSwitchActiveSurvivor,
    handleResolveSearchLoot,
    handleChooseNecromancerSpawnRemoval,
    handleChooseSkill,
    handleConfirmWoundAllocation,
    handleCancelWoundAllocation,
  };
}

export type GameTableActions = ReturnType<typeof useGameTableActions>;
