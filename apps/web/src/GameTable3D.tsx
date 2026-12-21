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
import { useState } from "react";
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
import { EnemyHordeGroup } from "./visual/enemies";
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
import { NavigationLayer } from "./visual/navigation";
import { SoloOutcomeModal } from "./visual/singleplayer";
import { SurvivorsLayer } from "./visual/survivors";
import type { PlayableMatchState, ScenarioNumber } from "../../../packages/engine/scenarios";
import {
  planMoveAndPickupObjective,
  type SoloMatchConfig,
  type SoloMatchState,
} from "../../../packages/engine/singleplayer";
import { explainCommandRejection } from "../../../packages/engine/view";
import { DEFAULT_GAME_SETTINGS, type GameSettings } from "./gameSettings";
import styles from "./GameApp.module.css";
import hudLayoutStyles from "./visual/hud/GameHudLayout.module.css";
import { GameLoadingOverlay } from "./visual/ui/GameLoadingOverlay";
import { DebugDirectorDrawer } from "./visual/studio/DebugDirectorDrawer";
import { RoundEventPresentation } from "./visual/studio/RoundEventPresentation";
import { RenderCounterProbe, useRenderCounter } from "./perf/renderProfiler";
import { GAME_TABLE_CAMERA_CONFIG } from "./gameTable/helpers";
import { ActiveTurnCameraFocus, PresentationCameraFocus } from "./gameTable/CameraFocusControllers";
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
                onSelect={handleSelectSurvivor}
              />

              <EnemyHordeGroup
                enemies={enemyInstances}
                zoneBoundsById={zoneBoundsById}
                definitions={match.enemyDefinitions}
                occupiedSlotsByZone={survivorOccupiedSlotsByZone}
                interactableEnemyIds={interactableEnemyIdSet}
                hoveredEnemyId={activeHoveredEnemyId}
                targetedEnemyIds={targetedEnemyIds}
                onHoverEnemy={handleHoverEnemy}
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
                        handleSelectObjectiveToken(token.id, token.zoneId);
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
                        handleSelectVaultDoor(doorId, entryZoneId, isOpen, isHeroHere);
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
                      handleSelectExitZone(effectiveExitZoneId);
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
