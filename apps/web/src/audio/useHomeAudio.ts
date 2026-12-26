import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_GAME_SETTINGS, type GameSettings } from "../gameSettings.ts";
import { DEFAULT_AUDIO_ENABLED, isAutomatedBrowserEnvironment } from "./gameAudioPlayer.ts";
import {
  HOME_SOUNDTRACK_PLAYLIST,
  HomeAudioEngine,
  type HomeAudioSnapshot,
  type HomeUiSfxKind,
} from "./homeAudio.ts";

export interface UseHomeAudioResult extends HomeAudioSnapshot {
  readonly toggleAudio: () => void;
  readonly nextTrack: () => void;
  readonly unlockAudio: () => void;
  readonly playUiSfx: (kind: HomeUiSfxKind) => void;
}

const INITIAL_SNAPSHOT: HomeAudioSnapshot = {
  enabled: !isAutomatedBrowserEnvironment() && DEFAULT_AUDIO_ENABLED,
  awaitingGesture: false,
  isPlaying: false,
  trackIndex: 0,
  track: HOME_SOUNDTRACK_PLAYLIST[0],
};

export function useHomeAudio(settings: GameSettings = DEFAULT_GAME_SETTINGS): UseHomeAudioResult {
  const engineRef = useRef<HomeAudioEngine | null>(null);
  const volumesRef = useRef({
    masterVolume: settings.masterVolume,
    musicVolume: settings.musicVolume,
    sfxVolume: settings.sfxVolume,
  });
  const [snapshot, setSnapshot] = useState<HomeAudioSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    const engine = new HomeAudioEngine(
      (nextSnapshot) => {
        setSnapshot(nextSnapshot);
      },
      volumesRef.current,
      DEFAULT_AUDIO_ENABLED,
    );
    engineRef.current = engine;
    engine.setHidden(typeof document !== "undefined" ? document.hidden : false);
    engine.start();

    const handleVisibility = () => {
      engine.setHidden(document.hidden);
    };
    const handleUnlock = () => {
      engine.unlockFromGesture();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    globalThis.addEventListener("pointerdown", handleUnlock, { passive: true });
    globalThis.addEventListener("keydown", handleUnlock, { passive: true });

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      globalThis.removeEventListener("pointerdown", handleUnlock);
      globalThis.removeEventListener("keydown", handleUnlock);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const nextVolumes = {
      masterVolume: settings.masterVolume,
      musicVolume: settings.musicVolume,
      sfxVolume: settings.sfxVolume,
    };
    volumesRef.current = nextVolumes;
    engineRef.current?.setVolumes(nextVolumes);
  }, [settings.masterVolume, settings.musicVolume, settings.sfxVolume]);

  const toggleAudio = useCallback(() => {
    engineRef.current?.toggle();
  }, []);

  const nextTrack = useCallback(() => {
    engineRef.current?.nextTrack();
  }, []);

  const unlockAudio = useCallback(() => {
    engineRef.current?.unlockFromGesture();
  }, []);

  const playUiSfx = useCallback((kind: HomeUiSfxKind) => {
    engineRef.current?.playUiSfx(kind);
  }, []);

  return {
    ...snapshot,
    toggleAudio,
    nextTrack,
    unlockAudio,
    playUiSfx,
  };
}
