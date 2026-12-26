import type { HomeSoundtrackEntry } from "../../audio/homeAudio";
import { Volume2 } from "../icons";
import styles from "./HomeScreen.module.css";

export interface HomeAudioBarProps {
  readonly enabled: boolean;
  readonly isPlaying: boolean;
  readonly awaitingGesture: boolean;
  readonly track: HomeSoundtrackEntry;
  readonly hasActiveRoom: boolean;
  readonly activeRoomCode: string | null;
  readonly onToggleAudio: () => void;
  readonly onUnlockAudio: () => void;
  readonly onNextTrack: () => void;
}

export function HomeAudioBar({
  enabled,
  isPlaying,
  awaitingGesture,
  track,
  hasActiveRoom,
  activeRoomCode,
  onToggleAudio,
  onUnlockAudio,
  onNextTrack,
}: HomeAudioBarProps) {
  const showUnlockPrompt = enabled && awaitingGesture && !isPlaying;

  return (
    <footer className={styles.statusBar}>
      <div className={styles.statusLeft}>
        <span className={styles.editionLabel}>Vigília de Cinzas · Edição 3D Cooperativa</span>
        <span className={styles.hotkeyDivider} aria-hidden="true">
          ·
        </span>
        <span className={styles.hotkeyHint}>↑↓ Navegar · M Som · N Trilha</span>
      </div>

      <div className={styles.statusRight}>
        <div className={styles.audioDeck} role="group" aria-label="Controles de áudio do menu">
          <button
            type="button"
            className={`${styles.audioToggleBtn} ${enabled ? styles.audioToggleOn : styles.audioToggleMuted} ${showUnlockPrompt ? styles.audioTogglePrompt : ""}`}
            aria-pressed={enabled}
            aria-label={
              showUnlockPrompt
                ? "Ativar trilha sonora e ambiente do menu"
                : enabled
                  ? "Silenciar áudio do menu"
                  : "Ativar áudio do menu"
            }
            onClick={showUnlockPrompt ? onUnlockAudio : onToggleAudio}
          >
            <span className={styles.audioIconWrap} aria-hidden="true">
              <Volume2 size={14} />
              {!enabled ? <span className={styles.audioMuteSlash} /> : null}
            </span>
            <span
              className={`${styles.equalizer} ${isPlaying ? styles.equalizerActive : ""}`}
              aria-hidden="true"
            >
              <span className={styles.eqBar} />
              <span className={styles.eqBar} />
              <span className={styles.eqBar} />
              <span className={styles.eqBar} />
            </span>
            <span className={styles.audioStateLabel}>
              {showUnlockPrompt ? "Ativar Som" : enabled ? "Som" : "Mudo"}
            </span>
          </button>

          <button
            type="button"
            className={styles.trackButton}
            aria-label={`Trocar trilha sonora (atual: ${track.title})`}
            title={`${track.title} — ${track.subtitle} (clique para avançar)`}
            onClick={onNextTrack}
          >
            <span className={styles.trackMeta}>
              <span className={styles.trackTitle}>{track.title}</span>
              <span className={styles.trackSub}>{track.subtitle}</span>
            </span>
            <span className={styles.trackSkipIcon} aria-hidden="true">
              ›
            </span>
          </button>
        </div>

        <span className={styles.serverPill}>
          <span className={styles.serverDot} aria-hidden="true" />
          {hasActiveRoom ? `Sala ${activeRoomCode} ativa` : "Servidor Online"}
        </span>
      </div>
    </footer>
  );
}
