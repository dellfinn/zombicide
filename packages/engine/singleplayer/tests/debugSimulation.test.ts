import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEBUG_SCENARIO_PRESETS,
  createDebugScenarioPreset,
  debugClearEnemiesInZone,
  debugDrawSpawnCard,
  debugMoveEnemy,
  debugMoveSurvivor,
  debugRemoveEnemy,
  debugRunEndPhase,
  debugRunFullRoundEnd,
  debugRunSpawnStep,
  debugRunZombieActivationStep,
  debugRunZombieAttackStep,
  debugRunZombieMoveStep,
  debugSetSurvivorHealth,
  debugSetSurvivorXp,
  debugSetZoneNoise,
  debugSpawnEnemy,
  formatZombieCardEffect,
  getDebugInvariants,
  stackZombieDeckTop,
} from "../debugSimulation.ts";
import { BLACK_PLAGUE_ZOMBIE_DECK } from "../../spawning/index.ts";

void describe("Debug Gameplay Loop Simulator (packages/engine/singleplayer/debugSimulation)", () => {
  void it("cria todos os presets de validação preservando invariantes de conservação", () => {
    assert.ok(DEBUG_SCENARIO_PRESETS.length >= 7);

    for (const preset of DEBUG_SCENARIO_PRESETS) {
      const res = createDebugScenarioPreset(preset.id, {
        scenarioId: 4,
        seed: 2026,
      });
      assert.equal(res.ok, true, `Preset ${preset.id} deveria inicializar com sucesso`);
      const inv = getDebugInvariants(res.state);
      assert.equal(
        inv.poolValid,
        true,
        `Pool inválido no preset ${preset.id}: ${inv.poolViolations.join(", ")}`,
      );
      assert.equal(
        inv.zombieDeckValid,
        true,
        `Zombie deck inválido no preset ${preset.id}: ${inv.zombieDeckViolations.join(", ")}`,
      );
      assert.equal(inv.inventoryValid, true, `Inventário inválido no preset ${preset.id}`);
      assert.ok(res.events.length > 0, `Preset ${preset.id} deve emitir evento inicial`);
    }
  });

  void it("empilha cartas escolhidas (Z01–Z54) no topo do Zombie Deck preservando exatamente 54 cartas", () => {
    const base = createDebugScenarioPreset("standard", { scenarioId: 4, seed: 42 }).state;
    const stacked = stackZombieDeckTop(base, ["Z47", "Z41", "Z13"]);

    assert.equal(stacked.ok, true);
    assert.equal(stacked.state.zombieDeck.drawPile[0], "Z47");
    assert.equal(stacked.state.zombieDeck.drawPile[1], "Z41");
    assert.equal(stacked.state.zombieDeck.drawPile[2], "Z13");
    assert.equal(stacked.state.match.revision, base.match.revision + 1);

    const inv = getDebugInvariants(stacked.state);
    assert.equal(inv.zombieDeckValid, true);
    assert.equal(inv.zombieDeckTotal, 54);
  });

  void it("simula ataque de zumbi letal, morte de sobrevivente, descarte de inventário e derrota", () => {
    const setup = createDebugScenarioPreset("zombie_attack_lethal", {
      scenarioId: 4,
      seed: 101,
      characterIds: ["clovis"],
    });
    assert.equal(setup.ok, true);

    const charId = setup.state.match.participants[0].characterId;
    assert.equal(setup.state.match.characters[charId].health, 1);

    const step = debugRunZombieActivationStep(setup.state);
    assert.equal(step.ok, true);
    assert.ok(
      step.enemyAttacks.length > 0,
      "Deve registrar ataque de zumbi na zona do sobrevivente",
    );
    assert.ok(
      step.newlyDeadSurvivorIds.includes(charId),
      "Sobrevivente com 1 HP atingido por Abominação/zumbi deve morrer",
    );
    assert.equal(step.state.match.characters[charId].health, 0);
    assert.equal(step.state.match.mission.status, "defeat");

    // Conservação de equipamentos após morte (cartas foram para descarte)
    const inv = getDebugInvariants(step.state);
    assert.equal(inv.inventoryValid, true);
    assert.equal(inv.poolValid, true);
  });

  void it("simula zumbi andando em direção ao sobrevivente e registra enemyMoves", () => {
    const setup = createDebugScenarioPreset("zombie_movement_and_split", {
      scenarioId: 4,
      seed: 202,
    });
    assert.equal(setup.ok, true);

    const step = debugRunZombieActivationStep(setup.state);
    assert.equal(step.ok, true);
    assert.ok(step.enemyMoves.length > 0, "Ao menos 1 zumbi deve se mover durante a ativação");
    for (const mv of step.enemyMoves) {
      assert.notEqual(mv.fromZoneId, mv.toZoneId);
    }
    const inv = getDebugInvariants(step.state);
    assert.equal(inv.poolValid, true);
  });

  void it("simula compra isolada de carta de spawn escolhida pelo usuário e Double Spawn", () => {
    const base = createDebugScenarioPreset("standard", { scenarioId: 4, seed: 303 }).state;
    const spawnZone = base.match.spawnZones[0];

    // Compra carta padrão Z08 (Blue: 3 walkers)
    const drawStandard = debugDrawSpawnCard(base, {
      zoneId: spawnZone,
      forcedCardId: "Z08",
    });
    assert.equal(drawStandard.ok, true);
    assert.equal(drawStandard.drawnCards.length, 1);
    assert.equal(drawStandard.drawnCards[0].card.id, "Z08");
    assert.equal(drawStandard.spawnedEnemies.length, 3);
    assert.equal(getDebugInvariants(drawStandard.state).zombieDeckValid, true);
    assert.equal(getDebugInvariants(drawStandard.state).poolValid, true);

    // Compra carta de Necromante Z41
    const drawNecro = debugDrawSpawnCard(drawStandard.state, {
      zoneId: spawnZone,
      forcedCardId: "Z41",
    });
    assert.equal(drawNecro.ok, true);
    assert.ok(
      drawNecro.spawnedEnemies.some((e) => e.typeId === "necromancer"),
      "Carta Z41 deve spawnar um Necromante",
    );
    assert.equal(getDebugInvariants(drawNecro.state).zombieDeckValid, true);
  });

  void it("executa Step 2 (Spawn Step) com Double Spawn encadeado e Extra Activation no nível Yellow", () => {
    const setup = createDebugScenarioPreset("double_spawn_chain", {
      scenarioId: 4,
      seed: 404,
    });
    assert.equal(setup.ok, true);

    const spawnRes = debugRunSpawnStep(setup.state);
    assert.equal(spawnRes.ok, true);
    assert.ok(
      spawnRes.drawnCards.length >= 3,
      "Double Spawn deve comprar múltiplas cartas na sequência",
    );
    assert.ok(
      spawnRes.events.some((e) => e.title.includes("Double Spawn") || e.detail.includes("dobro")),
      "Deve registrar evento de Double Spawn",
    );
    assert.equal(getDebugInvariants(spawnRes.state).zombieDeckValid, true);
    assert.equal(getDebugInvariants(spawnRes.state).poolValid, true);

    // Extra activation no nível Yellow
    const extraSetup = createDebugScenarioPreset("extra_activation", {
      scenarioId: 4,
      seed: 405,
    });
    const extraRes = debugRunSpawnStep(extraSetup.state);
    assert.equal(extraRes.ok, true);
    assert.ok(
      extraRes.extraActivations.length > 0,
      "Extra Activation no nível Yellow deve disparar ativação extra",
    );
  });

  void it("executa Step 3 (End Phase) e Fim de Rodada Completo via motor real", () => {
    const base = createDebugScenarioPreset("standard", { scenarioId: 4, seed: 505 }).state;
    const startRound = base.match.round;
    const startRev = base.match.revision;

    const noisy = debugSetZoneNoise(base, base.match.spawnZones[0], 3);
    assert.equal(noisy.state.match.noiseByZone?.[base.match.spawnZones[0]], 3);

    const endPhase = debugRunEndPhase(noisy.state);
    assert.equal(endPhase.ok, true);
    assert.equal(endPhase.state.match.round, startRound + 1);
    assert.ok(endPhase.state.match.revision > startRev);
    assert.deepEqual(endPhase.state.match.noiseByZone, {});

    // Agora testa fim de rodada completo
    const full = debugRunFullRoundEnd(base);
    assert.equal(full.ok, true);
    assert.equal(full.state.match.round, startRound + 1);
    assert.ok(full.drawnCards.length > 0, "Fim de rodada completo deve comprar cartas de spawn");
    assert.ok(full.state.lastRoundResolution !== null);
    const inv = getDebugInvariants(full.state);
    assert.equal(inv.poolValid, true);
    assert.equal(inv.zombieDeckValid, true);
    assert.equal(inv.inventoryValid, true);
  });

  void it("permite spawn manual, remoção, teleporte, ajuste de vida e XP/nível de perigo", () => {
    const base = createDebugScenarioPreset("standard", { scenarioId: 4, seed: 606 }).state;
    const charId = base.match.participants[0].characterId;
    const zones = Object.keys(base.match.navigation.graph.zones);
    const targetZone = zones.at(-1);
    assert.ok(targetZone !== undefined);

    // Spawn manual
    const spawned = debugSpawnEnemy(base, { typeId: "fatty", zoneId: targetZone, count: 2 });
    assert.equal(spawned.ok, true);
    assert.equal(spawned.spawnedEnemies.length, 2);
    assert.equal(getDebugInvariants(spawned.state).poolValid, true);

    // Teleporte de inimigo e sobrevivente
    const movedEnemy = debugMoveEnemy(spawned.state, spawned.spawnedEnemies[0].id, zones[0]);
    assert.equal(movedEnemy.ok, true);
    assert.equal(
      movedEnemy.state.match.enemies.find((e) => e.id === spawned.spawnedEnemies[0].id)?.zoneId,
      zones[0],
    );

    const movedHero = debugMoveSurvivor(movedEnemy.state, charId, targetZone);
    assert.equal(movedHero.ok, true);
    assert.equal(movedHero.state.match.characters[charId].zoneId, targetZone);

    // Remover inimigo devolve para reserva
    const removed = debugRemoveEnemy(movedHero.state, spawned.spawnedEnemies[0].id);
    assert.equal(removed.ok, true);
    assert.equal(getDebugInvariants(removed.state).poolValid, true);

    // Ajustar XP -> Red (43 XP) e voltar -> Blue (0 XP)
    const redXp = debugSetSurvivorXp(removed.state, charId, 43);
    assert.equal(redXp.ok, true);
    assert.equal(redXp.state.match.characters[charId].dangerLevel, "red");

    const blueXp = debugSetSurvivorXp(redXp.state, charId, 0);
    assert.equal(blueXp.ok, true);
    assert.equal(blueXp.state.match.characters[charId].dangerLevel, "blue");

    // Ferir e curar sobrevivente
    const hurt = debugSetSurvivorHealth(blueXp.state, charId, 1);
    assert.equal(hurt.state.match.characters[charId].health, 1);

    const healed = debugSetSurvivorHealth(hurt.state, charId, 3);
    assert.equal(healed.state.match.characters[charId].health, 3);
  });

  void it("formata efeitos das cartas de Zumbi em PT-BR para os 4 níveis de perigo", () => {
    const z01 = BLACK_PLAGUE_ZOMBIE_DECK.find((c) => c.id === "Z01")!;
    const z37 = BLACK_PLAGUE_ZOMBIE_DECK.find((c) => c.id === "Z37")!;
    const z41 = BLACK_PLAGUE_ZOMBIE_DECK.find((c) => c.id === "Z41")!;
    const z47 = BLACK_PLAGUE_ZOMBIE_DECK.find((c) => c.id === "Z47")!;

    assert.match(formatZombieCardEffect(z01, "blue"), /Nenhum/i);
    assert.match(formatZombieCardEffect(z01, "yellow"), /2×.*Corredor/i);
    assert.match(formatZombieCardEffect(z37, "blue"), /ignorado|sem efeito/i);
    assert.match(formatZombieCardEffect(z37, "yellow"), /Ativação extra/i);
    assert.match(formatZombieCardEffect(z41, "blue"), /Necromante/i);
    assert.match(formatZombieCardEffect(z47, "blue"), /Entrada em dobro/i);
  });

  void it("limpa zumbis de uma zona preservando conservação de pool e registra enemyMoves no fim de rodada completo", () => {
    const base = createDebugScenarioPreset("zombie_movement_and_split", {
      scenarioId: 4,
      seed: 707,
    }).state;
    const heroZone = base.match.characters[base.match.participants[0].characterId].zoneId;

    const spawned = debugSpawnEnemy(base, { typeId: "walker", zoneId: heroZone, count: 2 });
    assert.equal(spawned.ok, true);
    assert.equal(
      spawned.state.match.enemies.filter((e) => e.health > 0 && e.zoneId === heroZone).length,
      2,
    );

    const cleared = debugClearEnemiesInZone(spawned.state, heroZone);
    assert.equal(cleared.ok, true);
    assert.equal(
      cleared.state.match.enemies.filter((e) => e.health > 0 && e.zoneId === heroZone).length,
      0,
    );
    assert.equal(getDebugInvariants(cleared.state).poolValid, true);

    const full = debugRunFullRoundEnd(cleared.state);
    assert.equal(full.ok, true);
    assert.ok(
      full.enemyMoves.length > 0,
      "Fim de rodada completo deve registrar movimentos de zumbis",
    );
    assert.ok(
      Array.isArray(full.state.lastRoundResolution?.enemyMoves) &&
        full.state.lastRoundResolution.enemyMoves.length > 0,
      "lastRoundResolution deve expor enemyMoves para a coreografia 3D",
    );
  });

  void it("permite ativar ataque de zumbis e movimento de zumbis separadamente sem interferir um no outro", () => {
    const base = createDebugScenarioPreset("zombie_movement_and_split", {
      scenarioId: 4,
      seed: 808,
    }).state;
    const heroId = base.match.participants[0].characterId;
    const heroZone = base.match.characters[heroId].zoneId;

    const remoteBefore = base.match.enemies
      .filter((e) => e.health > 0 && e.zoneId !== heroZone)
      .map((e) => ({ id: e.id, zoneId: e.zoneId }));
    assert.ok(remoteBefore.length > 0, "Preset deve conter zumbis fora da zona do herói");

    // Spawna 1 walker na zona do herói para existir tanto ataque quanto movimento possível
    const withAttacker = debugSpawnEnemy(base, {
      typeId: "walker",
      zoneId: heroZone,
      count: 1,
    }).state;
    const healthBefore = Object.values(withAttacker.match.characters).reduce(
      (acc, c) => acc + c.health,
      0,
    );

    // 1) Só Dar Dano: ataca, mas não move zumbis distantes
    const attackOnly = debugRunZombieAttackStep(withAttacker);
    assert.equal(attackOnly.ok, true);
    assert.ok(attackOnly.enemyAttacks.length > 0, "Modo attacks_only deve registrar ataques");
    assert.equal(attackOnly.enemyMoves.length, 0, "Modo attacks_only não deve mover zumbis");
    const healthAfterAttack = Object.values(attackOnly.state.match.characters).reduce(
      (acc, c) => acc + c.health,
      0,
    );
    assert.ok(
      healthAfterAttack < healthBefore,
      "Ataque isolado deve causar dano aos sobreviventes",
    );
    for (const remote of remoteBefore) {
      const after = attackOnly.state.match.enemies.find((e) => e.id === remote.id);
      assert.equal(
        after?.zoneId,
        remote.zoneId,
        "Zumbi distante deve permanecer na mesma zona no modo attacks_only",
      );
    }
    assert.equal(getDebugInvariants(attackOnly.state).poolValid, true);

    // 2) Só Andar: move zumbis distantes, mas não causa dano
    const moveOnly = debugRunZombieMoveStep(withAttacker);
    assert.equal(moveOnly.ok, true);
    assert.ok(moveOnly.enemyMoves.length > 0, "Modo moves_only deve registrar movimentos");
    assert.equal(moveOnly.enemyAttacks.length, 0, "Modo moves_only não deve registrar ataques");
    const healthAfterMove = Object.values(moveOnly.state.match.characters).reduce(
      (acc, c) => acc + c.health,
      0,
    );
    assert.equal(
      healthAfterMove,
      healthBefore,
      "Movimento isolado não deve causar dano aos sobreviventes",
    );
    assert.equal(getDebugInvariants(moveOnly.state).poolValid, true);
  });
});
