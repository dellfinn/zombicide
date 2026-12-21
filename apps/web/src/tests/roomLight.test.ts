import assert from "node:assert/strict";
import { it } from "node:test";
import {
  createSoloMatch,
  dispatchSoloCommand,
} from "../../../../packages/engine/singleplayer/index.ts";
import { darkInteriors, darkInteriorZones } from "../visual/effects/roomLight.ts";

const start = createSoloMatch({
  scenarioId: 1,
  characterIds: ["samson", "nelly", "baldric"],
  difficulty: "normal",
  seed: 4242,
});

it("mantém a penumbra após tentativa recusada e revela as zonas do edifício ao abrir a porta", () => {
  const door = { type: "open_door", doorId: "t0:door:d1" } as const;
  const denied = dispatchSoloCommand(start, door);
  assert.equal(denied.ok, false);
  assert.ok(darkInteriors(denied.state.match).has("t0"));
  assert.ok(darkInteriorZones(denied.state.match).has("t0:w"));

  const moved1 = dispatchSoloCommand(start, { type: "move", targetZoneId: "t0:n" });
  assert.ok(moved1.ok);
  const moved2 = dispatchSoloCommand(moved1.state, { type: "move", targetZoneId: "t0:c" });
  assert.ok(moved2.ok);
  const opened = dispatchSoloCommand(moved2.state, door);
  assert.ok(opened.ok);
  assert.equal(opened.doorAttempt?.opened, true);
  assert.ok(!darkInteriorZones(opened.state.match).has("t0:w"));
  assert.ok(!darkInteriorZones(opened.state.match).has("t0:sw"));
  assert.ok(darkInteriorZones(opened.state.match).has("t0:e"));
  assert.ok(darkInteriors(opened.state.match).has("t2"));
});

it("mantém o interior visível com um zumbi ou com as portas do prédio abertas", () => {
  const { match } = start;
  assert.ok(darkInteriors({ ...match, enemies: [] }).has("t3"));
  const withZombieInside = {
    ...match,
    enemies: [{ id: "z-in", typeId: "walker" as const, zoneId: "t3:n", health: 1 }],
  };
  assert.ok(!darkInteriors(withZombieInside).has("t3"));
  const graph = match.navigation.graph;
  const id = "t3:door:d2";
  const doors = { ...graph.doors, [id]: { ...graph.doors[id], state: "open" as const } };
  const navigation = { ...match.navigation, graph: { ...graph, doors } };
  assert.ok(!darkInteriors({ ...match, navigation, enemies: [] }).has("t3"));
});
