export interface LazyScreenFallbackProps {
  readonly label: string;
}

export function LazyScreenFallback({ label }: LazyScreenFallbackProps) {
  return (
    <output
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        background: "radial-gradient(circle at 50% 35%, #1d1711 0%, #0d0c0b 75%)",
        color: "#f3ca72",
        fontFamily: "Georgia, 'Times New Roman', serif",
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        fontSize: 15,
      }}
      aria-live="polite"
    >
      <span>{label}</span>
    </output>
  );
}
