import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeShakeOffset } from "../../camera/types.ts";
import { boardEvents, diffMatchBoardEvents, resolveCombatVfxPreset } from "../boardEvents.ts";

describe("computeShakeOffset", () => {
  it("retorna [0, 0, 0] quando elapsedMs >= durationMs ou parâmetros inválidos/zerados", () => {
    assert.deepEqual(computeShakeOffset(180, 180, 0.08), [0, 0, 0]);
    assert.deepEqual(computeShakeOffset(250, 180, 0.08), [0, 0, 0]);
    assert.deepEqual(computeShakeOffset(50, 180, 0), [0, 0, 0]);
    assert.deepEqual(computeShakeOffset(50, 180, -0.1), [0, 0, 0]);
    assert.deepEqual(computeShakeOffset(50, 0, 0.08), [0, 0, 0]);
    assert.deepEqual(computeShakeOffset(-10, 180, 0.08), [0, 0, 0]);
    assert.deepEqual(computeShakeOffset(Number.NaN, 180, 0.08), [0, 0, 0]);
  });

  it("é 100% determinístico para os mesmos parâmetros (sem Math.random)", () => {
    const first = computeShakeOffset(42, 180, 0.12);
    const second = computeShakeOffset(42, 180, 0.12);
    assert.deepEqual(first, second);
    assert.ok(Math.hypot(...first) > 0);
  });

  it("decai monotonicamente em magnitude quadrática (1 - t)^2 ao longo da duração", () => {
    const durationMs = 200;
    const intensity = 0.14;
    const samples = [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200];
    let prevMag = Number.POSITIVE_INFINITY;

    for (const elapsed of samples) {
      const [x, y, z] = computeShakeOffset(elapsed, durationMs, intensity);
      const mag = Math.hypot(x, y, z);
      const expected =
        elapsed >= durationMs
          ? 0
          : intensity * (1 - elapsed / durationMs) * (1 - elapsed / durationMs);

      assert.ok(
        Math.abs(mag - expected) < 1e-12,
        `magnitude esperada ${expected}, obtida ${mag} em ${elapsed}ms`,
      );
      assert.ok(
        mag < prevMag,
        `magnitude deve decair monotonicamente: ${mag} < ${prevMag} em ${elapsed}ms`,
      );
      prevMag = mag;
    }
    assert.equal(prevMag, 0);
  });
});

describe("resolveCombatVfxPreset", () => {
  it("retorna preset sombrio Path of Exile com faíscas HDR e nuvem de cinzas/sangue para kill", () => {
    const preset = resolveCombatVfxPreset("kill");
    assert.equal(preset.kind, "kill");
    assert.equal(preset.shake.intensity, 0.08);
    assert.equal(preset.shake.durationMs, 180);
    assert.equal(preset.sparks.additive, true);
    assert.ok(
      Math.max(...preset.sparks.colorStart) > 1.0,
      "faíscas de kill devem ter intensidade HDR > 1.0 para reagir ao Bloom",
    );
    assert.equal(preset.cloud.additive, false);
    assert.ok(preset.cloud.lifeMax <= 1.0, "nuvem de sangue/cinzas deve dissipar em ~0.9s");
    assert.ok(preset.sparks.count > 0 && preset.cloud.count > 0);
  });

  it("retorna preset espiral de portal com shake médio para wave", () => {
    const preset = resolveCombatVfxPreset("wave");
    assert.equal(preset.kind, "wave");
    assert.equal(preset.shake.intensity, 0.14);
    assert.equal(preset.shake.durationMs, 260);
    assert.equal(preset.sparks.additive, true);
    assert.ok(Math.max(...preset.sparks.colorStart) > 1.0);
    assert.ok((preset.sparks.orbitSpeed ?? 0) > 0, "wave deve possuir rotação espiral no portal");
    assert.equal(preset.sparks.emitterShape, "cone");
  });

  it("retorna preset de poeira de pedra não-aditiva e shake leve para door", () => {
    const preset = resolveCombatVfxPreset("door");
    assert.equal(preset.kind, "door");
    assert.equal(preset.shake.intensity, 0.08);
    assert.equal(preset.shake.durationMs, 180);
    assert.equal(preset.cloud.additive, false);
    assert.ok(
      preset.cloud.count >= preset.sparks.count,
      "abertura de porta deve priorizar nuvem de poeira",
    );
  });

  it("retorna preset de impacto tático mais curto para hit não-letal", () => {
    const preset = resolveCombatVfxPreset("hit");
    assert.equal(preset.kind, "hit");
    assert.ok(preset.shake.intensity > 0 && preset.shake.intensity <= 0.08);
    assert.equal(preset.sparks.additive, true);
    assert.ok(preset.durationSec < resolveCombatVfxPreset("kill").durationSec);
  });
});

type DiffState = NonNullable<Parameters<typeof diffMatchBoardEvents>[0]>;

function isDiffState(value: unknown): value is DiffState {
  return typeof value === "object" && value !== null && "matchId" in value;
}

describe("boardEvents e diffMatchBoardEvents", () => {
  it("emite evento de porta aberta e hit com dano sem quebrar contratos de xp/wave", () => {
    assert.deepEqual(
      boardEvents({
        ok: true,
        doorAttempt: { doorId: "door-1", opened: true },
      }),
      [{ kind: "door", doorId: "door-1" }],
    );
    assert.deepEqual(
      boardEvents({
        ok: true,
        doorAttempt: { doorId: "door-1", opened: false },
      }),
      [],
    );
    assert.deepEqual(
      boardEvents({
        ok: true,
        combat: {
          enemyDefeated: false,
          targetEnemyId: "fatty-1",
          xpGained: 0,
          totalDamage: 1,
        },
      }),
      [{ kind: "hit", enemy: "fatty-1", damage: 1 }],
    );
  });

  it("detecta abertura de porta, abate, dano e spawn na diferença entre estados", () => {
    const beforeRaw: unknown = {
      matchId: "m1",
      scenarioId: "scenario-0-tutorial",
      navigation: {
        graph: {
          doors: {
            d1: { id: "d1", state: "closed" },
            d2: { id: "d2", state: "open" },
          },
        },
      },
      enemyDefinitions: {
        walker: { rewardXp: 1 },
        abomination: { rewardXp: 5 },
      },
      enemies: [
        { id: "w1", typeId: "walker", zoneId: "z1", health: 1 },
        { id: "a1", typeId: "abomination", zoneId: "z2", health: 3 },
      ],
    };

    const afterRaw: unknown = {
      matchId: "m1",
      scenarioId: "scenario-0-tutorial",
      navigation: {
        graph: {
          doors: {
            d1: { id: "d1", state: "open" },
            d2: { id: "d2", state: "open" },
          },
        },
      },
      enemyDefinitions: {
        walker: { rewardXp: 1 },
        abomination: { rewardXp: 5 },
      },
      enemies: [
        { id: "a1", typeId: "abomination", zoneId: "z2", health: 2 },
        { id: "r1", typeId: "runner", zoneId: "z3", health: 1 },
      ],
    };

    assert.ok(isDiffState(beforeRaw) && isDiffState(afterRaw));
    assert.deepEqual(diffMatchBoardEvents(beforeRaw, afterRaw), [
      { kind: "door", doorId: "d1" },
      { kind: "xp", enemy: "w1", amount: 1 },
      { kind: "hit", enemy: "a1", damage: 1 },
      { kind: "wave", zones: ["z3"] },
    ]);
  });
});
