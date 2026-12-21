import styles from "./DebugStudio.module.css";
import type { PipelineAnimationReport, PipelineGateStatus } from "./pipelineQaTypes";

export function statusClass(status: PipelineGateStatus): string {
  if (status === "PASS") return styles.badgeOk;
  if (status === "WARN") return styles.badgeExtra;
  return styles.badgeMiss;
}

function PipelineAnimationMessages({ anim }: { readonly anim: PipelineAnimationReport }) {
  return (
    <>
      <div className={styles.pathText}>
        Mov: {anim.maxMotionDelta.toFixed(4)} · Loop Δ: {anim.loopSeamDelta.toFixed(4)} · Chão Z:{" "}
        {anim.groundingMinZ.toFixed(3)}m · BBox: {anim.bboxExplosionRatio.toFixed(2)}x
      </div>
      {anim.issues.map((msg) => (
        <div key={msg} className={styles.pipelineIssueText}>
          ✕ {msg}
        </div>
      ))}
      {anim.warnings.map((msg) => (
        <div key={msg} className={styles.pipelineWarnText}>
          ⚠ {msg}
        </div>
      ))}
    </>
  );
}

function PipelineAnimationItemCard({
  anim,
  reportLabel,
  active,
  onSelectClip,
}: {
  readonly anim: PipelineAnimationReport;
  readonly reportLabel: string;
  readonly active: boolean;
  readonly onSelectClip: (clipName: string) => void;
}) {
  return (
    <div className={`${styles.pipelineAnimCard} ${active ? styles.pipelineAnimCardActive : ""}`}>
      <div className={styles.pipelineGateTop}>
        <button
          type="button"
          className={styles.pipelineAnimTitleBtn}
          onClick={() => {
            onSelectClip(anim.clip);
          }}
          title="Reproduzir este clipe no palco 3D ao lado"
        >
          ▶ {anim.clip} {anim.isLoop ? "(loop)" : "(one-shot)"}
        </button>
        <span className={statusClass(anim.status)}>{anim.status}</span>
      </div>
      <a
        href={anim.contactSheetUrl}
        target="_blank"
        rel="noreferrer"
        className={styles.pipelineImageLink}
        title={`Abrir tira de quadros de ${anim.clip}`}
      >
        <img
          src={anim.contactSheetUrl}
          alt={`Tira de 5 quadros da animação ${anim.clip} de ${reportLabel}`}
          className={styles.pipelineStripImg}
        />
      </a>
      <PipelineAnimationMessages anim={anim} />
    </div>
  );
}

export function PipelineAnimationsCard({
  reportLabel,
  animations,
  selectedClipName,
  onSelectClip,
}: {
  readonly reportLabel: string;
  readonly animations: readonly PipelineAnimationReport[];
  readonly selectedClipName: string | null;
  readonly onSelectClip: (clipName: string) => void;
}) {
  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Auditoria de Animações (5 Quadros + Artefatos)</h3>
        <span className={styles.panelCount}>{animations.length} clipes</span>
      </div>
      <div className={styles.pipelineAnimList}>
        {animations.map((anim) => (
          <PipelineAnimationItemCard
            key={anim.clip}
            anim={anim}
            reportLabel={reportLabel}
            active={selectedClipName?.toLowerCase() === anim.clip.toLowerCase()}
            onSelectClip={onSelectClip}
          />
        ))}
      </div>
    </div>
  );
}
