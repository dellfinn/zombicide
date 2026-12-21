import { useEffect, useRef, useState } from "react";
import { TopEventBanner } from "./RoundEventBanners";
import { CenterModalEvent, SideSpawnReveal } from "./RoundEventModals";
import type { RoundPresentationItem } from "./roundPresentationQueue";

export {
  SPAWN_REVEAL_DELAY_MS,
  buildRoundPresentationQueue,
  computeHiddenSpawnEnemyIds,
  computePresentationEnemyState,
  type BuildPresentationInput,
  type PresentationEnemyState,
  type PresentationSpawnCardData,
  type RoundPresentationItem,
  type ZombieMovementWave,
} from "./roundPresentationQueue";

export interface RoundEventPresentationProps {
  readonly queue: readonly RoundPresentationItem[];
  readonly onAdvance: () => void;
  readonly onDismissAll: () => void;
  readonly rightOffsetPx?: number;
  readonly autoAdvance?: boolean;
}

const AUTO_ADVANCE_MS = {
  zombieAttack: 2400,
  movementFirstWave: 1750,
  movementRunnerWave: 1500,
  doubleOrigin: 2400,
  singleSpawn: 2800,
  doubleSpawn: 3600,
  necromancer: 3800,
} as const;

function resolveAutoDelayMs(current: RoundPresentationItem | undefined): number | null {
  if (!current) return null;
  if (current.kind === "zombie_attack") return AUTO_ADVANCE_MS.zombieAttack;
  if (current.kind === "zombie_movement") {
    return current.wave === "runner_second_action"
      ? AUTO_ADVANCE_MS.movementRunnerWave
      : AUTO_ADVANCE_MS.movementFirstWave;
  }
  if (current.kind === "spawn_card") {
    if (current.doubleSpawnStage === "origin") return AUTO_ADVANCE_MS.doubleOrigin;
    return current.multiplier > 1 ? AUTO_ADVANCE_MS.doubleSpawn : AUTO_ADVANCE_MS.singleSpawn;
  }
  if (current.kind === "necromancer") return AUTO_ADVANCE_MS.necromancer;
  return null;
}

function useAutoAdvanceTimer(
  autoAdvance: boolean,
  autoDelayMs: number | null,
  paused: boolean,
  hovered: boolean,
  currentId: string | undefined,
  onAdvance: () => void,
): void {
  const onAdvanceRef = useRef(onAdvance);
  useEffect(() => {
    onAdvanceRef.current = onAdvance;
  }, [onAdvance]);

  useEffect(() => {
    let timer: number | null = null;
    if (autoAdvance && autoDelayMs !== null && !paused && !hovered && currentId !== undefined) {
      timer = window.setTimeout(() => {
        onAdvanceRef.current();
      }, autoDelayMs);
    }
    return () => {
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [autoAdvance, autoDelayMs, paused, hovered, currentId]);
}

function renderPresentationItem(
  current: RoundPresentationItem,
  shared: {
    readonly rightOffsetPx: number;
    readonly autoAdvance: boolean;
    readonly paused: boolean;
    readonly hovered: boolean;
    readonly remaining: number;
    readonly onHoverChange: (next: boolean) => void;
    readonly onTogglePause: () => void;
    readonly onAdvance: () => void;
    readonly onDismissAll: () => void;
  },
) {
  if (current.kind === "zombie_movement" || current.kind === "zombie_attack") {
    return <TopEventBanner current={current} {...shared} />;
  }
  if (current.kind === "spawn_card" || current.kind === "necromancer") {
    return <SideSpawnReveal current={current} {...shared} />;
  }
  return (
    <CenterModalEvent
      current={current}
      remaining={shared.remaining}
      onAdvance={shared.onAdvance}
      onDismissAll={shared.onDismissAll}
    />
  );
}

export function RoundEventPresentation({
  queue,
  onAdvance,
  onDismissAll,
  rightOffsetPx = 28,
  autoAdvance = true,
}: RoundEventPresentationProps) {
  const current = queue[0] as RoundPresentationItem | undefined;
  const [pausedItemId, setPausedItemId] = useState<string | null>(null);
  const [hovered, setHovered] = useState(false);
  const paused = pausedItemId !== null && current !== undefined && pausedItemId === current.id;

  useAutoAdvanceTimer(
    autoAdvance,
    resolveAutoDelayMs(current),
    paused,
    hovered,
    current?.id,
    onAdvance,
  );
  if (!current) return null;

  return renderPresentationItem(current, {
    rightOffsetPx,
    autoAdvance,
    paused,
    hovered,
    remaining: queue.length - 1,
    onHoverChange: setHovered,
    onTogglePause: () => {
      setPausedItemId((prev) => (prev === current.id ? null : current.id));
    },
    onAdvance,
    onDismissAll,
  });
}
