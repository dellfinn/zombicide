import type { ClipCoverageReport, StudioModelTelemetry } from "../studioCatalog";
import styles from "../DebugStudio.module.css";

function TelemetryStatsGrid({ telemetry }: { readonly telemetry: StudioModelTelemetry }) {
  const dims = telemetry.boundingBox
    ? `${telemetry.boundingBox.width}×${telemetry.boundingBox.height}×${telemetry.boundingBox.depth}`
    : "—";
  const stats = [
    { label: "Malhas", value: telemetry.meshCount },
    { label: "Triângulos", value: telemetry.triangleCount.toLocaleString("pt-BR") },
    { label: "Ossos", value: telemetry.boneCount },
    { label: "Dimensões (L×A×P)", value: dims },
  ];
  return (
    <div className={styles.telemetryGrid}>
      {stats.map((item) => (
        <div key={item.label} className={styles.statBox}>
          <span className={styles.statLabel}>{item.label}</span>
          <span className={styles.statValue}>{item.value}</span>
        </div>
      ))}
    </div>
  );
}

export function TelemetryValidationCard({
  telemetry,
  coverage,
}: {
  readonly telemetry: StudioModelTelemetry;
  readonly coverage: ClipCoverageReport;
}) {
  const animUrl = telemetry.animationUrl;
  const hasClipCoverage =
    coverage.present.length > 0 || coverage.missing.length > 0 || coverage.extra.length > 0;
  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Validação & Telemetria</h3>
        <span className={styles.panelCount}>
          {hasClipCoverage ? `${Math.round(coverage.coverageRatio * 100)}%` : "Estático"}
        </span>
      </div>
      {hasClipCoverage ? (
        <div className={styles.coverageRow}>
          {coverage.present.map((n) => (
            <span key={n} className={styles.badgeOk}>
              ✓ {n}
            </span>
          ))}
          {coverage.missing.map((n) => (
            <span key={n} className={styles.badgeMiss}>
              ✕ {n}
            </span>
          ))}
          {coverage.extra.map((n) => (
            <span key={n} className={styles.badgeExtra}>
              + {n}
            </span>
          ))}
        </div>
      ) : null}
      <TelemetryStatsGrid telemetry={telemetry} />
      {telemetry.foundBones.length > 0 ? (
        <div className={styles.pathText}>Ossos chave: {telemetry.foundBones.join(", ")}</div>
      ) : null}
      <div className={styles.pathText}>Modelo: {telemetry.modelUrl || "—"}</div>
      {animUrl !== undefined && animUrl.length > 0 ? (
        <div className={styles.pathText}>Animações: {animUrl}</div>
      ) : null}
    </div>
  );
}
