import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSoloMatch } from "../../../../../packages/engine/singleplayer/index.ts";
import {
  buildMatchTransitionPresentationItems,
  resolveTableDangerLevel,
} from "../transitionEvents.ts";

describe("transitionEvents — detecção de Nível de Perigo e Morte de Sobrevivente", () => {
  it("detecta escalada do Perigo da Mesa (Amarelo → Laranja) e skill pendente", () => {
    const solo = createSoloMatch({
      scenarioId: 1,
      characterIds: ["clovis", "nelly"],
      seed: 42,
    });
    const [firstId] = Object.keys(solo.match.characters);
    assert.ok(firstId);

    const before = {
      ...solo.match,
      characters: {
        ...solo.match.characters,
        [firstId]: {
          ...solo.match.characters[firstId],
          xp: 18,
          dangerLevel: "yellow" as const,
        },
      },
    };
    const after = {
      ...before,
      characters: {
        ...before.characters,
        [firstId]: {
          ...before.characters[firstId],
          xp: 19,
          dangerLevel: "orange" as const,
          pendingSkillChoices: [{ tier: "orange" as const, options: ["plus_1_die_melee" as const] }],
        },
      },
    };

    const items = buildMatchTransitionPresentationItems(before, after, { now: 1000 });
    assert.equal(items.length, 1);
    const ev = items[0];
    assert.equal(ev.kind, "danger_level_up");
    if (ev.kind === "danger_level_up") {
      assert.equal(ev.previousLevel, "yellow");
      assert.equal(ev.nextLevel, "orange");
      assert.equal(ev.tableDangerChanged, true);
      assert.equal(ev.previousTableDanger, "yellow");
      assert.equal(ev.nextTableDanger, "orange");
      assert.equal(ev.hasPendingSkillChoice, true);
      assert.equal(ev.unlockedYellowAction, false);
    }
  });

  it("detecta queda de sobrevivente e recálculo do Perigo da Mesa (Laranja → Amarelo)", () => {
    const solo = createSoloMatch({
      scenarioId: 1,
      characterIds: ["clovis", "nelly"],
      seed: 42,
    });
    const ids = Object.keys(solo.match.characters);
    const [firstId, secondId] = ids;
    assert.ok(firstId && secondId);

    const before = {
      ...solo.match,
      characters: {
        ...solo.match.characters,
        [firstId]: { ...solo.match.characters[firstId], xp: 11, dangerLevel: "yellow" as const },
        [secondId]: { ...solo.match.characters[secondId], xp: 19, dangerLevel: "orange" as const },
      },
    };
    assert.equal(resolveTableDangerLevel(before), "orange");

    const after = {
      ...before,
      characters: {
        ...before.characters,
        [secondId]: { ...before.characters[secondId], health: 0 },
      },
    };
    assert.equal(resolveTableDangerLevel(after), "yellow");

    const items = buildMatchTransitionPresentationItems(before, after, { now: 2000 });
    assert.equal(items.length, 1);
    const ev = items[0];
    assert.equal(ev.kind, "survivor_death");
    if (ev.kind === "survivor_death") {
      assert.equal(ev.characterId, secondId);
      assert.equal(ev.previousTableDanger, "orange");
      assert.equal(ev.nextTableDanger, "yellow");
      assert.equal(ev.remainingSurvivors, ids.length - 1);
    }
  });
});
