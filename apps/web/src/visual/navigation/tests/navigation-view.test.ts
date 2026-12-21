import assert from "node:assert/strict";
import test from "node:test";
import { assembleBoardGraph } from "../../../../../../packages/engine/board/index.ts";
import type { PlacedTile, TileDefinition } from "../../../../../../packages/engine/board/types.ts";
import {
  createGraph,
  createNavigationState,
  evaluateLineOfSight,
  findShortestPath,
} from "../../../../../../packages/engine/navigation/index.ts";
import { projectBoardView } from "../../../../../../packages/engine/view/index.ts";
import {
  assembledLayoutToZoneBounds,
  domainTileToWorldCenter,
  domainZoneToWorldBounds,
  isPointerDrag,
  pointInZoneBounds,
  pointerNDCToScreen,
  quarterTurnToRadians,
  rotateTextureUV,
  screenToPointerNDC,
  textureUVToWorld,
  worldToDomainTile,
  worldToTextureUV,
} from "../coordinates.ts";
import { projectNavigationOverlays } from "../projection.ts";
import { DEFAULT_NAVIGATION_THEME, getAccessibilityCue, mergeNavigationTheme } from "../theme.ts";
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  NAVIGATION_LAYER_Y,
  REFERENCE_TILE_SIZE,
} from "../types.ts";

test("Contrato 3D e conversão entre domínio, textura (UV), mundo 3D e ponteiro", () => {
  assert.equal(REFERENCE_TILE_SIZE, 5);
  assert.ok(DEFAULT_TILE_SIZE > 0);
  assert.equal(DEFAULT_TILE_THICKNESS, 0.16);

  for (const y of Object.values(NAVIGATION_LAYER_Y)) {
    assert.ok(y >= 0.02 && y <= 0.06, `Camada Y fora do intervalo [0.02, 0.06]: ${y}`);
  }

  assert.equal(quarterTurnToRadians(0), 0);
  assert.ok(Math.abs(quarterTurnToRadians(90) - -Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(quarterTurnToRadians(180) - -Math.PI) < 1e-9);
  assert.ok(Math.abs(quarterTurnToRadians(270) - (-3 * Math.PI) / 2) < 1e-9);

  const spec = { cols: 3, rows: 3, tileSize: 5 };
  assert.deepEqual(domainTileToWorldCenter({ col: 0, row: 0 }, spec), [-5, 0, -5]);
  assert.deepEqual(domainTileToWorldCenter({ col: 1, row: 1 }, spec), [0, 0, 0]);
  assert.deepEqual(domainTileToWorldCenter({ col: 2, row: 2 }, spec), [5, 0, 5]);

  assert.deepEqual(worldToDomainTile([0, 0, 0], spec), { col: 1, row: 1 });
  assert.deepEqual(worldToDomainTile([-4.9, 0, -4.9], spec), { col: 0, row: 0 });
  assert.equal(worldToDomainTile([100, 0, 100], spec), null);

  const bounds = domainZoneToWorldBounds(
    {
      zoneId: "z-sub",
      tileId: "t-1",
      col: 1,
      row: 1,
      localX: 0,
      localY: 0,
      gridSize: 2,
      rotation: 90,
    },
    spec,
  );
  assert.deepEqual(bounds.center, [1.25, 0, -1.25]);
  assert.equal(bounds.width, 2.5);
  assert.equal(bounds.depth, 2.5);
  assert.equal(pointInZoneBounds([1.25, 0, -1.25], bounds), true);
  assert.equal(pointInZoneBounds([-1.25, 0, 1.25], bounds), false);

  const uv = { u: 0.25, v: 0.75 };
  const rotUv = rotateTextureUV(uv, 90);
  assert.ok(Math.abs(rotUv.u - 0.25) < 1e-9);
  assert.ok(Math.abs(rotUv.v - 0.25) < 1e-9);

  const worldPt = textureUVToWorld(uv, [0, 0, 0], 5, 90, 0.03);
  assert.equal(worldPt[1], 0.03);
  const roundTripUv = worldToTextureUV(worldPt, [0, 0, 0], 5, 90);
  assert.ok(Math.abs(roundTripUv.u - uv.u) < 1e-9);
  assert.ok(Math.abs(roundTripUv.v - uv.v) < 1e-9);

  const viewport = { left: 100, top: 50, width: 800, height: 600 };
  const centerNdc = screenToPointerNDC({ x: 500, y: 350 }, viewport);
  assert.deepEqual(centerNdc, { x: 0, y: 0 });
  const backToScreen = pointerNDCToScreen(centerNdc, viewport);
  assert.deepEqual(backToScreen, { x: 500, y: 350 });

  const topLeftNdc = screenToPointerNDC({ x: 100, y: 50 }, viewport);
  assert.deepEqual(topLeftNdc, { x: -1, y: 1 });

  assert.equal(isPointerDrag({ x: 10, y: 10 }, { x: 12, y: 12 }, 5), false);
  assert.equal(isPointerDrag({ x: 10, y: 10 }, { x: 16, y: 10 }, 5), true);
});

test("Integração com assembleBoardGraph de packages/engine/board gera ZoneWorldBounds coerentes", () => {
  const tileDef: TileDefinition = {
    id: "tile-2x2",
    face: "1R",
    gridSize: 2,
    zones: [
      { localId: "nw", category: "street", x: 0, y: 0 },
      { localId: "ne", category: "street", x: 1, y: 0 },
      { localId: "sw", category: "building", x: 0, y: 1 },
      { localId: "se", category: "building", x: 1, y: 1 },
    ],
    connections: [
      {
        localId: "c1",
        fromLocalZoneId: "nw",
        toLocalZoneId: "ne",
        kind: "open",
        passage: "open",
        visibility: "clear",
      },
    ],
    edgeConnectors: [],
  };
  const placed: readonly PlacedTile[] = [
    { tileInstanceId: "t0", tileDefId: "tile-2x2", col: 0, row: 0, rotation: 0 },
  ];
  const assembled = assembleBoardGraph({ "tile-2x2": tileDef }, placed);
  const boundsMap = assembledLayoutToZoneBounds(
    assembled.zonesLayout,
    placed,
    { "tile-2x2": tileDef },
    { cols: 1, rows: 1, tileSize: 5 },
  );

  assert.equal(Object.keys(boundsMap).length, 4);
  assert.deepEqual(boundsMap["t0:nw"].center, [-1.25, 0, -1.25]);
  assert.deepEqual(boundsMap["t0:se"].center, [1.25, 0, 1.25]);
});

test("Projeção de BoardViewModel, PathResult e LineOfSightResult para overlays acessíveis", () => {
  const graph = createGraph({
    zones: [
      { id: "z1", tileId: "t1", category: "street" },
      { id: "z2", tileId: "t2", category: "building" },
      { id: "z3", tileId: "t3", category: "vault" },
    ],
    connections: [
      {
        id: "c12",
        from: "z1",
        to: "z2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        direction: "east",
        cost: 1,
      },
      {
        id: "c23",
        from: "z2",
        to: "z3",
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        doorId: "door-1",
        direction: "east",
        cost: 1,
      },
    ],
    doors: [{ id: "door-1", state: "closed", zones: ["z2", "z3"] }],
  });

  const navState = createNavigationState({
    graph,
    activePlayerId: "p1",
    entities: [
      { id: "hero-1", zoneId: "z1", actionsRemaining: 3, controllerId: "p1" },
      { id: "hero-2", zoneId: "z2", actionsRemaining: 3, controllerId: "p2" },
    ],
  });

  const boardView = projectBoardView({
    navigation: navState,
    activeEntityId: "hero-1",
    selectedZoneId: "z1",
    enemies: [{ id: "zom-1", typeId: "walker", zoneId: "z2", health: 1 }],
  });

  const spec = { cols: 3, rows: 1, tileSize: 5 };
  const zoneBounds = {
    z1: domainZoneToWorldBounds({ zoneId: "z1", tileId: "t1", col: 0, row: 0 }, spec),
    z2: domainZoneToWorldBounds({ zoneId: "z2", tileId: "t2", col: 1, row: 0 }, spec),
    z3: domainZoneToWorldBounds({ zoneId: "z3", tileId: "t3", col: 2, row: 0 }, spec),
  };

  const pathPreview = findShortestPath(graph, "z1", "z2");
  const losBlocked = evaluateLineOfSight(graph, "z1", "z3");

  const customTheme = mergeNavigationTheme({ colors: { allowed: "#2ea043" } });
  assert.equal(customTheme.colors.allowed, "#2ea043");
  assert.equal(DEFAULT_NAVIGATION_THEME.colors.allowed, "#3fa35b");

  const visual = projectNavigationOverlays({
    boardView,
    zoneBounds,
    hoveredZoneId: "z3",
    selectedEntityId: "hero-1",
    rangeZoneIds: ["z1", "z2"],
    movementCosts: { z2: 1 },
    pathPreview,
    lineOfSight: losBlocked,
    theme: customTheme,
  });

  const vz1 = visual.zones.find((z) => z.zoneId === "z1");
  assert.ok(vz1);
  assert.equal(vz1.role, "selected");
  assert.equal(vz1.color, customTheme.colors.selected);
  assert.equal(vz1.cue.symbol, "diamond");

  const vz2 = visual.zones.find((z) => z.zoneId === "z2");
  assert.ok(vz2);
  assert.equal(vz2.isAccessibleDestination, true);
  assert.equal(vz2.isOnPath, true);
  assert.equal(vz2.movementCost, 1);
  assert.equal(vz2.isCrowded, true);
  assert.equal(vz2.crowdBadge, "2 peças");

  const vz3 = visual.zones.find((z) => z.zoneId === "z3");
  assert.ok(vz3);
  assert.equal(vz3.role, "inspect");
  assert.equal(vz3.color, customTheme.colors.inspect);
  assert.equal(vz3.cue.symbol, "ring");

  assert.equal(visual.doors.length, 1);
  const door = visual.doors[0];
  assert.equal(door.doorId, "door-1");
  assert.equal(door.actionable, true);
  assert.equal(door.color, customTheme.colors.interaction);
  assert.equal(door.cue.symbol, "gate");
  assert.equal(door.position[0], 2.5);
  assert.ok(door.position[1] >= 0.02 && door.position[1] <= 0.06);

  assert.ok(visual.path);
  assert.equal(visual.path.reachable, true);
  assert.equal(visual.path.totalCost, 1);
  assert.equal(visual.path.points.length, 2);
  assert.ok(visual.path.points[0][1] >= 0.02 && visual.path.points[0][1] <= 0.06);

  assert.ok(visual.lineOfSight);
  assert.equal(visual.lineOfSight.visible, false);
  assert.equal(visual.lineOfSight.cue.symbol, "eye-off");
  assert.ok(visual.lineOfSight.blockedPoint);
  assert.equal(getAccessibilityCue("allowed").glyph, "✓");
});
