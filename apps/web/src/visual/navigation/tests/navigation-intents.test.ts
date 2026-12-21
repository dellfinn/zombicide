import assert from "node:assert/strict";
import test from "node:test";
import {
  createGraph,
  createNavigationState,
  moveEntity,
  NAVIGATION_ERROR_CODES,
} from "../../../../../../packages/engine/navigation/index.ts";
import {
  explainCommandRejection,
  projectBoardView,
} from "../../../../../../packages/engine/view/index.ts";
import { domainZoneToWorldBounds } from "../coordinates.ts";
import { createNavigationIntentController, createRejectionFeedback } from "../intents.ts";
import {
  createConfirmedMovementTrack,
  hasConfirmedZoneChanged,
  sampleMovementTrack,
  sampleMovementTrackInto,
} from "../interpolation.ts";
import { projectNavigationOverlays } from "../projection.ts";
import { NavigationResourcePool } from "../resources.ts";
import { DEFAULT_NAVIGATION_THEME } from "../theme.ts";

test("Emissão de NavigationIntent (move / open_door) não muta estado definitivo local", () => {
  const graph = createGraph({
    zones: [
      { id: "z1", tileId: "t1", category: "street" },
      { id: "z2", tileId: "t2", category: "building" },
    ],
    connections: [
      {
        id: "c12",
        from: "z1",
        to: "z2",
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        doorId: "door-1",
      },
    ],
    doors: [{ id: "door-1", state: "closed", zones: ["z1", "z2"] }],
  });

  const confirmedState = createNavigationState({
    graph,
    activePlayerId: "p1",
    entities: [{ id: "hero-1", zoneId: "z1", actionsRemaining: 2, controllerId: "p1" }],
  });

  const emitted: unknown[] = [];
  const controller = createNavigationIntentController({
    emitter: {
      emit(intent) {
        emitted.push(intent);
      },
    },
    explainRejection: explainCommandRejection,
    now: () => 1000,
  });

  const moveIntent = controller.requestMove("hero-1", "z2", "p1");
  const openDoorIntent = controller.requestOpenDoor("hero-1", "door-1", "p1");

  assert.equal(emitted.length, 2);
  assert.equal(moveIntent.kind, "move");
  assert.equal(moveIntent.targetZoneId, "z2");
  assert.equal(openDoorIntent.kind, "open_door");
  assert.equal(openDoorIntent.doorId, "door-1");
  assert.equal(controller.getPendingIntents().length, 2);

  assert.equal(confirmedState.entities["hero-1"].zoneId, "z1");
  assert.equal(confirmedState.graph.doors["door-1"].state, "closed");

  controller.acknowledgeCommand(openDoorIntent.commandId);
  assert.equal(controller.getPendingIntents().length, 1);
});

test("Recusa de movimento produz feedback acessível reutilizando explainCommandRejection", () => {
  const graph = createGraph({
    zones: [
      { id: "z1", tileId: "t1", category: "street" },
      { id: "z2", tileId: "t2", category: "building" },
    ],
    connections: [
      {
        id: "c12",
        from: "z1",
        to: "z2",
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        doorId: "door-1",
      },
    ],
    doors: [{ id: "door-1", state: "closed", zones: ["z1", "z2"] }],
  });

  const state = createNavigationState({
    graph,
    activePlayerId: "p1",
    entities: [{ id: "hero-1", zoneId: "z1", actionsRemaining: 1, controllerId: "p1" }],
  });

  const closedResult = moveEntity(state, {
    entityId: "hero-1",
    targetZoneId: "z2",
    playerId: "p1",
  });
  assert.equal(closedResult.ok, false);
  assert.equal(closedResult.errorCode, NAVIGATION_ERROR_CODES.DOOR_CLOSED);

  const controller = createNavigationIntentController({
    emitter: { emit() {} },
    explainRejection: explainCommandRejection,
    now: () => 2000,
  });

  const doorFeedback = controller.handleRejection({
    code: closedResult.errorCode,
    entityId: "hero-1",
    targetZoneId: "z2",
    doorId: "door-1",
  });

  assert.equal(doorFeedback.message, explainCommandRejection(NAVIGATION_ERROR_CODES.DOOR_CLOSED));
  assert.equal(doorFeedback.cue.symbol, "gate");
  assert.equal(doorFeedback.ariaLive, "assertive");
  assert.equal(controller.getLastRejection()?.code, NAVIGATION_ERROR_CODES.DOOR_CLOSED);

  const noActionsFeedback = createRejectionFeedback(
    {
      code: NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS,
      entityId: "hero-1",
      targetZoneId: "z2",
      timestamp: 2050,
    },
    { explainRejection: explainCommandRejection },
  );

  assert.equal(
    noActionsFeedback.message,
    explainCommandRejection(NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS),
  );
  assert.equal(noActionsFeedback.cue.symbol, "cross");
  assert.equal(noActionsFeedback.color, DEFAULT_NAVIGATION_THEME.colors.blocked);
});

test("Interpolação visual ocorre apenas entre posições confirmadas e pousa em Y = 0", () => {
  const spec = { cols: 2, rows: 1, tileSize: 5 };
  const zoneBounds = {
    z1: domainZoneToWorldBounds({ zoneId: "z1", tileId: "t1", col: 0, row: 0 }, spec),
    z2: domainZoneToWorldBounds({ zoneId: "z2", tileId: "t2", col: 1, row: 0 }, spec),
  };

  assert.equal(hasConfirmedZoneChanged("z1", "z1"), false);
  assert.equal(hasConfirmedZoneChanged("z1", "z2"), true);

  const sameZoneTrack = createConfirmedMovementTrack({
    entityId: "hero-1",
    fromZoneId: "z1",
    toZoneId: "z1",
    zoneBounds,
    confirmedRevision: 1,
    startedAtMs: 0,
  });
  assert.equal(sameZoneTrack, null);

  const track = createConfirmedMovementTrack({
    entityId: "hero-1",
    fromZoneId: "z1",
    toZoneId: "z2",
    zoneBounds,
    confirmedRevision: 2,
    startedAtMs: 100,
    durationMs: 200,
    arcHeight: 0.2,
  });
  assert.ok(track);

  const startPose = sampleMovementTrack(track, 100);
  assert.deepEqual(startPose.position, [-2.5, 0, 0]);
  assert.equal(startPose.done, false);

  const midPose = sampleMovementTrack(track, 200);
  assert.ok(midPose.position[0] > -2.5 && midPose.position[0] < 2.5);
  assert.ok(midPose.position[1] > 0);
  assert.equal(midPose.done, false);

  const out = { x: 0, y: 0, z: 0 };
  const done = sampleMovementTrackInto(track, 300, out);
  assert.equal(done, true);
  assert.deepEqual(out, { x: 2.5, y: 0, z: 0 });
});

test("Salas atrás de portas fechadas não recebem amarelo global e exibem véu escuro quando sombreadas", () => {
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
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        doorId: "door-1",
      },
      { id: "c23", from: "z2", to: "z3", kind: "open", passage: "open", visibility: "clear" },
    ],
    doors: [{ id: "door-1", state: "closed", zones: ["z1", "z2"] }],
  });

  const navState = createNavigationState({
    graph,
    activePlayerId: "p1",
    entities: [{ id: "hero-1", zoneId: "z1", actionsRemaining: 3, controllerId: "p1" }],
  });

  const boardView = projectBoardView({
    navigation: navState,
    activeEntityId: "hero-1",
    selectedZoneId: null,
  });

  const spec = { cols: 3, rows: 1, tileSize: 5 };
  const zoneBounds = {
    z1: domainZoneToWorldBounds({ zoneId: "z1", tileId: "t1", col: 0, row: 0 }, spec),
    z2: domainZoneToWorldBounds({ zoneId: "z2", tileId: "t2", col: 1, row: 0 }, spec),
    z3: domainZoneToWorldBounds({ zoneId: "z3", tileId: "t3", col: 2, row: 0 }, spec),
  };

  const shroudedVisual = projectNavigationOverlays({
    boardView,
    zoneBounds,
    shroudedZoneIds: ["z2", "z3"],
  });

  const vz2 = shroudedVisual.zones.find((z) => z.zoneId === "z2");
  const vz3 = shroudedVisual.zones.find((z) => z.zoneId === "z3");
  assert.ok(vz2 && vz3);
  assert.equal(vz2.role, "neutral");
  assert.equal(vz2.isShrouded, true);
  assert.equal(vz2.color, "#09080b");
  assert.equal(vz2.fillOpacity, 0.38);
  assert.equal(vz3.isShrouded, true);
  assert.equal(vz3.fillOpacity, 0.38);

  const clearedVisual = projectNavigationOverlays({
    boardView,
    zoneBounds,
    shroudedZoneIds: [],
  });
  const vz2Cleared = clearedVisual.zones.find((z) => z.zoneId === "z2");
  assert.ok(vz2Cleared);
  assert.equal(vz2Cleared.isShrouded, false);
  assert.equal(vz2Cleared.fillOpacity, 0);
});

test("Regressão: getZoneFrameGeometry gera moldura plana única em Y = 0 sem sobreposição de cantos", () => {
  const pool = new NavigationResourcePool();
  const frame = pool.getZoneFrameGeometry(2.3, 2.3, 0.06);
  frame.computeBoundingBox();
  assert.ok(frame.boundingBox);
  assert.ok(Math.abs(frame.boundingBox.min.y) < 1e-6);
  assert.ok(Math.abs(frame.boundingBox.max.y) < 1e-6);
  assert.ok(Math.abs(frame.boundingBox.max.x - frame.boundingBox.min.x - 2.3) < 1e-5);
  assert.ok(Math.abs(frame.boundingBox.max.z - frame.boundingBox.min.z - 2.3) < 1e-5);

  const cached = pool.getZoneFrameGeometry(2.3, 2.3, 0.06);
  assert.equal(cached, frame);

  const clamped = pool.getZoneFrameGeometry(0.4, 0.4, 5);
  clamped.computeBoundingBox();
  assert.ok(clamped.boundingBox);
  assert.ok(Math.abs(clamped.boundingBox.max.x - clamped.boundingBox.min.x - 0.4) < 1e-5);

  pool.dispose();
  assert.equal(pool.getStats().disposed, true);
  assert.equal(pool.getStats().geometries, 0);
});
