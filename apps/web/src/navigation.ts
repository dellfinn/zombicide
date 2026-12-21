import type { ScenarioNumber } from "../../../packages/engine/scenarios/index.ts";
import {
  createSoloMatch,
  type SoloMatchConfig,
  type SoloMatchState,
} from "../../../packages/engine/singleplayer/index.ts";
import {
  ROOM_CODE_QUERY_PARAM,
  normalizeRoomCode,
  parseRoomCodeFromSearch,
  validateRoomCode,
} from "./visual/lobby/roomCode.ts";

export type ViewMode = "solo_setup" | "table3d" | "lobby" | "legacy2d";

export const DEFAULT_SCENARIO_NUMBER: ScenarioNumber = 4;
export const DEFAULT_SOLO_ROUTE_CHARACTER_IDS = ["clovis", "nelly", "baldric"] as const;

export interface AppRouteState {
  readonly mode: ViewMode;
  readonly scenarioNumber: ScenarioNumber;
  readonly scenarioExplicit: boolean;
  readonly round?: number;
  readonly roomCode?: string | null;
  /** Query params extras preservados (sem `?`, ex: `referencias=base`). */
  readonly preservedSearch?: string;
}

export interface SoloRouteRestoreResult {
  readonly state: SoloMatchState;
  readonly config: SoloMatchConfig;
  readonly scenarioNumber: ScenarioNumber;
  readonly restoredFromSave: boolean;
}

export interface BrowserLocationLike {
  readonly pathname: string;
  readonly search: string;
}

export interface BrowserHistoryLike {
  pushState(data: unknown, unused: string, url?: string | URL | null): void;
  replaceState(data: unknown, unused: string, url?: string | URL | null): void;
}

export interface BrowserWindowLike {
  readonly location: BrowserLocationLike;
  readonly history: BrowserHistoryLike;
  readonly document?: { title: string };
}

const MANAGED_QUERY_PARAMS = new Set([ROOM_CODE_QUERY_PARAM, "cenario", "rodada"]);

const VALID_SCENARIO_NUMBERS: readonly ScenarioNumber[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function parseScenarioNumber(raw: string | null | undefined): ScenarioNumber | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  return VALID_SCENARIO_NUMBERS.find((candidate) => candidate === num) ?? null;
}

export function parseRoundNumber(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 1) return null;
  return num;
}

function extractPreservedSearch(search: string): string | undefined {
  if (!search) return undefined;
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const kept = new URLSearchParams();
  for (const [key, value] of params.entries()) {
    if (!MANAGED_QUERY_PARAMS.has(key)) {
      kept.append(key, value);
    }
  }
  const serialized = kept.toString();
  return serialized.length > 0 ? serialized : undefined;
}

function normalizeValidRoomCode(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const validation = validateRoomCode(raw);
  return validation.valid ? validation.normalized : null;
}

function splitPathSegments(pathname: string): string[] {
  return pathname
    .split("/")
    .map((segment) => {
      try {
        return decodeURIComponent(segment).trim();
      } catch {
        return segment.trim();
      }
    })
    .filter(Boolean);
}

function parseScenarioAndRoundFromSegments(
  segments: readonly string[],
  startIndex: number,
): { scenario: ScenarioNumber | null; round: number | null } {
  let scenario: ScenarioNumber | null = null;
  let round: number | null = null;

  for (let i = startIndex; i < segments.length; i += 1) {
    const token = segments[i].toLowerCase();
    const next = segments[i + 1];
    if ((token === "cenario" || token === "cenário") && next !== undefined) {
      const parsed = parseScenarioNumber(next);
      if (parsed !== null) {
        scenario = parsed;
        i += 1;
      }
    } else if (token === "rodada" && next !== undefined) {
      const parsed = parseRoundNumber(next);
      if (parsed !== null) {
        round = parsed;
        i += 1;
      }
    }
  }

  return { scenario, round };
}

/**
 * Converte pathname + search do navegador no estado estruturado de navegação do jogo.
 *
 * Rotas suportadas:
 * - `/` ou `/solo` -> Home / Configuração Solo (ou Lobby se `?sala=CODIGO` estiver presente)
 * - `/partida/solo[/cenario/:n][/rodada/:r]` ou `/mesa[/cenario/:n][/rodada/:r]` -> Mesa 3D Solo
 * - `/partida/sala/:codigo[/cenario/:n][/rodada/:r]` -> Mesa 3D Multiplayer
 * - `/multiplayer[/sala/:codigo]` ou `/lobby[/:codigo]` -> Lobby Multiplayer
 * - `/acervo[/cenario/:n]` -> Acervo 2D
 */
export function parseRouteFromLocation(pathname: string, search = ""): AppRouteState {
  const segments = splitPathSegments(pathname);
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const queryScenario = parseScenarioNumber(params.get("cenario"));
  const queryRound = parseRoundNumber(params.get("rodada"));
  const queryRoom = parseRoomCodeFromSearch(search);
  const preservedSearch = extractPreservedSearch(search);

  const first = segments[0]?.toLowerCase();

  if (first === "partida" || first === "mesa") {
    const second = segments[1]?.toLowerCase();
    if (first === "partida" && second === "sala" && segments[2]) {
      const roomCode = normalizeValidRoomCode(segments[2]) ?? queryRoom;
      const { scenario, round } = parseScenarioAndRoundFromSegments(segments, 3);
      const resolvedScenario = scenario ?? queryScenario;
      return {
        mode: "table3d",
        scenarioNumber: resolvedScenario ?? DEFAULT_SCENARIO_NUMBER,
        scenarioExplicit: resolvedScenario !== null,
        round: round ?? queryRound ?? 1,
        roomCode,
        preservedSearch,
      };
    }

    const startIdx = first === "partida" && second === "solo" ? 2 : 1;
    const { scenario, round } = parseScenarioAndRoundFromSegments(segments, startIdx);
    const resolvedScenario = scenario ?? queryScenario;
    return {
      mode: "table3d",
      scenarioNumber: resolvedScenario ?? DEFAULT_SCENARIO_NUMBER,
      scenarioExplicit: resolvedScenario !== null,
      round: round ?? queryRound ?? 1,
      roomCode: null,
      preservedSearch,
    };
  }

  if (first === "multiplayer" || first === "lobby") {
    let pathRoom: string | null = null;
    if (segments[1]?.toLowerCase() === "sala" && segments[2]) {
      pathRoom = normalizeValidRoomCode(segments[2]);
    } else if (segments[1] && segments[1].toLowerCase() !== "sala") {
      pathRoom = normalizeValidRoomCode(segments[1]);
    }
    return {
      mode: "lobby",
      scenarioNumber: queryScenario ?? DEFAULT_SCENARIO_NUMBER,
      scenarioExplicit: queryScenario !== null,
      roomCode: pathRoom ?? queryRoom,
      preservedSearch,
    };
  }

  if (first === "acervo" || first === "legacy2d") {
    const { scenario } = parseScenarioAndRoundFromSegments(segments, 1);
    const resolvedScenario = scenario ?? queryScenario;
    return {
      mode: "legacy2d",
      scenarioNumber: resolvedScenario ?? DEFAULT_SCENARIO_NUMBER,
      scenarioExplicit: resolvedScenario !== null,
      preservedSearch,
    };
  }

  // Compatibilidade retroativa: `/?sala=CODIGO` abre direto o Lobby Multiplayer
  if (queryRoom !== null && queryRoom !== "") {
    return {
      mode: "lobby",
      scenarioNumber: queryScenario ?? DEFAULT_SCENARIO_NUMBER,
      scenarioExplicit: queryScenario !== null,
      roomCode: queryRoom,
      preservedSearch,
    };
  }

  return {
    mode: "solo_setup",
    scenarioNumber: queryScenario ?? DEFAULT_SCENARIO_NUMBER,
    scenarioExplicit: queryScenario !== null,
    preservedSearch,
  };
}

/**
 * Serializa o estado de navegação para o caminho canônico do navegador.
 */
export function buildPathFromRoute(route: AppRouteState): string {
  const params = new URLSearchParams(route.preservedSearch ?? "");
  for (const key of MANAGED_QUERY_PARAMS) {
    params.delete(key);
  }

  let pathname = "/";
  const validRoom = normalizeValidRoomCode(route.roomCode);
  const safeRound = Math.max(1, Math.floor(route.round ?? 1));

  if (route.mode === "table3d") {
    if (validRoom !== null) {
      pathname = `/partida/sala/${encodeURIComponent(normalizeRoomCode(validRoom))}/cenario/${route.scenarioNumber}/rodada/${safeRound}`;
    } else {
      pathname = `/partida/solo/cenario/${route.scenarioNumber}/rodada/${safeRound}`;
    }
  } else if (route.mode === "lobby") {
    pathname =
      validRoom !== null
        ? `/multiplayer/sala/${encodeURIComponent(normalizeRoomCode(validRoom))}`
        : "/multiplayer";
  } else if (route.mode === "legacy2d") {
    pathname = `/acervo/cenario/${route.scenarioNumber}`;
  } else {
    pathname = "/";
    if (route.scenarioNumber !== DEFAULT_SCENARIO_NUMBER) {
      params.set("cenario", String(route.scenarioNumber));
    }
  }

  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/**
 * Gera um título legível para a aba/histórico do navegador conforme a rota atual.
 */
export function buildDocumentTitle(route: AppRouteState): string {
  const validRoom = normalizeValidRoomCode(route.roomCode);
  const safeRound = Math.max(1, Math.floor(route.round ?? 1));

  if (route.mode === "table3d") {
    if (validRoom !== null) {
      return `Sala ${validRoom} · Cenário ${route.scenarioNumber} · Rodada ${safeRound} — Vigília de Cinzas`;
    }
    return `Partida Solo · Cenário ${route.scenarioNumber} · Rodada ${safeRound} — Vigília de Cinzas`;
  }
  if (route.mode === "lobby") {
    return validRoom !== null
      ? `Multiplayer · Sala ${validRoom} — Vigília de Cinzas`
      : "Multiplayer — Vigília de Cinzas";
  }
  if (route.mode === "legacy2d") {
    return `Acervo 2D · Cenário ${route.scenarioNumber} — Vigília de Cinzas`;
  }
  return "Vigília de Cinzas";
}

/**
 * Sincroniza o estado de navegação com a History API e o título da aba,
 * evitando entradas duplicadas quando a URL já corresponde à rota atual.
 */
export function syncBrowserHistory(
  route: AppRouteState,
  historyMode: "push" | "replace",
  win: BrowserWindowLike | null | undefined = typeof window !== "undefined" ? window : null,
): string {
  const nextUrl = buildPathFromRoute(route);
  if (!win) {
    return nextUrl;
  }

  const currentUrl = `${win.location.pathname}${win.location.search}`;
  if (currentUrl !== nextUrl) {
    if (historyMode === "push") {
      win.history.pushState(route, "", nextUrl);
    } else {
      win.history.replaceState(route, "", nextUrl);
    }
  }

  if (win.document) {
    win.document.title = buildDocumentTitle(route);
  }

  return nextUrl;
}

/**
 * Resolve qual partida solo deve ser carregada ao abrir ou recarregar uma rota `/partida/solo/...`.
 * Prioriza restaurar a partida salva no storage quando ela pertence ao cenário pedido (ou quando
 * nenhum cenário explícito veio na URL), evitando perda de progresso ao dar F5 ou usar Voltar/Avançar.
 */
export function resolveSoloMatchForRoute(
  route: AppRouteState,
  savedState: SoloMatchState | null,
): SoloRouteRestoreResult {
  const canRestoreSaved =
    savedState !== null &&
    (!route.scenarioExplicit || savedState.match.scenarioNumber === route.scenarioNumber);

  if (canRestoreSaved) {
    return {
      state: savedState,
      config: {
        scenarioId: savedState.match.scenarioNumber,
        characterIds: savedState.match.participants.map((p) => p.characterId),
        difficulty: savedState.difficulty,
        seed: savedState.match.seed,
      },
      scenarioNumber: savedState.match.scenarioNumber,
      restoredFromSave: true,
    };
  }

  const freshConfig: SoloMatchConfig = {
    scenarioId: route.scenarioNumber,
    characterIds: [...DEFAULT_SOLO_ROUTE_CHARACTER_IDS],
    difficulty: "normal",
    seed: 2026 + route.scenarioNumber * 97,
  };
  const freshState = createSoloMatch(freshConfig);
  return {
    state: freshState,
    config: freshConfig,
    scenarioNumber: freshState.match.scenarioNumber,
    restoredFromSave: false,
  };
}
