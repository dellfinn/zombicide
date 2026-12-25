import { Play } from "../icons";
import {
  listScenarioSummaries,
  type ScenarioNumber,
} from "../../../../../packages/engine/scenarios";
import {
  DEBUG_SCENARIO_PRESETS,
  debugRunEndPhase,
  debugRunFullRoundEnd,
  debugRunSpawnStep,
  debugRunZombieAttackStep,
  debugRunZombieMoveStep,
  type DebugScenarioPresetId,
  type DebugStepSummary,
  type SoloMatchState,
} from "../../../../../packages/engine/singleplayer";
import { resolveScenarioNumber } from "./debugDirectorEquipment";
import { QuickSpawnerSection, type QuickSpawnerProps } from "./DebugDirectorSpawner";
import styles from "./DebugDirectorDrawer.module.css";

export { DeckTabPanel, type CardCategoryFilter } from "./DebugDirectorDeckTab";
export { SurvivorsSandboxSection } from "./DebugDirectorSurvivors";

function LoopScenarioSelector({
  scenarioNumber,
  activePreset,
  onSelectPreset,
}: {
  readonly scenarioNumber: ScenarioNumber;
  readonly activePreset: DebugScenarioPresetId;
  readonly onSelectPreset: (
    presetId: DebugScenarioPresetId,
    scenarioOverride?: ScenarioNumber,
  ) => void;
}) {
  const scenarios = listScenarioSummaries();
  return (
    <label className={styles.field}>
      Missão
      <select
        className={styles.select}
        value={scenarioNumber}
        onChange={(e) => {
          const parsed = resolveScenarioNumber(e.target.value);
          if (parsed !== null) onSelectPreset(activePreset, parsed);
        }}
      >
        {scenarios.map((sc) => (
          <option key={sc.number} value={sc.number}>
            Missão {sc.number} · {sc.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function LoopPresetsSection({
  scenarioNumber,
  activePreset,
  onSelectPreset,
}: {
  readonly scenarioNumber: ScenarioNumber;
  readonly activePreset: DebugScenarioPresetId;
  readonly onSelectPreset: (
    presetId: DebugScenarioPresetId,
    scenarioOverride?: ScenarioNumber,
  ) => void;
}) {
  return (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>Presets no Tabuleiro 3D</h3>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={() => {
            onSelectPreset(activePreset);
          }}
        >
          Resetar
        </button>
      </div>
      <LoopScenarioSelector
        scenarioNumber={scenarioNumber}
        activePreset={activePreset}
        onSelectPreset={onSelectPreset}
      />
      <div className={styles.presetGrid}>
        {DEBUG_SCENARIO_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`${styles.presetBtn} ${activePreset === preset.id ? styles.presetBtnActive : ""}`}
            onClick={() => {
              onSelectPreset(preset.id);
            }}
            title={preset.description}
          >
            <span className={styles.presetName}>{preset.label}</span>
            <span className={styles.presetTag}>{preset.focusTag}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function LoopPhaseButtons({
  soloState,
  onApply,
}: {
  readonly soloState: SoloMatchState;
  readonly onApply: (summary: DebugStepSummary) => void;
}) {
  const steps = [
    { label: "1. Atacar Zumbis (Só Dar Dano)", run: debugRunZombieAttackStep },
    { label: "2. Mover Zumbis (Só Andar)", run: debugRunZombieMoveStep },
    { label: "3. Comprar Cartas & Spawnar", run: debugRunSpawnStep },
    { label: "4. End Phase (Recarregar & Nova Rodada)", run: debugRunEndPhase },
  ];
  return (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>Simular Fim de Turno</h3>
        <span className={styles.miniBadge}>No Tabuleiro 3D</span>
      </div>
      <button
        type="button"
        className={styles.btnPrimary}
        onClick={() => {
          onApply(debugRunFullRoundEnd(soloState));
        }}
      >
        <Play size={12} aria-hidden="true" />
        Simular Fim de Rodada Completo
      </button>
      {steps.map((step) => (
        <button
          key={step.label}
          type="button"
          className={styles.btnStep}
          onClick={() => {
            onApply(step.run(soloState));
          }}
        >
          {step.label}
        </button>
      ))}
    </div>
  );
}

export function LoopTabPanel({
  soloState,
  activePreset,
  spawnerProps,
  onApply,
  onSelectPreset,
}: {
  readonly soloState: SoloMatchState;
  readonly activePreset: DebugScenarioPresetId;
  readonly spawnerProps: QuickSpawnerProps;
  readonly onApply: (summary: DebugStepSummary) => void;
  readonly onSelectPreset: (
    presetId: DebugScenarioPresetId,
    scenarioOverride?: ScenarioNumber,
  ) => void;
}) {
  return (
    <>
      <LoopPhaseButtons soloState={soloState} onApply={onApply} />
      <QuickSpawnerSection {...spawnerProps} showNoiseControls={false} />
      <LoopPresetsSection
        scenarioNumber={soloState.match.scenarioNumber}
        activePreset={activePreset}
        onSelectPreset={onSelectPreset}
      />
    </>
  );
}
