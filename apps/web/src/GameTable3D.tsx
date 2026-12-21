import { useState } from "react";
import { Menu, Volume2 } from "./visual/icons";
import { DEFAULT_GAME_FLOOR_RENDER_MODE, type FloorRenderMode } from "./visual/board";
import { DiceTrayOverlay } from "./visual/effects";
import {
  ActionBar,
  CharacterSheetPanel,
  EventLogPanel,
  GameHudLayout,
  MissionStatusHud,
  ObjectiveTrackerHud,
  PartyTurnRail,
  TradeModal,
} from "./visual/hud";
import { SoloOutcomeModal } from "./visual/singleplayer";
import type { PlayableMatchState, ScenarioNumber } from "../../../packages/engine/scenarios";
import type { SoloMatchConfig, SoloMatchState } from "../../../packages/engine/singleplayer";
import { explainCommandRejection } from "../../../packages/engine/view";
import { DEFAULT_GAME_SETTINGS, type GameSettings } from "./gameSettings";
import styles from "./GameApp.module.css";
import hudLayoutStyles from "./visual/hud/GameHudLayout.module.css";
import { DebugDirectorDrawer } from "./visual/studio/DebugDirectorDrawer";
import { RoundEventPresentation } from "./visual/studio/RoundEventPresentation";
import { RenderCounterProbe, useRenderCounter } from "./perf/renderProfiler";
import { GameBoardCanvas } from "./gameTable/GameBoardCanvas";
import { useGameTableState } from "./gameTable/useGameTableState";
import { useGameTableViewModels } from "./gameTable/useGameTableViewModels";
import { useGameTableActions } from "./gameTable/useGameTableActions";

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
    match,
    audio,
    cameraControllerRef,
    interactionMode,
    activeSkillId,
    zombiePhaseNotice,
    presentationQueue,
    handleAdvancePresentation,
    handleDismissAllPresentation,
    selectedZoneId,
    hoveredZoneId,
    setHoveredZoneId,
    selectedCharacterId,
    setSelectedCharacterId,
    setIsDraggingBoard,
    isSceneReady,
    setIsSceneReady,
    diceRoll,
    setDiceRoll,
    isTradeModalOpen,
    setIsTradeModalOpen,
    logs,
    floorManifest,
  } = state;
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isLogCollapsed, setIsLogCollapsed] = useState(true);

  const viewModels = useGameTableViewModels({ state, roomCode, initialMatch });
  const {
    boardTiles,
    floorPlan,
    boardBounds,
    zoneBoundsById,
    cues,
    finish,
    activeCharacterId,
    activeZoneId,
    activeHeroPosition,
    boardView,
    activatableSkills,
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
  } = viewModels;

  const {
    handleDebugApplyStep,
    handleActivateSkill,
    handleRequestMove,
    handleSelectZone,
    handleSelectEnemy,
    handleHoverEnemy,
    handleSelectSurvivor,
    handleRequestOpenDoor,
    handleSelectObjectiveToken,
    handleSelectVaultDoor,
    handleSelectExitZone,
    handleSelectItem,
    handleInventoryAction,
    handleHudAction,
    handleConfirmTrade,
  } = useGameTableActions({ state, viewModels, settings });

  return (
    <div className={styles.stage}>
      <GameBoardCanvas
        soloState={soloState}
        match={match}
        floorRenderMode={floorRenderMode}
        floorManifest={floorManifest}
        shadowsEnabled={settings.shadowsEnabled}
        graphicsQuality={settings.graphicsQuality}
        cameraControllerRef={cameraControllerRef}
        interactionMode={interactionMode}
        presentationQueueLength={presentationQueue.length}
        activePresentationItem={activePresentationItem}
        isSceneReady={isSceneReady}
        canvasCursor={canvasCursor}
        boardTiles={boardTiles}
        floorPlan={floorPlan}
        boardBounds={boardBounds}
        zoneBoundsById={zoneBoundsById}
        cues={cues}
        finish={finish}
        activeCharacterId={activeCharacterId}
        activeZoneId={activeZoneId}
        activeHeroPosition={activeHeroPosition}
        boardView={boardView}
        interactableEnemyIdSet={interactableEnemyIdSet}
        targetedEnemyIds={targetedEnemyIds}
        rangeZoneIds={rangeZoneIds}
        movementCosts={movementCosts}
        survivorEntries={survivorEntries}
        matchSeed={matchSeed}
        enemyInstances={enemyInstances}
        contestedZoneIds={contestedZoneIds}
        survivorOccupiedSlotsByZone={survivorOccupiedSlotsByZone}
        pathPreview={pathPreview}
        reducedMotion={reducedMotion}
        darkTiles={darkTiles}
        darkZones={darkZones}
        noiseEntries={noiseEntries}
        navigationThemeOverrides={navigationThemeOverrides}
        doorPlacements={doorPlacements}
        effectiveExitZoneId={effectiveExitZoneId}
        activeHoveredEnemyId={activeHoveredEnemyId}
        hoveredZoneId={hoveredZoneId}
        setIsDraggingBoard={setIsDraggingBoard}
        setIsSceneReady={setIsSceneReady}
        setHoveredZoneId={setHoveredZoneId}
        onSelectZone={handleSelectZone}
        onRequestMove={handleRequestMove}
        onRequestOpenDoor={handleRequestOpenDoor}
        onSelectSurvivor={handleSelectSurvivor}
        onHoverEnemy={handleHoverEnemy}
        onSelectEnemy={handleSelectEnemy}
        onSelectObjectiveToken={handleSelectObjectiveToken}
        onSelectVaultDoor={handleSelectVaultDoor}
        onSelectExitZone={handleSelectExitZone}
      />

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
