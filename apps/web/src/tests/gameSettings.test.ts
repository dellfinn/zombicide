import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_CHARACTER_CATALOG,
  createPlayableMatch,
  getScenarioSpec,
} from "../../../../packages/engine/scenarios/index.ts";
import {
  DEFAULT_GAME_SETTINGS,
  GAME_SETTINGS_STORAGE_KEY,
  advancePlayableMatchTurn,
  applyActionWithAutoEnd,
  loadGameSettings,
  saveGameSettings,
  shouldAutoEndTurn,
  type SettingsStorageLike,
} from "../gameSettings.ts";

function createMemoryStorage(initial?: Record<string, string>): SettingsStorageLike {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function buildTestMatch() {
  const participants = DEFAULT_CHARACTER_CATALOG.slice(0, 3).map((char, idx) => ({
    playerId: `p${idx + 1}`,
    characterId: char.id,
    displayName: char.name,
  }));
  const match = createPlayableMatch({
    scenarioId: 4,
    seed: 2026,
    participants,
  });
  const spec = getScenarioSpec(4);
  return { match, spec };
}

describe("GameSettings e encerramento automático de turno", () => {
  it("vem ativado por padrão e persiste/restaura corretamente no storage", () => {
    assert.equal(DEFAULT_GAME_SETTINGS.autoEndTurnWhenOutOfActions, true);

    const storage = createMemoryStorage();
    assert.deepEqual(loadGameSettings(storage), DEFAULT_GAME_SETTINGS);

    saveGameSettings({ autoEndTurnWhenOutOfActions: false }, storage);
    assert.deepEqual(loadGameSettings(storage), {
      ...DEFAULT_GAME_SETTINGS,
      autoEndTurnWhenOutOfActions: false,
    });

    const corruptStorage = createMemoryStorage({
      [GAME_SETTINGS_STORAGE_KEY]: "{invalid-json",
    });
    assert.deepEqual(loadGameSettings(corruptStorage), DEFAULT_GAME_SETTINGS);
  });

  it("persiste, restaura e valida novas opções de FPS, DPR, pós-processamento e contador de FPS", async () => {
    const { resolveEffectiveAntialias, resolveEffectiveDprRange, resolveEffectiveReducedMotion } =
      await import("../gameSettings.ts");

    const storage = createMemoryStorage();
    saveGameSettings(
      {
        autoEndTurnWhenOutOfActions: true,
        fpsLimit: 60,
        maxDpr: 1,
        adaptiveDpr: false,
        enableBloom: false,
        enableAO: false,
        enableFilmGrain: false,
        antialias: "on",
        reducedMotion: "on",
        showFpsCounter: true,
      },
      storage,
    );

    const loaded = loadGameSettings(storage);
    assert.equal(loaded.fpsLimit, 60);
    assert.equal(loaded.maxDpr, 1);
    assert.equal(loaded.adaptiveDpr, false);
    assert.equal(loaded.enableBloom, false);
    assert.equal(loaded.enableAO, false);
    assert.equal(loaded.enableFilmGrain, false);
    assert.equal(loaded.antialias, "on");
    assert.equal(loaded.reducedMotion, "on");
    assert.equal(loaded.showFpsCounter, true);

    assert.deepEqual(resolveEffectiveDprRange("high", "auto"), [1, 1.5]);
    assert.deepEqual(resolveEffectiveDprRange("high", 1), [1, 1]);
    assert.deepEqual(resolveEffectiveDprRange("low", 2), [1, 2]);
    assert.equal(resolveEffectiveAntialias("high", "auto"), false);
    assert.equal(resolveEffectiveAntialias("low", "auto"), true);
    assert.equal(resolveEffectiveAntialias("high", "on"), true);
    assert.equal(resolveEffectiveReducedMotion(false, "system"), false);
    assert.equal(resolveEffectiveReducedMotion(false, "on"), true);
    assert.equal(resolveEffectiveReducedMotion(true, "off"), false);

    // Valores inválidos no storage caem nos defaults seguros
    const badValuesStorage = createMemoryStorage({
      [GAME_SETTINGS_STORAGE_KEY]: JSON.stringify({
        fpsLimit: 999,
        maxDpr: 8,
        antialias: "ultra",
        reducedMotion: "maybe",
      }),
    });
    const sanitized = loadGameSettings(badValuesStorage);
    assert.equal(sanitized.fpsLimit, "auto");
    assert.equal(sanitized.maxDpr, "auto");
    assert.equal(sanitized.antialias, "auto");
    assert.equal(sanitized.reducedMotion, "system");
  });

  it("encerra o turno automaticamente quando as ações do personagem ativo chegam a 0 e a opção está ativa", () => {
    const { match, spec } = buildTestMatch();
    const firstParticipant = match.participants[0];
    const secondParticipant = match.participants[1];

    // Ainda com 1 ação restante: não encerra
    const withOneAction = {
      ...match,
      revision: match.revision + 1,
      characters: {
        ...match.characters,
        [firstParticipant.characterId]: {
          ...match.characters[firstParticipant.characterId],
          actionsRemaining: 1,
        },
      },
    };
    const midRes = applyActionWithAutoEnd(withOneAction, DEFAULT_GAME_SETTINGS, spec.startZoneId);
    assert.equal(midRes.autoEnded, false);
    assert.equal(midRes.match.activePlayerId, firstParticipant.playerId);

    // Ao chegar a 0 ações: encerra automaticamente e sincroniza navigation.activePlayerId
    const withZeroActions = {
      ...withOneAction,
      revision: withOneAction.revision + 1,
      characters: {
        ...withOneAction.characters,
        [firstParticipant.characterId]: {
          ...withOneAction.characters[firstParticipant.characterId],
          actionsRemaining: 0,
        },
      },
    };
    const endRes = applyActionWithAutoEnd(withZeroActions, DEFAULT_GAME_SETTINGS, spec.startZoneId);
    assert.equal(endRes.autoEnded, true);
    assert.equal(endRes.wrappedRound, false);
    assert.equal(endRes.match.activePlayerId, secondParticipant.playerId);
    assert.equal(endRes.match.navigation.activePlayerId, secondParticipant.playerId);
    assert.equal(endRes.nextParticipant?.characterId, secondParticipant.characterId);
    assert.equal(endRes.match.revision, withZeroActions.revision + 1);
  });

  it("não encerra o turno automaticamente quando a configuração está desativada", () => {
    const { match, spec } = buildTestMatch();
    const firstParticipant = match.participants[0];

    const withZeroActions = {
      ...match,
      revision: match.revision + 1,
      characters: {
        ...match.characters,
        [firstParticipant.characterId]: {
          ...match.characters[firstParticipant.characterId],
          actionsRemaining: 0,
        },
      },
    };

    const res = applyActionWithAutoEnd(
      withZeroActions,
      { autoEndTurnWhenOutOfActions: false },
      spec.startZoneId,
    );
    assert.equal(res.autoEnded, false);
    assert.equal(res.match.activePlayerId, firstParticipant.playerId);
    assert.equal(res.match.revision, withZeroActions.revision);
  });

  it("não encerra automaticamente após vitória ou derrota da missão", () => {
    const { match } = buildTestMatch();
    const firstParticipant = match.participants[0];

    const endedMatch = {
      ...match,
      mission: {
        ...match.mission,
        status: "victory" as const,
      },
      characters: {
        ...match.characters,
        [firstParticipant.characterId]: {
          ...match.characters[firstParticipant.characterId],
          actionsRemaining: 0,
        },
      },
    };

    assert.equal(shouldAutoEndTurn(endedMatch, DEFAULT_GAME_SETTINGS), false);
  });

  it("ao concluir o turno do último jogador, avança rodada e restaura ações em characters e navigation", () => {
    const { match, spec } = buildTestMatch();
    const lastParticipant = match.participants.at(-1);
    assert.ok(lastParticipant);
    const firstParticipant = match.participants[0];

    const depletedMatch = {
      ...match,
      activePlayerId: lastParticipant.playerId,
      characters: Object.fromEntries(
        match.participants.map((p) => [
          p.characterId,
          { ...match.characters[p.characterId], actionsRemaining: 0 },
        ]),
      ),
      navigation: {
        ...match.navigation,
        activePlayerId: lastParticipant.playerId,
        entities: Object.fromEntries(
          match.participants.map((p) => [
            p.characterId,
            { ...match.navigation.entities[p.characterId], actionsRemaining: 0 },
          ]),
        ),
      },
    };

    const res = advancePlayableMatchTurn(depletedMatch, spec.startZoneId);
    assert.equal(res.wrappedRound, true);
    assert.equal(res.match.round, match.round + 1);
    assert.equal(res.match.activePlayerId, firstParticipant.playerId);
    assert.equal(res.match.navigation.activePlayerId, firstParticipant.playerId);
    for (const p of match.participants) {
      const expected = match.characterDefinitions[p.characterId]?.baseActionsPerTurn ?? 3;
      assert.equal(res.match.characters[p.characterId].actionsRemaining, expected);
      assert.equal(res.match.navigation.entities[p.characterId].actionsRemaining, expected);
    }
  });

  it("dispatchSoloCommandWithAutoEnd encerra turno automaticamente ao gastar a última ação no modo solo", async () => {
    const { createSoloMatch } = await import("../../../../packages/engine/singleplayer/index.ts");
    const { getAccessibleZones } = await import("../../../../packages/engine/navigation/index.ts");
    const { dispatchSoloCommandWithAutoEnd } = await import("../gameSettings.ts");

    const initial = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis", "baldric", "silas"],
      difficulty: "normal",
      seed: 2026,
    });

    const firstPlayerId = initial.match.activePlayerId;
    const secondPlayerId = initial.match.turnOrder[1];

    const nextZoneFor = (state: typeof initial, charId: string) =>
      getAccessibleZones(
        state.match.navigation.graph,
        state.match.navigation.entities[charId].zoneId,
      )[0];

    const s1 = dispatchSoloCommandWithAutoEnd(
      initial,
      { type: "move", targetZoneId: nextZoneFor(initial, "clovis") },
      DEFAULT_GAME_SETTINGS,
    );
    assert.equal(s1.result.ok, true);
    assert.equal(s1.autoEndResult, null);
    assert.equal(s1.finalState.match.activePlayerId, firstPlayerId);

    const s2 = dispatchSoloCommandWithAutoEnd(
      s1.finalState,
      { type: "move", targetZoneId: nextZoneFor(s1.finalState, "clovis") },
      DEFAULT_GAME_SETTINGS,
    );
    assert.equal(s2.result.ok, true);
    assert.equal(s2.autoEndResult, null);
    assert.equal(s2.finalState.match.activePlayerId, firstPlayerId);

    const s3 = dispatchSoloCommandWithAutoEnd(
      s2.finalState,
      { type: "move", targetZoneId: nextZoneFor(s2.finalState, "clovis") },
      DEFAULT_GAME_SETTINGS,
    );
    assert.equal(s3.result.ok, true);
    assert.notEqual(s3.autoEndResult, null);
    assert.equal(s3.finalState.match.activePlayerId, secondPlayerId);

    const disabledSettings = { autoEndTurnWhenOutOfActions: false };
    const d1 = dispatchSoloCommandWithAutoEnd(
      s3.finalState,
      { type: "move", targetZoneId: nextZoneFor(s3.finalState, "baldric") },
      disabledSettings,
    );
    const d2 = dispatchSoloCommandWithAutoEnd(
      d1.finalState,
      { type: "move", targetZoneId: nextZoneFor(d1.finalState, "baldric") },
      disabledSettings,
    );
    const d3 = dispatchSoloCommandWithAutoEnd(
      d2.finalState,
      { type: "move", targetZoneId: nextZoneFor(d2.finalState, "baldric") },
      disabledSettings,
    );
    assert.equal(d3.result.ok, true);
    assert.equal(d3.autoEndResult, null);
    assert.equal(d3.finalState.match.activePlayerId, secondPlayerId);
  });

  it("não encerra o turno automaticamente enquanto houver ação livre tipada executável (ex.: Sede de Sangue com inimigo na zona)", () => {
    const { match } = buildTestMatch();
    const firstParticipant = match.participants[0];
    const actorZone = match.navigation.entities[firstParticipant.characterId].zoneId;

    const matchWithFreeMeleeNoEnemy = {
      ...match,
      enemies: [],
      characters: {
        ...match.characters,
        [firstParticipant.characterId]: {
          ...match.characters[firstParticipant.characterId],
          actionsRemaining: 0,
          typedFreeActionsRemaining: { melee: 1 },
        },
      },
    };

    // Sem inimigo no alcance corpo a corpo, a ação gratuita melee não é utilizável → encerra automaticamente
    assert.equal(shouldAutoEndTurn(matchWithFreeMeleeNoEnemy, DEFAULT_GAME_SETTINGS), true);

    const matchWithFreeMeleeAndEnemy = {
      ...matchWithFreeMeleeNoEnemy,
      enemies: [
        {
          id: "walker-test-1",
          typeId: "walker",
          zoneId: actorZone,
          health: 1,
        },
      ],
    };

    // Com inimigo na mesma zona, a ação gratuita melee é utilizável → mantém turno aberto
    assert.equal(shouldAutoEndTurn(matchWithFreeMeleeAndEnemy, DEFAULT_GAME_SETTINGS), false);

    const matchAfterConsumingFreeMelee = {
      ...matchWithFreeMeleeAndEnemy,
      characters: {
        ...matchWithFreeMeleeAndEnemy.characters,
        [firstParticipant.characterId]: {
          ...matchWithFreeMeleeAndEnemy.characters[firstParticipant.characterId],
          typedFreeActionsRemaining: {},
        },
      },
    };

    assert.equal(shouldAutoEndTurn(matchAfterConsumingFreeMelee, DEFAULT_GAME_SETTINGS), true);
  });

  it("Baldric encerra o turno automaticamente ao gastar 3 PA sem zumbis no alcance mágico nem encantamentos", async () => {
    const { createSoloMatch } = await import("../../../../packages/engine/singleplayer/index.ts");
    const { getAccessibleZones } = await import("../../../../packages/engine/navigation/index.ts");
    const { dispatchSoloCommandWithAutoEnd } = await import("../gameSettings.ts");

    const initial = createSoloMatch({
      scenarioId: 4,
      characterIds: ["baldric", "clovis"],
      difficulty: "normal",
      seed: 2026,
      skipDifficultyInitialWave: true,
    });

    // Confirma que Baldric inicia com ação gratuita tipada 'magic' (Conjurador) e sem inimigos no tabuleiro
    assert.equal(initial.match.characters.baldric.typedFreeActionsRemaining?.magic, 1);
    assert.equal(initial.match.enemies.length, 0);

    const nextZone = (state: typeof initial) =>
      getAccessibleZones(
        state.match.navigation.graph,
        state.match.navigation.entities.baldric.zoneId,
      )[0];

    const s1 = dispatchSoloCommandWithAutoEnd(
      initial,
      { type: "move", targetZoneId: nextZone(initial) },
      DEFAULT_GAME_SETTINGS,
    );
    assert.equal(s1.autoEndResult, null);

    const s2 = dispatchSoloCommandWithAutoEnd(
      s1.finalState,
      { type: "move", targetZoneId: nextZone(s1.finalState) },
      DEFAULT_GAME_SETTINGS,
    );
    assert.equal(s2.autoEndResult, null);

    const s3 = dispatchSoloCommandWithAutoEnd(
      s2.finalState,
      { type: "move", targetZoneId: nextZone(s2.finalState) },
      DEFAULT_GAME_SETTINGS,
    );
    assert.equal(s3.result.ok, true);
    assert.notEqual(s3.autoEndResult, null);
    assert.equal(s3.finalState.match.activePlayerId, initial.match.turnOrder[1]);
  });

  it("Baldric mantém o turno aberto em 0 PA quando há zumbi no alcance mágico (Conjurador) e encerra após usar a magia grátis", async () => {
    const { createSoloMatch } = await import("../../../../packages/engine/singleplayer/index.ts");
    const { getAccessibleZones } = await import("../../../../packages/engine/navigation/index.ts");
    const { dispatchSoloCommandWithAutoEnd } = await import("../gameSettings.ts");

    const initial = createSoloMatch({
      scenarioId: 4,
      characterIds: ["baldric", "clovis"],
      difficulty: "normal",
      seed: 2026,
      skipDifficultyInitialWave: true,
    });

    const startZone = initial.match.navigation.entities.baldric.zoneId;
    const adjZone = getAccessibleZones(initial.match.navigation.graph, startZone)[0];

    // Coloca um zumbi na zona adjacente (alcance 1 de Explosão de Mana com linha de visão)
    const withZombie = {
      ...initial,
      match: {
        ...initial.match,
        enemies: [
          {
            id: "walker-magic-1",
            typeId: "walker",
            zoneId: adjZone,
            health: 1,
          },
        ],
        characters: {
          ...initial.match.characters,
          baldric: {
            ...initial.match.characters.baldric,
            actionsRemaining: 1,
          },
        },
      },
    };

    // Gasta o último PA fazendo barulho: ainda tem 1 ação gratuita 'magic' com alvo válido -> NÃO encerra
    const afterNoise = dispatchSoloCommandWithAutoEnd(
      withZombie,
      { type: "make_noise" },
      DEFAULT_GAME_SETTINGS,
    );
    assert.equal(afterNoise.result.ok, true);
    assert.equal(afterNoise.autoEndResult, null);
    assert.equal(afterNoise.finalState.match.characters.baldric.actionsRemaining, 0);
    assert.equal(afterNoise.finalState.match.activePlayerId, initial.match.turnOrder[0]);

    // Usa a ação gratuita 'magic' atacando o zumbi -> agora sem ações -> encerra automaticamente
    const afterMagic = dispatchSoloCommandWithAutoEnd(
      afterNoise.finalState,
      { type: "attack", targetEnemyId: "walker-magic-1" },
      DEFAULT_GAME_SETTINGS,
    );
    assert.equal(afterMagic.result.ok, true);
    assert.notEqual(afterMagic.autoEndResult, null);
    assert.equal(afterMagic.finalState.match.activePlayerId, initial.match.turnOrder[1]);
  });

  it("Nelly mantém o turno aberto em 0 PA com movimento grátis livre, mas encerra se estiver travada por zumbi sem PA para sair", async () => {
    const { createSoloMatch } = await import("../../../../packages/engine/singleplayer/index.ts");
    const { getSoloFreeActionOptions } = await import("../gameSettings.ts");

    const initial = createSoloMatch({
      scenarioId: 4,
      characterIds: ["nelly", "clovis"],
      difficulty: "normal",
      seed: 2026,
      skipDifficultyInitialWave: true,
    });
    const nellyZone = initial.match.navigation.entities.nelly.zoneId;

    const zeroPaFreeExit = {
      ...initial,
      match: {
        ...initial.match,
        characters: {
          ...initial.match.characters,
          nelly: {
            ...initial.match.characters.nelly,
            actionsRemaining: 0,
          },
        },
      },
    };

    // Sem zumbi na zona de Nelly, ela ainda pode usar o movimento gratuito (custo 0 PA)
    assert.equal(
      shouldAutoEndTurn(
        zeroPaFreeExit.match,
        DEFAULT_GAME_SETTINGS,
        getSoloFreeActionOptions(zeroPaFreeExit),
      ),
      false,
    );

    // Com 1 zumbi na zona de Nelly, sair exige +1 PA além do movimento grátis → com 0 PA não pode sair → encerra
    const zeroPaTrapped = {
      ...zeroPaFreeExit,
      match: {
        ...zeroPaFreeExit.match,
        enemies: [
          {
            id: "walker-trap-1",
            typeId: "walker",
            zoneId: nellyZone,
            health: 1,
          },
        ],
      },
    };
    assert.equal(
      shouldAutoEndTurn(
        zeroPaTrapped.match,
        DEFAULT_GAME_SETTINGS,
        getSoloFreeActionOptions(zeroPaTrapped),
      ),
      true,
    );
  });

  it("não encerra o turno automaticamente após vasculhar no último PA, permitindo equipar/reorganizar o item encontrado grátis (Black Plague p. 19)", async () => {
    const { createSoloMatch } = await import("../../../../packages/engine/singleplayer/index.ts");
    const { dispatchSoloCommandWithAutoEnd, getSoloFreeActionOptions } =
      await import("../gameSettings.ts");

    const initial = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis", "baldric"],
      difficulty: "normal",
      seed: 2026,
      skipDifficultyInitialWave: true,
    });

    const buildingZone = Object.values(initial.match.navigation.graph.zones).find(
      (z) => z.category === "building",
    );
    assert.ok(buildingZone, "Cenário deve possuir uma zona de edifício para busca");

    const firstPlayerId = initial.match.activePlayerId;
    const secondPlayerId = initial.match.turnOrder[1];

    // Posiciona Clovis em um cômodo com apenas 1 PA restante e garante um item equipável no topo do baralho
    const readyToSearch = {
      ...initial,
      match: {
        ...initial.match,
        enemies: [],
        characters: {
          ...initial.match.characters,
          clovis: {
            ...initial.match.characters.clovis,
            zoneId: buildingZone.id,
            actionsRemaining: 1,
          },
        },
        navigation: {
          ...initial.match.navigation,
          entities: {
            ...initial.match.navigation.entities,
            clovis: {
              ...initial.match.navigation.entities.clovis,
              zoneId: buildingZone.id,
              actionsRemaining: 1,
            },
          },
        },
        equipmentDeck: {
          ...initial.match.equipmentDeck,
          drawPile: [
            { instanceId: "found-axe-1", definitionId: "axe" },
            ...initial.match.equipmentDeck.drawPile,
          ],
        },
      },
    };

    // 1) Vasculha gastando o último PA (1 -> 0): NÃO deve encerrar o turno automaticamente
    const afterSearch = dispatchSoloCommandWithAutoEnd(
      readyToSearch,
      { type: "search", preferSlot: "backpack" },
      DEFAULT_GAME_SETTINGS,
    );
    assert.equal(afterSearch.result.ok, true);
    assert.equal(afterSearch.autoEndResult, null);
    assert.equal(afterSearch.finalState.match.activePlayerId, firstPlayerId);
    assert.equal(afterSearch.finalState.match.characters.clovis.actionsRemaining, 0);
    assert.equal(afterSearch.finalState.freeReorganizeAllowedForCharId, "clovis");
    assert.equal(
      shouldAutoEndTurn(
        afterSearch.finalState.match,
        DEFAULT_GAME_SETTINGS,
        getSoloFreeActionOptions(afterSearch.finalState),
      ),
      false,
    );

    // 2) Equipa o item encontrado na mão via reorganize (como faz o drag/drop ou clique na HUD) a 0 PA -> continua grátis e não encerra antes do jogador concluir
    const afterReorgEquip = dispatchSoloCommandWithAutoEnd(
      afterSearch.finalState,
      {
        type: "reorganize",
        operations: [{ type: "move", instanceId: "found-axe-1", to: "rightHand" }],
        free: true,
      },
      DEFAULT_GAME_SETTINGS,
    );
    assert.equal(afterReorgEquip.result.ok, true);
    assert.equal(afterReorgEquip.autoEndResult, null);
    assert.equal(afterReorgEquip.finalState.match.activePlayerId, firstPlayerId);
    assert.equal(afterReorgEquip.finalState.match.characters.clovis.actionsRemaining, 0);
    assert.equal(afterReorgEquip.finalState.freeReorganizeAllowedForCharId, "clovis");
    assert.ok(
      afterReorgEquip.finalState.match.inventories.clovis.hands.some(
        (i) => i.instanceId === "found-axe-1",
      ),
      "Item encontrado na busca deve estar equipado nas mãos sem custo de PA",
    );

    // 3) Encerramento manual avança normalmente para o próximo sobrevivente e limpa a janela de reorganização grátis
    const afterManualEnd = dispatchSoloCommandWithAutoEnd(
      afterReorgEquip.finalState,
      { type: "end_turn" },
      DEFAULT_GAME_SETTINGS,
    );
    assert.equal(afterManualEnd.result.ok, true);
    assert.equal(afterManualEnd.finalState.match.activePlayerId, secondPlayerId);
    assert.equal(afterManualEnd.finalState.freeReorganizeAllowedForCharId, null);
  });

  it("mantém o turno aberto em 0 PA enquanto houver pendingSearchLoot aguardando descarte (inventário cheio)", async () => {
    const { createSoloMatch } = await import("../../../../packages/engine/singleplayer/index.ts");
    const { getSoloFreeActionOptions } = await import("../gameSettings.ts");

    const initial = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis", "baldric"],
      difficulty: "normal",
      seed: 2026,
      skipDifficultyInitialWave: true,
    });

    const withPendingLoot = {
      ...initial,
      pendingSearchLoot: {
        survivorId: "clovis",
        drawnCard: { instanceId: "pending-sword-1", definitionId: "great-sword" },
        remainingDraws: 0,
      },
      match: {
        ...initial.match,
        characters: {
          ...initial.match.characters,
          clovis: {
            ...initial.match.characters.clovis,
            actionsRemaining: 0,
          },
        },
      },
    };

    assert.equal(
      shouldAutoEndTurn(
        withPendingLoot.match,
        DEFAULT_GAME_SETTINGS,
        getSoloFreeActionOptions(withPendingLoot),
      ),
      false,
    );
  });
});
