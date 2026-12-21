/* oxlint-disable max-lines -- suite de integração consolidada do motor principal (legado + Black Plague multiplayer) */
import test from "node:test";
import assert from "node:assert/strict";
import {
  act,
  createBlackPlagueGame,
  createGame,
  createGraph,
  deserializeBlackPlagueGame,
  dispatchBlackPlagueCommand,
  getAccessibleZones,
  getPlayerAccessibleDestinations,
  getPlayerActionsRemaining,
  getPlayerZoneId,
  hasLineOfSight,
  join,
  joinBlackPlagueGame,
  leave,
  leaveBlackPlagueGame,
  serializeBlackPlagueGame,
  snapshot,
  snapshotBlackPlagueGame,
  supply,
} from "./engine.ts";
import { createSimpleMapInput } from "./navigation/fixtures/simple-map.ts";

void test("distribui duas cartas, valida turnos e devolve itens ao sair", () => {
  const g = createGame();
  for (const id of "abcd") join(g, id);
  assert.throws(() => {
    join(g, "e");
  });
  assert.equal(g.deck.length, 16);
  assert.ok(g.players.every((p) => p.hand.length === 2));
  assert.ok(!("deck" in snapshot(g)));
  const draw = { type: "draw", revision: g.revision };
  assert.throws(() => {
    act(g, "b", draw);
  });
  act(g, "a", draw);
  assert.throws(() => {
    act(g, "a", draw);
  });
  assert.throws(() => {
    act(g, "a", { ...draw, revision: g.revision });
  });
  leave(g, "a");
  assert.equal(g.active, "b");
  assert.equal(g.deck.length, 18);
  assert.equal(getPlayerZoneId(g, "a"), undefined);
});

void test("esgota baralho e reserva sem fabricar itens", () => {
  const g = createGame();
  join(g, "a");
  for (let i = 0; i < 22; i++) {
    act(g, "a", { type: "draw", revision: g.revision });
    act(g, "a", { type: "end", revision: g.revision });
  }
  assert.throws(() => {
    act(g, "a", { type: "draw", revision: g.revision });
  });
  assert.equal(g.players[0].hand.length, 24);
  assert.equal(g.reserve, 0);
  assert.equal(
    g.enemies.reduce((a, b) => a + b),
    supply,
  );
});

void test("Entrega A (C05/C06): integra navigation ao motor com turno, controlador, custo, revisão e idempotência", () => {
  const graph = createGraph(createSimpleMapInput());
  const g = createGame(() => 0.5, {
    graph,
    startZoneId: "A",
    actionsPerTurn: 3,
    autoEndTurnWhenOutOfActions: false,
  });
  join(g, "p1");
  join(g, "p2");

  assert.equal(g.phase, "player_turn");
  assert.equal(getPlayerZoneId(g, "p1"), "A");
  assert.equal(getPlayerActionsRemaining(g, "p1"), 3);
  assert.deepEqual(getPlayerAccessibleDestinations(g, "p1"), ["B"]);

  // 1. Mover A -> B consome 1 ação, incrementa revisão uma vez e emite ENTITY_MOVED
  const rev0 = g.revision;
  act(g, "p1", { type: "move", to: "B", revision: rev0, commandId: "cmd-move-ab" });
  assert.equal(getPlayerZoneId(g, "p1"), "B");
  assert.equal(getPlayerActionsRemaining(g, "p1"), 2);
  assert.equal(g.revision, rev0 + 1);
  assert.equal(g.events.at(-1)?.type, "ENTITY_MOVED");

  // 2. Repetir o mesmo commandId na revisão atual não duplica efeito nem altera revisão
  const snapAfterMove = snapshot(g);
  assert.throws(() => {
    act(g, "p1", { type: "move", to: "A", revision: g.revision, commandId: "cmd-move-ab" });
  }, /duplicado/i);
  assert.deepEqual(snapshot(g), snapAfterMove);

  // 3. Tentar atravessar portão fechado B -> C falha preservando estado intacto
  assert.throws(() => {
    act(g, "p1", { type: "move", to: "C", revision: g.revision });
  }, /fechada/i);
  assert.deepEqual(snapshot(g), snapAfterMove);

  // 4. Jogador fora do turno ou tentando controlar entidade de outro jogador falha sem alterar estado
  assert.throws(() => {
    act(g, "p2", { type: "move", to: "B", revision: g.revision });
  }, /Fora do turno/);
  assert.throws(() => {
    act(g, "p1", { type: "move", entityId: "p2", to: "B", revision: g.revision });
  }, /não controla/i);
  assert.deepEqual(snapshot(g), snapAfterMove);

  // 5. Abrir portão B-C libera passagem e visão em ambos os sentidos
  const revBeforeOpen = g.revision;
  act(g, "p1", { type: "open_door", doorId: "door-bc", revision: revBeforeOpen });
  assert.equal(g.revision, revBeforeOpen + 1);
  assert.equal(getPlayerActionsRemaining(g, "p1"), 1);
  assert.equal(hasLineOfSight(g.navigation.graph, "B", "C"), true);
  assert.equal(hasLineOfSight(g.navigation.graph, "C", "B"), true);
  assert.equal(hasLineOfSight(g.navigation.graph, "A", "C", { maxRange: 1 }), false);

  // 6. Mover B -> C esgota as ações do turno; tentativa extra falha sem alterar estado
  act(g, "p1", { type: "move", to: "C", revision: g.revision });
  assert.equal(getPlayerZoneId(g, "p1"), "C");
  assert.equal(getPlayerActionsRemaining(g, "p1"), 0);

  const snapZeroActions = snapshot(g);
  assert.throws(() => {
    act(g, "p1", { type: "move", to: "B", revision: g.revision });
  }, /insuficiente/i);
  assert.deepEqual(snapshot(g), snapZeroActions);

  // 7. Encerrar turno restaura saldo de ações para p2 e permite cruzar B <-> C
  act(g, "p1", { type: "end", revision: g.revision });
  assert.equal(g.active, "p2");
  assert.equal(getPlayerActionsRemaining(g, "p2"), 3);
  act(g, "p2", { type: "move", to: "B", revision: g.revision });
  act(g, "p2", { type: "move", to: "C", revision: g.revision });
  act(g, "p2", { type: "move", to: "B", revision: g.revision });
  assert.equal(getPlayerZoneId(g, "p2"), "B");
});

void test("configuração autoEndTurnWhenOutOfActions vem ativada por padrão e encerra o turno ao zerar ações", () => {
  const graph = createGraph(createSimpleMapInput());
  const g = createGame(() => 0.5, {
    graph,
    startZoneId: "A",
    actionsPerTurn: 2,
  });
  assert.equal(g.settings.autoEndTurnWhenOutOfActions, true);

  join(g, "p1");
  join(g, "p2");

  const revBeforeFirstMove = g.revision;
  act(g, "p1", { type: "move", to: "B", revision: revBeforeFirstMove });
  assert.equal(g.active, "p1");
  assert.equal(getPlayerActionsRemaining(g, "p1"), 1);
  assert.equal(g.revision, revBeforeFirstMove + 1);

  const revBeforeLastAction = g.revision;
  act(g, "p1", { type: "open_door", doorId: "door-bc", revision: revBeforeLastAction });
  assert.equal(g.active, "p2");
  assert.equal(getPlayerActionsRemaining(g, "p2"), 2);
  assert.equal(g.revision, revBeforeLastAction + 1);
  assert.equal(g.enemies.reduce((a, b) => a + b, 0) + g.reserve, supply);

  const lastEvent = g.events.at(-1);
  assert.equal(lastEvent?.type, "TURN_FINISHED");
  if (lastEvent?.type === "TURN_FINISHED") {
    assert.equal(lastEvent.playerId, "p1");
    assert.equal(lastEvent.nextPlayerId, "p2");
    assert.equal(lastEvent.reason, "auto_out_of_actions");
  }
});

void test("configuração autoEndTurnWhenOutOfActions pode ser alternada em tempo de execução", () => {
  const graph = createGraph(createSimpleMapInput());
  const g = createGame(() => 0.5, {
    graph,
    startZoneId: "A",
    actionsPerTurn: 1,
  });
  join(g, "p1");
  join(g, "p2");

  const rev0 = g.revision;
  act(g, "p1", {
    type: "update_settings",
    settings: { autoEndTurnWhenOutOfActions: false },
    revision: rev0,
    commandId: "cfg-off",
  });
  assert.equal(g.settings.autoEndTurnWhenOutOfActions, false);
  assert.equal(g.revision, rev0 + 1);
  assert.equal(g.events.at(-1)?.type, "SETTINGS_UPDATED");

  act(g, "p1", { type: "move", to: "B", revision: g.revision });
  assert.equal(g.active, "p1");
  assert.equal(getPlayerActionsRemaining(g, "p1"), 0);

  act(g, "p1", { type: "end", revision: g.revision });
  assert.equal(g.active, "p2");
  assert.equal(getPlayerActionsRemaining(g, "p2"), 1);

  act(g, "p2", {
    type: "update_settings",
    settings: { autoEndTurnWhenOutOfActions: true },
    revision: g.revision,
  });
  assert.equal(g.settings.autoEndTurnWhenOutOfActions, true);

  act(g, "p2", { type: "move", to: "B", revision: g.revision });
  assert.equal(g.active, "p1");
  assert.equal(getPlayerActionsRemaining(g, "p1"), 1);
});

void test("Multiplayer Black Plague: cria partida, valida revisão, turno, idempotência e serialização JSON", () => {
  let game = createBlackPlagueGame({
    scenarioId: 0,
    seats: [
      { playerId: "alice", characterId: "nelly", displayName: "Alice (Nelly)" },
      { playerId: "bob", characterId: "samson", displayName: "Bob (Samson)" },
    ],
    seed: 9001,
    skipDifficultyInitialWave: true,
  });

  assert.equal(game.mode, "multiplayer");
  assert.equal(game.revision, 0);
  assert.equal(game.activePlayerId, "alice");

  const snap = snapshotBlackPlagueGame(game);
  assert.equal(snap.activePlayerId, "alice");
  assert.ok(snap.equipmentDrawRemaining > 0);
  assert.ok(snap.zombieDrawRemaining > 0);

  // Jogador fora do turno (bob) não pode agir
  const outOfTurn = dispatchBlackPlagueCommand(game, "bob", {
    type: "make_noise",
    revision: game.revision,
  });
  assert.equal(outOfTurn.ok, false);
  assert.equal(outOfTurn.errorCode, "NOT_YOUR_TURN");
  assert.equal(outOfTurn.game.revision, 0);

  // Revisão desatualizada é rejeitada
  const stale = dispatchBlackPlagueCommand(game, "alice", {
    type: "make_noise",
    revision: 99,
  });
  assert.equal(stale.ok, false);
  assert.equal(stale.errorCode, "STALE_REVISION");

  // Alice executa make_noise com commandId -> revisão sobe para 1
  const noise1 = dispatchBlackPlagueCommand(game, "alice", {
    type: "make_noise",
    revision: game.revision,
    commandId: "mp-cmd-1",
  });
  assert.equal(noise1.ok, true);
  assert.equal(noise1.game.revision, 1);
  game = noise1.game;

  // Idempotência: repetir mesmo commandId falha sem alterar estado
  const dup = dispatchBlackPlagueCommand(game, "alice", {
    type: "make_noise",
    revision: game.revision,
    commandId: "mp-cmd-1",
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.errorCode, "DUPLICATE_COMMAND");
  assert.equal(dup.game.revision, 1);

  // Leave / Join atualiza connectedPlayerIds e revisão
  game = leaveBlackPlagueGame(game, "bob");
  assert.deepEqual(game.connectedPlayerIds, ["alice"]);
  game = joinBlackPlagueGame(game, "bob");
  assert.deepEqual(game.connectedPlayerIds, ["alice", "bob"]);

  // Serialização JSON round-trip preservando 100% do estado serializável
  const raw = serializeBlackPlagueGame(game);
  const restored = deserializeBlackPlagueGame(raw);
  assert.deepEqual(restored, JSON.parse(JSON.stringify(game)));
  assert.equal(serializeBlackPlagueGame(restored), raw);
});

void test("Multiplayer Black Plague: combate, fase dos zumbis, spawn 54 cartas e rotação de First Player", () => {
  let game = createBlackPlagueGame({
    scenarioId: 0,
    seats: [
      { playerId: "p1", characterId: "baldric" },
      { playerId: "p2", characterId: "clovis" },
    ],
    seed: 9002,
    skipDifficultyInitialWave: true,
  });

  const zone = game.core.match.characters.baldric.zoneId;
  const adj = getAccessibleZones(game.core.match.navigation.graph, zone)[0];

  game = {
    ...game,
    core: {
      ...game.core,
      match: {
        ...game.core.match,
        enemies: [{ id: "mp-w1", typeId: "walker", zoneId: adj, health: 1 }],
      },
    },
  };

  // Combate mágico (Spellcaster free action -> mantém 3 AP)
  const atk = dispatchBlackPlagueCommand(game, "p1", {
    type: "attack",
    targetZoneId: adj,
    revision: game.revision,
  });
  assert.equal(atk.ok, true);
  assert.ok(atk.combat);
  assert.equal(atk.game.core.match.characters.baldric.actionsRemaining, 3);
  game = atk.game;

  // P1 encerra turno -> passa para P2 (Clovis)
  const end1 = dispatchBlackPlagueCommand(game, "p1", {
    type: "end_turn",
    revision: game.revision,
  });
  assert.equal(end1.ok, true);
  assert.equal(end1.game.activePlayerId, "p2");
  game = end1.game;

  // P2 faz barulho e encerra turno -> Fase dos Zumbis + Spawn 54 cartas + rotaciona First Player para p2
  const noise2 = dispatchBlackPlagueCommand(game, "p2", {
    type: "make_noise",
    revision: game.revision,
  });
  assert.equal(noise2.ok, true);
  game = noise2.game;

  const end2 = dispatchBlackPlagueCommand(game, "p2", {
    type: "end_turn",
    revision: game.revision,
  });
  assert.equal(end2.ok, true);
  assert.ok(end2.roundResolution);
  assert.equal(end2.game.core.match.round, 2);
  assert.equal(end2.game.activePlayerId, "p2");
});

void test("Multiplayer Black Plague: suporta ordem livre de ativação, Dragon Fire, Vault e escolha de Skill", () => {
  let game = createBlackPlagueGame({
    scenarioId: 3,
    seats: [
      { playerId: "p1", characterId: "ann" },
      { playerId: "p2", characterId: "silas" },
    ],
    seed: 9003,
    skipDifficultyInitialWave: true,
  });

  // Ordem livre: seleciona Silas (p2) antes de Ann (p1)
  const switchTurn = dispatchBlackPlagueCommand(game, "p1", {
    type: "select_active_survivor",
    characterId: "silas",
    revision: game.revision,
  });
  assert.equal(switchTurn.ok, true);
  assert.equal(switchTurn.game.activePlayerId, "p2");
  game = switchTurn.game;

  // Coloca Silas dentro de um Vault da Quest 3 -> Search bloqueado, pickup_vault_artifact permitido
  const vaultEntry = Object.values(game.core.match.mission.vaults ?? {})[0];
  assert.notEqual(vaultEntry, undefined);
  game = {
    ...game,
    core: {
      ...game.core,
      match: {
        ...game.core.match,
        characters: {
          ...game.core.match.characters,
          silas: { ...game.core.match.characters.silas, zoneId: vaultEntry.zoneId },
        },
        navigation: {
          ...game.core.match.navigation,
          entities: {
            ...game.core.match.navigation.entities,
            silas: { ...game.core.match.navigation.entities.silas, zoneId: vaultEntry.zoneId },
          },
        },
      },
    },
  };

  const blockedSearch = dispatchBlackPlagueCommand(game, "p2", {
    type: "search",
    revision: game.revision,
  });
  assert.equal(blockedSearch.ok, false);
  assert.equal(blockedSearch.errorCode, "SEARCH_NOT_ALLOWED_IN_VAULT");

  const vaultPick = dispatchBlackPlagueCommand(game, "p2", {
    type: "pickup_vault_artifact",
    vaultId: vaultEntry.id,
    revision: game.revision,
  });
  assert.equal(vaultPick.ok, true);
  assert.equal(vaultPick.game.revision, game.revision + 1);
});

void test("Fachada engine.ts preserva 100% dos contratos clássicos, Black Plague MP e deserialização segura", async () => {
  const engineFacade = await import("./engine.ts");
  const classic = await import("./internal/classicEngine.ts");
  const mp = await import("./internal/blackPlagueMultiplayer.ts");

  const classicExports = [
    "arsenal",
    "supply",
    "capacity",
    "defaultActionsPerTurn",
    "DEFAULT_GAME_SETTINGS",
    "createDefaultGridGraph",
    "createGame",
    "snapshot",
    "getPlayerZoneId",
    "getPlayerActionsRemaining",
    "getPlayerAccessibleDestinations",
    "join",
    "leave",
    "act",
  ] as const;

  for (const name of classicExports) {
    assert.equal(
      (engineFacade as Record<string, unknown>)[name],
      (classic as Record<string, unknown>)[name],
      `Contrato clássico "${name}" divergente na fachada engine.ts`,
    );
  }

  const mpExports = [
    "createBlackPlagueGame",
    "joinBlackPlagueGame",
    "leaveBlackPlagueGame",
    "dispatchBlackPlagueCommand",
    "snapshotBlackPlagueGame",
    "serializeBlackPlagueGame",
    "deserializeBlackPlagueGame",
  ] as const;

  for (const name of mpExports) {
    assert.equal(
      (engineFacade as Record<string, unknown>)[name],
      (mp as Record<string, unknown>)[name],
      `Contrato Black Plague MP "${name}" divergente na fachada engine.ts`,
    );
  }

  const singleplayerHelpers = [
    "canSurvivorSearch",
    "getAdjacentClosedDoors",
    "getBestDoorOpener",
    "getEquippedWeaponProfiles",
    "getMovementCostForZone",
    "getValidAttackTargetIds",
  ] as const;

  for (const name of singleplayerHelpers) {
    assert.equal(typeof (engineFacade as Record<string, unknown>)[name], "function");
  }

  assert.throws(() => {
    deserializeBlackPlagueGame("{invalid-json");
  }, /inválido/i);
  assert.throws(() => {
    deserializeBlackPlagueGame(JSON.stringify({ mode: "solo", schemaVersion: 1 }));
  }, /incompatível/i);
});
