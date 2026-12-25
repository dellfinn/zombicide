import type { CharacterState } from "../../../characters/index.ts";
import { resolveCombatAttack, type AttackKind } from "../../../combat/index.ts";
import { createTrackedSeededRandom } from "../../../persistence/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import { consumeActionOrTypedFree } from "../stateSync.ts";
import { getEquippedWeaponEntries, type EquippedWeaponEntry } from "../weapons.ts";
import { finalizeAttackResult } from "./combatAttackFinalize.ts";
import {
  buildZoneCombatParticipants,
  resolveFallbackTarget,
  selectWeaponAndTarget,
} from "./combatAttackHelpers.ts";
import {
  computeAttackModifiersAndRange,
  findSecondaryWeapon,
  type EnemyItem,
  type PreparedAttack,
} from "./combatAttackPrep.ts";
import { toZombieCategory } from "./combatDragonHandlers.ts";
import type { SoloCommandContext } from "./context.ts";

export { handleIgniteDragonFire, handleThrowDragonBile } from "./combatDragonHandlers.ts";
export { handleReloadWeapon } from "./combatReloadHandler.ts";

function validateBasicAttackPreconditions(state: SoloMatchState, ctx: SoloCommandContext) {
  const livingEnemies = state.match.enemies.filter((e) => e.health > 0);
  if (livingEnemies.length === 0) {
    return {
      ok: false as const,
      result: {
        ok: false,
        state,
        errorCode: "TARGET_NOT_FOUND",
        message: "Não há inimigos vivos no tabuleiro para atacar.",
      },
    };
  }
  const equippedWeaponPairs = getEquippedWeaponEntries(state, ctx.activeCharId);
  if (equippedWeaponPairs.length === 0) {
    return {
      ok: false as const,
      result: {
        ok: false,
        state,
        errorCode: "NO_WEAPON_EQUIPPED",
        message: `${ctx.actorName} precisa ter uma arma ou feitiço de combate equipado nas mãos para atacar.`,
      },
    };
  }
  return { ok: true as const, livingEnemies, equippedWeaponPairs };
}

interface ResolveTargetParams {
  readonly state: SoloMatchState;
  readonly command: Extract<SoloCommand, { type: "attack" }>;
  readonly attackerZone: string;
  readonly livingEnemies: readonly EnemyItem[];
  readonly equippedWeaponPairs: readonly EquippedWeaponEntry[];
  readonly selection: Extract<
    ReturnType<typeof selectWeaponAndTarget>,
    { primaryEntry: EquippedWeaponEntry }
  >;
  readonly effectiveMode: AttackKind;
  readonly actionSurvivor: CharacterState;
}

function resolveTargetForAttack(p: ResolveTargetParams): PreparedAttack | SoloCommandResult {
  const { state, command, attackerZone, livingEnemies, selection, effectiveMode } = p;
  const targetEnemy =
    selection.targetZoneId !== undefined
      ? selection.targetEnemy
      : resolveFallbackTarget(
          state,
          attackerZone,
          livingEnemies,
          selection.primaryEntry,
          effectiveMode,
        );
  const targetZoneId = selection.targetZoneId ?? targetEnemy?.zoneId;
  if (targetZoneId === undefined) {
    return {
      ok: false,
      state,
      errorCode: "TARGET_NOT_FOUND",
      message: "Alvo selecionado não encontrado.",
    };
  }
  const enemiesInTargetZone = livingEnemies.filter((e) => e.zoneId === targetZoneId);
  if (enemiesInTargetZone.length === 0) {
    return {
      ok: false,
      state,
      errorCode: "TARGET_NOT_FOUND",
      message: `Não há inimigos vivos na zona ${targetZoneId}.`,
    };
  }
  const secondaryEntry = findSecondaryWeapon(
    p.equippedWeaponPairs,
    selection.primaryEntry,
    effectiveMode,
    command.secondaryWeaponId,
  );
  return {
    attackerZone,
    targetZoneId,
    targetEnemy,
    enemiesInTargetZone,
    primaryEntry: selection.primaryEntry,
    secondaryEntry,
    effectiveMode,
    actionSurvivor: p.actionSurvivor,
  };
}

function prepareAttackSetup(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "attack" }>,
  ctx: SoloCommandContext,
): PreparedAttack | SoloCommandResult {
  const pre = validateBasicAttackPreconditions(state, ctx);
  if (!pre.ok) return pre.result;
  const attackerZone =
    state.match.navigation.entities[ctx.activeCharId]?.zoneId ?? ctx.activeChar.zoneId;
  const selection = selectWeaponAndTarget(
    state,
    command,
    ctx.activeChar,
    attackerZone,
    pre.livingEnemies,
    pre.equippedWeaponPairs,
  );
  if ("errorCode" in selection) {
    return { ok: false, state, errorCode: selection.errorCode, message: selection.message };
  }
  const effectiveMode: AttackKind = selection.resolvedMode ?? selection.primaryEntry.profile.kind;
  const actionCheck = consumeActionOrTypedFree(ctx.activeChar, effectiveMode, 1);
  if (!actionCheck.ok) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${ctx.actorName} não tem ações restantes para atacar.`,
    };
  }
  return resolveTargetForAttack({
    state,
    command,
    attackerZone,
    livingEnemies: pre.livingEnemies,
    equippedWeaponPairs: pre.equippedWeaponPairs,
    selection,
    effectiveMode,
    actionSurvivor: actionCheck.survivor,
  });
}

function hasAmmoRerollAvailable(
  state: SoloMatchState,
  activeCharId: string,
  ammoCategory: string | undefined,
): boolean {
  const inv = state.match.inventories[activeCharId];
  return (
    (ammoCategory === "arrows" &&
      inv.backpack.some((i) => i.definitionId === "plenty-of-arrows")) ||
    (ammoCategory === "bolts" && inv.backpack.some((i) => i.definitionId === "plenty-of-bolts"))
  );
}

function buildCombatAttackInput(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "attack" }>,
  activeCharId: string,
  setup: PreparedAttack,
  mods: ReturnType<typeof computeAttackModifiersAndRange>,
  participants: ReturnType<typeof buildZoneCombatParticipants>,
  rngNext: () => number,
): Parameters<typeof resolveCombatAttack>[0] {
  const { attackerZone, targetZoneId, primaryEntry, secondaryEntry, effectiveMode } = setup;
  const chosenWeapon = primaryEntry.profile;
  const unloadedSet = new Set(state.unloadedWeaponIds);
  const clickedCategory =
    setup.targetEnemy !== undefined ? toZombieCategory(setup.targetEnemy.typeId) : undefined;
  const resolvedFattyAbomTieBreak =
    command.fattyAbominationTieBreak ??
    (clickedCategory === "abomination" || clickedCategory === "fatty"
      ? clickedCategory
      : undefined);
  const activeProfileOverride = chosenWeapon.profiles?.[effectiveMode];
  const weaponWithModifiers = {
    ...chosenWeapon,
    maxRange: mods.effectiveMaxRange,
    ...(mods.combatMods.allowRangeZeroOverride ? { minRange: 0 } : {}),
    ...(activeProfileOverride !== undefined
      ? {
          profiles: {
            ...chosenWeapon.profiles,
            [effectiveMode]: {
              ...activeProfileOverride,
              maxRange: mods.effectiveMaxRange,
              ...(mods.combatMods.allowRangeZeroOverride ? { minRange: 0 } : {}),
            },
          },
        }
      : {}),
  };
  return {
    attackerId: activeCharId,
    attackerZoneId: attackerZone,
    targetZoneId,
    enemiesInZone: participants.zoneEnemiesInput,
    survivorsInZone: mods.combatMods.ignoreFriendlyFire ? [] : participants.survivorsInTargetZone,
    weapon: weaponWithModifiers,
    ...(secondaryEntry !== undefined ? { secondaryWeapon: secondaryEntry.profile } : {}),
    attackMode: effectiveMode,
    distance: mods.distance ?? 999,
    hasLineOfSight: mods.los,
    preferredTargetIds:
      command.preferredTargetIds ??
      (setup.targetEnemy !== undefined && effectiveMode === "melee"
        ? [setup.targetEnemy.id]
        : undefined),
    fattyAbominationTieBreak: resolvedFattyAbomTieBreak,
    friendlyFireTargetOrder: command.friendlyFireTargetOrder,
    ammoRerollAvailable: hasAmmoRerollAvailable(state, activeCharId, chosenWeapon.ammoCategory),
    weaponUnloaded: unloadedSet.has(primaryEntry.instance.instanceId),
    secondaryWeaponUnloaded:
      secondaryEntry !== undefined ? unloadedSet.has(secondaryEntry.instance.instanceId) : false,
    diceBonus: mods.combatMods.extraDice,
    accuracyModifier: mods.combatMods.diceRollBonus,
    damageBonus: mods.combatMods.damageBonus,
    resolveFriendlyFireArmorSaves: true,
    rng: rngNext,
  };
}

function resolveAttackRolls(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "attack" }>,
  ctx: SoloCommandContext,
  setup: PreparedAttack,
) {
  const mods = computeAttackModifiersAndRange(state, ctx.activeChar, setup);
  const participants = buildZoneCombatParticipants(
    state,
    command,
    ctx.activeCharId,
    setup.targetZoneId,
    setup.enemiesInTargetZone,
  );
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed);
  const combatRes = resolveCombatAttack(
    buildCombatAttackInput(state, command, ctx.activeCharId, setup, mods, participants, rng.next),
  );
  return {
    combatMods: mods.combatMods,
    combatRes,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
  };
}

export function handleAttack(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "attack" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const setup = prepareAttackSetup(state, command, ctx);
  if ("ok" in setup) return setup;
  const { combatMods, combatRes, rngCallsConsumed } = resolveAttackRolls(
    state,
    command,
    ctx,
    setup,
  );
  if (!combatRes.ok) {
    return {
      ok: false,
      state,
      errorCode: combatRes.errorCode ?? "ATTACK_FAILED",
      message: combatRes.errorMessage ?? "Ataque inválido.",
    };
  }
  return finalizeAttackResult({
    state,
    ctx,
    attackerZone: setup.attackerZone,
    targetZoneId: setup.targetZoneId,
    targetEnemy: setup.targetEnemy,
    enemiesInTargetZone: setup.enemiesInTargetZone,
    primaryEntry: setup.primaryEntry,
    effectiveMode: setup.effectiveMode,
    actionSurvivor: setup.actionSurvivor,
    combatMods,
    combatRes,
    rngCallsConsumed,
  });
}
