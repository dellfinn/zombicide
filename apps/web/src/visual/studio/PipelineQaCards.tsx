import styles from "./DebugStudio.module.css";
import type {
  PipelineCharacterQaReport,
  PipelineColorSignatureCheck,
  PipelineIterationEntry,
  PipelinePilotManifest,
  PipelineVisualLandmark,
} from "./pipelineQaTypes";

import { PipelineAnimationsCard, statusClass } from "./PipelineQaAnimations";

export { PipelineAnimationsCard };

const RESET_FIELDSET_STYLE = { border: 0, margin: 0, padding: 0, minInlineSize: 0 } as const;

export function PipelineHeaderCard({
  manifest,
  report,
  onSelectModel,
}: {
  readonly manifest: PipelinePilotManifest;
  readonly report: PipelineCharacterQaReport;
  readonly onSelectModel: (modelId: string) => void;
}) {
  const hasMiniUrl =
    report.miniatureUrl !== undefined &&
    report.miniatureUrl !== null &&
    report.miniatureUrl.length > 0;
  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Pipeline 3D · {report.label}</h3>
        <span className={statusClass(report.overallStatus)}>{report.overallStatus}</span>
      </div>
      <div className={styles.pathText}>
        Arquétipo: <strong>{report.archetypeLabel}</strong> ({report.archetype}) · Iterações:{" "}
        <strong>{report.iterationsRun}</strong> (política {report.iterationPolicy.min}–
        {report.iterationPolicy.max}) · Melhor: <strong>Iter #{report.bestIteration}</strong>
        {hasMiniUrl ? " · Miniatura oficial -BP ativa" : ""}
      </div>
      <div className={styles.pipelinePilotChips}>
        {manifest.pilotIds.map((pid) => {
          const entry = manifest.characters[pid];
          return (
            <button
              key={pid}
              type="button"
              className={`${styles.ctrlBtn} ${pid === report.id ? styles.ctrlBtnActive : ""}`}
              onClick={() => {
                onSelectModel(pid);
              }}
            >
              {entry?.label ?? pid} · {entry?.overallStatus ?? "—"}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PipelineStageGatesCard({
  stageGates,
}: Pick<PipelineCharacterQaReport, "stageGates">) {
  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Gates das Etapas (0–7)</h3>
        <span className={styles.panelCount}>{stageGates.length} gates</span>
      </div>
      <div className={styles.pipelineGateList}>
        {stageGates.map((gate) => (
          <div key={gate.stage} className={styles.pipelineGateRow}>
            <div className={styles.pipelineGateTop}>
              <span className={styles.pipelineGateName}>
                Etapa {gate.stage} · {gate.name}
              </span>
              <span className={statusClass(gate.status)}>{gate.status}</span>
            </div>
            <span className={styles.pathText}>{gate.summary}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ComparisonMetricsGrid({
  report,
  activeIterEntry,
}: {
  readonly report: PipelineCharacterQaReport;
  readonly activeIterEntry: PipelineIterationEntry;
}) {
  const stats = [
    { label: "Dist. Histograma", value: (activeIterEntry.histDistance ?? 0).toFixed(3) },
    {
      label: "Cintura / Ombro",
      value: report.silhouetteBands
        ? report.silhouetteBands.waist_to_shoulder_ratio.toFixed(2)
        : "—",
    },
    { label: "Dist. RGB (Frente)", value: activeIterEntry.frontRgbDistance.toFixed(3) },
    { label: "Paleta", value: activeIterEntry.paletteStatus },
  ];
  return (
    <div className={styles.telemetryGrid}>
      {stats.map((s) => (
        <div key={s.label} className={styles.statBox}>
          <span className={styles.statLabel}>{s.label}</span>
          <span className={styles.statValue}>{s.value}</span>
        </div>
      ))}
    </div>
  );
}

function ComparisonIterationPills({
  report,
  activeIteration,
  onSelectIter,
}: {
  readonly report: PipelineCharacterQaReport;
  readonly activeIteration: number | undefined;
  readonly onSelectIter: (iter: number) => void;
}) {
  return (
    <fieldset
      className={styles.pillGroup}
      style={RESET_FIELDSET_STYLE}
      aria-label="Selecionar iteração"
    >
      {report.iterations.map((it) => (
        <button
          key={it.iteration}
          type="button"
          className={`${styles.pillBtn} ${activeIteration === it.iteration ? styles.pillBtnActive : ""}`}
          onClick={() => {
            onSelectIter(it.iteration);
          }}
        >
          Iter {String(it.iteration).padStart(2, "0")}
          {it.iteration === report.bestIteration ? " ★" : ""}
        </button>
      ))}
    </fieldset>
  );
}

export function PipelineComparisonCard({
  report,
  activeIterEntry,
  onSelectIter,
}: {
  readonly report: PipelineCharacterQaReport;
  readonly activeIterEntry: PipelineIterationEntry | undefined;
  readonly onSelectIter: (iter: number) => void;
}) {
  const panelHeaderLabel =
    report.panelCount === 5
      ? "Comparação 5 Painéis (Concept | Miniatura -BP | Frente | 3/4 | Iso)"
      : "Comparação 4 Painéis (Concept | Frente | 3/4 | Mesa Iso)";
  const compareUrl = activeIterEntry?.compareUrl ?? report.turnaroundCompareUrl;
  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>{panelHeaderLabel}</h3>
        <span className={styles.panelCount}>
          Iter {activeIterEntry?.iteration ?? report.bestIteration}/{report.iterationsRun}
        </span>
      </div>
      <ComparisonIterationPills
        report={report}
        activeIteration={activeIterEntry?.iteration}
        onSelectIter={onSelectIter}
      />
      <a
        href={compareUrl}
        target="_blank"
        rel="noreferrer"
        className={styles.pipelineImageLink}
        title="Abrir prancha de comparação em tamanho real"
      >
        <img
          src={compareUrl}
          alt={`Comparação visual de ${report.label}`}
          className={styles.pipelineCompareImg}
        />
      </a>
      {activeIterEntry ? (
        <ComparisonMetricsGrid report={report} activeIterEntry={activeIterEntry} />
      ) : null}
    </div>
  );
}

function PipelineColorSignaturesCard({
  sigChecks,
}: {
  readonly sigChecks: readonly PipelineColorSignatureCheck[];
}) {
  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Assinatura de Cores & Acentos</h3>
        <span className={styles.panelCount}>
          {sigChecks.filter((s) => s.status === "PASS").length}/{sigChecks.length} OK
        </span>
      </div>
      <div className={styles.pipelineGateList}>
        {sigChecks.map((sig) => (
          <div key={sig.bucket} className={styles.pipelineGateRow}>
            <div className={styles.pipelineGateTop}>
              <span className={styles.pipelineGateName}>{sig.label}</span>
              <span className={statusClass(sig.status)}>{sig.status}</span>
            </div>
            <span className={styles.pathText}>
              Atual: <strong>{(sig.actualRatio * 100).toFixed(1)}%</strong> · Faixa esperada:{" "}
              {(sig.minRatio * 100).toFixed(0)}%–{(sig.maxRatio * 100).toFixed(0)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PipelineLandmarksCard({
  landmarks,
}: {
  readonly landmarks: readonly PipelineVisualLandmark[];
}) {
  const failedLandmarks = landmarks.filter((l) => l.status === "FAIL").length;
  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Landmarks Visuais Bloqueantes</h3>
        <span className={styles.panelCount}>
          {failedLandmarks > 0 ? `${failedLandmarks} FAIL` : `${landmarks.length} OK`}
        </span>
      </div>
      <div className={styles.pipelineGateList}>
        {landmarks.map((lm) => (
          <div key={lm.id} className={styles.pipelineGateRow}>
            <div className={styles.pipelineGateTop}>
              <span className={styles.pipelineGateName}>{lm.label}</span>
              <span className={statusClass(lm.status)}>{lm.status}</span>
            </div>
            <span className={styles.pathText}>{lm.note}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PipelineSignaturesAndLandmarks({
  sigChecks,
  landmarks,
}: {
  readonly sigChecks: readonly PipelineColorSignatureCheck[];
  readonly landmarks: readonly PipelineVisualLandmark[];
}) {
  return (
    <>
      {sigChecks.length > 0 ? <PipelineColorSignaturesCard sigChecks={sigChecks} /> : null}
      {landmarks.length > 0 ? <PipelineLandmarksCard landmarks={landmarks} /> : null}
    </>
  );
}
