import { Castle } from "../icons";
import styles from "./GameLoadingOverlay.module.css";

export type GameLoadingVariant = "fullscreen" | "overlay" | "inline";

export interface GameLoadingOverlayProps {
  readonly title?: string;
  readonly subtitle?: string;
  readonly variant?: GameLoadingVariant;
  /** Progresso opcional de 0 a 100. Se omitido, exibe barra indeterminada. */
  readonly progress?: number;
  readonly className?: string;
}

export function GameLoadingOverlay({
  title = "Carregando...",
  subtitle,
  variant = "overlay",
  progress,
  className,
}: GameLoadingOverlayProps) {
  const clampedProgress =
    typeof progress === "number" && Number.isFinite(progress)
      ? Math.max(0, Math.min(100, Math.round(progress)))
      : null;

  const rootClass = [
    styles.root,
    variant === "fullscreen"
      ? styles.variantFullscreen
      : variant === "inline"
        ? styles.variantInline
        : styles.variantOverlay,
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <output className={rootClass} aria-live="polite" aria-busy="true">
      <div className={styles.card}>
        <div className={styles.emblemWrap} aria-hidden="true">
          <span className={styles.ringOuter} />
          <span className={styles.ringInner} />
          <span className={styles.crestCore}>
            <Castle size={variant === "inline" ? 16 : 22} color="#f5d58b" />
          </span>
        </div>

        <div className={styles.textBlock}>
          <span className={styles.title}>{title}</span>
          {subtitle !== undefined && subtitle.length > 0 ? (
            <span className={styles.subtitle}>{subtitle}</span>
          ) : null}
        </div>

        <div className={styles.progressTrack} aria-hidden="true">
          {clampedProgress !== null ? (
            <span className={styles.progressFill} style={{ width: `${clampedProgress}%` }} />
          ) : (
            <span className={styles.progressIndeterminate} />
          )}
        </div>

        {clampedProgress !== null ? (
          <span className={styles.progressPct}>{clampedProgress}%</span>
        ) : null}
      </div>
    </output>
  );
}
