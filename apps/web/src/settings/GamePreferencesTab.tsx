import type { GameSettings } from "../gameSettings";
import styles from "../GameSettingsModal.module.css";
import { isGraphicsQuality } from "./types";

export interface GamePreferencesTabProps {
  readonly settings: GameSettings;
  readonly onUpdateSettings: (patch: Partial<GameSettings>) => void;
}

export function GamePreferencesTab({ settings, onUpdateSettings }: GamePreferencesTabProps) {
  const isAutoEndEnabled = settings.autoEndTurnWhenOutOfActions;

  return (
    <>
      <div className={styles.sectionBox}>
        <h3 className={styles.sectionTitle}>Jogabilidade</h3>
        <div className={styles.settingRow}>
          <div>
            <label htmlFor="setting-auto-end-turn" className={styles.settingLabel}>
              Encerrar turno automaticamente
            </label>
            <p className={styles.settingDesc}>
              Passa para o próximo sobrevivente quando as ações (PA) chegarem a zero.
            </p>
          </div>
          <button
            id="setting-auto-end-turn"
            type="button"
            role="switch"
            aria-checked={isAutoEndEnabled}
            className={`${styles.switchBtn} ${isAutoEndEnabled ? styles.switchBtnChecked : ""}`}
            onClick={() => {
              onUpdateSettings({
                autoEndTurnWhenOutOfActions: !isAutoEndEnabled,
              });
            }}
          >
            <span className={styles.switchTrack} aria-hidden="true">
              <span className={styles.switchThumb} />
            </span>
            <span>{isAutoEndEnabled ? "Ativado" : "Desativado"}</span>
          </button>
        </div>
      </div>

      <div className={styles.sectionBox}>
        <h3 className={styles.sectionTitle}>Áudio</h3>
        <label className={styles.sliderRow}>
          <span className={styles.settingLabel}>Volume Geral</span>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.masterVolume}
            className={styles.sliderInput}
            onChange={(e) => {
              onUpdateSettings({ masterVolume: Number(e.target.value) });
            }}
          />
          <span className={styles.sliderValue}>{settings.masterVolume}%</span>
        </label>

        <label className={styles.sliderRow}>
          <span className={styles.settingLabel}>Música</span>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.musicVolume}
            className={styles.sliderInput}
            onChange={(e) => {
              onUpdateSettings({ musicVolume: Number(e.target.value) });
            }}
          />
          <span className={styles.sliderValue}>{settings.musicVolume}%</span>
        </label>

        <label className={styles.sliderRow}>
          <span className={styles.settingLabel}>Efeitos Sonoros</span>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.sfxVolume}
            className={styles.sliderInput}
            onChange={(e) => {
              onUpdateSettings({ sfxVolume: Number(e.target.value) });
            }}
          />
          <span className={styles.sliderValue}>{settings.sfxVolume}%</span>
        </label>
      </div>

      <div className={styles.sectionBox}>
        <h3 className={styles.sectionTitle}>Gráficos e Câmera</h3>
        <div className={styles.graphicsGrid}>
          <label className={styles.selectField}>
            <span className={styles.settingLabel}>Qualidade</span>
            <select
              className={styles.selectControl}
              value={settings.graphicsQuality}
              onChange={(e) => {
                if (isGraphicsQuality(e.target.value)) {
                  onUpdateSettings({
                    graphicsQuality: e.target.value,
                  });
                }
              }}
            >
              <option value="low">Baixa</option>
              <option value="medium">Média</option>
              <option value="high">Alta</option>
            </select>
          </label>

          <label className={styles.selectField}>
            <span className={styles.settingLabel}>Sombras 3D</span>
            <select
              className={styles.selectControl}
              value={settings.shadowsEnabled ? "on" : "off"}
              onChange={(e) => {
                onUpdateSettings({
                  shadowsEnabled: e.target.value === "on",
                });
              }}
            >
              <option value="on">Ativadas</option>
              <option value="off">Desativadas</option>
            </select>
          </label>
        </div>

        <div className={styles.hotkeysHint}>
          Câmera: Arrastar (Pan) · Botão direito (Girar) · Scroll (Zoom) · R (Reset) · F (Enquadrar)
        </div>
      </div>
    </>
  );
}
