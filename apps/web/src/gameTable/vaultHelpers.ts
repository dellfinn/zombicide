import type { VaultDefinition } from "../../../../packages/engine/missions/index.ts";
import type { DoorId, ZoneId } from "../../../../packages/engine/navigation/index.ts";
import type { BoardBounds, ZoneWorldBounds } from "../visual/board/index.ts";
import type { InteractionMode } from "./helpers.ts";

export interface VaultDoorClickParams {
  readonly matchStatus: string;
  readonly interactionMode: InteractionMode;
  readonly doorId: DoorId;
  readonly entryZoneId: ZoneId;
  readonly vaultZoneId: ZoneId;
  readonly isOpen: boolean;
  readonly activeZoneId: ZoneId | null;
}

export type VaultDoorClickAction =
  | { readonly kind: "none" }
  | { readonly kind: "open_door"; readonly doorId: DoorId }
  | { readonly kind: "move"; readonly targetZoneId: ZoneId }
  | { readonly kind: "move_to_entry"; readonly targetZoneId: ZoneId };

export function buildVaultZoneBounds(
  vaults: readonly VaultDefinition[],
  boardBounds: BoardBounds,
  tileSize: number,
): Readonly<Record<ZoneId, ZoneWorldBounds>> {
  if (vaults.length === 0) return {};

  const vaultSize = Number((tileSize * 0.62).toFixed(4));
  const gapFromBoard = tileSize * 0.45;
  const verticalGap = tileSize * 0.25;
  const centerX = Number(
    (boardBounds.center[0] + boardBounds.width / 2 + gapFromBoard + vaultSize / 2).toFixed(4),
  );
  const totalDepth = vaults.length * vaultSize + Math.max(0, vaults.length - 1) * verticalGap;
  const startZ = boardBounds.center[2] - totalDepth / 2 + vaultSize / 2;

  const result: Record<ZoneId, ZoneWorldBounds> = {};
  vaults.forEach((vault, index) => {
    const centerZ = Number((startZ + index * (vaultSize + verticalGap)).toFixed(4));
    result[vault.zoneId] = {
      zoneId: vault.zoneId,
      tileId: "vault",
      center: [centerX, 0, centerZ],
      width: vaultSize,
      depth: vaultSize,
    };
  });
  return result;
}

export function expandBoundsForVaults(
  boardBounds: BoardBounds,
  vaultZoneBounds: Readonly<Record<ZoneId, ZoneWorldBounds>>,
): BoardBounds {
  const vaultList = Object.values(vaultZoneBounds);
  if (vaultList.length === 0) return boardBounds;

  let minX = boardBounds.center[0] - boardBounds.width / 2;
  let maxX = boardBounds.center[0] + boardBounds.width / 2;
  let minZ = boardBounds.center[2] - boardBounds.depth / 2;
  let maxZ = boardBounds.center[2] + boardBounds.depth / 2;

  for (const bounds of vaultList) {
    const halfW = bounds.width / 2;
    const halfD = bounds.depth / 2;
    if (bounds.center[0] - halfW < minX) minX = bounds.center[0] - halfW;
    if (bounds.center[0] + halfW > maxX) maxX = bounds.center[0] + halfW;
    if (bounds.center[2] - halfD < minZ) minZ = bounds.center[2] - halfD;
    if (bounds.center[2] + halfD > maxZ) maxZ = bounds.center[2] + halfD;
  }

  return {
    ...boardBounds,
    minX: Number(minX.toFixed(4)),
    maxX: Number(maxX.toFixed(4)),
    minZ: Number(minZ.toFixed(4)),
    maxZ: Number(maxZ.toFixed(4)),
    width: Number((maxX - minX).toFixed(4)),
    depth: Number((maxZ - minZ).toFixed(4)),
    center: [
      Number(((minX + maxX) / 2).toFixed(4)),
      boardBounds.center[1],
      Number(((minZ + maxZ) / 2).toFixed(4)),
    ],
  };
}

export function resolveVaultDoorClickAction(params: VaultDoorClickParams): VaultDoorClickAction {
  const { matchStatus, interactionMode, doorId, entryZoneId, vaultZoneId, isOpen, activeZoneId } =
    params;

  if (matchStatus !== "in_progress") return { kind: "none" };
  if (interactionMode === "attack" || interactionMode === "skill") return { kind: "none" };

  const isHeroAtEntry = activeZoneId === entryZoneId;
  const isHeroInVault = activeZoneId === vaultZoneId;

  if (!isOpen && (isHeroAtEntry || isHeroInVault)) {
    return { kind: "open_door", doorId };
  }
  if (isOpen && isHeroAtEntry) {
    return { kind: "move", targetZoneId: vaultZoneId };
  }
  if (isOpen && isHeroInVault) {
    return { kind: "move", targetZoneId: entryZoneId };
  }
  if (interactionMode === "move" && !isHeroAtEntry && !isHeroInVault) {
    return { kind: "move_to_entry", targetZoneId: entryZoneId };
  }
  return { kind: "none" };
}

export function isVaultDoorLocked(params: {
  readonly doorState: string | undefined;
  readonly doorId: DoorId;
  readonly coloredDoors?: readonly {
    readonly doorId: DoorId;
    readonly unlockCondition: { readonly kind: string };
  }[];
  readonly unlockedDoorIds?: readonly DoorId[];
}): boolean {
  if (params.doorState !== "locked") return false;
  const coloredDef = params.coloredDoors?.find((d) => d.doorId === params.doorId);
  const isColoredUnlocked =
    coloredDef !== undefined &&
    (coloredDef.unlockCondition.kind === "always_openable" ||
      (params.unlockedDoorIds?.includes(params.doorId) ?? false));
  return !isColoredUnlocked;
}

export function buildVaultDoorLabel(params: {
  readonly color: "yellow" | "violet";
  readonly isOpen: boolean;
  readonly isHeroHere: boolean;
  readonly isHeroInVault: boolean;
  readonly isLocked?: boolean;
  readonly canOpenDoor?: boolean;
  readonly hasActionsRemaining?: boolean;
}): string | undefined {
  const name = params.color === "yellow" ? "Cripta Amarela" : "Cripta Violeta";
  const isLocked = params.isLocked === true;
  const canOpenDoor = params.canOpenDoor ?? true;
  const hasActionsRemaining = params.hasActionsRemaining ?? true;

  if (!params.isHeroHere && !params.isHeroInVault) {
    return undefined;
  }

  const prefix = params.isHeroInVault ? `Saída da ${name}` : name;

  if (params.isOpen) {
    const actionText = hasActionsRemaining
      ? params.isHeroInVault
        ? "Clique para sair (1 PA)"
        : "Clique para entrar (1 PA)"
      : "Sem ações";
    return params.isHeroInVault
      ? `${prefix} · ${actionText}`
      : `${prefix} (Aberta) · ${actionText}`;
  }

  if (isLocked) {
    return `${prefix} (Trancada) · Cumpra o objetivo`;
  }
  if (!hasActionsRemaining) {
    return `${prefix} (Fechada) · Sem ações`;
  }
  if (!canOpenDoor) {
    return `${prefix} (Fechada) · Requer arma corpo a corpo`;
  }
  return `${prefix} (Fechada) · Clique para abrir`;
}
