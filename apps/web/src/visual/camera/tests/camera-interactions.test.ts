import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fitBoard, focusEntity, focusZone, resetCamera } from "../commands.ts";
import {
  computePinchState,
  createDragGestureTracker,
  isTypingElement,
  shouldIgnoreDomEvent,
} from "../gestures.ts";
import {
  DEFAULT_CAMERA_CONFIG,
  computeCameraLimits,
  computeFocusEntityPose,
  computeFocusZonePose,
  computeResetCameraPose,
  createBoardBoundsFromGrid,
  interpolateCameraPose,
  normalizeAngleDelta,
} from "../math.ts";
import type { BoardCameraHandle, CameraPose, ViewportSize, ZoneWorldBounds } from "../types.ts";

const DESKTOP_VIEWPORT: ViewportSize = { width: 1280, height: 720 };

function isFsModule(
  mod: unknown,
): mod is { readonly readFile: (path: URL, encoding: string) => Promise<string> } {
  return (
    typeof mod === "object" &&
    mod !== null &&
    "readFile" in mod &&
    typeof mod.readFile === "function"
  );
}

describe("Click vs. Drag classification & HTML Overlay Isolation", () => {
  it("treats small pointer jitter below threshold as a click", () => {
    const tracker = createDragGestureTracker({ thresholdPx: 6, cooldownMs: 100 });
    tracker.pointerDown(100, 100, 1, 1000);
    assert.equal(tracker.pointerMove(103, 104, 1), false);
    assert.equal(tracker.isDragging(), false);
    assert.equal(tracker.pointerUp(1, 1050), false);
    assert.equal(tracker.wasDragGesture(1055), false);
    assert.equal(tracker.shouldSuppressClick(1055), false);
  });

  it("classifies camera drag as drag even if pointer returns to the start pixel", () => {
    const tracker = createDragGestureTracker({ thresholdPx: 6, cooldownMs: 120 });
    tracker.pointerDown(200, 200, 1, 1000);
    assert.equal(tracker.pointerMove(225, 200, 1), true);
    assert.equal(tracker.isDragging(), true);
    assert.equal(tracker.pointerMove(200, 200, 1), true);
    assert.equal(tracker.pointerUp(1, 1100), true);

    assert.equal(tracker.wasDragGesture(1120), true);
    assert.equal(tracker.shouldSuppressClick(1120), true);

    assert.equal(tracker.wasDragGesture(1300), false);
    assert.equal(tracker.shouldSuppressClick(1300), false);
  });

  it("computes pinch centroid and distance for two-finger touch gestures", () => {
    const pinch = computePinchState({ id: 1, x: 100, y: 200 }, { id: 2, x: 160, y: 280 });
    assert.equal(pinch.centerX, 130);
    assert.equal(pinch.centerY, 240);
    assert.equal(pinch.distance, 100);
  });

  it("ignores events originating outside canvas or on interactive HTML HUD elements", () => {
    const canvas = { tagName: "CANVAS", closest: () => null };
    const hudButton = { tagName: "BUTTON", closest: () => ({}) };
    const textInput = { tagName: "INPUT" };
    const editableDiv = { tagName: "DIV", isContentEditable: true };

    assert.equal(shouldIgnoreDomEvent(canvas, canvas), false);
    assert.equal(shouldIgnoreDomEvent(hudButton, canvas), true);
    assert.equal(shouldIgnoreDomEvent(null, canvas), true);

    assert.equal(isTypingElement(textInput), true);
    assert.equal(isTypingElement(editableDiv), true);
    assert.equal(isTypingElement(canvas), false);
  });
});

describe("focusEntity, focusZone, resetCamera targets & interpolation", () => {
  const boardBounds = createBoardBoundsFromGrid(3, 3);
  const initialPose = computeResetCameraPose(boardBounds, DESKTOP_VIEWPORT);

  it("focusEntity targets clamped entity XZ position and zooms in smoothly", () => {
    const focused = computeFocusEntityPose(
      [4.5, 0.8, -3.2],
      initialPose,
      boardBounds,
      DESKTOP_VIEWPORT,
    );
    assert.deepEqual(focused.target, [4.5, 0, -3.2]);
    assert.ok(focused.zoom > initialPose.zoom);

    const clampedEntity = computeFocusEntityPose(
      [50, 0, -50],
      initialPose,
      boardBounds,
      DESKTOP_VIEWPORT,
    );
    assert.deepEqual(clampedEntity.target, [boardBounds.width / 2, 0, -boardBounds.depth / 2]);
  });

  it("focusZone frames both rectangular bounds and polygon bounds", () => {
    const rectZone: ZoneWorldBounds = {
      zoneId: "z-1",
      tileId: "t-1",
      center: [-5, 0, 5],
      width: 5,
      depth: 5,
    };
    const rectPose = computeFocusZonePose(rectZone, initialPose, boardBounds, DESKTOP_VIEWPORT);
    assert.deepEqual(rectPose.target, [-5, 0, 5]);
    assert.ok(rectPose.zoom > initialPose.zoom);

    const polyZone: ZoneWorldBounds = {
      zoneId: "z-poly",
      tileId: "t-2",
      center: [0, 0, 0],
      width: 5,
      depth: 5,
      polygon: [
        [1, 0, 1],
        [5, 0, 1],
        [5, 0, 3],
        [1, 0, 3],
      ],
    };
    const polyPose = computeFocusZonePose(polyZone, initialPose, boardBounds, DESKTOP_VIEWPORT);
    assert.deepEqual(polyPose.target, [3, 0, 2]);
  });

  it("resetCamera restores default centered pose and angles", () => {
    const resetPose = computeResetCameraPose(boardBounds, DESKTOP_VIEWPORT);
    assert.deepEqual(resetPose.target, [0, 0, 0]);
    assert.equal(resetPose.polarAngle, DEFAULT_CAMERA_CONFIG.defaultPolarAngle);
    assert.equal(resetPose.azimuthAngle, DEFAULT_CAMERA_CONFIG.defaultAzimuthAngle);
  });

  it("interpolates poses smoothly along the shortest azimuth arc", () => {
    const from: CameraPose = {
      target: [-5, 0, 0],
      zoom: 40,
      polarAngle: 0.4,
      azimuthAngle: Math.PI - 0.1,
      distance: 32,
    };
    const to: CameraPose = {
      target: [5, 0, 0],
      zoom: 80,
      polarAngle: 0.8,
      azimuthAngle: -Math.PI + 0.1,
      distance: 32,
    };

    const delta = normalizeAngleDelta(from.azimuthAngle, to.azimuthAngle);
    assert.ok(Math.abs(delta - 0.2) < 1e-9, "Should wrap via shortest 0.2 rad arc");

    const midLinear = interpolateCameraPose(from, to, 0.5, "linear");
    assert.ok(Math.abs(midLinear.target[0] - 0) < 1e-9);
    assert.ok(Math.abs(midLinear.zoom - 60) < 1e-9);
    assert.ok(Math.abs(midLinear.polarAngle - 0.6) < 1e-9);
    assert.ok(Math.abs(midLinear.azimuthAngle - Math.PI) < 1e-9);

    const endPose = interpolateCameraPose(from, to, 1, "easeOutCubic");
    assert.ok(Math.abs(endPose.target[0] - 5) < 1e-9);
    assert.ok(Math.abs(endPose.zoom - 80) < 1e-9);
  });

  it("delegates standalone command helpers without global mutable state", () => {
    const calls: string[] = [];
    const stubHandle: BoardCameraHandle = {
      focusEntity(pos) {
        calls.push(`focusEntity:${pos.join(",")}`);
      },
      focusZone(zone) {
        calls.push(`focusZone:${zone.zoneId}`);
      },
      resetCamera() {
        calls.push("resetCamera");
      },
      fitBoard(bounds) {
        calls.push(`fitBoard:${bounds ? bounds.width : "default"}`);
      },
      rotateBy() {},
      rotateStep() {},
      setPolarAngle() {},
      panBy() {},
      zoomBy() {},
      setZoom() {},
      getPose: () => initialPose,
      getLimits: () => computeCameraLimits(boardBounds, DESKTOP_VIEWPORT),
      wasDragGesture: () => false,
      shouldSuppressClick: () => false,
      isAnimating: () => false,
      isDragging: () => false,
    };

    focusEntity(stubHandle, [1, 0, 2]);
    focusZone(stubHandle, {
      zoneId: "z-9",
      tileId: "t-9",
      center: [0, 0, 0],
      width: 5,
      depth: 5,
    });
    resetCamera(stubHandle);
    fitBoard(stubHandle, boardBounds);

    assert.deepEqual(calls, [
      "focusEntity:1,0,2",
      "focusZone:z-9",
      "resetCamera",
      `fitBoard:${boardBounds.width}`,
    ]);
  });

  it("keeps CameraController registration effect decoupled from mutable context state so transitions are never self-cancelled", async () => {
    const fsModuleName = "node:fs/promises";
    const fsMod: unknown = await import(/* @vite-ignore */ fsModuleName);
    assert.ok(isFsModule(fsMod));
    const source = await fsMod.readFile(
      new URL("../CameraController.tsx", import.meta.url),
      "utf8",
    );
    assert.equal(
      /\},\s*\[\s*context\s*,\s*controllerRef\s*,\s*handle\s*\]\)/.test(source),
      false,
      "CameraController registration useEffect must depend on registerController, not the mutable context object",
    );
    assert.match(
      source,
      /\},\s*\[\s*registerController\s*,\s*controllerRef\s*,\s*handle\s*\]\)/,
      "CameraController registration useEffect must depend on [registerController, controllerRef, handle]",
    );
  });
});
