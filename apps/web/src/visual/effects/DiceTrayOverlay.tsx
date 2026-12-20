import { useEffect, useMemo, useRef, useState } from 'react'
import { Dices, Shield, Skull, Sparkles, Swords, Target, X } from '../icons'
import { OrnateButton } from '../ui/OrnateButton'
import { OrnateFrame } from '../ui/OrnateFrame'
import { Dice3DCanvas } from './Dice3DCanvas'
import styles from './DiceTrayOverlay.module.css'
import {
  classifyDiceRolls,
  formatDiceTraySummary,
  getDeterministicSpinFace,
} from './stateMapping'
import type { DiceTrayOverlayProps } from './types'

const D6_PIP_COORDS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[18, 18]],
  2: [
    [10, 10],
    [26, 26],
  ],
  3: [
    [10, 10],
    [18, 18],
    [26, 26],
  ],
  4: [
    [10, 10],
    [26, 10],
    [10, 26],
    [26, 26],
  ],
  5: [
    [10, 10],
    [26, 10],
    [18, 18],
    [10, 26],
    [26, 26],
  ],
  6: [
    [10, 9],
    [26, 9],
    [10, 18],
    [26, 18],
    [10, 27],
    [26, 27],
  ],
}

function DieFaceSvg({ value, sides }: { readonly value: number; readonly sides: number }) {
  const pips = sides === 6 ? D6_PIP_COORDS[value] : undefined

  if (pips) {
    return (
      <svg className={styles.dieSvg} viewBox="0 0 36 36" aria-hidden="true">
        {pips.map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r={3.2} fill="currentColor" />
        ))}
      </svg>
    )
  }

  return (
    <svg className={styles.dieSvg} viewBox="0 0 36 36" aria-hidden="true">
      <text
        x="18"
        y="23"
        textAnchor="middle"
        fontSize="16"
        fontWeight="800"
        fill="currentColor"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {value}
      </text>
    </svg>
  )
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function DiceTrayOverlay({
  rolls,
  threshold,
  hits,
  effectiveRolls,
  sides = 6,
  rollId,
  title = 'Rolagem de Combate',
  subtitle,
  combatSummary,
  animate = true,
  animationDurationMs = 650,
  visible = true,
  onClose,
  onAnimationComplete,
  className,
}: DiceTrayOverlayProps) {
  const classification = useMemo(
    () => classifyDiceRolls(rolls, threshold, hits, effectiveRolls, sides),
    [rolls, threshold, hits, effectiveRolls, sides],
  )

  const rollsSignature = useMemo(
    () => `${rollId ?? ''}|${threshold}|${hits}|${rolls.join(',')}`,
    [rollId, threshold, hits, rolls],
  )

  const [spinStep, setSpinStep] = useState<number>(0)
  const [isRolling, setIsRolling] = useState<boolean>(false)
  const [skipSignal, setSkipSignal] = useState<number>(0)
  const onCompleteRef = useRef(onAnimationComplete)
  onCompleteRef.current = onAnimationComplete

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!visible || !onCloseRef.current) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [visible])

  useEffect(() => {
    setSkipSignal(0)
    if (!visible || classification.totalDice === 0) {
      setIsRolling(false)
      return
    }

    if (!animate || animationDurationMs <= 0 || prefersReducedMotion()) {
      setIsRolling(false)
      onCompleteRef.current?.(classification)
      return
    }

    setIsRolling(true)
    setSpinStep(1)

    const tickMs = 80
    const totalSteps = Math.max(1, Math.floor(animationDurationMs / tickMs))
    let currentStep = 1

    const intervalId = window.setInterval(() => {
      currentStep += 1
      if (currentStep > totalSteps) {
        window.clearInterval(intervalId)
        setIsRolling(false)
        setSpinStep(0)
        onCompleteRef.current?.(classification)
        return
      }
      setSpinStep(currentStep)
    }, tickMs)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [visible, animate, animationDurationMs, rollsSignature, classification])

  const summary = useMemo(
    () => formatDiceTraySummary(classification, combatSummary, isRolling),
    [classification, combatSummary, isRolling],
  )

  const handleSkip = () => {
    setSkipSignal((prev) => prev + 1)
    setIsRolling(false)
    setSpinStep(0)
    onCompleteRef.current?.(classification)
  }

  if (!visible) {
    return null
  }

  const use3DStage = sides === 6 && classification.totalDice > 0

  const fallback2DGrid = (
    <div className={styles.felt2D}>
      {classification.dice.map((die) => {
        const shownValue = isRolling
          ? getDeterministicSpinFace(die.index, spinStep, die.value, classification.sides)
          : die.value

        const dieClasses = [styles.die]
        if (isRolling) {
          dieClasses.push(styles.dieRolling)
        } else if (die.isHit) {
          dieClasses.push(styles.dieHit)
          if (die.isMaxFace) {
            dieClasses.push(styles.dieCritical)
          }
        } else {
          dieClasses.push(styles.dieMiss)
        }

        return (
          <div
            key={`${rollsSignature}-${die.index}`}
            className={styles.dieSlot}
            data-die-index={die.index}
            data-die-value={die.value}
            data-die-outcome={die.outcome}
          >
            <div
              className={dieClasses.join(' ')}
              aria-label={`Dado ${die.index + 1}: ${die.value} (${die.isHit ? 'acerto' : 'erro'})`}
            >
              <DieFaceSvg value={shownValue} sides={classification.sides} />
            </div>
          </div>
        )
      })}
    </div>
  )

  return (
    <section
      className={className ? `${styles.shell} ${className}` : styles.shell}
      role="dialog"
      aria-label={title}
      aria-live="polite"
      data-rolling={isRolling ? 'true' : 'false'}
    >
      <OrnateFrame
        variant={summary.frameVariant}
        padding="md"
        glow={summary.showGlow}
        className={combatSummary ? `${styles.tray} ${styles.trayWithRibbon}` : styles.tray}
      >
        <header className={styles.header}>
          <div className={styles.titleRow}>
            {combatSummary ? (
              <Swords size={16} color="#f5d996" className={styles.titleIcon} aria-hidden="true" />
            ) : (
              <Dices size={16} color="#f5d996" className={styles.titleIcon} aria-hidden="true" />
            )}
            <div className={styles.titleGroup}>
              <h3 className={styles.title}>{title}</h3>
              {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              className={styles.closeButton}
              onClick={onClose}
              aria-label="Fechar bandeja de dados (Esc)"
              title="Fechar (Esc)"
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </header>

        <div className={styles.stageBox}>
          {classification.totalDice === 0 ? (
            <p className={styles.emptyState}>Nenhum dado rolado.</p>
          ) : (
            <>
              {use3DStage ? (
                <Dice3DCanvas
                  rolls={rolls}
                  threshold={threshold}
                  animate={animate && !prefersReducedMotion()}
                  durationMs={animationDurationMs}
                  skipSignal={skipSignal}
                  heightPx={110}
                  fallback={fallback2DGrid}
                />
              ) : (
                fallback2DGrid
              )}

              <div className={styles.outcomeRow} aria-label="Resultado dos dados">
                {classification.dice.map((die) => (
                  <div
                    key={`${rollsSignature}-chip-${die.index}`}
                    className={styles.outcomeChip}
                    data-die-index={die.index}
                    data-die-value={die.value}
                    data-die-outcome={die.outcome}
                    aria-label={`Dado ${die.index + 1}: ${die.value} (${die.isHit ? 'acerto' : 'erro'})`}
                  >
                    <span
                      className={
                        isRolling
                          ? `${styles.outcomePill} ${styles.outcomePillRolling}`
                          : die.isHit
                            ? `${styles.outcomePill} ${styles.outcomePillHit}`
                            : `${styles.outcomePill} ${styles.outcomePillMiss}`
                      }
                    >
                      {isRolling ? 'ROLANDO' : die.isHit ? 'ACERTO' : 'ERRO'}
                    </span>
                    <span
                      className={`${styles.dieBadge} ${
                        isRolling
                          ? styles.dieBadgeRolling
                          : die.isHit
                            ? styles.dieBadgeHit
                            : styles.dieBadgeMiss
                      }`}
                    >
                      {isRolling ? '…' : die.isHit ? `✓ ${die.value}` : `✕ ${die.value}`}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {!combatSummary && (
          <footer className={styles.footer}>
            <span className={styles.thresholdTag}>Acerto: {summary.thresholdLabel}</span>
            <span className={styles.summary}>
              <span>Acertos:</span>
              <strong className={styles.hitsCount}>
                {isRolling ? '—' : classification.serverHits}
              </strong>
              <span>/ {classification.totalDice}</span>
            </span>
          </footer>
        )}
      </OrnateFrame>

      {combatSummary && (
        <div className={styles.summaryRibbon} aria-label="Resumo do combate">
          <span className={styles.ribbonPrimary}>
            {combatSummary.weaponName.toUpperCase()} ({summary.thresholdLabel})
          </span>
          <span className={styles.ribbonDot}>·</span>
          {isRolling ? (
            <span className={styles.statBadge}>Rolando dados…</span>
          ) : (
            <>
              <span className={styles.statBadge}>
                <Target size={11} color="#fde68a" aria-hidden="true" />
                {summary.hitsLabel}
              </span>
              {summary.damageLabel && (
                <span
                  className={
                    summary.armorBlocked
                      ? `${styles.statBadge} ${styles.armorBadge}`
                      : styles.statBadge
                  }
                >
                  <Shield size={11} aria-hidden="true" />
                  {summary.damageLabel}
                </span>
              )}
              {summary.eliminatedLabel && (
                <span className={`${styles.statBadge} ${styles.eliminatedBadge}`}>
                  <Skull size={11} aria-hidden="true" />
                  {summary.eliminatedLabel}
                </span>
              )}
              {summary.xpLabel && (
                <span className={`${styles.statBadge} ${styles.xpBadge}`}>
                  <Sparkles size={11} aria-hidden="true" />
                  {summary.xpLabel}
                </span>
              )}
            </>
          )}
        </div>
      )}

      {(isRolling || onClose) && (
        <div className={styles.bottomActions}>
          {isRolling && (
            <OrnateButton
              variant="ghost"
              size="sm"
              onClick={handleSkip}
              aria-label="Pular animação dos dados"
            >
              Pular
            </OrnateButton>
          )}
          {onClose && (
            <OrnateButton
              variant={isRolling ? 'default' : 'primary'}
              size="sm"
              shortcut="Esc"
              onClick={onClose}
            >
              Fechar
            </OrnateButton>
          )}
        </div>
      )}
    </section>
  )
}
