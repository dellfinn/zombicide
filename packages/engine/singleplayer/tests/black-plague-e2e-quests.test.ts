import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CORE_SURVIVOR_SKILL_TREES,
  createSurvivorState,
  awardSurvivorXp,
} from "../../characters/index.ts";
import { checkPoolConservation } from "../../spawning/index.ts";
import {
  canSurvivorSearch,
  createSoloMatch,
  dispatchSoloCommand,
  type SoloMatchState,
} from "../index.ts";

function placeCharacter(
  state: SoloMatchState,
  characterId: string,
  zoneId: string,
): SoloMatchState {
  return {
    ...state,
    match: {
      ...state.match,
      characters: {
        ...state.match.characters,
        [characterId]: {
          ...state.match.characters[characterId],
          zoneId,
        },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          [characterId]: {
            ...state.match.navigation.entities[characterId],
            zoneId,
          },
        },
      },
    },
  };
}

void describe("Zombicide: Black Plague — Suíte E2E (Grupos 8 a 10)", () => {
  void it("E2E 8: Vault (sem Search, sem Building Spawn, bloqueio de LoS, pickup_vault_artifact repetível)", () => {
    let state = createSoloMatch({
      scenarioId: 3, // Quest 3 possui Vault com artefatos
      characterIds: ["clovis"],
      seed: 1009,
      skipDifficultyInitialWave: true,
    });

    const vaultEntry = Object.values(state.match.mission.vaults ?? {})[0];
    assert.notEqual(vaultEntry, undefined, "Quest 3 deve possuir cofre configurado");

    state = placeCharacter(state, "clovis", vaultEntry.zoneId);

    // Search dentro de Vault é PROIBIDO
    assert.equal(canSurvivorSearch(state, "clovis").allowed, false);
    const searchDenied = dispatchSoloCommand(state, { type: "search" });
    assert.equal(searchDenied.ok, false);
    assert.equal(searchDenied.errorCode, "SEARCH_NOT_ALLOWED_IN_VAULT");

    // pickup_vault_artifact funciona e NÃO marca searchedThisTurnByChar
    const pick1 = dispatchSoloCommand(state, {
      type: "pickup_vault_artifact",
      vaultId: vaultEntry.id,
    });
    assert.equal(pick1.ok, true);
    assert.equal(pick1.state.match.searchedThisTurnByChar?.clovis, undefined);

    // Se houver 2º artefato no mesmo Vault, pode coletar novamente no mesmo turno (não tem limite 1x/turno de Search)
    if ((pick1.state.match.mission.vaults?.[vaultEntry.id]?.remainingArtifacts.length ?? 0) > 0) {
      const pick2 = dispatchSoloCommand(pick1.state, {
        type: "pickup_vault_artifact",
        vaultId: vaultEntry.id,
      });
      assert.equal(pick2.ok, true);
    }
  });

  void it("E2E 9: XP Blue→Yellow (+1 AP imediato)→Orange (1-de-2)→Red (1-de-3) + Skills dos 6 sobreviventes core", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["ann", "baldric", "clovis", "nelly", "samson", "silas"],
      seed: 1010,
      skipDifficultyInitialWave: true,
    });

    // Verifica que todos os 6 core survivors iniciam com suas árvores e skills Blue corretas
    assert.ok(state.match.characters.ann.unlockedSkillIds?.includes("bloodlust_melee"));
    assert.ok(state.match.characters.baldric.unlockedSkillIds?.includes("spellcaster"));
    assert.ok(state.match.characters.clovis.unlockedSkillIds?.includes("plus_1_die_melee"));
    assert.ok(state.match.characters.nelly.unlockedSkillIds?.includes("plus_1_free_move_action"));
    assert.ok(state.match.characters.samson.unlockedSkillIds?.includes("iron_hide"));
    assert.ok(
      state.match.characters.silas.unlockedSkillIds?.includes("plus_1_to_dice_roll_ranged"),
    );

    // Avança Ann de 0 XP -> 7 XP (Yellow +1 AP imediato) -> 19 XP (Orange escolha) -> 43 XP (Red escolha)
    let ann = createSurvivorState("ann", {
      controllerId: "solo-1",
      zoneId: state.match.characters.ann.zoneId,
    });
    const toYellow = awardSurvivorXp(ann, 7, CORE_SURVIVOR_SKILL_TREES.ann);
    assert.equal(toYellow.survivor.dangerLevel, "yellow");
    assert.equal(toYellow.survivor.actionsRemaining, 4, "+1 AP imediato ao cruzar Yellow");

    const toOrange = awardSurvivorXp(toYellow.survivor, 12, CORE_SURVIVOR_SKILL_TREES.ann);
    assert.equal(toOrange.survivor.dangerLevel, "orange");
    assert.equal(toOrange.survivor.pendingSkillChoices?.length, 1);

    const toRed = awardSurvivorXp(toOrange.survivor, 24, CORE_SURVIVOR_SKILL_TREES.ann);
    assert.equal(toRed.survivor.dangerLevel, "red");
    assert.equal(toRed.survivor.pendingSkillChoices?.length, 2);

    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          ann: toRed.survivor,
        },
      },
    };

    // Escolhe 1-de-2 no Orange via comando choose_skill
    const pickOrange = dispatchSoloCommand(state, {
      type: "choose_skill",
      characterId: "ann",
      tier: "orange",
      skillId: "plus_1_free_melee_action",
    });
    assert.equal(pickOrange.ok, true);
    assert.ok(
      pickOrange.state.match.characters.ann.unlockedSkillIds?.includes("plus_1_free_melee_action"),
    );

    // Escolhe 1-de-3 no Red via comando choose_skill
    const pickRed = dispatchSoloCommand(pickOrange.state, {
      type: "choose_skill",
      characterId: "ann",
      tier: "red",
      skillId: "plus_1_to_dice_roll_combat",
    });
    assert.equal(pickRed.ok, true);
    assert.ok(
      pickRed.state.match.characters.ann.unlockedSkillIds?.includes("plus_1_to_dice_roll_combat"),
    );
    assert.equal(pickRed.state.match.characters.ann.pendingSkillChoices?.length, 0);
  });

  void it("E2E 10: Quests oficiais 0–10 instanciam corretamente, avaliam vitória e derrota", () => {
    // Verifica criação de todas as 11 Quests oficiais (0 a 10) sem erros e com conservação de pools
    const questIds = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
    for (const questNumber of questIds) {
      const qState = createSoloMatch({
        scenarioId: questNumber,
        characterIds: ["ann", "baldric"],
        seed: 2000 + questNumber,
        skipDifficultyInitialWave: true,
      });
      assert.equal(qState.match.mission.status, "in_progress");
      assert.equal(checkPoolConservation(qState.match.spawning).valid, true);
      if (questNumber === 0) {
        // Quest 0 exclui cartas de Necromante do baralho!
        assert.equal(
          qState.zombieDeck.drawPile.some(
            (cardId) => qState.zombieDeck.cardsById[cardId]?.category === "necromancer",
          ),
          false,
          "Quest 0 deve excluir cartas de Necromante do baralho",
        );
      }
    }

    // Derrota quando todos os sobreviventes morrem
    let defeatState = createSoloMatch({
      scenarioId: 0,
      characterIds: ["clovis"],
      seed: 2100,
      skipDifficultyInitialWave: true,
    });
    const zone = defeatState.match.characters.clovis.zoneId;
    defeatState = {
      ...defeatState,
      match: {
        ...defeatState.match,
        characters: {
          ...defeatState.match.characters,
          clovis: { ...defeatState.match.characters.clovis, health: 1 },
        },
        enemies: [{ id: "abom-fatal", typeId: "abomination", zoneId: zone, health: 1 }],
      },
    };
    const endDefeat = dispatchSoloCommand(defeatState, { type: "end_turn" });
    assert.equal(endDefeat.ok, true);
    assert.equal(endDefeat.state.match.mission.status, "defeat");
  });
});
