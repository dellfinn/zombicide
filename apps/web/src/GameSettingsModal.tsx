import { useEffect } from 'react'
import { Settings, X } from './visual/icons'
import type { GameSettings } from './gameSettings'
import styles from './GameApp.module.css'

export interface GameSettingsModalProps {
  readonly isOpen: boolean
  readonly settings: GameSettings
  readonly onUpdateSettings: (patch: Partial<GameSettings>) => void
  readonly onClose: () => void
}

export function GameSettingsModal({
  isOpen,
  settings,
  onUpdateSettings,
  onClose,
}: GameSettingsModalProps) {
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const isAutoEndEnabled = settings.autoEndTurnWhenOutOfActions

  return (
    <div
      className={styles.modalBackdrop}
      role="presentation"
      onClick={event => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <section
        className={styles.settingsDialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-settings-title"
      >
        <header className={styles.settingsHeader}>
          <div className={styles.settingsTitleRow}>
            <Settings size={18} color="#f1cc83" aria-hidden="true" />
            <h2 id="game-settings-title" className={styles.settingsTitle}>
              Configurações do Jogo
            </h2>
          </div>

          <button
            type="button"
            className={styles.settingsCloseButton}
            aria-label="Fechar configurações"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className={styles.settingsBody}>
          <div className={styles.settingItem}>
            <div className={styles.settingInfo}>
              <label htmlFor="setting-auto-end-turn" className={styles.settingLabel}>
                Encerrar turno automaticamente
              </label>
              <p className={styles.settingDescription}>
                Passa automaticamente para o próximo personagem quando as ações do personagem atual
                acabarem.
              </p>
            </div>

            <button
              id="setting-auto-end-turn"
              type="button"
              role="switch"
              aria-checked={isAutoEndEnabled}
              aria-label="Encerrar turno automaticamente ao acabar as ações"
              className={`${styles.switchButton} ${isAutoEndEnabled ? styles.switchButtonChecked : ''}`}
              onClick={() =>
                onUpdateSettings({
                  autoEndTurnWhenOutOfActions: !isAutoEndEnabled,
                })
              }
            >
              <span className={styles.switchTrack} aria-hidden="true">
                <span className={styles.switchThumb} />
              </span>
              <span className={styles.switchStateText}>
                {isAutoEndEnabled ? 'Ativado' : 'Desativado'}
              </span>
            </button>
          </div>
        </div>

        <footer className={styles.settingsFooter}>
          <span>Preferência salva automaticamente neste navegador.</span>
        </footer>
      </section>
    </div>
  )
}
