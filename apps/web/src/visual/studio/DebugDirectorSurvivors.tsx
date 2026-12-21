import {
  debugMoveSurvivor,
  debugSetSurvivorHealth,
  debugSetSurvivorXp,
  type DebugStepSummary,
  type SoloMatchState,
} from "../../../../../packages/engine/singleplayer";
import type { ZoneId } from "../../../../../packages/engine/navigation";
import { DANGER_LABELS_PT } from "./debugDirectorEquipment";
import styles from "./DebugDirectorDrawer.module.css";

const XP_LEVEL_SHORTCUTS: readonly (readonly [string, number])[] = [
  ["Azul", 0],
  ["Amarelo", 7],
  ["Laranja", 19],
  ["Vermelho", 43],
];

interface SurvivorCardProps {
  readonly soloState: SoloMatchState;
  readonly characterId: string;
  readonly displayName: string;
  readonly targetZoneId: ZoneId;
  readonly onApply: (summary: DebugStepSummary) => void;
}

function SurvivorHealthButtons({
  soloState,
  characterId,
  targetZoneId,
  onApply,
}: SurvivorCardProps) {
  const ch = soloState.match.characters[characterId];
  return (
    <>
      <button
        type="button"
        className={styles.pill}
        onClick={() => {
          onApply(debugSetSurvivorHealth(soloState, characterId, ch.health - 1));
        }}
      >
        -1 HP
      </button>
      <button
        type="button"
        className={`${styles.pill} ${styles.btnDanger}`}
        onClick={() => {
          onApply(debugSetSurvivorHealth(soloState, characterId, 0));
        }}
      >
        Matar
      </button>
      <button
        type="button"
        className={styles.pill}
        onClick={() => {
          onApply(debugSetSurvivorHealth(soloState, characterId, ch.health + 1));
        }}
      >
        +1 HP
      </button>
      <button
        type="button"
        className={styles.pill}
        onClick={() => {
          onApply(debugMoveSurvivor(soloState, characterId, targetZoneId));
        }}
      >
        → {targetZoneId}
      </button>
    </>
  );
}

function SurvivorSandboxCard(props: SurvivorCardProps) {
  const { soloState, characterId, displayName, onApply } = props;
  const ch = soloState.match.characters[characterId];
  const name = soloState.match.characterDefinitions[characterId]?.name ?? displayName;
  return (
    <div className={styles.survivorCard}>
      <div className={styles.survivorTop}>
        <span>{name}</span>
        <span>
          HP {ch.health}/{ch.maxHealth} · {DANGER_LABELS_PT[ch.dangerLevel]} ({ch.xp} XP)
        </span>
      </div>
      <div className={styles.pillRow}>
        <SurvivorHealthButtons {...props} />
        {XP_LEVEL_SHORTCUTS.map(([lbl, xp]) => (
          <button
            key={lbl}
            type="button"
            className={styles.pill}
            onClick={() => {
              onApply(debugSetSurvivorXp(soloState, characterId, xp));
            }}
          >
            {lbl}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SurvivorsSandboxSection({
  soloState,
  targetZoneId,
  onApply,
}: {
  readonly soloState: SoloMatchState;
  readonly targetZoneId: ZoneId;
  readonly onApply: (summary: DebugStepSummary) => void;
}) {
  return (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>Sobreviventes</h3>
        <span className={styles.miniBadge}>HP / Nível / Teleporte</span>
      </div>
      {soloState.match.participants.map((p) => (
        <SurvivorSandboxCard
          key={p.characterId}
          soloState={soloState}
          characterId={p.characterId}
          displayName={p.displayName}
          targetZoneId={targetZoneId}
          onApply={onApply}
        />
      ))}
    </div>
  );
}
