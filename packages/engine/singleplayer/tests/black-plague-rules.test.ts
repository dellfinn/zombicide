import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAccessibleZones } from "../../navigation/index.ts";
import { checkPoolConservation } from "../../spawning/index.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
  getAdjacentClosedDoors,
  getBestDoorOpener,
  getMovementCostForZone,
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

void describe("Zombicide: Black Plague — Regras Oficiais (Movimento e Portas)", () => {
  void it("Bug #8: Nelly e todos os sobreviventes conseguem se movimentar na Missão 0 em múltiplas rodadas, First Player rotaciona e Nelly usa Movimento Gratuito", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["nelly", "clovis", "baldric", "ann", "samson", "silas"],
      difficulty: "normal",
      seed: 1010,
    });

    // Rodada 1: Nelly ativa primeiro na Missão 0
    assert.equal(state.match.activePlayerId, "solo-1");
    const startZone = state.match.navigation.entities.nelly.zoneId;
    const nellyAccessible = getAccessibleZones(state.match.navigation.graph, startZone);
    assert.ok(
      nellyAccessible.length > 0,
      "Nelly precisa ter ao menos uma zona adjacente na Missão 0",
    );

    // Primeiro movimento da Nelly deve ser gratuito (habilidade azul +1 Free Move Action)
    assert.equal(getMovementCostForZone(state, "nelly", nellyAccessible[0]).apCost, 0);
    const nellyMove1 = dispatchSoloCommand(state, {
      type: "move",
      targetZoneId: nellyAccessible[0],
    });
    assert.equal(nellyMove1.ok, true, nellyMove1.message);
    assert.equal(
      nellyMove1.state.match.characters.nelly.actionsRemaining,
      3,
      "Primeiro movimento da Nelly deve ser gratuito",
    );
    assert.equal(nellyMove1.state.match.navigation.entities.nelly.actionsRemaining, 3);
    state = nellyMove1.state;

    // Segundo movimento da Nelly deve custar 1 AP
    const backZones = getAccessibleZones(
      state.match.navigation.graph,
      state.match.characters.nelly.zoneId,
    );
    assert.equal(getMovementCostForZone(state, "nelly", backZones[0]).apCost, 1);
    const nellyMove2 = dispatchSoloCommand(state, {
      type: "move",
      targetZoneId: backZones[0],
    });
    assert.equal(nellyMove2.ok, true);
    assert.equal(nellyMove2.state.match.characters.nelly.actionsRemaining, 2);
    assert.equal(nellyMove2.state.match.navigation.entities.nelly.actionsRemaining, 2);
    state = nellyMove2.state;

    // Avança os 6 turnos até a Rodada 2 (passando pela Fase dos Zumbis)
    for (let i = 0; i < 6; i += 1) {
      const endRes = dispatchSoloCommand(state, { type: "end_turn" });
      assert.equal(endRes.ok, true);
      state = endRes.state;
    }

    assert.equal(state.match.round, 2);
    // Regressão Black Plague: First Player Token rotaciona em sentido horário para solo-2 (Clovis)
    assert.equal(state.match.activePlayerId, "solo-2");
    assert.equal(state.firstPlayerIndex, 1);
    // Regressão crítica: actionsRemaining sincronizado em characters E navigation.entities na rodada 2
    assert.equal(state.match.characters.nelly.actionsRemaining, 3);
    assert.equal(state.match.navigation.entities.nelly.actionsRemaining, 3);

    // Seleciona Nelly na ordem livre e verifica que ela consegue se mover na Rodada 2
    const pickNelly = dispatchSoloCommand(state, {
      type: "select_active_survivor",
      characterId: "nelly",
    });
    assert.equal(pickNelly.ok, true);
    state = pickNelly.state;

    const r2Zones = getAccessibleZones(
      state.match.navigation.graph,
      state.match.characters.nelly.zoneId,
    );
    const nellyR2Move = dispatchSoloCommand(state, {
      type: "move",
      targetZoneId: r2Zones[0],
    });
    assert.equal(nellyR2Move.ok, true, `Nelly travou na Rodada 2: ${nellyR2Move.message}`);
  });

  void it("Bug #8b: sair de zona com zumbis exige 1 AP adicional por zumbi presente", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["clovis"],
      difficulty: "normal",
      seed: 2020,
    });

    const origin = state.match.characters.clovis.zoneId;
    const dest = getAccessibleZones(state.match.navigation.graph, origin)[0];
    const enemies = [
      { id: "w-1", typeId: "walker", zoneId: origin, health: 1 },
      { id: "w-2", typeId: "walker", zoneId: origin, health: 1 },
    ];
    state = {
      ...state,
      match: {
        ...state.match,
        enemies,
      },
    };

    assert.equal(getMovementCostForZone(state, "clovis", dest).apCost, 3);
    const moveRes = dispatchSoloCommand(state, { type: "move", targetZoneId: dest });
    assert.equal(moveRes.ok, true);
    assert.equal(moveRes.state.match.characters.clovis.actionsRemaining, 0);
    assert.equal(moveRes.state.match.navigation.entities.clovis.actionsRemaining, 0);
  });

  void it("Bug #1 e #3: abertura de portas respeita equipamento (auto/rolagem/bloqueio), usa weapon.dice real, gera barulho, revela edifício e spawna via baralho de 54 cartas pulando Vault", () => {
    // 1) Silas só tem Arco Curto na mão -> NÃO pode abrir porta
    let silasState = createSoloMatch({
      scenarioId: 0,
      characterIds: ["silas"],
      difficulty: "normal",
      seed: 3030,
    });
    const closedDoor = Object.values(silasState.match.navigation.graph.doors).find(
      (d) => d.state === "closed",
    )!;
    silasState = placeCharacter(silasState, "silas", closedDoor.zones[0]);
    assert.equal(
      getBestDoorOpener(
        silasState.match.inventories.silas,
        silasState.match.equipmentDeck.definitions,
      ),
      null,
    );
    const blockedOpen = dispatchSoloCommand(silasState, {
      type: "open_door",
      doorId: closedDoor.id,
    });
    assert.equal(blockedOpen.ok, false);
    assert.equal(blockedOpen.errorCode, "NO_DOOR_OPENER");
    assert.equal(blockedOpen.state.match.characters.silas.actionsRemaining, 3);

    // 2) Samson tem Martelo -> abre porta AUTOMATICAMENTE, com barulho, sem rolar dado, revela zona interna e compra do baralho 54 cartas
    let samsonState = createSoloMatch({
      scenarioId: 0,
      characterIds: ["samson"],
      difficulty: "normal",
      seed: 3031,
    });
    const doorForSamson = Object.values(samsonState.match.navigation.graph.doors).find(
      (d) => d.state === "closed",
    )!;
    const streetSide =
      samsonState.match.navigation.graph.zones[doorForSamson.zones[0]].category === "street"
        ? doorForSamson.zones[0]
        : doorForSamson.zones[1];
    const buildingSide =
      streetSide === doorForSamson.zones[0] ? doorForSamson.zones[1] : doorForSamson.zones[0];

    samsonState = placeCharacter(samsonState, "samson", streetSide);
    assert.ok(getAdjacentClosedDoors(samsonState, "samson").includes(doorForSamson.id));
    assert.equal(
      getBestDoorOpener(
        samsonState.match.inventories.samson,
        samsonState.match.equipmentDeck.definitions,
      )?.mode,
      "auto",
    );

    const deckBefore = samsonState.zombieDeck.drawPile.length;
    const autoOpen = dispatchSoloCommand(samsonState, {
      type: "open_door",
      doorId: doorForSamson.id,
    });
    assert.equal(autoOpen.ok, true);
    assert.ok(autoOpen.doorAttempt);
    assert.equal(autoOpen.doorAttempt.mode, "auto");
    assert.equal(autoOpen.doorAttempt.opened, true);
    assert.equal(autoOpen.doorAttempt.noisy, true);
    assert.equal(autoOpen.doorAttempt.rolls.length, 0);
    assert.equal(autoOpen.state.match.navigation.graph.doors[doorForSamson.id].state, "open");
    assert.equal(autoOpen.state.match.revealedZones?.includes(buildingSide), true);
    assert.ok((autoOpen.state.match.noiseByZone?.[streetSide] ?? 0) >= 1);
    assert.ok(
      autoOpen.state.zombieDeck.drawPile.length < deckBefore,
      "Building spawn deve comprar cartas do baralho oficial de 54 cartas",
    );
    assert.ok((autoOpen.doorAttempt.drawnSpawnCardIds?.length ?? 0) >= 1);
    assert.equal(checkPoolConservation(autoOpen.state.match.spawning).valid, true);

    // 3) Regressão: Great Sword (5 dados) deve rolar 5 dados ao tentar abrir porta (não 1d6 fixo!)
    let swordState = createSoloMatch({
      scenarioId: 0,
      characterIds: ["clovis"],
      difficulty: "normal",
      seed: 3032,
    });
    const gsDoor = Object.values(swordState.match.navigation.graph.doors).find(
      (d) => d.state === "closed",
    )!;
    swordState = placeCharacter(swordState, "clovis", gsDoor.zones[0]);
    swordState = {
      ...swordState,
      match: {
        ...swordState.match,
        inventories: {
          ...swordState.match.inventories,
          clovis: {
            ...swordState.match.inventories.clovis,
            hands: [{ instanceId: "gs-door-test", definitionId: "great-sword" }],
          },
        },
      },
    };
    const gsAttempt = dispatchSoloCommand(swordState, { type: "open_door", doorId: gsDoor.id });
    assert.equal(gsAttempt.ok, true);
    assert.equal(gsAttempt.doorAttempt?.mode, "roll");
    assert.equal(
      gsAttempt.doorAttempt?.rolls.length,
      5,
      "Great Sword deve rolar 5 dados ao abrir porta",
    );

    // 4) Clovis com Espada Curta (1 dado) -> exige rolagem 4+ (falha e sucesso determinísticos)
    let foundFailure = false;
    let foundSuccess = false;
    for (let seed = 1; seed <= 40 && (!foundFailure || !foundSuccess); seed += 1) {
      let clovisState = createSoloMatch({
        scenarioId: 0,
        characterIds: ["clovis"],
        difficulty: "normal",
        seed,
      });
      const door = Object.values(clovisState.match.navigation.graph.doors).find(
        (d) => d.state === "closed",
      )!;
      clovisState = placeCharacter(clovisState, "clovis", door.zones[0]);
      const attempt = dispatchSoloCommand(clovisState, { type: "open_door", doorId: door.id });
      assert.equal(attempt.ok, true);
      assert.ok(attempt.doorAttempt);
      assert.equal(attempt.doorAttempt.mode, "roll");
      assert.equal(attempt.doorAttempt.rolls.length, 1);
      if (attempt.doorAttempt.opened) {
        foundSuccess = true;
      } else {
        foundFailure = true;
        assert.equal(attempt.state.match.navigation.graph.doors[door.id].state, "closed");
      }
    }
    assert.ok(foundFailure);
    assert.ok(foundSuccess);
  });
});
