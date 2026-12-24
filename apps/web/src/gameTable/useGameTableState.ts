import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SkillId } from "../../../../packages/engine/characters";
import type { ZoneId } from "../../../../packages/engine/navigation";
import {
  DEFAULT_CHARACTER_CATALOG,
  getScenarioSpec,
  type PlayableMatchState,
  type ScenarioNumber,
} from "../../../../packages/engine/scenarios";
import type { SoloMatchConfig, SoloMatchState } from "../../../../packages/engine/singleplayer";
import { createAudioRevisionGate } from "../audio/soloEvents";
import { useGameAudio } from "../audio/useGameAudio";
import type { GameSettings } from "../gameSettings";
import {
  DEFAULT_FLOOR_MANIFEST,
  FLOOR_MANIFEST_PATH,
  parseFloorManifest,
  type FloorTextureManifest,
} from "../visual/board";
import type { BoardCameraHandle } from "../visual/camera";
import type { HudLogEntry } from "../visual/hud";
import type { RoundPresentationItem } from "../visual/studio/RoundEventPresentation";
import type { EnchantmentTargetPendingState } from "./enchantmentHelpers";
import type { ActiveDiceRoll, InteractionMode } from "./helpers";
import type { RepulsePendingState } from "./repulseHelpers";
import type { WeaponPreferencesByCharacter } from "./weaponSelection";
import type { WoundAllocationZonePrompt } from "./woundAllocationHelpers";
import {
  computeAudioContextInputs,
  createInitialLogEntry,
  createNextLogEntry,
  isSinglePlayerRoomCode,
  resolveInitialSoloState,
} from "./stateHelpers";

export interface UseGameTableStateParams {
  readonly scenarioNumber: ScenarioNumber;
  readonly roomCode?: string | null;
  readonly playerNames?: readonly string[];
  readonly soloConfig?: SoloMatchConfig | null;
  readonly initialSoloState?: SoloMatchState | null;
  readonly initialMatch?: PlayableMatchState;
  readonly onSoloStateChange?: (state: SoloMatchState) => void;
  readonly settings: GameSettings;
}

export function useGameTableState({
  scenarioNumber,
  roomCode,
  playerNames,
  soloConfig,
  initialSoloState,
  initialMatch,
  onSoloStateChange,
  settings,
}: UseGameTableStateParams) {
  const isSinglePlayer = isSinglePlayerRoomCode(roomCode);

  const [soloState, setSoloState] = useState<SoloMatchState>(() =>
    resolveInitialSoloState({
      scenarioNumber,
      playerNames,
      soloConfig,
      initialSoloState,
      initialMatch,
    }),
  );

  const match = soloState.match;
  const audioInputs = useMemo(() => computeAudioContextInputs(match), [match]);
  const audio = useGameAudio(
    match.mission.status,
    audioInputs.livingEnemyCount,
    audioInputs.hasCriticalSurvivor,
    audioInputs.livingEnemyTypeIds,
  );
  const { changeVolume: changeAudioVolume, emit: rawEmitAudio } = audio;
  const audioEmitRef = useRef(rawEmitAudio);
  useEffect(() => {
    audioEmitRef.current = rawEmitAudio;
  }, [rawEmitAudio]);
  const emitAudio = useCallback<typeof rawEmitAudio>((event) => {
    audioEmitRef.current(event);
  }, []);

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
  const [repulsePending, setRepulsePending] = useState<RepulsePendingState | null>(null);
  const [enchantmentTargetPending, setEnchantmentTargetPending] =
    useState<EnchantmentTargetPendingState | null>(null);
  const [zombiePhaseNotice, setZombiePhaseNotice] = useState<string | null>(null);
  const [rejectionNotice, setRejectionNotice] = useState<{
    readonly id: number;
    readonly message: string;
  } | null>(null);
  const rejectionSeqRef = useRef(0);
  const [enemyMovements, setEnemyMovements] = useState<Readonly<Record<string, ZoneId>>>({});
  const [survivorMovePaths, setSurvivorMovePaths] = useState<
    Readonly<Record<string, readonly ZoneId[]>>
  >({});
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
  const [weaponPreferencesByChar, setWeaponPreferencesByChar] =
    useState<WeaponPreferencesByCharacter>({});
  const [isDraggingBoard, setIsDraggingBoard] = useState(false);
  const [isSceneReady, setIsSceneReady] = useState(false);
  const [diceRoll, setDiceRoll] = useState<ActiveDiceRoll | null>(null);
  const [isTradeModalOpen, setIsTradeModalOpen] = useState(false);
  const [pendingWoundAllocation, setPendingWoundAllocation] = useState<
    readonly WoundAllocationZonePrompt[] | null
  >(null);
  const [logs, setLogs] = useState<readonly HudLogEntry[]>(() => [
    createInitialLogEntry({ isSinglePlayer, soloState, effectiveScenarioNumber }),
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
        createNextLogEntry({
          prevLength: prev.length,
          category,
          message,
          actorName,
          rejectionCode,
          round: roundOverride ?? match.round,
        }),
      ]);
      if (category === "rejection") {
        rejectionSeqRef.current += 1;
        const formatted =
          actorName !== undefined && actorName !== "" ? `${actorName}: ${message}` : message;
        setRejectionNotice({ id: rejectionSeqRef.current, message: formatted });
      } else if (category === "action" || category === "combat" || category === "mission") {
        setRejectionNotice(null);
      }
    },
    [match.round],
  );

  // Limpa preferências de arma apenas ao iniciar uma nova partida
  const [prevMatchId, setPrevMatchId] = useState(match.matchId);
  if (prevMatchId !== match.matchId) {
    setPrevMatchId(match.matchId);
    setWeaponPreferencesByChar({});
  }

  // Volta à inspeção ao trocar de turno ativo (sem setState em effect),
  // preservando a arma ativa escolhida de cada sobrevivente entre turnos
  const turnResetKey = `${match.activePlayerId}:${match.round}`;
  const [prevTurnResetKey, setPrevTurnResetKey] = useState(turnResetKey);
  if (prevTurnResetKey !== turnResetKey) {
    setPrevTurnResetKey(turnResetKey);
    setInteractionMode("inspect");
    setActiveSkillId(null);
    setRepulsePending(null);
    setEnchantmentTargetPending(null);
    setTargetedEnemyId(null);
    setHoveredEnemyId(null);
    setIsTradeModalOpen(false);
    setPendingWoundAllocation(null);
    setRejectionNotice(null);
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setInteractionMode("inspect");
        setActiveSkillId(null);
        setRepulsePending(null);
        setEnchantmentTargetPending(null);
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

  // Limpa o aviso breve de rejeição automaticamente após 4s
  useEffect(() => {
    if (rejectionNotice === null)
      return () => {
        /* no-op */
      };
    const timer = window.setTimeout(() => {
      setRejectionNotice(null);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [rejectionNotice]);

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

  return {
    isSinglePlayer,
    soloState,
    setSoloState,
    match,
    effectiveScenarioNumber,
    scenarioSpec,
    audio,
    emitAudio,
    audioRevisionGate,
    cameraControllerRef,
    interactionMode,
    setInteractionMode,
    activeSkillId,
    setActiveSkillId,
    repulsePending,
    setRepulsePending,
    enchantmentTargetPending,
    setEnchantmentTargetPending,
    zombiePhaseNotice,
    setZombiePhaseNotice,
    rejectionNotice,
    setRejectionNotice,
    enemyMovements,
    setEnemyMovements,
    survivorMovePaths,
    setSurvivorMovePaths,
    movementSeq,
    setMovementSeq,
    presentationQueue,
    setPresentationQueue,
    handleAdvancePresentation,
    handleDismissAllPresentation,
    selectedZoneId,
    setSelectedZoneId,
    hoveredZoneId,
    setHoveredZoneId,
    hoveredEnemyId,
    setHoveredEnemyId,
    selectedCharacterId,
    setSelectedCharacterId,
    targetedEnemyId,
    setTargetedEnemyId,
    weaponPreferencesByChar,
    setWeaponPreferencesByChar,
    isDraggingBoard,
    setIsDraggingBoard,
    isSceneReady,
    setIsSceneReady,
    diceRoll,
    setDiceRoll,
    isTradeModalOpen,
    setIsTradeModalOpen,
    pendingWoundAllocation,
    setPendingWoundAllocation,
    logs,
    appendLog,
    floorManifest,
  };
}

export type GameTableState = ReturnType<typeof useGameTableState>;
