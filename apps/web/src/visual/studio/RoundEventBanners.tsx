import type { RoundPresentationItem } from "./roundPresentationQueue";

const PILL_BASE = {
  borderRadius: 999,
  padding: "4px 10px",
  fontSize: 11,
  fontWeight: 600,
  cursor: "pointer",
} as const;
const PILL_NEXT = {
  ...PILL_BASE,
  border: "1px solid rgba(212, 168, 83, 0.55)",
  background: "rgba(212, 168, 83, 0.18)",
  color: "#fef3c7",
  padding: "4px 11px",
  fontWeight: 700,
} as const;
const PILL_SKIP_TOP = {
  ...PILL_BASE,
  border: "1px solid rgba(212, 168, 83, 0.4)",
  background: "rgba(18, 14, 11, 0.88)",
  color: "#d9ccb6",
} as const;
export const PILL_SKIP_SIDE = { ...PILL_SKIP_TOP, padding: "4px 12px" } as const;
const TOP_CARD_BASE = {
  pointerEvents: "auto",
  display: "flex",
  alignItems: "center",
  gap: 14,
  flexWrap: "wrap",
  maxWidth: "min(720px, calc(100vw - 32px))",
  padding: "10px 16px",
  borderRadius: 12,
  background: "linear-gradient(180deg, rgba(18, 13, 11, 0.9), rgba(10, 8, 7, 0.94))",
  boxShadow: "0 14px 36px rgba(0, 0, 0, 0.72)",
  backdropFilter: "blur(6px)",
} as const;

interface SharedBannerControlsProps {
  readonly autoAdvance: boolean;
  readonly paused: boolean;
  readonly hovered: boolean;
  readonly remaining: number;
  readonly onTogglePause: () => void;
  readonly onAdvance?: () => void;
  readonly onDismissAll: () => void;
  readonly variant: "top" | "side";
}

function resolvePauseText(variant: "top" | "side", paused: boolean, hovered: boolean): string {
  if (paused) return variant === "side" ? "Retomar auto" : "Retomar";
  if (hovered) return variant === "side" ? "Pausado (hover)" : "Pausado";
  return "Pausar";
}

export function BannerActionButtons(props: SharedBannerControlsProps) {
  const pauseStyle = {
    ...PILL_BASE,
    border: "1px solid rgba(212, 168, 83, 0.35)",
    background: props.paused ? "rgba(212, 168, 83, 0.22)" : "rgba(20, 16, 13, 0.85)",
    color: props.paused ? "#fde68a" : "#cbbda6",
  };
  return (
    <>
      {props.autoAdvance ? (
        <button type="button" onClick={props.onTogglePause} style={pauseStyle}>
          {resolvePauseText(props.variant, props.paused, props.hovered)}
        </button>
      ) : null}
      {props.onAdvance !== undefined ? (
        <button type="button" onClick={props.onAdvance} style={PILL_NEXT}>
          Próximo
        </button>
      ) : null}
      {props.remaining > 0 ? (
        <button
          type="button"
          onClick={props.onDismissAll}
          style={props.variant === "side" ? PILL_SKIP_SIDE : PILL_SKIP_TOP}
        >
          {props.variant === "side"
            ? `Pular restantes (+${props.remaining})`
            : `Pular (+${props.remaining})`}
        </button>
      ) : null}
    </>
  );
}

function resolveTopBannerCopy(
  current: Extract<RoundPresentationItem, { kind: "zombie_movement" | "zombie_attack" }>,
) {
  const isAttack = current.kind === "zombie_attack";
  const title = isAttack
    ? current.killed
      ? `ATAQUE LETAL · ${current.survivorName} caiu!`
      : `ATAQUE ZUMBI · ${current.survivorName}`
    : current.wave === "runner_second_action"
      ? "FASE DOS ZUMBIS · 2ª ação dos Corredores"
      : "FASE DOS ZUMBIS · Horda avançando";
  const clusterTotal = isAttack ? 1 : (current.clusterTotal ?? 1);
  const clusterIndex = isAttack ? 1 : (current.clusterIndex ?? 1);
  const movementProgressSuffix =
    !isAttack && clusterTotal > 1
      ? ` · Grupo ${clusterIndex}/${clusterTotal}`
      : !isAttack && current.waveTotal > 1
        ? ` · Onda ${current.waveIndex}/${current.waveTotal}`
        : "";
  const subtitle = isAttack
    ? `Zona ${current.zoneId} · ${current.attackCount} ataque${current.attackCount === 1 ? "" : "s"} · -${current.totalDamage} HP${current.armorIgnored ? " (ignora armadura)" : " (sem armadura)"} · HP restante: ${current.remainingHealth}`
    : `${current.moves.length} zumbi${current.moves.length === 1 ? "" : "s"} em movimento${movementProgressSuffix}`;
  const accentColor = isAttack
    ? "#ef4444"
    : current.wave === "runner_second_action"
      ? "#f59e0b"
      : "#d4a853";
  return { isAttack, title, subtitle, accentColor };
}

interface TopEventBannerProps {
  readonly current: Extract<RoundPresentationItem, { kind: "zombie_movement" | "zombie_attack" }>;
  readonly rightOffsetPx: number;
  readonly autoAdvance: boolean;
  readonly paused: boolean;
  readonly hovered: boolean;
  readonly remaining: number;
  readonly onHoverChange: (next: boolean) => void;
  readonly onTogglePause: () => void;
  readonly onAdvance: () => void;
  readonly onDismissAll: () => void;
}

function TopBannerContent({
  isAttack,
  title,
  subtitle,
  accentColor,
}: ReturnType<typeof resolveTopBannerCopy>) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <span
        aria-hidden="true"
        style={{
          width: 9,
          height: 9,
          borderRadius: "50%",
          background: accentColor,
          boxShadow: `0 0 10px ${accentColor}`,
          flexShrink: 0,
        }}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span
          style={{
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: "0.07em",
            textTransform: "uppercase",
            color: isAttack ? "#fecaca" : "#f5d996",
          }}
        >
          {title}
        </span>
        <span style={{ fontSize: 11, color: "#d8cbb8" }}>{subtitle}</span>
      </div>
    </div>
  );
}

export function TopEventBanner(props: TopEventBannerProps) {
  const copy = resolveTopBannerCopy(props.current);
  const border = `1px solid ${copy.isAttack ? "rgba(239, 68, 68, 0.55)" : "rgba(212, 168, 83, 0.45)"}`;
  return (
    <section
      aria-label={copy.title}
      style={{
        position: "fixed",
        top: 94,
        left: 0,
        right: props.rightOffsetPx > 60 ? props.rightOffsetPx - 16 : 0,
        zIndex: 19000000,
        display: "flex",
        justifyContent: "center",
        padding: "0 16px",
        pointerEvents: "none",
      }}
    >
      <div
        onMouseEnter={() => {
          props.onHoverChange(true);
        }}
        onMouseLeave={() => {
          props.onHoverChange(false);
        }}
        style={{ ...TOP_CARD_BASE, border }}
      >
        <TopBannerContent {...copy} />
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto" }}>
          <BannerActionButtons variant="top" {...props} />
        </div>
      </div>
    </section>
  );
}
