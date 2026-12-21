import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAccessibleZones } from "../../navigation/index.ts";
import { checkZombieDeckConservation } from "../../spawning/index.ts";
import { createDebugScenarioPreset, debugRunEndPhase } from "../debugSimulation.ts";
import {
  debugSetSurvivorHealth,
  debugSetSurvivorXp,
  debugSpawnEnemy,
  getDebugInvariants,
  stackZombieDeckTop,
} from "../debug/sandboxActions.ts";
import { debugRunSpawnStep } from "../debug/spawnStep.ts";
import { formatZombieCardEffect, getEnemyTypeLabelPt } from "../debug/types.ts";
import { debugRunZombieActivationStep } from "../debug/zombieActivation.ts";
import { dispatchSoloCommand } from "../solo.ts";

void describe("TASK_REFACTOR_02 — Submódulos de debug/", () => {
  void it("debug/* executa presets, empilhamento, passos isolados e mantém invariantes", () => {
    const preset = createDebugScenarioPreset("double_spawn_chain", {
      scenarioId: 4,
      seed: 9201,
    });
    assert.equal(preset.ok, true);
    assert.equal(preset.state.zombieDeck.drawPile[0], "Z47");

    const stacked = stackZombieDeckTop(preset.state, ["Z08", "Z09"]);
    assert.equal(stacked.ok, true);
    assert.equal(stacked.state.zombieDeck.drawPile[0], "Z08");

    const invariantsBefore = getDebugInvariants(stacked.state);
    assert.equal(invariantsBefore.poolValid, true);
    assert.equal(invariantsBefore.zombieDeckValid, true);
    assert.equal(invariantsBefore.inventoryValid, true);

    const spawnStep = debugRunSpawnStep(stacked.state);
    assert.equal(spawnStep.ok, true);
    assert.ok(spawnStep.drawnCards.length > 0);

    const withXp = debugSetSurvivorXp(spawnStep.state, "clovis", 7);
    assert.equal(withXp.ok, true);
    assert.equal(withXp.state.match.characters.clovis.dangerLevel, "yellow");

    const startZone = withXp.state.match.characters.clovis.zoneId;
    const withThreat = debugSpawnEnemy(debugSetSurvivorHealth(withXp.state, "clovis", 2).state, {
      typeId: "walker",
      zoneId: startZone,
      count: 1,
    });
    const activation = debugRunZombieActivationStep(withThreat.state);
    assert.equal(activation.ok, true);
    assert.ok(activation.enemyAttacks.length > 0);

    const endPhase = debugRunEndPhase(activation.state);
    assert.equal(endPhase.ok, true);
    assert.equal(endPhase.state.match.round, 2);

    const invariantsAfter = getDebugInvariants(endPhase.state);
    assert.equal(invariantsAfter.poolValid, true);
    assert.equal(invariantsAfter.zombieDeckValid, true);
    assert.equal(invariantsAfter.inventoryValid, true);
    assert.equal(
      checkZombieDeckConservation(
        endPhase.state.zombieDeck,
        Object.keys(endPhase.state.zombieDeck.cardsById).length,
      ).valid,
      true,
    );

    assert.equal(getEnemyTypeLabelPt("abomination"), "Abominação");
    const sampleCard = endPhase.state.zombieDeck.cardsById.Z08;
    assert.ok(formatZombieCardEffect(sampleCard, "blue").length > 0);

    // Garante que dispatchSoloCommand continua funcionando normalmente após operações de debug
    const moveZones = getAccessibleZones(
      endPhase.state.match.navigation.graph,
      endPhase.state.match.characters[
        endPhase.state.match.participants.find(
          (p) => p.playerId === endPhase.state.match.activePlayerId,
        )!.characterId
      ].zoneId,
    );
    if (moveZones.length > 0) {
      const cmdRes = dispatchSoloCommand(endPhase.state, {
        type: "move",
        targetZoneId: moveZones[0],
      });
      assert.equal(cmdRes.ok, true);
    }
  });
});
