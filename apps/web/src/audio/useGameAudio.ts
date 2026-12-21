import { useCallback, useEffect, useRef, useState } from "react";
import { selectMusic, type AudioEvent } from "./events.ts";
import {
  DEFAULT_AUDIO_ENABLED,
  GameAudio,
  isAutomatedBrowserEnvironment,
} from "./gameAudioPlayer.ts";
import type { MissionStatus } from "../../../../packages/engine/missions/types.ts";

export { DEFAULT_AUDIO_ENABLED, GameAudio, isAutomatedBrowserEnvironment };

function mountGameAudio(
  setError: (message: string) => void,
  playerRef: { current: GameAudio | null },
  combatTimerRef: { current: ReturnType<typeof setTimeout> | null },
): () => void {
  const audio = new GameAudio(setError, DEFAULT_AUDIO_ENABLED);
  playerRef.current = audio;
  const visibility = () => {
    audio.setHidden(document.hidden);
  };
  const unlock = () => {
    audio.unlockFromGesture();
  };
  visibility();
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
  return () => {
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    if (combatTimerRef.current !== null) clearTimeout(combatTimerRef.current);
    audio.dispose();
    playerRef.current = null;
  };
}

export function useGameAudio(
  status: MissionStatus,
  enemies: number,
  critical: boolean,
  enemyTypes: readonly string[],
) {
  const player = useRef<GameAudio | null>(null);
  const [enabled, setEnabled] = useState(
    () => !isAutomatedBrowserEnvironment() && DEFAULT_AUDIO_ENABLED,
  );
  const [volume, setVolume] = useState(0.5);
  const [error, setError] = useState("");
  const [combat, setCombat] = useState(false);
  const combatTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const music = selectMusic(status, enemies, critical, combat, enemyTypes);

  useEffect(() => mountGameAudio(setError, player, combatTimer), []);

  useEffect(() => {
    player.current?.setMusic(music);
  }, [music]);

  const toggle = useCallback(() => {
    const next = !enabled;
    setError("");
    player.current?.setEnabled(next);
    setEnabled(player.current ? player.current.isEnabled() : next);
  }, [enabled]);

  const changeVolume = useCallback((value: number) => {
    setVolume(value);
    player.current?.setVolume(value);
  }, []);

  const emit = useCallback((event: AudioEvent) => {
    player.current?.emit(event);
    if (event.type === "attack" || (event.type === "horde" && event.enemies.length > 0)) {
      setCombat(true);
      if (combatTimer.current !== null) clearTimeout(combatTimer.current);
      combatTimer.current = setTimeout(() => {
        setCombat(false);
      }, 8000);
    }
  }, []);

  return { enabled, volume, error, toggle, changeVolume, emit };
}
