import {
  DEFAULT_TILE_SIZE,
  type AssembledZoneLayout,
  type BoardGridSpec,
  type DomainTileCoord,
  type DomainZoneCoord,
  type PlacedTile,
  type QuarterTurn,
  type TextureUV,
  type TileDefinition,
  type WorldVec3,
  type ZoneId,
  type ZoneWorldBounds,
} from "./types.ts";

export {
  isPointerDrag,
  pointInZoneBounds,
  pointerNDCToScreen,
  screenToPointerNDC,
} from "./pointerCoordinates.ts";

const TILE_SIZE_DEFAULT = DEFAULT_TILE_SIZE;

const INVERSE_QUARTER_TURN: Readonly<Record<QuarterTurn, QuarterTurn>> = {
  0: 0,
  90: 270,
  180: 180,
  270: 90,
};

/**
 * Converte rotação do domínio (`QuarterTurn` em graus horários olhando de +Y para baixo)
 * para ângulo `rotation.y` em radianos do Three.js.
 */
export function quarterTurnToRadians(rotation: QuarterTurn): number {
  if (rotation === 0) return 0;
  return -(rotation * Math.PI) / 180;
}

/**
 * Converte coordenada de grade de peça (`col`, `row`) do domínio para o centro no mundo 3D (`WorldVec3`).
 * A origem `(0, 0, 0)` coincide com o centro geométrico do tabuleiro, e o topo da peça fica em `Y = 0`.
 */
export function domainTileToWorldCenter(
  coord: DomainTileCoord,
  spec: BoardGridSpec,
  y = 0,
): WorldVec3 {
  const tileSize = spec.tileSize ?? TILE_SIZE_DEFAULT;
  const halfCols = (spec.cols - 1) / 2;
  const halfRows = (spec.rows - 1) / 2;
  const x = (coord.col - halfCols) * tileSize;
  const z = (coord.row - halfRows) * tileSize;
  return [x, y, z];
}

/**
 * Converte uma posição no mundo 3D (`WorldVec3`) para a coordenada de peça (`col`, `row`) do domínio.
 * Retorna `null` se o ponto estiver fora dos limites do tabuleiro.
 */
export function worldToDomainTile(world: WorldVec3, spec: BoardGridSpec): DomainTileCoord | null {
  const tileSize = spec.tileSize ?? TILE_SIZE_DEFAULT;
  if (tileSize <= 0 || spec.cols <= 0 || spec.rows <= 0) return null;

  const boardWidth = spec.cols * tileSize;
  const boardDepth = spec.rows * tileSize;
  const minX = -boardWidth / 2;
  const minZ = -boardDepth / 2;

  const col = Math.floor((world[0] - minX) / tileSize);
  const row = Math.floor((world[2] - minZ) / tileSize);

  if (col < 0 || col >= spec.cols || row < 0 || row >= spec.rows) {
    return null;
  }
  return { col, row };
}

/**
 * Rotaciona uma coordenada local inteira `(x, y)` dentro de uma grade quadrada `gridSize × gridSize`
 * no sentido horário olhando de `+Y` para baixo (compatível com `packages/engine/board/rotation.ts`).
 */
export function rotateLocalCell(
  x: number,
  y: number,
  gridSize: number,
  rotation: QuarterTurn,
): { readonly x: number; readonly y: number } {
  const max = gridSize - 1;
  if (rotation === 0) return { x, y };
  if (rotation === 90) return { x: max - y, y: x };
  if (rotation === 180) return { x: max - x, y: max - y };
  return { x: y, y: max - x };
}

/**
 * Gera `ZoneWorldBounds` (incluindo polígono retangular fechado de 4 vértices no plano XZ)
 * a partir de uma coordenada de zona do domínio.
 */
export function domainZoneToWorldBounds(
  coord: DomainZoneCoord,
  spec: BoardGridSpec,
  y = 0,
): ZoneWorldBounds {
  const tileSize = spec.tileSize ?? TILE_SIZE_DEFAULT;
  const tileCenter = domainTileToWorldCenter({ col: coord.col, row: coord.row }, spec, y);

  const gridSize = coord.gridSize ?? 1;
  const cellWidth = tileSize / gridSize;
  const cellDepth = tileSize / gridSize;

  let cx = tileCenter[0];
  let cz = tileCenter[2];

  if (gridSize > 1 && coord.localX !== undefined && coord.localY !== undefined) {
    const rotated = rotateLocalCell(coord.localX, coord.localY, gridSize, coord.rotation ?? 0);
    const offset = (gridSize - 1) / 2;
    cx = tileCenter[0] + (rotated.x - offset) * cellWidth;
    cz = tileCenter[2] + (rotated.y - offset) * cellDepth;
  }

  const halfW = cellWidth / 2;
  const halfD = cellDepth / 2;
  const polygon: readonly WorldVec3[] = [
    [cx - halfW, y, cz - halfD],
    [cx + halfW, y, cz - halfD],
    [cx + halfW, y, cz + halfD],
    [cx - halfW, y, cz + halfD],
  ];

  return {
    zoneId: coord.zoneId,
    tileId: coord.tileId,
    center: [cx, y, cz],
    width: cellWidth,
    depth: cellDepth,
    polygon,
  };
}

/**
 * Converte o layout montado pela engine (`AssembledZoneLayout` de `packages/engine/board/`)
 * em um mapa de `ZoneWorldBounds` no espaço 3D compartilhado.
 */
export function assembledLayoutToZoneBounds(
  zonesLayout: Readonly<Record<ZoneId, AssembledZoneLayout>>,
  placedTiles: readonly PlacedTile[],
  tileDefinitions: Readonly<Record<string, TileDefinition>>,
  spec: BoardGridSpec,
  y = 0,
): Readonly<Record<ZoneId, ZoneWorldBounds>> {
  const placedById = new Map<string, PlacedTile>();
  for (const tile of placedTiles) {
    placedById.set(tile.tileInstanceId, tile);
  }

  const result: Record<ZoneId, ZoneWorldBounds> = {};
  for (const layout of Object.values(zonesLayout)) {
    const placed = placedById.get(layout.tileInstanceId);
    const def: TileDefinition | undefined = tileDefinitions[layout.tileDefId];
    if (!placed || def === undefined) continue;

    const internalZone = def.zones.find((z) => z.localId === layout.localId);
    if (!internalZone) continue;

    result[layout.zoneId] = domainZoneToWorldBounds(
      {
        zoneId: layout.zoneId,
        tileId: layout.tileInstanceId,
        col: placed.col,
        row: placed.row,
        localX: internalZone.x,
        localY: internalZone.y,
        gridSize: def.gridSize,
        rotation: placed.rotation,
      },
      spec,
      y,
    );
  }
  return result;
}

function clampUnit(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * Rotaciona uma coordenada de textura UV ∈ [0..1] no sentido horário olhando de `+Y` para baixo.
 */
export function rotateTextureUV(uv: TextureUV, rotation: QuarterTurn): TextureUV {
  const u = clampUnit(uv.u);
  const v = clampUnit(uv.v);
  if (rotation === 0) return { u, v };
  if (rotation === 90) return { u: 1 - v, v: u };
  if (rotation === 180) return { u: 1 - u, v: 1 - v };
  return { u: v, v: 1 - u };
}

/**
 * Converte coordenada de textura UV (`[0..1]`, com `u` da esquerda para direita e `v` de norte para sul)
 * para posição no mundo 3D relativa ao centro de uma peça.
 */
export function textureUVToWorld(
  uv: TextureUV,
  tileCenter: WorldVec3,
  tileSize = TILE_SIZE_DEFAULT,
  rotation: QuarterTurn = 0,
  y = tileCenter[1],
): WorldVec3 {
  const rotated = rotateTextureUV(uv, rotation);
  const x = tileCenter[0] + (rotated.u - 0.5) * tileSize;
  const z = tileCenter[2] + (rotated.v - 0.5) * tileSize;
  return [x, y, z];
}

/**
 * Converte uma posição no mundo 3D para coordenada de textura UV `[0..1]` da peça.
 * Aplica a rotação inversa para recuperar o UV no espaço original da textura da peça.
 */
export function worldToTextureUV(
  world: WorldVec3,
  tileCenter: WorldVec3,
  tileSize = TILE_SIZE_DEFAULT,
  rotation: QuarterTurn = 0,
): TextureUV {
  const rawU = clampUnit((world[0] - tileCenter[0]) / tileSize + 0.5);
  const rawV = clampUnit((world[2] - tileCenter[2]) / tileSize + 0.5);
  return rotateTextureUV({ u: rawU, v: rawV }, INVERSE_QUARTER_TURN[rotation]);
}
