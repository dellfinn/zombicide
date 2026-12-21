import { useEffect, useRef, useState } from "react";
import type { DiceRollClassification } from "./stateMapping";

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface RollAnimationState {
  readonly signature: string;
  readonly step: number;
  readonly finished: boolean;
  readonly skipSignal: number;
}

export interface UseDiceRollAnimationParams {
  readonly visible: boolean;
  readonly animate: boolean;
  readonly animationDurationMs: number;
  readonly rollsSignature: string;
  readonly classification: DiceRollClassification;
  readonly onAnimationComplete?: (classification: DiceRollClassification) => void;
}

function useRollInterval(
  params: UseDiceRollAnimationParams,
  onCompleteRef: React.RefObject<((c: DiceRollClassification) => void) | undefined>,
  setAnim: React.Dispatch<React.SetStateAction<RollAnimationState>>,
): void {
  const { visible, animate, animationDurationMs, rollsSignature, classification } = params;
  useEffect(() => {
    if (!visible || classification.totalDice === 0) return () => {};
    if (!animate || animationDurationMs <= 0 || prefersReducedMotion()) {
      onCompleteRef.current?.(classification);
      return () => {};
    }
    const totalSteps = Math.max(1, Math.floor(animationDurationMs / 80));
    let currentStep = 1;
    const intervalId = window.setInterval(() => {
      currentStep += 1;
      const done = currentStep > totalSteps;
      if (done) {
        window.clearInterval(intervalId);
        onCompleteRef.current?.(classification);
      }
      setAnim((prev) => ({
        signature: rollsSignature,
        step: done ? 0 : currentStep,
        finished: done,
        skipSignal: prev.signature === rollsSignature ? prev.skipSignal : 0,
      }));
    }, 80);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    visible,
    animate,
    animationDurationMs,
    rollsSignature,
    classification,
    onCompleteRef,
    setAnim,
  ]);
}

export function useDiceRollAnimation(params: UseDiceRollAnimationParams) {
  const {
    visible,
    animate,
    animationDurationMs,
    rollsSignature,
    classification,
    onAnimationComplete,
  } = params;
  const [anim, setAnim] = useState<RollAnimationState>({
    signature: rollsSignature,
    step: 0,
    finished: false,
    skipSignal: 0,
  });
  const onCompleteRef = useRef(onAnimationComplete);
  useEffect(() => {
    onCompleteRef.current = onAnimationComplete;
  }, [onAnimationComplete]);

  useRollInterval(params, onCompleteRef, setAnim);

  const shouldAnimate =
    visible &&
    classification.totalDice > 0 &&
    animate &&
    animationDurationMs > 0 &&
    !prefersReducedMotion();
  const isCurrentSig = anim.signature === rollsSignature;
  const isRolling = shouldAnimate && (!isCurrentSig || !anim.finished);

  const handleSkip = () => {
    setAnim((prev) => ({
      signature: rollsSignature,
      step: 0,
      finished: true,
      skipSignal: (prev.signature === rollsSignature ? prev.skipSignal : 0) + 1,
    }));
    onCompleteRef.current?.(classification);
  };

  return {
    isRolling,
    spinStep: isCurrentSig ? anim.step : 1,
    skipSignal: isCurrentSig ? anim.skipSignal : 0,
    handleSkip,
  };
}
