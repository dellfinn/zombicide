import type { ReactNode } from "react";
import { type OrnateFrameVariant } from "./OrnateFrame";
import styles from "./uiKit.module.css";

export type OrnatePopoverPointer = "none" | "left" | "bottom";

export interface OrnatePopoverProps {
  readonly title: string;
  readonly badge?: string;
  readonly variant?: OrnateFrameVariant;
  readonly pointer?: OrnatePopoverPointer;
  readonly className?: string;
  readonly children: ReactNode;
}

const POPOVER_VARIANT_CLASS: Readonly<Record<OrnateFrameVariant, string>> = {
  bronze: styles.popoverBronze,
  parchment: styles.popoverParchment,
  crimson: styles.popoverCrimson,
  arcane: styles.popoverArcane,
};

const CORNER_VARIANT_CLASS: Readonly<Record<OrnateFrameVariant, string>> = {
  bronze: styles.cornerGold,
  parchment: styles.cornerGold,
  crimson: styles.cornerCrimson,
  arcane: styles.cornerArcane,
};

export function OrnatePopover({
  title,
  badge,
  variant = "parchment",
  pointer = "none",
  className,
  children,
}: OrnatePopoverProps) {
  const classes = [
    styles.popover,
    POPOVER_VARIANT_CLASS[variant],
    pointer === "bottom" ? styles.popoverWithPointerBottom : "",
    pointer === "left" ? styles.popoverWithPointerLeft : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const cornerTone = CORNER_VARIANT_CLASS[variant];

  return (
    <div className={classes}>
      <span
        className={`${styles.popoverCorner} ${styles.popoverCornerTL} ${cornerTone}`}
        aria-hidden="true"
      />
      <span
        className={`${styles.popoverCorner} ${styles.popoverCornerTR} ${cornerTone}`}
        aria-hidden="true"
      />
      <span
        className={`${styles.popoverCorner} ${styles.popoverCornerBL} ${cornerTone}`}
        aria-hidden="true"
      />
      <span
        className={`${styles.popoverCorner} ${styles.popoverCornerBR} ${cornerTone}`}
        aria-hidden="true"
      />

      <div className={styles.popoverHeader}>
        <span className={styles.popoverTitle}>{title}</span>
        {badge !== undefined && badge !== "" ? (
          <span className={styles.popoverBadge}>[{badge}]</span>
        ) : null}
      </div>
      <div className={styles.popoverDivider} aria-hidden="true" />
      <div className={styles.popoverBody}>{children}</div>

      {pointer === "bottom" ? (
        <span className={styles.popoverPointerBottom} aria-hidden="true" />
      ) : null}
      {pointer === "left" ? (
        <span className={styles.popoverPointerLeft} aria-hidden="true" />
      ) : null}
    </div>
  );
}
