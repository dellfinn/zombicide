import { getAccessibleZones } from "../navigation/index.ts";
import { COMBAT_ERROR_CODES, type CombatErrorCode } from "./errors.ts";
import type { CastEnchantmentInput, CastEnchantmentResult, EnchantmentEffect } from "./types.ts";

function rejectEnchantment(
  input: CastEnchantmentInput,
  errorCode: CombatErrorCode,
  errorMessage: string,
): CastEnchantmentResult {
  return {
    ok: false,
    enchantmentId: input.enchantmentId,
    copyInstanceId: input.copyInstanceId,
    actionCost: 0,
    noiseGenerated: false,
    nextCastCopyIdsThisTurn: [...(input.castCopyIdsThisTurn ?? [])],
    errorCode,
    errorMessage,
  };
}

/**
 * Conjura um dos 4 encantamentos oficiais de Zombicide: Black Plague (p. 22):
 * - `healing`: cura 1 Wound de um sobrevivente em alcance 0–1 com LoS.
 * - `invisibility`: torna o sobrevivente alvo (alcance 0–1, LoS) invisível até a próxima Players' Phase.
 * - `repulse`: empurra todos os zumbis de uma zona (alcance 0–1, LoS) 1 zona para uma zona adjacente válida.
 * - `speed`: concede +1 Free Move Action ao sobrevivente alvo (alcance 0–1, LoS) neste turno.
 *
 * Limite oficial: 1 conjuração por turno POR CÓPIA equipada em Mão.
 */
// oxlint-disable-next-line max-lines-per-function -- despachante dos 4 encantamentos oficiais de Black Plague (p. 22)
export function castEnchantment(input: CastEnchantmentInput): CastEnchantmentResult {
  if (!input.equippedInHand) {
    return rejectEnchantment(
      input,
      COMBAT_ERROR_CODES.ENCHANTMENT_NOT_EQUIPPED,
      `Encantamento "${input.enchantmentId}" deve estar equipado em Mão.`,
    );
  }

  const alreadyCast =
    Boolean(input.alreadyCastThisTurn) ||
    Boolean(input.castCopyIdsThisTurn?.includes(input.copyInstanceId));
  if (alreadyCast) {
    return rejectEnchantment(
      input,
      COMBAT_ERROR_CODES.ENCHANTMENT_ALREADY_CAST_THIS_TURN,
      `A cópia "${input.copyInstanceId}" de "${input.enchantmentId}" já foi conjurada neste turno.`,
    );
  }

  const distance = input.distance ?? 0;
  if (!Number.isFinite(distance) || distance < 0 || distance > 1) {
    return rejectEnchantment(
      input,
      COMBAT_ERROR_CODES.OUT_OF_RANGE,
      `Encantamento "${input.enchantmentId}" exige alcance 0–1 (distância informada: ${distance}).`,
    );
  }

  if (!input.hasLineOfSight) {
    return rejectEnchantment(
      input,
      COMBAT_ERROR_CODES.NO_LINE_OF_SIGHT,
      `Sem linha de visão para conjurar "${input.enchantmentId}".`,
    );
  }

  let effect: EnchantmentEffect;

  switch (input.enchantmentId) {
    case "healing": {
      if (input.targetSurvivorId === undefined || input.targetSurvivorId === "") {
        return rejectEnchantment(
          input,
          COMBAT_ERROR_CODES.INVALID_ENCHANTMENT_TARGET,
          'Encantamento "healing" exige um sobrevivente alvo.',
        );
      }
      const woundsHealed =
        input.targetSurvivorWounds !== undefined
          ? Math.min(1, Math.max(0, input.targetSurvivorWounds))
          : 1;
      const remainingWounds =
        input.targetSurvivorWounds !== undefined
          ? Math.max(0, input.targetSurvivorWounds - woundsHealed)
          : undefined;
      effect = {
        type: "HEALING",
        targetSurvivorId: input.targetSurvivorId,
        woundsHealed,
        ...(remainingWounds !== undefined ? { remainingWounds } : {}),
      };
      break;
    }

    case "invisibility": {
      if (input.targetSurvivorId === undefined || input.targetSurvivorId === "") {
        return rejectEnchantment(
          input,
          COMBAT_ERROR_CODES.INVALID_ENCHANTMENT_TARGET,
          'Encantamento "invisibility" exige um sobrevivente alvo.',
        );
      }
      effect = {
        type: "INVISIBILITY",
        targetSurvivorId: input.targetSurvivorId,
        invisibleUntil: "next_players_phase",
        zombiesIgnoreForLosAndAttacks: true,
      };
      break;
    }

    case "repulse": {
      if (input.targetZoneId === undefined || input.targetZoneId === "") {
        return rejectEnchantment(
          input,
          COMBAT_ERROR_CODES.INVALID_ENCHANTMENT_TARGET,
          'Encantamento "repulse" exige uma zona alvo.',
        );
      }
      if (
        input.repulseDestinationZoneId === undefined ||
        input.repulseDestinationZoneId === "" ||
        input.repulseDestinationZoneId === input.targetZoneId
      ) {
        return rejectEnchantment(
          input,
          COMBAT_ERROR_CODES.INVALID_REPULSE_DESTINATION,
          'Encantamento "repulse" exige uma zona adjacente de destino válida.',
        );
      }
      if (input.repulseDestinationValid === false) {
        return rejectEnchantment(
          input,
          COMBAT_ERROR_CODES.INVALID_REPULSE_DESTINATION,
          `Zona de destino "${input.repulseDestinationZoneId}" está bloqueada por parede ou porta fechada.`,
        );
      }
      if (input.graph) {
        const accessible = getAccessibleZones(input.graph, input.targetZoneId);
        if (!accessible.includes(input.repulseDestinationZoneId)) {
          return rejectEnchantment(
            input,
            COMBAT_ERROR_CODES.INVALID_REPULSE_DESTINATION,
            `Zona "${input.repulseDestinationZoneId}" não é adjacente acessível a partir de "${input.targetZoneId}".`,
          );
        }
      }
      effect = {
        type: "REPULSE",
        fromZoneId: input.targetZoneId,
        toZoneId: input.repulseDestinationZoneId,
        pushedZombieIds: (input.zombiesInTargetZone ?? []).map((zombie) => zombie.id),
      };
      break;
    }

    case "speed": {
      if (input.targetSurvivorId === undefined || input.targetSurvivorId === "") {
        return rejectEnchantment(
          input,
          COMBAT_ERROR_CODES.INVALID_ENCHANTMENT_TARGET,
          'Encantamento "speed" exige um sobrevivente alvo.',
        );
      }
      effect = {
        type: "SPEED",
        targetSurvivorId: input.targetSurvivorId,
        freeMoveActionsGranted: 1,
        expiresAt: "end_of_turn",
      };
      break;
    }
  }

  return {
    ok: true,
    enchantmentId: input.enchantmentId,
    copyInstanceId: input.copyInstanceId,
    actionCost: input.isFreeEnchantmentAction === true ? 0 : 1,
    noiseGenerated: false,
    nextCastCopyIdsThisTurn: [...(input.castCopyIdsThisTurn ?? []), input.copyInstanceId],
    effect,
  };
}
