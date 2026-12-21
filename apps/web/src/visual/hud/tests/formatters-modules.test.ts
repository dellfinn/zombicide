import assert from "node:assert/strict";
import test from "node:test";

import {
  createHudActionIntent,
  findActionAvailability,
  mapActionBarItems,
} from "../formatters/actionBarMapper.ts";
import {
  formatCombatResult,
  formatEventLog,
  formatMissionStatus,
  formatQuestRequirementPt,
} from "../formatters/missionAndLogFormatters.ts";
import type {
  CharacterSheetViewModel,
  CombatResultView,
  HudLogEntry,
  MissionStatusView,
} from "../types.ts";

function makeSheet(overrides: Partial<CharacterSheetViewModel> = {}): CharacterSheetViewModel {
  return {
    characterId: "nelly",
    name: "Nelly",
    controllerId: "p1",
    zoneId: "t0:z1",
    health: 3,
    maxHealth: 3,
    actionsRemaining: 3,
    xp: 5,
    dangerLevel: "blue",
    pressureLevel: 0,
    isActiveTurn: true,
    unlockedSkills: [],
    hands: [
      { instanceId: "h1", definitionId: "short-sword", name: "Espada Curta", category: "weapon" },
    ],
    backpack: [],
    armor: null,
    handCapacity: 2,
    backpackCapacity: 5,
    actions: [
      { action: "move", enabled: true, disabledReason: null },
      { action: "search", enabled: false, disabledReason: "Zona sem busca." },
      { action: "trade", enabled: false, disabledReason: null },
      { action: "attack", enabled: true, disabledReason: null },
      { action: "open_door", enabled: false, disabledReason: null },
      { action: "end_turn", enabled: true, disabledReason: null },
    ],
    ...overrides,
  };
}

test("actionBarMapper lida com sheet nula, extração de disponibilidade e overrides extras", () => {
  const disabledBar = mapActionBarItems(null, {
    interactLabel: "Pegar Objetivo",
    interactShortLabel: "Objetivo",
  });
  assert.equal(disabledBar.length, 9);
  assert.ok(disabledBar.every((btn) => !btn.enabled));
  const interactNull = disabledBar.find((btn) => btn.kind === "interact");
  assert.equal(interactNull?.label, "Pegar Objetivo");
  assert.equal(interactNull?.shortLabel, "Objetivo");

  const sheet = makeSheet();
  assert.equal(findActionAvailability(sheet.actions, "move")?.enabled, true);
  assert.equal(findActionAvailability(sheet.actions, "search")?.disabledReason, "Zona sem busca.");

  const activeBar = mapActionBarItems(sheet, {
    canInteract: true,
    interactLabel: "Abrir Cofre",
    interactShortLabel: "Cofre",
  });
  const byKind = new Map(activeBar.map((b) => [b.kind, b]));
  assert.equal(byKind.get("move")?.enabled, true);
  assert.equal(byKind.get("search")?.disabledReason, "Zona sem busca.");
  assert.equal(byKind.get("equip")?.enabled, true);
  assert.equal(byKind.get("interact")?.enabled, true);
  assert.equal(byKind.get("interact")?.shortLabel, "Cofre");
  assert.equal(byKind.get("make_noise")?.enabled, true);
  assert.equal(byKind.get("make_noise")?.shortcut, "N");
  assert.equal(byKind.get("end_turn")?.isDestructive, true);

  assert.deepEqual(createHudActionIntent("attack", "nelly"), {
    type: "attack",
    characterId: "nelly",
  });
});

test("missionAndLogFormatters cobre combate, requisitos de quest, modos de missão e busca sem acento", () => {
  const combat: CombatResultView = {
    attackId: "atk-1",
    attackerId: "nelly",
    attackerName: "Nelly",
    targetName: "Lerdo",
    weaponName: "Espada Curta",
    rolls: [2, 5],
    effectiveRolls: [3, 6],
    accuracy: 4,
    hits: 1,
    totalDamage: 1,
    eliminatedEnemies: [
      { id: "e1", name: "Lerdo A" },
      { id: "e2", name: "Lerdo B" },
    ],
    xpGained: 2,
  };
  const formattedCombat = formatCombatResult(combat);
  assert.equal(formattedCombat.hitsLabel, "1 acerto");
  assert.equal(formattedCombat.eliminatedLabel, "2 eliminados: Lerdo A, Lerdo B");
  assert.equal(formattedCombat.dice[0]?.isHit, false);
  assert.equal(formattedCombat.dice[1]?.isHit, true);

  const mission: MissionStatusView = {
    missionId: "q3",
    missionName: "A Grande Busca",
    round: 4,
    phase: "players",
    activePlayerId: "nelly",
    activePlayerName: "Nelly",
    status: "in_progress",
    objective: { kind: "escort_cart", originZoneId: "z0", destinationZoneId: "z9" },
    cartZoneId: "z4",
    activeBeaconZones: ["z1"],
    litZones: ["z1", "z2"],
    pressureLevel: 2,
    objectiveTokens: {
      obj1: { id: "obj1", zoneId: "z2", color: "red", taken: true, revealed: true },
      obj2: { id: "obj2", zoneId: "z3", color: "blue", taken: false, revealed: true },
    },
    vaultArtifactsTakenCount: 1,
    killedEnemiesByType: { abomination: 1 },
  };

  assert.equal(
    formatQuestRequirementPt({ kind: "take_all_objectives" }, mission, 1, 2),
    "Coletar todos os objetivos (1/2)",
  );
  assert.equal(
    formatQuestRequirementPt(
      { kind: "take_specific_objective", objectiveId: "obj1" },
      mission,
      1,
      2,
    ),
    "Objetivo-chave coletado",
  );
  assert.equal(
    formatQuestRequirementPt({ kind: "take_vault_artifacts", count: 2 }, mission, 1, 2),
    "Coletar artefatos de cofre (1/2)",
  );
  assert.equal(
    formatQuestRequirementPt(
      { kind: "kill_enemy_type", enemyType: "abomination", count: 1 },
      mission,
      1,
      2,
    ),
    "Eliminar Abominação (1/1)",
  );
  assert.equal(
    formatQuestRequirementPt(
      { kind: "trigger_dragon_fire_in_zone", targetZoneId: "z7" },
      mission,
      1,
      2,
    ),
    "Acender Fogo de Dragão em z7",
  );

  const escortOnly: MissionStatusView = { ...mission, objectiveTokens: undefined };
  const formattedEscort = formatMissionStatus(escortOnly);
  assert.match(formattedEscort.objectiveProgressText, /Carroça em z4 → destino z9/);

  const entries: HudLogEntry[] = [
    {
      id: "l1",
      sequence: 1,
      timestamp: "10:00",
      category: "action",
      actorName: "Nelly",
      message: "Abriu o portão norte",
      round: 1,
    },
    {
      id: "l2",
      sequence: 2,
      timestamp: "10:01",
      category: "rejection",
      actorName: "Clovis",
      message: "Falhou",
      rejectionCode: "DOOR_LOCKED",
      round: 1,
    },
  ];
  const filtered = formatEventLog(entries, { query: "portao", order: "asc" });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0]?.id, "l1");

  const rejections = formatEventLog(entries, { category: "rejection" });
  assert.equal(rejections.length, 1);
  assert.equal(rejections[0]?.displayMessage, "Esta porta está trancada.");
});
