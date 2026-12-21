import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createSoloMatch } from "../../../../../../../packages/engine/singleplayer/index.ts";
import type { ScenarioNumber } from "../../../../../../../packages/engine/scenarios/types.ts";
import publicManifestJson from "../../../../../public/textures/floor/manifest.json" with { type: "json" };
import { parseFloorManifest } from "../catalog.ts";
import {
  DEFAULT_GAME_FLOOR_RENDER_MODE,
  buildAssembledBoardFromMatch,
  resolveMatchFloorPlan,
} from "../matchAdapter.ts";
import { validateFloorPlan } from "../validator.ts";

const ALL_SCENARIOS: readonly ScenarioNumber[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe("Game Floor Integration — Substituição dos Chãos em Todos os Cenários (0–10)", () => {
  it("define modular-pbr como modo padrão da mesa 3D do jogo", () => {
    assert.equal(DEFAULT_GAME_FLOOR_RENDER_MODE, "modular-pbr");
  });

  it("gera e valida BoardFloorPlan sem violações para todos os 11 cenários jogáveis usando o manifest.json real", () => {
    const manifest = parseFloorManifest(publicManifestJson);
    assert.equal(manifest.variants.length, 12);
    assert.equal(manifest.decals.length, 6);

    for (const scenarioId of ALL_SCENARIOS) {
      const solo = createSoloMatch({
        scenarioId,
        characterIds: ["baldric", "ann", "silas"],
        difficulty: "normal",
        seed: 2026 + scenarioId * 97,
      });

      const assembled = buildAssembledBoardFromMatch(solo.match);
      const plan = resolveMatchFloorPlan(solo.match, manifest);
      const validation = validateFloorPlan(plan, assembled, manifest);

      assert.equal(
        validation.valid,
        true,
        `Cenário ${scenarioId} (${solo.match.scenarioId}) falhou validação: ${JSON.stringify(validation.violations)}`,
      );
      assert.equal(plan.zones.length, Object.keys(assembled.zonesLayout).length);
      assert.ok(plan.transitions.length > 0, `Cenário ${scenarioId} deve gerar transições`);
    }
  });

  it("mantém o BoardFloorPlan rigorosamente idêntico quando uma porta é aberta durante a partida", () => {
    const manifest = parseFloorManifest(publicManifestJson);
    const solo = createSoloMatch({
      scenarioId: 0,
      characterIds: ["baldric", "ann", "silas"],
      difficulty: "normal",
      seed: 2026,
    });

    const beforePlan = resolveMatchFloorPlan(solo.match, manifest);

    // Simula abertura de todas as portas no grafo (alterando passage/visibility/state, preservando kind='door')
    const openedDoors = Object.fromEntries(
      Object.entries(solo.match.navigation.graph.doors).map(([id, door]) => [
        id,
        { ...door, state: "open" as const },
      ]),
    );
    const openedConnections = Object.fromEntries(
      Object.entries(solo.match.navigation.graph.connections).map(([id, conn]) => [
        id,
        conn.kind === "door"
          ? { ...conn, passage: "open" as const, visibility: "clear" as const }
          : conn,
      ]),
    );

    const matchAfterDoorOpen = {
      ...solo.match,
      navigation: {
        ...solo.match.navigation,
        graph: {
          ...solo.match.navigation.graph,
          doors: openedDoors,
          connections: openedConnections,
        },
      },
    };

    const afterPlan = resolveMatchFloorPlan(matchAfterDoorOpen, manifest);
    assert.deepEqual(afterPlan, beforePlan);
  });
});
