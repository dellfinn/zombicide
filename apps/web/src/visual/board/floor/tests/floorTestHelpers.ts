import type {
  AssembledBoardResult,
  AssembledZoneLayout,
} from "../../../../../../../packages/engine/board/types.ts";
import { createGraph } from "../../../../../../../packages/engine/navigation/index.ts";
import type {
  ConnectionInput,
  Door,
  Zone,
  ZoneCategory,
} from "../../../../../../../packages/engine/navigation/types.ts";

export interface GridCellInput {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly category: ZoneCategory;
  readonly tileInstanceId?: string;
}

export function makeSyntheticBoard(params: {
  readonly cells: readonly GridCellInput[];
  readonly connections?: readonly ConnectionInput[];
  readonly doors?: readonly Door[];
}): AssembledBoardResult {
  const zones: Zone[] = [];
  const zonesLayout: Record<string, AssembledZoneLayout> = {};

  for (const cell of params.cells) {
    const tileInstanceId = cell.tileInstanceId ?? "t0";
    zones.push({
      id: cell.id,
      tileId: tileInstanceId,
      category: cell.category,
    });
    zonesLayout[cell.id] = {
      zoneId: cell.id,
      tileInstanceId,
      tileDefId: "synthetic",
      face: "SYN",
      localId: cell.id,
      globalX: cell.x,
      globalY: cell.y,
    };
  }

  const graph = createGraph({
    zones,
    connections: params.connections ?? [],
    doors: params.doors ?? [],
  });

  return {
    graph,
    zonesLayout,
    crossTileConnectionsCount: 0,
    mismatches: [],
  };
}
