import { DEFAULT_NAVIGATION_THEME, getAccessibilityCue, resolveRoleColor } from "../theme";
import type { NavigationRejectionFeedback, NavigationTheme, NavigationVisualRole } from "../types";
import styles from "./NavigationFeedbackOverlay.module.css";

export interface NavigationFeedbackOverlayProps {
  readonly rejection: NavigationRejectionFeedback | null;
  readonly onDismissRejection?: () => void;
  readonly theme?: NavigationTheme;
  readonly showLegend?: boolean;
}

const LEGEND_ITEMS: readonly {
  readonly role: NavigationVisualRole;
  readonly label: string;
}[] = [
  { role: "allowed", label: "Destino permitido" },
  { role: "blocked", label: "Bloqueio / alvo" },
  { role: "interaction", label: "Porta / interação" },
  { role: "selected", label: "Selecionado" },
  { role: "inspect", label: "Inspeção" },
];

function RejectionBanner({
  rejection,
  onDismiss,
}: {
  readonly rejection: NavigationRejectionFeedback;
  readonly onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      aria-live={rejection.ariaLive}
      className={styles.rejectionBanner}
      style={{ borderColor: rejection.color }}
    >
      <div className={styles.rejectionContent}>
        <span className={styles.glyph} style={{ color: rejection.color }} aria-hidden="true">
          {rejection.cue.glyph}
        </span>
        <span>{rejection.message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          className={styles.dismissButton}
          onClick={onDismiss}
          aria-label="Fechar aviso de navegação"
        >
          Fechar
        </button>
      )}
    </div>
  );
}

/**
 * Painel HUD acessível para exibir recusas de movimento/porta (via `explainCommandRejection`)
 * e legenda combinada de cor + símbolo.
 */
export function NavigationFeedbackOverlay({
  rejection,
  onDismissRejection,
  theme = DEFAULT_NAVIGATION_THEME,
  showLegend = true,
}: NavigationFeedbackOverlayProps) {
  return (
    <div className={styles.container}>
      {rejection && <RejectionBanner rejection={rejection} onDismiss={onDismissRejection} />}
      {showLegend && (
        <div className={styles.legendBar} aria-label="Legenda de navegação">
          {LEGEND_ITEMS.map((item) => {
            const cue = getAccessibilityCue(item.role);
            const bg = resolveRoleColor(item.role, theme);
            return (
              <span key={item.role} className={styles.legendItem}>
                <span className={styles.swatch} style={{ backgroundColor: bg }} aria-hidden="true">
                  {theme.showAccessibilitySymbols ? cue.glyph : ""}
                </span>
                <span>{item.label}</span>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
