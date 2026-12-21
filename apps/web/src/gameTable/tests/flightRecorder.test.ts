import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSoloMatch } from "../../../../../packages/engine/singleplayer/index.ts";
import { projectBoardView } from "../../../../../packages/engine/view/index.ts";
import {
  buildBoardDebugSnapshot,
  createFlightRecorderStore,
  formatDiagnosticReport,
  type FlightRecorderEvent,
} from "../flightRecorder.ts";

describe("gameTable/flightRecorder — diagnóstico ao vivo e ring buffer", () => {
  it("buildBoardDebugSnapshot captura estado completo e compacto da partida (Quest 1)", () => {
    const solo = createSoloMatch({
      scenarioId: 1,
      characterIds: ["samson", "silas"],
      difficulty: "normal",
      seed: 42,
      skipDifficultyInitialWave: true,
    });
    const boardView = projectBoardView({
      navigation: solo.match.navigation,
      activeEntityId: "samson",
      selectedZoneId: "t0:nw",
      mission: solo.match.mission,
      enemies: solo.match.enemies,
    });

    const snapshot = buildBoardDebugSnapshot({
      match: solo.match,
      interactionMode: "move",
      activeSkillId: null,
      selectedZoneId: "t0:nw",
      hoveredZoneId: "t0:ne",
      activeCharacterId: "samson",
      activeCharacterName: "Samson",
      activeZoneId: "t0:nw",
      accessibleDestinationIds: boardView.accessibleDestinationIds,
      movementCosts: { "t0:w": 1 },
    });

    assert.equal(snapshot.round, 1);
    assert.equal(snapshot.interactionMode, "move");
    assert.equal(snapshot.activeCharacter.id, "samson");
    assert.equal(snapshot.activeCharacter.zoneId, "t0:nw");
    assert.equal(snapshot.activeCharacter.actionsRemaining, 3);
    assert.equal(snapshot.survivors.length, 2);
    assert.ok(snapshot.objectives.length > 0, "Deve listar objetivos não coletados");
    assert.equal(snapshot.vaults.length, 2, "Quest 1 deve listar as 2 criptas");
    assert.ok(
      snapshot.doors.some((d) => d.isVaultDoor),
      "Deve sinalizar portas de cripta no snapshot",
    );
  });

  it("createFlightRecorderStore respeita limite do ring buffer, encaminha ao transport e limpa corretamente", () => {
    const sent: FlightRecorderEvent[] = [];
    let clearedCount = 0;

    const store = createFlightRecorderStore({
      maxEvents: 3,
      transport: {
        sendEvent: (ev) => {
          sent.push(ev);
        },
        clearRemote: () => {
          clearedCount += 1;
        },
      },
    });

    store.record("ui_click", "Clique 1", { zoneId: "t0:nw" });
    store.record("mode_change", "Modo move");
    store.record("command", "Move t0:w");
    store.record("rejection", "Saldo insuficiente", { errorCode: "INSUFFICIENT_ACTIONS" });

    assert.equal(sent.length, 4);
    const recent = store.getRecentEvents(10);
    assert.equal(recent.length, 3, "Ring buffer deve descartar eventos mais antigos");
    assert.equal(recent[0].seq, 2);
    assert.equal(recent[2].kind, "rejection");

    assert.equal(store.getRecentEvents(0).length, 0);

    store.clear();
    assert.equal(store.getRecentEvents(10).length, 0);
    assert.equal(clearedCount, 1);
  });

  it("formatDiagnosticReport serializa snapshot + eventos recentes em JSON válido", () => {
    const solo = createSoloMatch({
      scenarioId: 1,
      characterIds: ["samson"],
      difficulty: "normal",
      seed: 7,
      skipDifficultyInitialWave: true,
    });
    const snapshot = buildBoardDebugSnapshot({
      match: solo.match,
      interactionMode: "inspect",
      activeSkillId: null,
      selectedZoneId: null,
      hoveredZoneId: null,
      activeCharacterId: "samson",
      activeCharacterName: "Samson",
      activeZoneId: "t0:nw",
      accessibleDestinationIds: [],
      movementCosts: {},
    });
    const store = createFlightRecorderStore();
    store.record("ui_click", "Clique em objetivo", { tokenId: "q1-obj-red-1" });

    const json = formatDiagnosticReport(snapshot, store.getRecentEvents(10));
    const parsed: unknown = JSON.parse(json);
    assert.ok(typeof parsed === "object" && parsed !== null);
    assert.ok(json.includes('"id": "samson"'));
    assert.ok(json.includes('"kind": "ui_click"'));
  });
});
