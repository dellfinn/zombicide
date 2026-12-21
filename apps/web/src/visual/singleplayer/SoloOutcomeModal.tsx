import { RotateCcw, Settings, Skull, Trophy } from "../icons";
import type { SoloStats } from "../../../../../packages/engine/singleplayer";
import { getSurvivorCardAsset } from "../hud/survivorCardAssets";
import { screenKitStyles } from "../ui/screenKit";
import styles from "./SoloOutcomeModal.module.css";

export interface OutcomeSurvivorSummary {
  readonly characterId: string;
  readonly name: string;
  readonly xp: number;
  readonly health: number;
  readonly maxHealth: number;
}

export interface SoloOutcomeModalProps {
  readonly status: "victory" | "defeat";
  readonly missionName: string;
  readonly reason?: string;
  readonly round: number;
  readonly stats: SoloStats;
  readonly survivorSummaries?: readonly OutcomeSurvivorSummary[];
  readonly backLabel?: string;
  readonly onRestart: () => void;
  readonly onBackToSetup: () => void;
}

function OutcomeStatsGrid({ round, stats }: { readonly round: number; readonly stats: SoloStats }) {
  return (
    <div className={styles.statsGrid}>
      <div className={styles.statBox}>
        <span className={styles.statLabel}>Rodada Final</span>
        <span className={styles.statValue}>{round}</span>
      </div>
      <div className={styles.statBox}>
        <span className={styles.statLabel}>Zumbis Eliminados</span>
        <span className={styles.statValue}>{stats.enemiesEliminated}</span>
      </div>
      <div className={styles.statBox}>
        <span className={styles.statLabel}>XP Acumulado</span>
        <span className={styles.statValue}>{stats.totalXpEarned}</span>
      </div>
      <div className={styles.statBox}>
        <span className={styles.statLabel}>Buscas / Portas</span>
        <span className={styles.statValue}>
          {stats.searchesPerformed} / {stats.doorsOpened}
        </span>
      </div>
    </div>
  );
}

function OutcomeCompanySummary({
  survivorSummaries,
}: {
  readonly survivorSummaries: readonly OutcomeSurvivorSummary[];
}) {
  return (
    <div className={styles.companySection}>
      <div className={styles.companyHeader}>
        <span className={styles.companyLine} aria-hidden="true" />
        <span>Resumo da Companhia</span>
        <span className={styles.companyLine} aria-hidden="true" />
      </div>

      <div className={styles.companyGrid}>
        {survivorSummaries.map((hero, idx) => {
          const asset = getSurvivorCardAsset(hero.characterId, idx);
          return (
            <div key={hero.characterId} className={styles.survivorSummaryCard}>
              {asset ? (
                <img src={asset.portraitUrl} alt={hero.name} className={styles.survivorThumb} />
              ) : null}
              <div className={styles.survivorInfo}>
                <span className={styles.survivorName}>{hero.name}</span>
                <span className={styles.survivorStats}>
                  {hero.xp} XP · Vida {hero.health}/{hero.maxHealth}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SoloOutcomeModal({
  status,
  missionName,
  reason,
  round,
  stats,
  survivorSummaries,
  backLabel = "Voltar ao Lobby / Setup",
  onRestart,
  onBackToSetup,
}: SoloOutcomeModalProps) {
  const isVictory = status === "victory";

  return (
    <dialog
      open
      className={styles.backdrop}
      aria-modal="true"
      aria-label="Resultado da partida"
      style={{
        border: "none",
        margin: 0,
        maxWidth: "none",
        maxHeight: "none",
        width: "100%",
        height: "100%",
      }}
    >
      <div className={`${styles.modal} ${isVictory ? styles.victory : styles.defeat}`}>
        <div className={styles.header}>
          <div className={styles.crestCircle} aria-hidden="true">
            {isVictory ? <Trophy size={30} color="#f5d484" /> : <Skull size={30} color="#f28c7d" />}
          </div>
          <h2 className={styles.title}>{isVictory ? "Vitória da Vigília!" : "A Vigília Caiu"}</h2>
          <p className={styles.reason}>
            {missionName} —{" "}
            {reason ?? (isVictory ? "Objetivo concluído com sucesso." : "A horda venceu.")}
          </p>
        </div>

        <OutcomeStatsGrid round={round} stats={stats} />

        {survivorSummaries && survivorSummaries.length > 0 ? (
          <OutcomeCompanySummary survivorSummaries={survivorSummaries} />
        ) : null}

        <div className={styles.actions}>
          <button type="button" className={screenKitStyles.btnSecondary} onClick={onBackToSetup}>
            <Settings size={15} aria-hidden="true" />
            {backLabel}
          </button>
          <button type="button" className={screenKitStyles.btnGold} onClick={onRestart}>
            <RotateCcw size={15} aria-hidden="true" />
            Jogar Novamente
          </button>
        </div>
      </div>
    </dialog>
  );
}
