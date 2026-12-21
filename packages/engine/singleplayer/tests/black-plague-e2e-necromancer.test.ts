import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSoloMatch, dispatchSoloCommand } from "../index.ts";

void describe("Zombicide: Black Plague — Suíte E2E (Grupo 7)", () => {
  void it("E2E 7: Ciclo completo de Necromante (spawn + token + morte removendo token escolhido; e fuga com 6º token = derrota)", () => {
    // Parte A: Morte do Necromante gera pendingNecromancerKillRewards e remove o Spawn Token escolhido
    let state = createSoloMatch({
      scenarioId: 1,
      characterIds: ["samson"],
      seed: 1007,
      skipDifficultyInitialWave: true,
    });
    const zone = state.match.characters.samson.zoneId;
    const necroTokenId = "spawn-necro-e2e";
    state = {
      ...state,
      spawnTokens: [
        ...state.spawnTokens,
        {
          id: necroTokenId,
          zoneId: zone,
          kind: "necromancer",
          color: "red",
          active: true,
          clockwiseOrder: state.spawnTokens.length,
          ownerNecromancerId: "necro-1",
        },
      ],
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          samson: {
            ...state.match.inventories.samson,
            hands: [{ instanceId: "gs-necro", definitionId: "great-sword" }],
          },
        },
        enemies: [
          {
            id: "necro-1",
            typeId: "necromancer",
            zoneId: zone,
            health: 1,
            entrySpawnZoneId: zone,
            necromancerSpawnTokenId: necroTokenId,
          },
        ],
      },
    };

    // Ataca até eliminar o Necromante (Great Sword 5 dados 5+)
    let killed = false;
    for (let i = 0; i < 3 && !killed; i += 1) {
      const atk = dispatchSoloCommand(state, {
        type: "attack",
        weaponId: "great-sword",
        targetZoneId: zone,
      });
      assert.equal(atk.ok, true);
      state = atk.state;
      if (state.pendingNecromancerKillRewards.includes("necro-1")) {
        killed = true;
      }
    }
    assert.equal(killed, true, "Necromante deve ser eliminado e registrar recompensa pendente");

    const tokensBefore = state.spawnTokens.length;
    const removeRes = dispatchSoloCommand(state, {
      type: "choose_necromancer_spawn_removal",
      tokenId: necroTokenId,
      necromancerId: "necro-1",
    });
    assert.equal(removeRes.ok, true);
    assert.equal(removeRes.state.spawnTokens.length, tokensBefore - 1);
    assert.equal(removeRes.state.pendingNecromancerKillRewards.length, 0);

    // Parte B: Fuga do Necromante quando já existem 6+ Spawn Tokens no tabuleiro => Derrota imediata
    let escapeState = createSoloMatch({
      scenarioId: 1,
      characterIds: ["samson"],
      seed: 1008,
      skipDifficultyInitialWave: true,
    });
    const allZones = Object.keys(escapeState.match.navigation.graph.zones);
    const entryZone = allZones[0];
    const exitZone = allZones[1];
    const sixTokens = Array.from({ length: 6 }, (_, idx) => ({
      id: `tok-${idx}`,
      zoneId: allZones[idx % allZones.length],
      kind: idx === 5 ? ("necromancer" as const) : ("standard" as const),
      color: "red" as const,
      active: true,
      clockwiseOrder: idx,
      ...(idx === 5 ? { ownerNecromancerId: "necro-escape" } : {}),
    }));

    escapeState = {
      ...escapeState,
      spawnTokens: sixTokens,
      match: {
        ...escapeState.match,
        enemies: [
          {
            id: "necro-escape",
            typeId: "necromancer",
            zoneId: exitZone,
            health: 1,
            entrySpawnZoneId: entryZone,
            necromancerSpawnTokenId: "tok-5",
          },
        ],
      },
    };

    const escapeRound = dispatchSoloCommand(escapeState, { type: "end_turn" });
    assert.equal(escapeRound.ok, true);
    assert.equal(
      escapeRound.state.match.mission.status,
      "defeat",
      "Fuga de Necromante com 6+ Spawn Tokens no tabuleiro deve disparar derrota",
    );
  });
});
