import test from "node:test";
import assert from "node:assert/strict";
import {
  applyMissionCommand,
  createMissionState,
  createScenario1BeaconExit,
  createScenario2CartEscort,
  createScenario3HoldTwoBeacons,
  evaluateMissionOutcome,
  resetMissionState,
  validateMissionDefinition,
} from "../index.ts";

void test("C11: cenário 1 vence ao acender farol e levar o grupo à saída, bloqueia comandos após o resultado e reinicia limpo", () => {
  const def = createScenario1BeaconExit();
  assert.equal(validateMissionDefinition(def).valid, true);

  let state = createMissionState(def, ["p1", "p2"]);
  state = applyMissionCommand(def, state, {
    type: "MOVE_SURVIVOR",
    survivorId: "p1",
    toZoneId: "plaza",
  }).state;
  state = applyMissionCommand(def, state, {
    type: "LIGHT_BEACON",
    survivorId: "p1",
    zoneId: "plaza",
  }).state;
  state = applyMissionCommand(def, state, {
    type: "MOVE_SURVIVOR",
    survivorId: "p1",
    toZoneId: "exit",
  }).state;
  state = applyMissionCommand(def, state, {
    type: "MOVE_SURVIVOR",
    survivorId: "p2",
    toZoneId: "plaza",
  }).state;

  const win = applyMissionCommand(def, state, {
    type: "MOVE_SURVIVOR",
    survivorId: "p2",
    toZoneId: "exit",
  });
  assert.equal(win.ok, true);
  assert.equal(win.state.status, "victory");
  assert.equal(
    win.events.some((e) => e.type === "MISSION_COMPLETED"),
    true,
  );

  // Bloqueia comandos após o resultado
  const blocked = applyMissionCommand(def, win.state, { type: "END_ROUND" });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.errorCode, "MISSION_ALREADY_ENDED");
  assert.deepEqual(blocked.state, win.state);

  // Reinício limpo
  const fresh = resetMissionState(def, ["p1", "p2"]);
  assert.equal(fresh.status, "in_progress");
  assert.equal(fresh.round, 1);
  assert.equal(fresh.activeBeaconZones.length, 0);
});

void test("C11: derrota se todas as luzes se apagarem ao fim da rodada; simultaneidade resolve vitória primeiro", () => {
  const def = createScenario1BeaconExit();
  let state = createMissionState(def, ["p1"]);

  // Apagar única luz inicial -> pressão sobe; ao encerrar rodada sem luzes -> derrota
  const ext = applyMissionCommand(def, state, { type: "EXTINGUISH_LIGHT", zoneId: "start" });
  assert.equal(ext.state.pressureLevel, 1);
  assert.equal(ext.state.status, "in_progress");

  const end = applyMissionCommand(def, ext.state, { type: "END_ROUND" });
  assert.equal(end.state.status, "defeat");
  assert.equal(
    end.events.some((e) => e.type === "GAME_OVER"),
    true,
  );

  // Simultaneidade: grupo na saída com farol ativo E litZones vazio no fim da rodada -> vitória vence derrota
  const simultaneousState = {
    ...createMissionState(def, ["p1"]),
    activeBeaconZones: ["plaza"],
    litZones: [],
    survivors: { p1: { id: "p1", zoneId: "exit", alive: true } },
  };
  const resolved = evaluateMissionOutcome(def, simultaneousState, true);
  assert.equal(resolved.state.status, "victory");
});

void test("C13: cenário 2 escolta carroça entre dois pontos iluminados e cenário 3 mantém dois faróis ativos por 1 rodada", () => {
  // Cenário 2
  const def2 = createScenario2CartEscort();
  assert.equal(validateMissionDefinition(def2).valid, true);
  let s2 = createMissionState(def2, ["p1"]);
  s2 = applyMissionCommand(def2, s2, {
    type: "MOVE_CART",
    survivorId: "p1",
    toZoneId: "bridge",
  }).state;
  assert.equal(s2.status, "in_progress");
  const win2 = applyMissionCommand(def2, s2, {
    type: "MOVE_CART",
    survivorId: "p1",
    toZoneId: "east-haven",
  });
  assert.equal(win2.ok, true);
  assert.equal(win2.state.status, "victory");

  // Cenário 3
  const def3 = createScenario3HoldTwoBeacons();
  assert.equal(validateMissionDefinition(def3).valid, true);
  let s3 = createMissionState(def3, ["p1", "p2"]);
  s3 = applyMissionCommand(def3, s3, {
    type: "MOVE_SURVIVOR",
    survivorId: "p1",
    toZoneId: "north-tower",
  }).state;
  s3 = applyMissionCommand(def3, s3, {
    type: "LIGHT_BEACON",
    survivorId: "p1",
    zoneId: "north-tower",
  }).state;
  s3 = applyMissionCommand(def3, s3, {
    type: "MOVE_SURVIVOR",
    survivorId: "p2",
    toZoneId: "south-tower",
  }).state;
  s3 = applyMissionCommand(def3, s3, {
    type: "LIGHT_BEACON",
    survivorId: "p2",
    zoneId: "south-tower",
  }).state;
  assert.equal(s3.status, "in_progress");

  // Fim da rodada com os dois faróis ativos completa 1 rodada -> vitória!
  const win3 = applyMissionCommand(def3, s3, { type: "END_ROUND" });
  assert.equal(win3.ok, true);
  assert.equal(win3.state.status, "victory");
  assert.equal(win3.state.beaconHoldRounds, 1);
});
