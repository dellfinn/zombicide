import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./uiKit.module.css";

export type OrnateButtonVariant = "default" | "primary" | "danger" | "arcane" | "shield" | "ghost";
export type OrnateButtonSize = "sm" | "md" | "lg";

export interface OrnateButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: OrnateButtonVariant;
  readonly size?: OrnateButtonSize;
  readonly icon?: ReactNode;
  readonly shortcut?: string;
  readonly apCost?: number;
  readonly active?: boolean;
}

const VARIANT_CLASS: Readonly<Record<OrnateButtonVariant, string>> = {
  default: "",
  primary: styles.btnPrimary,
  danger: styles.btnDanger,
  arcane: styles.btnArcane,
  shield: styles.btnShield,
  ghost: styles.btnGhost,
};

const SIZE_CLASS: Readonly<Record<OrnateButtonSize, string>> = {
  sm: styles.btnSm,
  md: styles.btnMd,
  lg: styles.btnLg,
};

export function OrnateButton({
  variant = "default",
  size = "md",
  icon,
  shortcut,
  apCost,
  active = false,
  className,
  type = "button",
  children,
  ...rest
}: OrnateButtonProps) {
  const classes = [
    styles.btn,
    VARIANT_CLASS[variant],
    SIZE_CLASS[size],
    active ? styles.btnActive : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} {...rest}>
      {icon}
      <span>{children}</span>
      {(shortcut !== undefined && shortcut !== "") || apCost !== undefined ? (
        <span className={styles.btnBadgeRow}>
          {apCost !== undefined ? <span className={styles.apChip}>{apCost} PA</span> : null}
          {shortcut !== undefined && shortcut !== "" ? (
            <kbd className={styles.shortcutKey}>{shortcut}</kbd>
          ) : null}
        </span>
      ) : null}
    </button>
  );
}
