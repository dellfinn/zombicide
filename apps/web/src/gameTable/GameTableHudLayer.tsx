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
  ActionBar,
  CharacterSheetPanel,
  EventLogPanel,
  GameHudLayout,
  MissionStatusHud,
  ObjectiveTrackerHud,
  PartyTurnRail,
  PendingRulesModal,
  TradeModal,
  type EquippedItemView,
  type HudActionIntent,
  type HudInventoryAction,
  type TradeConfirmPayload,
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
  readonly selectedZoneId: ZoneId | null;
  readonly selectedCharacterId: string;
  readonly diceRoll: GameTableState["diceRoll"];
  readonly isTradeModalOpen: boolean;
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
  readonly onOpenSystemMenu?: () => void;
  readonly onRestartSolo?: () => void;
  readonly onBackToSoloSetup?: () => void;
  readonly onDebugScenarioChange?: (scenario: ScenarioNumber, presetState: SoloMatchState) => void;
  readonly setSelectedCharacterId: Dispatch<SetStateAction<string>>;
  readonly setDiceRoll: GameTableState["setDiceRoll"];
  readonly setIsTradeModalOpen: Dispatch<SetStateAction<boolean>>;
  readonly onAdvancePresentation: () => void;
  readonly onDismissAllPresentation: () => void;
  readonly onDebugApplyStep: (summary: DebugStepSummary, isPresetReload?: boolean) => void;
  readonly onActivateSkill: (skillId: string) => void;
  readonly onHudAction: (intent: HudActionIntent) => void;
  readonly onSelectItem: (characterId: string, item: EquippedItemView) => void;
  readonly onInventoryAction: (action: HudInventoryAction) => void;
  readonly onConfirmTrade: (payload: TradeConfirmPayload) => void;
}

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
  selectedZoneId,
  selectedCharacterId,
  diceRoll,
  isTradeModalOpen,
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
  onSelectAttackWeapon,
  onCycleAttackMode,
  onReloadWeapon,
  onSwitchActiveSurvivor,
  onResolveSearchLoot,
  onChooseNecromancerSpawnRemoval,
  onChooseSkill,
  onOpenSystemMenu,
  onRestartSolo,
  onBackToSoloSetup,
  onDebugScenarioChange,
  setSelectedCharacterId,
  setDiceRoll,
  setIsTradeModalOpen,
  onAdvancePresentation,
  onDismissAllPresentation,
  onDebugApplyStep,
  onActivateSkill,
  onHudAction,
  onSelectItem,
  onInventoryAction,
  onConfirmTrade,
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
            onSelectCharacter={setSelectedCharacterId}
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
            onSelectCharacter={setSelectedCharacterId}
            onSwitchActiveSurvivor={
              isSinglePlayerRoomCode(roomCode) ? onSwitchActiveSurvivor : undefined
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
                    : interactionMode === "skill" || interactionMode === "dragon_bile"
                      ? "#fff1d6"
                      : "#f9ebd2",
                background:
                  interactionMode === "attack" || interactionMode === "dragon_fire"
                    ? "rgba(135, 24, 24, 0.92)"
                    : interactionMode === "skill" || interactionMode === "dragon_bile"
                      ? "rgba(140, 62, 18, 0.94)"
                      : "rgba(24, 18, 13, 0.88)",
                border:
                  interactionMode === "attack" || interactionMode === "dragon_fire"
                    ? "1px solid #f06a5c"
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
            {isSheetOpen ? (
              <CharacterSheetPanel
                sheets={sheets}
                selectedCharacterId={selectedCharacterId}
                onSelectCharacter={setSelectedCharacterId}
                onSelectItem={onSelectItem}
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

      <PendingRulesModal
        soloState={soloState}
        onResolveSearchLoot={onResolveSearchLoot}
        onChooseNecromancerSpawnRemoval={onChooseNecromancerSpawnRemoval}
        onChooseSkill={onChooseSkill}
      />

      {debugDirectorEnabled ? (
        <DebugDirectorDrawer
          soloState={soloState}
          selectedZoneId={selectedZoneId}
          onApplyStep={onDebugApplyStep}
          onScenarioChange={onDebugScenarioChange}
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
