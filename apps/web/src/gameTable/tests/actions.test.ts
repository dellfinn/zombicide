import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSoloMatch } from "../../../../../packages/engine/singleplayer/index.ts";
import {
  buildRoundDrawnCardsView,
  buildSpecialSkillActionRequest,
  buildSurvivorNamesById,
  formatZombiePhaseSummary,
} from "../actionHelpers.ts";

describe("gameTable/actionHelpers (Camada 4)", () => {
  it("buildSpecialSkillActionRequest monta payload correto para skills suportadas e null para desconhecidas", () => {
    const bloodlust = buildSpecialSkillActionRequest({
      skillId: "bloodlust_melee",
      targetZoneId: "z-2",
      distance: 1,
      targetZoneZombieCount: 3,
      zombiesInOrigin: 0,
      hasLineOfSight: true,
    });
    assert.deepEqual(bloodlust, {
      skillId: "bloodlust_melee",
      targetZoneId: "z-2",
      distance: 1,
      targetZoneZombieCount: 3,
    });

    const jump = buildSpecialSkillActionRequest({
      skillId: "jump",
      targetZoneId: "z-3",
      distance: 2,
      targetZoneZombieCount: 0,
      zombiesInOrigin: 1,
      hasLineOfSight: true,
    });
    assert.deepEqual(jump, {
      skillId: "jump",
      targetZoneId: "z-3",
      distance: 2,
      hasLineOfSight: true,
      startingZoneZombieCount: 1,
    });

    const loud = buildSpecialSkillActionRequest({
      skillId: "loud",
      targetZoneId: "z-1",
      distance: 0,
      targetZoneZombieCount: 0,
      zombiesInOrigin: 0,
      hasLineOfSight: true,
    });
    assert.deepEqual(loud, { skillId: "loud" });

    const unknown = buildSpecialSkillActionRequest({
      skillId: "unknown_skill_xyz",
      targetZoneId: "z-1",
      distance: 1,
      targetZoneZombieCount: 0,
      zombiesInOrigin: 0,
      hasLineOfSight: true,
    });
    assert.equal(unknown, null);
  });

  it("buildSurvivorNamesById mapeia todos os participantes da partida", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      difficulty: "normal",
      characterIds: ["clovis", "nelly", "baldric"],
    });
    const names = buildSurvivorNamesById(solo.match);
    assert.ok(Object.keys(names).length >= 3);
    for (const p of solo.match.participants) {
      assert.ok(names[p.characterId].length > 0);
    }
  });

  it("buildRoundDrawnCardsView e formatZombiePhaseSummary formatam resolução de rodada", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      difficulty: "normal",
      characterIds: ["clovis", "nelly", "baldric"],
    });
    const firstCardId = Object.keys(solo.zombieDeck.cardsById)[0];
    const rr = {
      roundCompleted: 2,
      activatedEnemyCount: 4,
      enemyAttacks: [],
      enemyMoves: [],
      spawnedEnemies: [],
      drawnSpawnCardIds: [firstCardId],
      extraActivations: [],
    };
    const cards = buildRoundDrawnCardsView(rr, solo);
    assert.equal(cards.length, 1);
    assert.equal(cards[0].card.id, firstCardId);
    assert.equal(cards[0].dangerLevel, "blue");

    const summary = formatZombiePhaseSummary(rr);
    assert.match(summary, /Rodada 2/);
    assert.match(summary, /4 ativação/);
  });
});
