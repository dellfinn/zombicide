import { useEffect, useState } from "react";
import {
  Castle,
  Menu,
  RotateCcw,
  ScrollText,
  Settings,
  Sparkles,
  User,
  Users,
} from "./visual/icons";
import type { ScenarioNumber } from "../../../packages/engine/scenarios";
import type { GameSettings, GraphicsQuality } from "./gameSettings";
import { parseScenarioNumber } from "./navigation";
import { screenKitStyles } from "./visual/ui/screenKit";
import styles from "./GameSettingsModal.module.css";

function isGraphicsQuality(value: string): value is GraphicsQuality {
  return value === "low" || value === "medium" || value === "high";
}

export type SettingsModalTab = "menu" | "settings";

export interface ScenarioQuickOption {
  readonly id: string;
  readonly number: ScenarioNumber;
  readonly name: string;
  readonly tileCount: number;
}

export interface GameSettingsModalProps {
  readonly isOpen: boolean;
  readonly initialTab?: SettingsModalTab;
  readonly showTableMenu?: boolean;
  readonly settings: GameSettings;
  readonly scenarios?: readonly ScenarioQuickOption[];
  readonly activeScenarioNumber?: ScenarioNumber;
  readonly isMultiplayerRoom?: boolean;
  readonly onScenarioChange?: (scenario: ScenarioNumber) => void;
  readonly onRestartSolo?: () => void;
  readonly onGoHome?: () => void;
  readonly onGoSoloSetup?: () => void;
  readonly onGoMultiplayer?: () => void;
  readonly onGoGrimoire?: () => void;
  readonly onGoDebugStudio?: () => void;
  readonly onUpdateSettings: (patch: Partial<GameSettings>) => void;
  readonly onClose: () => void;
}

export function GameSettingsModal({
  isOpen,
  initialTab = "settings",
  showTableMenu = false,
  settings,
  scenarios,
  activeScenarioNumber,
  isMultiplayerRoom = false,
  onScenarioChange,
  onRestartSolo,
  onGoHome,
  onGoSoloSetup,
  onGoMultiplayer,
  onGoGrimoire,
  onGoDebugStudio,
  onUpdateSettings,
  onClose,
}: GameSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsModalTab>(
    showTableMenu ? initialTab : "settings",
  );
  const [prevOpen, setPrevOpen] = useState(isOpen);
  if (isOpen && !prevOpen) {
    setPrevOpen(true);
    setActiveTab(showTableMenu ? initialTab : "settings");
  } else if (!isOpen && prevOpen) {
    setPrevOpen(false);
  }

  useEffect(() => {
    if (!isOpen) {
      return () => {
        /* no-op */
      };
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isAutoEndEnabled = settings.autoEndTurnWhenOutOfActions;

  return (
    <div
      className={styles.backdrop}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <dialog
        open
        className={styles.dialog}
        aria-modal="true"
        aria-labelledby="game-settings-title"
        style={{ margin: 0, color: "inherit" }}
      >
        <div className={styles.header}>
          <div className={styles.headerCenter}>
            <Castle size={20} color="#f1cc83" aria-hidden="true" />
            <h2 id="game-settings-title" className={styles.title}>
              {showTableMenu ? "Menu da Mesa e Configurações" : "Configurações do Jogo"}
            </h2>
          </div>

          <button
            type="button"
            className={styles.closeBtn}
            aria-label="Fechar configurações"
            onClick={onClose}
          >
            <span
              aria-hidden="true"
              style={{ fontSize: 16, lineHeight: 1, fontWeight: 700, color: "#f3d598" }}
            >
              ✕
            </span>
          </button>
        </div>

        <div className={showTableMenu ? styles.bodyGrid : styles.bodySingle}>
          {showTableMenu ? (
            <div className={styles.sidebar} role="tablist" aria-label="Seções do menu">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "menu"}
                className={`${styles.sideTab} ${activeTab === "menu" ? styles.sideTabActive : ""}`}
                onClick={() => {
                  setActiveTab("menu");
                }}
              >
                <Menu size={15} aria-hidden="true" />
                Menu da Mesa
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "settings"}
                className={`${styles.sideTab} ${
                  activeTab === "settings" ? styles.sideTabActive : ""
                }`}
                onClick={() => {
                  setActiveTab("settings");
                }}
              >
                <Settings size={15} aria-hidden="true" />
                Configurações
              </button>
            </div>
          ) : null}

          <div className={styles.contentPane}>
            {activeTab === "menu" && showTableMenu ? (
              <>
                {scenarios && onScenarioChange && activeScenarioNumber !== undefined ? (
                  <div className={styles.sectionBox}>
                    <h3 className={styles.sectionTitle}>Cenário Ativo</h3>
                    <select
                      id="menu-scenario-select"
                      className={styles.selectControl}
                      value={activeScenarioNumber}
                      onChange={(e) => {
                        const parsed = parseScenarioNumber(e.target.value);
                        if (parsed !== null) {
                          onScenarioChange(parsed);
                        }
                        onClose();
                      }}
                    >
                      {scenarios.map((s) => (
                        <option key={s.id} value={s.number}>
                          Missão {s.number} · {s.name} ({s.tileCount} peças)
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <div className={styles.sectionBox}>
                  <h3 className={styles.sectionTitle}>Navegação da Mesa</h3>
                  <div className={styles.menuButtonsList}>
                    {!isMultiplayerRoom && onRestartSolo ? (
                      <button
                        type="button"
                        className={styles.menuRowBtn}
                        onClick={() => {
                          onRestartSolo();
                          onClose();
                        }}
                      >
                        <RotateCcw size={15} color="#f1cc83" aria-hidden="true" />
                        Reiniciar Partida Solo
                      </button>
                    ) : null}

                    {onGoSoloSetup ? (
                      <button
                        type="button"
                        className={styles.menuRowBtn}
                        onClick={() => {
                          onClose();
                          onGoSoloSetup();
                        }}
                      >
                        <User size={15} color="#f1cc83" aria-hidden="true" />
                        Configurar Nova Partida Solo
                      </button>
                    ) : null}

                    {onGoMultiplayer ? (
                      <button
                        type="button"
                        className={styles.menuRowBtn}
                        onClick={() => {
                          onClose();
                          onGoMultiplayer();
                        }}
                      >
                        <Users size={15} color="#f1cc83" aria-hidden="true" />
                        Multiplayer / Sala Privada
                      </button>
                    ) : null}

                    {onGoGrimoire ? (
                      <button
                        type="button"
                        className={styles.menuRowBtn}
                        onClick={() => {
                          onClose();
                          onGoGrimoire();
                        }}
                      >
                        <ScrollText size={15} color="#f1cc83" aria-hidden="true" />
                        Abrir Grimório e Acervo
                      </button>
                    ) : null}

                    {onGoDebugStudio ? (
                      <button
                        type="button"
                        className={styles.menuRowBtn}
                        onClick={() => {
                          onClose();
                          onGoDebugStudio();
                        }}
                      >
                        <Sparkles size={15} color="#f1cc83" aria-hidden="true" />
                        Abrir Debug Studio 3D
                      </button>
                    ) : null}
                  </div>
                </div>
              </>
            ) : (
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
                      className={`${styles.switchBtn} ${
                        isAutoEndEnabled ? styles.switchBtnChecked : ""
                      }`}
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
                    Câmera: Arrastar (Pan) · Botão direito (Girar) · Scroll (Zoom) · R (Reset) · F
                    (Enquadrar)
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <footer className={styles.footer}>
          <div className={styles.footerLeft}>
            {showTableMenu && !isMultiplayerRoom && onRestartSolo ? (
              <button
                type="button"
                className={screenKitStyles.btnSecondary}
                onClick={() => {
                  onRestartSolo();
                  onClose();
                }}
              >
                Reiniciar Partida
              </button>
            ) : null}

            {showTableMenu && onGoHome ? (
              <button
                type="button"
                className={screenKitStyles.btnSecondary}
                onClick={() => {
                  onClose();
                  onGoHome();
                }}
              >
                Voltar à Home
              </button>
            ) : (
              <span style={{ fontSize: 12, color: "#a99b84" }}>
                Preferências salvas automaticamente neste navegador.
              </span>
            )}
          </div>

          <button type="button" className={screenKitStyles.btnGold} onClick={onClose}>
            {showTableMenu ? "Retomar Partida" : "Concluir"}
          </button>
        </footer>
      </dialog>
    </div>
  );
}
