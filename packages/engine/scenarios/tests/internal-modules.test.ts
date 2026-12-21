import assert from "node:assert/strict";
import test from "node:test";
import { createEquipmentDeck } from "../../equipment/index.ts";
import { checkInventoryConservation } from "../../inventory/index.ts";
import type { NavigationGraph } from "../../navigation/index.ts";
import { createSeededRandom } from "../../random/index.ts";
import { checkPoolConservation } from "../../spawning/index.ts";
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_EQUIPMENT_ENTRIES,
  VAULT_EQUIPMENT_ENTRIES,
} from "../defaults.ts";
import * as factoryModule from "../factory.ts";
import * as scenariosIndex from "../index.ts";
import { buildCompleteDeckEntries } from "../internal/deckBuilder.ts";
import { computeInitialRevealedZones } from "../internal/matchSetup.ts";
import { createExtraSurvivorDefinition, resolveParticipants } from "../internal/participants.ts";
import { attachVaultsAndColoredDoors, resolveColoredDoorId } from "../internal/vaultsAndDoors.ts";

void test("scenarios/internal/participants: resolve participantes explícitos, automáticos e 7+ sobreviventes extras", () => {
  const extra = createExtraSurvivorDefinition(7);
  assert.equal(extra.id, "extra-survivor-7");
  assert.equal(extra.maxHealth, 3);
  assert.equal(extra.skills.length, 4);

  const participantInputs = Array.from({ length: 8 }, (_, idx) => ({
    playerId: `p${idx + 1}`,
    ...(idx === 0 ? { characterId: DEFAULT_CHARACTER_CATALOG[2].id, displayName: "Líder" } : {}),
  }));

  const { participants, definitionsById } = resolveParticipants(
    { scenarioId: 1, seed: 42, participants: participantInputs },
    DEFAULT_CHARACTER_CATALOG,
  );

  assert.equal(participants.length, 8);
  assert.equal(participants[0].characterId, DEFAULT_CHARACTER_CATALOG[2].id);
  assert.equal(participants[0].displayName, "Líder");
  assert.equal(new Set(participants.map((p) => p.characterId)).size, 8);
  assert.equal(Object.keys(definitionsById).length, 8);
  assert.ok(participants.some((p) => p.characterId === "extra-survivor-7"));
  assert.ok(participants.some((p) => p.characterId === "extra-survivor-8"));

  assert.throws(() => {
    resolveParticipants({ scenarioId: 1, seed: 1, participants: [] }, DEFAULT_CHARACTER_CATALOG);
  });
  assert.throws(() => {
    resolveParticipants(
      {
        scenarioId: 1,
        seed: 1,
        participants: [
          { playerId: "dup", characterId: DEFAULT_CHARACTER_CATALOG[0].id },
          { playerId: "dup", characterId: DEFAULT_CHARACTER_CATALOG[1].id },
        ],
      },
      DEFAULT_CHARACTER_CATALOG,
    );
  });
});

void test("scenarios/internal/vaultsAndDoors: resolve IDs curtos de porta colorida e acopla Vaults ao grafo", () => {
  const baseGraph: NavigationGraph = {
    zones: {
      "tileA:street": { id: "tileA:street", tileId: "tileA", category: "street" },
      "tileA:room1": { id: "tileA:room1", tileId: "tileA", category: "building" },
    },
    connections: {
      c1: {
        id: "c1",
        from: "tileA:street",
        to: "tileA:room1",
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        bidirectional: true,
        doorId: "tileA:door:d1",
        cost: 1,
      },
    },
    doors: {
      "tileA:door:d1": {
        id: "tileA:door:d1",
        state: "closed",
        zones: ["tileA:street", "tileA:room1"],
      },
    },
  };

  assert.equal(
    resolveColoredDoorId(baseGraph.doors, {
      doorId: "tileA:d1",
      color: "blue",
      zones: ["tileA:street", "tileA:room1"],
      unlockCondition: { kind: "objective_color", color: "blue" },
    }),
    "tileA:door:d1",
  );
  assert.equal(
    resolveColoredDoorId(baseGraph.doors, {
      doorId: "tileA:missing",
      color: "blue",
      zones: ["tileA:street", "tileA:room1"],
      unlockCondition: { kind: "always_openable" },
    }),
    null,
  );

  const attached = attachVaultsAndColoredDoors(
    baseGraph,
    [
      {
        id: "vault-violet",
        color: "violet",
        zoneId: "vault:violet",
        linkedBoardZones: ["tileA:room1"],
        doorIds: ["vault-door-violet-1"],
        initialArtifacts: [],
        searchable: false,
      },
    ],
    [
      {
        doorId: "tileA:d1",
        color: "blue",
        zones: ["tileA:street", "tileA:room1"],
        unlockCondition: { kind: "objective_color", color: "blue" },
      },
      {
        doorId: "vault-door-violet-1",
        color: "violet",
        zones: ["tileA:room1", "vault:violet"],
        isVaultDoor: true,
        unlockCondition: { kind: "always_openable" },
      },
    ],
  );

  assert.equal(attached.graph.zones["vault:violet"].category, "vault");
  assert.equal(attached.graph.doors["vault-door-violet-1"].state, "closed");
  assert.equal(attached.graph.doors["tileA:door:d1"].state, "locked");
  assert.equal(attached.graph.doors["tileA:door:d1"].metadata?.color, "blue");
  assert.equal(attached.resolvedColoredDoors[0].doorId, "tileA:door:d1");

  const revealed = computeInitialRevealedZones(attached.graph, "tileA:room1");
  assert.deepEqual(revealed, ["tileA:room1", "tileA:street"]);
});

void test("scenarios/internal/deckBuilder: preserva contagem exata ao excluir cartas e registrar artefatos de Vault", () => {
  const excludedId = DEFAULT_EQUIPMENT_ENTRIES[0].definition.id;
  const totalBefore = DEFAULT_EQUIPMENT_ENTRIES.reduce((acc, e) => acc + e.copies, 0);
  const excludedCopies = DEFAULT_EQUIPMENT_ENTRIES[0].copies;

  const built = buildCompleteDeckEntries(DEFAULT_EQUIPMENT_ENTRIES, {}, {}, [excludedId]);

  const deck = createEquipmentDeck(built, createSeededRandom(123));
  assert.equal(deck.drawPile.length, totalBefore - excludedCopies);
  for (const vaultEntry of VAULT_EQUIPMENT_ENTRIES) {
    assert.ok(vaultEntry.definition.id in deck.definitions);
  }

  assert.throws(() => {
    buildCompleteDeckEntries(
      DEFAULT_EQUIPMENT_ENTRIES,
      {},
      {
        s1: [{ instanceId: "inst-x", definitionId: "non-existent-item-xyz" }],
      },
    );
  });
});

void test("scenarios/factory e index preservam exports públicos e conservação de cartas e miniaturas", () => {
  assert.equal(typeof factoryModule.createPlayableMatch, "function");
  assert.equal(scenariosIndex.createPlayableMatch, factoryModule.createPlayableMatch);

  const match = scenariosIndex.createPlayableMatch({
    scenarioId: 1,
    seed: 2026,
    participants: [{ playerId: "p1" }, { playerId: "p2" }],
  });

  const cardCheck = checkInventoryConservation(
    match.equipmentDeck,
    Object.values(match.inventories),
    match.conservation.expectedEquipmentCards,
  );
  assert.equal(cardCheck.valid, true);

  const poolCheck = checkPoolConservation(match.spawning);
  assert.equal(poolCheck.valid, true);
});
