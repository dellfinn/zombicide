import { useMemo, useState } from "react";
import type { ZoneId } from "../../../../../packages/engine/navigation";
import type { ScenarioNumber } from "../../../../../packages/engine/scenarios";
import {
  createDebugScenarioPreset,
  getDebugInvariants,
  type DebugScenarioPresetId,
  type DebugStepSummary,
  type SoloMatchState,
} from "../../../../../packages/engine/singleplayer";
import type { EnemyTypeId } from "../../../../../packages/engine/spawning";
import { sortZombieCards, sortZoneIds } from "./debugDirectorEquipment";
import type { CardCategoryFilter } from "./DebugDirectorTabs";

export type { EnemyTypeId, ScenarioNumber, ZoneId };
export type DrawerTab = "loop" | "deck" | "sandbox";

export interface SurvivorLocationInfo {
  readonly characterId: string;
  readonly name: string;
  readonly zoneId: ZoneId;
  readonly alive: boolean;
  readonly isActive: boolean;
}

export interface ZoneOptionInfo {
  readonly zoneId: ZoneId;
  readonly label: string;
}

function buildSurvivorLocations(match: SoloMatchState["match"]): readonly SurvivorLocationInfo[] {
  return match.participants
    .map((p) => {
      const ch = match.characters[p.characterId];
      const zoneId = match.navigation.entities[p.characterId]?.zoneId ?? ch?.zoneId ?? "";
      const name = match.characterDefinitions[p.characterId]?.name ?? p.displayName;
      return {
        characterId: p.characterId,
        name,
        zoneId,
        alive: (ch?.health ?? 0) > 0,
        isActive: p.playerId === match.activePlayerId,
      };
    })
    .filter((s) => s.zoneId !== "");
}

function buildZoneOptions(
  allZoneIds: readonly string[],
  match: SoloMatchState["match"],
  survivorLocations: readonly SurvivorLocationInfo[],
): readonly ZoneOptionInfo[] {
  const spawnSet = new Set(match.spawnZones);
  return allZoneIds.map((zoneId) => {
    const heroesHere = survivorLocations
      .filter((s) => s.alive && s.zoneId === zoneId)
      .map((s) => s.name);
    const enemiesHere = match.enemies.filter((e) => e.health > 0 && e.zoneId === zoneId).length;
    const tags: string[] = [];
    if (heroesHere.length > 0) tags.push(`Heróis: ${heroesHere.join(", ")}`);
    if (spawnSet.has(zoneId)) tags.push("Spawn");
    if (enemiesHere > 0) tags.push(`${enemiesHere} zumbi(s)`);
    return { zoneId, label: tags.length > 0 ? `${zoneId} · ${tags.join(" · ")}` : zoneId };
  });
}

function resolveTargetZoneId(
  soloState: SoloMatchState,
  selectedZoneId: ZoneId | null,
  manualZoneOverride: { readonly baseSelected: ZoneId | null; readonly zoneId: ZoneId | null },
  activeSurvivorZoneId: ZoneId | null,
  allZoneIds: readonly string[],
): ZoneId {
  const { match } = soloState;
  const manualZoneId =
    manualZoneOverride.baseSelected === selectedZoneId ? manualZoneOverride.zoneId : null;
  const hasManual =
    manualZoneId !== null && match.navigation.graph.zones[manualZoneId] !== undefined;
  const hasSelected =
    selectedZoneId !== null && match.navigation.graph.zones[selectedZoneId] !== undefined;
  return (
    (hasManual ? manualZoneId : null) ??
    (hasSelected ? selectedZoneId : null) ??
    activeSurvivorZoneId ??
    soloState.spawnTokens.find((t) => t.active)?.zoneId ??
    match.spawnZones[0] ??
    allZoneIds[0] ??
    ""
  );
}

function resolveActiveContext(match: SoloMatchState["match"], arsenalCharacterId: string) {
  const activeParticipant =
    match.participants.find((p) => p.playerId === match.activePlayerId) ??
    match.participants[0] ??
    null;
  const effectiveArsenalCharacterId = match.participants.some(
    (p) => p.characterId === arsenalCharacterId,
  )
    ? arsenalCharacterId
    : (activeParticipant?.characterId ?? match.participants[0]?.characterId ?? "");
  const activeSurvivorZoneId: ZoneId | null =
    activeParticipant !== null
      ? (match.navigation.entities[activeParticipant.characterId]?.zoneId ??
        match.characters[activeParticipant.characterId]?.zoneId ??
        null)
      : null;
  return { effectiveArsenalCharacterId, activeSurvivorZoneId };
}

export function useDebugDirectorDerived(
  soloState: SoloMatchState,
  selectedZoneId: ZoneId | null,
  manualZoneOverride: { readonly baseSelected: ZoneId | null; readonly zoneId: ZoneId | null },
  arsenalCharacterId: string,
) {
  const { match } = soloState;
  const allZoneIds = useMemo(
    () => sortZoneIds(Object.keys(match.navigation.graph.zones)),
    [match.navigation.graph.zones],
  );
  const { effectiveArsenalCharacterId, activeSurvivorZoneId } = resolveActiveContext(
    match,
    arsenalCharacterId,
  );
  const survivorLocations = useMemo(() => buildSurvivorLocations(match), [match]);
  const zoneOptions = useMemo(
    () => buildZoneOptions(allZoneIds, match, survivorLocations),
    [allZoneIds, match, survivorLocations],
  );
  const targetZoneId = resolveTargetZoneId(
    soloState,
    selectedZoneId,
    manualZoneOverride,
    activeSurvivorZoneId,
    allZoneIds,
  );
  const enemiesInTargetZone = useMemo(
    () => match.enemies.filter((e) => e.health > 0 && e.zoneId === targetZoneId).length,
    [match.enemies, targetZoneId],
  );
  const allZombieCards = useMemo(
    () => sortZombieCards(Object.values(soloState.zombieDeck.cardsById)),
    [soloState.zombieDeck.cardsById],
  );

  return {
    effectiveArsenalCharacterId,
    activeSurvivorZoneId,
    survivorLocations,
    zoneOptions,
    targetZoneId,
    enemiesInTargetZone,
    allZombieCards,
  };
}

function useDebugDirectorUiState(soloState: SoloMatchState, selectedZoneId: ZoneId | null) {
  const [isOpen, setIsOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<DrawerTab>("loop");
  const [activePreset, setActivePreset] = useState<DebugScenarioPresetId>("standard");
  const [cardFilter, setCardFilter] = useState<CardCategoryFilter>("all");
  const [selectedCardId, setSelectedCardId] = useState<string>("Z47");
  const [spawnEnemyType, setSpawnEnemyType] = useState<EnemyTypeId>("walker");
  const [spawnCount, setSpawnCount] = useState<number>(1);
  const [manualZoneOverride, setManualZoneOverride] = useState<{
    readonly baseSelected: ZoneId | null;
    readonly zoneId: ZoneId | null;
  }>({ baseSelected: selectedZoneId, zoneId: null });
  const [arsenalCharacterId, setArsenalCharacterId] = useState<string>(
    () => soloState.match.participants[0]?.characterId ?? "",
  );
  const [arsenalRightHand, setArsenalRightHand] = useState<string>("espada");
  const [arsenalLeftHand, setArsenalLeftHand] = useState<string>("");
  const [lastFeedback, setLastFeedback] = useState<string>(
    "Clique em qualquer preset ou botão abaixo para ver a ação acontecer no tabuleiro 3D.",
  );

  return {
    isOpen,
    setIsOpen,
    activeTab,
    setActiveTab,
    activePreset,
    setActivePreset,
    cardFilter,
    setCardFilter,
    selectedCardId,
    setSelectedCardId,
    spawnEnemyType,
    setSpawnEnemyType,
    spawnCount,
    setSpawnCount,
    manualZoneOverride,
    setManualZoneOverride,
    arsenalCharacterId,
    setArsenalCharacterId,
    arsenalRightHand,
    setArsenalRightHand,
    arsenalLeftHand,
    setArsenalLeftHand,
    lastFeedback,
    setLastFeedback,
  };
}

interface ControllerParams {
  readonly soloState: SoloMatchState;
  readonly selectedZoneId: ZoneId | null;
  readonly onApplyStep: (summary: DebugStepSummary, isPresetReload?: boolean) => void;
  readonly onScenarioChange?: (scenario: ScenarioNumber, presetState: SoloMatchState) => void;
}

function buildDirectorHandlers(
  params: ControllerParams,
  ui: ReturnType<typeof useDebugDirectorUiState>,
) {
  const { soloState, selectedZoneId, onApplyStep, onScenarioChange } = params;
  const applyAndNotify = (summary: DebugStepSummary, isPresetReload = false) => {
    ui.setLastFeedback(summary.message);
    onApplyStep(summary, isPresetReload);
  };
  const setManualZone = (zoneId: ZoneId | null) => {
    ui.setManualZoneOverride({ baseSelected: selectedZoneId, zoneId });
  };
  const handleSelectPreset = (
    presetId: DebugScenarioPresetId,
    scenarioOverride?: ScenarioNumber,
  ) => {
    ui.setActivePreset(presetId);
    setManualZone(null);
    const res = createDebugScenarioPreset(presetId, {
      scenarioId: scenarioOverride ?? soloState.match.scenarioNumber,
      difficulty: soloState.difficulty,
      seed: soloState.match.seed,
    });
    ui.setLastFeedback(res.message);
    if (
      scenarioOverride !== undefined &&
      scenarioOverride !== soloState.match.scenarioNumber &&
      onScenarioChange !== undefined
    ) {
      onScenarioChange(scenarioOverride, res.state);
      return;
    }
    onApplyStep(res, true);
  };
  return { applyAndNotify, setManualZone, handleSelectPreset };
}

export function useDebugDirectorController(params: ControllerParams) {
  const { soloState, selectedZoneId } = params;
  const ui = useDebugDirectorUiState(soloState, selectedZoneId);
  const invariants = useMemo(() => getDebugInvariants(soloState), [soloState]);
  const derived = useDebugDirectorDerived(
    soloState,
    selectedZoneId,
    ui.manualZoneOverride,
    ui.arsenalCharacterId,
  );
  const filteredCards = useMemo(
    () =>
      ui.cardFilter === "all"
        ? derived.allZombieCards
        : derived.allZombieCards.filter((c) => c.category === ui.cardFilter),
    [derived.allZombieCards, ui.cardFilter],
  );
  const handlers = buildDirectorHandlers(params, ui);
  return { ...ui, invariants, derived, filteredCards, ...handlers };
}
