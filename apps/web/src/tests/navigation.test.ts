import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSoloMatch,
  dispatchSoloCommand,
} from "../../../../packages/engine/singleplayer/index.ts";
import {
  DEFAULT_SCENARIO_NUMBER,
  buildDocumentTitle,
  buildPathFromRoute,
  parseRouteFromLocation,
  resolveSoloMatchForRoute,
  syncBrowserHistory,
  type AppRouteState,
  type BrowserWindowLike,
} from "../navigation.ts";

function createMockWindow(initialUrl: string): {
  win: BrowserWindowLike;
  pushCalls: string[];
  replaceCalls: string[];
  getCurrentUrl: () => string;
} {
  let current = new URL(initialUrl, "http://localhost:5173");
  const pushCalls: string[] = [];
  const replaceCalls: string[] = [];

  const win: BrowserWindowLike = {
    location: {
      get pathname() {
        return current.pathname;
      },
      get search() {
        return current.search;
      },
    },
    history: {
      pushState(_data, _unused, url) {
        if (url !== null && url !== undefined) {
          current = new URL(String(url), "http://localhost:5173");
          pushCalls.push(`${current.pathname}${current.search}`);
        }
      },
      replaceState(_data, _unused, url) {
        if (url !== null && url !== undefined) {
          current = new URL(String(url), "http://localhost:5173");
          replaceCalls.push(`${current.pathname}${current.search}`);
        }
      },
    },
    document: { title: "" },
  };

  return {
    win,
    pushCalls,
    replaceCalls,
    getCurrentUrl: () => `${current.pathname}${current.search}`,
  };
}

describe("Navegação por URL e histórico do navegador", () => {
  it("interpreta home, solo, multiplayer, acervo 2D e compatibilidade com ?sala=", () => {
    assert.deepEqual(parseRouteFromLocation("/"), {
      mode: "solo_setup",
      scenarioNumber: DEFAULT_SCENARIO_NUMBER,
      scenarioExplicit: false,
      preservedSearch: undefined,
    });

    assert.deepEqual(parseRouteFromLocation("/", "?sala=cinzas"), {
      mode: "lobby",
      scenarioNumber: DEFAULT_SCENARIO_NUMBER,
      scenarioExplicit: false,
      roomCode: "CINZAS",
      preservedSearch: undefined,
    });

    assert.deepEqual(parseRouteFromLocation("/multiplayer"), {
      mode: "lobby",
      scenarioNumber: DEFAULT_SCENARIO_NUMBER,
      scenarioExplicit: false,
      roomCode: null,
      preservedSearch: undefined,
    });

    assert.deepEqual(parseRouteFromLocation("/multiplayer/sala/vigilia7"), {
      mode: "lobby",
      scenarioNumber: DEFAULT_SCENARIO_NUMBER,
      scenarioExplicit: false,
      roomCode: "VIGILIA7",
      preservedSearch: undefined,
    });

    assert.deepEqual(parseRouteFromLocation("/partida/solo/cenario/2/rodada/5"), {
      mode: "table3d",
      scenarioNumber: 2,
      scenarioExplicit: true,
      round: 5,
      roomCode: null,
      preservedSearch: undefined,
    });

    assert.deepEqual(parseRouteFromLocation("/partida/sala/ab12cd/cenario/3/rodada/4"), {
      mode: "table3d",
      scenarioNumber: 3,
      scenarioExplicit: true,
      round: 4,
      roomCode: "AB12CD",
      preservedSearch: undefined,
    });

    assert.deepEqual(parseRouteFromLocation("/acervo/cenario/1", "?referencias=base"), {
      mode: "legacy2d",
      scenarioNumber: 1,
      scenarioExplicit: true,
      preservedSearch: "referencias=base",
    });
  });

  it("faz fallback seguro para a home em caminhos desconhecidos ou parâmetros inválidos", () => {
    const unknown = parseRouteFromLocation("/rota/inexistente");
    assert.equal(unknown.mode, "solo_setup");
    assert.equal(unknown.scenarioNumber, DEFAULT_SCENARIO_NUMBER);

    const invalidScenario = parseRouteFromLocation("/partida/solo/cenario/99/rodada/0");
    assert.equal(invalidScenario.mode, "table3d");
    assert.equal(invalidScenario.scenarioNumber, DEFAULT_SCENARIO_NUMBER);
    assert.equal(invalidScenario.scenarioExplicit, false);
    assert.equal(invalidScenario.round, 1);
  });

  it("serializa caminhos canônicos e preserva round-trip completo", () => {
    const routes: readonly AppRouteState[] = [
      { mode: "solo_setup", scenarioNumber: 4, scenarioExplicit: true },
      { mode: "solo_setup", scenarioNumber: 2, scenarioExplicit: true },
      { mode: "table3d", scenarioNumber: 4, scenarioExplicit: true, round: 3, roomCode: null },
      { mode: "table3d", scenarioNumber: 1, scenarioExplicit: true, round: 2, roomCode: "CINZAS" },
      { mode: "lobby", scenarioNumber: 4, scenarioExplicit: true, roomCode: null },
      { mode: "lobby", scenarioNumber: 4, scenarioExplicit: true, roomCode: "VIGILIA" },
      {
        mode: "legacy2d",
        scenarioNumber: 3,
        scenarioExplicit: true,
        preservedSearch: "referencias=base",
      },
    ];

    const expectedPaths = [
      "/",
      "/?cenario=2",
      "/partida/solo/cenario/4/rodada/3",
      "/partida/sala/CINZAS/cenario/1/rodada/2",
      "/multiplayer",
      "/multiplayer/sala/VIGILIA",
      "/acervo/cenario/3?referencias=base",
    ];

    routes.forEach((route, idx) => {
      const built = buildPathFromRoute(route);
      assert.equal(built, expectedPaths[idx]);
      const url = new URL(built, "http://localhost:5173");
      const reparsed = parseRouteFromLocation(url.pathname, url.search);
      assert.equal(reparsed.mode, route.mode);
      assert.equal(reparsed.scenarioNumber, route.scenarioNumber);
      if (route.mode === "table3d") {
        assert.equal(reparsed.round, route.round);
      }
      if (route.mode === "lobby" || route.mode === "table3d") {
        assert.equal(reparsed.roomCode ?? null, route.roomCode ?? null);
      }
      assert.equal(reparsed.preservedSearch, route.preservedSearch);
    });
  });

  it("sincroniza history.pushState, replaceState e document.title sem duplicar entradas idênticas", () => {
    const mock = createMockWindow("/");

    const soloRoute: AppRouteState = {
      mode: "table3d",
      scenarioNumber: 4,
      scenarioExplicit: true,
      round: 1,
      roomCode: null,
    };
    syncBrowserHistory(soloRoute, "push", mock.win);
    assert.equal(mock.getCurrentUrl(), "/partida/solo/cenario/4/rodada/1");
    assert.deepEqual(mock.pushCalls, ["/partida/solo/cenario/4/rodada/1"]);
    assert.equal(mock.win.document?.title, buildDocumentTitle(soloRoute));

    // Repetir a mesma rota não gera nova entrada no histórico
    syncBrowserHistory(soloRoute, "push", mock.win);
    assert.equal(mock.pushCalls.length, 1);

    // Avançar rodada atualiza o caminho com replaceState para manter Voltar limpo
    const round2Route: AppRouteState = { ...soloRoute, round: 2 };
    syncBrowserHistory(round2Route, "replace", mock.win);
    assert.equal(mock.getCurrentUrl(), "/partida/solo/cenario/4/rodada/2");
    assert.deepEqual(mock.replaceCalls, ["/partida/solo/cenario/4/rodada/2"]);
    assert.equal(mock.pushCalls.length, 1);
  });

  it("restaura partida solo salva ao recarregar em /partida/solo/... e cria nova quando cenário diverge", () => {
    let saved = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis", "nelly"],
      difficulty: "veteran",
      seed: 777,
    });
    // Avança turnos até a rodada 2 para validar preservação da rodada
    for (let i = 0; i < saved.match.participants.length; i += 1) {
      const res = dispatchSoloCommand(saved, { type: "end_turn" });
      assert.equal(res.ok, true);
      saved = res.state;
    }
    assert.equal(saved.match.round, 2);

    const sameScenarioRoute = parseRouteFromLocation("/partida/solo/cenario/4/rodada/2");
    const restored = resolveSoloMatchForRoute(sameScenarioRoute, saved);
    assert.equal(restored.restoredFromSave, true);
    assert.equal(restored.state.match.round, 2);
    assert.equal(restored.state.difficulty, "veteran");
    assert.equal(restored.scenarioNumber, 4);

    // Rota genérica /partida/solo também restaura a partida salva
    const genericRoute = parseRouteFromLocation("/partida/solo");
    const restoredGeneric = resolveSoloMatchForRoute(genericRoute, saved);
    assert.equal(restoredGeneric.restoredFromSave, true);
    assert.equal(restoredGeneric.scenarioNumber, 4);

    // Rota explícita para outro cenário inicia uma nova partida naquele cenário
    const otherScenarioRoute = parseRouteFromLocation("/partida/solo/cenario/1/rodada/1");
    const createdFresh = resolveSoloMatchForRoute(otherScenarioRoute, saved);
    assert.equal(createdFresh.restoredFromSave, false);
    assert.equal(createdFresh.scenarioNumber, 1);
    assert.equal(createdFresh.state.match.round, 1);
  });

  it("mantém pointer-events: auto no botão do menu da mesa (topLeftSlot usa pointer-events: none)", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const cssPath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../GameApp.module.css",
    );
    const css = fs.readFileSync(cssPath, "utf8");
    const match = css.match(/\.menuTriggerBtn\s*\{([^}]*)\}/);
    assert.ok(match, "Classe .menuTriggerBtn deve existir em GameApp.module.css");
    assert.match(
      match[1],
      /pointer-events\s*:\s*auto\s*;/,
      ".menuTriggerBtn deve receber cliques mesmo dentro do topLeftSlot",
    );
  });
});
