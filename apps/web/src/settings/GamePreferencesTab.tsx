import type { GameSettings } from "../gameSettings";
import styles from "../GameSettingsModal.module.css";
import {
  isAntialiasSetting,
  isGraphicsQuality,
  isReducedMotionSetting,
  parseFpsLimitOption,
  parseMaxDprOption,
} from "./types";

export interface GamePreferencesTabProps {
  readonly settings: GameSettings;
  readonly onUpdateSettings: (patch: Partial<GameSettings>) => void;
}

interface SwitchRowProps {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly checked: boolean;
  readonly onToggle: () => void;
}

function SettingsSwitchRow({ id, label, description, checked, onToggle }: SwitchRowProps) {
  return (
    <div className={styles.settingRow}>
      <div>
        <label htmlFor={id} className={styles.settingLabel}>
          {label}
        </label>
        <p className={styles.settingDesc}>{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className={`${styles.switchBtn} ${checked ? styles.switchBtnChecked : ""}`}
        onClick={onToggle}
      >
        <span className={styles.switchTrack} aria-hidden="true">
          <span className={styles.switchThumb} />
        </span>
        <span>{checked ? "Ativado" : "Desativado"}</span>
      </button>
    </div>
  );
}

export function GamePreferencesTab({ settings, onUpdateSettings }: GamePreferencesTabProps) {
  return (
    <>
      <div className={styles.sectionBox}>
        <h3 className={styles.sectionTitle}>Jogabilidade</h3>
        <SettingsSwitchRow
          id="setting-auto-end-turn"
          label="Encerrar turno automaticamente"
          description="Passa para o próximo sobrevivente quando as ações (PA) chegarem a zero."
          checked={settings.autoEndTurnWhenOutOfActions}
          onToggle={() => {
            onUpdateSettings({
              autoEndTurnWhenOutOfActions: !settings.autoEndTurnWhenOutOfActions,
            });
          }}
        />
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
        <h3 className={styles.sectionTitle}>Vídeo, Desempenho e Câmera</h3>
        <div className={styles.graphicsGrid}>
          <label className={styles.selectField}>
            <span className={styles.settingLabel}>Qualidade Geral</span>
            <select
              className={styles.selectControl}
              value={settings.graphicsQuality}
              onChange={(e) => {
                if (isGraphicsQuality(e.target.value)) {
                  onUpdateSettings({ graphicsQuality: e.target.value });
                }
              }}
            >
              <option value="low">Baixa</option>
              <option value="medium">Média</option>
              <option value="high">Alta</option>
            </select>
          </label>

          <label className={styles.selectField}>
            <span className={styles.settingLabel}>Limite de Quadros (FPS)</span>
            <select
              className={styles.selectControl}
              value={String(settings.fpsLimit)}
              onChange={(e) => {
                const parsed = parseFpsLimitOption(e.target.value);
                if (parsed !== null) {
                  onUpdateSettings({ fpsLimit: parsed });
                }
              }}
            >
              <option value="auto">Automático (VSync do navegador)</option>
              <option value="30">30 FPS (Economia)</option>
              <option value="60">60 FPS</option>
              <option value="90">90 FPS</option>
              <option value="120">120 FPS</option>
            </select>
          </label>

          <label className={styles.selectField}>
            <span className={styles.settingLabel}>Escala de Resolução (DPR)</span>
            <select
              className={styles.selectControl}
              value={String(settings.maxDpr)}
              onChange={(e) => {
                const parsed = parseMaxDprOption(e.target.value);
                if (parsed !== null) {
                  onUpdateSettings({ maxDpr: parsed });
                }
              }}
            >
              <option value="auto">Automático (pela Qualidade)</option>
              <option value="1">1.0x (Máximo Desempenho)</option>
              <option value="1.25">1.25x (Equilibrado)</option>
              <option value="1.5">1.5x (Alta Nitidez)</option>
              <option value="2">2.0x (Nativo / Retina)</option>
            </select>
          </label>

          <label className={styles.selectField}>
            <span className={styles.settingLabel}>Sombras 3D</span>
            <select
              className={styles.selectControl}
              value={settings.shadowsEnabled ? "on" : "off"}
              onChange={(e) => {
                onUpdateSettings({ shadowsEnabled: e.target.value === "on" });
              }}
            >
              <option value="on">Ativadas</option>
              <option value="off">Desativadas</option>
            </select>
          </label>

          <label className={styles.selectField}>
            <span className={styles.settingLabel}>Antialiasing</span>
            <select
              className={styles.selectControl}
              value={settings.antialias}
              onChange={(e) => {
                if (isAntialiasSetting(e.target.value)) {
                  onUpdateSettings({ antialias: e.target.value });
                }
              }}
            >
              <option value="auto">Automático</option>
              <option value="on">Ativado</option>
              <option value="off">Desativado</option>
            </select>
          </label>

          <label className={styles.selectField}>
            <span className={styles.settingLabel}>Movimento de Câmera</span>
            <select
              className={styles.selectControl}
              value={settings.reducedMotion}
              onChange={(e) => {
                if (isReducedMotionSetting(e.target.value)) {
                  onUpdateSettings({ reducedMotion: e.target.value });
                }
              }}
            >
              <option value="system">Seguir sistema operacional</option>
              <option value="off">Completo (suave)</option>
              <option value="on">Reduzido (instantâneo)</option>
            </select>
          </label>
        </div>

        <SettingsSwitchRow
          id="setting-adaptive-dpr"
          label="Resolução Dinâmica (DPR Adaptativo)"
          description="Ajusta a escala interna automaticamente em telas HiDPI para evitar quedas de FPS."
          checked={settings.adaptiveDpr}
          onToggle={() => {
            onUpdateSettings({ adaptiveDpr: !settings.adaptiveDpr });
          }}
        />

        <SettingsSwitchRow
          id="setting-enable-ao"
          label="Oclusão Ambiental (GTAO)"
          description="Sombreamento de contato nas miniaturas e paredes no pós-processamento WebGPU."
          checked={settings.enableAO}
          onToggle={() => {
            onUpdateSettings({ enableAO: !settings.enableAO });
          }}
        />

        <SettingsSwitchRow
          id="setting-enable-bloom"
          label="Bloom (Brilho de Chamas e Runas)"
          description="Halo luminoso seletivo em faróis, tochas e efeitos mágicos."
          checked={settings.enableBloom}
          onToggle={() => {
            onUpdateSettings({ enableBloom: !settings.enableBloom });
          }}
        />

        <SettingsSwitchRow
          id="setting-enable-film-grain"
          label="Granulação Cinematográfica"
          description="Textura sutil nas áreas escuras para suavizar gradientes da névoa."
          checked={settings.enableFilmGrain}
          onToggle={() => {
            onUpdateSettings({ enableFilmGrain: !settings.enableFilmGrain });
          }}
        />

        <SettingsSwitchRow
          id="setting-show-fps"
          label="Mostrar Contador de FPS"
          description="Exibe FPS e frame-time em tempo real no canto superior da mesa."
          checked={settings.showFpsCounter}
          onToggle={() => {
            onUpdateSettings({ showFpsCounter: !settings.showFpsCounter });
          }}
        />

        <p className={styles.settingDesc}>
          Nota sobre VSync: em navegadores Web, a sincronização vertical é controlada pelo
          compositor da tela — o FPS efetivo fica limitado à taxa de atualização do monitor (ex.: 60
          Hz, 75 Hz ou 120 Hz).
        </p>

        <div className={styles.hotkeysHint}>
          Câmera: Arrastar (Pan) · Botão direito (Girar) · Scroll (Zoom) · R (Reset) · F (Enquadrar)
        </div>
      </div>
    </>
  );
}
