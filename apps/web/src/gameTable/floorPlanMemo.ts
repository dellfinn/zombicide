import type { BoardFloorPlan, FloorTextureManifest } from "../visual/board/floor/types.ts";
import {
  resolveMatchFloorPlan,
  type MatchFloorSource,
} from "../visual/board/floor/matchAdapter.ts";

interface BoardFloorPlanEntry {
  readonly scenarioId: string;
  readonly manifest: FloorTextureManifest;
  readonly plan: BoardFloorPlan;
}

const floorPlanByBoard = new WeakMap<MatchFloorSource["board"], BoardFloorPlanEntry>();

/**
 * Reutiliza a mesma instância de `BoardFloorPlan` enquanto a topologia estrutural
 * (`match.board`, `match.scenarioId` e `manifest`) permanecer inalterada.
 *
 * O `BoardFloorPlan` é rigorosamente invariante a movimentação, combate, turnos e
 * abertura de portas; preservar sua identidade referencial impede que o
 * `ModularFloorRenderer` descarte e reconstrua piso, ruas, decalques e paredes
 * internas (~585 ms/ação no WebGPU) a cada comando de jogo.
 */
export function resolveCachedMatchFloorPlan(
  match: MatchFloorSource,
  manifest: FloorTextureManifest,
): BoardFloorPlan {
  const cached = floorPlanByBoard.get(match.board);
  if (
    cached !== undefined &&
    cached.scenarioId === match.scenarioId &&
    cached.manifest === manifest
  ) {
    return cached.plan;
  }

  const plan = resolveMatchFloorPlan(match, manifest);
  floorPlanByBoard.set(match.board, {
    scenarioId: match.scenarioId,
    manifest,
    plan,
  });
  return plan;
}

/**
 * Serializa um conjunto de IDs em uma chave determinística para memoizar `Set<string>`
 * sem criar novas referências quando o conjunto de zonas/peças escuras não muda.
 */
export function serializeSortedSetKey(values: ReadonlySet<string>): string {
  if (values.size === 0) return "";
  return [...values].toSorted().join("|");
}

export function deserializeSortedSetKey(key: string): Set<string> {
  return key.length === 0 ? new Set<string>() : new Set<string>(key.split("|"));
}
