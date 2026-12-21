import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSoloMatch,
  dispatchSoloCommand,
  serializeSoloMatch,
  type SoloMatchState,
} from "../../../../../../packages/engine/singleplayer/index.ts";
import {
  LEGACY_SOLO_STORAGE_KEYS,
  SOLO_PARTY_PRESETS,
  SOLO_STORAGE_KEY,
  clearSoloMatch,
  isSoloMatchCompatibleWith3x3Grid,
  loadSoloMatch,
  saveSoloMatch,
  toggleSoloCharacterSelection,
  type StorageLike,
} from "../soloStorage.ts";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe("Single Player UI Storage & Selection Helpers", () => {
  it("usa a chave versionada v2 e registra v1 como chave legada", () => {
    assert.equal(SOLO_STORAGE_KEY, "vigilia:solo-match:v2");
    assert.ok(LEGACY_SOLO_STORAGE_KEYS.includes("vigilia:solo-match:v1"));
  });

  it("salva, carrega e limpa partida solo 3x3 em storage injetado", () => {
    const storage = createMemoryStorage();
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis", "nelly"],
      difficulty: "veteran",
      seed: 2026,
    });
    assert.equal(isSoloMatchCompatibleWith3x3Grid(solo), true);

    const moved = dispatchSoloCommand(solo, { type: "end_turn" });
    assert.equal(moved.ok, true);

    assert.equal(saveSoloMatch(moved.state, storage, "2026-12-18T12:00:00.000Z"), true);
    const loaded = loadSoloMatch(storage);
    assert.ok(loaded);
    assert.equal(loaded.savedAt, "2026-12-18T12:00:00.000Z");
    assert.deepEqual(loaded.state, moved.state);

    clearSoloMatch(storage);
    assert.equal(loadSoloMatch(storage), null);
  });

  it("retorna null e limpa payload JSON corrompido na chave v2", () => {
    const storage = createMemoryStorage();
    storage.setItem(SOLO_STORAGE_KEY, "{broken");
    assert.equal(loadSoloMatch(storage), null);
    assert.equal(storage.getItem(SOLO_STORAGE_KEY), null);
  });

  it("ignora e remove automaticamente saves legados em vigilia:solo-match:v1", () => {
    const storage = createMemoryStorage();
    const solo = createSoloMatch({
      scenarioId: 0,
      characterIds: ["clovis"],
      difficulty: "normal",
      seed: 42,
    });
    storage.setItem("vigilia:solo-match:v1", serializeSoloMatch(solo, "2026-12-18T10:00:00.000Z"));

    assert.equal(loadSoloMatch(storage), null);
    assert.equal(storage.getItem("vigilia:solo-match:v1"), null);

    // Também remove v1 ao salvar ou limpar explicitamente
    storage.setItem("vigilia:solo-match:v1", serializeSoloMatch(solo, "2026-12-18T10:00:00.000Z"));
    assert.equal(saveSoloMatch(solo, storage, "2026-12-19T10:00:00.000Z"), true);
    assert.equal(storage.getItem("vigilia:solo-match:v1"), null);
    assert.notEqual(storage.getItem(SOLO_STORAGE_KEY), null);

    storage.setItem("vigilia:solo-match:v1", '{"stale":true}');
    clearSoloMatch(storage);
    assert.equal(storage.getItem("vigilia:solo-match:v1"), null);
    assert.equal(storage.getItem(SOLO_STORAGE_KEY), null);
  });

  it("descarta e limpa save v2 incompatível com grade 3x3 (ex.: grafo legado 2x2)", () => {
    const storage = createMemoryStorage();
    const solo = createSoloMatch({
      scenarioId: 10,
      characterIds: ["clovis", "nelly", "baldric"],
      difficulty: "normal",
      seed: 99,
    });

    // Simula um save pré-migração contendo apenas os 4 cantos (nw, ne, sw, se)
    const cornerOnly = new Set(["nw", "ne", "sw", "se"]);
    const legacyZones = Object.fromEntries(
      Object.entries(solo.match.navigation.graph.zones).filter(([zoneId]) =>
        cornerOnly.has(zoneId.split(":")[1] ?? ""),
      ),
    );
    const legacyLayout = Object.fromEntries(
      Object.entries(solo.match.board.zonesLayout).filter(([zoneId]) =>
        cornerOnly.has(zoneId.split(":")[1] ?? ""),
      ),
    );
    const legacy2x2State: SoloMatchState = {
      ...solo,
      match: {
        ...solo.match,
        board: {
          ...solo.match.board,
          zonesLayout: legacyLayout,
        },
        navigation: {
          ...solo.match.navigation,
          graph: {
            ...solo.match.navigation.graph,
            zones: legacyZones,
          },
        },
      },
    };

    assert.equal(isSoloMatchCompatibleWith3x3Grid(legacy2x2State), false);
    storage.setItem(
      SOLO_STORAGE_KEY,
      serializeSoloMatch(legacy2x2State, "2026-12-19T08:00:00.000Z"),
    );

    assert.equal(loadSoloMatch(storage), null);
    assert.equal(storage.getItem(SOLO_STORAGE_KEY), null);
  });

  it("descarta e limpa save v2 cujo layout de tiles diverge do catálogo oficial atual", () => {
    const storage = createMemoryStorage();
    const solo = createSoloMatch({
      scenarioId: 0,
      characterIds: ["clovis", "nelly"],
      difficulty: "normal",
      seed: 101,
    });

    // Simula um save antigo da Missão 0 com ordem/rotação de tiles anterior à correção
    const stalePlacements = solo.match.board.placements.map((p, idx) =>
      idx === 0
        ? { ...p, tileDefId: "4V", rotation: 0 as const }
        : { ...p, tileDefId: "9R", rotation: 90 as const },
    );
    const staleBoardState: SoloMatchState = {
      ...solo,
      match: {
        ...solo.match,
        board: {
          ...solo.match.board,
          placements: stalePlacements,
        },
      },
    };

    assert.equal(isSoloMatchCompatibleWith3x3Grid(staleBoardState), false);
    storage.setItem(
      SOLO_STORAGE_KEY,
      serializeSoloMatch(staleBoardState, "2026-12-20T08:00:00.000Z"),
    );

    assert.equal(loadSoloMatch(storage), null);
    assert.equal(storage.getItem(SOLO_STORAGE_KEY), null);
  });

  it("garante entre 1 e 6 sobreviventes ao alternar seleção", () => {
    // Não remove o último sobrevivente
    assert.deepEqual(toggleSoloCharacterSelection(["clovis"], "clovis"), ["clovis"]);

    // Adiciona segundo sobrevivente
    assert.deepEqual(toggleSoloCharacterSelection(["clovis"], "nelly"), ["clovis", "nelly"]);

    // Remove sobrevivente quando há mais de 1
    assert.deepEqual(toggleSoloCharacterSelection(["clovis", "nelly"], "clovis"), ["nelly"]);

    // Respeita limite máximo de 6
    const full = SOLO_PARTY_PRESETS.find((p) => p.count === 6)!.characterIds;
    assert.equal(full.length, 6);
    assert.deepEqual(toggleSoloCharacterSelection(full, "extra", 6), full);
  });
});
