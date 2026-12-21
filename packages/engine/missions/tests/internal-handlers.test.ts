import assert from "node:assert/strict";
import test from "node:test";
import * as missionsBarrel from "../index.ts";
import * as missionsFacade from "../missions.ts";
import {
  createScenario1BeaconExit,
  createScenario2CartEscort,
  createScenario3HoldTwoBeacons,
} from "../scenarios.ts";
import { createMissionState, getExitZoneForMission } from "../internal/state.ts";
import { advanceOrderedStage, isRequirementSatisfied } from "../internal/evaluation.ts";
import {
  handleEndRound,
  handleExtinguishLight,
  handleLightBeacon,
} from "../internal/handlers/beaconsAndLights.ts";
import { handleMoveCart } from "../internal/handlers/movementAndEscort.ts";
import { handleTriggerDragonFire } from "../internal/handlers/combatAndPressure.ts";

void test("missions/internal/state: getExitZoneForMission retorna saída correta por tipo de missão", () => {
  const s1 = createScenario1BeaconExit();
  const s2 = createScenario2CartEscort();
  const s3 = createScenario3HoldTwoBeacons();

  assert.equal(
    getExitZoneForMission(s1),
    s1.objective.kind === "beacon_and_exit" ? s1.objective.exitZoneId : null,
  );
  assert.equal(getExitZoneForMission(s2), null);
  assert.equal(getExitZoneForMission(s3), null);
});

void test("missions/internal/handlers: beaconsAndLights, movementAndEscort e combatAndPressure isolados", () => {
  const s3 = createScenario3HoldTwoBeacons();
  const state3 = createMissionState(s3, ["alice"]);
  assert.equal(s3.objective.kind, "hold_beacons");

  // Acender farol fora da zona alvo falha com NOT_AT_TARGET_ZONE
  const wrongZone = handleLightBeacon(s3, state3, {
    type: "LIGHT_BEACON",
    survivorId: "alice",
    zoneId: s3.objective.beaconZoneIds[1],
  });
  assert.equal(wrongZone.ok, false);
  assert.equal(wrongZone.errorCode, "NOT_AT_TARGET_ZONE");

  // Apagar luz existente incrementa pressão e emite evento
  const litZone = state3.litZones[0];
  const ext = handleExtinguishLight(s3, state3, { type: "EXTINGUISH_LIGHT", zoneId: litZone });
  assert.equal(ext.ok, true);
  assert.equal(ext.state.pressureLevel, 1);
  assert.equal(ext.events[0]?.type, "LIGHT_EXTINGUISHED");

  // END_ROUND sem ambos faróis acesos zera beaconHoldRounds e avança round
  const endRound = handleEndRound(s3, ext.state);
  assert.equal(endRound.ok, true);
  assert.equal(endRound.state.round, 2);
  assert.equal(endRound.state.beaconHoldRounds, 0);

  // MOVE_CART em missão sem carroça falha com CART_NOT_CONFIGURED
  const badCart = handleMoveCart(s3, state3, {
    type: "MOVE_CART",
    survivorId: "alice",
    toZoneId: litZone,
  });
  assert.equal(badCart.ok, false);
  assert.equal(badCart.errorCode, "CART_NOT_CONFIGURED");

  // TRIGGER_DRAGON_FIRE registra zona de Dragon Fire sem duplicar
  const df1 = handleTriggerDragonFire(s3, state3, {
    type: "TRIGGER_DRAGON_FIRE",
    survivorId: "alice",
    zoneId: litZone,
  });
  assert.equal(df1.ok, true);
  assert.deepEqual(df1.state.dragonFireZones, [litZone]);
  const df2 = handleTriggerDragonFire(s3, df1.state, {
    type: "TRIGGER_DRAGON_FIRE",
    survivorId: "alice",
    zoneId: litZone,
  });
  assert.deepEqual(df2.state.dragonFireZones, [litZone]);
});

void test("missions/internal/evaluation: isRequirementSatisfied e advanceOrderedStage", () => {
  const s1 = createScenario1BeaconExit();
  const baseState = createMissionState(s1, ["alice"]);
  const stateWithDragonFire = {
    ...baseState,
    dragonFireZones: [s1.startZoneId],
    activeSpawnZones: [s1.startZoneId],
  };

  assert.equal(
    isRequirementSatisfied(
      { kind: "trigger_dragon_fire_in_zone", targetZoneId: s1.startZoneId },
      stateWithDragonFire,
      false,
    ),
    true,
  );
  assert.equal(
    isRequirementSatisfied(
      { kind: "consolidate_all_spawns_in_zone", targetZoneId: s1.startZoneId },
      stateWithDragonFire,
      false,
    ),
    true,
  );
  // Para missão sem officialQuest, advanceOrderedStage mantém referência inalterada
  assert.equal(advanceOrderedStage(s1, stateWithDragonFire, false), stateWithDragonFire);
});

void test("missions barrel e fachada preservam todos os 4 exports públicos", () => {
  const expected = [
    "createMissionState",
    "resetMissionState",
    "evaluateMissionOutcome",
    "applyMissionCommand",
  ] as const;
  for (const name of expected) {
    assert.ok(name in missionsFacade, `Faltando export "${name}" em missions.ts`);
    assert.ok(name in missionsBarrel, `Faltando export "${name}" em missions/index.ts`);
    assert.equal(
      (missionsBarrel as Record<string, unknown>)[name],
      (missionsFacade as Record<string, unknown>)[name],
    );
  }
});
