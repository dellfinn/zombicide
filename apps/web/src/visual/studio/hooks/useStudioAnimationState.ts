import { useCallback, useMemo, useState } from "react";
import {
  evaluateClipCoverage,
  type ClipCoverageReport,
  type StudioModelEntry,
  type StudioModelTelemetry,
  type StudioVisualStateOption,
} from "../studioCatalog";
import { FRAME_STEP_SEC, clampSeekTime, resolveNextClipOnLoad } from "./studioStateHelpers";
import { useStudioAutoCycleAndSpacebar } from "./useStudioAutoCycle";

const INITIAL_TELEMETRY: StudioModelTelemetry = {
  status: "loading",
  clips: [],
  meshCount: 0,
  triangleCount: 0,
  boneCount: 0,
  foundBones: [],
  boundingBox: null,
  modelUrl: "",
};

export interface UseStudioAnimationStateResult {
  readonly selectedClipName: string | null;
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
  readonly availableClipNames: readonly string[];
  readonly availableClipSet: ReadonlySet<string>;
  readonly coverage: ClipCoverageReport;
  readonly setIsPlaying: (playing: boolean) => void;
  readonly togglePlay: () => void;
  readonly toggleForceLoop: () => void;
  readonly toggleAutoCycle: () => void;
  readonly setPlaybackSpeed: (speed: number) => void;
  readonly handleTelemetryChange: (next: StudioModelTelemetry) => void;
  readonly handlePlaybackProgress: (time: number, dur: number) => void;
  readonly triggerSeek: (nextTime: number) => void;
  readonly handleScrub: (nextTime: number) => void;
  readonly handleStepFrame: (direction: -1 | 1) => void;
  readonly handleRestartClip: () => void;
  readonly handleReplayClip: (clipName: string) => void;
  readonly handleSelectClip: (clipName: string) => void;
  readonly handleSelectVisualState: (opt: StudioVisualStateOption) => void;
  readonly handleClipEnded: () => void;
  readonly resetForModel: () => void;
}

interface PlaybackHandlerSetters {
  readonly durationSec: number;
  readonly currentTimeSec: number;
  readonly forceLoop: boolean;
  readonly clips: StudioModelTelemetry["clips"];
  readonly setSelectedClipName: React.Dispatch<React.SetStateAction<string | null>>;
  readonly setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  readonly setForceLoop: React.Dispatch<React.SetStateAction<boolean>>;
  readonly setAutoCycle: React.Dispatch<React.SetStateAction<boolean>>;
  readonly setCurrentTimeSec: React.Dispatch<React.SetStateAction<number>>;
  readonly setDurationSec: React.Dispatch<React.SetStateAction<number>>;
  readonly setSeekTimeSec: React.Dispatch<React.SetStateAction<number | null>>;
  readonly setSeekVersion: React.Dispatch<React.SetStateAction<number>>;
  readonly setClipReplayVersion: React.Dispatch<React.SetStateAction<number>>;
  readonly setTelemetry: React.Dispatch<React.SetStateAction<StudioModelTelemetry>>;
}

function useStudioSeekHandlers(s: PlaybackHandlerSetters) {
  const triggerSeek = useCallback(
    (nextTime: number) => {
      const clamped = clampSeekTime(nextTime, s.durationSec);
      s.setSeekTimeSec(clamped);
      s.setSeekVersion((v) => v + 1);
      s.setCurrentTimeSec(clamped);
    },
    [s],
  );
  const handleScrub = useCallback(
    (nextTime: number) => {
      s.setIsPlaying(false);
      triggerSeek(nextTime);
    },
    [s, triggerSeek],
  );
  const handleStepFrame = useCallback(
    (direction: -1 | 1) => {
      s.setIsPlaying(false);
      triggerSeek(s.currentTimeSec + direction * FRAME_STEP_SEC);
    },
    [s, triggerSeek],
  );
  const handleRestartClip = useCallback(() => {
    triggerSeek(0);
    s.setIsPlaying(true);
  }, [s, triggerSeek]);
  const handlePlaybackProgress = useCallback(
    (time: number, dur: number) => {
      s.setCurrentTimeSec(time);
      s.setDurationSec(dur);
    },
    [s],
  );
  return { triggerSeek, handleScrub, handleStepFrame, handleRestartClip, handlePlaybackProgress };
}

function useStudioClipSelectionHandlers(
  s: PlaybackHandlerSetters,
  triggerSeek: (t: number) => void,
) {
  const handleSelectClip = useCallback(
    (clipName: string) => {
      s.setAutoCycle(false);
      s.setSelectedClipName(clipName);
      s.setIsPlaying(true);
    },
    [s],
  );
  const handleSelectVisualState = useCallback(
    (opt: StudioVisualStateOption) => {
      s.setAutoCycle(false);
      s.setSelectedClipName(opt.clipName);
      if (opt.state !== "DEAD") {
        s.setIsPlaying(true);
        return;
      }
      s.setIsPlaying(false);
      const clip = s.clips.find((c) => c.name.toLowerCase() === opt.clipName.toLowerCase());
      if (clip) triggerSeek(clip.duration);
    },
    [s, triggerSeek],
  );
  const handleClipEnded = useCallback(() => {
    if (!s.forceLoop) s.setIsPlaying(false);
  }, [s]);
  return { handleSelectClip, handleSelectVisualState, handleClipEnded };
}

function useStudioClipHandlers(s: PlaybackHandlerSetters, triggerSeek: (t: number) => void) {
  const handleTelemetryChange = useCallback(
    (next: StudioModelTelemetry) => {
      s.setTelemetry(next);
      if (next.status === "loaded" && next.clips.length > 0) {
        s.setSelectedClipName((prev) => resolveNextClipOnLoad(prev, next.clips));
      }
    },
    [s],
  );
  const handleReplayClip = useCallback(
    (clipName: string) => {
      s.setAutoCycle(false);
      s.setSelectedClipName(clipName);
      s.setSeekTimeSec(0);
      s.setCurrentTimeSec(0);
      s.setClipReplayVersion((v) => v + 1);
      s.setIsPlaying(true);
    },
    [s],
  );
  const selection = useStudioClipSelectionHandlers(s, triggerSeek);
  return { handleTelemetryChange, handleReplayClip, ...selection };
}

function useStudioToggleHandlers(s: PlaybackHandlerSetters) {
  const togglePlay = useCallback(() => {
    s.setIsPlaying((prev) => !prev);
  }, [s]);
  const toggleForceLoop = useCallback(() => {
    s.setForceLoop((prev) => !prev);
  }, [s]);
  const toggleAutoCycle = useCallback(() => {
    s.setAutoCycle((prev) => !prev);
  }, [s]);
  const resetForModel = useCallback(() => {
    s.setSelectedClipName("repouso");
    s.setIsPlaying(true);
    s.setAutoCycle(false);
    s.setCurrentTimeSec(0);
    s.setSeekTimeSec(null);
  }, [s]);
  return { togglePlay, toggleForceLoop, toggleAutoCycle, resetForModel };
}

function useStudioAnimationCore() {
  const [selectedClipName, setSelectedClipName] = useState<string | null>("repouso");
  const [isPlaying, setIsPlaying] = useState(true);
  const [forceLoop, setForceLoop] = useState(true);
  const [autoCycle, setAutoCycle] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [seekTimeSec, setSeekTimeSec] = useState<number | null>(null);
  const [seekVersion, setSeekVersion] = useState(0);
  const [clipReplayVersion, setClipReplayVersion] = useState(0);
  const [telemetry, setTelemetry] = useState<StudioModelTelemetry>(INITIAL_TELEMETRY);

  useStudioAutoCycleAndSpacebar(autoCycle, telemetry.clips, setSelectedClipName, setIsPlaying);
  const setters = useMemo<PlaybackHandlerSetters>(
    () => ({
      durationSec,
      currentTimeSec,
      forceLoop,
      clips: telemetry.clips,
      setSelectedClipName,
      setIsPlaying,
      setForceLoop,
      setAutoCycle,
      setCurrentTimeSec,
      setDurationSec,
      setSeekTimeSec,
      setSeekVersion,
      setClipReplayVersion,
      setTelemetry,
    }),
    [durationSec, currentTimeSec, forceLoop, telemetry.clips],
  );
  const state = {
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
    setIsPlaying,
    setPlaybackSpeed,
  };
  return { state, setters };
}

export function useStudioAnimationState(
  selectedModel: StudioModelEntry,
): UseStudioAnimationStateResult {
  const { state, setters } = useStudioAnimationCore();
  const seekHandlers = useStudioSeekHandlers(setters);
  const clipHandlers = useStudioClipHandlers(setters, seekHandlers.triggerSeek);
  const toggleHandlers = useStudioToggleHandlers(setters);

  const availableClipNames = useMemo(
    () => state.telemetry.clips.map((c) => c.name),
    [state.telemetry.clips],
  );
  const availableClipSet = useMemo(
    () => new Set(availableClipNames.map((n) => n.toLowerCase())),
    [availableClipNames],
  );
  const coverage = useMemo(
    () => evaluateClipCoverage(selectedModel.expectedClips, availableClipNames),
    [selectedModel.expectedClips, availableClipNames],
  );

  return {
    ...state,
    availableClipNames,
    availableClipSet,
    coverage,
    ...seekHandlers,
    ...clipHandlers,
    ...toggleHandlers,
  };
}
