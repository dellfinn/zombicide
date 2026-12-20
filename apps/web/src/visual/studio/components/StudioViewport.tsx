import { memo } from 'react'
import { Play, RotateCcw } from '../../icons'
import { GameLoadingOverlay } from '../../ui/GameLoadingOverlay'
import type { EquipmentStance } from '../../survivors/GltfSurvivorModel'
import { StudioViewport3D } from '../StudioViewport3D'
import {
  STUDIO_SPEED_PRESETS,
  formatTimeSec,
  type StudioCameraPresetId,
  type StudioLightingPresetId,
  type StudioModelEntry,
  type StudioModelTelemetry,
} from '../studioCatalog'
import styles from '../DebugStudio.module.css'

export interface StudioViewportProps {
  readonly model: StudioModelEntry
  readonly selectedClipName: string | null
  readonly activeStance: EquipmentStance
  readonly activeStanceLabel: string
  readonly equippedItemIds: readonly string[]
  readonly isPlaying: boolean
  readonly forceLoop: boolean
  readonly autoCycle: boolean
  readonly playbackSpeed: number
  readonly currentTimeSec: number
  readonly durationSec: number
  readonly seekTimeSec: number | null
  readonly seekVersion: number
  readonly clipReplayVersion: number
  readonly telemetry: StudioModelTelemetry
  readonly hidePresentationNodes: boolean
  readonly showBase: boolean
  readonly showGrid: boolean
  readonly showSkeleton: boolean
  readonly showWireframe: boolean
  readonly showBounds: boolean
  readonly autoRotate: boolean
  readonly lightingPreset: StudioLightingPresetId
  readonly cameraPreset: StudioCameraPresetId
  readonly cameraResetVersion: number
  readonly onTelemetryChange: (next: StudioModelTelemetry) => void
  readonly onPlaybackProgress: (time: number, dur: number) => void
  readonly onClipEnded: () => void
  readonly onTogglePlay: () => void
  readonly onStepFrame: (direction: -1 | 1) => void
  readonly onRestartClip: () => void
  readonly onToggleForceLoop: () => void
  readonly onToggleAutoCycle: () => void
  readonly onChangePlaybackSpeed: (speed: number) => void
  readonly onScrub: (nextTime: number) => void
}

export const StudioViewport = memo(function StudioViewport({
  model,
  selectedClipName,
  activeStance,
  activeStanceLabel,
  equippedItemIds,
  isPlaying,
  forceLoop,
  autoCycle,
  playbackSpeed,
  currentTimeSec,
  durationSec,
  seekTimeSec,
  seekVersion,
  clipReplayVersion,
  telemetry,
  hidePresentationNodes,
  showBase,
  showGrid,
  showSkeleton,
  showWireframe,
  showBounds,
  autoRotate,
  lightingPreset,
  cameraPreset,
  cameraResetVersion,
  onTelemetryChange,
  onPlaybackProgress,
  onClipEnded,
  onTogglePlay,
  onStepFrame,
  onRestartClip,
  onToggleForceLoop,
  onToggleAutoCycle,
  onChangePlaybackSpeed,
  onScrub,
}: StudioViewportProps) {
  return (
    <div role="region" className={styles.stageColumn} aria-label="Visualizador 3D">
      <div className={styles.viewportWrap}>
        <div className={styles.viewportOverlayTop}>
          <div className={styles.overlayCard}>
            <h2 className={styles.overlayModelTitle}>{model.label}</h2>
            <span className={styles.overlayModelSub}>
              {model.subtitle} · Clipe ativo:{' '}
              <strong>{selectedClipName ?? 'nenhum'}</strong>
              {model.kind === 'hero' ? (
                <>
                  {' · '}Postura: <strong>{activeStanceLabel}</strong>
                </>
              ) : null}
            </span>
          </div>

          <div
            className={`${styles.overlayStatus} ${
              telemetry.status === 'error' ? styles.overlayError : ''
            }`}
          >
            {telemetry.status === 'loading'
              ? 'Carregando GLB...'
              : telemetry.status === 'error'
                ? `Erro: ${telemetry.errorMessage ?? 'Falha ao carregar'}`
                : `✓ ${telemetry.clips.length} clipe(s) · ${telemetry.triangleCount.toLocaleString('pt-BR')} tris`}
          </div>
        </div>

        <div className={styles.canvasBox}>
          <StudioViewport3D
            model={model}
            selectedClipName={selectedClipName}
            isPlaying={isPlaying}
            forceLoop={forceLoop}
            playbackSpeed={playbackSpeed}
            seekTimeSec={seekTimeSec}
            seekVersion={seekVersion}
            clipReplayVersion={clipReplayVersion}
            equippedItemIds={equippedItemIds}
            activeStance={activeStance}
            hidePresentationNodes={hidePresentationNodes}
            showBase={showBase}
            showGrid={showGrid}
            showSkeleton={showSkeleton}
            showWireframe={showWireframe}
            showBounds={showBounds}
            autoRotate={autoRotate}
            lightingPreset={lightingPreset}
            cameraPreset={cameraPreset}
            cameraResetVersion={cameraResetVersion}
            onTelemetryChange={onTelemetryChange}
            onPlaybackProgress={onPlaybackProgress}
            onClipEnded={onClipEnded}
          />
        </div>

        {telemetry.status === 'loading' ? (
          <GameLoadingOverlay
            variant="overlay"
            title={`Carregando ${model.label}...`}
            subtitle={model.subtitle}
          />
        ) : null}

        <div className={styles.viewportHint}>
          Arrastar: Girar · Botão Direito: Mover · Scroll: Zoom · Espaço: Play/Pause
        </div>
      </div>

      {/* BARRA DE TRANSPORTE E TIMELINE */}
      <div className={styles.transportBar} aria-label="Controles de reprodução">
        <div className={styles.transportRow}>
          <div className={styles.transportButtons}>
            <button
              type="button"
              className={`${styles.ctrlBtn} ${styles.ctrlBtnPrimary}`}
              disabled={telemetry.clips.length === 0}
              onClick={onTogglePlay}
            >
              <Play size={12} aria-hidden="true" />
              {isPlaying ? 'Pausar' : 'Reproduzir'}
            </button>
            <button
              type="button"
              className={styles.ctrlBtn}
              disabled={telemetry.clips.length === 0}
              onClick={() => onStepFrame(-1)}
              title="Voltar 1 quadro (30fps)"
            >
              −1f
            </button>
            <button
              type="button"
              className={styles.ctrlBtn}
              disabled={telemetry.clips.length === 0}
              onClick={() => onStepFrame(1)}
              title="Avançar 1 quadro (30fps)"
            >
              +1f
            </button>
            <button
              type="button"
              className={styles.ctrlBtn}
              disabled={telemetry.clips.length === 0}
              onClick={onRestartClip}
            >
              <RotateCcw size={12} aria-hidden="true" />
              Reiniciar
            </button>
            <button
              type="button"
              className={`${styles.ctrlBtn} ${forceLoop ? styles.ctrlBtnActive : ''}`}
              onClick={onToggleForceLoop}
              title="Repetir continuamente inclusive clipes one-shot (atacar, dano, morrer)"
            >
              Loop: {forceLoop ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className={`${styles.ctrlBtn} ${autoCycle ? styles.ctrlBtnActive : ''}`}
              disabled={telemetry.clips.length <= 1}
              onClick={onToggleAutoCycle}
              title="Alternar automaticamente por todos os clipes a cada 2,2s"
            >
              Ciclo Auto: {autoCycle ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className={styles.pillGroup} role="group" aria-label="Velocidade da animação">
            {STUDIO_SPEED_PRESETS.map((speed) => (
              <button
                key={speed}
                type="button"
                className={`${styles.pillBtn} ${
                  playbackSpeed === speed ? styles.pillBtnActive : ''
                }`}
                onClick={() => onChangePlaybackSpeed(speed)}
              >
                {speed}x
              </button>
            ))}
          </div>
        </div>

        <div className={styles.timelineRow}>
          <span className={styles.timeReadout}>{formatTimeSec(currentTimeSec)}</span>
          <input
            type="range"
            className={styles.scrubber}
            min={0}
            max={durationSec > 0 ? durationSec : 1}
            step={0.01}
            value={Math.min(currentTimeSec, durationSec || 1)}
            disabled={durationSec <= 0}
            aria-label="Linha do tempo da animação"
            onChange={(e) => onScrub(Number(e.target.value))}
          />
          <span className={styles.timeReadout}>{formatTimeSec(durationSec)}</span>
        </div>
      </div>
    </div>
  )
})
