import type { ColoredDoorDefinition, VaultDefinition } from "../../missions/index.ts";
import type { Connection, Door, NavigationGraph, Zone } from "../../navigation/index.ts";

export function resolveColoredDoorId(
  doors: Readonly<Record<string, Door>>,
  cd: ColoredDoorDefinition,
): string | null {
  if (Object.hasOwn(doors, cd.doorId)) return cd.doorId;
  // O assembler gera IDs no formato "<tileId>:door:<localId>", enquanto o catálogo pode usar "<tileId>:<localId>"
  const shortMatch = /^([^:]+):([^:]+)$/.exec(cd.doorId);
  if (shortMatch) {
    const assembledId = `${shortMatch[1]}:door:${shortMatch[2]}`;
    if (Object.hasOwn(doors, assembledId)) return assembledId;
  }
  return null;
}

export function attachVaultsAndColoredDoors(
  baseGraph: NavigationGraph,
  vaults: readonly VaultDefinition[] = [],
  coloredDoors: readonly ColoredDoorDefinition[] = [],
): {
  readonly graph: NavigationGraph;
  readonly resolvedColoredDoors: readonly ColoredDoorDefinition[];
} {
  if (vaults.length === 0 && coloredDoors.length === 0) {
    return { graph: baseGraph, resolvedColoredDoors: coloredDoors };
  }

  const zones: Record<string, Zone> = { ...baseGraph.zones };
  const connections: Record<string, Connection> = { ...baseGraph.connections };
  const doors: Record<string, Door> = { ...baseGraph.doors };

  const coloredDoorById = new Map<string, ColoredDoorDefinition>();
  for (const cd of coloredDoors) {
    coloredDoorById.set(cd.doorId, cd);
  }

  for (const vault of vaults) {
    zones[vault.zoneId] = {
      id: vault.zoneId,
      tileId: "vault",
      category: "vault",
      metadata: {
        vaultId: vault.id,
        vaultColor: vault.color,
        searchable: false,
      },
    };

    vault.linkedBoardZones.forEach((boardZoneId, idx) => {
      const doorId = vault.doorIds[idx] ?? `vault-door-${vault.color}-${idx + 1}`;
      const doorDef = coloredDoorById.get(doorId);
      const isLocked = doorDef !== undefined && doorDef.unlockCondition.kind !== "always_openable";

      doors[doorId] = {
        id: doorId,
        state: isLocked ? "locked" : "closed",
        zones: [boardZoneId, vault.zoneId],
        metadata: {
          color: vault.color,
          isVaultDoor: true,
          vaultId: vault.id,
        },
      };

      const connId = `vault-conn:${vault.id}:${idx + 1}`;
      connections[connId] = {
        id: connId,
        from: boardZoneId,
        to: vault.zoneId,
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        bidirectional: true,
        doorId,
        cost: 1,
        metadata: {
          isVaultDoor: true,
          vaultColor: vault.color,
          noLineOfSight: true,
        },
      };
    });
  }

  // Atualiza metadados/estado de portas coloridas não-Vault no grafo e normaliza o doorId
  const resolvedColoredDoors: ColoredDoorDefinition[] = coloredDoors.map((cd) => {
    if (cd.isVaultDoor === true) return cd;
    const resolvedId = resolveColoredDoorId(doors, cd);
    if (resolvedId === null) return cd;
    const existing = doors[resolvedId];
    doors[resolvedId] = {
      ...existing,
      state: cd.unlockCondition.kind === "always_openable" ? existing.state : "locked",
      metadata: {
        ...existing.metadata,
        color: cd.color,
      },
    };
    return resolvedId === cd.doorId ? cd : { ...cd, doorId: resolvedId };
  });

  return {
    graph: { zones, connections, doors },
    resolvedColoredDoors,
  };
}
