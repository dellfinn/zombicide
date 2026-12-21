import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyRollOutcomes,
  computeDangerTrackPercent,
  resolveDangerLevelFromXp,
} from "../uiKitHelpers.ts";

describe("UI Kit Helpers (Black Plague)", () => {
  it("resolve corretamente os 4 níveis de perigo a partir do XP (0-43+)", () => {
    assert.equal(resolveDangerLevelFromXp(0), "blue");
    assert.equal(resolveDangerLevelFromXp(6), "blue");
    assert.equal(resolveDangerLevelFromXp(7), "yellow");
    assert.equal(resolveDangerLevelFromXp(18), "yellow");
    assert.equal(resolveDangerLevelFromXp(19), "orange");
    assert.equal(resolveDangerLevelFromXp(42), "orange");
    assert.equal(resolveDangerLevelFromXp(43), "red");
    assert.equal(resolveDangerLevelFromXp(80), "red");
  });

  it("limita e calcula a porcentagem da trilha de perigo entre 0 e 100", () => {
    assert.equal(computeDangerTrackPercent(-5), 0);
    assert.equal(computeDangerTrackPercent(0), 0);
    assert.equal(computeDangerTrackPercent(43), 100);
    assert.equal(computeDangerTrackPercent(99), 100);
    assert.ok(computeDangerTrackPercent(11) > 25 && computeDangerTrackPercent(11) < 26);
  });

  it("classifica resultados de dados de ataque e armadura contra o limiar", () => {
    const outcomes = classifyRollOutcomes([5, 6, 2, 4, 1], 4);
    assert.deepEqual(
      outcomes.map((o) => o.success),
      [true, true, false, true, false],
    );
  });
});
