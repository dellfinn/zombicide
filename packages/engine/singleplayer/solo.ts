import {
  handleAttack,
  handleIgniteDragonFire,
  handleReloadWeapon,
  handleThrowDragonBile,
} from "./solo/handlers/combatHandlers.ts";
import { createCommandContext, type SoloCommandContext } from "./solo/handlers/context.ts";
import {
  handleConsumeFood,
  handleDiscard,
  handleEquip,
  handleReorganize,
  handleResolveSearchLoot,
  handleSearch,
  handleTrade,
  handleUnequip,
} from "./solo/handlers/inventoryHandlers.ts";
import {
  handleEscapeExit,
  handleInteract,
  handleMakeNoise,
  handleMove,
  handleOpenDoor,
  handlePickupObjective,
  handlePickupVaultArtifact,
  handleSelectActiveSurvivor,
} from "./solo/handlers/movementHandlers.ts";
import {
  handleCastEnchantment,
  handleChooseNecromancerSpawnRemoval,
  handleChooseSkill,
  handleUseSkillAction,
} from "./solo/handlers/skillHandlers.ts";
import {
  handleEndTurn,
  handleResolveExtraActivationWounds,
} from "./solo/handlers/turnAndZombieHandlers.ts";
export {
  previewPendingWoundAttacks,
  type PreviewWoundAttackRecord,
} from "./solo/handlers/woundPreviewHelpers.ts";
import { SOLO_SCHEMA_VERSION } from "./solo/matchFactory.ts";
import type {
  SerializedSoloMatch,
  SoloCommand,
  SoloCommandResult,
  SoloMatchState,
} from "./types.ts";

export {
  SOLO_DIFFICULTY_META,
  SOLO_SCHEMA_VERSION,
  createSoloMatch,
  getSoloDifficultyMeta,
} from "./solo/matchFactory.ts";
export {
  canSurvivorSearch,
  getActivatableSkills,
  getAdjacentClosedDoors,
  getMovementCostForZone,
  getTradeEligibleAllies,
  getValidAttackTargetIds,
  hasFreeMoveAvailable,
  hasUsableTypedFreeAction,
  type ActivatableSkillInfo,
  type ActivatableSkillTargeting,
  type SearchEligibility,
  type UsableFreeActionOptions,
} from "./solo/queries.ts";
export {
  getBestDoorOpener,
  getEquippedWeaponProfiles,
  type DoorOpenerCapability,
} from "./solo/weapons.ts";

type CommandHandlerMap = {
  readonly [K in SoloCommand["type"]]: (
    state: SoloMatchState,
    command: Extract<SoloCommand, { type: K }>,
    ctx: SoloCommandContext,
  ) => SoloCommandResult;
};

const COMMAND_HANDLERS: CommandHandlerMap = {
  select_active_survivor: (s, c) => handleSelectActiveSurvivor(s, c),
  move: handleMove,
  open_door: handleOpenDoor,
  make_noise: (s, _c, ctx) => handleMakeNoise(s, ctx),
  pickup_objective: handlePickupObjective,
  pickup_vault_artifact: handlePickupVaultArtifact,
  escape_exit: (s, _c, ctx) => handleEscapeExit(s, ctx),
  interact: (s, _c, ctx) => handleInteract(s, ctx),
  search: handleSearch,
  resolve_search_loot: handleResolveSearchLoot,
  equip: handleEquip,
  unequip: handleUnequip,
  discard: handleDiscard,
  discard_item: handleDiscard,
  reorganize: handleReorganize,
  trade: handleTrade,
  consume_food: handleConsumeFood,
  cast_enchantment: handleCastEnchantment,
  choose_necromancer_spawn_removal: (s, c) => handleChooseNecromancerSpawnRemoval(s, c),
  choose_skill: handleChooseSkill,
  use_skill_action: handleUseSkillAction,
  reload_weapon: handleReloadWeapon,
  throw_dragon_bile: handleThrowDragonBile,
  ignite_dragon_fire: handleIgniteDragonFire,
  attack: handleAttack,
  end_turn: handleEndTurn,
  resolve_extra_activation_wounds: (s, c) => handleResolveExtraActivationWounds(s, c),
};

function invokeHandler<K extends SoloCommand["type"]>(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: K }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const handler = COMMAND_HANDLERS[command.type] as (
    s: SoloMatchState,
    c: Extract<SoloCommand, { type: K }>,
    context: SoloCommandContext,
  ) => SoloCommandResult;
  return handler(state, command, ctx);
}

/**
 * Despacha um comando no modo Single Player preservando todas as invariantes do motor
 * e as regras oficiais de Zombicide: Black Plague (Grupos 1–10).
 */
export function dispatchSoloCommand(
  state: SoloMatchState,
  command: SoloCommand,
): SoloCommandResult {
  if (state.match.mission.status !== "in_progress") {
    return {
      ok: false,
      state,
      errorCode: "MATCH_ALREADY_ENDED",
      message: `A partida já foi encerrada (${state.match.mission.status === "victory" ? "Vitória" : "Derrota"}).`,
    };
  }
  return invokeHandler(state, command, createCommandContext(state));
}

export function serializeSoloMatch(
  state: SoloMatchState,
  savedAt = new Date().toISOString(),
): string {
  const payload: SerializedSoloMatch = {
    schemaVersion: SOLO_SCHEMA_VERSION,
    savedAt,
    state,
  };
  return JSON.stringify(payload);
}

function isSerializedSoloMatch(value: unknown): value is SerializedSoloMatch {
  if (typeof value !== "object" || value === null) return false;
  if (!("schemaVersion" in value) || value.schemaVersion !== SOLO_SCHEMA_VERSION) return false;
  if (!("state" in value) || typeof value.state !== "object" || value.state === null) return false;
  return "mode" in value.state && value.state.mode === "singleplayer";
}

export function deserializeSoloMatch(raw: string): SoloMatchState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("JSON de partida single player inválido.");
  }

  if (!isSerializedSoloMatch(parsed)) {
    throw new Error("Formato ou versão incompatível de partida single player.");
  }

  return parsed.state;
}
