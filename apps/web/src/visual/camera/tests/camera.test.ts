import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { fitBoard, focusEntity, focusZone, resetCamera } from '../commands.ts'
import {
  computePinchState,
  createDragGestureTracker,
  isTypingElement,
  shouldIgnoreDomEvent,
} from '../gestures.ts'
import {
  DEFAULT_CAMERA_CONFIG,
  SAFE_MAX_POLAR_ANGLE,
  SAFE_MIN_POLAR_ANGLE,
  clampCameraPose,
  computeCameraLimits,
  computeFitBoardPose,
  computeFocusEntityPose,
  computeFocusZonePose,
  computeProjectedExtent,
  computeResetCameraPose,
  createBoardBoundsFromGrid,
  interpolateCameraPose,
  normalizeAngleDelta,
  quarterTurnToRadians,
  resolveCameraConfig,
  screenDeltaToWorldPan,
  sphericalToCartesian,
} from '../math.ts'
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  REFERENCE_TILE_SIZE,
  type BoardBounds,
  type BoardCameraHandle,
  type CameraPose,
  type ViewportSize,
  type ZoneWorldBounds,
} from '../types.ts'

const DESKTOP_VIEWPORT: ViewportSize = { width: 1280, height: 720 }
const MOBILE_VIEWPORT: ViewportSize = { width: 390, height: 844 }

describe('Shared 3D Contract & Coordinate Helpers', () => {
  it('preserves shared 3D contract constants and quarter-turn conversion', () => {
    assert.equal(REFERENCE_TILE_SIZE, 5)
    assert.ok(DEFAULT_TILE_SIZE > 0)
    assert.equal(DEFAULT_TILE_THICKNESS, 0.16)
    assert.equal(quarterTurnToRadians(0), 0)
    assert.ok(Math.abs(quarterTurnToRadians(90) + Math.PI / 2) < 1e-12)
    assert.ok(Math.abs(quarterTurnToRadians(180) + Math.PI) < 1e-12)
    assert.ok(Math.abs(quarterTurnToRadians(270) + (3 * Math.PI) / 2) < 1e-12)
  })

  it('builds BoardBounds from tile grids centered on (0, 0, 0)', () => {
    const map1x2 = createBoardBoundsFromGrid(1, 2)
    const map2x2 = createBoardBoundsFromGrid(2, 2)
    const map3x3 = createBoardBoundsFromGrid(3, 3)

    assert.deepEqual(map1x2, { width: DEFAULT_TILE_SIZE, depth: DEFAULT_TILE_SIZE * 2, center: [0, 0, 0] })
    assert.deepEqual(map2x2, { width: DEFAULT_TILE_SIZE * 2, depth: DEFAULT_TILE_SIZE * 2, center: [0, 0, 0] })
    assert.deepEqual(map3x3, { width: DEFAULT_TILE_SIZE * 3, depth: DEFAULT_TILE_SIZE * 3, center: [0, 0, 0] })
  })

  it('keeps camera strictly above the Y = 0 board plane for all valid polar angles', () => {
    const config = resolveCameraConfig()
    for (const polar of [
      config.minPolarAngle,
      config.defaultPolarAngle,
      config.maxPolarAngle,
    ]) {
      const pos = sphericalToCartesian([0, 0, 0], config.defaultDistance, polar, 0.4)
      assert.ok(pos[1] > 0, `Expected camera Y > 0 for polar=${polar}, got ${pos[1]}`)
    }
  })

  it('maps screen drag deltas to opposite XZ world pan deltas across azimuth angles', () => {
    const [dx0, dz0] = screenDeltaToWorldPan(100, 50, 50, 0, 0)
    assert.ok(Math.abs(dx0 - -2) < 1e-9)
    assert.ok(Math.abs(dz0 - -1) < 1e-9)

    const [dx90, dz90] = screenDeltaToWorldPan(100, 50, 50, 0, Math.PI / 2)
    assert.ok(Math.abs(dx90 - -1) < 1e-9)
    assert.ok(Math.abs(dz90 - 2) < 1e-9)
  })
})

describe('fitBoard across 1x2, 2x2, 3x3 maps and desktop/mobile viewports', () => {
  const map1x2 = createBoardBoundsFromGrid(1, 2)
  const map2x2 = createBoardBoundsFromGrid(2, 2)
  const map3x3 = createBoardBoundsFromGrid(3, 3)

  it('scales zoom inversely with board size on desktop', () => {
    const fit1x2 = computeFitBoardPose(map1x2, DESKTOP_VIEWPORT)
    const fit2x2 = computeFitBoardPose(map2x2, DESKTOP_VIEWPORT)
    const fit3x3 = computeFitBoardPose(map3x3, DESKTOP_VIEWPORT)

    assert.ok(fit1x2.zoom > fit2x2.zoom, '1x2 map should zoom in closer than 2x2')
    assert.ok(fit2x2.zoom > fit3x3.zoom, '2x2 map should zoom in closer than 3x3')

    assert.deepEqual(fit1x2.target, [0, 0, 0])
    assert.deepEqual(fit2x2.target, [0, 0, 0])
    assert.deepEqual(fit3x3.target, [0, 0, 0])
  })

  it('fits the entire projected board inside both desktop and mobile viewports', () => {
    for (const bounds of [map1x2, map2x2, map3x3]) {
      for (const viewport of [DESKTOP_VIEWPORT, MOBILE_VIEWPORT]) {
        const pose = computeFitBoardPose(bounds, viewport)
        const { projectedWidth, projectedHeight } = computeProjectedExtent(
          bounds.width,
          bounds.depth,
          pose.polarAngle,
          pose.azimuthAngle,
        )
        const visibleWorldW = viewport.width / pose.zoom
        const visibleWorldH = viewport.height / pose.zoom

        assert.ok(
          visibleWorldW >= projectedWidth,
          `Board width (${projectedWidth}) must fit inside visible world width (${visibleWorldW})`,
        )
        assert.ok(
          visibleWorldH >= projectedHeight,
          `Board height (${projectedHeight}) must fit inside visible world height (${visibleWorldH})`,
        )
      }
    }
  })

  it('adapts to narrow mobile viewports with lower zoom than desktop for the same 3x3 map', () => {
    const desktopPose = computeFitBoardPose(map3x3, DESKTOP_VIEWPORT)
    const mobilePose = computeFitBoardPose(map3x3, MOBILE_VIEWPORT)

    assert.ok(
      mobilePose.zoom < desktopPose.zoom,
      'Mobile viewport width should constrain 3x3 fit zoom below desktop',
    )
  })

  it('preserves user rotation angles unless resetAngles is explicitly true', () => {
    const customAngles = { polarAngle: 0.9, azimuthAngle: 1.2 }
    const preserved = computeFitBoardPose(
      map2x2,
      DESKTOP_VIEWPORT,
      undefined,
      customAngles,
      { resetAngles: false },
    )
    const reset = computeFitBoardPose(
      map2x2,
      DESKTOP_VIEWPORT,
      undefined,
      customAngles,
      { resetAngles: true },
    )

    assert.equal(preserved.polarAngle, 0.9)
    assert.equal(preserved.azimuthAngle, 1.2)
    assert.equal(reset.polarAngle, DEFAULT_CAMERA_CONFIG.defaultPolarAngle)
    assert.equal(reset.azimuthAngle, DEFAULT_CAMERA_CONFIG.defaultAzimuthAngle)
  })
})

describe('Clamping of zoom, polar angle, and pan limits within BoardBounds', () => {
  const bounds: BoardBounds = { width: 15, depth: 10, center: [2, 0, -1] }
  const limits = computeCameraLimits(bounds, DESKTOP_VIEWPORT)

  it('clamps zoom strictly between minZoom and maxZoom', () => {
    const base: CameraPose = {
      target: [2, 0, -1],
      zoom: 1,
      polarAngle: 0.6,
      azimuthAngle: 0,
      distance: 32,
    }
    const tooZoomedOut = clampCameraPose({ ...base, zoom: 0.001 }, limits)
    const tooZoomedIn = clampCameraPose({ ...base, zoom: 9999 }, limits)

    assert.equal(tooZoomedOut.zoom, limits.minZoom)
    assert.equal(tooZoomedIn.zoom, limits.maxZoom)
    assert.ok(limits.minZoom > 0 && limits.maxZoom > limits.minZoom)
  })

  it('clamps polar angle so the camera never inverts or passes through Y = 0', () => {
    const safeConfig = resolveCameraConfig({
      minPolarAngle: -1,
      maxPolarAngle: Math.PI,
    })
    assert.ok(safeConfig.minPolarAngle >= SAFE_MIN_POLAR_ANGLE)
    assert.ok(safeConfig.maxPolarAngle <= SAFE_MAX_POLAR_ANGLE)

    const base: CameraPose = {
      target: [2, 0, -1],
      zoom: limits.minZoom,
      polarAngle: 0.6,
      azimuthAngle: 0,
      distance: 32,
    }
    const invertedAttempt = clampCameraPose({ ...base, polarAngle: -0.5 }, limits)
    const underBoardAttempt = clampCameraPose(
      { ...base, polarAngle: Math.PI / 2 + 0.3 },
      limits,
    )

    assert.equal(invertedAttempt.polarAngle, limits.minPolarAngle)
    assert.equal(underBoardAttempt.polarAngle, limits.maxPolarAngle)
    assert.ok(underBoardAttempt.polarAngle < Math.PI / 2)
  })

  it('clamps pan target strictly inside BoardBounds on XZ and locks target Y to 0', () => {
    const outOfBounds: CameraPose = {
      target: [999, 12, -999],
      zoom: (limits.minZoom + limits.maxZoom) / 2,
      polarAngle: 0.6,
      azimuthAngle: 0,
      distance: 32,
    }
    const clamped = clampCameraPose(outOfBounds, limits)

    assert.equal(clamped.target[0], bounds.center[0] + bounds.width / 2)
    assert.equal(clamped.target[1], 0)
    assert.equal(clamped.target[2], bounds.center[2] - bounds.depth / 2)
  })
})

describe('Click vs. Drag classification & HTML Overlay Isolation', () => {
  it('treats small pointer jitter below threshold as a click', () => {
    const tracker = createDragGestureTracker({ thresholdPx: 6, cooldownMs: 100 })
    tracker.pointerDown(100, 100, 1, 1000)
    assert.equal(tracker.pointerMove(103, 104, 1), false) // 5px < 6px
    assert.equal(tracker.isDragging(), false)
    assert.equal(tracker.pointerUp(1, 1050), false)
    assert.equal(tracker.wasDragGesture(1055), false)
    assert.equal(tracker.shouldSuppressClick(1055), false)
  })

  it('classifies camera drag as drag even if pointer returns to the start pixel', () => {
    const tracker = createDragGestureTracker({ thresholdPx: 6, cooldownMs: 120 })
    tracker.pointerDown(200, 200, 1, 1000)
    assert.equal(tracker.pointerMove(225, 200, 1), true) // 25px >= 6px
    assert.equal(tracker.isDragging(), true)
    // User drags back to starting coordinates before releasing
    assert.equal(tracker.pointerMove(200, 200, 1), true)
    assert.equal(tracker.pointerUp(1, 1100), true)

    // Immediately after release, click MUST be suppressed
    assert.equal(tracker.wasDragGesture(1120), true)
    assert.equal(tracker.shouldSuppressClick(1120), true)

    // After cooldown expires, subsequent clicks are allowed
    assert.equal(tracker.wasDragGesture(1300), false)
    assert.equal(tracker.shouldSuppressClick(1300), false)
  })

  it('computes pinch centroid and distance for two-finger touch gestures', () => {
    const pinch = computePinchState(
      { id: 1, x: 100, y: 200 },
      { id: 2, x: 160, y: 280 },
    )
    assert.equal(pinch.centerX, 130)
    assert.equal(pinch.centerY, 240)
    assert.equal(pinch.distance, 100)
  })

  it('ignores events originating outside canvas or on interactive HTML HUD elements', () => {
    const canvas = { tagName: 'CANVAS', closest: () => null }
    const hudButton = { tagName: 'BUTTON', closest: () => ({}) }
    const textInput = { tagName: 'INPUT' }
    const editableDiv = { tagName: 'DIV', isContentEditable: true }

    assert.equal(shouldIgnoreDomEvent(canvas, canvas), false)
    assert.equal(shouldIgnoreDomEvent(hudButton, canvas), true)
    assert.equal(shouldIgnoreDomEvent(null, canvas), true)

    assert.equal(isTypingElement(textInput), true)
    assert.equal(isTypingElement(editableDiv), true)
    assert.equal(isTypingElement(canvas), false)
  })
})

describe('focusEntity, focusZone, resetCamera targets & interpolation', () => {
  const boardBounds = createBoardBoundsFromGrid(3, 3)
  const initialPose = computeResetCameraPose(boardBounds, DESKTOP_VIEWPORT)

  it('focusEntity targets clamped entity XZ position and zooms in smoothly', () => {
    const focused = computeFocusEntityPose(
      [4.5, 0.8, -3.2],
      initialPose,
      boardBounds,
      DESKTOP_VIEWPORT,
    )
    assert.deepEqual(focused.target, [4.5, 0, -3.2])
    assert.ok(focused.zoom > initialPose.zoom)

    // Clamps entity outside board bounds to board edge
    const clampedEntity = computeFocusEntityPose(
      [50, 0, -50],
      initialPose,
      boardBounds,
      DESKTOP_VIEWPORT,
    )
    assert.deepEqual(clampedEntity.target, [boardBounds.width / 2, 0, -boardBounds.depth / 2])
  })

  it('focusZone frames both rectangular bounds and polygon bounds', () => {
    const rectZone: ZoneWorldBounds = {
      zoneId: 'z-1',
      tileId: 't-1',
      center: [-5, 0, 5],
      width: 5,
      depth: 5,
    }
    const rectPose = computeFocusZonePose(
      rectZone,
      initialPose,
      boardBounds,
      DESKTOP_VIEWPORT,
    )
    assert.deepEqual(rectPose.target, [-5, 0, 5])
    assert.ok(rectPose.zoom > initialPose.zoom)

    const polyZone: ZoneWorldBounds = {
      zoneId: 'z-poly',
      tileId: 't-2',
      center: [0, 0, 0],
      width: 5,
      depth: 5,
      polygon: [
        [1, 0, 1],
        [5, 0, 1],
        [5, 0, 3],
        [1, 0, 3],
      ],
    }
    const polyPose = computeFocusZonePose(
      polyZone,
      initialPose,
      boardBounds,
      DESKTOP_VIEWPORT,
    )
    assert.deepEqual(polyPose.target, [3, 0, 2])
  })

  it('resetCamera restores default centered pose and angles', () => {
    const resetPose = computeResetCameraPose(boardBounds, DESKTOP_VIEWPORT)
    assert.deepEqual(resetPose.target, [0, 0, 0])
    assert.equal(resetPose.polarAngle, DEFAULT_CAMERA_CONFIG.defaultPolarAngle)
    assert.equal(resetPose.azimuthAngle, DEFAULT_CAMERA_CONFIG.defaultAzimuthAngle)
  })

  it('interpolates poses smoothly along the shortest azimuth arc', () => {
    const from: CameraPose = {
      target: [-5, 0, 0],
      zoom: 40,
      polarAngle: 0.4,
      azimuthAngle: Math.PI - 0.1,
      distance: 32,
    }
    const to: CameraPose = {
      target: [5, 0, 0],
      zoom: 80,
      polarAngle: 0.8,
      azimuthAngle: -Math.PI + 0.1,
      distance: 32,
    }

    const delta = normalizeAngleDelta(from.azimuthAngle, to.azimuthAngle)
    assert.ok(Math.abs(delta - 0.2) < 1e-9, 'Should wrap via shortest 0.2 rad arc')

    const midLinear = interpolateCameraPose(from, to, 0.5, 'linear')
    assert.ok(Math.abs(midLinear.target[0] - 0) < 1e-9)
    assert.ok(Math.abs(midLinear.zoom - 60) < 1e-9)
    assert.ok(Math.abs(midLinear.polarAngle - 0.6) < 1e-9)
    assert.ok(Math.abs(midLinear.azimuthAngle - Math.PI) < 1e-9)

    const endPose = interpolateCameraPose(from, to, 1, 'easeOutCubic')
    assert.ok(Math.abs(endPose.target[0] - 5) < 1e-9)
    assert.ok(Math.abs(endPose.zoom - 80) < 1e-9)
  })

  it('delegates standalone command helpers without global mutable state', () => {
    const calls: string[] = []
    const stubHandle: BoardCameraHandle = {
      focusEntity(pos) {
        calls.push(`focusEntity:${pos.join(',')}`)
      },
      focusZone(zone) {
        calls.push(`focusZone:${zone.zoneId}`)
      },
      resetCamera() {
        calls.push('resetCamera')
      },
      fitBoard(bounds) {
        calls.push(`fitBoard:${bounds ? bounds.width : 'default'}`)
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
    }

    focusEntity(stubHandle, [1, 0, 2])
    focusZone(stubHandle, {
      zoneId: 'z-9',
      tileId: 't-9',
      center: [0, 0, 0],
      width: 5,
      depth: 5,
    })
    resetCamera(stubHandle)
    fitBoard(stubHandle, boardBounds)

    assert.deepEqual(calls, [
      'focusEntity:1,0,2',
      'focusZone:z-9',
      'resetCamera',
      `fitBoard:${boardBounds.width}`,
    ])
  })

  it('keeps CameraController registration effect decoupled from mutable context state so transitions are never self-cancelled', async () => {
    const fsModuleName = 'node:fs/promises'
    const fs = (await import(/* @vite-ignore */ fsModuleName)) as {
      readFile: (path: URL, encoding: string) => Promise<string>
    }
    const source = await fs.readFile(new URL('../CameraController.tsx', import.meta.url), 'utf8')
    // Regression guard: depending on `context` in the registerController effect causes
    // notifyAnimatingState(true) / notifyPoseChange() to trigger cleanup -> cancelTransition()
    // on frame 0 before any camera animation can run.
    assert.equal(
      /\},\s*\[\s*context\s*,\s*controllerRef\s*,\s*handle\s*\]\)/.test(source),
      false,
      'CameraController registration useEffect must depend on registerController, not the mutable context object',
    )
    assert.match(
      source,
      /\},\s*\[\s*registerController\s*,\s*controllerRef\s*,\s*handle\s*\]\)/,
      'CameraController registration useEffect must depend on [registerController, controllerRef, handle]',
    )
  })
})
