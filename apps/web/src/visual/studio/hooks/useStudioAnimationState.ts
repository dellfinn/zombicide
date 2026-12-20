import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  evaluateClipCoverage,
  type ClipCoverageReport,
  type StudioModelEntry,
  type StudioModelTelemetry,
  type StudioVisualStateOption,
} from '../studioCatalog'
import {
  FRAME_STEP_SEC,
  clampSeekTime,
  resolveNextClipOnLoad,
  resolveNextCycleClip,
} from './studioStateHelpers'

const INITIAL_TELEMETRY: StudioModelTelemetry = {
  status: 'loading',
  clips: [],
  meshCount: 0,
  triangleCount: 0,
  boneCount: 0,
  foundBones: [],
  boundingBox: null,
  modelUrl: '',
}

export interface UseStudioAnimationStateResult {
  readonly selectedClipName: string | null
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
  readonly availableClipNames: readonly string[]
  readonly availableClipSet: ReadonlySet<string>
  readonly coverage: ClipCoverageReport
  readonly setIsPlaying: (playing: boolean) => void
  readonly togglePlay: () => void
  readonly toggleForceLoop: () => void
  readonly toggleAutoCycle: () => void
  readonly setPlaybackSpeed: (speed: number) => void
  readonly handleTelemetryChange: (next: StudioModelTelemetry) => void
  readonly handlePlaybackProgress: (time: number, dur: number) => void
  readonly triggerSeek: (nextTime: number) => void
  readonly handleScrub: (nextTime: number) => void
  readonly handleStepFrame: (direction: -1 | 1) => void
  readonly handleRestartClip: () => void
  readonly handleReplayClip: (clipName: string) => void
  readonly handleSelectClip: (clipName: string) => void
  readonly handleSelectVisualState: (opt: StudioVisualStateOption) => void
  readonly handleClipEnded: () => void
  readonly resetForModel: () => void
}

export function useStudioAnimationState(
  selectedModel: StudioModelEntry,
): UseStudioAnimationStateResult {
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
  const [telemetry, setTelemetry] = useState<StudioModelTelemetry>(INITIAL_TELEMETRY)

  // Quando o modelo carrega, garante que selectedClipName exista na lista de clipes
  const handleTelemetryChange = useCallback((next: StudioModelTelemetry) => {
    setTelemetry(next)
    if (next.status === 'loaded' && next.clips.length > 0) {
      setSelectedClipName((prev) => resolveNextClipOnLoad(prev, next.clips))
    }
  }, [])

  // Auto-cycle entre todos os clipes carregados para validação rápida
  useEffect(() => {
    if (!autoCycle || telemetry.clips.length <= 1) return
    const timer = window.setInterval(() => {
      setSelectedClipName((prev) => resolveNextCycleClip(prev, telemetry.clips))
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
      const clamped = clampSeekTime(nextTime, durationSec)
      setSeekTimeSec(clamped)
      setSeekVersion((v) => v + 1)
      setCurrentTimeSec(clamped)
    },
    [durationSec],
  )

  const handleScrub = useCallback(
    (nextTime: number) => {
      setIsPlaying(false)
      triggerSeek(nextTime)
    },
    [triggerSeek],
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

  const handleReplayClip = useCallback((clipName: string) => {
    setAutoCycle(false)
    setSelectedClipName(clipName)
    setSeekTimeSec(0)
    setCurrentTimeSec(0)
    setClipReplayVersion((v) => v + 1)
    setIsPlaying(true)
  }, [])

  const handleSelectClip = useCallback((clipName: string) => {
    setAutoCycle(false)
    setSelectedClipName(clipName)
    setIsPlaying(true)
  }, [])

  const handleSelectVisualState = useCallback(
    (opt: StudioVisualStateOption) => {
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
    },
    [telemetry.clips, triggerSeek],
  )

  const handleClipEnded = useCallback(() => {
    if (!forceLoop) setIsPlaying(false)
  }, [forceLoop])

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => !prev)
  }, [])

  const toggleForceLoop = useCallback(() => {
    setForceLoop((prev) => !prev)
  }, [])

  const toggleAutoCycle = useCallback(() => {
    setAutoCycle((prev) => !prev)
  }, [])

  const resetForModel = useCallback(() => {
    setSelectedClipName('repouso')
    setIsPlaying(true)
    setAutoCycle(false)
    setCurrentTimeSec(0)
    setSeekTimeSec(null)
  }, [])

  const availableClipNames = useMemo(
    () => telemetry.clips.map((c) => c.name),
    [telemetry.clips],
  )

  const availableClipSet = useMemo(
    () => new Set(availableClipNames.map((n) => n.toLowerCase())),
    [availableClipNames],
  )

  const coverage = useMemo(
    () => evaluateClipCoverage(selectedModel.expectedClips, availableClipNames),
    [selectedModel.expectedClips, availableClipNames],
  )

  return {
    selectedClipName,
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
    availableClipNames,
    availableClipSet,
    coverage,
    setIsPlaying,
    togglePlay,
    toggleForceLoop,
    toggleAutoCycle,
    setPlaybackSpeed,
    handleTelemetryChange,
    handlePlaybackProgress,
    triggerSeek,
    handleScrub,
    handleStepFrame,
    handleRestartClip,
    handleReplayClip,
    handleSelectClip,
    handleSelectVisualState,
    handleClipEnded,
    resetForModel,
  }
}
