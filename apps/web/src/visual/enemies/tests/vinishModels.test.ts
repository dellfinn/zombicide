import assert from "node:assert/strict";
import test from "node:test";
import { getVinishPreset, projectVinishMovement } from "../vinishModels.ts";

test("preserves original asset mapping and archetype-specific movement", () => {
  const walk = getVinishPreset("walker")!,
    run = getVinishPreset("runner")!,
    heavy = getVinishPreset("fatty")!;
  assert.deepEqual(
    [walk.filename, run.filename, heavy.filename],
    ["zombie-woman.glb", "zombie-runner.glb", "zombie-bloated.glb"],
  );
  assert.deepEqual([walk.motion.name, run.motion.name, heavy.motion.name], ["Walk", "Run", "Walk"]);
  assert.ok(run.seconds < walk.seconds && walk.seconds < heavy.seconds);
  assert.ok(heavy.motion.rate < walk.motion.rate);
  assert.equal(getVinishPreset("abomination"), undefined);
  assert.equal(getVinishPreset("constructor"), undefined);
});
test("motion is presentation only and tracks world-space zone direction", () => {
  const p = getVinishPreset("runner")!;
  assert.equal(projectVinishMovement(p, [0, 0, 0], [0, 0, 0], 1), undefined);
  const view = projectVinishMovement(p, [0, 0, 0], [4, 0, 0], 7)!;
  assert.equal(view.facingRadians, Math.PI / 2);
  assert.equal(view.transition.eventKey, 7);
  assert.deepEqual(view.transition.fromPosition, [0, 0, 0]);
});
