import { memo, useCallback, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { SkillId, SkillTierWithChoice } from "../../../../packages/engine/characters";
import type { ZoneId } from "../../../../packages/engine/navigation";
import type { PlayableMatchState, ScenarioNumber } from "../../../../packages/engine/scenarios";
import type { DebugStepSummary, SoloMatchState } from "../../../../packages/engine/singleplayer";
import { explainCommandRejection } from "../../../../packages/engine/view";
import styles from "../GameApp.module.css";
import { RenderCounterProbe } from "../perf/renderProfiler";
import { DiceTrayOverlay } from "../visual/effects";
import {
  getEnemyVisualSpec,
  type EnemyArchetype,
  type EnemyHoverIntent,
  type EnemySelectIntent,
} from "../visual/enemies";
import {
  ActionBar,
  CharacterSheetPanel,
  EventLogPanel,
  GameHudLayout,
  MissionStatusHud,
  ObjectiveTrackerHud,
  PartyTurnRail,
  PendingRulesModal,
  TradeModal,
  WoundAllocationModal,
  ZoneRosterPanel,
  type EquippedItemView,
  type HudActionIntent,
  type HudInventoryAction,
  type TradeConfirmPayload,
  type ZoneRosterEnemyGroup,
  type ZoneRosterHeroItem,
} from "../visual/hud";
import hudLayoutStyles from "../visual/hud/GameHudLayout.module.css";
import { Menu, Volume2 } from "../visual/icons";
import { SoloOutcomeModal } from "../visual/singleplayer";
import { DebugDirectorDrawer } from "../visual/studio/DebugDirectorDrawer";
import {
  RoundEventPresentation,
  type RoundPresentationItem,
} from "../visual/studio/RoundEventPresentation";
import type { InteractionMode } from "./helpers";
import { isSinglePlayerRoomCode } from "./stateHelpers";
import type { GameTableState } from "./useGameTableState";
import type { GameTableViewModels } from "./useGameTableViewModels";
import type { WoundAllocationZonePrompt } from "./woundAllocationHelpers";

export interface GameTableHudLayerProps {
  readonly soloState: SoloMatchState;
  readonly match: PlayableMatchState;
  readonly roomCode?: string | null;
  readonly audio: GameTableState["audio"];
  readonly interactionMode: InteractionMode;
  readonly activeSkillId: string | null;
  readonly zombiePhaseNotice: string | null;
  readonly rejectionNotice: { readonly id: number; readonly message: string } | null;
  readonly modeHint: string;
  readonly presentationQueue: readonly RoundPresentationItem[];
  readonly activeZoneId: ZoneId | null;
  readonly selectedZoneId: ZoneId | null;
  readonly selectedCharacterId: string;
  readonly activeCharacterId: string;
  readonly validAttackTargetSet: ReadonlySet<string>;
  readonly interactableEnemyIdSet: ReadonlySet<string>;
  readonly activeHoveredEnemyId: string | null;
  readonly targetedEnemyIds: readonly string[];
  readonly diceRoll: GameTableState["diceRoll"];
  readonly isTradeModalOpen: boolean;
  readonly pendingWoundAllocation: readonly WoundAllocationZonePrompt[] | null;
  readonly canCancelWoundAllocation: boolean;
  readonly logs: GameTableState["logs"];
  readonly debugDirectorEnabled: boolean;
  readonly missionStatusView: GameTableViewModels["missionStatusView"];
  readonly sheets: GameTableViewModels["sheets"];
  readonly selectedSheet: GameTableViewModels["selectedSheet"];
  readonly activeSheet: GameTableViewModels["activeSheet"];
  readonly tradeAllySheets: GameTableViewModels["tradeAllySheets"];
  readonly escapedCharacterIds: GameTableViewModels["escapedCharacterIds"];
  readonly activatableSkills: GameTableViewModels["activatableSkills"];
  readonly contextualInteraction: GameTableViewModels["contextualInteraction"];
  readonly activeWeaponInstanceId: GameTableViewModels["activeWeaponInstanceId"];
  readonly activeAttackMode: GameTableViewModels["activeAttackMode"];
  readonly isDualModeWeapon: GameTableViewModels["isDualModeWeapon"];
  readonly firstPlayerCharacterId: string | null;
  readonly pendingSkillChoiceCharacterIds: readonly string[];
  readonly hasFreeReload: boolean;
  readonly canThrowDragonBile: boolean;
  readonly canIgniteDragonFire: boolean;
  readonly canCastRepulse: boolean;
  readonly canCastHealing: boolean;
  readonly onSelectEnchantmentTargetSurvivor: (characterId: string) => void;
  readonly onSelectAttackWeapon: (instanceId: string) => void;
  readonly onCycleAttackMode: () => void;
  readonly onReloadWeapon: (weaponInstanceId?: string) => void;
  readonly onSwitchActiveSurvivor: (characterId: string) => void;
  readonly onResolveSearchLoot: (discardCardId: string) => void;
  readonly onChooseNecromancerSpawnRemoval: (tokenId: string) => void;
  readonly onChooseSkill: (
    characterId: string,
    tier: SkillTierWithChoice,
    skillId: SkillId,
  ) => void;
  readonly onConfirmWoundAllocation: (
    woundAllocation: Readonly<Record<ZoneId, readonly string[]>>,
  ) => void;
  readonly onCancelWoundAllocation: () => void;
  readonly onOpenSystemMenu?: () => void;
  readonly onRestartSolo?: () => void;
  readonly onBackToSoloSetup?: () => void;
  readonly onDebugScenarioChange?: (scenario: ScenarioNumber, presetState: SoloMatchState) => void;
  readonly setSelectedCharacterId: Dispatch<SetStateAction<string>>;
  readonly setSelectedZoneId: Dispatch<SetStateAction<ZoneId | null>>;
  readonly setDiceRoll: GameTableState["setDiceRoll"];
  readonly setIsTradeModalOpen: Dispatch<SetStateAction<boolean>>;
  readonly onAdvancePresentation: () => void;
  readonly onDismissAllPresentation: () => void;
  readonly onDebugApplyStep: (summary: DebugStepSummary, isPresetReload?: boolean) => void;
  readonly undoCount?: number;
  readonly redoCount?: number;
  readonly onUndo?: () => void;
  readonly onRedo?: () => void;
  readonly onActivateSkill: (skillId: string) => void;
  readonly onHudAction: (intent: HudActionIntent) => void;
  readonly onSelectItem: (characterId: string, item: EquippedItemView) => void;
  readonly onInventoryAction: (action: HudInventoryAction) => void;
  readonly onConfirmTrade: (payload: TradeConfirmPayload) => void;
  readonly onHoverEnemy: (intent: EnemyHoverIntent | null) => void;
  readonly onSelectEnemy: (intent: EnemySelectIntent) => void;
}

const PLURAL_BY_ARCHETYPE: Readonly<Record<EnemyArchetype, string>> = {
  walker: "Caminhantes",
  runner: "Corredores",
  fatty: "Balofos",
  necromancer: "Necromantes",
  abomination: "Abominações",
  generic: "Inimigos",
};

export const GameTableHudLayer = memo(function GameTableHudLayer({
  soloState,
  match,
  roomCode,
  audio,
  interactionMode,
  activeSkillId,
  zombiePhaseNotice,
  rejectionNotice,
  modeHint,
  presentationQueue,
  activeZoneId,
  selectedZoneId,
  selectedCharacterId,
  activeCharacterId,
  validAttackTargetSet,
  interactableEnemyIdSet,
  activeHoveredEnemyId,
  targetedEnemyIds,
  diceRoll,
  isTradeModalOpen,
  pendingWoundAllocation,
  canCancelWoundAllocation,
  logs,
  debugDirectorEnabled,
  missionStatusView,
  sheets,
  selectedSheet,
  activeSheet,
  tradeAllySheets,
  escapedCharacterIds,
  activatableSkills,
  contextualInteraction,
  activeWeaponInstanceId,
  activeAttackMode,
  isDualModeWeapon,
  firstPlayerCharacterId,
  pendingSkillChoiceCharacterIds,
  hasFreeReload,
  canThrowDragonBile,
  canIgniteDragonFire,
  canCastRepulse,
  canCastHealing,
  onSelectEnchantmentTargetSurvivor,
  onSelectAttackWeapon,
  onCycleAttackMode,
  onReloadWeapon,
  onSwitchActiveSurvivor,
  onResolveSearchLoot,
  onChooseNecromancerSpawnRemoval,
  onChooseSkill,
  onConfirmWoundAllocation,
  onCancelWoundAllocation,
  onOpenSystemMenu,
  onRestartSolo,
  onBackToSoloSetup,
  onDebugScenarioChange,
  setSelectedCharacterId,
  setSelectedZoneId,
  setDiceRoll,
  setIsTradeModalOpen,
  onAdvancePresentation,
  onDismissAllPresentation,
  onDebugApplyStep,
  undoCount = 0,
  redoCount = 0,
  onUndo,
  onRedo,
  onActivateSkill,
  onHudAction,
  onSelectItem,
  onInventoryAction,
  onConfirmTrade,
  onHoverEnemy,
  onSelectEnemy,
}: GameTableHudLayerProps) {
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isLogCollapsed, setIsLogCollapsed] = useState(true);

  const handleToggleSheet = useCallback(() => {
    setIsSheetOpen((prev) => !prev);
  }, []);

  const handleCloseDiceRoll = useCallback(() => {
    setDiceRoll(null);
  }, [setDiceRoll]);

  const handleCloseTradeModal = useCallback(() => {
    setIsTradeModalOpen(false);
  }, [setIsTradeModalOpen]);

  const actionBarSkills = useMemo(
    () =>
      activatableSkills.map((s) => ({
        skillId: s.skillId,
        name: s.name,
        shortLabel: s.shortLabel,
        description: s.description,
        apCost: s.apCost,
        enabled: s.enabled,
        disabledReason: s.disabledReason,
        isActive: interactionMode === "skill" && activeSkillId === s.skillId,
      })),
    [activatableSkills, interactionMode, activeSkillId],
  );

  const extraAvailability = useMemo(
    () => ({
      canInteract: contextualInteraction.enabled,
      interactLabel: contextualInteraction.label,
      interactShortLabel: contextualInteraction.shortLabel,
      interactDisabledReason: contextualInteraction.disabledReason,
    }),
    [contextualInteraction],
  );

  const survivorSummaries = useMemo(
    () =>
      match.participants.map((p) => {
        const c = match.characters[p.characterId];
        const def = match.characterDefinitions[p.characterId];
        return {
          characterId: p.characterId,
          name: def?.name ?? p.displayName,
          xp: c?.xp ?? 0,
          health: c?.health ?? 0,
          maxHealth: c?.maxHealth ?? 3,
        };
      }),
    [match.participants, match.characters, match.characterDefinitions],
  );

  const inspectedZoneId = selectedZoneId ?? activeZoneId;
  const isOwnInspectedZone = inspectedZoneId !== null && inspectedZoneId === activeZoneId;

  const zoneRosterEnemies = useMemo<readonly ZoneRosterEnemyGroup[]>(() => {
    if (inspectedZoneId === null) return [];
    const targetedSet = new Set(targetedEnemyIds);
    const byType = new Map<string, (typeof match.enemies)[number][]>();
    for (const enemy of match.enemies) {
      if (enemy.health <= 0 || enemy.zoneId !== inspectedZoneId) continue;
      const existing = byType.get(enemy.typeId);
      if (existing) existing.push(enemy);
      else byType.set(enemy.typeId, [enemy]);
    }
    const groups: ZoneRosterEnemyGroup[] = [];
    for (const [typeId, list] of byType.entries()) {
      const spec = getEnemyVisualSpec(typeId);
      const def = match.enemyDefinitions[typeId];
      const attackable = list.find((item) => validAttackTargetSet.has(item.id));
      const interactable = list.find((item) => interactableEnemyIdSet.has(item.id));
      const representative = attackable ?? interactable ?? list[0];
      const armor =
        def?.armor ?? (spec.archetype === "abomination" ? 3 : spec.archetype === "fatty" ? 2 : 1);
      groups.push({
        typeId,
        archetype: spec.archetype,
        label: def?.name ?? spec.label,
        pluralLabel: PLURAL_BY_ARCHETYPE[spec.archetype],
        count: list.length,
        color: spec.palette.baseRing,
        representativeEnemyId: representative.id,
        canAttackNow: attackable !== undefined,
        canChargeAttack:
          attackable === undefined && interactionMode === "move" && interactable !== undefined,
        minDamageRequired: armor,
        needsDragonBile: spec.archetype === "abomination",
        isHovered:
          activeHoveredEnemyId !== null && list.some((item) => item.id === activeHoveredEnemyId),
        isTargeted: list.some((item) => targetedSet.has(item.id)),
      });
    }
    groups.sort((a, b) => {
      const prioDiff =
        getEnemyVisualSpec(b.typeId).priority - getEnemyVisualSpec(a.typeId).priority;
      return prioDiff !== 0 ? prioDiff : a.typeId.localeCompare(b.typeId);
    });
    return groups;
  }, [
    inspectedZoneId,
    match.enemies,
    match.enemyDefinitions,
    validAttackTargetSet,
    interactableEnemyIdSet,
    interactionMode,
    activeHoveredEnemyId,
    targetedEnemyIds,
  ]);

  const zoneRosterHeroes = useMemo<readonly ZoneRosterHeroItem[]>(() => {
    if (inspectedZoneId === null) return [];
    const list: ZoneRosterHeroItem[] = [];
    for (const participant of match.participants) {
      if (!Object.hasOwn(match.characters, participant.characterId)) continue;
      const char = match.characters[participant.characterId];
      const charZone = match.navigation.entities[participant.characterId]?.zoneId ?? char.zoneId;
      if (charZone !== inspectedZoneId) continue;
      const def = match.characterDefinitions[participant.characterId];
      list.push({
        characterId: participant.characterId,
        name: def?.name ?? participant.displayName,
        isActive: participant.characterId === activeCharacterId,
        isAlive: char.health > 0,
        actionsRemaining: char.actionsRemaining,
      });
    }
    return list;
  }, [
    inspectedZoneId,
    match.participants,
    match.characters,
    match.navigation.entities,
    match.characterDefinitions,
    activeCharacterId,
  ]);

  const handleFocusOwnZone = useCallback(() => {
    if (activeZoneId !== null) {
      setSelectedZoneId(activeZoneId);
    }
  }, [activeZoneId, setSelectedZoneId]);

  const handleOpenZoneTrade = useCallback(() => {
    setIsTradeModalOpen(true);
  }, [setIsTradeModalOpen]);

  return (
    <>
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
            onSelectCharacter={
              interactionMode === "enchantment_target"
                ? onSelectEnchantmentTargetSurvivor
                : setSelectedCharacterId
            }
          />
        }
        leftSlot={
          <PartyTurnRail
            sheets={sheets}
            selectedCharacterId={selectedCharacterId}
            completedTurnPlayerIds={soloState.activatedPlayerIdsThisRound}
            escapedCharacterIds={escapedCharacterIds}
            firstPlayerCharacterId={firstPlayerCharacterId}
            invisibleSurvivorIds={soloState.invisibleSurvivorIds}
            speedBonusMovesByChar={soloState.speedBonusMovesByChar}
            pendingSkillChoiceCharacterIds={pendingSkillChoiceCharacterIds}
            onSelectCharacter={
              interactionMode === "enchantment_target"
                ? onSelectEnchantmentTargetSurvivor
                : setSelectedCharacterId
            }
            onSwitchActiveSurvivor={
              interactionMode === "enchantment_target"
                ? onSelectEnchantmentTargetSurvivor
                : isSinglePlayerRoomCode(roomCode)
                  ? onSwitchActiveSurvivor
                  : undefined
            }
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
                  interactionMode === "attack" || interactionMode === "dragon_fire"
                    ? "#ffdedb"
                    : interactionMode === "skill" ||
                        interactionMode === "dragon_bile" ||
                        interactionMode === "repulse_source" ||
                        interactionMode === "repulse_destination" ||
                        interactionMode === "enchantment_target"
                      ? "#fff1d6"
                      : "#f9ebd2",
                background:
                  interactionMode === "attack" || interactionMode === "dragon_fire"
                    ? "rgba(135, 24, 24, 0.92)"
                    : interactionMode === "repulse_source" ||
                        interactionMode === "repulse_destination" ||
                        interactionMode === "enchantment_target"
                      ? "rgba(76, 36, 130, 0.94)"
                      : interactionMode === "skill" || interactionMode === "dragon_bile"
                        ? "rgba(140, 62, 18, 0.94)"
                        : "rgba(24, 18, 13, 0.88)",
                border:
                  interactionMode === "attack" || interactionMode === "dragon_fire"
                    ? "1px solid #f06a5c"
                    : interactionMode === "repulse_source" ||
                        interactionMode === "repulse_destination" ||
                        interactionMode === "enchantment_target"
                      ? "1px solid #b88cff"
                      : interactionMode === "skill" || interactionMode === "dragon_bile"
                        ? "1px solid #f5a623"
                        : "1px solid rgba(244, 200, 98, 0.55)",
                boxShadow: "0 3px 10px rgba(0, 0, 0, 0.5)",
                pointerEvents: "auto",
              }}
            >
              {modeHint}
            </output>
            {soloState.dragonBileTokens.length > 0 ? (
              <div
                style={{
                  padding: "3px 10px",
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 700,
                  color: "#d8f5a2",
                  background: "rgba(36, 62, 22, 0.92)",
                  border: "1px solid rgba(148, 216, 45, 0.65)",
                  boxShadow: "0 2px 8px rgba(0, 0, 0, 0.45)",
                }}
              >
                {`Bílis de Dragão ativa: ${soloState.dragonBileTokens.map((t) => t.zoneId).join(", ")}`}
              </div>
            ) : null}
            {rejectionNotice !== null ? (
              <div
                key={rejectionNotice.id}
                role="alert"
                style={{
                  padding: "5px 14px",
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#ffe9d6",
                  background: "rgba(92, 26, 20, 0.95)",
                  border: "1px solid #e07a52",
                  boxShadow: "0 4px 14px rgba(0, 0, 0, 0.6)",
                  maxWidth: 520,
                  textAlign: "center",
                }}
              >
                {rejectionNotice.message}
              </div>
            ) : null}
            {presentationQueue.length === 0 &&
            zombiePhaseNotice !== null &&
            zombiePhaseNotice !== "" ? (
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
              onToggleSheet={handleToggleSheet}
            />
            {!isSheetOpen ? (
              <ZoneRosterPanel
                zoneId={inspectedZoneId}
                isOwnZone={isOwnInspectedZone}
                enemies={zoneRosterEnemies}
                heroes={zoneRosterHeroes}
                canTradeInZone={isOwnInspectedZone && tradeAllySheets.length > 0}
                onHoverEnemy={onHoverEnemy}
                onSelectEnemy={onSelectEnemy}
                onSelectHero={
                  interactionMode === "enchantment_target"
                    ? onSelectEnchantmentTargetSurvivor
                    : isSinglePlayerRoomCode(roomCode)
                      ? onSwitchActiveSurvivor
                      : setSelectedCharacterId
                }
                onOpenTrade={handleOpenZoneTrade}
                onFocusOwnZone={handleFocusOwnZone}
              />
            ) : (
              <CharacterSheetPanel
                sheets={sheets}
                selectedCharacterId={selectedCharacterId}
                onSelectCharacter={setSelectedCharacterId}
                onSelectItem={onSelectItem}
                isOpen={isSheetOpen}
                onToggleOpen={setIsSheetOpen}
                hideSwitcher
              />
            )}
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
            activatableSkills={actionBarSkills}
            onActivateSkill={onActivateSkill}
            activeWeaponInstanceId={activeWeaponInstanceId}
            activeAttackMode={activeAttackMode}
            isDualModeWeapon={isDualModeWeapon}
            onSelectAttackWeapon={onSelectAttackWeapon}
            onCycleAttackMode={onCycleAttackMode}
            onReloadWeapon={onReloadWeapon}
            onIntent={onHudAction}
            onSelectItem={onSelectItem}
            onInventoryAction={onInventoryAction}
            freeReorganizeAllowed={soloState.freeReorganizeAllowedForCharId === selectedCharacterId}
            castEnchantmentCopyIdsThisTurn={soloState.castEnchantmentCopyIdsThisTurn}
            unloadedWeaponIds={soloState.unloadedWeaponIds}
            hasFreeReload={hasFreeReload}
            canThrowDragonBile={canThrowDragonBile}
            canIgniteDragonFire={canIgniteDragonFire}
            canCastRepulse={canCastRepulse}
            canCastHealing={canCastHealing}
            extraAvailability={extraAvailability}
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
            onClose={handleCloseDiceRoll}
          />
        </div>
      ) : null}

      <TradeModal
        isOpen={
          isTradeModalOpen && tradeAllySheets.length > 0 && match.mission.status === "in_progress"
        }
        actorSheet={activeSheet}
        allySheets={tradeAllySheets}
        onConfirm={onConfirmTrade}
        onClose={handleCloseTradeModal}
      />

      {presentationQueue.length === 0 ? (
        <PendingRulesModal
          soloState={soloState}
          onResolveSearchLoot={onResolveSearchLoot}
          onChooseNecromancerSpawnRemoval={onChooseNecromancerSpawnRemoval}
          onChooseSkill={onChooseSkill}
        />
      ) : null}

      {presentationQueue.length === 0 && pendingWoundAllocation !== null ? (
        <WoundAllocationModal
          zones={pendingWoundAllocation}
          canCancelToTurn={canCancelWoundAllocation}
          onConfirm={onConfirmWoundAllocation}
          onCancel={onCancelWoundAllocation}
        />
      ) : null}

      {debugDirectorEnabled ? (
        <DebugDirectorDrawer
          soloState={soloState}
          selectedZoneId={selectedZoneId}
          onApplyStep={onDebugApplyStep}
          onScenarioChange={onDebugScenarioChange}
          undoCount={undoCount}
          redoCount={redoCount}
          onUndo={onUndo}
          onRedo={onRedo}
        />
      ) : null}

      {presentationQueue.length > 0 && diceRoll === null ? (
        <RoundEventPresentation
          queue={presentationQueue}
          onAdvance={onAdvancePresentation}
          onDismissAll={onDismissAllPresentation}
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
          survivorSummaries={survivorSummaries}
          backLabel={!isSinglePlayerRoomCode(roomCode) ? "Voltar ao Lobby" : "Alterar Setup Solo"}
          onRestart={onRestartSolo}
          onBackToSetup={onBackToSoloSetup}
        />
      ) : null}
    </>
  );
});
