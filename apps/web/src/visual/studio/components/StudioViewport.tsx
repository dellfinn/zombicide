import { memo } from "react";
import { Play, RotateCcw } from "../../icons";
import { GameLoadingOverlay } from "../../ui/GameLoadingOverlay";
import type { EquipmentStance } from "../../survivors/GltfSurvivorModel";
import { StudioViewport3D } from "../StudioViewport3D";
import {
  STUDIO_SPEED_PRESETS,
  formatTimeSec,
  type StudioCameraPresetId,
  type StudioLightingPresetId,
  type StudioModelEntry,
  type StudioModelTelemetry,
} from "../studioCatalog";
import styles from "../DebugStudio.module.css";

export interface StudioViewportProps {
  readonly model: StudioModelEntry;
  readonly selectedClipName: string | null;
  readonly activeStance: EquipmentStance;
  readonly activeStanceLabel: string;
  readonly equippedItemIds: readonly string[];
  readonly isPlaying: boolean;
  readonly forceLoop: boolean;
  readonly autoCycle: boolean;
  readonly playbackSpeed: number;
  readonly currentTimeSec: number;
  readonly durationSec: number;
  readonly seekTimeSec: number | null;
  readonly seekVersion: number;
  readonly clipReplayVersion: number;
  readonly telemetry: StudioModelTelemetry;
  readonly hidePresentationNodes: boolean;
  readonly showBase: boolean;
  readonly showGrid: boolean;
  readonly showSkeleton: boolean;
  readonly showWireframe: boolean;
  readonly showBounds: boolean;
  readonly autoRotate: boolean;
  readonly lightingPreset: StudioLightingPresetId;
  readonly cameraPreset: StudioCameraPresetId;
  readonly cameraResetVersion: number;
  readonly onTelemetryChange: (next: StudioModelTelemetry) => void;
  readonly onPlaybackProgress: (time: number, dur: number) => void;
  readonly onClipEnded: () => void;
  readonly onTogglePlay: () => void;
  readonly onStepFrame: (direction: -1 | 1) => void;
  readonly onRestartClip: () => void;
  readonly onToggleForceLoop: () => void;
  readonly onToggleAutoCycle: () => void;
  readonly onChangePlaybackSpeed: (speed: number) => void;
  readonly onScrub: (nextTime: number) => void;
}

const RESET_FIELDSET_STYLE = { border: 0, margin: 0, padding: 0, minInlineSize: 0 } as const;

function ViewportHeaderOverlay({
  model,
  selectedClipName,
  activeStanceLabel,
  telemetry,
}: Pick<StudioViewportProps, "model" | "selectedClipName" | "activeStanceLabel" | "telemetry">) {
  const isStaticItem = model.kind === "item" && telemetry.clips.length === 0;
  return (
    <div className={styles.viewportOverlayTop}>
      <div className={styles.overlayCard}>
        <h2 className={styles.overlayModelTitle}>{model.label}</h2>
        <span className={styles.overlayModelSub}>
          {model.subtitle}
          {isStaticItem ? (
            <> · Item 3D estático</>
          ) : (
            <>
              {" · "}Clipe ativo: <strong>{selectedClipName ?? "nenhum"}</strong>
            </>
          )}
          {model.kind === "hero" ? (
            <>
              {" · "}Postura: <strong>{activeStanceLabel}</strong>
            </>
          ) : null}
        </span>
      </div>
      <div
        className={`${styles.overlayStatus} ${telemetry.status === "error" ? styles.overlayError : ""}`}
      >
        {telemetry.status === "loading"
          ? "Carregando GLB..."
          : telemetry.status === "error"
            ? `Erro: ${telemetry.errorMessage ?? "Falha ao carregar"}`
            : isStaticItem
              ? `✓ ${telemetry.meshCount} malha(s) · ${telemetry.triangleCount.toLocaleString("pt-BR")} tris`
              : `✓ ${telemetry.clips.length} clipe(s) · ${telemetry.triangleCount.toLocaleString("pt-BR")} tris`}
      </div>
    </div>
  );
}

function ViewportSpeedPills({
  playbackSpeed,
  onChangePlaybackSpeed,
}: {
  readonly playbackSpeed: number;
  readonly onChangePlaybackSpeed: (speed: number) => void;
}) {
  return (
    <fieldset
      className={styles.pillGroup}
      style={RESET_FIELDSET_STYLE}
      aria-label="Velocidade da animação"
    >
      {STUDIO_SPEED_PRESETS.map((speed) => (
        <button
          key={speed}
          type="button"
          className={`${styles.pillBtn} ${playbackSpeed === speed ? styles.pillBtnActive : ""}`}
          onClick={() => {
            onChangePlaybackSpeed(speed);
          }}
        >
          {speed}x
        </button>
      ))}
    </fieldset>
  );
}

function TransportPlaybackButtons(props: StudioViewportProps) {
  const clipCount = props.telemetry.clips.length;
  return (
    <div className={styles.transportButtons}>
      <button
        type="button"
        className={`${styles.ctrlBtn} ${styles.ctrlBtnPrimary}`}
        disabled={clipCount === 0}
        onClick={props.onTogglePlay}
      >
        <Play size={12} aria-hidden="true" />
        {props.isPlaying ? "Pausar" : "Reproduzir"}
      </button>
      <button
        type="button"
        className={styles.ctrlBtn}
        disabled={clipCount === 0}
        onClick={() => {
          props.onStepFrame(-1);
        }}
        title="Voltar 1 quadro (30fps)"
      >
        −1f
      </button>
      <button
        type="button"
        className={styles.ctrlBtn}
        disabled={clipCount === 0}
        onClick={() => {
          props.onStepFrame(1);
        }}
        title="Avançar 1 quadro (30fps)"
      >
        +1f
      </button>
      <button
        type="button"
        className={styles.ctrlBtn}
        disabled={clipCount === 0}
        onClick={props.onRestartClip}
      >
        <RotateCcw size={12} aria-hidden="true" />
        Reiniciar
      </button>
    </div>
  );
}

function ViewportTransportBar(props: StudioViewportProps) {
  const clipCount = props.telemetry.clips.length;
  return (
    <div className={styles.transportBar} aria-label="Controles de reprodução">
      <div className={styles.transportRow}>
        <div className={styles.transportButtons}>
          <TransportPlaybackButtons {...props} />
          <button
            type="button"
            className={`${styles.ctrlBtn} ${props.forceLoop ? styles.ctrlBtnActive : ""}`}
            onClick={props.onToggleForceLoop}
            title="Repetir continuamente inclusive clipes one-shot (atacar, dano, morrer)"
          >
            Loop: {props.forceLoop ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            className={`${styles.ctrlBtn} ${props.autoCycle ? styles.ctrlBtnActive : ""}`}
            disabled={clipCount <= 1}
            onClick={props.onToggleAutoCycle}
            title="Alternar automaticamente por todos os clipes a cada 2,2s"
          >
            Ciclo Auto: {props.autoCycle ? "ON" : "OFF"}
          </button>
        </div>
        <ViewportSpeedPills
          playbackSpeed={props.playbackSpeed}
          onChangePlaybackSpeed={props.onChangePlaybackSpeed}
        />
      </div>
      <div className={styles.timelineRow}>
        <span className={styles.timeReadout}>{formatTimeSec(props.currentTimeSec)}</span>
        <input
          type="range"
          className={styles.scrubber}
          min={0}
          max={props.durationSec > 0 ? props.durationSec : 1}
          step={0.01}
          value={Math.min(props.currentTimeSec, props.durationSec || 1)}
          disabled={props.durationSec <= 0}
          aria-label="Linha do tempo da animação"
          onChange={(e) => {
            props.onScrub(Number(e.target.value));
          }}
        />
        <span className={styles.timeReadout}>{formatTimeSec(props.durationSec)}</span>
      </div>
    </div>
  );
}

export const StudioViewport = memo(function StudioViewport(props: StudioViewportProps) {
  const hideTransport = props.model.kind === "item" && props.telemetry.clips.length === 0;
  return (
    <section className={styles.stageColumn} aria-label="Visualizador 3D">
      <div className={styles.viewportWrap}>
        <ViewportHeaderOverlay
          model={props.model}
          selectedClipName={props.selectedClipName}
          activeStanceLabel={props.activeStanceLabel}
          telemetry={props.telemetry}
        />
        <div className={styles.canvasBox}>
          <StudioViewport3D {...props} />
        </div>
        {props.telemetry.status === "loading" ? (
          <GameLoadingOverlay
            variant="overlay"
            title={`Carregando ${props.model.label}...`}
            subtitle={props.model.subtitle}
          />
        ) : null}
        <div className={styles.viewportHint}>
          {hideTransport
            ? "Arrastar: Girar · Botão Direito: Mover · Scroll: Zoom"
            : "Arrastar: Girar · Botão Direito: Mover · Scroll: Zoom · Espaço: Play/Pause"}
        </div>
      </div>
      {hideTransport ? null : <ViewportTransportBar {...props} />}
    </section>
  );
});
