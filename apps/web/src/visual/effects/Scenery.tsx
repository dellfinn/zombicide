import { memo } from "react";
import {
  computeBoardGridMetrics,
  DEFAULT_TILE_SIZE,
  quarterTurnToRadians,
  tileCoordToWorldCenter,
  type BoardGridMetrics,
  type BoardTileData,
} from "../board";
import { getEnvironmentAsset } from "../assets";
import { GltfPieceModel } from "./GltfPieceModel";
import {
  collectBoardWallsWorld,
  resolvePropPlacementLocal,
  TILE_ARCHITECTURE,
} from "./tileArchitecture";

export interface SceneryProps {
  readonly tiles: readonly BoardTileData[];
  readonly tileSize?: number;
}

function SceneryTilePropsGroup({
  tile,
  grid,
}: {
  readonly tile: BoardTileData;
  readonly grid: BoardGridMetrics;
}) {
  if (!Object.hasOwn(TILE_ARCHITECTURE, tile.face)) return null;
  const layout = TILE_ARCHITECTURE[tile.face];
  if (layout.props.length === 0) return null;
  const effectiveSize = tile.size ?? tile.dimension ?? grid.tileSize;
  return (
    <group
      position={tileCoordToWorldCenter(tile.coord, grid)}
      rotation={[0, quarterTurnToRadians(tile.orientation), 0]}
    >
      {layout.props.map((prop) => {
        const resolved = resolvePropPlacementLocal(prop, effectiveSize);
        const propKey = `${tile.id}:${prop.asset}:${prop.u.toFixed(3)},${prop.v.toFixed(3)}:${prop.rotationY.toFixed(2)}`;
        return (
          <group key={propKey} position={resolved.localPosition}>
            <GltfPieceModel
              previewPath={getEnvironmentAsset(resolved.asset).path}
              rotationY={resolved.rotationY}
              scale={resolved.scale}
              fallback={null}
            />
          </group>
        );
      })}
    </group>
  );
}

export const Scenery = memo(function Scenery({
  tiles,
  tileSize = DEFAULT_TILE_SIZE,
}: SceneryProps) {
  const activeTiles = tiles.filter((t) => t.isPartialReference !== true);
  const grid = computeBoardGridMetrics(tiles, tileSize);
  const worldWalls = collectBoardWallsWorld(activeTiles, tileSize);

  return (
    <group name="scenery">
      <group name="scenery-walls">
        {worldWalls.map((wall) => {
          const wallKey = `${wall.tileId}:${wall.start[0].toFixed(3)},${wall.start[2].toFixed(3)}->${wall.end[0].toFixed(3)},${wall.end[2].toFixed(3)}`;
          return (
            <group
              key={wallKey}
              position={wall.center}
              rotation={[0, wall.rotationY, 0]}
              scale={wall.scale}
            >
              <GltfPieceModel previewPath={getEnvironmentAsset("muralha").path} fallback={null} />
            </group>
          );
        })}
      </group>
      {activeTiles.map((tile) => (
        <SceneryTilePropsGroup key={tile.id} tile={tile} grid={grid} />
      ))}
    </group>
  );
});
