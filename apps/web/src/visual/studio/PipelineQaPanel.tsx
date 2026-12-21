import { useEffect, useState } from "react";
import styles from "./DebugStudio.module.css";
import {
  PipelineAnimationsCard,
  PipelineComparisonCard,
  PipelineHeaderCard,
  PipelineSignaturesAndLandmarks,
  PipelineStageGatesCard,
} from "./PipelineQaCards";
import {
  isPipelinePilotManifest,
  type PipelineCharacterQaReport,
  type PipelinePilotManifest,
} from "./pipelineQaTypes";

export type {
  PipelineAnimationReport,
  PipelineCharacterQaReport,
  PipelineColorSignatureCheck,
  PipelineGateStatus,
  PipelineIterationEntry,
  PipelinePilotManifest,
  PipelineStageGate,
  PipelineVisualLandmark,
} from "./pipelineQaTypes";

export interface PipelineQaPanelProps {
  readonly selectedModelId: string;
  readonly selectedClipName: string | null;
  readonly onSelectModel: (modelId: string) => void;
  readonly onSelectClip: (clipName: string) => void;
}

function usePilotManifest(): { manifest: PipelinePilotManifest | null; loadError: string | null } {
  const [manifest, setManifest] = useState<PipelinePilotManifest | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/previews/pipeline/pilot_manifest.json", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw: unknown = await res.json();
        if (!isPipelinePilotManifest(raw)) throw new Error("Formato de manifesto inválido.");
        return raw;
      })
      .then((data) => {
        if (!cancelled) {
          setManifest(data);
          setLoadError(null);
        }
        return data;
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Manifesto do pipeline não encontrado.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { manifest, loadError };
}

function MissingReportFallback({
  manifest,
  selectedModelId,
  onSelectModel,
}: {
  readonly manifest: PipelinePilotManifest;
  readonly selectedModelId: string;
  readonly onSelectModel: (modelId: string) => void;
}) {
  return (
    <div className={styles.pipelinePanel}>
      <div className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <h3 className={styles.panelTitle}>Pipeline 3D · Pilotos Disponíveis</h3>
          <span className={styles.panelCount}>{manifest.pilotIds.length}</span>
        </div>
        <p className={styles.pathText}>
          O modelo <strong>{selectedModelId}</strong> ainda não foi auditado pelo pipeline de
          personagens. Selecione um piloto já validado abaixo:
        </p>
        <div className={styles.pipelinePilotChips}>
          {manifest.pilotIds.map((pid) => {
            const entry = manifest.characters[pid];
            return (
              <button
                key={pid}
                type="button"
                className={styles.ctrlBtn}
                onClick={() => {
                  onSelectModel(pid);
                }}
              >
                {entry?.label ?? pid} ({entry?.overallStatus ?? "—"})
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function PipelineStatusMessage({ loadError }: { readonly loadError: string | null }) {
  if (loadError !== null && loadError.length > 0) {
    return (
      <div className={styles.pipelinePanel}>
        <div className={styles.panelCard}>
          <h3 className={styles.panelTitle}>Pipeline 3D · Auditoria</h3>
          <p className={styles.pathText}>
            Manifesto ainda não carregado ({loadError}). Rode{" "}
            <code>python3 tools/blender-characters/run_pilot.py</code> para gerar os relatórios de
            auditoria.
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className={styles.pipelinePanel}>
      <div className={styles.panelCard}>
        <h3 className={styles.panelTitle}>Carregando relatório do Pipeline 3D...</h3>
      </div>
    </div>
  );
}

function PipelineReportContent({
  manifest,
  report,
  selectedClipName,
  onSelectModel,
  onSelectClip,
}: {
  readonly manifest: PipelinePilotManifest;
  readonly report: PipelineCharacterQaReport;
  readonly selectedClipName: string | null;
  readonly onSelectModel: (modelId: string) => void;
  readonly onSelectClip: (clipName: string) => void;
}) {
  const [iterSelection, setIterSelection] = useState<{ reportId: string; iter: number } | null>(
    null,
  );
  const selectedIter =
    iterSelection?.reportId === report.id ? iterSelection.iter : report.bestIteration;
  const activeIterEntry =
    report.iterations.find((it) => it.iteration === selectedIter) ?? report.iterations.at(-1);

  return (
    <div className={styles.pipelinePanel} aria-label="Painel de QA do Pipeline 3D">
      <PipelineHeaderCard manifest={manifest} report={report} onSelectModel={onSelectModel} />
      <PipelineStageGatesCard stageGates={report.stageGates} />
      <PipelineComparisonCard
        report={report}
        activeIterEntry={activeIterEntry}
        onSelectIter={(iter) => {
          setIterSelection({ reportId: report.id, iter });
        }}
      />
      <PipelineSignaturesAndLandmarks
        sigChecks={report.colorSignatureChecks ?? []}
        landmarks={report.visualLandmarks ?? []}
      />
      <PipelineAnimationsCard
        reportLabel={report.label}
        animations={report.animations}
        selectedClipName={selectedClipName}
        onSelectClip={onSelectClip}
      />
    </div>
  );
}

export function PipelineQaPanel({
  selectedModelId,
  selectedClipName,
  onSelectModel,
  onSelectClip,
}: PipelineQaPanelProps) {
  const { manifest, loadError } = usePilotManifest();
  if (manifest === null) return <PipelineStatusMessage loadError={loadError} />;

  const report: PipelineCharacterQaReport | undefined = manifest.characters[selectedModelId];
  if (report === undefined) {
    return (
      <MissingReportFallback
        manifest={manifest}
        selectedModelId={selectedModelId}
        onSelectModel={onSelectModel}
      />
    );
  }
  return (
    <PipelineReportContent
      manifest={manifest}
      report={report}
      selectedClipName={selectedClipName}
      onSelectModel={onSelectModel}
      onSelectClip={onSelectClip}
    />
  );
}
