import {
  getAccessibleZones,
  getDistance,
  hasLineOfSight,
  type ZoneId,
} from "../../../../packages/engine/navigation/index.ts";
import type { PlayableMatchState } from "../../../../packages/engine/scenarios/index.ts";

export interface RepulsePendingState {
  readonly copyInstanceId: string;
  readonly sourceZoneId: ZoneId | null;
}

export type RepulseCastResolution =
  | { readonly kind: "unavailable"; readonly reason: string }
  | {
      readonly kind: "cast_now";
      readonly targetZoneId: ZoneId;
      readonly destinationZoneId: ZoneId;
    }
  | { readonly kind: "pick_destination"; readonly sourceZoneId: ZoneId }
  | { readonly kind: "pick_source" };

/**
 * Zonas adjacentes acessíveis (sem parede nem porta fechada) para onde os zumbis
 * podem ser empurrados a partir de `sourceZoneId`.
 */
export function getRepulseDestinationZoneIds(
  match: PlayableMatchState,
  sourceZoneId: ZoneId,
): readonly ZoneId[] {
  return getAccessibleZones(match.navigation.graph, sourceZoneId);
}

/**
 * Zonas válidas como origem do encantamento Repulsão para `actorCharacterId`:
 * alcance 0–1 com linha de visão, contendo ao menos 1 zumbi vivo e ao menos 1 zona
 * adjacente acessível de destino.
 */
export function getRepulseTargetZoneIds(
  match: PlayableMatchState,
  actorCharacterId: string,
): readonly ZoneId[] {
  const actorZone =
    match.navigation.entities[actorCharacterId]?.zoneId ??
    match.characters[actorCharacterId]?.zoneId;
  if (actorZone === undefined || actorZone === "") return [];

  const zombieZoneIds = new Set<ZoneId>();
  for (const enemy of match.enemies) {
    if (enemy.health > 0) {
      zombieZoneIds.add(enemy.zoneId);
    }
  }
  if (zombieZoneIds.size === 0) return [];

  const graph = match.navigation.graph;
  const valid: ZoneId[] = [];
  for (const zoneId of zombieZoneIds) {
    const dist = getDistance(graph, actorZone, zoneId);
    if (dist === null || dist > 1) continue;
    const hasLos = zoneId === actorZone || hasLineOfSight(graph, actorZone, zoneId);
    if (!hasLos) continue;
    if (getAccessibleZones(graph, zoneId).length === 0) continue;
    valid.push(zoneId);
  }
  return valid;
}

/**
 * Decide o próximo passo interativo ao clicar em "Conjurar Repulsão":
 * - Respeita uma zona válida já selecionada no tabuleiro.
 * - Se só existe 1 zona de origem válida (ou a pré-selecionada é válida) e apenas 1 destino
 *   adjacente acessível, conjura imediatamente sem cliques extras.
 * - Caso contrário, pede apenas o(s) passo(s) ainda ambíguo(s).
 */
export function resolveRepulseCastStep(params: {
  readonly match: PlayableMatchState;
  readonly targetZoneIds: readonly ZoneId[];
  readonly selectedZoneId: ZoneId | null;
}): RepulseCastResolution {
  const { match, targetZoneIds, selectedZoneId } = params;
  if (targetZoneIds.length === 0) {
    return {
      kind: "unavailable",
      reason: "Nenhuma zona com zumbis em alcance 0–1 com linha de visão e saída livre.",
    };
  }

  const preselectedSource =
    selectedZoneId !== null && targetZoneIds.includes(selectedZoneId)
      ? selectedZoneId
      : targetZoneIds.length === 1
        ? targetZoneIds[0]
        : null;

  if (preselectedSource === null) {
    return { kind: "pick_source" };
  }

  const destinations = getRepulseDestinationZoneIds(match, preselectedSource);
  if (destinations.length === 0) {
    return {
      kind: "unavailable",
      reason: "A zona selecionada não possui nenhuma saída acessível para empurrar os zumbis.",
    };
  }
  if (destinations.length === 1) {
    return {
      kind: "cast_now",
      targetZoneId: preselectedSource,
      destinationZoneId: destinations[0],
    };
  }
  return { kind: "pick_destination", sourceZoneId: preselectedSource };
}
