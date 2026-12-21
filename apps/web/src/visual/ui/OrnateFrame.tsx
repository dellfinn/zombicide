import type { HTMLAttributes, ReactNode } from "react";
import styles from "./uiKit.module.css";

export type OrnateFrameVariant = "bronze" | "parchment" | "crimson" | "arcane";
export type OrnateFramePadding = "none" | "sm" | "md" | "lg";

export interface OrnateFrameProps extends HTMLAttributes<HTMLDivElement> {
  readonly variant?: OrnateFrameVariant;
  readonly padding?: OrnateFramePadding;
  readonly glow?: boolean;
  readonly children: ReactNode;
}

const VARIANT_CLASS: Readonly<Record<OrnateFrameVariant, string>> = {
  bronze: "",
  parchment: styles.frameParchment,
  crimson: styles.frameCrimson,
  arcane: styles.frameArcane,
};

const PADDING_CLASS: Readonly<Record<OrnateFramePadding, string>> = {
  none: styles.padNone,
  sm: styles.padSm,
  md: styles.padMd,
  lg: styles.padLg,
};

const CORNER_VARIANT_CLASS: Readonly<Record<OrnateFrameVariant, string>> = {
  bronze: styles.cornerGold,
  parchment: styles.cornerGold,
  crimson: styles.cornerCrimson,
  arcane: styles.cornerArcane,
};

export function OrnateFrame({
  variant = "bronze",
  padding = "md",
  glow = false,
  className,
  children,
  ...rest
}: OrnateFrameProps) {
  const classes = [
    styles.frame,
    VARIANT_CLASS[variant],
    PADDING_CLASS[padding],
    glow ? styles.frameGlowGold : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const cornerTone = CORNER_VARIANT_CLASS[variant];

  return (
    <div className={classes} {...rest}>
      <span
        className={`${styles.frameCorner} ${styles.frameCornerTL} ${cornerTone}`}
        aria-hidden="true"
      />
      <span
        className={`${styles.frameCorner} ${styles.frameCornerTR} ${cornerTone}`}
        aria-hidden="true"
      />
      <span
        className={`${styles.frameCorner} ${styles.frameCornerBL} ${cornerTone}`}
        aria-hidden="true"
      />
      <span
        className={`${styles.frameCorner} ${styles.frameCornerBR} ${cornerTone}`}
        aria-hidden="true"
      />
      <div className={styles.frameInner}>{children}</div>
    </div>
  );
}
