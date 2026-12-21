import { screenKitStyles } from "../../ui/screenKit";
import styles from "../GrimoireScreen.module.css";

export interface GrimoireLoadingStateProps {
  readonly label: string;
  readonly error?: string | null;
  readonly onRetry?: () => void;
}

export function GrimoireLoadingState({ label, error, onRetry }: GrimoireLoadingStateProps) {
  return (
    <section className={`${screenKitStyles.panel} ${styles.loadingPanel}`} aria-live="polite">
      <div className={styles.loadingTitle}>
        {error !== null && error !== undefined && error !== "" ? "Falha ao abrir catálogo" : label}
      </div>
      <p className={styles.loadingHint}>
        {error !== null && error !== undefined && error !== ""
          ? error
          : "Carregando registros do compêndio sob demanda..."}
      </p>
      {error !== null && error !== undefined && error !== "" && onRetry ? (
        <button type="button" className={screenKitStyles.btnSecondary} onClick={onRetry}>
          Tentar novamente
        </button>
      ) : null}
    </section>
  );
}
