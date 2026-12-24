import { activateHorde } from "../../../packages/engine/enemies/index.ts";
import type { ZoneId } from "../../../packages/engine/navigation/index.ts";
import type {
  MatchParticipant,
  PlayableMatchState,
} from "../../../packages/engine/scenarios/index.ts";
import {
  dispatchSoloCommand,
  hasUsableTypedFreeAction,
  type SoloCommand,
  type SoloCommandResult,
  type SoloMatchState,
  type UsableFreeActionOptions,
} from "../../../packages/engine/singleplayer/index.ts";

export type GraphicsQuality = "low" | "medium" | "high";
export type FpsLimitSetting = "auto" | 30 | 60 | 90 | 120;
export type MaxDprSetting = "auto" | 1 | 1.25 | 1.5 | 2;
export type AntialiasSetting = "auto" | "on" | "off";
export type ReducedMotionSetting = "system" | "on" | "off";

export interface GameSettings {
  readonly autoEndTurnWhenOutOfActions: boolean;
  readonly masterVolume: number;
  readonly musicVolume: number;
  readonly sfxVolume: number;
  readonly graphicsQuality: GraphicsQuality;
  readonly shadowsEnabled: boolean;
  readonly fpsLimit: FpsLimitSetting;
  readonly maxDpr: MaxDprSetting;
  readonly adaptiveDpr: boolean;
  readonly enableBloom: boolean;
  readonly enableAO: boolean;
  readonly enableFilmGrain: boolean;
  readonly antialias: AntialiasSetting;
  readonly reducedMotion: ReducedMotionSetting;
  readonly showFpsCounter: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  autoEndTurnWhenOutOfActions: true,
  masterVolume: 75,
  musicVolume: 60,
  sfxVolume: 85,
  graphicsQuality: "high",
  shadowsEnabled: true,
  fpsLimit: "auto",
  maxDpr: "auto",
  adaptiveDpr: true,
  enableBloom: true,
  enableAO: true,
  enableFilmGrain: true,
  antialias: "auto",
  reducedMotion: "system",
  showFpsCounter: false,
};

export const GAME_SETTINGS_STORAGE_KEY = "vigilia:game:settings:v1";

export interface SettingsStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function resolveStorage(storage?: SettingsStorageLike | null): SettingsStorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof globalThis !== "undefined" && "localStorage" in globalThis) {
    try {
      return globalThis.localStorage;
    } catch {
      return null;
    }
  }
  return null;
}

function clampPercent(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function parseFpsLimit(value: unknown, fallback: FpsLimitSetting): FpsLimitSetting {
  if (value === "auto" || value === 30 || value === 60 || value === 90 || value === 120) {
    return value;
  }
  return fallback;
}

function parseMaxDpr(value: unknown, fallback: MaxDprSetting): MaxDprSetting {
  if (value === "auto" || value === 1 || value === 1.25 || value === 1.5 || value === 2) {
    return value;
  }
  return fallback;
}

function parseAntialias(value: unknown, fallback: AntialiasSetting): AntialiasSetting {
  if (value === "auto" || value === "on" || value === "off") return value;
  return fallback;
}

function parseReducedMotion(value: unknown, fallback: ReducedMotionSetting): ReducedMotionSetting {
  if (value === "system" || value === "on" || value === "off") return value;
  return fallback;
}

export function resolveEffectiveDprRange(
  graphicsQuality: GraphicsQuality,
  maxDpr: MaxDprSetting,
): [number, number] {
  if (maxDpr !== "auto") return [1, maxDpr];
  if (graphicsQuality === "low") return [1, 1];
  if (graphicsQuality === "medium") return [1, 1.25];
  return [1, 1.5];
}

export function resolveEffectiveAntialias(
  graphicsQuality: GraphicsQuality,
  antialias: AntialiasSetting,
): boolean {
  if (antialias === "on") return true;
  if (antialias === "off") return false;
  return graphicsQuality === "low";
}

export function resolveEffectiveReducedMotion(
  systemReducedMotion: boolean,
  reducedMotion: ReducedMotionSetting,
): boolean {
  if (reducedMotion === "on") return true;
  if (reducedMotion === "off") return false;
  return systemReducedMotion;
}

export function loadGameSettings(storage?: SettingsStorageLike | null): GameSettings {
  const target = resolveStorage(storage);
  if (!target) return { ...DEFAULT_GAME_SETTINGS };
  try {
    const raw = target.getItem(GAME_SETTINGS_STORAGE_KEY);
    if (raw === null || raw === "") return { ...DEFAULT_GAME_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object") {
      return { ...DEFAULT_GAME_SETTINGS };
    }
    const candidate = parsed as Partial<Record<keyof GameSettings, unknown>>;
    const quality =
      candidate.graphicsQuality === "low" ||
      candidate.graphicsQuality === "medium" ||
      candidate.graphicsQuality === "high"
        ? candidate.graphicsQuality
        : DEFAULT_GAME_SETTINGS.graphicsQuality;

    return {
      autoEndTurnWhenOutOfActions:
        typeof candidate.autoEndTurnWhenOutOfActions === "boolean"
          ? candidate.autoEndTurnWhenOutOfActions
          : DEFAULT_GAME_SETTINGS.autoEndTurnWhenOutOfActions,
      masterVolume: clampPercent(candidate.masterVolume, DEFAULT_GAME_SETTINGS.masterVolume),
      musicVolume: clampPercent(candidate.musicVolume, DEFAULT_GAME_SETTINGS.musicVolume),
      sfxVolume: clampPercent(candidate.sfxVolume, DEFAULT_GAME_SETTINGS.sfxVolume),
      graphicsQuality: quality,
      shadowsEnabled:
        typeof candidate.shadowsEnabled === "boolean"
          ? candidate.shadowsEnabled
          : DEFAULT_GAME_SETTINGS.shadowsEnabled,
      fpsLimit: parseFpsLimit(candidate.fpsLimit, DEFAULT_GAME_SETTINGS.fpsLimit),
      maxDpr: parseMaxDpr(candidate.maxDpr, DEFAULT_GAME_SETTINGS.maxDpr),
      adaptiveDpr:
        typeof candidate.adaptiveDpr === "boolean"
          ? candidate.adaptiveDpr
          : DEFAULT_GAME_SETTINGS.adaptiveDpr,
      enableBloom:
        typeof candidate.enableBloom === "boolean"
          ? candidate.enableBloom
          : DEFAULT_GAME_SETTINGS.enableBloom,
      enableAO:
        typeof candidate.enableAO === "boolean"
          ? candidate.enableAO
          : DEFAULT_GAME_SETTINGS.enableAO,
      enableFilmGrain:
        typeof candidate.enableFilmGrain === "boolean"
          ? candidate.enableFilmGrain
          : DEFAULT_GAME_SETTINGS.enableFilmGrain,
      antialias: parseAntialias(candidate.antialias, DEFAULT_GAME_SETTINGS.antialias),
      reducedMotion: parseReducedMotion(
        candidate.reducedMotion,
        DEFAULT_GAME_SETTINGS.reducedMotion,
      ),
      showFpsCounter:
        typeof candidate.showFpsCounter === "boolean"
          ? candidate.showFpsCounter
          : DEFAULT_GAME_SETTINGS.showFpsCounter,
    };
  } catch {
    return { ...DEFAULT_GAME_SETTINGS };
  }
}

export type GameSettingsInput = Pick<GameSettings, "autoEndTurnWhenOutOfActions"> &
  Partial<GameSettings>;

export function saveGameSettings(
  settings: GameSettingsInput,
  storage?: SettingsStorageLike | null,
): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    const merged: GameSettings = { ...DEFAULT_GAME_SETTINGS, ...settings };
    target.setItem(GAME_SETTINGS_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignora falhas de quota/privacidade do navegador sem interromper a partida.
  }
}

export function shouldAutoEndTurn(
  match: PlayableMatchState,
  settings: GameSettingsInput,
  freeActionOptions?: UsableFreeActionOptions,
): boolean {
  if (!settings.autoEndTurnWhenOutOfActions) return false;
  if (match.mission.status !== "in_progress") return false;
  const activeParticipant = match.participants.find((p) => p.playerId === match.activePlayerId);
  if (!activeParticipant) return false;
  if (!Object.hasOwn(match.characters, activeParticipant.characterId)) return false;
  const activeCharacter = match.characters[activeParticipant.characterId];
  if (activeCharacter.actionsRemaining > 0) return false;

  // Mantém o turno aberto apenas se houver alguma ação livre tipada ou movimento bônus efetivamente utilizável agora
  if (hasUsableTypedFreeAction(match, activeParticipant.characterId, freeActionOptions)) {
    return false;
  }

  return true;
}

export function getSoloFreeActionOptions(state: SoloMatchState): UsableFreeActionOptions {
  const activeParticipant = state.match.participants.find(
    (p) => p.playerId === state.match.activePlayerId,
  );
  const activeCharId = activeParticipant?.characterId;
  const hasActiveChar = activeCharId !== undefined && activeCharId !== "";
  return {
    unloadedWeaponIds: state.unloadedWeaponIds,
    castEnchantmentCopyIdsThisTurn: state.castEnchantmentCopyIdsThisTurn,
    speedBonusMoves: hasActiveChar ? (state.speedBonusMovesByChar[activeCharId] ?? 0) : 0,
    freeReorganizeAllowed: hasActiveChar && state.freeReorganizeAllowedForCharId === activeCharId,
    hasPendingSearchLoot: hasActiveChar && state.pendingSearchLoot?.survivorId === activeCharId,
  };
}

export interface AdvanceTurnResult {
  readonly match: PlayableMatchState;
  readonly nextParticipant: MatchParticipant | undefined;
  readonly wrappedRound: boolean;
  readonly hordeDecisionsCount: number;
}

export function advancePlayableMatchTurn(
  match: PlayableMatchState,
  scenarioStartZoneId: ZoneId,
): AdvanceTurnResult {
  const currentIdx = match.turnOrder.indexOf(match.activePlayerId);
  const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % match.turnOrder.length : 0;
  const wrappedRound = nextIdx === 0;
  const nextPlayerId = match.turnOrder[nextIdx] ?? match.activePlayerId;
  const nextParticipant = match.participants.find((p) => p.playerId === nextPlayerId);

  let nextEnemies = match.enemies;
  let hordeDecisionsCount = 0;
  if (wrappedRound) {
    const livingEnemyRecord = Object.fromEntries(
      match.enemies.filter((e) => e.health > 0).map((e) => [e.id, e]),
    );
    const survivorRecord = Object.fromEntries(
      match.participants.map((p) => [
        p.characterId,
        {
          id: p.characterId,
          zoneId: match.navigation.entities[p.characterId]?.zoneId ?? scenarioStartZoneId,
          health: match.characters[p.characterId].health,
        },
      ]),
    );
    const hordeRes = activateHorde({
      graph: match.navigation.graph,
      enemies: livingEnemyRecord,
      definitions: match.enemyDefinitions,
      survivors: survivorRecord,
      litZones: match.mission.litZones,
    });
    nextEnemies = Object.values(hordeRes.state.enemies);
    hordeDecisionsCount = hordeRes.decisions.length;
  }

  const nextCharacters = { ...match.characters };
  const nextNavEntities = { ...match.navigation.entities };
  if (wrappedRound) {
    for (const p of match.participants) {
      const def = match.characterDefinitions[p.characterId];
      const refreshedActions = def?.baseActionsPerTurn ?? 3;
      nextCharacters[p.characterId] = {
        ...nextCharacters[p.characterId],
        actionsRemaining: refreshedActions,
      };
      if (Object.hasOwn(nextNavEntities, p.characterId)) {
        nextNavEntities[p.characterId] = {
          ...nextNavEntities[p.characterId],
          actionsRemaining: refreshedActions,
        };
      }
    }
  }

  const nextMatch: PlayableMatchState = {
    ...match,
    revision: match.revision + 1,
    round: wrappedRound ? match.round + 1 : match.round,
    activePlayerId: nextPlayerId,
    enemies: nextEnemies,
    characters: nextCharacters,
    navigation: {
      ...match.navigation,
      activePlayerId: nextPlayerId,
      entities: nextNavEntities,
    },
  };

  return {
    match: nextMatch,
    nextParticipant,
    wrappedRound,
    hordeDecisionsCount,
  };
}

export interface AutoEndCheckResult {
  readonly match: PlayableMatchState;
  readonly autoEnded: boolean;
  readonly nextParticipant?: MatchParticipant;
  readonly wrappedRound: boolean;
  readonly hordeDecisionsCount: number;
}

export function applyActionWithAutoEnd(
  matchAfterAction: PlayableMatchState,
  settings: GameSettingsInput,
  scenarioStartZoneId: ZoneId,
): AutoEndCheckResult {
  if (!shouldAutoEndTurn(matchAfterAction, settings)) {
    return {
      match: matchAfterAction,
      autoEnded: false,
      wrappedRound: false,
      hordeDecisionsCount: 0,
    };
  }
  const advanced = advancePlayableMatchTurn(matchAfterAction, scenarioStartZoneId);
  return {
    match: advanced.match,
    autoEnded: true,
    nextParticipant: advanced.nextParticipant,
    wrappedRound: advanced.wrappedRound,
    hordeDecisionsCount: advanced.hordeDecisionsCount,
  };
}

export interface SoloCommandWithAutoEndResult {
  readonly result: SoloCommandResult;
  readonly autoEndResult: SoloCommandResult | null;
  readonly finalState: SoloMatchState;
}

/**
 * Executa um comando do modo singleplayer e, se a configuração `autoEndTurnWhenOutOfActions`
 * estiver ativa e as ações do personagem ativo tiverem chegado a 0 com a missão em andamento,
 * encerra automaticamente o turno via `dispatchSoloCommand(..., { type: 'end_turn' })`.
 */
export function dispatchSoloCommandWithAutoEnd(
  state: SoloMatchState,
  command: SoloCommand,
  settings: GameSettingsInput,
): SoloCommandWithAutoEndResult {
  const result = dispatchSoloCommand(state, command);
  if (!result.ok) {
    return {
      result,
      autoEndResult: null,
      finalState: result.state,
    };
  }

  if (
    command.type === "end_turn" ||
    !shouldAutoEndTurn(result.state.match, settings, getSoloFreeActionOptions(result.state))
  ) {
    return {
      result,
      autoEndResult: null,
      finalState: result.state,
    };
  }

  const autoEndResult = dispatchSoloCommand(result.state, { type: "end_turn" });
  return {
    result,
    autoEndResult: autoEndResult.ok ? autoEndResult : null,
    finalState: autoEndResult.ok ? autoEndResult.state : result.state,
  };
}
