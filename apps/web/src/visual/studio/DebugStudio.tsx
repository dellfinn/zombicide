import { useCallback, useMemo } from 'react'
import { GameplayLoopSimulator } from './GameplayLoopSimulator'
import {
  StudioInspectorPanel,
  StudioModelSidebar,
  StudioTopBar,
  StudioViewport,
} from './components'
import {
  useStudioAnimationState,
  useStudioLoadout,
  useStudioSelection,
  useStudioViewportControls,
} from './hooks'
import { resolveWeaponTestClip, type StudioLoadoutPreset } from './studioCatalog'
import styles from './DebugStudio.module.css'

export interface DebugStudioProps {
  readonly initialModelId?: string | null
  readonly onBack: () => void
}

export type { StudioLoadoutPreset }

export const STUDIO_LOADOUT_PRESETS: readonly StudioLoadoutPreset[] = [
  { id: 'unarmed', label: 'Desarmado', rightHandItem: '', leftHandItem: '', expectedStance: 'unarmed' },
  { id: 'sword', label: 'Espada', rightHandItem: 'espada', leftHandItem: '', expectedStance: 'sword_1h' },
  {
    id: 'sword-shield',
    label: 'Espada + Escudo',
    rightHandItem: 'espada',
    leftHandItem: 'escudo',
    expectedStance: 'sword_shield',
  },
  {
    id: 'longsword',
    label: 'Espada Longa',
    rightHandItem: 'espada-longa',
    leftHandItem: '',
    expectedStance: 'heavy_2h',
  },
  { id: 'dagger', label: 'Adaga', rightHandItem: 'adaga', leftHandItem: '', expectedStance: 'sword_1h' },
  {
    id: 'dual-daggers',
    label: 'Adagas Duplas',
    rightHandItem: 'adaga',
    leftHandItem: 'adaga',
    expectedStance: 'sword_1h',
  },
  { id: 'axe', label: 'Machado', rightHandItem: 'machado', leftHandItem: '', expectedStance: 'sword_1h' },
  { id: 'hammer', label: 'Martelo', rightHandItem: 'martelo', leftHandItem: '', expectedStance: 'heavy_2h' },
  { id: 'short-bow', label: 'Arco Curto', rightHandItem: 'arco-curto', leftHandItem: '', expectedStance: 'bow' },
  { id: 'long-bow', label: 'Arco Longo', rightHandItem: 'arco-longo', leftHandItem: '', expectedStance: 'bow' },
  { id: 'crossbow', label: 'Besta', rightHandItem: 'besta', leftHandItem: '', expectedStance: 'crossbow' },
  {
    id: 'hand-crossbow',
    label: 'Besta de Mão',
    rightHandItem: 'besta-de-mao',
    leftHandItem: '',
    expectedStance: 'crossbow',
  },
  {
    id: 'repeating-crossbow',
    label: 'Besta de Repetição',
    rightHandItem: 'besta-de-repeticao',
    leftHandItem: '',
    expectedStance: 'crossbow',
  },
  {
    id: 'orc-crossbow',
    label: 'Besta Orc',
    rightHandItem: 'besta-orc',
    leftHandItem: '',
    expectedStance: 'crossbow',
  },
  { id: 'magic', label: 'Magia', rightHandItem: 'grimorio', leftHandItem: '', expectedStance: 'magic' },
  {
    id: 'spell-scroll',
    label: 'Feitiço (Pergaminho)',
    rightHandItem: 'pergaminho-feitico',
    leftHandItem: '',
    expectedStance: 'magic',
  },
  {
    id: 'torch-bile',
    label: 'Tocha + Bile',
    rightHandItem: 'tocha',
    leftHandItem: 'bilis-de-dragao',
    expectedStance: 'magic',
  },
]

export function DebugStudio({ initialModelId, onBack }: DebugStudioProps) {
  const { selectedModel, activeTab, setActiveTab, selectModel } =
    useStudioSelection(initialModelId)
  const loadout = useStudioLoadout(selectedModel)
  const animation = useStudioAnimationState(selectedModel)
  const viewport = useStudioViewportControls()

  const { activeStance, activeStanceLabel, applyPreset, resetForModel: resetLoadout } = loadout
  const { setIsPlaying, handleReplayClip, resetForModel: resetAnimation } = animation

  const weaponTestResolution = useMemo(
    () => resolveWeaponTestClip(loadout.equippedItemIds, animation.availableClipNames),
    [loadout.equippedItemIds, animation.availableClipNames],
  )

  const handleTestWeaponAnimation = useCallback(() => {
    handleReplayClip(weaponTestResolution.resolvedClip)
  }, [handleReplayClip, weaponTestResolution.resolvedClip])

  const handleSelectModel = useCallback(
    (modelId: string) => {
      const next = selectModel(modelId)
      resetLoadout(next)
      resetAnimation()
    },
    [selectModel, resetLoadout, resetAnimation],
  )

  const handleApplyLoadoutPreset = useCallback(
    (preset: StudioLoadoutPreset) => {
      applyPreset(preset)
      setIsPlaying(true)
    },
    [applyPreset, setIsPlaying],
  )

  const stanceBadge = useMemo(
    () => (
      <div className={styles.statBox} aria-live="polite" data-testid="studio-active-stance">
        <span className={styles.statLabel}>Postura Derivada</span>
        <span className={styles.statValue}>Postura: {activeStanceLabel}</span>
      </div>
    ),
    [activeStanceLabel],
  )

  return (
    <div
      role="main"
      className={styles.studioShell}
      aria-label="Debug Studio 3D de Personagens e Animações"
    >
      <StudioTopBar
        activeTab={activeTab}
        cameraPreset={viewport.cameraPreset}
        lightingPreset={viewport.lightingPreset}
        autoRotate={viewport.autoRotate}
        onBack={onBack}
        onSelectTab={setActiveTab}
        onSelectCameraPreset={viewport.selectCameraPreset}
        onSelectLightingPreset={viewport.setLightingPreset}
        onToggleAutoRotate={viewport.toggleAutoRotate}
        onResetCamera={viewport.resetCamera}
      />

      {activeTab === 'simulator' ? (
        <GameplayLoopSimulator />
      ) : (
        <div
          className={`${styles.workspace} ${activeTab === 'pipeline' ? styles.workspacePipeline : ''}`}
        >
          <StudioModelSidebar
            selectedModelId={selectedModel.id}
            onSelectModel={handleSelectModel}
          />

          <StudioViewport
            model={selectedModel}
            selectedClipName={animation.selectedClipName}
            activeStance={activeStance}
            activeStanceLabel={activeStanceLabel}
            equippedItemIds={loadout.equippedItemIds}
            isPlaying={animation.isPlaying}
            forceLoop={animation.forceLoop}
            autoCycle={animation.autoCycle}
            playbackSpeed={animation.playbackSpeed}
            currentTimeSec={animation.currentTimeSec}
            durationSec={animation.durationSec}
            seekTimeSec={animation.seekTimeSec}
            seekVersion={animation.seekVersion}
            clipReplayVersion={animation.clipReplayVersion}
            telemetry={animation.telemetry}
            hidePresentationNodes={viewport.hidePresentationNodes}
            showBase={viewport.showBase}
            showGrid={viewport.showGrid}
            showSkeleton={viewport.showSkeleton}
            showWireframe={viewport.showWireframe}
            showBounds={viewport.showBounds}
            autoRotate={viewport.autoRotate}
            lightingPreset={viewport.lightingPreset}
            cameraPreset={viewport.cameraPreset}
            cameraResetVersion={viewport.cameraResetVersion}
            onTelemetryChange={animation.handleTelemetryChange}
            onPlaybackProgress={animation.handlePlaybackProgress}
            onClipEnded={animation.handleClipEnded}
            onTogglePlay={animation.togglePlay}
            onStepFrame={animation.handleStepFrame}
            onRestartClip={animation.handleRestartClip}
            onToggleForceLoop={animation.toggleForceLoop}
            onToggleAutoCycle={animation.toggleAutoCycle}
            onChangePlaybackSpeed={animation.setPlaybackSpeed}
            onScrub={animation.handleScrub}
          />

          <StudioInspectorPanel
            activeTab={activeTab}
            selectedModel={selectedModel}
            selectedClipName={animation.selectedClipName}
            telemetry={animation.telemetry}
            availableClipSet={animation.availableClipSet}
            coverage={animation.coverage}
            loadoutPresets={STUDIO_LOADOUT_PRESETS}
            rightHandItem={loadout.rightHandItem}
            leftHandItem={loadout.leftHandItem}
            activeStance={activeStance}
            weaponTestClip={weaponTestResolution.resolvedClip}
            stanceBadge={stanceBadge}
            showSkeleton={viewport.showSkeleton}
            showWireframe={viewport.showWireframe}
            showBounds={viewport.showBounds}
            showGrid={viewport.showGrid}
            showBase={viewport.showBase}
            hidePresentationNodes={viewport.hidePresentationNodes}
            onSelectModel={handleSelectModel}
            onSelectClip={animation.handleSelectClip}
            onSelectVisualState={animation.handleSelectVisualState}
            onApplyLoadoutPreset={handleApplyLoadoutPreset}
            onTestWeaponAnimation={handleTestWeaponAnimation}
            onChangeRightHand={loadout.setRightHandItem}
            onChangeLeftHand={loadout.setLeftHandItem}
            onClearLoadout={loadout.clearLoadout}
            onToggleSkeleton={viewport.toggleShowSkeleton}
            onToggleWireframe={viewport.toggleShowWireframe}
            onToggleBounds={viewport.toggleShowBounds}
            onToggleGrid={viewport.toggleShowGrid}
            onToggleBase={viewport.toggleShowBase}
            onToggleHidePresentationNodes={viewport.toggleHidePresentationNodes}
          />
        </div>
      )}
    </div>
  )
}
