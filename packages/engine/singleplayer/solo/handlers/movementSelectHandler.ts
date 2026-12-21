import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import { isSurvivorEscaped, syncNavigationEntities } from "../stateSync.ts";

function validateSurvivorSelection(
  state: SoloMatchState,
  target: SoloMatchState["match"]["participants"][number] | undefined,
): SoloCommandResult | null {
  if (target === undefined) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      message: "Sobrevivente não encontrado na partida.",
    };
  }
  const targetChar = state.match.characters[target.characterId];
  if (targetChar === undefined || targetChar.health <= 0) {
    return {
      ok: false,
      state,
      errorCode: "SURVIVOR_DEAD",
      message: `${target.displayName} já foi eliminado.`,
    };
  }
  if (isSurvivorEscaped(state.match.mission, target.characterId)) {
    return {
      ok: false,
      state,
      errorCode: "SURVIVOR_ESCAPED",
      message: `${target.displayName} já escapou pela Exit Zone.`,
    };
  }
  if (state.activatedPlayerIdsThisRound.includes(target.playerId)) {
    return {
      ok: false,
      state,
      errorCode: "ALREADY_ACTIVATED",
      message: `${target.displayName} já concluiu sua ativação nesta rodada.`,
    };
  }
  return null;
}

export function handleSelectActiveSurvivor(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "select_active_survivor" }>,
): SoloCommandResult {
  const target = state.match.participants.find(
    (p) =>
      (command.playerId !== undefined && p.playerId === command.playerId) ||
      (command.characterId !== undefined && p.characterId === command.characterId),
  );
  const validationError = validateSurvivorSelection(state, target);
  if (validationError !== null || target === undefined) {
    return (
      validationError ?? {
        ok: false,
        state,
        errorCode: "INVALID_SURVIVOR",
        message: "Sobrevivente não encontrado na partida.",
      }
    );
  }
  const nav = syncNavigationEntities(
    state.match.navigation,
    state.match.characters,
    target.playerId,
  );
  return {
    ok: true,
    state: {
      ...state,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        activePlayerId: target.playerId,
        navigation: nav,
      },
    },
    message: `Ativação alternada para ${target.displayName}.`,
  };
}
