import assert from "node:assert/strict";
import { test } from "node:test";
import { compileParty, localRoster, nextGroupTurn, standardParty } from "../localParty.ts";
import { createPlayableMatch } from "../../../../packages/engine/scenarios/index.ts";
import { getAccessibleZones, moveEntity } from "../../../../packages/engine/navigation/index.ts";

test("solo aceita toda a equipe do catálogo sem repetir personagens", () => {
  const solo = compileParty(Object.fromEntries(localRoster.map((c) => [c.id, 1])), 1);
  assert.equal(solo.valid, true);
  assert.equal(solo.participants.length, localRoster.length);
  const m = createPlayableMatch({
    scenarioId: 4,
    seed: 123,
    participants: solo.participants,
    characterCatalog: localRoster,
  });
  const other = m.participants[1];
  const entity = m.navigation.entities[other.characterId];
  const target = getAccessibleZones(m.navigation.graph, entity.zoneId)[0];
  assert.ok(target);
  const state = { ...m.navigation, activePlayerId: other.playerId };
  const moved = moveEntity(state, {
    playerId: other.playerId,
    entityId: other.characterId,
    targetZoneId: target,
  });
  assert.equal(moved.ok, true);
  assert.equal(moved.state.entities[other.characterId].zoneId, target);
  assert.equal(
    moved.state.entities[m.participants[0].characterId].zoneId,
    m.navigation.entities[m.participants[0].characterId].zoneId,
  );
  assert.deepEqual(nextGroupTurn(m.turnOrder, m.activePlayerId, solo.groupByParticipant), {
    playerId: m.activePlayerId,
    wrappedRound: true,
  });
});

test("dois jogadores conseguem distribuir 3+1 e trocar o turno apenas entre pessoas", () => {
  const duo = compileParty({ ...standardParty, [localRoster[3].id]: 2 }, 2);
  assert.equal(duo.valid, true);
  const ids = duo.participants.map((p) => p.playerId);
  assert.deepEqual(
    ids.map((p) => duo.groupByParticipant[p]),
    [1, 1, 1, 2],
  );
  assert.deepEqual(nextGroupTurn(ids, ids[0], duo.groupByParticipant), {
    playerId: ids[3],
    wrappedRound: false,
  });
  assert.deepEqual(nextGroupTurn(ids, ids[3], duo.groupByParticipant), {
    playerId: ids[0],
    wrappedRound: true,
  });
  assert.equal(compileParty(standardParty, 2).valid, false);
});
