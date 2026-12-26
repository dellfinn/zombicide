import { Html } from "../HtmlOverlay";
import styles from "./survivors.module.css";
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_MINIATURE_BASE_RADIUS } from "./constants";
import { createProceduralResourcePool } from "./proceduralAssets";
import { ZoneCrowdBadge } from "./SurvivorIndicators";
import { SurvivorMiniature } from "./SurvivorMiniature";
import type {
  SurvivorGroupProps,
  SurvivorsLayerProps,
  SurvivorVisualEntry,
  WorldVec3,
  ZoneWorldBounds,
} from "./types";
import { assignEntitiesToZoneSlots } from "./zoneLayout";

function sortZoneGroups(
  items: readonly (readonly [string, SurvivorVisualEntry[]])[],
): (readonly [string, SurvivorVisualEntry[]])[] {
  if (items.length <= 1) return [...items];
  const mid = Math.floor(items.length / 2);
  const left = sortZoneGroups(items.slice(0, mid));
  const right = sortZoneGroups(items.slice(mid));
  const merged: (readonly [string, SurvivorVisualEntry[]])[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i][0] <= right[j][0]) {
      merged.push(left[i++]);
    } else {
      merged.push(right[j++]);
    }
  }
  return [...merged, ...left.slice(i), ...right.slice(j)];
}

function SurvivorPartyNames({
  center,
  survivors,
}: {
  readonly center: WorldVec3;
  readonly survivors: readonly SurvivorVisualEntry[];
}) {
  return (
    <Html
      position={[center[0], 1.28, center[2]]}
      zIndexRange={[15, 0]}
      style={{ pointerEvents: "none" }}
    >
      <div className={styles.partyNames}>
        {survivors.map(({ state }) => (
          <span key={state.entityId} data-turn={state.isActiveTurn} data-ko={state.health <= 0}>
            <i style={{ backgroundColor: state.playerColor }} />
            {state.name}
            {state.health <= 0 ? " KO" : ""}
          </span>
        ))}
      </div>
    </Html>
  );
}

function useSurvivorGroupData(
  survivors: readonly SurvivorVisualEntry[],
  zoneBounds: ZoneWorldBounds,
  baseRadius: number,
  layoutOptions: SurvivorGroupProps["layoutOptions"],
) {
  const pool = useMemo(() => createProceduralResourcePool(baseRadius), [baseRadius]);
  useEffect(
    () => () => {
      pool.dispose();
    },
    [pool],
  );
  const entryById = useMemo(
    () => new Map(survivors.map((entry) => [entry.state.entityId, entry])),
    [survivors],
  );
  const layout = useMemo(
    () =>
      assignEntitiesToZoneSlots(
        survivors.map((e) => e.state.entityId),
        zoneBounds,
        baseRadius,
        layoutOptions,
      ),
    [survivors, zoneBounds, baseRadius, layoutOptions],
  );
  return { pool, entryById, layout };
}

export function SurvivorGroup(props: SurvivorGroupProps) {
  const { zoneBounds, survivors, baseRadius = DEFAULT_MINIATURE_BASE_RADIUS } = props;
  const { labelMode = "always", reducedMotion = false, moveLerpSpeed = 10 } = props;
  const { showCrowdBadge = true, layoutOptions, onInspectZoneCrowd } = props;
  const { pool, entryById, layout } = useSurvivorGroupData(
    survivors,
    zoneBounds,
    baseRadius,
    layoutOptions,
  );
  if (survivors.length === 0) return null;
  const groupedNames = labelMode === "always" && survivors.length > 1;
  const visibleSlots = layout.assignments.filter(
    (slot) => slot.visible && entryById.has(slot.entityId),
  );

  return (
    <group name={`survivor-zone-group-${zoneBounds.zoneId}`}>
      {visibleSlots.map((slot) => {
        const entry = entryById.get(slot.entityId)!;
        return (
          <SurvivorMiniature
            key={slot.entityId}
            state={entry.state}
            model={entry.model}
            position={slot.worldPosition}
            scale={slot.scaleFactor}
            labelMode={groupedNames ? "none" : labelMode}
            reducedMotion={reducedMotion}
            moveLerpSpeed={moveLerpSpeed}
            resourcePool={pool}
            onSelect={props.onSelect}
            onHoverChange={props.onHoverChange}
            onModelStatusChange={props.onModelStatusChange}
          />
        );
      })}
      {groupedNames && <SurvivorPartyNames center={zoneBounds.center} survivors={survivors} />}
      {showCrowdBadge && (!groupedNames || onInspectZoneCrowd !== undefined) && (
        <ZoneCrowdBadge
          summary={layout.summary}
          anchorPosition={zoneBounds.center}
          onInspect={onInspectZoneCrowd}
        />
      )}
    </group>
  );
}

function groupSurvivorsByZone(
  survivors: readonly SurvivorVisualEntry[],
  zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>,
): (readonly [string, SurvivorVisualEntry[]])[] {
  const groups = new Map<string, SurvivorVisualEntry[]>();
  for (const entry of survivors) {
    const zoneId = entry.state.zoneId;
    if (!(zoneId in zoneBoundsById)) continue;
    const list = groups.get(zoneId);
    if (list) list.push(entry);
    else groups.set(zoneId, [entry]);
  }
  return sortZoneGroups(Array.from(groups.entries()));
}

export function SurvivorsLayer({
  survivors,
  zoneBoundsById,
  contestedZoneIds,
  baseRadius = DEFAULT_MINIATURE_BASE_RADIUS,
  layoutOptions,
  labelMode = "always",
  reducedMotion = false,
  deferSecondaryAssets = false,
  moveLerpSpeed = 4.2,
  showCrowdBadge = true,
  onSelect,
  onHoverChange,
  onInspectZoneCrowd,
  onModelStatusChange,
}: SurvivorsLayerProps) {
  const pool = useMemo(() => createProceduralResourcePool(baseRadius), [baseRadius]);
  useEffect(
    () => () => {
      pool.dispose();
    },
    [pool],
  );

  const groupedByZone = useMemo(
    () => groupSurvivorsByZone(survivors, zoneBoundsById),
    [survivors, zoneBoundsById],
  );

  const { miniaturePlacements, zoneOverlays } = useMemo(() => {
    const placements: {
      readonly entry: SurvivorVisualEntry;
      readonly worldPosition: WorldVec3;
      readonly scaleFactor: number;
      readonly groupedNames: boolean;
    }[] = [];
    const overlays: {
      readonly zoneId: string;
      readonly zoneBounds: ZoneWorldBounds;
      readonly entries: readonly SurvivorVisualEntry[];
      readonly groupedNames: boolean;
      readonly summary: ReturnType<typeof assignEntitiesToZoneSlots>["summary"];
    }[] = [];

    for (const [zoneId, entries] of groupedByZone) {
      const zoneBounds = zoneBoundsById[zoneId];
      const entryById = new Map(entries.map((entry) => [entry.state.entityId, entry]));
      const effectiveLayoutOptions =
        contestedZoneIds?.has(zoneId) === true
          ? { ...layoutOptions, leaveRoomForEnemies: true }
          : layoutOptions;
      const layout = assignEntitiesToZoneSlots(
        entries.map((e) => e.state.entityId),
        zoneBounds,
        baseRadius,
        effectiveLayoutOptions,
      );
      const groupedNames = labelMode === "always" && entries.length > 1;
      for (const slot of layout.assignments) {
        if (!slot.visible) continue;
        const entry = entryById.get(slot.entityId);
        if (!entry) continue;
        placements.push({
          entry,
          worldPosition: slot.worldPosition,
          scaleFactor: slot.scaleFactor,
          groupedNames,
        });
      }
      overlays.push({
        zoneId,
        zoneBounds,
        entries,
        groupedNames,
        summary: layout.summary,
      });
    }

    placements.sort((a, b) => a.entry.state.entityId.localeCompare(b.entry.state.entityId));
    return { miniaturePlacements: placements, zoneOverlays: overlays };
  }, [groupedByZone, zoneBoundsById, contestedZoneIds, layoutOptions, baseRadius, labelMode]);

  const [hydratedSecondaryCount, setHydratedSecondaryCount] = useState(() =>
    deferSecondaryAssets ? 0 : miniaturePlacements.length,
  );
  const effectiveHydratedCount = deferSecondaryAssets ? 0 : hydratedSecondaryCount;

  useEffect(() => {
    if (deferSecondaryAssets || hydratedSecondaryCount >= miniaturePlacements.length) {
      return () => {};
    }
    const timerId = window.setTimeout(() => {
      setHydratedSecondaryCount((prev) => Math.min(miniaturePlacements.length, prev + 1));
    }, 70);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [deferSecondaryAssets, hydratedSecondaryCount, miniaturePlacements.length]);

  return (
    <group name="survivors-board-layer">
      {miniaturePlacements.map(({ entry, worldPosition, scaleFactor, groupedNames }, idx) => {
        const isHydrated = idx < effectiveHydratedCount;
        const deferThisHeroSecondary = !isHydrated;
        const deferThisHeroModel = !entry.state.isActiveTurn && deferThisHeroSecondary;
        return (
          <SurvivorMiniature
            key={entry.state.entityId}
            state={entry.state}
            model={entry.model}
            position={worldPosition}
            scale={scaleFactor}
            labelMode={groupedNames ? "none" : labelMode}
            reducedMotion={reducedMotion}
            deferSecondaryAssets={deferThisHeroSecondary}
            deferModelLoad={deferThisHeroModel}
            moveLerpSpeed={moveLerpSpeed}
            resourcePool={pool}
            onSelect={onSelect}
            onHoverChange={onHoverChange}
            onModelStatusChange={onModelStatusChange}
          />
        );
      })}
      {zoneOverlays.map(({ zoneId, zoneBounds, entries, groupedNames, summary }) => (
        <group key={zoneId} name={`survivor-zone-overlays-${zoneId}`}>
          {groupedNames && <SurvivorPartyNames center={zoneBounds.center} survivors={entries} />}
          {showCrowdBadge && (!groupedNames || onInspectZoneCrowd !== undefined) && (
            <ZoneCrowdBadge
              summary={summary}
              anchorPosition={zoneBounds.center}
              onInspect={onInspectZoneCrowd}
            />
          )}
        </group>
      ))}
    </group>
  );
}
