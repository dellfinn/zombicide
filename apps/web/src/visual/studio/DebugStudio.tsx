import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, Play, RefreshCw, RotateCcw, Sparkles } from '../icons'
import { GameLoadingOverlay } from '../ui/GameLoadingOverlay'
import {
  EQUIPMENT_STANCE_LABELS,
  type EquipmentStance,
} from '../survivors/GltfSurvivorModel'
import { GameplayLoopSimulator } from './GameplayLoopSimulator'
import { PipelineQaPanel } from './PipelineQaPanel'
import { StudioViewport3D } from './StudioViewport3D'
import {
  STUDIO_CAMERA_PRESETS,
  STUDIO_EQUIPMENT_GROUPS,
  STUDIO_LIGHTING_PRESETS,
  STUDIO_MODELS,
  STUDIO_SPEED_PRESETS,
  STUDIO_VISUAL_STATES,
  buildStudioUrl,
  evaluateClipCoverage,
  filterStudioModels,
  formatTimeSec,
  getStudioModelById,
  parseStudioTabFromSearch,
  resolveStudioEquipmentStance,
  resolveWeaponTestClip,
  type StudioCameraPresetId,
  type StudioCategoryFilter,
  type StudioLightingPresetId,
  type StudioLoadoutPreset,
  type StudioModelTelemetry,
  type StudioRightTab,
} from './studioCatalog'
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

const FRAME_STEP_SEC = 1 / 30

export function DebugStudio({ initialModelId, onBack }: DebugStudioProps) {
  const [selectedModelId, setSelectedModelId] = useState<string>(
    () => getStudioModelById(initialModelId).id,
  )
  const [activeTab, setActiveTab] = useState<StudioRightTab>(() =>
    typeof window !== 'undefined' ? parseStudioTabFromSearch(window.location.search) : 'inspector',
  )
  const [categoryFilter, setCategoryFilter] = useState<StudioCategoryFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const selectedModel = useMemo(
    () => getStudioModelById(selectedModelId),
    [selectedModelId],
  )

  const filteredModels = useMemo(
    () => filterStudioModels(STUDIO_MODELS, categoryFilter, searchQuery),
    [categoryFilter, searchQuery],
  )

  const heroCount = useMemo(
    () => STUDIO_MODELS.filter((m) => m.kind === 'hero').length,
    [],
  )
  const enemyCount = STUDIO_MODELS.length - heroCount

  // Equipamentos das mãos (heróis)
  const [rightHandItem, setRightHandItem] = useState<string>(
    () => selectedModel.defaultEquipmentIds[0] ?? '',
  )
  const [leftHandItem, setLeftHandItem] = useState<string>(
    () => selectedModel.defaultEquipmentIds[1] ?? '',
  )

  // Controles de animação
  const [selectedClipName, setSelectedClipName] = useState<string | null>('repouso')
  const [isPlaying, setIsPlaying] = useState(true)
  const [forceLoop, setForceLoop] = useState(true)
  const [autoCycle, setAutoCycle] = useState(false)
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1)
  const [currentTimeSec, setCurrentTimeSec] = useState(0)
  const [durationSec, setDurationSec] = useState(0)
  const [seekTimeSec, setSeekTimeSec] = useState<number | null>(null)
  const [seekVersion, setSeekVersion] = useState(0)
  const [clipReplayVersion, setClipReplayVersion] = useState(0)

  // Controles de câmera e debug visual
  const [cameraPreset, setCameraPreset] = useState<StudioCameraPresetId>('front')
  const [cameraResetVersion, setCameraResetVersion] = useState(0)
  const [lightingPreset, setLightingPreset] = useState<StudioLightingPresetId>('studio')
  const [autoRotate, setAutoRotate] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [showBase, setShowBase] = useState(true)
  const [showSkeleton, setShowSkeleton] = useState(false)
  const [showWireframe, setShowWireframe] = useState(false)
  const [showBounds, setShowBounds] = useState(false)
  const [hidePresentationNodes, setHidePresentationNodes] = useState(true)

  const [telemetry, setTelemetry] = useState<StudioModelTelemetry>({
    status: 'loading',
    clips: [],
    meshCount: 0,
    triangleCount: 0,
    boneCount: 0,
    foundBones: [],
    boundingBox: null,
    modelUrl: '',
  })

  // Sincroniza URL (?modelo=<id>&aba=pipeline) ao trocar personagem ou aba
  useEffect(() => {
    if (typeof window === 'undefined') return
    const targetUrl = buildStudioUrl(selectedModel.id, activeTab)
    const current = `${window.location.pathname}${window.location.search}`
    if (current !== targetUrl) {
      window.history.replaceState(
        { studio: true, modelId: selectedModel.id, tab: activeTab },
        '',
        targetUrl,
      )
    }
    const tabSuffix =
      activeTab === 'pipeline'
        ? ' (Pipeline QA)'
        : activeTab === 'simulator'
          ? ' (Simulador Loop)'
          : ''
    document.title = `Debug Studio 3D · ${selectedModel.label}${tabSuffix} — Vigília de Cinzas`
  }, [selectedModel.id, selectedModel.label, activeTab])

  // Reseta equipamentos padrão e animação ao trocar de personagem
  const handleSelectModel = useCallback((modelId: string) => {
    const next = getStudioModelById(modelId)
    setSelectedModelId(next.id)
    setRightHandItem(next.defaultEquipmentIds[0] ?? '')
    setLeftHandItem(next.defaultEquipmentIds[1] ?? '')
    setSelectedClipName('repouso')
    setIsPlaying(true)
    setAutoCycle(false)
    setCurrentTimeSec(0)
    setSeekTimeSec(null)
  }, [])

  // Quando o modelo carrega, garante que selectedClipName exista na lista de clipes
  const handleTelemetryChange = useCallback((next: StudioModelTelemetry) => {
    setTelemetry(next)
    if (next.status === 'loaded' && next.clips.length > 0) {
      setSelectedClipName((prev) => {
        if (prev && next.clips.some((c) => c.name.toLowerCase() === prev.toLowerCase())) {
          return prev
        }
        const idle = next.clips.find((c) => c.name.toLowerCase() === 'repouso')
        return idle ? idle.name : next.clips[0].name
      })
    }
  }, [])

  // Auto-cycle entre todos os clipes carregados para validação rápida
  useEffect(() => {
    if (!autoCycle || telemetry.clips.length <= 1) return
    const timer = window.setInterval(() => {
      setSelectedClipName((prev) => {
        const idx = telemetry.clips.findIndex(
          (c) => prev && c.name.toLowerCase() === prev.toLowerCase(),
        )
        const nextIdx = (idx + 1) % telemetry.clips.length
        return telemetry.clips[nextIdx].name
      })
      setIsPlaying(true)
    }, 2200)
    return () => window.clearInterval(timer)
  }, [autoCycle, telemetry.clips])

  // Atalho de teclado Espaço para Play/Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT')) return
      if (e.code === 'Space') {
        e.preventDefault()
        setIsPlaying((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handlePlaybackProgress = useCallback((time: number, dur: number) => {
    setCurrentTimeSec(time)
    setDurationSec(dur)
  }, [])

  const triggerSeek = useCallback(
    (nextTime: number) => {
      const clamped = Math.max(0, Math.min(nextTime, durationSec || 0))
      setSeekTimeSec(clamped)
      setSeekVersion((v) => v + 1)
      setCurrentTimeSec(clamped)
    },
    [durationSec],
  )

  const handleStepFrame = useCallback(
    (direction: -1 | 1) => {
      setIsPlaying(false)
      triggerSeek(currentTimeSec + direction * FRAME_STEP_SEC)
    },
    [currentTimeSec, triggerSeek],
  )

  const handleRestartClip = useCallback(() => {
    triggerSeek(0)
    setIsPlaying(true)
  }, [triggerSeek])

  const equippedItemIds = useMemo(
    () => [rightHandItem, leftHandItem].filter(Boolean),
    [rightHandItem, leftHandItem],
  )

  const activeStance = useMemo<EquipmentStance>(
    () =>
      selectedModel.kind === 'hero'
        ? resolveStudioEquipmentStance(equippedItemIds)
        : 'unarmed',
    [selectedModel.kind, equippedItemIds],
  )

  const activeStanceLabel = `${EQUIPMENT_STANCE_LABELS[activeStance]} (${activeStance})`

  const handleApplyLoadoutPreset = useCallback((preset: StudioLoadoutPreset) => {
    setRightHandItem(preset.rightHandItem)
    setLeftHandItem(preset.leftHandItem)
    setIsPlaying(true)
  }, [])

  const availableClipNames = useMemo(
    () => telemetry.clips.map((c) => c.name),
    [telemetry.clips],
  )

  const availableClipSet = useMemo(
    () => new Set(availableClipNames.map((n) => n.toLowerCase())),
    [availableClipNames],
  )

  const weaponTestResolution = useMemo(
    () => resolveWeaponTestClip(equippedItemIds, availableClipNames),
    [equippedItemIds, availableClipNames],
  )

  const handleTestWeaponAnimation = useCallback(() => {
    setAutoCycle(false)
    setSelectedClipName(weaponTestResolution.resolvedClip)
    setSeekTimeSec(0)
    setCurrentTimeSec(0)
    setClipReplayVersion((v) => v + 1)
    setIsPlaying(true)
  }, [weaponTestResolution.resolvedClip])

  const coverage = useMemo(
    () => evaluateClipCoverage(selectedModel.expectedClips, availableClipNames),
    [selectedModel.expectedClips, availableClipNames],
  )

  return (
    <div role="main" className={styles.studioShell} aria-label="Debug Studio 3D de Personagens e Animações">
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
                  onClick={() => {
                    setCameraPreset(preset.id)
                    setCameraResetVersion((v) => v + 1)
                  }}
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
                  onClick={() => setLightingPreset(preset.id)}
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
              onClick={() => setActiveTab('inspector')}
            >
              Inspetor 3D
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pipeline'}
              className={`${styles.pillBtn} ${activeTab === 'pipeline' ? styles.pillBtnActive : ''}`}
              onClick={() => setActiveTab('pipeline')}
            >
              Pipeline 3D · QA
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'simulator'}
              className={`${styles.pillBtn} ${activeTab === 'simulator' ? styles.pillBtnActive : ''}`}
              onClick={() => setActiveTab('simulator')}
            >
              Simulador Loop
            </button>
          </div>
          {activeTab !== 'simulator' ? (
            <>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${autoRotate ? styles.ctrlBtnActive : ''}`}
                onClick={() => setAutoRotate((v) => !v)}
              >
                <RefreshCw size={12} aria-hidden="true" />
                Girar 360°
              </button>
              <button
                type="button"
                className={styles.ctrlBtn}
                onClick={() => setCameraResetVersion((v) => v + 1)}
                title="Resetar posição da câmera"
              >
                <RotateCcw size={12} aria-hidden="true" />
                Reset Câmera
              </button>
            </>
          ) : null}
        </div>
      </div>

      {activeTab === 'simulator' ? (
        <GameplayLoopSimulator />
      ) : (
      <div className={`${styles.workspace} ${activeTab === 'pipeline' ? styles.workspacePipeline : ''}`}>
        {/* COLUNA ESQUERDA: CATÁLOGO DE MODELOS */}
        <div role="complementary" className={styles.sidebarLeft} aria-label="Catálogo de modelos">
          <div className={styles.sidebarHeader}>
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Buscar herói ou zumbi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Buscar modelo"
            />
            <div className={styles.filterTabs} role="tablist" aria-label="Filtrar categoria">
              <button
                type="button"
                role="tab"
                aria-selected={categoryFilter === 'all'}
                className={`${styles.pillBtn} ${
                  categoryFilter === 'all' ? styles.pillBtnActive : ''
                }`}
                onClick={() => setCategoryFilter('all')}
              >
                Todos ({STUDIO_MODELS.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={categoryFilter === 'hero'}
                className={`${styles.pillBtn} ${
                  categoryFilter === 'hero' ? styles.pillBtnActive : ''
                }`}
                onClick={() => setCategoryFilter('hero')}
              >
                Heróis ({heroCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={categoryFilter === 'enemy'}
                className={`${styles.pillBtn} ${
                  categoryFilter === 'enemy' ? styles.pillBtnActive : ''
                }`}
                onClick={() => setCategoryFilter('enemy')}
              >
                Zumbis ({enemyCount})
              </button>
            </div>
          </div>

          <div className={styles.modelList}>
            {filteredModels.map((entry) => {
              const active = entry.id === selectedModel.id
              return (
                <button
                  key={entry.id}
                  type="button"
                  className={`${styles.modelItem} ${active ? styles.modelItemActive : ''}`}
                  onClick={() => handleSelectModel(entry.id)}
                >
                  <div className={styles.modelItemMeta}>
                    <span className={styles.modelItemName}>{entry.label}</span>
                    <span className={styles.modelItemSub}>
                      {entry.subtitle}
                      {entry.manifest.heightMeters ? ` · ${entry.manifest.heightMeters}m` : ''}
                    </span>
                  </div>
                  <span
                    className={`${styles.kindTag} ${
                      entry.kind === 'hero' ? styles.kindHero : styles.kindEnemy
                    }`}
                  >
                    {entry.kind === 'hero' ? 'Herói' : 'Zumbi'}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* COLUNA CENTRAL: PALCO 3D + TIMELINE DE ANIMAÇÃO */}
        <div role="region" className={styles.stageColumn} aria-label="Visualizador 3D">
          <div className={styles.viewportWrap}>
            <div className={styles.viewportOverlayTop}>
              <div className={styles.overlayCard}>
                <h2 className={styles.overlayModelTitle}>{selectedModel.label}</h2>
                <span className={styles.overlayModelSub}>
                  {selectedModel.subtitle} · Clipe ativo:{' '}
                  <strong>{selectedClipName ?? 'nenhum'}</strong>
                  {selectedModel.kind === 'hero' ? (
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
                model={selectedModel}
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
                onTelemetryChange={handleTelemetryChange}
                onPlaybackProgress={handlePlaybackProgress}
                onClipEnded={() => {
                  if (!forceLoop) setIsPlaying(false)
                }}
              />
            </div>

            {telemetry.status === 'loading' ? (
              <GameLoadingOverlay
                variant="overlay"
                title={`Carregando ${selectedModel.label}...`}
                subtitle={selectedModel.subtitle}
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
                  onClick={() => setIsPlaying((p) => !p)}
                >
                  <Play size={12} aria-hidden="true" />
                  {isPlaying ? 'Pausar' : 'Reproduzir'}
                </button>
                <button
                  type="button"
                  className={styles.ctrlBtn}
                  disabled={telemetry.clips.length === 0}
                  onClick={() => handleStepFrame(-1)}
                  title="Voltar 1 quadro (30fps)"
                >
                  −1f
                </button>
                <button
                  type="button"
                  className={styles.ctrlBtn}
                  disabled={telemetry.clips.length === 0}
                  onClick={() => handleStepFrame(1)}
                  title="Avançar 1 quadro (30fps)"
                >
                  +1f
                </button>
                <button
                  type="button"
                  className={styles.ctrlBtn}
                  disabled={telemetry.clips.length === 0}
                  onClick={handleRestartClip}
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  Reiniciar
                </button>
                <button
                  type="button"
                  className={`${styles.ctrlBtn} ${forceLoop ? styles.ctrlBtnActive : ''}`}
                  onClick={() => setForceLoop((v) => !v)}
                  title="Repetir continuamente inclusive clipes one-shot (atacar, dano, morrer)"
                >
                  Loop: {forceLoop ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  className={`${styles.ctrlBtn} ${autoCycle ? styles.ctrlBtnActive : ''}`}
                  disabled={telemetry.clips.length <= 1}
                  onClick={() => setAutoCycle((v) => !v)}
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
                    onClick={() => setPlaybackSpeed(speed)}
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
                onChange={(e) => {
                  setIsPlaying(false)
                  triggerSeek(Number(e.target.value))
                }}
              />
              <span className={styles.timeReadout}>{formatTimeSec(durationSec)}</span>
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA: PIPELINE QA OU INSPETOR DE ANIMAÇÕES/TELEMETRIA */}
        <div role="complementary" className={styles.sidebarRight} aria-label="Inspetor de animações e diagnóstico">
          {activeTab === 'pipeline' ? (
            <PipelineQaPanel
              selectedModelId={selectedModel.id}
              selectedClipName={selectedClipName}
              onSelectModel={handleSelectModel}
              onSelectClip={(clipName) => {
                setAutoCycle(false)
                setSelectedClipName(clipName)
                setIsPlaying(true)
              }}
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
                const active =
                  selectedClipName?.toLowerCase() === opt.clipName.toLowerCase()
                return (
                  <button
                    key={opt.state}
                    type="button"
                    className={`${styles.stateBtn} ${
                      active ? styles.stateBtnActive : ''
                    } ${!exists ? styles.stateBtnMissing : ''}`}
                    onClick={() => {
                      setAutoCycle(false)
                      setSelectedClipName(opt.clipName)
                      if (opt.state === 'DEAD') {
                        setIsPlaying(false)
                        const clip = telemetry.clips.find(
                          (c) => c.name.toLowerCase() === opt.clipName.toLowerCase(),
                        )
                        if (clip) triggerSeek(clip.duration)
                      } else {
                        setIsPlaying(true)
                      }
                    }}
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
                  const active =
                    selectedClipName?.toLowerCase() === clip.name.toLowerCase()
                  return (
                    <button
                      key={clip.name}
                      type="button"
                      className={`${styles.clipRow} ${active ? styles.clipRowActive : ''}`}
                      onClick={() => {
                        setAutoCycle(false)
                        setSelectedClipName(clip.name)
                        setIsPlaying(true)
                      }}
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
            <div className={styles.panelCard}>
              <div className={styles.panelHeader}>
                <h3 className={styles.panelTitle}>Equipamentos (Ossos)</h3>
                <button
                  type="button"
                  className={styles.pillBtn}
                  onClick={() => {
                    setRightHandItem('')
                    setLeftHandItem('')
                  }}
                >
                  Limpar
                </button>
              </div>

              <div className={styles.statBox} aria-live="polite" data-testid="studio-active-stance">
                <span className={styles.statLabel}>Postura Derivada</span>
                <span className={styles.statValue}>Postura: {activeStanceLabel}</span>
              </div>

              <button
                type="button"
                className={`${styles.ctrlBtn} ${styles.ctrlBtnPrimary}`}
                data-testid="btn-test-weapon-animation"
                disabled={telemetry.clips.length === 0}
                onClick={handleTestWeaponAnimation}
                title={`Executa o clipe ${weaponTestResolution.resolvedClip} para a postura ${activeStance}`}
              >
                <Play size={12} aria-hidden="true" />
                Testar Animação da Arma ({weaponTestResolution.resolvedClip})
              </button>

              <div className={styles.toggleGrid} role="group" aria-label="Presets rápidos de equipamento">
                {STUDIO_LOADOUT_PRESETS.map((preset) => {
                  const isActivePreset =
                    rightHandItem === preset.rightHandItem &&
                    leftHandItem === preset.leftHandItem
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`${styles.ctrlBtn} ${isActivePreset ? styles.ctrlBtnActive : ''}`}
                      aria-pressed={isActivePreset}
                      data-testid={`preset-${preset.id}`}
                      onClick={() => handleApplyLoadoutPreset(preset)}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>

              <div className={styles.equipGrid}>
                <label className={styles.fieldLabel}>
                  Mão Direita (Slot 1)
                  <select
                    className={styles.selectInput}
                    data-testid="select-right-hand"
                    value={rightHandItem}
                    onChange={(e) => setRightHandItem(e.target.value)}
                  >
                    <option value="">— Sem equipamento —</option>
                    {STUDIO_EQUIPMENT_GROUPS.map((group) => (
                      <optgroup key={group.id} label={group.label}>
                        {group.options.map((eq) => (
                          <option key={eq.id} value={eq.id}>
                            {eq.label} ({eq.id})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>

                <label className={styles.fieldLabel}>
                  Mão Esquerda (Slot 2)
                  <select
                    className={styles.selectInput}
                    data-testid="select-left-hand"
                    value={leftHandItem}
                    onChange={(e) => setLeftHandItem(e.target.value)}
                  >
                    <option value="">— Sem equipamento —</option>
                    {STUDIO_EQUIPMENT_GROUPS.map((group) => (
                      <optgroup key={group.id} label={group.label}>
                        {group.options.map((eq) => (
                          <option key={eq.id} value={eq.id}>
                            {eq.label} ({eq.id})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          ) : null}

          {/* Overlays de Debug Visual */}
          <div className={styles.panelCard}>
            <h3 className={styles.panelTitle}>Depuração Visual</h3>
            <div className={styles.toggleGrid}>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${showSkeleton ? styles.ctrlBtnActive : ''}`}
                onClick={() => setShowSkeleton((v) => !v)}
              >
                Esqueleto
              </button>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${showWireframe ? styles.ctrlBtnActive : ''}`}
                onClick={() => setShowWireframe((v) => !v)}
              >
                Wireframe
              </button>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${showBounds ? styles.ctrlBtnActive : ''}`}
                onClick={() => setShowBounds((v) => !v)}
              >
                Bounding Box
              </button>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${showGrid ? styles.ctrlBtnActive : ''}`}
                onClick={() => setShowGrid((v) => !v)}
              >
                Grade / Eixos
              </button>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${showBase ? styles.ctrlBtnActive : ''}`}
                onClick={() => setShowBase((v) => !v)}
              >
                Base Mesa
              </button>
              <button
                type="button"
                className={`${styles.ctrlBtn} ${
                  hidePresentationNodes ? styles.ctrlBtnActive : ''
                }`}
                onClick={() => setHidePresentationNodes((v) => !v)}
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
      </div>
      )}
    </div>
  )
}
