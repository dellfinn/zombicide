import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSoloMatch } from "../../../../../packages/engine/singleplayer/index.ts";
import publicManifestJson from "../../../public/textures/floor/manifest.json" with { type: "json" };
import { parseFloorManifest } from "../../visual/board/floor/catalog.ts";
import {
  deserializeSortedSetKey,
  resolveCachedMatchFloorPlan,
  serializeSortedSetKey,
} from "../floorPlanMemo.ts";

describe("floorPlanMemo — estabilidade referencial entre ações de jogo", () => {
  it("retorna exatamente a mesma instância de BoardFloorPlan em ações que atualizam match", () => {
    const manifest = parseFloorManifest(publicManifestJson);
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis", "nelly", "baldric"],
      difficulty: "normal",
      seed: 2026,
    });

    const firstPlan = resolveCachedMatchFloorPlan(solo.match, manifest);

    // Simula ações que criam um novo objeto `match` (movimento, barulho, turno, abertura de porta)
    const matchAfterMove = {
      ...solo.match,
      round: solo.match.round + 1,
      noiseByZone: { ...solo.match.noiseByZone, "t2:w": 1 },
    };
    const matchAfterDoor = {
      ...matchAfterMove,
      navigation: {
        ...matchAfterMove.navigation,
        graph: {
          ...matchAfterMove.navigation.graph,
          doors: Object.fromEntries(
            Object.entries(matchAfterMove.navigation.graph.doors).map(([id, door]) => [
              id,
              { ...door, state: "open" as const },
            ]),
          ),
        },
      },
    };

    const planAfterMove = resolveCachedMatchFloorPlan(matchAfterMove, manifest);
    const planAfterDoor = resolveCachedMatchFloorPlan(matchAfterDoor, manifest);

    assert.equal(planAfterMove, firstPlan, "Movimento/barulho não pode recriar o BoardFloorPlan");
    assert.equal(planAfterDoor, firstPlan, "Abertura de porta não pode recriar o BoardFloorPlan");
  });

  it("recalcula o BoardFloorPlan quando o tabuleiro ou o manifest muda", () => {
    const manifestA = parseFloorManifest(publicManifestJson);
    const manifestB = parseFloorManifest(publicManifestJson);
    const soloA = createSoloMatch({
      scenarioId: 1,
      characterIds: ["clovis", "nelly"],
      difficulty: "normal",
      seed: 101,
    });
    const soloB = createSoloMatch({
      scenarioId: 2,
      characterIds: ["clovis", "nelly"],
      difficulty: "normal",
      seed: 102,
    });

    const planA = resolveCachedMatchFloorPlan(soloA.match, manifestA);
    const planAWithNewManifest = resolveCachedMatchFloorPlan(soloA.match, manifestB);
    const planB = resolveCachedMatchFloorPlan(soloB.match, manifestA);

    assert.notEqual(planAWithNewManifest, planA);
    assert.notEqual(planB, planA);
  });

  it("serializa e desserializa conjuntos de salas escuras de forma determinística", () => {
    const setA = new Set(["t2:c", "t0:nw", "t1:e"]);
    const setB = new Set(["t1:e", "t2:c", "t0:nw"]);
    const keyA = serializeSortedSetKey(setA);
    const keyB = serializeSortedSetKey(setB);

    assert.equal(keyA, keyB);
    assert.deepEqual([...deserializeSortedSetKey(keyA)], ["t0:nw", "t1:e", "t2:c"]);
    assert.equal(serializeSortedSetKey(new Set()), "");
    assert.equal(deserializeSortedSetKey("").size, 0);
  });
});
