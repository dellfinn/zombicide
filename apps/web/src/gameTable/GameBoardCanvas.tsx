import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { DoorId, ZoneId } from "../../../../packages/engine/navigation";
import type { PlayableMatchState } from "../../../../packages/engine/scenarios";
import {
  planMoveAndPickupObjective,
  type SoloMatchState,
} from "../../../../packages/engine/singleplayer";
import {
  resolveEffectiveAntialias,
  resolveEffectiveDprRange,
  type AntialiasSetting,
  type FpsLimitSetting,
  type GraphicsQuality,
  type MaxDprSetting,
} from "../gameSettings";
import styles from "../GameApp.module.css";
import { RenderCounterProbe } from "../perf/renderProfiler";
import { recordShaderWarmupStats, registerWebGlRendererForPerf } from "../perf/runtimeMetrics";
import { preloadBoardSceneAssets, schedulePostReadyPrewarm } from "../perf/scenePreload";
import { warmupBoardShaders, warmupEnemyGltfModelsStaggered } from "../perf/shaderWarmup";
import { BoardRenderer, DEFAULT_TILE_SIZE, type FloorRenderMode } from "../visual/board";
import { CameraController, CameraProvider } from "../visual/camera";
import {
  BoardToken3D,
  DoorInstancedLayer,
  ObjectiveBeacon3D,
  SpawnZoneMarker3D,
  VaultChamber3D,
  type DoorInstancedItem,
  type OutskirtsExclusionZone,
} from "../visual/effects";
import { computeVaultChamberExclusionZone } from "../visual/effects/vaultChamberTheme";
import { ActiveHeroLight } from "../visual/effects/ActiveHeroLight";
import { Atmosphere } from "../visual/effects/Atmosphere";
import { BoardDecalsLayer } from "../visual/effects/BoardDecalsLayer";
import { DoorGlowDecals } from "../visual/effects/DoorGlowDecals";
import { EventEffectsLayer } from "../visual/effects/EventEffects";
import { RoomShadows } from "../visual/effects/RoomShadows";
import { SceneEnvironmentAndPost } from "../visual/effects/SceneEnvironmentAndPost";
import { Scenery } from "../visual/effects/Scenery";
import { EnemyHordeGroup, type EnemyHoverIntent, type EnemySelectIntent } from "../visual/enemies";
import { NavigationLayer } from "../visual/navigation";
import { createVigiliaWebGpuRenderer, resolveR3fCanvas } from "../visual/renderer/webgpuRenderer";
import { SurvivorsLayer } from "../visual/survivors";
import { GameLoadingOverlay } from "../visual/ui/GameLoadingOverlay";
import { ActiveTurnCameraFocus, PresentationCameraFocus } from "./CameraFocusControllers";
import { buildActiveTurnFocusKey, GAME_TABLE_CAMERA_CONFIG, type InteractionMode } from "./helpers";
import type { GameTableState } from "./useGameTableState";
import type { GameTableViewModels } from "./useGameTableViewModels";
import { buildVaultDoorLabel, isVaultDoorLocked } from "./vaultHelpers";

const CAMERA_SETTINGS = { position: [8, 22, 16] as [number, number, number], near: 0.1, far: 150 };
const BOARD_LIGHTING = { preset: "twilight" as const };
const BACKGROUND_ARGS: [string] = ["#0c0a09"];

function useDocumentHidden(): boolean {
  const [isHidden, setIsHidden] = useState<boolean>(() =>
    typeof document !== "undefined" ? document.visibilityState === "hidden" : false,
  );

  useEffect(() => {
    if (typeof document === "undefined") {
      return () => {
        /* no-op */
      };
    }
    const handleVisibilityChange = () => {
      setIsHidden(document.visibilityState === "hidden");
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return isHidden;
}

function BoardShaderWarmup({
  isPreloadDone,
  isSceneReady,
  onWarmupComplete,
}: {
  readonly isPreloadDone: boolean;
  readonly isSceneReady: boolean;
  readonly onWarmupComplete: () => void;
}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (!isPreloadDone) return () => {};
    let cancelled = false;
    invalidate();
    const runWarmup = async () => {
      const t0 = performance.now();
      try {
        const res = await warmupBoardShaders(gl, scene, camera, {
          preloadGltf: false,
          isCancelled: () => cancelled,
        });
        if (cancelled) return;
        recordShaderWarmupStats({
          ...res,
          durationMs: Math.round((performance.now() - t0) * 100) / 100,
        });
      } finally {
        if (!cancelled) {
          onWarmupComplete();
        }
      }
    };
    void runWarmup();
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera, invalidate, isPreloadDone, onWarmupComplete]);

  useEffect(() => {
    if (!isSceneReady) return () => {};
    let cancelled = false;
    const timerId = setTimeout(() => {
      if (cancelled) return;
      void warmupEnemyGltfModelsStaggered(gl, scene, camera, {
        isCancelled: () => cancelled,
        delayBetweenModelsMs: 140,
      });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timerId);
    };
  }, [gl, scene, camera, isSceneReady]);

  return null;
}

function FrameRatePacer({
  fpsLimit,
  isHidden,
}: {
  readonly fpsLimit: FpsLimitSetting;
  readonly isHidden: boolean;
}) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (isHidden || fpsLimit === "auto" || typeof requestAnimationFrame !== "function") {
      return () => {};
    }
    let cancelled = false;
    let rafId = 0;
    const minIntervalMs = 1000 / fpsLimit;
    let lastRenderTs = performance.now() - minIntervalMs;

    const step = (now: number) => {
      if (cancelled) return;
      if (now - lastRenderTs >= minIntervalMs - 0.5) {
        lastRenderTs = now;
        invalidate();
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [fpsLimit, isHidden, invalidate]);

  return null;
}

export interface GameBoardCanvasProps {
  readonly soloState: SoloMatchState;
  readonly match: PlayableMatchState;
  readonly floorRenderMode: FloorRenderMode;
  readonly floorManifest: GameTableState["floorManifest"];
  readonly shadowsEnabled: boolean;
  readonly graphicsQuality: GraphicsQuality;
  readonly fpsLimit?: FpsLimitSetting;
  readonly maxDpr?: MaxDprSetting;
  readonly adaptiveDpr?: boolean;
  readonly enableBloom?: boolean;
  readonly enableAO?: boolean;
  readonly enableFilmGrain?: boolean;
  readonly antialiasSetting?: AntialiasSetting;
  readonly cameraControllerRef: GameTableState["cameraControllerRef"];
  readonly interactionMode: InteractionMode;
  readonly hasBlockingDialog: boolean;
  readonly activePresentationItem: GameTableViewModels["activePresentationItem"];
  readonly isSceneReady: boolean;
  readonly canvasCursor: string;
  readonly boardTiles: GameTableViewModels["boardTiles"];
  readonly floorPlan: GameTableViewModels["floorPlan"];
  readonly boardBounds: GameTableViewModels["boardBounds"];
  readonly cameraBoardBounds: GameTableViewModels["cameraBoardBounds"];
  readonly zoneBoundsById: GameTableViewModels["zoneBoundsById"];
  readonly cues: GameTableViewModels["cues"];
  readonly finish: GameTableViewModels["finish"];
  readonly activeCharacterId: string;
  readonly activeCharacterActions: number;
  readonly canOpenDoor: boolean;
  readonly activeZoneId: ZoneId | null;
  readonly activeHeroPosition: GameTableViewModels["activeHeroPosition"];
  readonly boardView: GameTableViewModels["boardView"];
  readonly interactableEnemyIdSet: GameTableViewModels["interactableEnemyIdSet"];
  readonly targetedEnemyIds: GameTableViewModels["targetedEnemyIds"];
  readonly rangeZoneIds: GameTableViewModels["rangeZoneIds"];
  readonly movementCosts: GameTableViewModels["movementCosts"];
  readonly survivorEntries: GameTableViewModels["survivorEntries"];
  readonly matchSeed: GameTableViewModels["matchSeed"];
  readonly enemyInstances: GameTableViewModels["enemyInstances"];
  readonly contestedZoneIds: GameTableViewModels["contestedZoneIds"];
  readonly survivorOccupiedSlotsByZone: GameTableViewModels["survivorOccupiedSlotsByZone"];
  readonly pathPreview: GameTableViewModels["pathPreview"];
  readonly reducedMotion: boolean;
  readonly darkTiles: GameTableViewModels["darkTiles"];
  readonly darkZones: GameTableViewModels["darkZones"];
  readonly noiseEntries: GameTableViewModels["noiseEntries"];
  readonly navigationThemeOverrides: GameTableViewModels["navigationThemeOverrides"];
  readonly doorPlacements: GameTableViewModels["doorPlacements"];
  readonly effectiveExitZoneId: ZoneId | null;
  readonly activeHoveredEnemyId: string | null;
  readonly hoveredZoneId: ZoneId | null;
  readonly setIsDraggingBoard: Dispatch<SetStateAction<boolean>>;
  readonly setIsSceneReady: Dispatch<SetStateAction<boolean>>;
  readonly setHoveredZoneId: Dispatch<SetStateAction<ZoneId | null>>;
  readonly onSelectZone: (zoneId: ZoneId) => void;
  readonly onRequestMove: (zoneId: ZoneId) => void;
  readonly onRequestOpenDoor: (doorId: DoorId) => void;
  readonly onSelectSurvivor: (entityId: string, zoneId: ZoneId) => void;
  readonly onHoverEnemy: (intent: EnemyHoverIntent | null) => void;
  readonly onSelectEnemy: (intent: EnemySelectIntent) => void;
  readonly onSelectObjectiveToken: (tokenId: string, tokenZoneId: ZoneId) => void;
  readonly onSelectVaultDoor: (
    doorId: DoorId,
    entryZoneId: ZoneId,
    vaultZoneId: ZoneId,
    isOpen: boolean,
  ) => void;
  readonly onPickupVaultArtifact: (vaultId: string) => void;
  readonly onSelectExitZone: (exitZoneId: ZoneId) => void;
}

export const GameBoardCanvas = memo(function GameBoardCanvas({
  soloState,
  match,
  floorRenderMode,
  floorManifest,
  shadowsEnabled,
  graphicsQuality,
  fpsLimit = "auto",
  maxDpr = "auto",
  adaptiveDpr = true,
  enableBloom = true,
  enableAO = true,
  enableFilmGrain = true,
  antialiasSetting = "auto",
  cameraControllerRef,
  interactionMode,
  hasBlockingDialog,
  activePresentationItem,
  isSceneReady,
  canvasCursor,
  boardTiles,
  floorPlan,
  boardBounds,
  cameraBoardBounds,
  zoneBoundsById,
  cues,
  finish,
  activeCharacterId,
  activeCharacterActions,
  canOpenDoor,
  activeZoneId,
  activeHeroPosition,
  boardView,
  interactableEnemyIdSet,
  targetedEnemyIds,
  rangeZoneIds,
  movementCosts,
  survivorEntries,
  matchSeed,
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
  effectiveExitZoneId,
  activeHoveredEnemyId,
  hoveredZoneId,
  setIsDraggingBoard,
  setIsSceneReady,
  setHoveredZoneId,
  onSelectZone,
  onRequestMove,
  onRequestOpenDoor,
  onSelectSurvivor,
  onHoverEnemy,
  onSelectEnemy,
  onSelectObjectiveToken,
  onSelectVaultDoor,
  onPickupVaultArtifact,
  onSelectExitZone,
}: GameBoardCanvasProps) {
  const isHidden = useDocumentHidden();
  const [isCanvasCreated, setIsCanvasCreated] = useState(false);
  const [isPreloadDone, setIsPreloadDone] = useState(false);
  const [isWarmupDone, setIsWarmupDone] = useState(false);
  const [postReadyStage, setPostReadyStage] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [preloadProgress, setPreloadProgress] = useState(5);
  const handleWarmupComplete = useCallback(() => {
    setIsWarmupDone(true);
  }, []);

  const survivorAssetInputs = useMemo(() => {
    const activeEntry = survivorEntries.find((entry) => entry.state.isActiveTurn);
    const priorityEntries = activeEntry ? [activeEntry] : survivorEntries.slice(0, 1);
    return priorityEntries.map((entry) => ({
      modelUrl: entry.model.modelUrl,
    }));
  }, [survivorEntries]);

  useEffect(() => {
    let cancelled = false;
    void preloadBoardSceneAssets({
      survivors: survivorAssetInputs,
      includeEnemies: false,
      includeVaults: false,
      isCancelled: () => cancelled,
      onProgress: ({ percent }) => {
        if (!cancelled) {
          setPreloadProgress(percent);
        }
      },
    }).then(() => {
      if (!cancelled) {
        setIsPreloadDone(true);
      }
      return true;
    });
    return () => {
      cancelled = true;
    };
  }, [survivorAssetInputs]);

  useEffect(() => {
    if (!isCanvasCreated || !isPreloadDone || !isWarmupDone) return () => {};
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    // Aguarda 2 frames reais após o warmup para garantir que o 1º frame com
    // suspendRendering=false já compilou e pintou antes de liberar a 1ª ação.
    raf1 = window.requestAnimationFrame(() => {
      if (cancelled) return;
      raf2 = window.requestAnimationFrame(() => {
        if (!cancelled) {
          setIsSceneReady(true);
        }
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [isCanvasCreated, isPreloadDone, isWarmupDone, setIsSceneReady]);

  useEffect(() => {
    if (!isSceneReady || postReadyStage >= 5) return () => {};
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let timerId: number | null = null;
    const delay =
      postReadyStage === 0
        ? 220
        : postReadyStage === 1
          ? 220
          : postReadyStage === 2
            ? 240
            : postReadyStage === 3
              ? 300
              : 900;
    const nextStage = (prev: 0 | 1 | 2 | 3 | 4 | 5): 0 | 1 | 2 | 3 | 4 | 5 => {
      if (prev === 0) return 1;
      if (prev === 1) return 2;
      if (prev === 2) return 3;
      if (prev === 3) return 4;
      return 5;
    };
    raf1 = window.requestAnimationFrame(() => {
      if (cancelled) return;
      raf2 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        timerId = window.setTimeout(() => {
          if (!cancelled) {
            setPostReadyStage(nextStage);
          }
        }, delay);
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, [isSceneReady, postReadyStage]);

  useEffect(() => {
    if (postReadyStage < 5) return () => {};
    return schedulePostReadyPrewarm();
  }, [postReadyStage]);

  const dpr = useMemo<[number, number]>(
    () => resolveEffectiveDprRange(graphicsQuality, maxDpr),
    [graphicsQuality, maxDpr],
  );

  const effectiveAntialias = resolveEffectiveAntialias(graphicsQuality, antialiasSetting);

  const createGl = useCallback(
    (defaultProps: { readonly canvas: HTMLCanvasElement | EventTarget }) =>
      createVigiliaWebGpuRenderer({
        canvas: resolveR3fCanvas(defaultProps.canvas),
        antialias: effectiveAntialias,
        shadows: shadowsEnabled,
        toneMapping: THREE.AgXToneMapping,
        toneMappingExposure: 1.16,
      }),
    [effectiveAntialias, shadowsEnabled],
  );

  const objectiveTokenEntries = useMemo(() => {
    const items: {
      readonly id: string;
      readonly zoneId: ZoneId;
      readonly bounds: GameTableViewModels["zoneBoundsById"][string];
      readonly isHeroHere: boolean;
      readonly displayColor: "red" | "blue" | "green";
      readonly isBlackBook: boolean;
      readonly tokenLabel: string;
    }[] = [];
    for (const token of Object.values(match.mission.objectiveTokens ?? {})) {
      if (token.taken || !Object.hasOwn(zoneBoundsById, token.zoneId)) continue;
      const bounds = zoneBoundsById[token.zoneId];
      const isBlackBook = token.id === "q2-black-book";
      const displayColor: "red" | "blue" | "green" = token.revealed
        ? token.color === "blue" || token.color === "green"
          ? token.color
          : "red"
        : "red";
      const isHeroHere = activeZoneId === token.zoneId;
      const colorSuffix = token.revealed
        ? token.color === "blue"
          ? " Azul"
          : token.color === "green"
            ? " Verde"
            : " Vermelho"
        : "";
      const baseLabel = isBlackBook ? "O Livro Negro (+5 XP)" : `Objetivo${colorSuffix} (+5 XP)`;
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
      items.push({
        id: token.id,
        zoneId: token.zoneId,
        bounds,
        isHeroHere,
        displayColor,
        isBlackBook,
        tokenLabel,
      });
    }
    return items;
  }, [
    match.mission.objectiveTokens,
    match.mission.status,
    zoneBoundsById,
    activeZoneId,
    interactionMode,
    soloState,
    activeCharacterId,
  ]);

  const handleCreated = useCallback(
    (state: { readonly gl: THREE.WebGLRenderer; readonly scene: THREE.Scene }) => {
      registerWebGlRendererForPerf(state.gl, state.scene);
      setIsCanvasCreated(true);
    },
    [],
  );

  const outskirtsExclusionZones = useMemo<readonly OutskirtsExclusionZone[]>(() => {
    const zones: OutskirtsExclusionZone[] = [];
    for (const vault of match.missionDefinition.vaults ?? []) {
      if (!Object.hasOwn(zoneBoundsById, vault.zoneId)) continue;
      const vb = zoneBoundsById[vault.zoneId];
      zones.push(computeVaultChamberExclusionZone(vault.id, vb));
    }
    return zones;
  }, [match.missionDefinition.vaults, zoneBoundsById]);

  const doorInstancedItems = useMemo<readonly DoorInstancedItem[]>(
    () =>
      doorPlacements.map((door) => ({
        doorId: door.doorId,
        state: door.state,
        color: door.color,
        fromZone: door.fromZone,
        toZone: door.toZone,
        placementOverride: door.placement,
        highlighted:
          door.state === "closed" &&
          activeZoneId !== null &&
          (door.fromZoneId === activeZoneId || door.toZoneId === activeZoneId),
      })),
    [doorPlacements, activeZoneId],
  );

  const handleOpenDoorIntent = useCallback(
    (intent: { readonly doorId: DoorId }) => {
      onRequestOpenDoor(intent.doorId);
    },
    [onRequestOpenDoor],
  );

  const handlePointerDown = useCallback(() => {
    setIsDraggingBoard(true);
  }, [setIsDraggingBoard]);

  const handlePointerEnd = useCallback(() => {
    setIsDraggingBoard(false);
  }, [setIsDraggingBoard]);

  return (
    <div
      className={styles.canvasHost}
      data-cursor={canvasCursor}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerLeave={handlePointerEnd}
    >
      <CameraProvider>
        <Canvas
          frameloop={isHidden ? "never" : fpsLimit === "auto" ? "always" : "demand"}
          orthographic
          shadows={shadowsEnabled}
          dpr={dpr}
          gl={createGl}
          camera={CAMERA_SETTINGS}
          onCreated={handleCreated}
        >
          <FrameRatePacer fpsLimit={fpsLimit} isHidden={isHidden} />
          <RenderCounterProbe id="GameBoardCanvasTree" />
          <color attach="background" args={BACKGROUND_ARGS} />
          <SceneEnvironmentAndPost
            quality={graphicsQuality}
            enableBloom={enableBloom}
            enableAO={enableAO}
            enableFilmGrain={enableFilmGrain}
            adaptiveDpr={adaptiveDpr}
            maxDprCap={dpr[1]}
            suspendRendering={!isPreloadDone}
          />
          <CameraController
            boardBounds={cameraBoardBounds}
            controllerRef={cameraControllerRef}
            config={GAME_TABLE_CAMERA_CONFIG}
          />
          <ActiveTurnCameraFocus
            controllerRef={cameraControllerRef}
            turnKey={buildActiveTurnFocusKey({
              matchId: match.matchId,
              round: match.round,
              activePlayerId: match.activePlayerId,
              activeZoneId,
            })}
            position={activeHeroPosition}
            reducedMotion={reducedMotion}
            enabled={match.mission.status === "in_progress" && !hasBlockingDialog}
          />
          <PresentationCameraFocus
            controllerRef={cameraControllerRef}
            activeItem={activePresentationItem}
            zoneBoundsById={zoneBoundsById}
            returnPosition={activeHeroPosition}
            reducedMotion={reducedMotion}
          />
          <Atmosphere
            bounds={boardBounds}
            exclusionZones={outskirtsExclusionZones}
            isSceneReady={postReadyStage >= 4}
          />
          <BoardRenderer
            tiles={boardTiles}
            renderMode={floorRenderMode}
            floorPlan={floorPlan}
            floorManifest={floorManifest}
            lighting={BOARD_LIGHTING}
            showTableFrame={false}
            deferDecals={postReadyStage < 2}
          >
            {postReadyStage >= 4 ? (
              <Scenery tiles={boardTiles} tileSize={DEFAULT_TILE_SIZE} />
            ) : null}
            {postReadyStage >= 2 ? (
              <BoardDecalsLayer
                bounds={boardBounds}
                zoneBoundsById={zoneBoundsById}
                spawnZones={match.spawnZones}
                beaconZones={match.beaconZones}
                seed={matchSeed}
              />
            ) : null}
            <ActiveHeroLight position={activeHeroPosition} reducedMotion={reducedMotion} />
            <RoomShadows
              tiles={boardTiles}
              dark={darkTiles}
              darkZones={darkZones}
              tileSize={DEFAULT_TILE_SIZE}
            />
            <BoardShaderWarmup
              isPreloadDone={isPreloadDone}
              isSceneReady={postReadyStage >= 5}
              onWarmupComplete={handleWarmupComplete}
            />
            <EventEffectsLayer cues={cues} finish={finish} quality={graphicsQuality} />
            {postReadyStage >= 1 ? (
              <DoorGlowDecals
                doors={doorPlacements}
                tileSize={DEFAULT_TILE_SIZE}
                reducedMotion={reducedMotion}
              />
            ) : null}
            <NavigationLayer
              boardView={boardView}
              zoneBounds={zoneBoundsById}
              hoveredZoneId={
                activeHoveredEnemyId !== null && activeHoveredEnemyId !== "" ? null : hoveredZoneId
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
              onSelectZone={onSelectZone}
              onRequestMove={onRequestMove}
              onRequestOpenDoor={onRequestOpenDoor}
            />

            <SurvivorsLayer
              survivors={survivorEntries}
              zoneBoundsById={zoneBoundsById}
              contestedZoneIds={contestedZoneIds}
              reducedMotion={reducedMotion}
              deferSecondaryAssets={postReadyStage < 3}
              onSelect={onSelectSurvivor}
            />

            <EnemyHordeGroup
              enemies={enemyInstances}
              zoneBoundsById={zoneBoundsById}
              definitions={match.enemyDefinitions}
              occupiedSlotsByZone={survivorOccupiedSlotsByZone}
              interactableEnemyIds={interactableEnemyIdSet}
              hoveredEnemyId={activeHoveredEnemyId}
              targetedEnemyIds={targetedEnemyIds}
              onHoverEnemy={onHoverEnemy}
              onSelectEnemy={onSelectEnemy}
            />

            <DoorInstancedLayer
              doors={doorInstancedItems}
              tileSize={DEFAULT_TILE_SIZE}
              onOpenDoorIntent={handleOpenDoorIntent}
            />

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

            {objectiveTokenEntries.map((item) => (
              <ObjectiveBeacon3D
                key={`objective-token-${item.id}`}
                id={item.id}
                zone={item.bounds}
                status={item.isHeroHere ? "lit" : "unlit"}
                variant="beacon"
                objectiveColor={item.displayColor}
                objectiveKind={item.isBlackBook ? "black_book" : "token"}
                tileSize={DEFAULT_TILE_SIZE}
                label={item.tokenLabel}
                onSelect={() => {
                  onSelectObjectiveToken(item.id, item.zoneId);
                }}
              />
            ))}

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

            {(postReadyStage >= 1 ? (match.missionDefinition.vaults ?? []) : []).map((vault) => {
              if (!Object.hasOwn(zoneBoundsById, vault.zoneId)) return null;
              const vaultBounds = zoneBoundsById[vault.zoneId];
              const vaultState = match.mission.vaults?.[vault.id];
              const remainingArtifactsCount = vaultState?.remainingArtifacts.length ?? 0;
              const isAccessible = boardView.accessibleDestinationIds.includes(vault.zoneId);
              const isOccupiedByActiveHero = activeZoneId === vault.zoneId;
              return (
                <VaultChamber3D
                  key={`vault-chamber-${vault.id}`}
                  vaultId={vault.id}
                  color={vault.color}
                  bounds={vaultBounds}
                  isAccessible={isAccessible}
                  isOccupiedByActiveHero={isOccupiedByActiveHero}
                  remainingArtifactsCount={remainingArtifactsCount}
                  onPickupArtifact={onPickupVaultArtifact}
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
                const isHeroInVault = activeZoneId === vault.zoneId;
                const isLocked = isVaultDoorLocked({
                  doorState: door?.state,
                  doorId,
                  coloredDoors: match.missionDefinition.coloredDoors,
                  unlockedDoorIds: match.mission.unlockedDoorIds,
                });
                const labelOverride = buildVaultDoorLabel({
                  color: vault.color,
                  isOpen,
                  isHeroHere,
                  isHeroInVault,
                  isLocked,
                  canOpenDoor,
                  hasActionsRemaining: activeCharacterActions > 0,
                });
                return (
                  <BoardToken3D
                    key={`vault-${vault.id}-${entryZoneId}`}
                    id={`${vault.id}-${entryZoneId}`}
                    kind={kind}
                    zone={bounds}
                    slot="center"
                    showLabel={isHeroHere || isHeroInVault}
                    labelOverride={labelOverride}
                    onSelect={() => {
                      onSelectVaultDoor(doorId, entryZoneId, vault.zoneId, isOpen);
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
                    onSelectExitZone(effectiveExitZoneId);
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
          progress={preloadProgress}
        />
      ) : null}
    </div>
  );
});
