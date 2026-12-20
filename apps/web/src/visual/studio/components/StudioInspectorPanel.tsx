import { memo, type ReactNode } from 'react'
import type { EquipmentStance } from '../../survivors/GltfSurvivorModel'
import { PipelineQaPanel } from '../PipelineQaPanel'
import {
  STUDIO_VISUAL_STATES,
  formatTimeSec,
  type ClipCoverageReport,
  type StudioLoadoutPreset,
  type StudioModelEntry,
  type StudioModelTelemetry,
  type StudioRightTab,
  type StudioVisualStateOption,
} from '../studioCatalog'
import styles from '../DebugStudio.module.css'
import { StudioLoadoutBar } from './StudioLoadoutBar'

export interface StudioInspectorPanelProps {
  readonly activeTab: StudioRightTab
  readonly selectedModel: StudioModelEntry
  readonly selectedClipName: string | null
  readonly telemetry: StudioModelTelemetry
  readonly availableClipSet: ReadonlySet<string>
  readonly coverage: ClipCoverageReport
  readonly loadoutPresets: readonly StudioLoadoutPreset[]
  readonly rightHandItem: string
  readonly leftHandItem: string
  readonly activeStance: EquipmentStance
  readonly weaponTestClip: string
  readonly stanceBadge: ReactNode
  readonly showSkeleton: boolean
  readonly showWireframe: boolean
  readonly showBounds: boolean
  readonly showGrid: boolean
  readonly showBase: boolean
  readonly hidePresentationNodes: boolean
  readonly onSelectModel: (modelId: string) => void
  readonly onSelectClip: (clipName: string) => void
  readonly onSelectVisualState: (opt: StudioVisualStateOption) => void
  readonly onApplyLoadoutPreset: (preset: StudioLoadoutPreset) => void
  readonly onTestWeaponAnimation: () => void
  readonly onChangeRightHand: (itemId: string) => void
  readonly onChangeLeftHand: (itemId: string) => void
  readonly onClearLoadout: () => void
  readonly onToggleSkeleton: () => void
  readonly onToggleWireframe: () => void
  readonly onToggleBounds: () => void
  readonly onToggleGrid: () => void
  readonly onToggleBase: () => void
  readonly onToggleHidePresentationNodes: () => void
}

export const StudioInspectorPanel = memo(function StudioInspectorPanel({
  activeTab,
  selectedModel,
  selectedClipName,
  telemetry,
  availableClipSet,
  coverage,
  loadoutPresets,
  rightHandItem,
  leftHandItem,
  activeStance,
  weaponTestClip,
  stanceBadge,
  showSkeleton,
  showWireframe,
  showBounds,
  showGrid,
  showBase,
  hidePresentationNodes,
  onSelectModel,
  onSelectClip,
  onSelectVisualState,
  onApplyLoadoutPreset,
  onTestWeaponAnimation,
  onChangeRightHand,
  onChangeLeftHand,
  onClearLoadout,
  onToggleSkeleton,
  onToggleWireframe,
  onToggleBounds,
  onToggleGrid,
  onToggleBase,
  onToggleHidePresentationNodes,
}: StudioInspectorPanelProps) {
  return (
    <div
      role="complementary"
      className={styles.sidebarRight}
      aria-label="Inspetor de animações e diagnóstico"
    >
      {activeTab === 'pipeline' ? (
        <PipelineQaPanel
          selectedModelId={selectedModel.id}
          selectedClipName={selectedClipName}
          onSelectModel={onSelectModel}
          onSelectClip={onSelectClip}
        />
      ) : (
        <>
          {/* Estados Visuais do Jogo */}
          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <h3 className={styles.panelTitle}>Estados Visuais</h3>
              <span className={styles.panelCount}>
                {coverage.present.length}/{selectedModel.expectedClips.length}
              </span>
            </div>
            <div className={styles.stateGrid}>
              {STUDIO_VISUAL_STATES.map((opt) => {
                const exists = availableClipSet.has(opt.clipName.toLowerCase())
                const active = selectedClipName?.toLowerCase() === opt.clipName.toLowerCase()
                return (
                  <button
                    key={opt.state}
                    type="button"
                    className={`${styles.stateBtn} ${
                      active ? styles.stateBtnActive : ''
                    } ${!exists ? styles.stateBtnMissing : ''}`}
                    onClick={() => onSelectVisualState(opt)}
                  >
                    <span className={styles.stateBtnLabel}>
                      {exists ? '✓ ' : '✕ '}
                      {opt.label}
                    </span>
                    <span className={styles.stateBtnClip}>{opt.clipName}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Lista Bruta de Clipes no GLB */}
          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <h3 className={styles.panelTitle}>Clipes no Arquivo GLB</h3>
              <span className={styles.panelCount}>{telemetry.clips.length}</span>
            </div>
            {telemetry.clips.length === 0 ? (
              <span className={styles.pathText}>Nenhum clipe de animação encontrado.</span>
            ) : (
              <div className={styles.clipList}>
                {telemetry.clips.map((clip) => {
                  const active = selectedClipName?.toLowerCase() === clip.name.toLowerCase()
                  return (
                    <button
                      key={clip.name}
                      type="button"
                      className={`${styles.clipRow} ${active ? styles.clipRowActive : ''}`}
                      onClick={() => onSelectClip(clip.name)}
                    >
                      <span className={styles.clipName}>{clip.name}</span>
                      <span className={styles.clipMeta}>
                        {formatTimeSec(clip.duration)} · {clip.tracks}t
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Equipamentos nas Mãos e Postura Ativa (Heróis) */}
          {selectedModel.kind === 'hero' ? (
            <StudioLoadoutBar
              presets={loadoutPresets}
              rightHandItem={rightHandItem}
              leftHandItem={leftHandItem}
              activeStance={activeStance}
              weaponTestClip={weaponTestClip}
              canTestWeaponAnimation={telemetry.clips.length > 0}
              stanceBadge={stanceBadge}
              onApplyPreset={onApplyLoadoutPreset}
              onTestWeaponAnimation={onTestWeaponAnimation}
              onChangeRightHand={onChangeRightHand}
              onChangeLeftHand={onChangeLeftHand}
              onClear={onClearLoadout}
            />
          ) : null}

          {/* Overlays de Debug Visual */}
          <div className={styles.panelCard}>
            <h3 className={styles.panelTitle}>Depuração Visual</h3>
            <div className={styles.toggleGrid}>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${showSkeleton ? styles.ctrlBtnActive : ''}`}
                onClick={onToggleSkeleton}
              >
                Esqueleto
              </button>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${showWireframe ? styles.ctrlBtnActive : ''}`}
                onClick={onToggleWireframe}
              >
                Wireframe
              </button>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${showBounds ? styles.ctrlBtnActive : ''}`}
                onClick={onToggleBounds}
              >
                Bounding Box
              </button>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${showGrid ? styles.ctrlBtnActive : ''}`}
                onClick={onToggleGrid}
              >
                Grade / Eixos
              </button>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${showBase ? styles.ctrlBtnActive : ''}`}
                onClick={onToggleBase}
              >
                Base Mesa
              </button>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${
                  hidePresentationNodes ? styles.ctrlBtnActive : ''
                }`}
                onClick={onToggleHidePresentationNodes}
                title="Oculta nós soltos de apresentação (como Espada/Arco embutidos no GLB)"
              >
                Modo Jogo
              </button>
            </div>
          </div>

          {/* Diagnóstico e Cobertura de Clipes */}
          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <h3 className={styles.panelTitle}>Validação & Telemetria</h3>
              <span className={styles.panelCount}>
                {Math.round(coverage.coverageRatio * 100)}%
              </span>
            </div>

            <div className={styles.coverageRow}>
              {coverage.present.map((name) => (
                <span key={name} className={styles.badgeOk}>
                  ✓ {name}
                </span>
              ))}
              {coverage.missing.map((name) => (
                <span key={name} className={styles.badgeMiss}>
                  ✕ {name}
                </span>
              ))}
              {coverage.extra.map((name) => (
                <span key={name} className={styles.badgeExtra}>
                  + {name}
                </span>
              ))}
            </div>

            <div className={styles.telemetryGrid}>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Malhas</span>
                <span className={styles.statValue}>{telemetry.meshCount}</span>
              </div>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Triângulos</span>
                <span className={styles.statValue}>
                  {telemetry.triangleCount.toLocaleString('pt-BR')}
                </span>
              </div>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Ossos</span>
                <span className={styles.statValue}>{telemetry.boneCount}</span>
              </div>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Dimensões (L×A×P)</span>
                <span className={styles.statValue}>
                  {telemetry.boundingBox
                    ? `${telemetry.boundingBox.width}×${telemetry.boundingBox.height}×${telemetry.boundingBox.depth}`
                    : '—'}
                </span>
              </div>
            </div>

            {telemetry.foundBones.length > 0 ? (
              <div className={styles.pathText}>
                Ossos chave: {telemetry.foundBones.join(', ')}
              </div>
            ) : null}

            <div className={styles.pathText}>Modelo: {telemetry.modelUrl || '—'}</div>
            {telemetry.animationUrl ? (
              <div className={styles.pathText}>Animações: {telemetry.animationUrl}</div>
            ) : null}
          </div>
        </>
      )}
    </div>
  )
})
