import type { ZoneId } from "../../../../packages/engine/navigation/index.ts";
import type { InteractionMode } from "./helpers.ts";

export interface ObjectiveTokenClickParams {
  readonly matchStatus: string;
  readonly interactionMode: InteractionMode;
  readonly activeZoneId: ZoneId | null;
  readonly tokenId: string;
  readonly tokenZoneId: ZoneId;
  readonly isAccessibleDestination: boolean;
}

export type ObjectiveTokenClickAction =
  | { readonly kind: "none" }
  | { readonly kind: "pickup"; readonly objectiveId: string }
  | {
      readonly kind: "move_and_pickup";
      readonly objectiveId: string;
      readonly targetZoneId: ZoneId;
    }
  | { readonly kind: "move_only"; readonly targetZoneId: ZoneId }
  | { readonly kind: "hint_move"; readonly targetZoneId: ZoneId };

/**
 * Resolve o clique em um token de objetivo no tabuleiro 3D.
 * No modo "move", clicar no token nunca bloqueia o deslocamento até a sala:
 * planeja mover (e coletar se sobrar PA), ou move diretamente se a zona for acessível.
 */
export function resolveObjectiveTokenClickAction(
  params: ObjectiveTokenClickParams,
): ObjectiveTokenClickAction {
  const {
    matchStatus,
    interactionMode,
    activeZoneId,
    tokenId,
    tokenZoneId,
    isAccessibleDestination,
  } = params;

  if (matchStatus !== "in_progress") return { kind: "none" };
  if (activeZoneId === tokenZoneId) {
    return { kind: "pickup", objectiveId: tokenId };
  }
  if (interactionMode === "move") {
    return { kind: "move_and_pickup", objectiveId: tokenId, targetZoneId: tokenZoneId };
  }
  if (interactionMode === "attack" || interactionMode === "skill" || interactionMode === "door") {
    return { kind: "none" };
  }
  if (isAccessibleDestination) {
    return { kind: "hint_move", targetZoneId: tokenZoneId };
  }
  return { kind: "hint_move", targetZoneId: tokenZoneId };
}
