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

it("mantém a penumbra com zumbis pré-posicionados em prédio fechado e ilumina ao abrir porta", () => {
  const { match } = start;
  // Na Quest 1, há um Lerdo inicial em t3:n com todas as portas de t3 fechadas:
  // o interior precisa continuar na penumbra até uma porta ser aberta ou um herói entrar.
  assert.ok(match.enemies.some((e) => e.zoneId === "t3:n" && e.health > 0));
  assert.ok(darkInteriors(match).has("t3"));
  for (const zoneId of ["t3:c", "t3:e", "t3:n", "t3:ne", "t3:s", "t3:se"]) {
    assert.ok(darkInteriorZones(match).has(zoneId), `esperava ${zoneId} com penumbra`);
  }

  const withExtraZombieInside = {
    ...match,
    enemies: [{ id: "z-in", typeId: "walker" as const, zoneId: "t3:n", health: 1 }],
  };
  assert.ok(darkInteriors(withExtraZombieInside).has("t3"));

  const graph = match.navigation.graph;
  const id = "t3:door:d2";
  const doors = { ...graph.doors, [id]: { ...graph.doors[id], state: "open" as const } };
  const navigation = { ...match.navigation, graph: { ...graph, doors } };
  assert.ok(!darkInteriors({ ...match, navigation, enemies: [] }).has("t3"));
});

it("mantém todos os prédios e criptas fechados com penumbra no início dos cenários 0..10", () => {
  const scenarioIds = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
  for (const scenarioId of scenarioIds) {
    const solo = createSoloMatch({
      scenarioId,
      characterIds: ["samson", "nelly", "baldric"],
      difficulty: "normal",
      seed: 4242,
    });
    const { match } = solo;
    const { graph, entities } = match.navigation;
    const dark = darkInteriorZones(match);
    const heroZones = new Set(
      match.participants
        .map(({ characterId }) => entities[characterId]?.zoneId)
        .filter((z): z is string => Boolean(z)),
    );
    const openDoorZones = new Set(
      Object.values(graph.doors)
        .filter((d) => d.state === "open")
        .flatMap((d) => d.zones),
    );
    const revealed = new Set(match.revealedZones ?? []);

    for (const zone of Object.values(graph.zones)) {
      if (zone.category !== "building" && zone.category !== "vault") continue;
      if (heroZones.has(zone.id) || openDoorZones.has(zone.id) || revealed.has(zone.id)) continue;
      assert.ok(
        dark.has(zone.id),
        `Cenário ${scenarioId} (${match.missionDefinition.name}): zona fechada ${zone.id} deveria começar com penumbra`,
      );
    }
  }
});
