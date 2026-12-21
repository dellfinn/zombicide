import {
  DEFAULT_CHARACTER_CATALOG,
  type PlayableMatchState,
  type ScenarioNumber,
} from "../../../../packages/engine/scenarios/index.ts";
import {
  SOLO_DIFFICULTY_META,
  createSoloMatch,
  type SoloMatchConfig,
  type SoloMatchState,
} from "../../../../packages/engine/singleplayer/index.ts";
import type { HudLogEntry } from "../visual/hud/index.ts";
import { DEFAULT_SOLO_CHARACTER_IDS, wrapInitialMatchAsSoloState } from "./helpers.ts";

export function isSinglePlayerRoomCode(roomCode?: string | null): boolean {
  return roomCode === undefined || roomCode === null || roomCode.trim() === "";
}

export interface InitialSoloStateOptions {
  readonly scenarioNumber: ScenarioNumber;
  readonly playerNames?: readonly string[];
  readonly soloConfig?: SoloMatchConfig | null;
  readonly initialSoloState?: SoloMatchState | null;
  readonly initialMatch?: PlayableMatchState;
}

export function resolveInitialSoloState({
  scenarioNumber,
  playerNames,
  soloConfig,
  initialSoloState,
  initialMatch,
}: InitialSoloStateOptions): SoloMatchState {
  if (initialSoloState) {
    return initialSoloState;
  }
  if (initialMatch) {
    return wrapInitialMatchAsSoloState(initialMatch);
  }
  if (soloConfig) {
    return createSoloMatch(soloConfig);
  }
  const fallbackCount = playerNames && playerNames.length > 0 ? Math.min(6, playerNames.length) : 3;
  const fallbackIds = DEFAULT_CHARACTER_CATALOG.slice(0, fallbackCount).map((c) => c.id);
  return createSoloMatch({
    scenarioId: scenarioNumber,
    characterIds: fallbackIds.length > 0 ? fallbackIds : DEFAULT_SOLO_CHARACTER_IDS,
    difficulty: "normal",
    seed: 2026 + scenarioNumber * 97,
  });
}

export function createInitialLogEntry(params: {
  readonly isSinglePlayer: boolean;
  readonly soloState: SoloMatchState;
  readonly effectiveScenarioNumber: ScenarioNumber;
  readonly timestamp?: string;
}): HudLogEntry {
  const { isSinglePlayer, soloState, effectiveScenarioNumber } = params;
  const match = soloState.match;
  return {
    id: "log-init",
    sequence: 1,
    timestamp:
      params.timestamp ??
      new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    category: "mission",
    message: isSinglePlayer
      ? `Modo Solo (${SOLO_DIFFICULTY_META[soloState.difficulty].label}) iniciado — ${match.missionDefinition.name} com ${match.participants.length} sobrevivente(s) e ${match.enemies.length} zumbi(s) à espreita.`
      : `Cenário ${effectiveScenarioNumber} iniciado (${match.missionDefinition.name}).`,
    round: match.round,
  };
}

export function createNextLogEntry(params: {
  readonly prevLength: number;
  readonly category: HudLogEntry["category"];
  readonly message: string;
  readonly round: number;
  readonly actorName?: string;
  readonly rejectionCode?: string;
  readonly nowMs?: number;
  readonly timestamp?: string;
}): HudLogEntry {
  return {
    id: `log-${params.prevLength + 1}-${params.nowMs ?? Date.now()}`,
    sequence: params.prevLength + 1,
    timestamp:
      params.timestamp ??
      new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    category: params.category,
    actorName: params.actorName,
    message: params.message,
    rejectionCode: params.rejectionCode,
    round: params.round,
  };
}

export interface AudioContextInputs {
  readonly livingEnemyCount: number;
  readonly hasCriticalSurvivor: boolean;
  readonly livingEnemyTypeIds: readonly string[];
}

export function computeAudioContextInputs(match: PlayableMatchState): AudioContextInputs {
  const livingEnemies = match.enemies.filter((enemy) => enemy.health > 0);
  return {
    livingEnemyCount: livingEnemies.length,
    hasCriticalSurvivor: Object.values(match.characters).some(
      (character) => character.health > 0 && character.health <= 1,
    ),
    livingEnemyTypeIds: livingEnemies.map((enemy) => enemy.typeId),
  };
}
