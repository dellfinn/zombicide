import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSoloMatch,
  dispatchSoloCommand,
} from "../../../../../packages/engine/singleplayer/index.ts";
import { projectBoardView } from "../../../../../packages/engine/view/index.ts";
import {
  buildVaultDoorLabel,
  buildVaultZoneBounds,
  expandBoundsForVaults,
  isVaultDoorLocked,
  resolveVaultDoorClickAction,
} from "../vaultHelpers.ts";

describe("gameTable/vaultHelpers — travessia completa de Criptas (Vaults)", () => {
  it("buildVaultZoneBounds posiciona câmaras de cripta fora do tabuleiro sem sobreposição e em Y=0", () => {
    const solo = createSoloMatch({
      scenarioId: 1,
      characterIds: ["silas"],
      difficulty: "normal",
      seed: 42,
    });
    const vaults = solo.match.missionDefinition.vaults ?? [];
    assert.equal(vaults.length, 2);

    const boardBounds = {
      minX: -5,
      maxX: 5,
      minZ: -5,
      maxZ: 5,
      width: 10,
      depth: 10,
      center: [0, 0, 0] as const,
      cols: 2,
      rows: 2,
      tileSize: 5,
      tileThickness: 0.16,
    };
    const vaultBounds = buildVaultZoneBounds(vaults, boardBounds, 5);

    assert.ok(Object.hasOwn(vaultBounds, "vault:yellow"));
    assert.ok(Object.hasOwn(vaultBounds, "vault:violet"));

    const yellow = vaultBounds["vault:yellow"];
    const violet = vaultBounds["vault:violet"];
    assert.equal(yellow.center[1], 0);
    assert.equal(violet.center[1], 0);
    assert.ok(
      yellow.center[0] - yellow.width / 2 > boardBounds.center[0] + boardBounds.width / 2,
      "Câmara da cripta deve ficar fora da borda do tabuleiro",
    );
    assert.notEqual(yellow.center[2], violet.center[2]);

    const expanded = expandBoundsForVaults(boardBounds, vaultBounds);
    assert.ok(expanded.width > boardBounds.width);
    assert.equal(expandBoundsForVaults(boardBounds, {}), boardBounds);
  });

  it("resolveVaultDoorClickAction permite abrir, entrar, abrir segunda saída e sair da cripta", () => {
    // 1. Fechada + herói na entrada -> abrir porta
    assert.deepEqual(
      resolveVaultDoorClickAction({
        matchStatus: "in_progress",
        interactionMode: "move",
        doorId: "vault-door-yellow-1",
        entryZoneId: "t0:ne",
        vaultZoneId: "vault:yellow",
        isOpen: false,
        activeZoneId: "t0:ne",
      }),
      { kind: "open_door", doorId: "vault-door-yellow-1" },
    );

    // 2. Regressão principal (Silas em t0:ne com cripta aberta) -> mover para vault:yellow
    for (const mode of ["move", "inspect"] as const) {
      assert.deepEqual(
        resolveVaultDoorClickAction({
          matchStatus: "in_progress",
          interactionMode: mode,
          doorId: "vault-door-yellow-1",
          entryZoneId: "t0:ne",
          vaultZoneId: "vault:yellow",
          isOpen: true,
          activeZoneId: "t0:ne",
        }),
        { kind: "move", targetZoneId: "vault:yellow" },
      );
    }

    // 3. Herói dentro da cripta clica na segunda saída fechada -> abrir segunda porta
    assert.deepEqual(
      resolveVaultDoorClickAction({
        matchStatus: "in_progress",
        interactionMode: "inspect",
        doorId: "vault-door-yellow-2",
        entryZoneId: "t3:ne",
        vaultZoneId: "vault:yellow",
        isOpen: false,
        activeZoneId: "vault:yellow",
      }),
      { kind: "open_door", doorId: "vault-door-yellow-2" },
    );

    // 4. Herói dentro da cripta clica em saída aberta -> sair para entryZoneId
    assert.deepEqual(
      resolveVaultDoorClickAction({
        matchStatus: "in_progress",
        interactionMode: "move",
        doorId: "vault-door-yellow-2",
        entryZoneId: "t3:ne",
        vaultZoneId: "vault:yellow",
        isOpen: true,
        activeZoneId: "vault:yellow",
      }),
      { kind: "move", targetZoneId: "t3:ne" },
    );

    // 5. Herói em outra zona no modo move -> caminhar até a entrada da cripta
    assert.deepEqual(
      resolveVaultDoorClickAction({
        matchStatus: "in_progress",
        interactionMode: "move",
        doorId: "vault-door-yellow-1",
        entryZoneId: "t0:ne",
        vaultZoneId: "vault:yellow",
        isOpen: true,
        activeZoneId: "t0:nw",
      }),
      { kind: "move_to_entry", targetZoneId: "t0:ne" },
    );

    // 6. Em modo ataque ou habilidade nunca dispara movimento/abertura de cripta
    assert.deepEqual(
      resolveVaultDoorClickAction({
        matchStatus: "in_progress",
        interactionMode: "attack",
        doorId: "vault-door-yellow-1",
        entryZoneId: "t0:ne",
        vaultZoneId: "vault:yellow",
        isOpen: true,
        activeZoneId: "t0:ne",
      }),
      { kind: "none" },
    );
  });

  it("buildVaultDoorLabel gera rótulos contextuais claros para entrada e saída da cripta", () => {
    assert.match(
      buildVaultDoorLabel({
        color: "yellow",
        isOpen: true,
        isHeroHere: true,
        isHeroInVault: false,
      }) ?? "",
      /Cripta Amarela \(Aberta\) · Clique para entrar/,
    );
    assert.match(
      buildVaultDoorLabel({
        color: "violet",
        isOpen: false,
        isHeroHere: false,
        isHeroInVault: true,
      }) ?? "",
      /Saída da Cripta Violeta \(Fechada\) · Clique para abrir/,
    );
    assert.equal(
      buildVaultDoorLabel({
        color: "yellow",
        isOpen: true,
        isHeroHere: false,
        isHeroInVault: false,
      }),
      undefined,
    );
  });

  it("buildVaultDoorLabel não sugere 'Clique para abrir' quando falta arma, ação ou objetivo", () => {
    // Regressão: Baldric (somente Explosão de Mana) na Cripta Amarela fechada
    assert.equal(
      buildVaultDoorLabel({
        color: "yellow",
        isOpen: false,
        isHeroHere: true,
        isHeroInVault: false,
        canOpenDoor: false,
        hasActionsRemaining: true,
      }),
      "Cripta Amarela (Fechada) · Requer arma corpo a corpo",
    );
    // Porta trancada por objetivo da Quest
    assert.equal(
      buildVaultDoorLabel({
        color: "violet",
        isOpen: false,
        isHeroHere: true,
        isHeroInVault: false,
        isLocked: true,
        canOpenDoor: true,
        hasActionsRemaining: true,
      }),
      "Cripta Violeta (Trancada) · Cumpra o objetivo",
    );
    // Sem ações restantes
    assert.equal(
      buildVaultDoorLabel({
        color: "yellow",
        isOpen: false,
        isHeroHere: true,
        isHeroInVault: false,
        canOpenDoor: true,
        hasActionsRemaining: false,
      }),
      "Cripta Amarela (Fechada) · Sem ações",
    );
    assert.equal(
      buildVaultDoorLabel({
        color: "yellow",
        isOpen: true,
        isHeroHere: true,
        isHeroInVault: false,
        hasActionsRemaining: false,
      }),
      "Cripta Amarela (Aberta) · Sem ações",
    );
  });

  it("isVaultDoorLocked respeita estado locked e desbloqueio via missão", () => {
    assert.equal(
      isVaultDoorLocked({
        doorState: "closed",
        doorId: "vault-door-yellow-1",
      }),
      false,
    );
    assert.equal(
      isVaultDoorLocked({
        doorState: "locked",
        doorId: "vault-door-yellow-1",
        coloredDoors: [{ doorId: "vault-door-yellow-1", unlockCondition: { kind: "objective" } }],
        unlockedDoorIds: [],
      }),
      true,
    );
    assert.equal(
      isVaultDoorLocked({
        doorState: "locked",
        doorId: "vault-door-yellow-1",
        coloredDoors: [{ doorId: "vault-door-yellow-1", unlockCondition: { kind: "objective" } }],
        unlockedDoorIds: ["vault-door-yellow-1"],
      }),
      false,
    );
  });

  it("integração Quest 1: Silas entra na Cripta Amarela aberta em t0:ne, coleta artefato e sai por t3:ne", () => {
    let state = createSoloMatch({
      scenarioId: 1,
      characterIds: ["silas"],
      difficulty: "normal",
      seed: 99,
      skipDifficultyInitialWave: true,
    });

    // Posiciona Silas em t0:ne com ações suficientes e abre a primeira porta da cripta amarela
    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          silas: {
            ...state.match.characters.silas,
            zoneId: "t0:ne",
            actionsRemaining: 4,
          },
        },
        navigation: {
          ...state.match.navigation,
          entities: {
            ...state.match.navigation.entities,
            silas: {
              ...state.match.navigation.entities.silas,
              zoneId: "t0:ne",
              actionsRemaining: 4,
            },
          },
          graph: {
            ...state.match.navigation.graph,
            doors: {
              ...state.match.navigation.graph.doors,
              "vault-door-yellow-1": {
                ...state.match.navigation.graph.doors["vault-door-yellow-1"],
                state: "open",
              },
              "vault-door-yellow-2": {
                ...state.match.navigation.graph.doors["vault-door-yellow-2"],
                state: "open",
              },
            },
            connections: {
              ...state.match.navigation.graph.connections,
              "vault-conn:vault-yellow:1": {
                ...state.match.navigation.graph.connections["vault-conn:vault-yellow:1"],
                passage: "open",
              },
              "vault-conn:vault-yellow:2": {
                ...state.match.navigation.graph.connections["vault-conn:vault-yellow:2"],
                passage: "open",
              },
            },
          },
        },
      },
    };

    const boardViewBefore = projectBoardView({
      navigation: state.match.navigation,
      activeEntityId: "silas",
      selectedZoneId: "t0:ne",
      mission: state.match.mission,
      enemies: state.match.enemies,
    });
    assert.ok(boardViewBefore.accessibleDestinationIds.includes("vault:yellow"));

    // Clique na cripta aberta em t0:ne -> move para vault:yellow
    const enterAction = resolveVaultDoorClickAction({
      matchStatus: state.match.mission.status,
      interactionMode: "move",
      doorId: "vault-door-yellow-1",
      entryZoneId: "t0:ne",
      vaultZoneId: "vault:yellow",
      isOpen: true,
      activeZoneId: "t0:ne",
    });
    assert.deepEqual(enterAction, { kind: "move", targetZoneId: "vault:yellow" });

    const enterRes = dispatchSoloCommand(state, {
      type: "move",
      targetZoneId: enterAction.targetZoneId,
    });
    assert.equal(enterRes.ok, true);
    state = enterRes.state;
    assert.equal(state.match.navigation.entities.silas.zoneId, "vault:yellow");

    // Coleta o artefato da cripta
    const pickupRes = dispatchSoloCommand(state, {
      type: "pickup_vault_artifact",
      vaultId: "vault-yellow",
    });
    assert.equal(pickupRes.ok, true);
    state = pickupRes.state;
    assert.equal(state.match.mission.vaults?.["vault-yellow"]?.takenArtifacts.length, 1);

    // Clique na saída aberta em t3:ne -> atravessa para t3:ne
    const exitAction = resolveVaultDoorClickAction({
      matchStatus: state.match.mission.status,
      interactionMode: "move",
      doorId: "vault-door-yellow-2",
      entryZoneId: "t3:ne",
      vaultZoneId: "vault:yellow",
      isOpen: true,
      activeZoneId: "vault:yellow",
    });
    assert.deepEqual(exitAction, { kind: "move", targetZoneId: "t3:ne" });

    const exitRes = dispatchSoloCommand(state, {
      type: "move",
      targetZoneId: exitAction.targetZoneId,
    });
    assert.equal(exitRes.ok, true);
    assert.equal(exitRes.state.match.navigation.entities.silas.zoneId, "t3:ne");
  });
});
