import { useEffect, useState } from "react";
import { Castle, Menu, Settings } from "./visual/icons";
import { GamePreferencesTab } from "./settings/GamePreferencesTab";
import { TableMenuTab } from "./settings/TableMenuTab";
import type { GameSettingsModalProps, SettingsModalTab } from "./settings/types";
import { screenKitStyles } from "./visual/ui/screenKit";
import styles from "./GameSettingsModal.module.css";

export type {
  GameSettingsModalProps,
  ScenarioQuickOption,
  SettingsModalTab,
} from "./settings/types";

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
              <TableMenuTab
                scenarios={scenarios}
                activeScenarioNumber={activeScenarioNumber}
                isMultiplayerRoom={isMultiplayerRoom}
                onScenarioChange={onScenarioChange}
                onRestartSolo={onRestartSolo}
                onGoSoloSetup={onGoSoloSetup}
                onGoMultiplayer={onGoMultiplayer}
                onGoGrimoire={onGoGrimoire}
                onGoDebugStudio={onGoDebugStudio}
                onClose={onClose}
              />
            ) : (
              <GamePreferencesTab settings={settings} onUpdateSettings={onUpdateSettings} />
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
