import { useEffect, useMemo } from "react";
import { Html } from "../HtmlOverlay";
import { EnemyArchetypeIcon } from "./EnemyArchetypeIcon";
import { EnemyMiniature } from "./EnemyMiniature";
import { mergeSort } from "./coreArchetypes";
import { createEnemyAssetCache, type EnemyAssetCache } from "./geometryCache";
import { computeEnemySlotOffsets } from "./layout";
import styles from "./EnemyCrowdBadge.module.css";
import type {
  EnemyDefinitionLike,
  EnemyHoverIntent,
  EnemySelectIntent,
  EnemyVisualInstance,
  EnemyZoneLayoutResult,
  OccupiedSlot,
  ReservedZoneArea,
  ZoneWorldBounds,
} from "./types";

export interface EnemyHordeGroupProps {
  readonly enemies: readonly EnemyVisualInstance[];
  readonly zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>;
  readonly definitions?: Readonly<Record<string, EnemyDefinitionLike>>;
  readonly occupiedSlotsByZone?: Readonly<Record<string, readonly OccupiedSlot[]>>;
  readonly reservedAreasByZone?: Readonly<Record<string, readonly ReservedZoneArea[]>>;
  readonly targetedEnemyIds?: ReadonlySet<string> | readonly string[];
  readonly interactableEnemyIds?: ReadonlySet<string> | readonly string[];
  readonly hoveredEnemyId?: string | null;
  readonly maxVisiblePerZone?: number;
  readonly crowdThreshold?: number;
  readonly showCrowdBadges?: boolean;
  readonly stackByType?: boolean;
  readonly onSelectEnemy?: (intent: EnemySelectIntent) => void;
  readonly onHoverEnemy?: (intent: EnemyHoverIntent | null) => void;
}

interface ZoneLayoutEntry {
  readonly zoneId: string;
  readonly enemiesById: ReadonlyMap<string, EnemyVisualInstance>;
  readonly layout: EnemyZoneLayoutResult;
}



function toIdSet(ids?: ReadonlySet<string> | readonly string[]): ReadonlySet<string> | null {
  if (!ids) return null;
  return ids instanceof Set ? ids : new Set<string>(ids);
}

function groupVisibleEnemiesByZone(
  enemies: readonly EnemyVisualInstance[],
): Map<string, EnemyVisualInstance[]> {
  const byZone = new Map<string, EnemyVisualInstance[]>();
  for (const enemy of enemies) {
    const isEliminating =
      enemy.visualState === "eliminated" || enemy.transition?.state === "eliminated";
    if (enemy.health <= 0 && !isEliminating) continue;
    const list = byZone.get(enemy.zoneId);
    if (list) list.push(enemy);
    else byZone.set(enemy.zoneId, [enemy]);
  }
  return byZone;
}

function buildZoneLayouts(params: {
  enemies: readonly EnemyVisualInstance[];
  zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>;
  occupiedSlotsByZone?: Readonly<Record<string, readonly OccupiedSlot[]>>;
  reservedAreasByZone?: Readonly<Record<string, readonly ReservedZoneArea[]>>;
  definitions?: Readonly<Record<string, EnemyDefinitionLike>>;
  maxVisiblePerZone?: number;
  crowdThreshold?: number;
  stackByType: boolean;
}): ZoneLayoutEntry[] {
  const enemiesByZone = groupVisibleEnemiesByZone(params.enemies);
  const sortedZoneIds = mergeSort([...enemiesByZone.keys()], (a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  const results: ZoneLayoutEntry[] = [];
  for (const zoneId of sortedZoneIds) {
    const bounds: ZoneWorldBounds | undefined = params.zoneBoundsById[zoneId];
    if (bounds === undefined) continue;
    const zoneEnemies = enemiesByZone.get(zoneId) ?? [];
    const enemiesById = new Map<string, EnemyVisualInstance>(
      zoneEnemies.map((item) => [item.id, item]),
    );
    const occupiedSlots = params.occupiedSlotsByZone?.[zoneId];
    const layout = computeEnemySlotOffsets(bounds, zoneEnemies, {
      maxVisibleMiniatures: params.maxVisiblePerZone,
      crowdThreshold: params.crowdThreshold,
      occupiedSlots,
      reservedAreas: params.reservedAreasByZone?.[zoneId],
      definitions: params.definitions,
      stackByType: params.stackByType,
      preferBackHalf: occupiedSlots !== undefined && occupiedSlots.length > 0,
    });
    results.push({ zoneId, enemiesById, layout });
  }
  return results;
}

function EnemyCrowdBadge({
  zoneId,
  layout,
}: {
  readonly zoneId: string;
  readonly layout: EnemyZoneLayoutResult;
}) {
  return (
    <Html
      position={layout.badgeAnchor}
      center
      zIndexRange={[20, 0]}
      style={{ pointerEvents: "none" }}
    >
      <output
        className={styles.badge}
        aria-label={`Horda na zona ${zoneId}: ${layout.crowdSummary.badgeLabel}`}
      >
        <div className={styles.breakdown}>
          {layout.crowdSummary.byType.map((entry) => (
            <span
              key={entry.typeId}
              className={styles.pill}
              title={`${entry.count} ${entry.label}`}
            >
              <EnemyArchetypeIcon archetype={entry.archetype} size={15} className={styles.icon} />
              <span className={styles.countValue}>{entry.count}</span>
            </span>
          ))}
        </div>
      </output>
    </Html>
  );
}

function resolveRepresentativeEnemy(
  placement: EnemyZoneLayoutResult["placements"][number],
  enemiesById: ReadonlyMap<string, EnemyVisualInstance>,
  interactableSet: ReadonlySet<string> | null,
  targetSet: ReadonlySet<string>,
  hoveredEnemyId: string | null,
): {
  readonly enemy: EnemyVisualInstance;
  readonly isHovered: boolean;
  readonly isInteractable: boolean;
} | null {
  const stackedIds = placement.stackedEnemyIds ?? [placement.enemyId];
  const preferredId =
    (hoveredEnemyId !== null && stackedIds.includes(hoveredEnemyId) ? hoveredEnemyId : undefined) ??
    stackedIds.find((id) => targetSet.has(id)) ??
    (interactableSet ? stackedIds.find((id) => interactableSet.has(id)) : undefined) ??
    placement.enemyId;
  const rawEnemy = enemiesById.get(preferredId) ?? enemiesById.get(placement.enemyId);
  if (!rawEnemy) return null;

  const isAnyTargeted = stackedIds.some((id) => targetSet.has(id));
  const isAnyHovered = hoveredEnemyId !== null && stackedIds.includes(hoveredEnemyId);
  const isAnyInteractable = interactableSet
    ? stackedIds.some((id) => interactableSet.has(id))
    : true;

  const enemy: EnemyVisualInstance =
    isAnyTargeted && rawEnemy.isTargeted !== true ? { ...rawEnemy, isTargeted: true } : rawEnemy;

  return {
    enemy,
    isHovered: isAnyHovered,
    isInteractable: isAnyInteractable,
  };
}

function EnemyZoneGroup(props: {
  readonly entry: ZoneLayoutEntry;
  readonly assetCache: EnemyAssetCache;
  readonly targetSet: ReadonlySet<string>;
  readonly interactableSet: ReadonlySet<string> | null;
  readonly hoveredEnemyId: string | null;
  readonly showCrowdBadges: boolean;
  readonly onSelectEnemy?: (intent: EnemySelectIntent) => void;
  readonly onHoverEnemy?: (intent: EnemyHoverIntent | null) => void;
}) {
  const { zoneId, enemiesById, layout } = props.entry;
  return (
    <group name={`enemy-zone-${zoneId}`}>
      {layout.placements.map((placement) => {
        const resolved = resolveRepresentativeEnemy(
          placement,
          enemiesById,
          props.interactableSet,
          props.targetSet,
          props.hoveredEnemyId,
        );
        if (!resolved) return null;
        const { enemy, isHovered, isInteractable } = resolved;
        const facing =
          enemy.facingRadians ??
          (enemy.facing === undefined ? placement.facingRadians : undefined);
        return (
          <EnemyMiniature
            key={`${placement.typeId}:${placement.enemyId}`}
            enemy={enemy}
            position={placement.worldPosition}
            facingRadians={facing}
            assetCache={props.assetCache}
            isHovered={isHovered}
            isInteractable={isInteractable}
            stackCount={placement.stackCount}
            onSelectEnemy={props.onSelectEnemy}
            onHoverEnemy={props.onHoverEnemy}
          />
        );
      })}
      {props.showCrowdBadges && layout.showCrowdBadge && (
        <EnemyCrowdBadge zoneId={zoneId} layout={layout} />
      )}
    </group>
  );
}

const EMPTY_SET: ReadonlySet<string> = new Set<string>();

function useEnemyHordeDerived(props: EnemyHordeGroupProps) {
  const assetCache = useMemo(() => createEnemyAssetCache(), []);
  useEffect(() => {
    return () => {
      assetCache.dispose();
    };
  }, [assetCache]);

  const targetSet = useMemo(
    () => toIdSet(props.targetedEnemyIds) ?? EMPTY_SET,
    [props.targetedEnemyIds],
  );
  const interactableSet = useMemo(
    () => toIdSet(props.interactableEnemyIds),
    [props.interactableEnemyIds],
  );
  const stackByType = props.stackByType ?? true;
  const zoneLayouts = useMemo(
    () =>
      buildZoneLayouts({
        enemies: props.enemies,
        zoneBoundsById: props.zoneBoundsById,
        occupiedSlotsByZone: props.occupiedSlotsByZone,
        reservedAreasByZone: props.reservedAreasByZone,
        definitions: props.definitions,
        maxVisiblePerZone: props.maxVisiblePerZone,
        crowdThreshold: props.crowdThreshold,
        stackByType,
      }),
    [
      props.enemies,
      props.zoneBoundsById,
      props.occupiedSlotsByZone,
      props.reservedAreasByZone,
      props.definitions,
      props.maxVisiblePerZone,
      props.crowdThreshold,
      stackByType,
    ],
  );
  return { assetCache, targetSet, interactableSet, zoneLayouts };
}

export function EnemyHordeGroup(props: EnemyHordeGroupProps) {
  const { assetCache, targetSet, interactableSet, zoneLayouts } = useEnemyHordeDerived(props);
  const hoveredEnemyId = props.hoveredEnemyId ?? null;
  const showCrowdBadges = props.showCrowdBadges ?? true;

  return (
    <group name="enemy-horde-group">
      {zoneLayouts.map((entry) => (
        <EnemyZoneGroup
          key={entry.zoneId}
          entry={entry}
          assetCache={assetCache}
          targetSet={targetSet}
          interactableSet={interactableSet}
          hoveredEnemyId={hoveredEnemyId}
          showCrowdBadges={showCrowdBadges}
          onSelectEnemy={props.onSelectEnemy}
          onHoverEnemy={props.onHoverEnemy}
        />
      ))}
    </group>
  );
}
