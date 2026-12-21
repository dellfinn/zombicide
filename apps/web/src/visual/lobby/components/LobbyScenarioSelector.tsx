import { memo, useMemo, useState } from "react";
import type { SoloDifficulty } from "../../../../../../packages/engine/singleplayer";
import { Map as MapIcon, Skull } from "../../icons";
import { DifficultySelector, MissionSelector, screenKitStyles } from "../../ui/screenKit";
import styles from "../LobbyView.module.css";
import type { ScenarioOption } from "../types";

export interface LobbyScenarioSelectorProps {
  readonly scenarios: readonly ScenarioOption[];
  readonly selectedScenarioId: string;
  readonly isHost: boolean;
  readonly started: boolean;
  readonly onSelectScenario: (scenarioId: string) => void;
}

export const LobbyScenarioSelector = memo(function LobbyScenarioSelector({
  scenarios,
  selectedScenarioId,
  isHost,
  started,
  onSelectScenario,
}: LobbyScenarioSelectorProps) {
  const [lobbyDifficulty, setLobbyDifficulty] = useState<SoloDifficulty>("normal");

  const missionOptions = useMemo(
    () =>
      scenarios.map((s) => ({
        id: s.id,
        number: s.index,
        name: s.name,
        tileCount: s.tileCount,
        description: s.summary,
      })),
    [scenarios],
  );

  return (
    <div className={styles.bottomConfigGrid}>
      <section className={screenKitStyles.panel} aria-label="Seleção de cenário">
        <div className={screenKitStyles.panelHeader}>
          <h2 className={screenKitStyles.panelTitle}>
            <MapIcon size={15} color="#f1cc83" aria-hidden="true" />
            Cenário da Missão (0 a 10)
          </h2>
          <span className={screenKitStyles.panelMeta}>
            {isHost ? "Controle do host" : "Definido pelo host"}
          </span>
        </div>

        <MissionSelector
          options={missionOptions}
          selectedId={selectedScenarioId}
          disabled={!isHost || started}
          onSelect={(opt) => {
            onSelectScenario(opt.id);
          }}
        />
      </section>

      <section className={screenKitStyles.panel} aria-label="Dificuldade da partida">
        <div className={screenKitStyles.panelHeader}>
          <h2 className={screenKitStyles.panelTitle}>
            <Skull size={15} color="#f1cc83" aria-hidden="true" />
            Dificuldade
          </h2>
          <span className={screenKitStyles.panelMeta}>
            {isHost ? "Ajuste do host" : "Visualização"}
          </span>
        </div>

        <DifficultySelector
          value={lobbyDifficulty}
          layout="horizontal"
          disabled={!isHost || started}
          onChange={setLobbyDifficulty}
        />
      </section>
    </div>
  );
});
