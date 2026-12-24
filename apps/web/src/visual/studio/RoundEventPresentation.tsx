import { useEffect, useRef, useState } from "react";
import { getSurvivorCardAsset } from "../hud/survivorCardAssets";
import { DangerLevelUpBanner, SurvivorDeathBanner } from "../ui";
import { TopEventBanner } from "./RoundEventBanners";
import { CenterModalEvent, SideSpawnReveal } from "./RoundEventModals";
import { resolveAutoDelayMs, type RoundPresentationItem } from "./roundPresentationQueue";

export {
  AUTO_ADVANCE_MS,
  SPAWN_REVEAL_DELAY_MS,
  buildRoundPresentationQueue,
  computeHiddenSpawnEnemyIds,
  computePresentationEnemyState,
  resolveAutoDelayMs,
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
    readonly autoDelayMs: number | null;
    readonly paused: boolean;
    readonly hovered: boolean;
    readonly remaining: number;
    readonly onHoverChange: (next: boolean) => void;
    readonly onTogglePause: () => void;
    readonly onAdvance: () => void;
    readonly onDismissAll: () => void;
  },
) {
  if (current.kind === "danger_level_up") {
    return (
      <DangerLevelUpBanner
        characterName={current.characterName}
        xp={current.xp}
        previousLevel={current.previousLevel}
        nextLevel={current.nextLevel}
        tableDangerChanged={current.tableDangerChanged}
        previousTableDanger={current.previousTableDanger}
        nextTableDanger={current.nextTableDanger}
        hasPendingSkillChoice={current.hasPendingSkillChoice}
        unlockedYellowAction={current.unlockedYellowAction}
        onContinue={shared.onAdvance}
      />
    );
  }
  if (current.kind === "survivor_death") {
    const asset = getSurvivorCardAsset(current.characterId, 0);
    return (
      <SurvivorDeathBanner
        survivorName={current.survivorName}
        portraitUrl={asset?.portraitUrl}
        zoneId={current.zoneId}
        causeLabel={current.causeLabel}
        remainingSurvivors={current.remainingSurvivors}
        previousTableDanger={current.previousTableDanger}
        nextTableDanger={current.nextTableDanger}
        onContinue={shared.onAdvance}
      />
    );
  }
  if (current.kind === "zombie_movement" || current.kind === "zombie_attack") {
    return <TopEventBanner current={current} {...shared} />;
  }
  if (current.kind === "spawn_card" || current.kind === "necromancer") {
    return (
      <SideSpawnReveal
        current={current}
        rightOffsetPx={shared.rightOffsetPx}
        autoAdvance={shared.autoAdvance}
        autoDelayMs={shared.autoDelayMs}
        remaining={shared.remaining}
        onAdvance={shared.onAdvance}
        onDismissAll={shared.onDismissAll}
      />
    );
  }
  return (
    <CenterModalEvent
      current={current}
      autoAdvance={shared.autoAdvance}
      autoDelayMs={shared.autoDelayMs}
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
  const isTopBanner =
    current !== undefined &&
    (current.kind === "zombie_movement" || current.kind === "zombie_attack");
  const paused =
    isTopBanner && pausedItemId !== null && current !== undefined && pausedItemId === current.id;
  const autoDelayMs = resolveAutoDelayMs(current);

  useAutoAdvanceTimer(
    autoAdvance,
    autoDelayMs,
    paused,
    isTopBanner && hovered,
    current?.id,
    onAdvance,
  );
  if (!current) return null;

  return renderPresentationItem(current, {
    rightOffsetPx,
    autoAdvance,
    autoDelayMs,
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
