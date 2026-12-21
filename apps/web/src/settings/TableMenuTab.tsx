import { RotateCcw, ScrollText, Sparkles, User, Users } from "../visual/icons";
import type { ScenarioNumber } from "../../../../packages/engine/scenarios";
import { parseScenarioNumber } from "../navigation";
import styles from "../GameSettingsModal.module.css";
import type { ScenarioQuickOption } from "./types";

export interface TableMenuTabProps {
  readonly scenarios?: readonly ScenarioQuickOption[];
  readonly activeScenarioNumber?: ScenarioNumber;
  readonly isMultiplayerRoom: boolean;
  readonly onScenarioChange?: (scenario: ScenarioNumber) => void;
  readonly onRestartSolo?: () => void;
  readonly onGoSoloSetup?: () => void;
  readonly onGoMultiplayer?: () => void;
  readonly onGoGrimoire?: () => void;
  readonly onGoDebugStudio?: () => void;
  readonly onClose: () => void;
}

export function TableMenuTab({
  scenarios,
  activeScenarioNumber,
  isMultiplayerRoom,
  onScenarioChange,
  onRestartSolo,
  onGoSoloSetup,
  onGoMultiplayer,
  onGoGrimoire,
  onGoDebugStudio,
  onClose,
}: TableMenuTabProps) {
  return (
    <>
      {scenarios && onScenarioChange && activeScenarioNumber !== undefined ? (
        <div className={styles.sectionBox}>
          <h3 className={styles.sectionTitle}>Cenário Ativo</h3>
          <select
            id="menu-scenario-select"
            className={styles.selectControl}
            value={activeScenarioNumber}
            onChange={(e) => {
              const parsed = parseScenarioNumber(e.target.value);
              if (parsed !== null) {
                onScenarioChange(parsed);
              }
              onClose();
            }}
          >
            {scenarios.map((s) => (
              <option key={s.id} value={s.number}>
                Missão {s.number} · {s.name} ({s.tileCount} peças)
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className={styles.sectionBox}>
        <h3 className={styles.sectionTitle}>Navegação da Mesa</h3>
        <div className={styles.menuButtonsList}>
          {!isMultiplayerRoom && onRestartSolo ? (
            <button
              type="button"
              className={styles.menuRowBtn}
              onClick={() => {
                onRestartSolo();
                onClose();
              }}
            >
              <RotateCcw size={15} color="#f1cc83" aria-hidden="true" />
              Reiniciar Partida Solo
            </button>
          ) : null}

          {onGoSoloSetup ? (
            <button
              type="button"
              className={styles.menuRowBtn}
              onClick={() => {
                onClose();
                onGoSoloSetup();
              }}
            >
              <User size={15} color="#f1cc83" aria-hidden="true" />
              Configurar Nova Partida Solo
            </button>
          ) : null}

          {onGoMultiplayer ? (
            <button
              type="button"
              className={styles.menuRowBtn}
              onClick={() => {
                onClose();
                onGoMultiplayer();
              }}
            >
              <Users size={15} color="#f1cc83" aria-hidden="true" />
              Multiplayer / Sala Privada
            </button>
          ) : null}

          {onGoGrimoire ? (
            <button
              type="button"
              className={styles.menuRowBtn}
              onClick={() => {
                onClose();
                onGoGrimoire();
              }}
            >
              <ScrollText size={15} color="#f1cc83" aria-hidden="true" />
              Abrir Grimório e Acervo
            </button>
          ) : null}

          {onGoDebugStudio ? (
            <button
              type="button"
              className={styles.menuRowBtn}
              onClick={() => {
                onClose();
                onGoDebugStudio();
              }}
            >
              <Sparkles size={15} color="#f1cc83" aria-hidden="true" />
              Abrir Debug Studio 3D
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}
