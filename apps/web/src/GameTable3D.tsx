import { DEFAULT_GAME_FLOOR_RENDER_MODE, type FloorRenderMode } from "./visual/board";
import type { PlayableMatchState, ScenarioNumber } from "../../../packages/engine/scenarios";
import type { SoloMatchConfig, SoloMatchState } from "../../../packages/engine/singleplayer";
import {
  DEFAULT_GAME_SETTINGS,
  resolveEffectiveReducedMotion,
  type GameSettings,
} from "./gameSettings";
import styles from "./GameApp.module.css";
import { FpsCounterOverlay } from "./visual/hud/FpsCounterOverlay";
import { useRenderCounter } from "./perf/renderProfiler";
import { GameBoardCanvas } from "./gameTable/GameBoardCanvas";
import { GameTableHudLayer } from "./gameTable/GameTableHudLayer";
import { useGameTableState } from "./gameTable/useGameTableState";
import { useGameTableViewModels } from "./gameTable/useGameTableViewModels";
import { useGameTableActions } from "./gameTable/useGameTableActions";
import { useFlightRecorder } from "./gameTable/useFlightRecorder";
import { useBenchmarkDriver } from "./gameTable/useBenchmarkDriver";
import { hasBlockingTableDialog, hasPendingRulesDecision } from "./gameTable/presentationGate";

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

  const viewModels = useGameTableViewModels({ state, roomCode, initialMatch });
  const actions = useGameTableActions({ state, viewModels, settings });
  useFlightRecorder({ state, viewModels });
  useBenchmarkDriver({ state, actions });

  return (
    <div className={styles.stage}>
      <GameBoardCanvas
        soloState={state.soloState}
        match={state.match}
        floorRenderMode={floorRenderMode}
        floorManifest={state.floorManifest}
        shadowsEnabled={settings.shadowsEnabled}
        graphicsQuality={settings.graphicsQuality}
        fpsLimit={settings.fpsLimit}
        maxDpr={settings.maxDpr}
        adaptiveDpr={settings.adaptiveDpr}
        enableBloom={settings.enableBloom}
        enableAO={settings.enableAO}
        enableFilmGrain={settings.enableFilmGrain}
        antialiasSetting={settings.antialias}
        cameraControllerRef={state.cameraControllerRef}
        interactionMode={state.interactionMode}
        hasBlockingDialog={hasBlockingTableDialog({
          diceRoll: state.diceRoll,
          presentationQueueLength: state.presentationQueue.length,
          isTradeModalOpen: state.isTradeModalOpen,
          hasPendingRulesDecision: hasPendingRulesDecision(state.soloState),
          hasPendingWoundAllocation: state.pendingWoundAllocation !== null,
        })}
        activePresentationItem={viewModels.activePresentationItem}
        isSceneReady={state.isSceneReady}
        canvasCursor={viewModels.canvasCursor}
        boardTiles={viewModels.boardTiles}
        floorPlan={viewModels.floorPlan}
        boardBounds={viewModels.boardBounds}
        cameraBoardBounds={viewModels.cameraBoardBounds}
        zoneBoundsById={viewModels.zoneBoundsById}
        cues={viewModels.cues}
        finish={viewModels.finish}
        activeCharacterId={viewModels.activeCharacterId}
        activeCharacterActions={viewModels.activeCharacterActions}
        canOpenDoor={viewModels.activeDoorOpener !== null}
        activeZoneId={viewModels.activeZoneId}
        activeHeroPosition={viewModels.activeHeroPosition}
        boardView={viewModels.boardView}
        interactableEnemyIdSet={viewModels.interactableEnemyIdSet}
        targetedEnemyIds={viewModels.targetedEnemyIds}
        rangeZoneIds={viewModels.rangeZoneIds}
        movementCosts={viewModels.movementCosts}
        survivorEntries={viewModels.survivorEntries}
        matchSeed={viewModels.matchSeed}
        enemyInstances={viewModels.enemyInstances}
        contestedZoneIds={viewModels.contestedZoneIds}
        survivorOccupiedSlotsByZone={viewModels.survivorOccupiedSlotsByZone}
        pathPreview={viewModels.pathPreview}
        reducedMotion={resolveEffectiveReducedMotion(
          viewModels.reducedMotion,
          settings.reducedMotion,
        )}
        darkTiles={viewModels.darkTiles}
        darkZones={viewModels.darkZones}
        noiseEntries={viewModels.noiseEntries}
        navigationThemeOverrides={viewModels.navigationThemeOverrides}
        doorPlacements={viewModels.doorPlacements}
        effectiveExitZoneId={viewModels.effectiveExitZoneId}
        activeHoveredEnemyId={viewModels.activeHoveredEnemyId}
        hoveredZoneId={state.hoveredZoneId}
        setIsDraggingBoard={state.setIsDraggingBoard}
        setIsSceneReady={state.setIsSceneReady}
        setHoveredZoneId={state.setHoveredZoneId}
        onSelectZone={actions.handleSelectZone}
        onRequestMove={actions.handleRequestMove}
        onRequestOpenDoor={actions.handleRequestOpenDoor}
        onSelectSurvivor={actions.handleSelectSurvivor}
        onHoverEnemy={actions.handleHoverEnemy}
        onSelectEnemy={actions.handleSelectEnemy}
        onSelectObjectiveToken={actions.handleSelectObjectiveToken}
        onSelectVaultDoor={actions.handleSelectVaultDoor}
        onPickupVaultArtifact={actions.handlePickupVaultArtifact}
        onSelectExitZone={actions.handleSelectExitZone}
      />

      <GameTableHudLayer
        soloState={state.soloState}
        match={state.match}
        roomCode={roomCode}
        audio={state.audio}
        interactionMode={state.interactionMode}
        activeSkillId={state.activeSkillId}
        zombiePhaseNotice={state.zombiePhaseNotice}
        rejectionNotice={state.rejectionNotice}
        modeHint={viewModels.modeHint}
        presentationQueue={state.presentationQueue}
        activeZoneId={viewModels.activeZoneId}
        selectedZoneId={state.selectedZoneId}
        selectedCharacterId={state.selectedCharacterId}
        activeCharacterId={viewModels.activeCharacterId}
        validAttackTargetSet={viewModels.validAttackTargetSet}
        interactableEnemyIdSet={viewModels.interactableEnemyIdSet}
        activeHoveredEnemyId={viewModels.activeHoveredEnemyId}
        targetedEnemyIds={viewModels.targetedEnemyIds}
        diceRoll={state.diceRoll}
        isTradeModalOpen={state.isTradeModalOpen}
        pendingWoundAllocation={state.pendingWoundAllocation}
        canCancelWoundAllocation={
          viewModels.activeCharacterActions > 0 &&
          (state.soloState.pendingExtraActivationWounds === null ||
            state.soloState.pendingExtraActivationWounds === undefined)
        }
        logs={state.logs}
        debugDirectorEnabled={debugDirectorEnabled}
        missionStatusView={viewModels.missionStatusView}
        sheets={viewModels.sheets}
        selectedSheet={viewModels.selectedSheet}
        activeSheet={viewModels.activeSheet}
        tradeAllySheets={viewModels.tradeAllySheets}
        escapedCharacterIds={viewModels.escapedCharacterIds}
        activatableSkills={viewModels.activatableSkills}
        contextualInteraction={viewModels.contextualInteraction}
        activeWeaponInstanceId={viewModels.activeWeaponInstanceId}
        activeAttackMode={viewModels.activeAttackMode}
        isDualModeWeapon={viewModels.isDualModeWeapon}
        firstPlayerCharacterId={viewModels.firstPlayerCharacterId}
        pendingSkillChoiceCharacterIds={viewModels.pendingSkillChoiceCharacterIds}
        hasFreeReload={viewModels.hasFreeReload}
        canThrowDragonBile={viewModels.dragonBileTargetZoneIds.length > 0}
        canIgniteDragonFire={viewModels.dragonFireTargetZoneIds.length > 0}
        canCastRepulse={viewModels.repulseTargetZoneIds.length > 0}
        canCastHealing={viewModels.healingTargetSurvivorIds.length > 0}
        onSelectEnchantmentTargetSurvivor={actions.handleSelectEnchantmentTargetSurvivor}
        onSelectAttackWeapon={actions.handleSelectAttackWeapon}
        onCycleAttackMode={actions.handleCycleAttackMode}
        onReloadWeapon={actions.handleReloadWeapon}
        onSwitchActiveSurvivor={actions.handleSwitchActiveSurvivor}
        onResolveSearchLoot={actions.handleResolveSearchLoot}
        onChooseNecromancerSpawnRemoval={actions.handleChooseNecromancerSpawnRemoval}
        onChooseSkill={actions.handleChooseSkill}
        onConfirmWoundAllocation={actions.handleConfirmWoundAllocation}
        onCancelWoundAllocation={actions.handleCancelWoundAllocation}
        onOpenSystemMenu={onOpenSystemMenu}
        onRestartSolo={onRestartSolo}
        onBackToSoloSetup={onBackToSoloSetup}
        onDebugScenarioChange={onDebugScenarioChange}
        setSelectedCharacterId={state.setSelectedCharacterId}
        setSelectedZoneId={state.setSelectedZoneId}
        setDiceRoll={state.setDiceRoll}
        setIsTradeModalOpen={state.setIsTradeModalOpen}
        onAdvancePresentation={state.handleAdvancePresentation}
        onDismissAllPresentation={state.handleDismissAllPresentation}
        onDebugApplyStep={actions.handleDebugApplyStep}
        undoCount={state.undoCount}
        redoCount={state.redoCount}
        onUndo={state.handleUndo}
        onRedo={state.handleRedo}
        onActivateSkill={actions.handleActivateSkill}
        onHudAction={actions.handleHudAction}
        onSelectItem={actions.handleSelectItem}
        onInventoryAction={actions.handleInventoryAction}
        onConfirmTrade={actions.handleConfirmTrade}
        onHoverEnemy={actions.handleHoverEnemy}
        onSelectEnemy={actions.handleSelectEnemy}
      />
      <FpsCounterOverlay enabled={settings.showFpsCounter} />
    </div>
  );
}
