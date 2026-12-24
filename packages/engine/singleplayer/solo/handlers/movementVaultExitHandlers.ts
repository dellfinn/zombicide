import type { CharacterState } from "../../../characters/index.ts";
import type { ItemInstance } from "../../../equipment/index.ts";
import { resolveSearchLoot } from "../../../inventory/index.ts";
import { applyMissionCommand } from "../../../missions/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import { syncMissionSurvivors, syncNavigationEntities } from "../stateSync.ts";
import { getBodyContextForCharacter } from "../weapons.ts";
import { createCommandContext, type SoloCommandContext } from "./context.ts";
import { handlePickupObjective } from "./movementObjectiveHandlers.ts";
import { handleEndTurn } from "./turnAndZombieHandlers.ts";

function finalizeVaultArtifactPickup(
  state: SoloMatchState,
  ctx: SoloCommandContext,
  vaultId: string,
  missionRes: ReturnType<typeof applyMissionCommand>,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  const artifactEv = missionRes.events.find((e) => e.type === "VAULT_ARTIFACT_TAKEN");
  const artifactId = artifactEv?.type === "VAULT_ARTIFACT_TAKEN" ? artifactEv.artifactId : "";
  let nextInv = state.match.inventories[activeCharId];
  let addedArtifact = false;
  if (artifactId.length > 0) {
    const instance: ItemInstance = {
      instanceId: `vault:${vaultId}:${artifactId}#${state.match.revision + 1}`,
      definitionId: artifactId,
    };
    const lootRes = resolveSearchLoot(nextInv, instance, undefined, {
      ...getBodyContextForCharacter(state, activeCharId),
      preferSlot: "backpack",
    });
    if (lootRes.ok) {
      nextInv = lootRes.inventory;
      addedArtifact = true;
    }
  }
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
    },
  };
  return {
    ok: true,
    state: {
      ...state,
      freeReorganizeAllowedForCharId: activeCharId,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        mission: missionRes.state,
        inventories: { ...state.match.inventories, [activeCharId]: nextInv },
        characters: nextCharacters,
        conservation: addedArtifact
          ? {
              ...state.match.conservation,
              expectedEquipmentCards: state.match.conservation.expectedEquipmentCards + 1,
            }
          : state.match.conservation,
      },
    },
    message: `${actorName} coletou o artefato de cofre ${artifactId} (-1 ação, não conta como Procura).`,
  };
}

export function handlePickupVaultArtifact(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "pickup_vault_artifact" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  if (ctx.activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${ctx.actorName} não tem ações restantes para coletar artefato do cofre.`,
    };
  }
  const actorZone =
    state.match.navigation.entities[ctx.activeCharId]?.zoneId ?? ctx.activeChar.zoneId;
  const vaultState =
    command.vaultId !== undefined
      ? state.match.mission.vaults?.[command.vaultId]
      : Object.values(state.match.mission.vaults ?? {}).find((v) => v.zoneId === actorZone);
  if (vaultState === undefined) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_VAULT",
      message: `Não há Cofre (Vault) na zona ${actorZone}.`,
    };
  }
  const missionRes = applyMissionCommand(
    state.match.missionDefinition,
    syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens),
    {
      type: "TAKE_VAULT_ARTIFACT",
      survivorId: ctx.activeCharId,
      vaultId: vaultState.id,
      ...(command.artifactId !== undefined ? { artifactId: command.artifactId } : {}),
    },
  );
  if (!missionRes.ok) {
    return {
      ok: false,
      state,
      errorCode: missionRes.errorCode ?? "NO_VAULT_ARTIFACTS",
      message: missionRes.errorMessage ?? "Não foi possível coletar artefato do cofre.",
    };
  }
  return finalizeVaultArtifactPickup(state, ctx, vaultState.id, missionRes);
}

function finalizeEscapedSurvivorState(
  escapedState: SoloMatchState,
  actorName: string,
  missionState: SoloMatchState["match"]["mission"],
): SoloCommandResult {
  if (missionState.status !== "in_progress") {
    return {
      ok: true,
      state: escapedState,
      message: `${actorName} escapou pela Exit Zone! Vitória: ${missionState.outcomeReason ?? "Missão concluída!"}`,
    };
  }
  const endTurnRes = handleEndTurn(
    escapedState,
    { type: "end_turn" },
    createCommandContext(escapedState),
  );
  if (endTurnRes.ok) {
    return {
      ok: true,
      state: endTurnRes.state,
      ...(endTurnRes.roundResolution !== undefined
        ? { roundResolution: endTurnRes.roundResolution }
        : {}),
      message: `${actorName} escapou pela Exit Zone! ${endTurnRes.message}`,
    };
  }
  return { ok: true, state: escapedState, message: `${actorName} escapou pela Exit Zone!` };
}

export function handleEscapeExit(
  state: SoloMatchState,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes para escapar.`,
    };
  }
  const escRes = applyMissionCommand(
    state.match.missionDefinition,
    syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens),
    { type: "ESCAPE_SURVIVOR", survivorId: activeCharId },
  );
  if (!escRes.ok) {
    return {
      ok: false,
      state,
      errorCode: escRes.errorCode ?? "ESCAPE_FAILED",
      message: escRes.errorMessage ?? "Não foi possível escapar pela Exit Zone.",
    };
  }
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: { ...activeChar, actionsRemaining: 0 },
  };
  const escapedState: SoloMatchState = {
    ...state,
    freeReorganizeAllowedForCharId: null,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      mission: escRes.state,
      characters: nextCharacters,
    },
  };
  return finalizeEscapedSurvivorState(escapedState, actorName, escRes.state);
}

function buildBeaconLitResult(
  state: SoloMatchState,
  ctx: SoloCommandContext,
  currentZone: string,
  missionState: SoloMatchState["match"]["mission"],
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
    },
  };
  const nav = syncNavigationEntities(
    state.match.navigation,
    nextCharacters,
    state.match.activePlayerId,
  );
  return {
    ok: true,
    state: {
      ...state,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: nav,
        mission: missionState,
        characters: nextCharacters,
      },
    },
    message: `${actorName} acendeu o farol na zona ${currentZone}!`,
  };
}

export function handleInteract(state: SoloMatchState, ctx: SoloCommandContext): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  const currentZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId;
  if (!state.match.beaconZones.includes(currentZone)) {
    const untaken = Object.values(state.match.mission.objectiveTokens ?? {}).find(
      (t) => !t.taken && t.zoneId === currentZone,
    );
    if (untaken !== undefined) {
      return handlePickupObjective(
        state,
        { type: "pickup_objective", objectiveId: untaken.id },
        ctx,
      );
    }
  }
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes para interagir.`,
    };
  }
  const missionRes = applyMissionCommand(
    state.match.missionDefinition,
    syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens),
    { type: "LIGHT_BEACON", survivorId: activeCharId, zoneId: currentZone },
  );
  if (!missionRes.ok) {
    return {
      ok: false,
      state,
      errorCode: missionRes.errorCode ?? "INTERACT_FAILED",
      message: missionRes.errorMessage ?? "Não há interação disponível nesta zona.",
    };
  }
  return buildBeaconLitResult(state, ctx, currentZone, missionRes.state);
}
