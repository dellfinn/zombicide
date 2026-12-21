import styles from "./GameHudLayout.module.css";
import type { GameHudLayoutProps } from "./types";

export function GameHudLayout({
  topLeftSlot,
  topSlot,
  bannerSlot,
  leftSlot,
  rightSlot,
  bottomSlot,
  logSlot,
  className,
  ariaLabel = "Interface da partida",
}: GameHudLayoutProps) {
  return (
    <section
      className={
        className !== undefined && className.length > 0
          ? `${styles.overlay} ${className}`
          : styles.overlay
      }
      aria-label={ariaLabel}
    >
      {topLeftSlot !== undefined && topLeftSlot !== null && topLeftSlot !== false ? (
        <div className={styles.topLeftSlot}>{topLeftSlot}</div>
      ) : null}
      {topSlot !== undefined && topSlot !== null && topSlot !== false ? (
        <div className={styles.topSlot}>{topSlot}</div>
      ) : null}
      {bannerSlot !== undefined && bannerSlot !== null && bannerSlot !== false ? (
        <div className={styles.bannerSlot}>{bannerSlot}</div>
      ) : null}
      {leftSlot !== undefined && leftSlot !== null && leftSlot !== false ? (
        <div className={styles.leftSlot}>{leftSlot}</div>
      ) : null}
      {rightSlot !== undefined && rightSlot !== null && rightSlot !== false ? (
        <div className={styles.rightSlot}>{rightSlot}</div>
      ) : null}
      {logSlot !== undefined && logSlot !== null && logSlot !== false ? (
        <div className={styles.logSlot}>{logSlot}</div>
      ) : null}
      {bottomSlot !== undefined && bottomSlot !== null && bottomSlot !== false ? (
        <div className={styles.bottomSlot}>{bottomSlot}</div>
      ) : null}
    </section>
  );
}
