import {
  ArmorRollOverlay,
  ExtraActivationBanner,
  NecromancerSpawnOverlay,
  SpawnCardOverlay,
} from "../ui";
import uiStyles from "../ui/uiKit.module.css";
import { PILL_SKIP_SIDE } from "./RoundEventBanners";
import type { RoundPresentationItem } from "./roundPresentationQueue";

const SIDE_CARD_STYLE = {
  pointerEvents: "auto",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 10,
  maxWidth: "calc(100vw - 32px)",
  padding: "12px 14px",
  borderRadius: 14,
  background: "linear-gradient(180deg, rgba(16, 12, 10, 0.88), rgba(10, 8, 7, 0.92))",
  border: "1px solid rgba(212, 168, 83, 0.42)",
  boxShadow: "0 18px 46px rgba(0, 0, 0, 0.78)",
  backdropFilter: "blur(6px)",
} as const;

const SIDE_HEADER_STYLE = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
  width: "100%",
  paddingBottom: 6,
  borderBottom: "1px solid rgba(212, 168, 83, 0.22)",
} as const;

const SIDE_BADGE_STYLE = {
  fontSize: 10,
  fontWeight: 800,
  padding: "2px 7px",
  borderRadius: 999,
  background: "rgba(185, 28, 28, 0.32)",
  border: "1px solid rgba(248, 113, 113, 0.5)",
  color: "#fecaca",
} as const;

const SIDE_TITLE_STYLE = {
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "#f5d996",
} as const;

const SIDE_DOT_STYLE = {
  width: 8,
  height: 8,
  borderRadius: "50%",
  background: "#ef4444",
  boxShadow: "0 0 10px rgba(239, 68, 68, 0.9)",
} as const;

const SIDE_FOOTER_STYLE = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  flexWrap: "wrap",
  width: "100%",
} as const;

const CENTER_MODAL_STYLE = {
  position: "fixed",
  inset: 0,
  zIndex: 19000000,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 10,
  background: "rgba(6, 5, 4, 0.42)",
  backdropFilter: "blur(2px)",
  pointerEvents: "auto",
} as const;

function SideSpawnHeader({
  stepLabel,
  zoneLabel,
  spawnedCount,
}: {
  readonly stepLabel: string;
  readonly zoneLabel: string;
  readonly spawnedCount: number;
}) {
  return (
    <div style={SIDE_HEADER_STYLE}>
      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
        <span aria-hidden="true" style={SIDE_DOT_STYLE} />
        <span style={SIDE_TITLE_STYLE}>
          {stepLabel} · {zoneLabel}
        </span>
      </div>
      {spawnedCount > 0 ? (
        <span style={SIDE_BADGE_STYLE}>
          +{spawnedCount} zumbi{spawnedCount === 1 ? "" : "s"}
        </span>
      ) : null}
    </div>
  );
}

export interface SideSpawnRevealProps {
  readonly current: Extract<RoundPresentationItem, { kind: "spawn_card" | "necromancer" }>;
  readonly rightOffsetPx: number;
  readonly autoAdvance: boolean;
  readonly autoDelayMs: number | null;
  readonly remaining: number;
  readonly onAdvance: () => void;
  readonly onDismissAll: () => void;
}

function SideSpawnCardBody({
  current,
  autoAdvance,
  onAdvance,
}: Pick<SideSpawnRevealProps, "current" | "autoAdvance" | "onAdvance">) {
  const manualAdvance = autoAdvance ? undefined : onAdvance;
  if (current.kind === "spawn_card") {
    return (
      <SpawnCardOverlay
        activeLevel={current.activeLevel}
        zoneLabel={current.zoneLabel}
        cards={current.cards}
        multiplier={current.multiplier}
        doubleSpawnStage={current.doubleSpawnStage}
        onContinue={manualAdvance}
      />
    );
  }
  return (
    <NecromancerSpawnOverlay
      zoneLabel={current.zoneLabel}
      bonusEscortText={current.bonusEscortText}
      activeNecromancersCount={current.activeNecromancersCount}
      onConfirm={manualAdvance}
    />
  );
}

function resolveSpawnStepLabel(
  current: Extract<RoundPresentationItem, { kind: "spawn_card" | "necromancer" }>,
): string {
  const hasSteps =
    current.spawnStepIndex !== undefined &&
    current.spawnStepIndex > 0 &&
    current.spawnStepTotal !== undefined &&
    current.spawnStepTotal > 0;
  return hasSteps ? `SPAWN ${current.spawnStepIndex}/${current.spawnStepTotal}` : "SPAWN DE ZUMBIS";
}

export function SideSpawnReveal(props: SideSpawnRevealProps) {
  const { current, autoAdvance, autoDelayMs } = props;
  const stepLabel = resolveSpawnStepLabel(current);
  return (
    <section
      aria-label={`Revelação de ${stepLabel} — ${current.zoneLabel}`}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 19000000,
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-end",
        paddingRight: props.rightOffsetPx,
        paddingLeft: 16,
        pointerEvents: "none",
      }}
    >
      <div style={SIDE_CARD_STYLE}>
        <SideSpawnHeader
          stepLabel={stepLabel}
          zoneLabel={current.zoneLabel}
          spawnedCount={current.revealedEnemyIds.length}
        />
        <SideSpawnCardBody
          current={current}
          autoAdvance={autoAdvance}
          onAdvance={props.onAdvance}
        />
        {autoAdvance && autoDelayMs !== null ? (
          <div className={uiStyles.autoDismissTrack} aria-hidden="true">
            <div
              key={current.id}
              className={uiStyles.autoDismissFill}
              style={{ animationDuration: `${autoDelayMs}ms` }}
            />
          </div>
        ) : null}
        {props.remaining > 0 ? (
          <div style={SIDE_FOOTER_STYLE}>
            <button type="button" onClick={props.onDismissAll} style={PILL_SKIP_SIDE}>
              Pular restantes (+{props.remaining})
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function CenterModalEvent({
  current,
  autoAdvance,
  autoDelayMs,
  remaining,
  onAdvance,
  onDismissAll,
}: {
  readonly current: Extract<RoundPresentationItem, { kind: "armor_roll" | "extra_activation" }>;
  readonly autoAdvance: boolean;
  readonly autoDelayMs: number | null;
  readonly remaining: number;
  readonly onAdvance: () => void;
  readonly onDismissAll: () => void;
}) {
  return (
    <section aria-label="Apresentação de evento da Fase dos Zumbis" style={CENTER_MODAL_STYLE}>
      {current.kind === "armor_roll" ? (
        <ArmorRollOverlay
          survivorName={current.survivorName}
          armorTarget={current.armorTarget}
          rolls={current.rolls}
          currentHealth={current.currentHealth}
          onAccept={onAdvance}
        />
      ) : (
        <>
          <ExtraActivationBanner
            zombieTypeLabel={current.zombieTypeLabel}
            reason={current.reason}
            onDismiss={autoAdvance ? undefined : onAdvance}
          />
          {autoAdvance && autoDelayMs !== null ? (
            <div
              className={uiStyles.autoDismissTrack}
              style={{ width: "min(440px, 80vw)" }}
              aria-hidden="true"
            >
              <div
                key={current.id}
                className={uiStyles.autoDismissFill}
                style={{ animationDuration: `${autoDelayMs}ms` }}
              />
            </div>
          ) : null}
        </>
      )}
      {remaining > 0 ? (
        <button type="button" onClick={onDismissAll} style={PILL_SKIP_SIDE}>
          Pular restantes (+{remaining})
        </button>
      ) : null}
    </section>
  );
}
