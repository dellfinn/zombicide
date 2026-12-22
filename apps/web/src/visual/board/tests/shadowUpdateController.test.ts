import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_SHADOW_UPDATE_POLICY,
  attachShadowMapController,
  createShadowUpdateState,
  evaluateShadowUpdate,
  requestShadowMapRefresh,
  type ShadowMapTarget,
} from "../shadowUpdateController.ts";

function createFakeShadowMap(): ShadowMapTarget {
  return {
    autoUpdate: true,
    needsUpdate: false,
    type: 0,
  };
}

describe("shadowUpdateController — on-demand shadow map policy", () => {
  it("fires immediately on the first frame, throttles during warmup (10 Hz) and steady-state (15 Hz)", () => {
    const state = createShadowUpdateState();

    // First frame always updates immediately
    assert.equal(evaluateShadowUpdate(state, 0.008), true);
    assert.equal(state.updateCount, 1);

    // During warmup (<= 2.0 s), cadence is 10 Hz (0.1 s interval)
    const dt120 = 1 / 120;
    let warmupUpdates = 0;
    for (let i = 0; i < 120; i += 1) {
      if (evaluateShadowUpdate(state, dt120)) {
        warmupUpdates += 1;
      }
    }
    // 1 second at 10 Hz => ~10 updates instead of 120
    assert.ok(
      warmupUpdates >= 9 && warmupUpdates <= 11,
      `expected ~10 warmup shadow updates in 1s, got ${warmupUpdates}`,
    );

    // Advance past warmup (2.0 s) into steady-state
    for (let i = 0; i < 130; i += 1) {
      evaluateShadowUpdate(state, dt120);
    }
    assert.ok(state.elapsedSec > DEFAULT_SHADOW_UPDATE_POLICY.warmupDurationSec);

    // In steady-state (> 2.0 s), cadence is 15 Hz (~0.0667 s interval)
    let steadyUpdates = 0;
    for (let i = 0; i < 120; i += 1) {
      if (evaluateShadowUpdate(state, dt120)) {
        steadyUpdates += 1;
      }
    }
    assert.ok(
      steadyUpdates >= 14 && steadyUpdates <= 16,
      `expected ~15 steady-state shadow updates in 1s, got ${steadyUpdates}`,
    );
  });

  it("sets autoUpdate = false on mount, triggers immediate refresh, and restores autoUpdate = true on dispose", () => {
    const shadowMap = createFakeShadowMap();
    let invalidateCalls = 0;

    const controller = attachShadowMapController(shadowMap, {
      shadowMapType: 2,
      onRefresh: () => {
        invalidateCalls += 1;
      },
    });

    assert.equal(shadowMap.type, 2);
    assert.equal(shadowMap.autoUpdate, false);
    assert.equal(shadowMap.needsUpdate, true);
    assert.equal(controller.getState().updateCount, 1);

    // Simulate renderer consuming needsUpdate
    shadowMap.needsUpdate = false;

    // Tiny delta within throttle window should NOT trigger a shadow pass
    assert.equal(controller.step(1 / 120), false);
    assert.equal(shadowMap.needsUpdate, false);

    // Global requestShadowMapRefresh() triggers immediate update + onRefresh
    requestShadowMapRefresh();
    assert.equal(shadowMap.needsUpdate, true);
    assert.equal(invalidateCalls, 1);

    // Next step consumes pendingManualRefresh cleanly
    shadowMap.needsUpdate = false;
    assert.equal(controller.step(1 / 120), true);
    assert.equal(shadowMap.needsUpdate, true);

    // Dispose restores autoUpdate = true and unregisters listener
    controller.dispose();
    assert.equal(shadowMap.autoUpdate, true);

    const prevInvalidates = invalidateCalls;
    shadowMap.needsUpdate = false;
    requestShadowMapRefresh();
    assert.equal(invalidateCalls, prevInvalidates);
    assert.equal(controller.step(1.0), false);
  });

  it("ignores non-finite or negative delta values without corrupting elapsed time", () => {
    const state = createShadowUpdateState();
    assert.equal(evaluateShadowUpdate(state, 0), true);
    assert.equal(evaluateShadowUpdate(state, Number.NaN), false);
    assert.equal(evaluateShadowUpdate(state, -0.5), false);
    assert.equal(state.elapsedSec, 0);
  });
});
