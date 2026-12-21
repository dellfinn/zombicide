import type { AssembledBoardResult } from "../../../../../../packages/engine/board/types.ts";
import { DEFAULT_FLOOR_MANIFEST } from "./catalog.ts";
import type {
  BoardFloorPlan,
  FloorPlanValidationResult,
  FloorPlanViolation,
  FloorTextureManifest,
} from "./types.ts";
import {
  validateOrthogonalAntiRepetition,
  validateRoomCoherence,
  validateTransitionsAndDoors,
  validateZoneCoverageAndVariants,
} from "./validatorChecks.ts";
import { validateDecals } from "./validatorDecals.ts";

/**
 * Audita um `BoardFloorPlan` contra todas as invariantes arquiteturais,
 * de anti-repetição, coerência de cômodo, cobertura de portas, exclusão de
 * decalques e limites verticais do Contrato Compartilhado 3D.
 */
export function validateFloorPlan(
  plan: BoardFloorPlan,
  assembledBoard: AssembledBoardResult,
  manifest: FloorTextureManifest = DEFAULT_FLOOR_MANIFEST,
): FloorPlanValidationResult {
  const violations: FloorPlanViolation[] = [];
  const variantById = new Map(manifest.variants.map((v) => [v.id, v]));
  const decalById = new Map(manifest.decals.map((d) => [d.id, d]));
  const expectedZoneIds = new Set(Object.keys(assembledBoard.zonesLayout));

  const { zoneById, zoneByCoord } = validateZoneCoverageAndVariants({
    plan,
    expectedZoneIds,
    variantById,
    manifest,
    violations,
  });

  validateRoomCoherence(plan, assembledBoard, zoneById, violations);
  validateOrthogonalAntiRepetition(plan, zoneByCoord, manifest, violations);
  validateTransitionsAndDoors(plan, assembledBoard, violations);
  validateDecals(plan, zoneById, decalById, violations);

  return {
    valid: violations.length === 0,
    violations,
  };
}
