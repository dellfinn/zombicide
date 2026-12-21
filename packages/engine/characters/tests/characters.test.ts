import test from "node:test";
import assert from "node:assert/strict";
import {
  awardCharacterXp,
  createCharacterState,
  createPressureState,
  getSkillsForTrigger,
  recordLightLost,
  type CharacterDefinition,
} from "../index.ts";

const SILAS: CharacterDefinition = {
  id: "silas",
  name: "Silas",
  maxHealth: 3,
  baseActionsPerTurn: 3,
  startingItemIds: ["short-bow"],
  skills: [
    {
      id: "keen-eye",
      name: "Olhar Preciso",
      description: "+1 dado em ataques à distância",
      trigger: "before_attack",
      unlockAt: "blue",
      effect: { kind: "bonus_dice", value: 1 },
    },
    {
      id: "extra-action",
      name: "+1 Ação",
      description: "Recebe +1 ação no início do turno",
      trigger: "on_turn_start",
      unlockAt: "yellow",
      effect: { kind: "bonus_actions", value: 1 },
    },
  ],
};

void test("C13: progressão desbloqueia habilidades por nível de perigo e pressão cresce ao perder luz sem mudar de cenário", () => {
  const c0 = createCharacterState(SILAS, { controllerId: "p1", zoneId: "A" });
  assert.equal(c0.dangerLevel, "blue");
  assert.deepEqual(c0.unlockedSkillIds, ["keen-eye"]);
  assert.equal(getSkillsForTrigger(c0, SILAS, "before_attack").length, 1);
  assert.equal(getSkillsForTrigger(c0, SILAS, "on_turn_start").length, 0);

  // Ganha 7 XP -> sobe para yellow e desbloqueia +1 ação
  const c1 = awardCharacterXp(c0, SILAS, 7);
  assert.equal(c1.dangerLevel, "yellow");
  assert.deepEqual(c1.unlockedSkillIds, ["extra-action", "keen-eye"]);

  // Perder uma luz aumenta a pressão e reflete na ficha sem mudar o cenário
  const p0 = createPressureState("scenario-2-escort");
  const { pressure: p1, characters: chars1 } = recordLightLost(p0, { silas: c1 });
  assert.equal(p1.scenarioId, "scenario-2-escort");
  assert.equal(p1.lightsLost, 1);
  assert.equal(p1.level, 1);
  assert.equal(chars1.silas.pressureLevel, 1);

  const { pressure: p2, characters: chars2 } = recordLightLost(p1, chars1);
  assert.equal(p2.scenarioId, "scenario-2-escort");
  assert.equal(p2.level, 2);
  assert.equal(chars2.silas.pressureLevel, 2);
});
