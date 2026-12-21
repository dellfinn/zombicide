import { memo, useEffect, useState } from "react";
import { Check, Copy, LogOut, RefreshCw, Wifi, WifiOff } from "../../icons";
import { screenKitStyles } from "../../ui/screenKit";
import styles from "../LobbyView.module.css";
import type { ConnectionStatus } from "../types";

export interface LobbyShareBarProps {
  readonly roomCode: string;
  readonly status: ConnectionStatus;
  readonly isSyncing: boolean;
  readonly shareableUrl: string | null;
  readonly onRequestSync?: () => void;
  readonly onLeave?: () => void;
}

export const LobbyShareBar = memo(function LobbyShareBar({
  roomCode,
  status,
  isSyncing,
  shareableUrl,
  onRequestSync,
  onLeave,
}: LobbyShareBarProps) {
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!copiedLink) {
      return () => {
        // no-op
      };
    }
    const timer = setTimeout(() => {
      setCopiedLink(false);
    }, 2400);
    return () => {
      clearTimeout(timer);
    };
  }, [copiedLink]);

  async function handleCopyShareLink(): Promise<void> {
    if (shareableUrl === null || shareableUrl === "") {
      return;
    }
    try {
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.clipboard?.writeText === "function"
      ) {
        await navigator.clipboard.writeText(shareableUrl);
        setCopiedLink(true);
      }
    } catch {
      setCopiedLink(false);
    }
  }

  return (
    <>
      <div className={styles.roomTopBadges}>
        <span className={styles.roomCodeBadge} aria-label={`Código da sala ${roomCode}`}>
          Sala: {roomCode}
        </span>
        <span
          className={`${styles.statusPill} ${
            status === "connected" ? styles.statusOnline : styles.statusWarn
          }`}
        >
          {status === "connected" ? (
            <Wifi size={12} aria-hidden="true" />
          ) : (
            <WifiOff size={12} aria-hidden="true" />
          )}
          {status === "connected"
            ? "Conectado"
            : status === "reconnecting"
              ? "Reconectando"
              : "Desconectado"}
        </span>
      </div>

      {shareableUrl !== null ? (
        <button
          type="button"
          className={screenKitStyles.btnSecondary}
          onClick={() => {
            void handleCopyShareLink();
          }}
        >
          {copiedLink ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
          {copiedLink ? "Link copiado" : "Copiar link"}
        </button>
      ) : null}

      {onRequestSync ? (
        <button
          type="button"
          className={screenKitStyles.btnSecondary}
          onClick={onRequestSync}
          disabled={isSyncing}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Sincronizar
        </button>
      ) : null}

      {onLeave ? (
        <button type="button" className={screenKitStyles.btnDanger} onClick={onLeave}>
          <LogOut size={14} aria-hidden="true" />
          Sair
        </button>
      ) : null}
    </>
  );
});
