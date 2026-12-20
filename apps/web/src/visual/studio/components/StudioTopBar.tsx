import { memo } from 'react'
import { ChevronLeft, RefreshCw, RotateCcw, Sparkles } from '../../icons'
import {
  STUDIO_CAMERA_PRESETS,
  STUDIO_LIGHTING_PRESETS,
  type StudioCameraPresetId,
  type StudioLightingPresetId,
  type StudioRightTab,
} from '../studioCatalog'
import styles from '../DebugStudio.module.css'

export interface StudioTopBarProps {
  readonly activeTab: StudioRightTab
  readonly cameraPreset: StudioCameraPresetId
  readonly lightingPreset: StudioLightingPresetId
  readonly autoRotate: boolean
  readonly onBack: () => void
  readonly onSelectTab: (tab: StudioRightTab) => void
  readonly onSelectCameraPreset: (preset: StudioCameraPresetId) => void
  readonly onSelectLightingPreset: (preset: StudioLightingPresetId) => void
  readonly onToggleAutoRotate: () => void
  readonly onResetCamera: () => void
}

export const StudioTopBar = memo(function StudioTopBar({
  activeTab,
  cameraPreset,
  lightingPreset,
  autoRotate,
  onBack,
  onSelectTab,
  onSelectCameraPreset,
  onSelectLightingPreset,
  onToggleAutoRotate,
  onResetCamera,
}: StudioTopBarProps) {
  return (
    <div role="banner" className={styles.topBar}>
      <div className={styles.topLeft}>
        <button type="button" className={styles.backBtn} onClick={onBack}>
          <ChevronLeft size={14} aria-hidden="true" />
          Voltar ao Jogo
        </button>
        <div className={styles.brandBlock}>
          <Sparkles size={16} color="#f5d58b" aria-hidden="true" />
          <h1 className={styles.brandTitle}>Debug Studio 3D</h1>
          <span className={styles.brandBadge}>Modelos & Animações</span>
        </div>
      </div>

      {activeTab !== 'simulator' ? (
        <div className={styles.topCenter}>
          <div className={styles.pillGroup} role="group" aria-label="Presets de câmera">
            {STUDIO_CAMERA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`${styles.pillBtn} ${
                  cameraPreset === preset.id ? styles.pillBtnActive : ''
                }`}
                onClick={() => onSelectCameraPreset(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className={styles.pillGroup} role="group" aria-label="Iluminação">
            {STUDIO_LIGHTING_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`${styles.pillBtn} ${
                  lightingPreset === preset.id ? styles.pillBtnActive : ''
                }`}
                onClick={() => onSelectLightingPreset(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className={styles.topRight}>
        <div className={styles.pillGroup} role="tablist" aria-label="Modo do Debug Studio">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inspector'}
            className={`${styles.pillBtn} ${activeTab === 'inspector' ? styles.pillBtnActive : ''}`}
            onClick={() => onSelectTab('inspector')}
          >
            Inspetor 3D
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pipeline'}
            className={`${styles.pillBtn} ${activeTab === 'pipeline' ? styles.pillBtnActive : ''}`}
            onClick={() => onSelectTab('pipeline')}
          >
            Pipeline 3D · QA
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'simulator'}
            className={`${styles.pillBtn} ${activeTab === 'simulator' ? styles.pillBtnActive : ''}`}
            onClick={() => onSelectTab('simulator')}
          >
            Simulador Loop
          </button>
        </div>
        {activeTab !== 'simulator' ? (
          <>
            <button
              type="button"
              className={`${styles.ctrlBtn} ${autoRotate ? styles.ctrlBtnActive : ''}`}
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
        ) : null}
      </div>
    </div>
  )
})
