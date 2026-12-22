export interface ShadowMapTarget {
  autoUpdate: boolean;
  needsUpdate: boolean;
  type: number;
}

export interface ShadowUpdatePolicyConfig {
  /** Initial warmup window (seconds) to capture async GLB meshes finishing load. */
  readonly warmupDurationSec: number;
  /** Shadow refresh cadence (Hz) during the initial warmup window. */
  readonly warmupHz: number;
  /** Steady-state shadow refresh cadence (Hz) for animated entities without rendering every 120 FPS frame. */
  readonly steadyStateHz: number;
}

export const DEFAULT_SHADOW_UPDATE_POLICY: ShadowUpdatePolicyConfig = {
  warmupDurationSec: 2.0,
  warmupHz: 10,
  steadyStateHz: 15,
};

export interface ShadowUpdateState {
  elapsedSec: number;
  lastUpdateSec: number;
  hasInitialUpdate: boolean;
  pendingManualRefresh: boolean;
  updateCount: number;
}

export interface ShadowMapControllerHandle {
  step(deltaSec: number): boolean;
  requestRefresh(): void;
  getState(): Readonly<ShadowUpdateState>;
  dispose(): void;
}

export interface AttachShadowMapOptions {
  readonly config?: Partial<ShadowUpdatePolicyConfig>;
  readonly shadowMapType?: number;
  readonly onRefresh?: () => void;
}

const EPSILON_SEC = 1e-6;
const refreshListeners = new Set<() => void>();

export function createShadowUpdateState(): ShadowUpdateState {
  return {
    elapsedSec: 0,
    lastUpdateSec: 0,
    hasInitialUpdate: false,
    pendingManualRefresh: false,
    updateCount: 0,
  };
}

export function resolveShadowUpdatePolicy(
  overrides?: Partial<ShadowUpdatePolicyConfig>,
): ShadowUpdatePolicyConfig {
  return {
    warmupDurationSec:
      overrides?.warmupDurationSec ?? DEFAULT_SHADOW_UPDATE_POLICY.warmupDurationSec,
    warmupHz: overrides?.warmupHz ?? DEFAULT_SHADOW_UPDATE_POLICY.warmupHz,
    steadyStateHz: overrides?.steadyStateHz ?? DEFAULT_SHADOW_UPDATE_POLICY.steadyStateHz,
  };
}

/**
 * Pure policy evaluation for on-demand shadow map updates.
 * Returns true when the shadow map should be re-rendered on the current frame.
 */
export function evaluateShadowUpdate(
  state: ShadowUpdateState,
  deltaSec: number,
  overrides?: Partial<ShadowUpdatePolicyConfig>,
): boolean {
  const dt = Number.isFinite(deltaSec) && deltaSec > 0 ? deltaSec : 0;
  state.elapsedSec += dt;

  if (!state.hasInitialUpdate) {
    state.hasInitialUpdate = true;
    state.pendingManualRefresh = false;
    state.lastUpdateSec = state.elapsedSec;
    state.updateCount += 1;
    return true;
  }

  if (state.pendingManualRefresh) {
    state.pendingManualRefresh = false;
    state.lastUpdateSec = state.elapsedSec;
    state.updateCount += 1;
    return true;
  }

  const policy = resolveShadowUpdatePolicy(overrides);
  const hz = state.elapsedSec <= policy.warmupDurationSec ? policy.warmupHz : policy.steadyStateHz;
  if (hz <= 0) {
    return false;
  }

  const intervalSec = 1 / hz;
  if (state.elapsedSec - state.lastUpdateSec >= intervalSec - EPSILON_SEC) {
    state.lastUpdateSec = state.elapsedSec;
    state.updateCount += 1;
    return true;
  }

  return false;
}

/**
 * Triggers an immediate shadow map refresh on all active on-demand shadow controllers.
 * Useful after teleporting units, toggling doors, or completing async asset loads.
 */
export function requestShadowMapRefresh(): void {
  for (const listener of refreshListeners) {
    listener();
  }
}

/**
 * Attaches an on-demand shadow map update controller to a Three.js WebGLShadowMap.
 * Disables per-frame autoUpdate while mounted and restores autoUpdate = true on dispose.
 */
export function attachShadowMapController(
  shadowMap: ShadowMapTarget,
  options?: AttachShadowMapOptions,
): ShadowMapControllerHandle {
  const policy = resolveShadowUpdatePolicy(options?.config);
  const state = createShadowUpdateState();
  let disposed = false;

  if (options?.shadowMapType !== undefined) {
    shadowMap.type = options.shadowMapType;
  }

  shadowMap.autoUpdate = false;
  shadowMap.needsUpdate = true;
  state.hasInitialUpdate = true;
  state.updateCount = 1;

  const requestRefresh = () => {
    if (disposed) return;
    state.pendingManualRefresh = true;
    shadowMap.needsUpdate = true;
    options?.onRefresh?.();
  };

  refreshListeners.add(requestRefresh);

  return {
    step(deltaSec: number): boolean {
      if (disposed) return false;
      const shouldUpdate = evaluateShadowUpdate(state, deltaSec, policy);
      if (shouldUpdate) {
        shadowMap.needsUpdate = true;
      }
      return shouldUpdate;
    },
    requestRefresh,
    getState(): Readonly<ShadowUpdateState> {
      return state;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      refreshListeners.delete(requestRefresh);
      shadowMap.autoUpdate = true;
      shadowMap.needsUpdate = true;
    },
  };
}
