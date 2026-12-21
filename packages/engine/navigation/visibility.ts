/* oxlint-disable max-lines-per-function -- Avaliação completa de linha de visão (LoS) com regras de direção, prédios e Vaults */
import { getNeighbors } from "./connections.ts";
import { getZone } from "./graph.ts";
import type {
  Connection,
  Direction,
  LineOfSightOptions,
  LineOfSightResult,
  NavigationGraph,
  Zone,
  ZoneId,
} from "./types.ts";

function getZoneKindOrType(zone: Zone): string | undefined {
  const extended = zone as Zone & { readonly kind?: string; readonly type?: string };
  if (typeof extended.kind === "string") return extended.kind;
  if (typeof extended.type === "string") return extended.type;
  const metaKind = zone.metadata?.kind;
  if (typeof metaKind === "string") return metaKind;
  const metaType = zone.metadata?.type;
  if (typeof metaType === "string") return metaType;
  return undefined;
}

export function isVaultZone(zone: Zone): boolean {
  if (zone.category === "vault") return true;
  const kindOrType = getZoneKindOrType(zone);
  return kindOrType === "vault";
}

export function isBuildingZone(zone: Zone): boolean {
  if (zone.category === "building" || zone.category === "room") return true;
  const kindOrType = getZoneKindOrType(zone);
  return kindOrType === "building" || kindOrType === "room";
}

function isSightClear(
  connection: Connection,
  graph: NavigationGraph,
  options: LineOfSightOptions,
): boolean {
  if (options.canSeeThroughConnection) {
    return options.canSeeThroughConnection(connection, graph);
  }
  return connection.visibility === "clear";
}

export function evaluateLineOfSight(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
  options: LineOfSightOptions = {},
): LineOfSightResult {
  const fromZone = getZone(graph, fromZoneId);
  if (!fromZone) {
    return {
      visible: false,
      path: [],
      distance: -1,
      blockedBy: { zoneId: fromZoneId, reason: `Zona de origem "${fromZoneId}" inexistente.` },
    };
  }

  const toZone = getZone(graph, toZoneId);
  if (!toZone) {
    return {
      visible: false,
      path: [],
      distance: -1,
      blockedBy: { zoneId: toZoneId, reason: `Zona de destino "${toZoneId}" inexistente.` },
    };
  }

  if (fromZoneId === toZoneId) {
    return {
      visible: true,
      path: [fromZoneId],
      distance: 0,
    };
  }

  const maxRange = options.maxRange ?? Number.POSITIVE_INFINITY;
  const requireStraight = options.requireStraightDirection ?? true;
  const enforceBuildingLimit = options.enforceBuildingLimit ?? true;
  const enforceVaultBlock = options.enforceVaultBlock ?? true;
  const blockedZones = new Set<ZoneId>(options.blockedZoneIds ?? []);

  // Black Plague (pp. 36–37): Vaults bloqueiam completamente LoS de entrada e saída.
  if (enforceVaultBlock) {
    if (isVaultZone(fromZone)) {
      return {
        visible: false,
        path: [],
        distance: -1,
        blockedBy: {
          zoneId: fromZoneId,
          reason: `Zona de Vault "${fromZoneId}" bloqueia linha de visão para fora.`,
        },
      };
    }
    if (isVaultZone(toZone)) {
      return {
        visible: false,
        path: [],
        distance: -1,
        blockedBy: {
          zoneId: toZoneId,
          reason: `Zona de Vault "${toZoneId}" bloqueia linha de visão para dentro.`,
        },
      };
    }
  }

  interface QueueEntry {
    readonly zoneId: ZoneId;
    readonly path: readonly ZoneId[];
    readonly lockedDirection: Direction | null;
  }

  const visited = new Set<string>([`${fromZoneId}:*`]);
  const queue: QueueEntry[] = [{ zoneId: fromZoneId, path: [fromZoneId], lockedDirection: null }];

  let lastBlockedConnectionId: string | undefined;

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;

    const currentDistance = current.path.length - 1;
    if (currentDistance >= maxRange) continue;

    const neighbors = getNeighbors(graph, current.zoneId);
    for (const neighbor of neighbors) {
      const nextZone = neighbor.zone;
      const nextZoneId = nextZone.id;

      if (!isSightClear(neighbor.connection, graph, options)) {
        if (nextZoneId === toZoneId) {
          lastBlockedConnectionId = neighbor.connection.id;
        }
        continue;
      }

      if (enforceVaultBlock && isVaultZone(nextZone)) {
        continue;
      }

      if (requireStraight) {
        if (neighbor.direction === "none") continue;
        if (current.lockedDirection !== null && neighbor.direction !== current.lockedDirection) {
          continue;
        }
      }

      const nextPath = [...current.path, nextZoneId];
      if (nextZoneId === toZoneId) {
        return {
          visible: true,
          path: nextPath,
          distance: nextPath.length - 1,
        };
      }

      // Zona intermediária bloqueada impede propagação da visão através dela
      if (blockedZones.has(nextZoneId)) {
        continue;
      }

      // Black Plague (pp. 10–11): Linha de visão entra no máximo 1 zona dentro de prédio
      // e não atravessa prédios para salas mais profundas nem para outra rua.
      if (enforceBuildingLimit && isBuildingZone(nextZone)) {
        continue;
      }

      const nextLockedDirection = requireStraight ? neighbor.direction : null;
      const visitKey = `${nextZoneId}:${nextLockedDirection ?? "*"}`;
      if (visited.has(visitKey)) continue;
      visited.add(visitKey);

      queue.push({
        zoneId: nextZoneId,
        path: nextPath,
        lockedDirection: nextLockedDirection,
      });
    }
  }

  return {
    visible: false,
    path: [],
    distance: -1,
    blockedBy:
      lastBlockedConnectionId !== undefined
        ? {
            connectionId: lastBlockedConnectionId,
            reason: `Linha de visão bloqueada pela conexão "${lastBlockedConnectionId}".`,
          }
        : {
            reason: `Sem linha de visão livre entre "${fromZoneId}" e "${toZoneId}".`,
          },
  };
}

export function hasLineOfSight(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
  options: LineOfSightOptions = {},
): boolean {
  return evaluateLineOfSight(graph, fromZoneId, toZoneId, options).visible;
}
