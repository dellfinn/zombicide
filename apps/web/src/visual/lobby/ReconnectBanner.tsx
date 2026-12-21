import { AlertTriangle, RefreshCw, WifiOff, X } from "../icons";
import styles from "./ReconnectBanner.module.css";
import type { ReconnectBannerProps } from "./types";

export function ReconnectBanner({
  status,
  roomCode,
  reconnectAttempt = 0,
  isSyncing = false,
  lastRejected = null,
  onRequestSync,
  onDismissRejection,
  className,
}: ReconnectBannerProps) {
  const showConnectionNotice =
    status === "reconnecting" ||
    status === "disconnected" ||
    status === "error" ||
    status === "connecting" ||
    isSyncing;

  const showRejectionNotice = !showConnectionNotice && lastRejected !== null;

  if (!showConnectionNotice && !showRejectionNotice) {
    return null;
  }

  const isErrorTone = status === "error" || showRejectionNotice;
  const isSyncTone = !isErrorTone && (isSyncing || status === "connecting");

  let title = "Sincronizando sala...";
  let detail =
    roomCode !== null && roomCode !== undefined && roomCode !== ""
      ? `Atualizando estado da sala ${roomCode} com o servidor.`
      : "Aguardando resposta do servidor.";

  if (status === "reconnecting") {
    title = "Conexão instável — reconectando à sala";
    detail =
      reconnectAttempt > 0
        ? `Tentativa ${reconnectAttempt}. Seu estado local foi preservado e a sala será ressincronizada automaticamente.`
        : "Seu estado local foi preservado. Aguardando retorno da conexão para ressincronizar.";
  } else if (status === "disconnected") {
    title = "Desconectado do servidor";
    detail =
      roomCode !== null && roomCode !== undefined && roomCode !== ""
        ? `A sala ${roomCode} está pausada localmente até restabelecer a conexão.`
        : "Reconecte-se para retomar a sessão multiplayer.";
  } else if (status === "error") {
    title = "Não foi possível conectar ao servidor";
    detail = "Verifique sua rede ou tente sincronizar novamente.";
  } else if (showRejectionNotice) {
    title = `Ação recusada (${lastRejected.code})`;
    detail =
      typeof lastRejected.currentRevision === "number"
        ? `${lastRejected.message} (revisão atual: ${lastRejected.currentRevision})`
        : lastRejected.message;
  }

  const bannerClassName = [
    styles.banner,
    isErrorTone ? styles.bannerError : "",
    isSyncTone ? styles.bannerSyncing : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={bannerClassName} role={isErrorTone ? "alert" : "status"} aria-live="polite">
      <div className={styles.content}>
        {isErrorTone ? (
          <AlertTriangle
            size={20}
            className={`${styles.icon} ${styles.iconError}`}
            aria-hidden="true"
          />
        ) : status === "reconnecting" || status === "disconnected" ? (
          <WifiOff size={20} className={styles.icon} aria-hidden="true" />
        ) : (
          <RefreshCw size={20} className={`${styles.icon} ${styles.spin}`} aria-hidden="true" />
        )}

        <div className={styles.textGroup}>
          <p className={styles.title}>{title}</p>
          <p className={styles.detail}>{detail}</p>
        </div>
      </div>

      <div className={styles.actions}>
        {onRequestSync && roomCode !== null && roomCode !== undefined && roomCode !== "" && (
          <button
            type="button"
            className={styles.actionButton}
            onClick={onRequestSync}
            disabled={isSyncing}
          >
            <RefreshCw
              size={14}
              className={isSyncing ? styles.spin : undefined}
              aria-hidden="true"
            />
            {isSyncing ? "Sincronizando..." : "Sincronizar agora"}
          </button>
        )}

        {showRejectionNotice && onDismissRejection && (
          <button
            type="button"
            className={styles.dismissButton}
            onClick={onDismissRejection}
            aria-label="Fechar aviso"
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
