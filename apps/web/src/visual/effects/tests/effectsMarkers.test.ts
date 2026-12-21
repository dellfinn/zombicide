import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getBeaconVisualState,
  getNoiseTokenVisualState,
  getSpawnZoneVisualState,
  mapMissionObjectiveMarkers,
} from "../stateMapping.ts";
import type { MissionObjective } from "../types.ts";

describe("ObjectiveBeacon3D, NoiseToken3D e SpawnZoneMarker3D", () => {
  it("mapeia corretamente estados lit, unlit e completed de ObjectiveBeacon3D", () => {
    const unlit = getBeaconVisualState("unlit", "beacon");
    const lit = getBeaconVisualState("lit", "beacon");
    const completed = getBeaconVisualState("completed", "beacon");

    assert.equal(unlit.hasFlame, false);
    assert.equal(unlit.lightIntensity, 0);
    assert.equal(unlit.symbol, "brazier_unlit");

    assert.equal(lit.hasFlame, true);
    assert.ok(lit.lightIntensity > 0);
    assert.ok(lit.pulseSpeed > 0);
    assert.equal(lit.symbol, "flame_lit");

    assert.equal(completed.hasFlame, true);
    assert.ok(completed.lightIntensity > 0);
    assert.equal(completed.symbol, "crest_completed");
  });

  it("traduz MissionObjective (beacon_and_exit, escort_cart e hold_beacons) em marcadores", () => {
    const obj1: MissionObjective = {
      kind: "beacon_and_exit",
      beaconZoneId: "z-1",
      exitZoneId: "z-9",
    };
    const markers1 = mapMissionObjectiveMarkers(obj1, ["z-1"]);
    assert.equal(markers1.length, 2);
    assert.equal(markers1[0].variant, "beacon");
    assert.equal(markers1[0].status, "lit");
    assert.equal(markers1[1].variant, "exit");
    assert.equal(markers1[1].status, "lit");

    const obj2: MissionObjective = {
      kind: "escort_cart",
      originZoneId: "z-1",
      destinationZoneId: "z-5",
    };
    const markers2 = mapMissionObjectiveMarkers(obj2, [], { cartZoneId: "z-5" });
    assert.equal(markers2[0].variant, "cart");
    assert.equal(markers2[0].status, "completed");
    assert.equal(markers2[1].variant, "exit");
    assert.equal(markers2[1].status, "completed");

    const obj3: MissionObjective = {
      kind: "hold_beacons",
      beaconZoneIds: ["z-2", "z-8"],
      requiredRounds: 1,
    };
    const markers3 = mapMissionObjectiveMarkers(obj3, ["z-2"]);
    assert.equal(markers3.length, 2);
    assert.equal(markers3[0].status, "lit");
    assert.equal(markers3[1].status, "unlit");
  });

  it("calcula visibilidade, badge e intensidade de NoiseToken3D conforme a contagem", () => {
    const zero = getNoiseTokenVisualState(0);
    const negative = getNoiseTokenVisualState(-3);
    const low = getNoiseTokenVisualState(2);
    const medium = getNoiseTokenVisualState(4);
    const high = getNoiseTokenVisualState(6);
    const capped = getNoiseTokenVisualState(125);

    assert.equal(zero.visible, false);
    assert.equal(zero.intensityTier, "silent");
    assert.equal(negative.count, 0);
    assert.equal(negative.visible, false);

    assert.equal(low.visible, true);
    assert.equal(low.intensityTier, "low");
    assert.equal(low.badgeText, "2");

    assert.equal(medium.intensityTier, "medium");
    assert.equal(high.intensityTier, "high");
    assert.equal(capped.badgeText, "99+");
  });

  it("mapeia estados ativo e inativo de SpawnZoneMarker3D", () => {
    const inactive = getSpawnZoneVisualState(false, "standard");
    const active = getSpawnZoneVisualState(true, "standard");
    const necro = getSpawnZoneVisualState(true, "necromancer");

    assert.equal(inactive.active, false);
    assert.equal(inactive.pulseSpeed, 0);
    assert.equal(active.active, true);
    assert.ok(active.emissiveIntensity > inactive.emissiveIntensity);
    assert.notEqual(active.runeColor, necro.runeColor);
  });
});
