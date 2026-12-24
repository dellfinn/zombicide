import { memo } from "react";
import { ChevronLeft, RefreshCw, RotateCcw, Sparkles } from "../../icons";
import {
  STUDIO_CAMERA_PRESETS,
  STUDIO_LIGHTING_PRESETS,
  type StudioCameraPresetId,
  type StudioLightingPresetId,
  type StudioRightTab,
} from "../studioCatalog";
import styles from "../DebugStudio.module.css";

export interface StudioTopBarProps {
  readonly activeTab: StudioRightTab;
  readonly cameraPreset: StudioCameraPresetId;
  readonly lightingPreset: StudioLightingPresetId;
  readonly autoRotate: boolean;
  readonly onBack: () => void;
  readonly onSelectTab: (tab: StudioRightTab) => void;
  readonly onSelectCameraPreset: (preset: StudioCameraPresetId) => void;
  readonly onSelectLightingPreset: (preset: StudioLightingPresetId) => void;
  readonly onToggleAutoRotate: () => void;
  readonly onResetCamera: () => void;
}

const RESET_FIELDSET_STYLE = { border: 0, margin: 0, padding: 0, minInlineSize: 0 } as const;

function TopBarViewportPresets({
  cameraPreset,
  lightingPreset,
  onSelectCameraPreset,
  onSelectLightingPreset,
}: Pick<
  StudioTopBarProps,
  "cameraPreset" | "lightingPreset" | "onSelectCameraPreset" | "onSelectLightingPreset"
>) {
  return (
    <div className={styles.topCenter}>
      <fieldset
        className={styles.pillGroup}
        style={RESET_FIELDSET_STYLE}
        aria-label="Presets de câmera"
      >
        {STUDIO_CAMERA_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`${styles.pillBtn} ${cameraPreset === preset.id ? styles.pillBtnActive : ""}`}
            onClick={() => {
              onSelectCameraPreset(preset.id);
            }}
          >
            {preset.label}
          </button>
        ))}
      </fieldset>
      <fieldset className={styles.pillGroup} style={RESET_FIELDSET_STYLE} aria-label="Iluminação">
        {STUDIO_LIGHTING_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`${styles.pillBtn} ${lightingPreset === preset.id ? styles.pillBtnActive : ""}`}
            onClick={() => {
              onSelectLightingPreset(preset.id);
            }}
          >
            {preset.label}
          </button>
        ))}
      </fieldset>
    </div>
  );
}

function TopBarModeTabs({
  activeTab,
  onSelectTab,
}: Pick<StudioTopBarProps, "activeTab" | "onSelectTab">) {
  const tabs: readonly { readonly id: StudioRightTab; readonly label: string }[] = [
    { id: "inspector", label: "Inspetor 3D" },
    { id: "pipeline", label: "Pipeline 3D · QA" },
    { id: "simulator", label: "Simulador Loop" },
    { id: "vfx", label: "Galeria VFX" },
  ];
  return (
    <div className={styles.pillGroup} role="tablist" aria-label="Modo do Debug Studio">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          className={`${styles.pillBtn} ${activeTab === tab.id ? styles.pillBtnActive : ""}`}
          onClick={() => {
            onSelectTab(tab.id);
          }}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

function TopBarCameraActions({
  autoRotate,
  onToggleAutoRotate,
  onResetCamera,
}: Pick<StudioTopBarProps, "autoRotate" | "onToggleAutoRotate" | "onResetCamera">) {
  return (
    <>
      <button
        type="button"
        className={`${styles.ctrlBtn} ${autoRotate ? styles.ctrlBtnActive : ""}`}
        onClick={onToggleAutoRotate}
      >
        <RefreshCw size={12} aria-hidden="true" />
        Girar 360°
      </button>
      <button
        type="button"
        className={styles.ctrlBtn}
        onClick={onResetCamera}
        title="Resetar posição da câmera"
      >
        <RotateCcw size={12} aria-hidden="true" />
        Reset Câmera
      </button>
    </>
  );
}

export const StudioTopBar = memo(function StudioTopBar(props: StudioTopBarProps) {
  return (
    <header className={styles.topBar}>
      <div className={styles.topLeft}>
        <button type="button" className={styles.backBtn} onClick={props.onBack}>
          <ChevronLeft size={14} aria-hidden="true" />
          Voltar ao Jogo
        </button>
        <div className={styles.brandBlock}>
          <Sparkles size={16} color="#f5d58b" aria-hidden="true" />
          <h1 className={styles.brandTitle}>Debug Studio 3D</h1>
          <span className={styles.brandBadge}>Modelos & Animações</span>
        </div>
      </div>
      {props.activeTab !== "simulator" && props.activeTab !== "vfx" ? (
        <TopBarViewportPresets
          cameraPreset={props.cameraPreset}
          lightingPreset={props.lightingPreset}
          onSelectCameraPreset={props.onSelectCameraPreset}
          onSelectLightingPreset={props.onSelectLightingPreset}
        />
      ) : null}
      <div className={styles.topRight}>
        <TopBarModeTabs activeTab={props.activeTab} onSelectTab={props.onSelectTab} />
        {props.activeTab !== "simulator" && props.activeTab !== "vfx" ? (
          <TopBarCameraActions
            autoRotate={props.autoRotate}
            onToggleAutoRotate={props.onToggleAutoRotate}
            onResetCamera={props.onResetCamera}
          />
        ) : null}
      </div>
    </header>
  );
});
