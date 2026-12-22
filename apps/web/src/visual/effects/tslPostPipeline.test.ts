import assert from "node:assert/strict";
import test from "node:test";
import {
  PROCEDURAL_ENV_PANELS,
  resolveTslPostConfig,
  TSL_POST_CALIBRATION,
} from "./tslPostPipeline.ts";

test("resolveTslPostConfig: high preset enables AO, selective Bloom, Vignette and Film Grain with exact calibration", () => {
  const config = resolveTslPostConfig({
    quality: "high",
    enableAO: true,
    enableBloom: true,
    enableFilmGrain: true,
  });

  assert.equal(config.enabled, true);
  assert.equal(config.enableAO, true);
  assert.equal(config.aoResolutionScale, 0.5);
  assert.equal(config.aoRadius, 0.34);
  assert.equal(config.aoSamples, 12);
  assert.equal(config.aoScale, 1.0);
  assert.equal(config.aoDistanceFallOff, 0.9);
  assert.equal(config.aoDenoiseRadius, 4);
  assert.equal(config.aoDenoiseLumaPhi, 4);
  assert.equal(config.aoDenoiseDepthPhi, 3.5);
  assert.equal(config.aoDenoiseNormalPhi, 4);

  assert.equal(config.enableBloom, true);
  assert.equal(config.bloomThreshold, 1.15);
  assert.equal(config.bloomStrength, 0.48);
  assert.equal(config.bloomRadius, 0.52);
  assert.equal(config.bloomSmoothWidth, 0.24);

  assert.equal(config.enableVignette, true);
  assert.equal(config.vignetteOffset, 0.28);
  assert.equal(config.vignetteDarkness, 0.34);

  assert.equal(config.enableFilmGrain, true);
  assert.equal(config.filmGrainOpacity, 0.016);
});

test("resolveTslPostConfig: medium preset disables AO and Film Grain while keeping Bloom and Vignette", () => {
  const config = resolveTslPostConfig({
    quality: "medium",
    enableAO: true,
    enableBloom: true,
    enableFilmGrain: true,
  });

  assert.equal(config.enabled, true);
  assert.equal(config.enableAO, false);
  assert.equal(config.enableBloom, true);
  assert.equal(config.enableVignette, true);
  assert.equal(config.enableFilmGrain, false);
  assert.equal(config.bloomThreshold, TSL_POST_CALIBRATION.bloomThreshold);
  assert.equal(config.vignetteOffset, TSL_POST_CALIBRATION.vignetteOffset);
  assert.equal(config.vignetteDarkness, TSL_POST_CALIBRATION.vignetteDarkness);
});

test("resolveTslPostConfig: low preset bypasses post-processing completely", () => {
  const config = resolveTslPostConfig({
    quality: "low",
    enableAO: true,
    enableBloom: true,
    enableFilmGrain: true,
  });

  assert.equal(config.enabled, false);
  assert.equal(config.enableAO, false);
  assert.equal(config.enableBloom, false);
  assert.equal(config.enableVignette, false);
  assert.equal(config.enableFilmGrain, false);
});

test("resolveTslPostConfig: respects explicit flag overrides on high and medium presets", () => {
  const highNoAo = resolveTslPostConfig({
    quality: "high",
    enableAO: false,
    enableBloom: true,
    enableFilmGrain: true,
  });
  assert.equal(highNoAo.enabled, true);
  assert.equal(highNoAo.enableAO, false);
  assert.equal(highNoAo.enableBloom, true);
  assert.equal(highNoAo.enableFilmGrain, true);

  const highNoBloom = resolveTslPostConfig({
    quality: "high",
    enableAO: true,
    enableBloom: false,
    enableFilmGrain: true,
  });
  assert.equal(highNoBloom.enableAO, true);
  assert.equal(highNoBloom.enableBloom, false);
  assert.equal(highNoBloom.enableFilmGrain, true);

  const highNoGrain = resolveTslPostConfig({
    quality: "high",
    enableAO: true,
    enableBloom: true,
    enableFilmGrain: false,
  });
  assert.equal(highNoGrain.enableAO, true);
  assert.equal(highNoGrain.enableBloom, true);
  assert.equal(highNoGrain.enableFilmGrain, false);

  const mediumNoBloom = resolveTslPostConfig({
    quality: "medium",
    enableAO: true,
    enableBloom: false,
    enableFilmGrain: true,
  });
  assert.equal(mediumNoBloom.enabled, true);
  assert.equal(mediumNoBloom.enableAO, false);
  assert.equal(mediumNoBloom.enableBloom, false);
  assert.equal(mediumNoBloom.enableVignette, true);
  assert.equal(mediumNoBloom.enableFilmGrain, false);
});

test("PROCEDURAL_ENV_PANELS matches the 4 dark-fantasy Lightformer panels", () => {
  assert.equal(PROCEDURAL_ENV_PANELS.length, 4);
  assert.deepEqual(
    PROCEDURAL_ENV_PANELS.map((panel) => ({ color: panel.color, intensity: panel.intensity })),
    [
      { color: "#728eb2", intensity: 0.68 },
      { color: "#94baf0", intensity: 1.25 },
      { color: "#d9823b", intensity: 0.55 },
      { color: "#2c241e", intensity: 0.22 },
    ],
  );
});
