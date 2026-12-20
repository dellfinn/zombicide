import {
  handleAttack,
  handleIgniteDragonFire,
  handleReloadWeapon,
  handleThrowDragonBile,
} from './solo/handlers/combatHandlers.ts'
import { createCommandContext } from './solo/handlers/context.ts'
import {
  handleConsumeFood,
  handleDiscard,
  handleEquip,
  handleReorganize,
  handleResolveSearchLoot,
  handleSearch,
  handleTrade,
  handleUnequip,
} from './solo/handlers/inventoryHandlers.ts'
import {
  handleEscapeExit,
  handleInteract,
  handleMakeNoise,
  handleMove,
  handleOpenDoor,
  handlePickupObjective,
  handlePickupVaultArtifact,
  handleSelectActiveSurvivor,
} from './solo/handlers/movementHandlers.ts'
import {
  handleCastEnchantment,
  handleChooseNecromancerSpawnRemoval,
  handleChooseSkill,
  handleUseSkillAction,
} from './solo/handlers/skillHandlers.ts'
import { handleEndTurn } from './solo/handlers/turnAndZombieHandlers.ts'
import { SOLO_SCHEMA_VERSION } from './solo/matchFactory.ts'
import type {
  SerializedSoloMatch,
  SoloCommand,
  SoloCommandResult,
  SoloMatchState,
} from './types.ts'

export {
  SOLO_DIFFICULTY_META,
  SOLO_SCHEMA_VERSION,
  createSoloMatch,
  getSoloDifficultyMeta,
} from './solo/matchFactory.ts'
export {
  canSurvivorSearch,
  getActivatableSkills,
  getAdjacentClosedDoors,
  getMovementCostForZone,
  getTradeEligibleAllies,
  getValidAttackTargetIds,
  hasUsableTypedFreeAction,
  type ActivatableSkillInfo,
  type ActivatableSkillTargeting,
  type SearchEligibility,
  type UsableFreeActionOptions,
} from './solo/queries.ts'
export {
  getBestDoorOpener,
  getEquippedWeaponProfiles,
  type DoorOpenerCapability,
} from './solo/weapons.ts'

/**
 * Despacha um comando no modo Single Player preservando todas as invariantes do motor
 * e as regras oficiais de Zombicide: Black Plague (Grupos 1–10).
 */
export function dispatchSoloCommand(
  state: SoloMatchState,
  command: SoloCommand,
): SoloCommandResult {
  if (state.match.mission.status !== 'in_progress') {
    return {
      ok: false,
      state,
      errorCode: 'MATCH_ALREADY_ENDED',
      message: `A partida já foi encerrada (${state.match.mission.status === 'victory' ? 'Vitória' : 'Derrota'}).`,
    }
  }

  const ctx = createCommandContext(state)

  switch (command.type) {
    case 'select_active_survivor':
      return handleSelectActiveSurvivor(state, command)
    case 'move':
      return handleMove(state, command, ctx)
    case 'open_door':
      return handleOpenDoor(state, command, ctx)
    case 'make_noise':
      return handleMakeNoise(state, ctx)
    case 'pickup_objective':
      return handlePickupObjective(state, command, ctx)
    case 'pickup_vault_artifact':
      return handlePickupVaultArtifact(state, command, ctx)
    case 'escape_exit':
      return handleEscapeExit(state, ctx)
    case 'interact':
      return handleInteract(state, ctx)
    case 'search':
      return handleSearch(state, command, ctx)
    case 'resolve_search_loot':
      return handleResolveSearchLoot(state, command, ctx)
    case 'equip':
      return handleEquip(state, command, ctx)
    case 'unequip':
      return handleUnequip(state, command, ctx)
    case 'discard':
    case 'discard_item':
      return handleDiscard(state, command, ctx)
    case 'reorganize':
      return handleReorganize(state, command, ctx)
    case 'trade':
      return handleTrade(state, command, ctx)
    case 'consume_food':
      return handleConsumeFood(state, command, ctx)
    case 'cast_enchantment':
      return handleCastEnchantment(state, command, ctx)
    case 'choose_necromancer_spawn_removal':
      return handleChooseNecromancerSpawnRemoval(state, command)
    case 'choose_skill':
      return handleChooseSkill(state, command, ctx)
    case 'use_skill_action':
      return handleUseSkillAction(state, command, ctx)
    case 'reload_weapon':
      return handleReloadWeapon(state, command, ctx)
    case 'throw_dragon_bile':
      return handleThrowDragonBile(state, command, ctx)
    case 'ignite_dragon_fire':
      return handleIgniteDragonFire(state, command, ctx)
    case 'attack':
      return handleAttack(state, command, ctx)
    case 'end_turn':
      return handleEndTurn(state, command, ctx)
  }
}

export function serializeSoloMatch(state: SoloMatchState, savedAt = new Date().toISOString()): string {
  const payload: SerializedSoloMatch = {
    schemaVersion: SOLO_SCHEMA_VERSION,
    savedAt,
    state,
  }
  return JSON.stringify(payload)
}

export function deserializeSoloMatch(raw: string): SoloMatchState {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('JSON de partida single player inválido.')
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as SerializedSoloMatch).schemaVersion !== SOLO_SCHEMA_VERSION ||
    typeof (parsed as SerializedSoloMatch).state !== 'object' ||
    (parsed as SerializedSoloMatch).state === null ||
    (parsed as SerializedSoloMatch).state.mode !== 'singleplayer'
  ) {
    throw new Error('Formato ou versão incompatível de partida single player.')
  }

  return (parsed as SerializedSoloMatch).state
}
