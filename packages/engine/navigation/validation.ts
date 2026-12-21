import { NAVIGATION_ERROR_CODES } from "./errors.ts";
import type {
  CommandId,
  EntityId,
  MovingEntity,
  NavigationState,
  PlayerId,
  ValidationResult,
} from "./types.ts";

export interface BaseCommandContext {
  readonly commandId?: CommandId;
  readonly entityId: EntityId;
  readonly playerId: PlayerId;
}

export interface ResolvedCommandContext {
  readonly valid: true;
  readonly entity: MovingEntity;
}

export type CommandContextCheck =
  | ResolvedCommandContext
  | (ValidationResult & { readonly valid: false });

export function validateCommandContext(
  state: NavigationState,
  command: BaseCommandContext,
): CommandContextCheck {
  if (command.commandId !== undefined && state.processedCommandIds.includes(command.commandId)) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.DUPLICATE_COMMAND,
      reason: `Comando "${command.commandId}" já foi processado.`,
    };
  }

  if (state.activePlayerId !== undefined && state.activePlayerId !== command.playerId) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.INVALID_PLAYER,
      reason: `Jogador "${command.playerId}" está fora do turno ativo ("${state.activePlayerId}").`,
    };
  }

  if (!Object.hasOwn(state.entities, command.entityId)) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.INVALID_ENTITY,
      reason: `Entidade "${command.entityId}" não encontrada.`,
    };
  }
  const entity = state.entities[command.entityId];

  if (entity.controllerId !== command.playerId) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.INVALID_PLAYER,
      reason: `Jogador "${command.playerId}" não controla a entidade "${command.entityId}".`,
    };
  }

  return {
    valid: true,
    entity,
  };
}
