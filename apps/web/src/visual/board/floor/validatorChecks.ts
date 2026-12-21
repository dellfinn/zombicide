import type { AssembledBoardResult } from "../../../../../../packages/engine/board/types.ts";
import { getEligibleVariantsForCategory } from "./catalog.ts";
import { makeOuterEdgeKey } from "./resolver.ts";
import {
  FLOOR_NAVIGATION_OVERLAY_MIN_Y,
  FLOOR_SURFACE_Y,
  FLOOR_TRANSITION_MAX_Y,
  type BoardFloorPlan,
  type EdgeCardinalDirection,
  type EdgeTransitionSpec,
  type FloorPlanViolation,
  type FloorTextureManifest,
  type FloorVariantSpec,
  type ZoneFloorSpec,
} from "./types.ts";

const VALID_DOOR_TRANSITION_KINDS: ReadonlySet<string> = new Set([
  "door-threshold-step",
  "interior-door-threshold",
  "stairs-module",
]);
const CARDINAL_OFFSETS: readonly (readonly [EdgeCardinalDirection, number, number])[] = [
  ["north", 0, -1],
  ["east", 1, 0],
  ["south", 0, 1],
  ["west", -1, 0],
];
const coordKey = (globalX: number, globalY: number): string => `${globalX},${globalY}`;

function validateZoneVariant(
  zone: ZoneFloorSpec,
  variantById: ReadonlyMap<string, FloorVariantSpec>,
  manifest: FloorTextureManifest,
  violations: FloorPlanViolation[],
): void {
  const variant = variantById.get(zone.variantId);
  if (!variant) {
    violations.push({
      code: "UNKNOWN_VARIANT_ID",
      zoneId: zone.zoneId,
      message: `Zona "${zone.zoneId}" usa variantId desconhecido "${zone.variantId}".`,
    });
    return;
  }

  const eligiblePool = getEligibleVariantsForCategory(
    zone.category,
    manifest,
    zone.category === "building" ? zone.materialFamily : undefined,
  );
  if (!eligiblePool.some((v) => v.id === variant.id)) {
    violations.push({
      code: "CATEGORY_VARIANT_MISMATCH",
      zoneId: zone.zoneId,
      message: `Variante "${variant.id}" não é elegível para categoria "${zone.category}" na zona "${zone.zoneId}".`,
    });
  }
  if (!variant.allowMirror && (zone.flipX || zone.flipY)) {
    violations.push({
      code: "INVALID_MIRROR_FLAG",
      zoneId: zone.zoneId,
      message: `Zona "${zone.zoneId}" espelhou a variante "${variant.id}", que tem allowMirror=false.`,
    });
  }
}

export function validateZoneCoverageAndVariants(params: {
  readonly plan: BoardFloorPlan;
  readonly expectedZoneIds: ReadonlySet<string>;
  readonly variantById: ReadonlyMap<string, FloorVariantSpec>;
  readonly manifest: FloorTextureManifest;
  readonly violations: FloorPlanViolation[];
}): {
  readonly zoneById: Map<string, ZoneFloorSpec>;
  readonly zoneByCoord: Map<string, ZoneFloorSpec>;
} {
  const zoneById = new Map<string, ZoneFloorSpec>();
  const zoneByCoord = new Map<string, ZoneFloorSpec>();

  for (const zone of params.plan.zones) {
    if (!params.expectedZoneIds.has(zone.zoneId)) {
      params.violations.push({
        code: "EXTRA_ZONE",
        zoneId: zone.zoneId,
        message: `Zona "${zone.zoneId}" presente no plano não existe em assembledBoard.zonesLayout.`,
      });
    }
    zoneById.set(zone.zoneId, zone);
    zoneByCoord.set(coordKey(zone.globalX, zone.globalY), zone);

    if (zone.surfaceY !== FLOOR_SURFACE_Y) {
      params.violations.push({
        code: "INVALID_ZONE_SURFACE_Y",
        zoneId: zone.zoneId,
        message: `Zona "${zone.zoneId}" possui surfaceY=${String(zone.surfaceY)}; esperado ${String(FLOOR_SURFACE_Y)}.`,
      });
    }
    validateZoneVariant(zone, params.variantById, params.manifest, params.violations);
  }

  for (const expectedId of params.expectedZoneIds) {
    if (!zoneById.has(expectedId)) {
      params.violations.push({
        code: "MISSING_ZONE",
        zoneId: expectedId,
        message: `Zona "${expectedId}" do tabuleiro montado está ausente no BoardFloorPlan.`,
      });
    }
  }

  return { zoneById, zoneByCoord };
}

export function validateRoomCoherence(
  plan: BoardFloorPlan,
  assembledBoard: AssembledBoardResult,
  zoneById: ReadonlyMap<string, ZoneFloorSpec>,
  violations: FloorPlanViolation[],
): void {
  const roomFamilyMap = new Map<string, string>();
  for (const zone of plan.zones) {
    if (zone.roomGroupId === null) continue;
    const existingFamily = roomFamilyMap.get(zone.roomGroupId);
    if (existingFamily === undefined) {
      roomFamilyMap.set(zone.roomGroupId, zone.materialFamily);
    } else if (existingFamily !== zone.materialFamily) {
      violations.push({
        code: "ROOM_COHERENCE_MISMATCH",
        zoneId: zone.zoneId,
        message: `Cômodo "${zone.roomGroupId}" mistura famílias de material ("${existingFamily}" vs "${zone.materialFamily}").`,
      });
    }
  }

  for (const conn of Object.values(assembledBoard.graph.connections)) {
    if (conn.kind !== "open") continue;
    const fromZone = zoneById.get(conn.from);
    const toZone = zoneById.get(conn.to);
    if (
      !fromZone ||
      !toZone ||
      fromZone.category !== "building" ||
      toZone.category !== "building"
    ) {
      continue;
    }
    if (
      fromZone.roomGroupId === null ||
      fromZone.roomGroupId !== toZone.roomGroupId ||
      fromZone.materialFamily !== toZone.materialFamily
    ) {
      violations.push({
        code: "ROOM_COHERENCE_MISMATCH",
        zoneId: fromZone.zoneId,
        message: `Zonas internas abertas "${fromZone.zoneId}" e "${toZone.zoneId}" devem compartilhar roomGroupId e materialFamily.`,
      });
    }
  }
}

export function validateOrthogonalAntiRepetition(
  plan: BoardFloorPlan,
  zoneByCoord: ReadonlyMap<string, ZoneFloorSpec>,
  manifest: FloorTextureManifest,
  violations: FloorPlanViolation[],
): void {
  for (const zone of plan.zones) {
    const eligiblePool = getEligibleVariantsForCategory(
      zone.category,
      manifest,
      zone.category === "building" ? zone.materialFamily : undefined,
    );
    if (eligiblePool.length < 3) continue;

    const west = zoneByCoord.get(coordKey(zone.globalX - 1, zone.globalY));
    const north = zoneByCoord.get(coordKey(zone.globalX, zone.globalY - 1));
    if (west && west.variantId === zone.variantId) {
      violations.push({
        code: "ORTHOGONAL_VARIANT_REPETITION",
        zoneId: zone.zoneId,
        message: `Zona "${zone.zoneId}" repete variante "${zone.variantId}" do vizinho oeste "${west.zoneId}" com pool de ${eligiblePool.length} opções.`,
      });
    }
    if (north && north.variantId === zone.variantId) {
      violations.push({
        code: "ORTHOGONAL_VARIANT_REPETITION",
        zoneId: zone.zoneId,
        message: `Zona "${zone.zoneId}" repete variante "${zone.variantId}" do vizinho norte "${north.zoneId}" com pool de ${eligiblePool.length} opções.`,
      });
    }
  }
}

function validateSingleTransition(
  transition: EdgeTransitionSpec,
  seenEdgeKeys: Set<string>,
  transitionByDoorId: Map<string, EdgeTransitionSpec>,
  violations: FloorPlanViolation[],
): void {
  if (seenEdgeKeys.has(transition.edgeKey)) {
    violations.push({
      code: "DUPLICATE_EDGE_KEY",
      edgeKey: transition.edgeKey,
      message: `Transição duplicada para edgeKey "${transition.edgeKey}".`,
    });
  }
  seenEdgeKeys.add(transition.edgeKey);

  if (
    !Number.isFinite(transition.maxElevationY) ||
    transition.maxElevationY < 0 ||
    transition.maxElevationY > FLOOR_TRANSITION_MAX_Y ||
    transition.maxElevationY >= FLOOR_NAVIGATION_OVERLAY_MIN_Y
  ) {
    violations.push({
      code: "INVALID_TRANSITION_ELEVATION",
      edgeKey: transition.edgeKey,
      message: `Transição "${transition.edgeKey}" excede a cota vertical segura: maxElevationY=${transition.maxElevationY} (limite <= ${FLOOR_TRANSITION_MAX_Y} e < ${FLOOR_NAVIGATION_OVERLAY_MIN_Y}).`,
    });
  }

  if (transition.doorId !== undefined && transition.doorId !== "") {
    transitionByDoorId.set(transition.doorId, transition);
    if (!VALID_DOOR_TRANSITION_KINDS.has(transition.kind)) {
      violations.push({
        code: "INVALID_TRANSITION_KIND",
        edgeKey: transition.edgeKey,
        doorId: transition.doorId,
        message: `Transição com doorId "${transition.doorId}" usa kind incompatível "${transition.kind}".`,
      });
    }
  }
}

export function validateTransitionsAndDoors(
  plan: BoardFloorPlan,
  assembledBoard: AssembledBoardResult,
  violations: FloorPlanViolation[],
): void {
  const seenEdgeKeys = new Set<string>();
  const transitionByDoorId = new Map<string, EdgeTransitionSpec>();

  for (const transition of plan.transitions) {
    validateSingleTransition(transition, seenEdgeKeys, transitionByDoorId, violations);
  }

  validateOuterBordersAndDoorExclusions(
    plan,
    assembledBoard,
    seenEdgeKeys,
    transitionByDoorId,
    violations,
  );
}

function validateOuterBordersAndDoorExclusions(
  plan: BoardFloorPlan,
  assembledBoard: AssembledBoardResult,
  seenEdgeKeys: ReadonlySet<string>,
  transitionByDoorId: ReadonlyMap<string, EdgeTransitionSpec>,
  violations: FloorPlanViolation[],
): void {
  const layoutByCoord = new Map(
    Object.values(assembledBoard.zonesLayout).map((l) => [coordKey(l.globalX, l.globalY), l]),
  );
  for (const layout of Object.values(assembledBoard.zonesLayout)) {
    for (const [direction, dx, dy] of CARDINAL_OFFSETS) {
      if (layoutByCoord.has(coordKey(layout.globalX + dx, layout.globalY + dy))) continue;
      const expectedOuterKey = makeOuterEdgeKey(layout.zoneId, direction);
      if (!seenEdgeKeys.has(expectedOuterKey)) {
        violations.push({
          code: "MISSING_OUTER_BORDER",
          zoneId: layout.zoneId,
          edgeKey: expectedOuterKey,
          message: `Borda externa "${expectedOuterKey}" não possui transição outer-bevel-border.`,
        });
      }
    }
  }
  const exclusionByDoorId = new Map(plan.doorExclusions.map((ex) => [ex.doorId, ex]));
  for (const door of Object.values(assembledBoard.graph.doors)) {
    if (door.id.startsWith("vault-door-")) continue;
    if (!transitionByDoorId.has(door.id)) {
      violations.push({
        code: "MISSING_DOOR_TRANSITION",
        doorId: door.id,
        message: `Porta "${door.id}" sem transição.`,
      });
    }
    const exclusion = exclusionByDoorId.get(door.id);
    if (!exclusion || exclusion.radiusZones <= 0) {
      violations.push({
        code: "MISSING_DOOR_EXCLUSION",
        doorId: door.id,
        message: `Porta "${door.id}" sem exclusão válida.`,
      });
    }
  }
}
