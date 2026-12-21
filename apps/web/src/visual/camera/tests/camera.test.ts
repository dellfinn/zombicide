import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_CAMERA_CONFIG,
  SAFE_MAX_POLAR_ANGLE,
  SAFE_MIN_POLAR_ANGLE,
  clampCameraPose,
  computeCameraLimits,
  computeFitBoardPose,
  computeProjectedExtent,
  createBoardBoundsFromGrid,
  quarterTurnToRadians,
  resolveCameraConfig,
  screenDeltaToWorldPan,
  sphericalToCartesian,
} from "../math.ts";
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  REFERENCE_TILE_SIZE,
  type BoardBounds,
  type CameraPose,
  type ViewportSize,
} from "../types.ts";

const DESKTOP_VIEWPORT: ViewportSize = { width: 1280, height: 720 };
const MOBILE_VIEWPORT: ViewportSize = { width: 390, height: 844 };

describe("Shared 3D Contract & Coordinate Helpers", () => {
  it("preserves shared 3D contract constants and quarter-turn conversion", () => {
    assert.equal(REFERENCE_TILE_SIZE, 5);
    assert.ok(DEFAULT_TILE_SIZE > 0);
    assert.equal(DEFAULT_TILE_THICKNESS, 0.16);
    assert.equal(quarterTurnToRadians(0), 0);
    assert.ok(Math.abs(quarterTurnToRadians(90) + Math.PI / 2) < 1e-12);
    assert.ok(Math.abs(quarterTurnToRadians(180) + Math.PI) < 1e-12);
    assert.ok(Math.abs(quarterTurnToRadians(270) + (3 * Math.PI) / 2) < 1e-12);
  });

  it("builds BoardBounds from tile grids centered on (0, 0, 0)", () => {
    const map1x2 = createBoardBoundsFromGrid(1, 2);
    const map2x2 = createBoardBoundsFromGrid(2, 2);
    const map3x3 = createBoardBoundsFromGrid(3, 3);

    assert.deepEqual(map1x2, {
      width: DEFAULT_TILE_SIZE,
      depth: DEFAULT_TILE_SIZE * 2,
      center: [0, 0, 0],
    });
    assert.deepEqual(map2x2, {
      width: DEFAULT_TILE_SIZE * 2,
      depth: DEFAULT_TILE_SIZE * 2,
      center: [0, 0, 0],
    });
    assert.deepEqual(map3x3, {
      width: DEFAULT_TILE_SIZE * 3,
      depth: DEFAULT_TILE_SIZE * 3,
      center: [0, 0, 0],
    });
  });

  it("keeps camera strictly above the Y = 0 board plane for all valid polar angles", () => {
    const config = resolveCameraConfig();
    for (const polar of [config.minPolarAngle, config.defaultPolarAngle, config.maxPolarAngle]) {
      const pos = sphericalToCartesian([0, 0, 0], config.defaultDistance, polar, 0.4);
      assert.ok(pos[1] > 0, `Expected camera Y > 0 for polar=${polar}, got ${pos[1]}`);
    }
  });

  it("maps screen drag deltas to opposite XZ world pan deltas across azimuth angles", () => {
    const [dx0, dz0] = screenDeltaToWorldPan(100, 50, 50, 0, 0);
    assert.ok(Math.abs(dx0 - -2) < 1e-9);
    assert.ok(Math.abs(dz0 - -1) < 1e-9);

    const [dx90, dz90] = screenDeltaToWorldPan(100, 50, 50, 0, Math.PI / 2);
    assert.ok(Math.abs(dx90 - -1) < 1e-9);
    assert.ok(Math.abs(dz90 - 2) < 1e-9);
  });
});

describe("fitBoard across 1x2, 2x2, 3x3 maps and desktop/mobile viewports", () => {
  const map1x2 = createBoardBoundsFromGrid(1, 2);
  const map2x2 = createBoardBoundsFromGrid(2, 2);
  const map3x3 = createBoardBoundsFromGrid(3, 3);

  it("scales zoom inversely with board size on desktop", () => {
    const fit1x2 = computeFitBoardPose(map1x2, DESKTOP_VIEWPORT);
    const fit2x2 = computeFitBoardPose(map2x2, DESKTOP_VIEWPORT);
    const fit3x3 = computeFitBoardPose(map3x3, DESKTOP_VIEWPORT);

    assert.ok(fit1x2.zoom > fit2x2.zoom, "1x2 map should zoom in closer than 2x2");
    assert.ok(fit2x2.zoom > fit3x3.zoom, "2x2 map should zoom in closer than 3x3");

    assert.deepEqual(fit1x2.target, [0, 0, 0]);
    assert.deepEqual(fit2x2.target, [0, 0, 0]);
    assert.deepEqual(fit3x3.target, [0, 0, 0]);
  });

  it("fits the entire projected board inside both desktop and mobile viewports", () => {
    for (const bounds of [map1x2, map2x2, map3x3]) {
      for (const viewport of [DESKTOP_VIEWPORT, MOBILE_VIEWPORT]) {
        const pose = computeFitBoardPose(bounds, viewport);
        const { projectedWidth, projectedHeight } = computeProjectedExtent(
          bounds.width,
          bounds.depth,
          pose.polarAngle,
          pose.azimuthAngle,
        );
        const visibleWorldW = viewport.width / pose.zoom;
        const visibleWorldH = viewport.height / pose.zoom;

        assert.ok(
          visibleWorldW >= projectedWidth,
          `Board width (${projectedWidth}) must fit inside visible world width (${visibleWorldW})`,
        );
        assert.ok(
          visibleWorldH >= projectedHeight,
          `Board height (${projectedHeight}) must fit inside visible world height (${visibleWorldH})`,
        );
      }
    }
  });

  it("adapts to narrow mobile viewports with lower zoom than desktop for the same 3x3 map", () => {
    const desktopPose = computeFitBoardPose(map3x3, DESKTOP_VIEWPORT);
    const mobilePose = computeFitBoardPose(map3x3, MOBILE_VIEWPORT);

    assert.ok(
      mobilePose.zoom < desktopPose.zoom,
      "Mobile viewport width should constrain 3x3 fit zoom below desktop",
    );
  });

  it("preserves user rotation angles unless resetAngles is explicitly true", () => {
    const customAngles = { polarAngle: 0.9, azimuthAngle: 1.2 };
    const preserved = computeFitBoardPose(map2x2, DESKTOP_VIEWPORT, undefined, customAngles, {
      resetAngles: false,
    });
    const reset = computeFitBoardPose(map2x2, DESKTOP_VIEWPORT, undefined, customAngles, {
      resetAngles: true,
    });

    assert.equal(preserved.polarAngle, 0.9);
    assert.equal(preserved.azimuthAngle, 1.2);
    assert.equal(reset.polarAngle, DEFAULT_CAMERA_CONFIG.defaultPolarAngle);
    assert.equal(reset.azimuthAngle, DEFAULT_CAMERA_CONFIG.defaultAzimuthAngle);
  });
});

describe("Clamping of zoom, polar angle, and pan limits within BoardBounds", () => {
  const bounds: BoardBounds = { width: 15, depth: 10, center: [2, 0, -1] };
  const limits = computeCameraLimits(bounds, DESKTOP_VIEWPORT);

  it("clamps zoom strictly between minZoom and maxZoom", () => {
    const base: CameraPose = {
      target: [2, 0, -1],
      zoom: 1,
      polarAngle: 0.6,
      azimuthAngle: 0,
      distance: 32,
    };
    const tooZoomedOut = clampCameraPose({ ...base, zoom: 0.001 }, limits);
    const tooZoomedIn = clampCameraPose({ ...base, zoom: 9999 }, limits);

    assert.equal(tooZoomedOut.zoom, limits.minZoom);
    assert.equal(tooZoomedIn.zoom, limits.maxZoom);
    assert.ok(limits.minZoom > 0 && limits.maxZoom > limits.minZoom);
  });

  it("clamps polar angle so the camera never inverts or passes through Y = 0", () => {
    const safeConfig = resolveCameraConfig({
      minPolarAngle: -1,
      maxPolarAngle: Math.PI,
    });
    assert.ok(safeConfig.minPolarAngle >= SAFE_MIN_POLAR_ANGLE);
    assert.ok(safeConfig.maxPolarAngle <= SAFE_MAX_POLAR_ANGLE);

    const base: CameraPose = {
      target: [2, 0, -1],
      zoom: limits.minZoom,
      polarAngle: 0.6,
      azimuthAngle: 0,
      distance: 32,
    };
    const invertedAttempt = clampCameraPose({ ...base, polarAngle: -0.5 }, limits);
    const underBoardAttempt = clampCameraPose({ ...base, polarAngle: Math.PI / 2 + 0.3 }, limits);

    assert.equal(invertedAttempt.polarAngle, limits.minPolarAngle);
    assert.equal(underBoardAttempt.polarAngle, limits.maxPolarAngle);
    assert.ok(underBoardAttempt.polarAngle < Math.PI / 2);
  });

  it("clamps pan target strictly inside BoardBounds on XZ and locks target Y to 0", () => {
    const outOfBounds: CameraPose = {
      target: [999, 12, -999],
      zoom: (limits.minZoom + limits.maxZoom) / 2,
      polarAngle: 0.6,
      azimuthAngle: 0,
      distance: 32,
    };
    const clamped = clampCameraPose(outOfBounds, limits);

    assert.equal(clamped.target[0], bounds.center[0] + bounds.width / 2);
    assert.equal(clamped.target[1], 0);
    assert.equal(clamped.target[2], bounds.center[2] - bounds.depth / 2);
  });
});
