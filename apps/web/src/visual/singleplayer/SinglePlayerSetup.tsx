import { useMemo, useState } from "react";
import { Play, RotateCcw, Trash2 } from "../icons";
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
  listScenarioSummaries,
  type ScenarioNumber,
} from "../../../../../packages/engine/scenarios";
import {
  SOLO_DIFFICULTY_META,
  type SoloDifficulty,
  type SoloMatchConfig,
} from "../../../../../packages/engine/singleplayer";
import { DEFAULT_CHARACTERS } from "../lobby/lobbyRules";
import {
  DifficultySelector,
  MissionSelector,
  OrnateButton,
  OrnatePanel,
  ScreenBackdrop,
  SurvivorSelectCard,
  screenKitStyles,
} from "../ui/screenKit";
import {
  SOLO_PARTY_PRESETS,
  toggleSoloCharacterSelection,
  type SavedSoloMatchSummary,
} from "./soloStorage";
import { useRenderCounter } from "../../perf/renderProfiler";
import styles from "./SinglePlayerSetup.module.css";

export interface SinglePlayerSetupProps {
  readonly initialScenarioNumber?: ScenarioNumber;
  readonly savedMatch?: SavedSoloMatchSummary | null;
  readonly onStartSolo: (config: SoloMatchConfig) => void;
  readonly onResumeSaved?: () => void;
  readonly onDiscardSaved?: () => void;
  readonly onOpenMultiplayer?: () => void;
  readonly onBackHome?: () => void;
}

function SavedSoloStrip({
  savedMatch,
  onResumeSaved,
  onDiscardSaved,
}: {
  readonly savedMatch: SavedSoloMatchSummary;
  readonly onResumeSaved: () => void;
  readonly onDiscardSaved?: () => void;
}) {
  return (
    <section className={styles.resumeStrip} aria-label="Partida solo salva">
      <div className={styles.resumeInfo}>
        <h2 className={styles.resumeTitle}>
          <RotateCcw size={15} color="#f5d484" aria-hidden="true" />
          Partida Solo em Andamento
        </h2>
        <p className={styles.resumeMeta}>
          {savedMatch.state.match.missionDefinition.name} · Rodada {savedMatch.state.match.round} ·{" "}
          {savedMatch.state.match.participants.length} sobrevivente(s) · Dificuldade{" "}
          {SOLO_DIFFICULTY_META[savedMatch.state.difficulty].label}
        </p>
      </div>
      <div className={styles.resumeActions}>
        <OrnateButton variant="cta" onClick={onResumeSaved}>
          <Play size={14} aria-hidden="true" />
          Continuar Partida
        </OrnateButton>
        {onDiscardSaved ? (
          <OrnateButton variant="danger" onClick={onDiscardSaved}>
            <Trash2 size={14} aria-hidden="true" />
            Descartar
          </OrnateButton>
        ) : null}
      </div>
    </section>
  );
}

function SurvivorSelectionPanel({
  selectedCharacterIds,
  roleByCharId,
  onSelectPreset,
  onToggleCharacter,
}: {
  readonly selectedCharacterIds: readonly string[];
  readonly roleByCharId: ReadonlyMap<string, string>;
  readonly onSelectPreset: (ids: readonly string[]) => void;
  readonly onToggleCharacter: (charId: string) => void;
}) {
  return (
    <OrnatePanel
      title={`Escolha seus Sobreviventes (${selectedCharacterIds.length}/6)`}
      ariaLabel="Escolher sobreviventes do esquadrão"
    >
      <fieldset
        className={styles.presetRow}
        aria-label="Formações rápidas"
        style={{ border: 0, margin: 0, padding: 0 }}
      >
        {SOLO_PARTY_PRESETS.map((preset) => {
          const isExactMatch =
            preset.characterIds.length === selectedCharacterIds.length &&
            preset.characterIds.every((id, i) => selectedCharacterIds[i] === id);
          return (
            <button
              key={preset.id}
              type="button"
              className={`${styles.presetButton} ${isExactMatch ? styles.presetButtonActive : ""}`}
              onClick={() => {
                onSelectPreset(preset.characterIds);
              }}
            >
              <span className={styles.presetButtonInner}>{preset.label}</span>
            </button>
          );
        })}
      </fieldset>

      <div className={styles.characterGrid}>
        {DEFAULT_CHARACTER_CATALOG.map((char, idx) => {
          const orderIdx = selectedCharacterIds.indexOf(char.id);
          const isSelected = orderIdx !== -1;
          const startingWeapons = char.startingItemIds
            .map((id) => DEFAULT_ITEM_DEFINITIONS[id]?.name ?? id)
            .join(", ");
          const blueSkill = char.skills.find((s) => s.unlockAt === "blue");

          return (
            <SurvivorSelectCard
              key={char.id}
              characterId={char.id}
              index={idx}
              name={char.name}
              role={roleByCharId.get(char.id) ?? "Sobrevivente"}
              startingWeapon={startingWeapons}
              blueSkill={blueSkill?.name}
              selected={isSelected}
              orderNumber={isSelected ? orderIdx + 1 : null}
              onClick={() => {
                onToggleCharacter(char.id);
              }}
            />
          );
        })}
      </div>
    </OrnatePanel>
  );
}

export function SinglePlayerSetup({
  initialScenarioNumber = 4,
  savedMatch = null,
  onStartSolo,
  onResumeSaved,
  onDiscardSaved,
  onOpenMultiplayer,
  onBackHome,
}: SinglePlayerSetupProps) {
  useRenderCounter("SinglePlayerSetup");
  const scenarios = useMemo(() => listScenarioSummaries(), []);
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<readonly string[]>([
    "clovis",
    "nelly",
    "baldric",
  ]);
  const [scenarioNumber, setScenarioNumber] = useState<ScenarioNumber>(initialScenarioNumber);
  const [difficulty, setDifficulty] = useState<SoloDifficulty>("normal");

  const roleByCharId = useMemo(() => new Map(DEFAULT_CHARACTERS.map((c) => [c.id, c.role])), []);
  const missionOptions = useMemo(
    () =>
      scenarios.map((s) => ({
        id: String(s.number),
        number: s.number,
        name: s.name,
        tileCount: s.tileCount,
        description: s.description,
      })),
    [scenarios],
  );
  const activeScenario = scenarios.find((s) => s.number === scenarioNumber) ?? scenarios[0];
  const activeDifficultyMeta = SOLO_DIFFICULTY_META[difficulty];
  const selectedNames = useMemo(
    () =>
      selectedCharacterIds
        .map((id) => DEFAULT_CHARACTER_CATALOG.find((c) => c.id === id)?.name ?? id)
        .join(", "),
    [selectedCharacterIds],
  );

  return (
    <ScreenBackdrop
      title="Campanha Solo Offline"
      eyebrow="Vigília de Cinzas"
      backLabel="Home"
      onBack={onBackHome}
      headerRight={
        onOpenMultiplayer ? (
          <OrnateButton variant="secondary" onClick={onOpenMultiplayer}>
            Multiplayer
          </OrnateButton>
        ) : null
      }
    >
      {savedMatch && onResumeSaved ? (
        <SavedSoloStrip
          savedMatch={savedMatch}
          onResumeSaved={onResumeSaved}
          onDiscardSaved={onDiscardSaved}
        />
      ) : null}

      <SurvivorSelectionPanel
        selectedCharacterIds={selectedCharacterIds}
        roleByCharId={roleByCharId}
        onSelectPreset={setSelectedCharacterIds}
        onToggleCharacter={(charId) => {
          setSelectedCharacterIds((prev) => toggleSoloCharacterSelection(prev, charId, 6));
        }}
      />

      <div className={styles.twoColGrid}>
        <OrnatePanel title="Cenário da Missão (0 a 10)" ariaLabel="Escolher cenário da missão">
          <MissionSelector
            options={missionOptions}
            selectedId={String(scenarioNumber)}
            onSelect={(opt) => {
              const matched = scenarios.find((s) => s.number === opt.number);
              if (matched) setScenarioNumber(matched.number);
            }}
          />
        </OrnatePanel>

        <OrnatePanel title="Dificuldade da Horda" ariaLabel="Escolher dificuldade">
          <DifficultySelector value={difficulty} onChange={setDifficulty} />
        </OrnatePanel>
      </div>

      <footer className={screenKitStyles.footerBar}>
        <p className={screenKitStyles.footerSummary}>
          Sobreviventes: <strong>{selectedNames}</strong> · Missão:{" "}
          <strong>
            {activeScenario.name} (Missão {activeScenario.number})
          </strong>{" "}
          · Dificuldade: <strong>{activeDifficultyMeta.label}</strong>
        </p>
        <div className={screenKitStyles.footerActions}>
          <OrnateButton
            variant="cta"
            onClick={() => {
              onStartSolo({
                scenarioId: scenarioNumber,
                characterIds: selectedCharacterIds,
                difficulty,
                seed: Date.now() % 1_000_000,
              });
            }}
          >
            Iniciar Partida Solo
          </OrnateButton>
        </div>
      </footer>
    </ScreenBackdrop>
  );
}
