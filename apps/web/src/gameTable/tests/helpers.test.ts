import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSoloMatch } from "../../../../../packages/engine/singleplayer/index.ts";
import {
  buildActiveTurnFocusKey,
  buildCombatDiceRoll,
  computeCombinedZoneBounds,
  computeEnemyMovements,
  hordeNotice,
  resolveSurvivorPathWaypoints,
  wrapInitialMatchAsSoloState,
} from "../helpers.ts";

describe("gameTable/helpers (Camada 1)", () => {
  it("buildCombatDiceRoll formata título, subtítulo e resumo de combate com ou sem skill", () => {
    const roll = buildCombatDiceRoll(
      {
        attackId: "atk-1",
        attackerName: "Clovis",
        weaponName: "Espada",
        targetName: "Lerdo",
        rolls: [4, 6, 2],
        accuracy: 4,
        hits: 2,
        totalDamage: 2,
        enemyDefeated: true,
        targetEnemyId: "e-1",
        xpGained: 1,
      },
      "Sede de Sangue",
    );

    assert.equal(roll.id, "atk-1");
    assert.equal(roll.hits, 2);
    assert.match(roll.title ?? "", /Clovis atacou Lerdo com Espada/);
    assert.match(roll.subtitle, /Sede de Sangue/);
    assert.equal(roll.combatSummary?.eliminatedCount, 1);
    assert.deepEqual(roll.combatSummary?.eliminatedNames, ["Lerdo"]);
  });

  it("computeEnemyMovements detecta apenas inimigos vivos que trocaram de zona", () => {
    const prev = [
      { id: "z1", typeId: "walker" as const, zoneId: "A", health: 1 },
      { id: "z2", typeId: "runner" as const, zoneId: "B", health: 1 },
      { id: "z3", typeId: "fatty" as const, zoneId: "C", health: 0 },
    ];
    const next = [
      { id: "z1", typeId: "walker" as const, zoneId: "B", health: 1 },
      { id: "z2", typeId: "runner" as const, zoneId: "B", health: 1 },
      { id: "z3", typeId: "fatty" as const, zoneId: "D", health: 0 },
    ];
    assert.deepEqual(computeEnemyMovements(prev, next), { z1: "A" });
  });

  it("computeCombinedZoneBounds calcula a caixa envoltória combinada de múltiplas zonas", () => {
    const bounds = computeCombinedZoneBounds(["z1", "z2", "inexistente"], {
      z1: { zoneId: "z1", tileId: "T1", center: [0, 0.2, 0], width: 2, depth: 2 },
      z2: { zoneId: "z2", tileId: "T1", center: [4, 0.2, 2], width: 2, depth: 2 },
    });
    assert.ok(bounds !== null);
    assert.equal(bounds.zoneId, "z1+z2+inexistente");
    assert.deepEqual(bounds.center, [2, 0.2, 1]);
    assert.equal(bounds.width, 6);
    assert.equal(bounds.depth, 4);
    assert.equal(computeCombinedZoneBounds(["nope"], {}), null);
  });

  it("wrapInitialMatchAsSoloState preserva o PlayableMatchState original", () => {
    const base = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis", "nelly"],
      difficulty: "normal",
      seed: 123,
    });
    const wrapped = wrapInitialMatchAsSoloState(base.match);
    assert.equal(wrapped.match, base.match);
    assert.equal(wrapped.match.scenarioNumber, 4);
  });

  it("hordeNotice agrega dano por sobrevivente e resume ataques e reforços", () => {
    const base = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis"],
      difficulty: "normal",
      seed: 123,
    });
    const text = hordeNotice(
      {
        roundCompleted: 2,
        nextRound: 3,
        activatedEnemyCount: 3,
        enemyMoves: [],
        enemyAttacks: [
          {
            enemyId: "e1",
            targetSurvivorId: "clovis",
            zoneId: "z1",
            damageApplied: 1,
            remainingHealth: 2,
          },
          {
            enemyId: "e2",
            targetSurvivorId: "clovis",
            zoneId: "z1",
            damageApplied: 1,
            remainingHealth: 1,
          },
        ],
        extinguishedLights: [],
        spawnedEnemies: [{ id: "e3", typeId: "walker", zoneId: "z1" }],
        extraActivations: [],
        pressureLevel: 0,
        missionStatus: "in_progress",
      },
      base.match,
    );
    assert.match(text, /Horda · Rodada 2/);
    assert.match(text, /−2 PV/);
    assert.match(text, /2 ataque\(s\)/);
    assert.match(text, /1 reforço\(s\)/);
  });

  it("resolveSurvivorPathWaypoints gera waypoints intermediários em Y=0 para movimento multi-zona sem cortar diagonal", () => {
    const zoneBounds = {
      "t0:nw": {
        zoneId: "t0:nw",
        tileId: "t0",
        center: [-4, 0.16, -2] as const,
        width: 2,
        depth: 2,
      },
      "t0:n": { zoneId: "t0:n", tileId: "t0", center: [-2, 0.16, -2] as const, width: 2, depth: 2 },
      "t0:c": { zoneId: "t0:c", tileId: "t0", center: [-2, 0.16, 0] as const, width: 2, depth: 2 },
      "t0:s": { zoneId: "t0:s", tileId: "t0", center: [-2, 0.16, 2] as const, width: 2, depth: 2 },
    };

    // Movimento de 2 passos em L (diagonal): passa pelo centro de t0:n antes do slot final em t0:c
    const waypoints2 = resolveSurvivorPathWaypoints(["t0:n", "t0:c"], "t0:c", zoneBounds);
    assert.deepEqual(waypoints2, [[-2, 0, -2]]);

    // Movimento de 3 passos: passa pelos centros intermediários na ordem exata
    const waypoints3 = resolveSurvivorPathWaypoints(["t0:n", "t0:c", "t0:s"], "t0:s", zoneBounds);
    assert.deepEqual(waypoints3, [
      [-2, 0, -2],
      [-2, 0, 0],
    ]);

    // Movimento de 1 passo ou zona atual divergente: não gera waypoints intermediários
    assert.equal(resolveSurvivorPathWaypoints(["t0:n"], "t0:n", zoneBounds), undefined);
    assert.equal(resolveSurvivorPathWaypoints(["t0:n", "t0:c"], "t0:s", zoneBounds), undefined);
    assert.equal(resolveSurvivorPathWaypoints(undefined, "t0:c", zoneBounds), undefined);
  });

  it("buildActiveTurnFocusKey refoca a câmera ao entrar ou sair de criptas sem mexer em movimentos normais no tabuleiro", () => {
    const onBoardA = buildActiveTurnFocusKey({
      matchId: "m1",
      round: 1,
      activePlayerId: "solo-1",
      activeZoneId: "t0:ne",
    });
    const onBoardB = buildActiveTurnFocusKey({
      matchId: "m1",
      round: 1,
      activePlayerId: "solo-1",
      activeZoneId: "t0:c",
    });
    const inYellowVault = buildActiveTurnFocusKey({
      matchId: "m1",
      round: 1,
      activePlayerId: "solo-1",
      activeZoneId: "vault:yellow",
    });
    const inVioletVault = buildActiveTurnFocusKey({
      matchId: "m1",
      round: 1,
      activePlayerId: "solo-1",
      activeZoneId: "vault:violet",
    });

    assert.equal(onBoardA, onBoardB);
    assert.notEqual(onBoardA, inYellowVault);
    assert.notEqual(inYellowVault, inVioletVault);
  });
});
