import { useEffect, useMemo, useRef } from "react";
import { Dices, Swords, X } from "../icons";
import { OrnateButton } from "../ui/OrnateButton";
import { OrnateFrame } from "../ui/OrnateFrame";
import { CombatSummaryRibbon, DiceFallback2DGrid, DiceOutcomeRow } from "./DiceTrayParts";
import styles from "./DiceTrayOverlay.module.css";
import {
  classifyDiceRolls,
  formatDiceTraySummary,
  type DiceRollClassification,
  type DiceTraySummary,
} from "./stateMapping";
import type { DiceTrayCombatSummary, DiceTrayOverlayProps } from "./types";
import { useDiceRollAnimation } from "./useDiceRollAnimation";

function useEscapeClose(visible: boolean, onClose?: () => void) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!visible) return () => {};
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && onCloseRef.current) {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [visible]);
}

function DiceTrayHeader(props: {
  readonly title: string;
  readonly subtitle?: string;
  readonly hasCombatSummary: boolean;
  readonly onClose?: () => void;
}) {
  const hasSubtitle = props.subtitle !== undefined && props.subtitle !== "";
  return (
    <header className={styles.header}>
      <div className={styles.titleRow}>
        {props.hasCombatSummary ? (
          <Swords size={16} color="#f5d996" className={styles.titleIcon} aria-hidden="true" />
        ) : (
          <Dices size={16} color="#f5d996" className={styles.titleIcon} aria-hidden="true" />
        )}
        <div className={styles.titleGroup}>
          <h3 className={styles.title}>{props.title}</h3>
          {hasSubtitle && <p className={styles.subtitle}>{props.subtitle}</p>}
        </div>
      </div>
      {props.onClose && (
        <button
          type="button"
          className={styles.closeButton}
          onClick={props.onClose}
          aria-label="Fechar bandeja de dados (Esc)"
          title="Fechar (Esc)"
        >
          <X size={13} aria-hidden="true" />
        </button>
      )}
    </header>
  );
}

interface DiceTrayBodyProps {
  readonly classification: DiceRollClassification;
  readonly rollsSignature: string;
  readonly isRolling: boolean;
  readonly spinStep: number;
  readonly combatSummary?: DiceTrayCombatSummary;
  readonly summary: DiceTraySummary;
}

function DiceTrayBody(props: DiceTrayBodyProps) {
  return (
    <>
      <div className={styles.stageBox}>
        {props.classification.totalDice === 0 ? (
          <p className={styles.emptyState}>Nenhum dado rolado.</p>
        ) : (
          <>
            <DiceFallback2DGrid
              classification={props.classification}
              rollsSignature={props.rollsSignature}
              isRolling={props.isRolling}
              spinStep={props.spinStep}
            />
            <DiceOutcomeRow
              classification={props.classification}
              rollsSignature={props.rollsSignature}
              isRolling={props.isRolling}
            />
          </>
        )}
      </div>
      {!props.combatSummary && (
        <footer className={styles.footer}>
          <span className={styles.thresholdTag}>Acerto: {props.summary.thresholdLabel}</span>
          <span className={styles.summary}>
            <span>Acertos:</span>
            <strong className={styles.hitsCount}>
              {props.isRolling ? "—" : props.classification.serverHits}
            </strong>
            <span>/ {props.classification.totalDice}</span>
          </span>
        </footer>
      )}
    </>
  );
}

function DiceTrayActions(props: {
  readonly isRolling: boolean;
  readonly handleSkip: () => void;
  readonly onClose?: () => void;
}) {
  if (!props.isRolling && props.onClose === undefined) return null;
  return (
    <div className={styles.bottomActions}>
      {props.isRolling && (
        <OrnateButton
          variant="ghost"
          size="sm"
          onClick={props.handleSkip}
          aria-label="Pular animação dos dados"
        >
          Pular
        </OrnateButton>
      )}
      {props.onClose && (
        <OrnateButton
          variant={props.isRolling ? "default" : "primary"}
          size="sm"
          shortcut="Esc"
          onClick={props.onClose}
        >
          Fechar
        </OrnateButton>
      )}
    </div>
  );
}

const DIALOG_RESET_STYLE = {
  padding: 0,
  border: "none",
  background: "transparent",
  color: "inherit",
  margin: 0,
} as const;

export function DiceTrayOverlay(props: DiceTrayOverlayProps) {
  const { rolls, threshold, hits, effectiveRolls, rollId, subtitle, combatSummary, onClose } =
    props;
  const sides = props.sides ?? 6;
  const title = props.title ?? "Rolagem de Combate";
  const animate = props.animate ?? true;
  const animationDurationMs = props.animationDurationMs ?? 650;
  const visible = props.visible ?? true;

  const classification = useMemo(
    () => classifyDiceRolls(rolls, threshold, hits, effectiveRolls, sides),
    [rolls, threshold, hits, effectiveRolls, sides],
  );
  const rollsSignature = useMemo(
    () => `${rollId ?? ""}|${threshold}|${hits}|${rolls.join(",")}`,
    [rollId, threshold, hits, rolls],
  );
  const { isRolling, spinStep, handleSkip } = useDiceRollAnimation({
    visible,
    animate,
    animationDurationMs,
    rollsSignature,
    classification,
    onAnimationComplete: props.onAnimationComplete,
  });
  useEscapeClose(visible, onClose);
  const summary = useMemo(
    () => formatDiceTraySummary(classification, combatSummary, isRolling),
    [classification, combatSummary, isRolling],
  );
  if (!visible) return null;

  const shellClass =
    props.className !== undefined && props.className !== ""
      ? `${styles.shell} ${props.className}`
      : styles.shell;
  return (
    <dialog
      open
      className={shellClass}
      aria-label={title}
      aria-live="polite"
      data-rolling={isRolling ? "true" : "false"}
      style={DIALOG_RESET_STYLE}
    >
      <OrnateFrame
        variant={summary.frameVariant}
        padding="md"
        glow={summary.showGlow}
        className={combatSummary ? `${styles.tray} ${styles.trayWithRibbon}` : styles.tray}
      >
        <DiceTrayHeader
          title={title}
          subtitle={subtitle}
          hasCombatSummary={combatSummary !== undefined}
          onClose={onClose}
        />
        <DiceTrayBody
          classification={classification}
          rollsSignature={rollsSignature}
          isRolling={isRolling}
          spinStep={spinStep}
          combatSummary={combatSummary}
          summary={summary}
        />
      </OrnateFrame>
      {combatSummary && (
        <CombatSummaryRibbon
          combatSummary={combatSummary}
          summary={summary}
          isRolling={isRolling}
        />
      )}
      <DiceTrayActions isRolling={isRolling} handleSkip={handleSkip} onClose={onClose} />
    </dialog>
  );
}
