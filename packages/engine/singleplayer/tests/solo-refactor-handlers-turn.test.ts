import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAccessibleZones } from "../../navigation/index.ts";
import { checkPoolConservation } from "../../spawning/index.ts";
import { createSoloMatch } from "../solo.ts";
import { createCommandContext } from "../solo/handlers/context.ts";
import { handleUseSkillAction } from "../solo/handlers/skillHandlers.ts";
import { handleEndTurn } from "../solo/handlers/turnAndZombieHandlers.ts";

void describe("TASK_REFACTOR_02 — Handlers de skill e turno", () => {
  void it("solo/handlers/* executam skill e fase dos zumbis com conservação", () => {
    // 5. Skill especial via skillHandlers (Ann usando bloodlust_melee)
    const annStateBase = createSoloMatch({
      scenarioId: 0,
      characterIds: ["ann"],
      seed: 9105,
      skipDifficultyInitialWave: true,
    });
    const annZone = annStateBase.match.characters.ann.zoneId;
    const annTargetZone = getAccessibleZones(annStateBase.match.navigation.graph, annZone)[0];
    const annState = {
      ...annStateBase,
      match: {
        ...annStateBase.match,
        enemies: [{ id: "w-ann-skill", typeId: "walker", zoneId: annTargetZone, health: 1 }],
      },
    };
    const skillRes = handleUseSkillAction(
      annState,
      {
        type: "use_skill_action",
        request: {
          skillId: "bloodlust_melee",
          targetZoneId: annTargetZone,
          distance: 1,
          targetZoneZombieCount: 1,
        },
      },
      createCommandContext(annState),
    );
    assert.equal(skillRes.ok, true);
    assert.equal(skillRes.state.match.characters.ann.zoneId, annTargetZone);

    // 6. Fim de turno e Fase dos Zumbis via turnAndZombieHandlers
    const endRes = handleEndTurn(
      skillRes.state,
      { type: "end_turn" },
      createCommandContext(skillRes.state),
    );
    assert.equal(endRes.ok, true);
    assert.ok(endRes.roundResolution);
    assert.equal(endRes.state.match.round, 2);
    assert.equal(checkPoolConservation(endRes.state.match.spawning).valid, true);
  });
});
