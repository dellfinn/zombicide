/* oxlint-disable max-lines -- Suíte de testes das 11 Quests oficiais de Black Plague */
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyMissionCommand,
  evaluateMissionOutcome,
  validateMissionDefinition,
  type MissionState,
} from "../index.ts";
import { createPlayableMatch, SCENARIO_CATALOG } from "../../scenarios/index.ts";

function moveSurvivorTo(state: MissionState, survivorId: string, zoneId: string): MissionState {
  return {
    ...state,
    survivors: {
      ...state.survivors,
      [survivorId]: {
        ...state.survivors[survivorId],
        zoneId,
      },
    },
  };
}

void test("Unitário: Tokens de objetivo concedem +5 XP, revelam cor, desbloqueiam portas coloridas e ativam Spawn Zone colorida", () => {
  const match = createPlayableMatch({
    scenarioId: 0,
    seed: 100,
    participants: [{ playerId: "p1", characterId: "clovis" }],
  });
  const def = match.missionDefinition;
  let state = match.mission;

  // Porta azul inicia trancada
  const blueDoor = def.coloredDoors?.find((d) => d.color === "blue");
  assert.ok(blueDoor, "Quest 0 deve possuir porta azul");
  state = moveSurvivorTo(state, "clovis", blueDoor.zones[0]);
  const lockedAttempt = applyMissionCommand(def, state, {
    type: "OPEN_COLORED_DOOR",
    survivorId: "clovis",
    doorId: blueDoor.doorId,
  });
  assert.equal(lockedAttempt.ok, false);
  assert.equal(lockedAttempt.errorCode, "DOOR_LOCKED");

  // Coletar token azul concede +5 XP e desbloqueia porta azul
  const blueToken = def.objectiveTokens?.find((t) => t.color === "blue");
  assert.ok(blueToken, "Quest 0 deve possuir token de objetivo azul");
  state = moveSurvivorTo(state, "clovis", blueToken.zoneId);
  const takeBlue = applyMissionCommand(def, state, {
    type: "TAKE_OBJECTIVE",
    survivorId: "clovis",
    objectiveId: blueToken.id,
  });
  assert.equal(takeBlue.ok, true);
  assert.equal(takeBlue.state.survivors["clovis"].xp, 5);
  assert.equal(takeBlue.state.objectiveTokens?.[blueToken.id]?.taken, true);
  assert.equal(takeBlue.state.objectiveTokens?.[blueToken.id]?.revealed, true);
  assert.equal(
    takeBlue.events.some((e) => e.type === "OBJECTIVE_TAKEN" && e.xpAwarded === 5),
    true,
  );
  assert.equal(
    takeBlue.events.some((e) => e.type === "DOOR_UNLOCKED" && e.doorId === blueDoor.doorId),
    true,
  );

  // Não pode coletar o mesmo objetivo duas vezes
  const dup = applyMissionCommand(def, takeBlue.state, {
    type: "TAKE_OBJECTIVE",
    survivorId: "clovis",
    objectiveId: blueToken.id,
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.errorCode, "OBJECTIVE_ALREADY_TAKEN");

  // Agora pode abrir a porta azul
  state = moveSurvivorTo(takeBlue.state, "clovis", blueDoor.zones[0]);
  const opened = applyMissionCommand(def, state, {
    type: "OPEN_COLORED_DOOR",
    survivorId: "clovis",
    doorId: blueDoor.doorId,
  });
  assert.equal(opened.ok, true);
  assert.equal(
    opened.events.some((e) => e.type === "COLORED_DOOR_OPENED" && e.doorId === blueDoor.doorId),
    true,
  );

  // Token verde ativa Spawn Zone verde e desbloqueia porta verde
  const greenToken = def.objectiveTokens?.find((t) => t.color === "green");
  assert.ok(greenToken, "Quest 0 deve possuir token verde");
  state = moveSurvivorTo(opened.state, "clovis", greenToken.zoneId);
  const takeGreen = applyMissionCommand(def, state, {
    type: "TAKE_OBJECTIVE",
    survivorId: "clovis",
    objectiveId: greenToken.id,
  });
  assert.equal(takeGreen.ok, true);
  assert.equal(takeGreen.state.survivors["clovis"].xp, 10);
  assert.equal(
    takeGreen.events.some((e) => e.type === "SPAWN_ZONE_ACTIVATED" && e.color === "green"),
    true,
  );
});

void test('Unitário: Vaults (category="vault", não pesquisável, coleta de artefato custa 1 AP sem ser Search e é repetível)', () => {
  // Quest 6 tem Vault amarelo com 2 artefatos
  const match = createPlayableMatch({
    scenarioId: 6,
    seed: 606,
    participants: [{ playerId: "p1", characterId: "clovis" }],
  });
  const def = match.missionDefinition;
  const vault = def.vaults?.[0];
  assert.ok(vault, "Quest 6 deve possuir Vault");
  assert.equal(vault.searchable, false);
  assert.equal(def.graph.zones[vault.zoneId]?.category, "vault");
  assert.equal(vault.initialArtifacts.length, 2);

  // Coletar os 2 artefatos consecutivamente sem contar como Search
  let state = moveSurvivorTo(match.mission, "clovis", vault.zoneId);
  const firstTake = applyMissionCommand(def, state, {
    type: "TAKE_VAULT_ARTIFACT",
    survivorId: "clovis",
    vaultId: vault.id,
  });
  assert.equal(firstTake.ok, true);
  const ev1 = firstTake.events.find((e) => e.type === "VAULT_ARTIFACT_TAKEN");
  assert.ok(ev1 && ev1.type === "VAULT_ARTIFACT_TAKEN");
  assert.equal(ev1.actionCost, 1);
  assert.equal(ev1.countsAsSearch, false);

  const secondTake = applyMissionCommand(def, firstTake.state, {
    type: "TAKE_VAULT_ARTIFACT",
    survivorId: "clovis",
    vaultId: vault.id,
  });
  assert.equal(secondTake.ok, true);
  assert.equal(secondTake.state.vaults?.[vault.id]?.remainingArtifacts.length, 0);
  assert.equal(secondTake.state.vaults?.[vault.id]?.takenArtifacts.length, 2);

  // Terceira tentativa quando vazio falha com NO_VAULT_ARTIFACTS
  const emptyTake = applyMissionCommand(def, secondTake.state, {
    type: "TAKE_VAULT_ARTIFACT",
    survivorId: "clovis",
    vaultId: vault.id,
  });
  assert.equal(emptyTake.ok, false);
  assert.equal(emptyTake.errorCode, "NO_VAULT_ARTIFACTS");
});

void test("Unitário: Derrota por fuga de Necromante respeita limite 6 (<=6 sobreviventes) e limite escalado (7+ sobreviventes)", () => {
  // Partida padrão (2 sobreviventes -> limite 6)
  const match2 = createPlayableMatch({
    scenarioId: 1,
    seed: 101,
    participants: [
      { playerId: "p1", characterId: "clovis" },
      { playerId: "p2", characterId: "ann" },
    ],
  });
  assert.equal(match2.mission.necromancerEscapeSpawnLimit, 6);

  // Fuga com 5 spawn tokens NÃO gera derrota
  const fiveTokens = applyMissionCommand(match2.missionDefinition, match2.mission, {
    type: "RECORD_NECROMANCER_ESCAPE",
    totalSpawnTokensOnBoard: 5,
  });
  assert.equal(fiveTokens.ok, true);
  assert.equal(fiveTokens.state.status, "in_progress");

  // Fuga com 6 spawn tokens gera derrota imediata
  const sixTokens = applyMissionCommand(match2.missionDefinition, match2.mission, {
    type: "RECORD_NECROMANCER_ESCAPE",
    totalSpawnTokensOnBoard: 6,
  });
  assert.equal(sixTokens.ok, true);
  assert.equal(sixTokens.state.status, "defeat");
  assert.equal(
    sixTokens.events.some((e) => e.type === "GAME_OVER"),
    true,
  );

  // Partida com 7 sobreviventes -> limite 7 (fuga com 6 não perde; fuga com 7 perde)
  const match7 = createPlayableMatch({
    scenarioId: 1,
    seed: 107,
    participants: Array.from({ length: 7 }, (_, i) => ({ playerId: `p${i + 1}` })),
  });
  assert.equal(match7.mission.necromancerEscapeSpawnLimit, 7);

  const sixOnSeven = applyMissionCommand(match7.missionDefinition, match7.mission, {
    type: "RECORD_NECROMANCER_ESCAPE",
    totalSpawnTokensOnBoard: 6,
  });
  assert.equal(sixOnSeven.state.status, "in_progress");

  const sevenOnSeven = applyMissionCommand(match7.missionDefinition, match7.mission, {
    type: "RECORD_NECROMANCER_ESCAPE",
    totalSpawnTokensOnBoard: 7,
  });
  assert.equal(sevenOnSeven.state.status, "defeat");
});

void test("Unitário e Integração: Quest 0 (Tutorial: Danse Macabre) — vitória por fuga limpa e bloqueio com zumbis na Exit Zone", () => {
  const match = createPlayableMatch({
    scenarioId: 0,
    seed: 10,
    participants: [
      { playerId: "p1", characterId: "clovis" },
      { playerId: "p2", characterId: "nelly" },
    ],
  });
  const def = match.missionDefinition;
  assert.equal(def.officialQuest?.questNumber, 0);
  assert.equal(def.officialQuest?.excludeNecromancerCards, true);
  assert.equal(def.officialQuest?.abominationAsFatty, true);
  if (match.exitZoneId === null || match.exitZoneId === "") {
    assert.fail("Quest 0 deve definir exitZoneId");
  }

  let state = moveSurvivorTo(match.mission, "clovis", match.exitZoneId);
  state = moveSurvivorTo(state, "nelly", match.exitZoneId);
  // Com zumbi na saída, não vence nem permite ESCAPE_SURVIVOR
  state = applyMissionCommand(def, state, {
    type: "SET_ZONE_ZOMBIE_COUNT",
    zoneId: match.exitZoneId,
    count: 1,
  }).state;
  assert.equal(state.status, "in_progress");
  const blockedEscape = applyMissionCommand(def, state, {
    type: "ESCAPE_SURVIVOR",
    survivorId: "clovis",
  });
  assert.equal(blockedEscape.ok, false);
  assert.equal(blockedEscape.errorCode, "ZOMBIES_IN_EXIT_ZONE");

  // Limpando os zumbis da Exit Zone, grupo escapa e vence
  const cleared = applyMissionCommand(def, state, {
    type: "SET_ZONE_ZOMBIE_COUNT",
    zoneId: match.exitZoneId,
    count: 0,
  });
  assert.equal(cleared.ok, true);
  assert.equal(cleared.state.status, "victory");
});

void test("Unitário e Integração: Quest 1 (Big Game Hunting) — matar Abominação + Necromante + coletar todos objetivos", () => {
  const match = createPlayableMatch({
    scenarioId: 1,
    seed: 11,
    participants: [{ playerId: "p1", characterId: "clovis" }],
  });
  const def = match.missionDefinition;
  let state = match.mission;

  // Apenas matar Abominação e Necromante não basta sem os objetivos
  state = applyMissionCommand(def, state, {
    type: "RECORD_ENEMY_KILL",
    survivorId: "clovis",
    enemyType: "abomination",
  }).state;
  state = applyMissionCommand(def, state, {
    type: "RECORD_ENEMY_KILL",
    survivorId: "clovis",
    enemyType: "necromancer",
  }).state;
  assert.equal(state.status, "in_progress");

  // Coletar todos os tokens de objetivo (azul dispara trigger de Necromante/Abominação)
  let sawTrigger = false;
  for (const token of def.objectiveTokens ?? []) {
    state = moveSurvivorTo(state, "clovis", token.zoneId);
    const res = applyMissionCommand(def, state, {
      type: "TAKE_OBJECTIVE",
      survivorId: "clovis",
      objectiveId: token.id,
    });
    assert.equal(res.ok, true);
    if (
      res.events.some(
        (e) =>
          e.type === "QUEST_RULE_TRIGGERED" && e.triggerKind === "spawn_necromancer_or_abomination",
      )
    ) {
      sawTrigger = true;
    }
    state = res.state;
  }
  assert.equal(sawTrigger, true);
  assert.equal(state.status, "victory");
});

void test("Unitário e Integração: Quest 2 (The Black Book) — Livro Negro + 2 artefatos de Vault + Nível Vermelho (43+ XP)", () => {
  const match = createPlayableMatch({
    scenarioId: 2,
    seed: 12,
    participants: [{ playerId: "p1", characterId: "baldric" }],
  });
  const def = match.missionDefinition;
  let state = match.mission;

  // Coletar o Livro Negro (token específico)
  const bookToken = def.objectiveTokens?.find((t) => t.id === "q2-black-book");
  assert.ok(bookToken);
  state = moveSurvivorTo(state, "baldric", bookToken.zoneId);
  state = applyMissionCommand(def, state, {
    type: "TAKE_OBJECTIVE",
    survivorId: "baldric",
    objectiveId: bookToken.id,
  }).state;

  // Coletar 2 artefatos de Vault
  for (const vault of def.vaults ?? []) {
    state = moveSurvivorTo(state, "baldric", vault.zoneId);
    state = applyMissionCommand(def, state, {
      type: "TAKE_VAULT_ARTIFACT",
      survivorId: "baldric",
      vaultId: vault.id,
    }).state;
  }
  assert.equal(state.status, "in_progress");

  // Chegar a 42 XP ainda não é Red Danger Level
  state = applyMissionCommand(def, state, {
    type: "RECORD_SURVIVOR_XP",
    survivorId: "baldric",
    xpDelta: 37, // 5 + 37 = 42
  }).state;
  assert.equal(state.status, "in_progress");

  // +1 XP -> 43 XP (Red Danger Level) -> vitória!
  const win = applyMissionCommand(def, state, {
    type: "RECORD_SURVIVOR_XP",
    survivorId: "baldric",
    xpDelta: 1,
  });
  assert.equal(win.state.status, "victory");
});

void test("Unitário e Integração: Quest 3 (The Shepherds) — coletar todos objetivos com triggers de spawn imediato", () => {
  const match = createPlayableMatch({
    scenarioId: 3,
    seed: 13,
    participants: [{ playerId: "p1", characterId: "samson" }],
  });
  const def = match.missionDefinition;
  let state = match.mission;
  let immediateSpawns = 0;

  for (const token of def.objectiveTokens ?? []) {
    state = moveSurvivorTo(state, "samson", token.zoneId);
    const res = applyMissionCommand(def, state, {
      type: "TAKE_OBJECTIVE",
      survivorId: "samson",
      objectiveId: token.id,
    });
    assert.equal(res.ok, true);
    if (
      res.events.some(
        (e) => e.type === "QUEST_RULE_TRIGGERED" && e.triggerKind === "immediate_zombie_spawn",
      )
    ) {
      immediateSpawns++;
    }
    state = res.state;
  }
  assert.equal(immediateSpawns, 2);
  assert.equal(state.status, "victory");
});

void test("Unitário e Integração: Quest 4 (Famine) — ordem obrigatória, comida + Vault amarelo na End Phase e derrota se 1 inicial morrer", () => {
  const match = createPlayableMatch({
    scenarioId: 4,
    seed: 14,
    participants: [
      { playerId: "p1", characterId: "clovis" },
      { playerId: "p2", characterId: "ann" },
    ],
  });
  const def = match.missionDefinition;
  const yellowVault = def.vaults?.[0];
  assert.ok(yellowVault);

  // Regressão de derrota: perder 1 sobrevivente inicial causa derrota imediata na Quest 4
  const deathLoss = applyMissionCommand(def, match.mission, {
    type: "MARK_SURVIVOR_DEAD",
    survivorId: "ann",
  });
  assert.equal(deathLoss.state.status, "defeat");

  // Ordem obrigatória: entrar no Vault sem a comida não vence na End Phase
  let state = moveSurvivorTo(match.mission, "clovis", yellowVault.zoneId);
  state = moveSurvivorTo(state, "ann", yellowVault.zoneId);
  state = applyMissionCommand(def, state, { type: "END_ROUND" }).state;
  assert.equal(state.status, "in_progress");

  // Reunir 2 apples + 2 salted-meat + 2 water e encerrar rodada no Vault sem zumbis -> vitória
  state = applyMissionCommand(def, state, {
    type: "UPDATE_TEAM_FOOD",
    foodCounts: { apples: 2, "salted-meat": 2, water: 2 },
  }).state;
  assert.equal(state.status, "in_progress"); // ainda precisa ser End Phase

  const win = applyMissionCommand(def, state, { type: "END_ROUND" });
  assert.equal(win.state.status, "victory");
});

void test("Unitário e Integração: Quests 5 e 6 (The Commandry & In Caligine Abditus) — fuga individual e coletiva na Exit Zone", () => {
  for (const qNum of [5, 6] as const) {
    const match = createPlayableMatch({
      scenarioId: qNum,
      seed: 100 + qNum,
      participants: [
        { playerId: "p1", characterId: "clovis" },
        { playerId: "p2", characterId: "silas" },
      ],
    });
    const def = match.missionDefinition;
    if (match.exitZoneId === null || match.exitZoneId === "") {
      assert.fail(`Quest ${qNum} deve definir exitZoneId`);
    }

    let state = moveSurvivorTo(match.mission, "clovis", match.exitZoneId);
    // Clovis escapa individualmente enquanto Silas ainda não está na saída
    const esc1 = applyMissionCommand(def, state, {
      type: "ESCAPE_SURVIVOR",
      survivorId: "clovis",
    });
    assert.equal(esc1.ok, true);
    assert.equal(esc1.state.survivors["clovis"].escaped, true);
    assert.equal(esc1.state.status, "in_progress");

    // Silas chega à saída e escapa -> vitória
    state = moveSurvivorTo(esc1.state, "silas", match.exitZoneId);
    const esc2 = applyMissionCommand(def, state, {
      type: "ESCAPE_SURVIVOR",
      survivorId: "silas",
    });
    assert.equal(esc2.ok, true);
    assert.equal(esc2.state.status, "victory");
  }
});

void test("Unitário e Integração: Quest 7 (Dead Trail) — objetivos + 2 artefatos de Vault e DEPOIS fuga pela Exit Zone", () => {
  const match = createPlayableMatch({
    scenarioId: 7,
    seed: 17,
    participants: [{ playerId: "p1", characterId: "nelly" }],
  });
  const def = match.missionDefinition;
  if (match.exitZoneId === null || match.exitZoneId === "") {
    assert.fail("Quest 7 deve definir exitZoneId");
  }
  let state = match.mission;

  // Ir direto à saída sem objetivos/artefatos não vence
  state = moveSurvivorTo(state, "nelly", match.exitZoneId);
  assert.equal(evaluateMissionOutcome(def, state).state.status, "in_progress");

  // Coletar todos objetivos e os 2 artefatos de Vault
  for (const token of def.objectiveTokens ?? []) {
    state = moveSurvivorTo(state, "nelly", token.zoneId);
    state = applyMissionCommand(def, state, {
      type: "TAKE_OBJECTIVE",
      survivorId: "nelly",
      objectiveId: token.id,
    }).state;
  }
  for (const vault of def.vaults ?? []) {
    state = moveSurvivorTo(state, "nelly", vault.zoneId);
    state = applyMissionCommand(def, state, {
      type: "TAKE_VAULT_ARTIFACT",
      survivorId: "nelly",
      vaultId: vault.id,
    }).state;
  }
  assert.equal(state.status, "in_progress");

  // Agora escapar pela Exit Zone -> vitória
  state = moveSurvivorTo(state, "nelly", match.exitZoneId);
  const win = applyMissionCommand(def, state, {
    type: "ESCAPE_SURVIVOR",
    survivorId: "nelly",
  });
  assert.equal(win.state.status, "victory");
});

void test("Unitário e Integração: Quest 8 (The Evil Temple) — 2 armas do Vault violeta + matar Abominação", () => {
  const match = createPlayableMatch({
    scenarioId: 8,
    seed: 18,
    participants: [{ playerId: "p1", characterId: "samson" }],
  });
  const def = match.missionDefinition;
  const violetVault = def.vaults?.find((v) => v.color === "violet");
  assert.ok(violetVault);
  assert.equal(violetVault.initialArtifacts.length, 2);

  let state = moveSurvivorTo(match.mission, "samson", violetVault.zoneId);
  state = applyMissionCommand(def, state, {
    type: "TAKE_VAULT_ARTIFACT",
    survivorId: "samson",
    vaultId: violetVault.id,
  }).state;
  state = applyMissionCommand(def, state, {
    type: "TAKE_VAULT_ARTIFACT",
    survivorId: "samson",
    vaultId: violetVault.id,
  }).state;
  assert.equal(state.status, "in_progress");

  const win = applyMissionCommand(def, state, {
    type: "RECORD_ENEMY_KILL",
    survivorId: "samson",
    enemyType: "abomination",
  });
  assert.equal(win.state.status, "victory");
});

void test("Unitário e Integração: Quest 9 (The Hellhole) — ordem obrigatória: consolidar spawns no Hellhole e depois Dragon Fire", () => {
  const match = createPlayableMatch({
    scenarioId: 9,
    seed: 19,
    participants: [{ playerId: "p1", characterId: "baldric" }],
  });
  const def = match.missionDefinition;
  const hellholeZone = "t4:c";
  let state = match.mission;

  // Dragon Fire ANTES de consolidar spawns não vence
  state = applyMissionCommand(def, state, {
    type: "TRIGGER_DRAGON_FIRE",
    survivorId: "baldric",
    zoneId: hellholeZone,
  }).state;
  assert.equal(state.status, "in_progress");

  // Cada objetivo concede +5 XP e trigger de Dragon Bile gratuito
  const firstToken = def.objectiveTokens?.[0];
  assert.ok(firstToken);
  state = moveSurvivorTo(state, "baldric", firstToken.zoneId);
  const objRes = applyMissionCommand(def, state, {
    type: "TAKE_OBJECTIVE",
    survivorId: "baldric",
    objectiveId: firstToken.id,
  });
  assert.equal(objRes.state.survivors["baldric"].xp, 5);
  assert.equal(
    objRes.events.some(
      (e) => e.type === "QUEST_RULE_TRIGGERED" && e.triggerKind === "grant_free_dragon_bile",
    ),
    true,
  );

  // Consolidar todos os spawns no Hellhole (como Dragon Fire já ocorreu na zona, ou disparando em seguida)
  const consolidated = applyMissionCommand(def, objRes.state, {
    type: "CONSOLIDATE_SPAWN_ZONES",
    spawnZones: [hellholeZone, hellholeZone, hellholeZone],
  });
  assert.equal(consolidated.state.status, "victory");
});

void test("Unitário e Integração: Quest 10 (Trial by Fire) — porta violeta só destrava com TODOS objetivos; vitória ao matar Abominação", () => {
  const match = createPlayableMatch({
    scenarioId: 10,
    seed: 20,
    participants: [{ playerId: "p1", characterId: "clovis" }],
  });
  const def = match.missionDefinition;
  const violetDoor = def.coloredDoors?.find((d) => d.color === "violet");
  assert.ok(violetDoor);
  assert.equal(violetDoor.unlockCondition.kind, "all_objectives");

  // Coletar objetivos um por um: porta violeta permanece trancada até o último
  let state = match.mission;
  const tokens = def.objectiveTokens ?? [];
  assert.ok(tokens.length >= 2);

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    state = moveSurvivorTo(state, "clovis", token.zoneId);
    const res = applyMissionCommand(def, state, {
      type: "TAKE_OBJECTIVE",
      survivorId: "clovis",
      objectiveId: token.id,
    });
    assert.equal(res.ok, true);
    state = res.state;
    if (i < tokens.length - 1) {
      assert.equal(state.unlockedDoorIds?.includes(violetDoor.doorId), false);
    } else {
      assert.equal(state.unlockedDoorIds?.includes(violetDoor.doorId), true);
    }
  }

  // Vitória ao eliminar a Abominação
  const win = applyMissionCommand(def, state, {
    type: "RECORD_ENEMY_KILL",
    survivorId: "clovis",
    enemyType: "abomination",
  });
  assert.equal(win.state.status, "victory");
});

void test("Regressão: todas as 11 Quests (0–10) usam regras oficiais (officialQuest) e validam limpo", () => {
  assert.equal(SCENARIO_CATALOG.length, 11);
  for (const spec of SCENARIO_CATALOG) {
    const n = spec.number;
    const match = createPlayableMatch({
      scenarioId: n,
      seed: 500 + n,
      participants: [{ playerId: "p1", characterId: "clovis" }],
    });
    const def = match.missionDefinition;
    assert.equal(validateMissionDefinition(def).valid, true);
    assert.ok(def.officialQuest, `Quest ${n} deve definir officialQuest`);
    assert.equal(def.officialQuest.kind, "official_quest");
    assert.equal(def.officialQuest.questNumber, n);
    assert.ok(def.officialQuest.requirements.length > 0);
    assert.ok(def.officialQuest.specialRules.length > 0);

    // Regressão: acender farol legado na startZoneId NÃO conclui nenhuma das 11 Quests oficiais
    const legacyAttempt = applyMissionCommand(def, match.mission, {
      type: "LIGHT_BEACON",
      survivorId: "clovis",
      zoneId: def.startZoneId,
    });
    assert.equal(
      legacyAttempt.state.status,
      "in_progress",
      `Quest ${n} não pode vencer usando apenas farol protótipo legado`,
    );
  }
});
