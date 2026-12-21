import type { ButtonHTMLAttributes, CSSProperties } from "react";
import medallionUrl from "./assets/bottom/end-turn-medallion.webp";

export interface EndTurnButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly label?: string;
  readonly shortcutHint?: string;
  readonly pulse?: boolean;
}

function splitLabelLines(label: string): readonly string[] {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [label.trim()];
  if (words.length === 2) return [words[0], words[1]];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

const BASE_BUTTON_STYLE: CSSProperties = {
  position: "relative",
  width: 142,
  height: 142,
  margin: 0,
  padding: 0,
  border: "none",
  borderRadius: "50%",
  background: "transparent",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
  overflow: "visible",
  transition: "transform 0.16s ease, filter 0.18s ease, opacity 0.16s ease",
  filter: "drop-shadow(0 8px 18px rgba(0, 0, 0, 0.84))",
};

const DISABLED_STYLE: CSSProperties = {
  cursor: "not-allowed",
  opacity: 0.56,
  filter: "grayscale(0.55) brightness(0.72) drop-shadow(0 6px 14px rgba(0, 0, 0, 0.72))",
};

const ART_STYLE: CSSProperties = {
  position: "absolute",
  inset: -6,
  width: "calc(100% + 12px)",
  height: "calc(100% + 12px)",
  objectFit: "contain",
  pointerEvents: "none",
  userSelect: "none",
};

const GLOW_RING_STYLE: CSSProperties = {
  position: "absolute",
  width: 90,
  height: 90,
  borderRadius: "50%",
  background:
    "radial-gradient(circle, rgba(255, 226, 144, 0.24) 0%, rgba(212, 152, 54, 0.14) 55%, rgba(0, 0, 0, 0) 76%)",
  boxShadow: "inset 0 0 18px rgba(255, 214, 118, 0.34), 0 0 16px rgba(240, 184, 72, 0.28)",
  pointerEvents: "none",
};

const TEXT_STACK_STYLE: CSSProperties = {
  position: "relative",
  zIndex: 2,
  width: 86,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 2,
  textAlign: "center",
  pointerEvents: "none",
  paddingTop: 2,
};

const LINE_STYLE: CSSProperties = {
  fontFamily: "Georgia, 'Times New Roman', serif",
  fontSize: 10.8,
  fontWeight: 800,
  lineHeight: 1.15,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: "#fff6dc",
  textShadow:
    "0 1px 0 rgba(56, 32, 6, 0.96), 0 2px 6px rgba(0, 0, 0, 0.96), 0 0 10px rgba(255, 206, 98, 0.48)",
  whiteSpace: "nowrap",
};

const SECOND_LINE_STYLE: CSSProperties = {
  ...LINE_STYLE,
  fontSize: 12.2,
  letterSpacing: "0.07em",
};

export function EndTurnButton({
  label = "Encerrar Turno",
  shortcutHint = "Enter",
  pulse = false,
  className,
  disabled,
  style,
  type = "button",
  ...rest
}: EndTurnButtonProps) {
  const lines = splitLabelLines(label).map((text, pos) => ({
    id: pos === 0 ? "primary" : "secondary",
    isSecond: pos === 1,
    text,
  }));
  const mergedStyle: CSSProperties = {
    ...BASE_BUTTON_STYLE,
    ...(disabled === true ? DISABLED_STYLE : null),
    ...style,
  };

  return (
    <button
      type={type}
      className={className}
      disabled={disabled}
      data-end-turn-pulse={pulse ? "true" : "false"}
      aria-label={`${label}${shortcutHint.length > 0 ? ` (${shortcutHint})` : ""}`}
      title={`${label}${shortcutHint.length > 0 ? ` [${shortcutHint}]` : ""}`}
      style={mergedStyle}
      {...rest}
    >
      <img src={medallionUrl} alt="" aria-hidden="true" style={ART_STYLE} draggable={false} />
      <span aria-hidden="true" style={GLOW_RING_STYLE} />
      <span style={TEXT_STACK_STYLE}>
        {lines.map((line) => (
          <span
            key={line.id}
            style={line.isSecond && line.text.length <= 6 ? SECOND_LINE_STYLE : LINE_STYLE}
          >
            {line.text}
          </span>
        ))}
      </span>
    </button>
  );
}
