import { memo, type ReactNode } from "react";
import type { EquipmentStance } from "../../survivors/GltfSurvivorModel";
import { PipelineQaPanel } from "../PipelineQaPanel";
import {
  STUDIO_VISUAL_STATES,
  formatTimeSec,
  type ClipCoverageReport,
  type StudioLoadoutPreset,
  type StudioModelEntry,
  type StudioModelTelemetry,
  type StudioRightTab,
  type StudioVisualStateOption,
} from "../studioCatalog";
import styles from "../DebugStudio.module.css";
import { StudioLoadoutBar } from "./StudioLoadoutBar";
import { TelemetryValidationCard } from "./StudioTelemetryCard";

export interface StudioInspectorPanelProps {
  readonly activeTab: StudioRightTab;
  readonly selectedModel: StudioModelEntry;
  readonly selectedClipName: string | null;
  readonly telemetry: StudioModelTelemetry;
  readonly availableClipSet: ReadonlySet<string>;
  readonly coverage: ClipCoverageReport;
  readonly loadoutPresets: readonly StudioLoadoutPreset[];
  readonly rightHandItem: string;
  readonly leftHandItem: string;
  readonly activeStance: EquipmentStance;
  readonly weaponTestClip: string;
  readonly stanceBadge: ReactNode;
  readonly showSkeleton: boolean;
  readonly showWireframe: boolean;
  readonly showBounds: boolean;
  readonly showGrid: boolean;
  readonly showBase: boolean;
  readonly hidePresentationNodes: boolean;
  readonly onSelectModel: (modelId: string) => void;
  readonly onSelectClip: (clipName: string) => void;
  readonly onSelectVisualState: (opt: StudioVisualStateOption) => void;
  readonly onApplyLoadoutPreset: (preset: StudioLoadoutPreset) => void;
  readonly onTestWeaponAnimation: () => void;
  readonly onChangeRightHand: (itemId: string) => void;
  readonly onChangeLeftHand: (itemId: string) => void;
  readonly onClearLoadout: () => void;
  readonly onToggleSkeleton: () => void;
  readonly onToggleWireframe: () => void;
  readonly onToggleBounds: () => void;
  readonly onToggleGrid: () => void;
  readonly onToggleBase: () => void;
  readonly onToggleHidePresentationNodes: () => void;
}

function VisualStatesCard({
  selectedModel,
  selectedClipName,
  availableClipSet,
  coverage,
  onSelectVisualState,
}: {
  readonly selectedModel: StudioModelEntry;
  readonly selectedClipName: string | null;
  readonly availableClipSet: ReadonlySet<string>;
  readonly coverage: ClipCoverageReport;
  readonly onSelectVisualState: (opt: StudioVisualStateOption) => void;
}) {
  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Estados Visuais</h3>
        <span className={styles.panelCount}>
          {coverage.present.length}/{selectedModel.expectedClips.length}
        </span>
      </div>
      <div className={styles.stateGrid}>
        {STUDIO_VISUAL_STATES.map((opt) => {
          const exists = availableClipSet.has(opt.clipName.toLowerCase());
          const active = selectedClipName?.toLowerCase() === opt.clipName.toLowerCase();
          return (
            <button
              key={opt.state}
              type="button"
              className={`${styles.stateBtn} ${active ? styles.stateBtnActive : ""} ${!exists ? styles.stateBtnMissing : ""}`}
              onClick={() => {
                onSelectVisualState(opt);
              }}
            >
              <span className={styles.stateBtnLabel}>
                {exists ? "✓ " : "✕ "}
                {opt.label}
              </span>
              <span className={styles.stateBtnClip}>{opt.clipName}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ClipListCard({
  clips,
  selectedClipName,
  onSelectClip,
}: {
  readonly clips: StudioModelTelemetry["clips"];
  readonly selectedClipName: string | null;
  readonly onSelectClip: (clipName: string) => void;
}) {
  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Clipes no Arquivo GLB</h3>
        <span className={styles.panelCount}>{clips.length}</span>
      </div>
      {clips.length === 0 ? (
        <span className={styles.pathText}>Nenhum clipe de animação encontrado.</span>
      ) : (
        <div className={styles.clipList}>
          {clips.map((clip) => {
            const active = selectedClipName?.toLowerCase() === clip.name.toLowerCase();
            return (
              <button
                key={clip.name}
                type="button"
                className={`${styles.clipRow} ${active ? styles.clipRowActive : ""}`}
                onClick={() => {
                  onSelectClip(clip.name);
                }}
              >
                <span className={styles.clipName}>{clip.name}</span>
                <span className={styles.clipMeta}>
                  {formatTimeSec(clip.duration)} · {clip.tracks}t
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function DebugOverlaysCard(props: StudioInspectorPanelProps) {
  const isItem = props.selectedModel.kind === "item";
  const buttons = [
    ...(isItem
      ? []
      : [{ label: "Esqueleto", active: props.showSkeleton, onClick: props.onToggleSkeleton }]),
    { label: "Wireframe", active: props.showWireframe, onClick: props.onToggleWireframe },
    { label: "Bounding Box", active: props.showBounds, onClick: props.onToggleBounds },
    { label: "Grade / Eixos", active: props.showGrid, onClick: props.onToggleGrid },
    { label: "Base Mesa", active: props.showBase, onClick: props.onToggleBase },
    ...(isItem
      ? []
      : [
          {
            label: "Modo Jogo",
            active: props.hidePresentationNodes,
            onClick: props.onToggleHidePresentationNodes,
            title: "Oculta nós soltos de apresentação (como Espada/Arco embutidos no GLB)",
          },
        ]),
  ];
  return (
    <div className={styles.panelCard}>
      <h3 className={styles.panelTitle}>Depuração Visual</h3>
      <div className={styles.toggleGrid}>
        {buttons.map((btn) => (
          <button
            key={btn.label}
            type="button"
            title={btn.title}
            className={`${styles.ctrlBtn} ${btn.active ? styles.ctrlBtnActive : ""}`}
            onClick={btn.onClick}
          >
            {btn.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function InspectorTabContent(props: StudioInspectorPanelProps) {
  const isStaticItem = props.selectedModel.kind === "item" && props.telemetry.clips.length === 0;
  return (
    <>
      {isStaticItem ? null : (
        <>
          <VisualStatesCard
            selectedModel={props.selectedModel}
            selectedClipName={props.selectedClipName}
            availableClipSet={props.availableClipSet}
            coverage={props.coverage}
            onSelectVisualState={props.onSelectVisualState}
          />
          <ClipListCard
            clips={props.telemetry.clips}
            selectedClipName={props.selectedClipName}
            onSelectClip={props.onSelectClip}
          />
        </>
      )}
      {props.selectedModel.kind === "hero" ? (
        <StudioLoadoutBar
          presets={props.loadoutPresets}
          rightHandItem={props.rightHandItem}
          leftHandItem={props.leftHandItem}
          activeStance={props.activeStance}
          weaponTestClip={props.weaponTestClip}
          canTestWeaponAnimation={props.telemetry.clips.length > 0}
          stanceBadge={props.stanceBadge}
          onApplyPreset={props.onApplyLoadoutPreset}
          onTestWeaponAnimation={props.onTestWeaponAnimation}
          onChangeRightHand={props.onChangeRightHand}
          onChangeLeftHand={props.onChangeLeftHand}
          onClear={props.onClearLoadout}
        />
      ) : null}
      <DebugOverlaysCard {...props} />
      <TelemetryValidationCard telemetry={props.telemetry} coverage={props.coverage} />
    </>
  );
}

export const StudioInspectorPanel = memo(function StudioInspectorPanel(
  props: StudioInspectorPanelProps,
) {
  return (
    <aside className={styles.sidebarRight} aria-label="Inspetor de animações e diagnóstico">
      {props.activeTab === "pipeline" ? (
        <PipelineQaPanel
          selectedModelId={props.selectedModel.id}
          selectedClipName={props.selectedClipName}
          onSelectModel={props.onSelectModel}
          onSelectClip={props.onSelectClip}
        />
      ) : (
        <InspectorTabContent {...props} />
      )}
    </aside>
  );
});
