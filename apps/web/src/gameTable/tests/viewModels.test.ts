import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSoloMatch } from "../../../../../packages/engine/singleplayer/index.ts";
import {
  buildMissionStatusView,
  computeAttackPriorityHint,
  computeContextualInteraction,
  computeModeHint,
  resolveEffectiveExitZoneId,
} from "../viewModelHelpers.ts";

describe("gameTable/viewModelHelpers (Camada 3)", () => {
  it("computeModeHint inclui personagem ativo, ações e dica de modo", () => {
    const inspect = computeModeHint({
      activeCharacterName: "Clovis",
      activeCharacterActions: 1,
      interactionMode: "inspect",
    });
    assert.equal(inspect, "Vez de Clovis · 1 ação");

    const attack = computeModeHint({
      activeCharacterName: "Clovis",
      activeCharacterActions: 3,
      interactionMode: "attack",
    });
    assert.match(attack, /3 ações/);
    assert.match(attack, /Escolha um zumbi ao alcance/);

    const skill = computeModeHint({
      activeCharacterName: "Nelly",
      activeCharacterActions: 2,
      interactionMode: "skill",
      activeSkillName: "Sede de Sangue",
    });
    assert.match(skill, /Sede de Sangue \(Esc cancela\)/);
  });

  it("buildMissionStatusView diferencia nome de missão solo vs sala multiplayer", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis", "nelly"],
      difficulty: "veteran",
      seed: 101,
    });
    const soloView = buildMissionStatusView({
      match: solo.match,
      activeCharacterName: "Clovis",
      difficulty: "veteran",
    });
    assert.match(soloView.missionName, /Solo/);
    assert.equal(soloView.phase, "players");
    assert.equal(soloView.activePlayerName, "Clovis");

    const nullRoomView = buildMissionStatusView({
      match: solo.match,
      activeCharacterName: "Clovis",
      roomCode: null,
      difficulty: "veteran",
    });
    assert.match(nullRoomView.missionName, /Solo/);
    assert.equal(nullRoomView.missionName.includes("Sala null"), false);

    const roomView = buildMissionStatusView({
      match: solo.match,
      activeCharacterName: "Clovis",
      roomCode: "AB12",
      difficulty: "normal",
    });
    assert.match(roomView.missionName, /Sala AB12/);
  });

  it("computeContextualInteraction habilita coleta quando há token de objetivo na zona ativa", () => {
    const solo = createSoloMatch({
      scenarioId: 1,
      characterIds: ["clovis"],
      difficulty: "normal",
      seed: 7,
    });
    const firstToken = Object.values(solo.match.mission.objectiveTokens ?? {})[0];
    assert.ok(firstToken !== undefined);

    const onToken = computeContextualInteraction({
      match: solo.match,
      selectedCharacterId: "clovis",
      activeCharacterId: "clovis",
      activeCharacterActions: 2,
      activeZoneId: firstToken.zoneId,
    });
    assert.equal(onToken.enabled, true);
    assert.deepEqual(onToken.command, {
      type: "pickup_objective",
      objectiveId: firstToken.id,
    });

    const outOfActions = computeContextualInteraction({
      match: solo.match,
      selectedCharacterId: "clovis",
      activeCharacterId: "clovis",
      activeCharacterActions: 0,
      activeZoneId: firstToken.zoneId,
    });
    assert.equal(outOfActions.enabled, false);
    assert.match(outOfActions.disabledReason ?? "", /Sem ações restantes/);
  });

  it("resolveEffectiveExitZoneId retorna exitZoneId do cenário quando presente", () => {
    const solo = createSoloMatch({
      scenarioId: 0,
      characterIds: ["clovis"],
      difficulty: "normal",
      seed: 5,
    });
    assert.equal(resolveEffectiveExitZoneId(solo.match), solo.match.exitZoneId);
  });

  it("computeAttackPriorityHint avisa prioridade de alvo, desempate Bruto/Abominação e fogo amigo", () => {
    const solo = createSoloMatch({
      scenarioId: 0,
      characterIds: ["baldric", "clovis"],
      difficulty: "normal",
      seed: 12,
      skipDifficultyInitialWave: true,
    });
    const baldricZone = solo.match.characters.baldric.zoneId;
    const remoteZone = Object.keys(solo.match.navigation.graph.zones).find(
      (z) => z !== baldricZone,
    )!;

    const matchWithWalkerAndRunner = {
      ...solo.match,
      enemies: [
        { id: "w1", typeId: "walker", zoneId: remoteZone, health: 1 },
        { id: "r1", typeId: "runner", zoneId: remoteZone, health: 1 },
      ],
    };
    const redirectHint = computeAttackPriorityHint({
      match: matchWithWalkerAndRunner,
      activeCharacterId: "baldric",
      activeZoneId: baldricZone,
      interactionMode: "attack",
      hasRangedOrMagicWeapon: true,
      hasMeleeWeapon: false,
      hoveredEnemyId: "r1",
      isHoveredEnemyValidAttackTarget: true,
    });
    assert.match(redirectHint ?? "", /acertos vão primeiro em Lerdo/);

    const matchWithTie = {
      ...solo.match,
      enemies: [
        { id: "f1", typeId: "fatty", zoneId: remoteZone, health: 1 },
        { id: "a1", typeId: "abomination", zoneId: remoteZone, health: 1 },
      ],
    };
    const tieHint = computeAttackPriorityHint({
      match: matchWithTie,
      activeCharacterId: "baldric",
      activeZoneId: baldricZone,
      interactionMode: "attack",
      hasRangedOrMagicWeapon: true,
      hasMeleeWeapon: false,
      hoveredEnemyId: "a1",
      isHoveredEnemyValidAttackTarget: true,
    });
    assert.match(tieHint ?? "", /Desempate Bruto\/Abominação/);

    const generalHint = computeAttackPriorityHint({
      match: matchWithTie,
      activeCharacterId: "baldric",
      activeZoneId: baldricZone,
      interactionMode: "attack",
      hasRangedOrMagicWeapon: true,
      hasMeleeWeapon: false,
      hoveredEnemyId: null,
      isHoveredEnemyValidAttackTarget: false,
    });
    assert.match(generalHint ?? "", /Lerdo → Bruto\/Abom\./);

    const hintInBanner = computeModeHint({
      activeCharacterName: "Baldric",
      activeCharacterActions: 3,
      interactionMode: "attack",
      attackPriorityHint: redirectHint,
    });
    assert.match(hintInBanner, /acertos vão primeiro em Lerdo/);
  });
});
