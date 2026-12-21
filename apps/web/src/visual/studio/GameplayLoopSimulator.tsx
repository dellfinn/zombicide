import { useCallback, useState } from "react";
import { GameTable3D } from "../../GameTable3D";
import type { ScenarioNumber } from "../../../../../packages/engine/scenarios";
import {
  createDebugScenarioPreset,
  type SoloMatchState,
} from "../../../../../packages/engine/singleplayer";
import styles from "./GameplayLoopSimulator.module.css";

/**
 * Simulador de Gameplay Loop rodando sobre o TABULEIRO 3D REAL (`GameTable3D`),
 * com o painel flutuante `DebugDirectorDrawer` e os overlays visuais reais de
 * Spawn, Double Spawn, Ativação Extra, Necromante e Rolagem de Armadura.
 */
export function GameplayLoopSimulator() {
  const [scenarioNumber, setScenarioNumber] = useState<ScenarioNumber>(4);
  const [initialSoloState, setInitialSoloState] = useState<SoloMatchState>(
    () => createDebugScenarioPreset("standard", { scenarioId: 4 }).state,
  );
  const [instanceKey, setInstanceKey] = useState(1);

  const handleDebugScenarioChange = useCallback(
    (nextScenario: ScenarioNumber, presetState: SoloMatchState) => {
      setScenarioNumber(nextScenario);
      setInitialSoloState(presetState);
      setInstanceKey((k) => k + 1);
    },
    [],
  );

  const handleRestart = useCallback(() => {
    setInitialSoloState(
      createDebugScenarioPreset("standard", { scenarioId: scenarioNumber }).state,
    );
    setInstanceKey((k) => k + 1);
  }, [scenarioNumber]);

  return (
    <div className={styles.simulatorStage} aria-label="Simulador de Gameplay Loop no Tabuleiro 3D">
      <GameTable3D
        key={instanceKey}
        scenarioNumber={scenarioNumber}
        initialSoloState={initialSoloState}
        debugDirectorEnabled
        onDebugScenarioChange={handleDebugScenarioChange}
        onRestartSolo={handleRestart}
        onBackToSoloSetup={handleRestart}
      />
    </div>
  );
}
