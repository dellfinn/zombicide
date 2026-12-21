import { compareIds } from "../navigation/index.ts";
import type { ZoneId } from "../navigation/types.ts";
import {
  applySevenPlusSurvivorsScaling,
  type BoardSpawnToken,
  type SpawnTokenColor,
} from "./necromancer.ts";
import { resolveSpawnSequence } from "./internal/spawnSequence.ts";
import type {
  BuildingRoomSpec,
  BuildingSpawnOptions,
  BuildingSpawnResult,
  BuildingSpawnState,
  SpawnSlot,
  SpawnStepEvent,
  SpawnStepOptions,
  SpawnStepResult,
  SpawnStepState,
} from "./internal/spawnTypes.ts";

export type {
  BuildingRoomSpec,
  BuildingSpawnOptions,
  BuildingSpawnResult,
  BuildingSpawnState,
  DrawnSpawnCardRecord,
  ExtraActivationNotice,
  SpawnStepEvent,
  SpawnStepOptions,
  SpawnStepResult,
  SpawnStepState,
} from "./internal/spawnTypes.ts";

/**
 * Resolve o Step 2 — Spawn da Fase dos Zumbis (Manual pp. 25–28, 37, 56):
 * - Percorre Spawn Zones ativas em ordem horária (respeitando Colored Spawn Zones desbloqueadas).
 * - Suporta Double Spawn encadeado (2× → 4× → ...) e wrap-around para a 1ª Spawn Zone.
 * - Suporta escala para 7+ sobreviventes (p. 37).
 * - Reembaralha automaticamente o descarte quando a pilha de compras esvazia.
 */
export function resolveSpawnStep(
  state: SpawnStepState,
  options: SpawnStepOptions,
): SpawnStepResult {
  const unlockedSet = new Set<SpawnTokenColor>(options.unlockedColors ?? []);

  let workingTokens: readonly BoardSpawnToken[] = state.spawnTokens;
  const shouldScale7Plus =
    options.survivorCount !== undefined &&
    options.survivorCount >= 7 &&
    options.applySevenPlusScaling !== false &&
    !workingTokens.some((t) => t.id.startsWith("spawn-extra-7p-"));

  if (shouldScale7Plus) {
    workingTokens = applySevenPlusSurvivorsScaling(workingTokens, options.survivorCount);
  }

  const activeTokens = workingTokens.filter((token) => {
    if (token.kind === "colored") {
      return token.active || unlockedSet.has(token.color);
    }
    return token.active;
  });
  Array.prototype.sort.call(activeTokens, (a: BoardSpawnToken, b: BoardSpawnToken) => {
    if (a.clockwiseOrder !== b.clockwiseOrder) {
      return a.clockwiseOrder - b.clockwiseOrder;
    }
    return compareIds(a.id, b.id);
  });

  const slots: SpawnSlot[] = activeTokens.map((t) => ({
    zoneId: t.zoneId,
    tokenId: t.id,
  }));

  return resolveSpawnSequence({
    spawnState: state.spawnState,
    deck: state.deck,
    spawnTokens: workingTokens,
    slots,
    dangerLevel: options.dangerLevel,
    random: options.random,
    allowMultipleNecromancers: options.allowMultipleNecromancers,
  });
}

/**
 * Resolve o Spawn de Prédio ao abrir um edifício fechado pela primeira vez (Manual p. 20, 36):
 * - Compra 1 carta do baralho oficial de zumbis por sala na ordem escolhida pelo jogador (sem `1d6`).
 * - Ignora zonas do tipo `'vault'` (Cofres nunca recebem spawn de prédio).
 * - Aplica normalmente Double Spawn (encadeado e wrap-around), Extra Activation e Necromante.
 */
export function resolveBuildingSpawn(
  state: BuildingSpawnState,
  roomZoneIdsInPlayerOrder: readonly BuildingRoomSpec[],
  options: BuildingSpawnOptions = {},
): BuildingSpawnResult {
  const skippedVaultZoneIds: ZoneId[] = [];
  const vaultEvents: SpawnStepEvent[] = [];
  const slots: SpawnSlot[] = [];

  for (const room of roomZoneIdsInPlayerOrder) {
    const zoneId = typeof room === "string" ? room : room.id;
    const explicitKind =
      typeof room === "string"
        ? (options.zoneKinds?.[zoneId] ?? options.graph?.zones[zoneId]?.category)
        : (room.kind ??
          room.category ??
          options.zoneKinds?.[zoneId] ??
          options.graph?.zones[zoneId]?.category);

    if (explicitKind === "vault") {
      skippedVaultZoneIds.push(zoneId);
      vaultEvents.push({ type: "VAULT_SKIPPED", zoneId });
      continue;
    }

    slots.push({ zoneId });
  }

  const baseResult = resolveSpawnSequence({
    spawnState: state.spawnState,
    deck: state.deck,
    spawnTokens: state.spawnTokens ?? [],
    slots,
    dangerLevel: options.dangerLevel ?? "blue",
    random: options.random,
    allowMultipleNecromancers: options.allowMultipleNecromancers,
  });

  return {
    ...baseResult,
    skippedVaultZoneIds,
    events: [...vaultEvents, ...baseResult.events],
  };
}
