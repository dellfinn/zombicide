/* oxlint-disable max-lines, max-lines-per-function -- catálogo de armas e motor completo de combate por zona Black Plague */
import { rollSingleDie } from "../random/index.ts";
import { resolveArmorSave } from "./armor.ts";
import { COMBAT_ERROR_CODES, type CombatErrorCode } from "./errors.ts";
import { canFireWeapon, isDaggerWeapon, isDualWeaponPair } from "./reload.ts";
import type {
  AttackKind,
  CombatZoneEnemy,
  CombatZoneSurvivor,
  FriendlyFireAllocation,
  HitAllocation,
  ResolveCombatAttackInput,
  ResolveCombatAttackResult,
  WeaponModeProfile,
  WeaponProfile,
  ZombieCategory,
} from "./types.ts";

const DEFAULT_MIN_DAMAGE_BY_CATEGORY: Readonly<Record<ZombieCategory, number>> = {
  walker: 1,
  runner: 1,
  necromancer: 1,
  fatty: 2,
  abomination: 3,
};

const DEFAULT_XP_BY_CATEGORY: Readonly<Record<ZombieCategory, number>> = {
  walker: 1,
  runner: 1,
  necromancer: 1,
  fatty: 1,
  abomination: 5,
};

export const BLACK_PLAGUE_WEAPON_PROFILES: Readonly<Record<string, WeaponProfile>> = {
  dagger: {
    id: "dagger",
    cardId: "dagger",
    name: "Dagger",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 1,
    accuracy: 4,
    damage: 1,
    dual: true,
    meleePartnerDiceBonus: 1,
    noisy: false,
  },
  "short-sword": {
    id: "short-sword",
    cardId: "short-sword",
    name: "Short Sword",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 1,
    accuracy: 4,
    damage: 1,
    dual: true,
    noisy: false,
  },
  sword: {
    id: "sword",
    cardId: "sword",
    name: "Sword",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 2,
    accuracy: 4,
    damage: 1,
    dual: true,
    noisy: false,
  },
  hammer: {
    id: "hammer",
    cardId: "hammer",
    name: "Hammer",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 1,
    accuracy: 4,
    damage: 2,
    dual: false,
    noisy: false,
  },
  axe: {
    id: "axe",
    cardId: "axe",
    name: "Axe",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 1,
    accuracy: 4,
    damage: 2,
    dual: false,
    noisy: false,
  },
  "great-sword": {
    id: "great-sword",
    cardId: "great-sword",
    name: "Great Sword",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 5,
    accuracy: 5,
    damage: 2,
    dual: false,
    noisy: false,
  },
  "short-bow": {
    id: "short-bow",
    cardId: "short-bow",
    name: "Short Bow",
    kind: "ranged",
    minRange: 0,
    maxRange: 1,
    dice: 1,
    accuracy: 3,
    damage: 1,
    dual: false,
    noisy: false,
    ammoCategory: "arrows",
    requiresLineOfSight: true,
  },
  longbow: {
    id: "longbow",
    cardId: "longbow",
    name: "Longbow",
    kind: "ranged",
    minRange: 1,
    maxRange: 3,
    dice: 1,
    accuracy: 3,
    damage: 1,
    dual: false,
    noisy: false,
    ammoCategory: "arrows",
    requiresLineOfSight: true,
  },
  crossbow: {
    id: "crossbow",
    cardId: "crossbow",
    name: "Crossbow",
    kind: "ranged",
    minRange: 1,
    maxRange: 2,
    dice: 2,
    accuracy: 4,
    damage: 2,
    dual: false,
    noisy: false,
    ammoCategory: "bolts",
    requiresLineOfSight: true,
  },
  "hand-crossbow": {
    id: "hand-crossbow",
    cardId: "hand-crossbow",
    name: "Hand Crossbow",
    kind: "ranged",
    minRange: 0,
    maxRange: 1,
    dice: 2,
    accuracy: 3,
    damage: 1,
    dual: true,
    reloadRequired: true,
    noisy: false,
    ammoCategory: "bolts",
    requiresLineOfSight: true,
  },
  "repeating-crossbow": {
    id: "repeating-crossbow",
    cardId: "repeating-crossbow",
    name: "Repeating Crossbow",
    kind: "ranged",
    minRange: 0,
    maxRange: 1,
    dice: 3,
    accuracy: 5,
    damage: 1,
    dual: true,
    noisy: false,
    ammoCategory: "bolts",
    requiresLineOfSight: true,
  },
  "orcish-crossbow": {
    id: "orcish-crossbow",
    cardId: "orcish-crossbow",
    name: "Orcish Crossbow",
    kind: "ranged",
    minRange: 0,
    maxRange: 1,
    dice: 2,
    accuracy: 5,
    damage: 2,
    dual: false,
    reloadRequired: true,
    noisy: false,
    ammoCategory: "bolts",
    requiresLineOfSight: true,
    profiles: {
      ranged: {
        kind: "ranged",
        minRange: 0,
        maxRange: 1,
        dice: 2,
        accuracy: 5,
        damage: 2,
        reloadRequired: true,
        noisy: false,
        requiresLineOfSight: true,
      },
      melee: {
        kind: "melee",
        minRange: 0,
        maxRange: 0,
        dice: 1,
        accuracy: 4,
        damage: 1,
        reloadRequired: false,
        noisy: false,
        requiresLineOfSight: false,
      },
    },
  },
  "mana-blast": {
    id: "mana-blast",
    cardId: "mana-blast",
    name: "Mana Blast",
    kind: "magic",
    minRange: 0,
    maxRange: 1,
    dice: 1,
    accuracy: 4,
    damage: 1,
    dual: true,
    noisy: true,
    requiresLineOfSight: true,
  },
  fireball: {
    id: "fireball",
    cardId: "fireball",
    name: "Fireball",
    kind: "magic",
    minRange: 0,
    maxRange: 1,
    dice: 3,
    accuracy: 4,
    damage: 1,
    dual: true,
    noisy: true,
    requiresLineOfSight: true,
  },
};

function resolveActiveWeaponMode(
  weapon: WeaponProfile,
  attackMode?: AttackKind,
): WeaponModeProfile | null {
  if (attackMode === undefined) {
    return {
      kind: weapon.kind,
      minRange: weapon.minRange,
      maxRange: weapon.maxRange,
      dice: weapon.dice,
      accuracy: weapon.accuracy,
      damage: weapon.damage,
      reloadRequired: weapon.reloadRequired,
      noisy: weapon.noisy,
      requiresLineOfSight: weapon.requiresLineOfSight,
      rerollOnes: weapon.rerollOnes,
    };
  }

  const modeProfile = weapon.profiles?.[attackMode];
  if (modeProfile) {
    return modeProfile;
  }

  if (weapon.kind === attackMode) {
    return {
      kind: weapon.kind,
      minRange: weapon.minRange,
      maxRange: weapon.maxRange,
      dice: weapon.dice,
      accuracy: weapon.accuracy,
      damage: weapon.damage,
      reloadRequired: weapon.reloadRequired,
      noisy: weapon.noisy,
      requiresLineOfSight: weapon.requiresLineOfSight,
      rerollOnes: weapon.rerollOnes,
    };
  }

  return null;
}

/**
 * Calcula a quantidade total de dados para uma arma ou par Dual.
 *
 * Regra Black Plague (p. 32):
 * - Dual Daggers: cada Adaga (1 dado base) concede +1 dado à outra arma Melee na mão -> 2 + 2 = 4 dados.
 *   (Se o chamador já informou `dice: 2` sem `meleePartnerDiceBonus`, resulta igualmente em 2 + 2 = 4.)
 * - Qualquer par Dual idêntico soma os dados de ambas as armas em 1 única ação.
 * - Uma Adaga na mão secundária junto com outra arma Melee concede +1 dado à arma principal.
 */
export function calculateAttackDice(
  primary: WeaponProfile,
  secondary?: WeaponProfile,
  attackMode?: AttackKind,
  diceBonus = 0,
): { readonly dice: number; readonly isDualAttack: boolean } {
  const primaryMode = resolveActiveWeaponMode(primary, attackMode);
  if (!primaryMode) {
    return { dice: Math.max(0, diceBonus), isDualAttack: false };
  }

  if (!secondary) {
    return {
      dice: Math.max(0, primaryMode.dice + diceBonus),
      isDualAttack: false,
    };
  }

  if (isDualWeaponPair(primary, secondary)) {
    const secondaryMode = resolveActiveWeaponMode(secondary, attackMode);
    const secondaryDice = secondaryMode?.dice ?? secondary.dice;

    if (isDaggerWeapon(primary) && isDaggerWeapon(secondary)) {
      const primaryPartnerBonus = primary.meleePartnerDiceBonus ?? (primaryMode.dice === 1 ? 1 : 0);
      const secondaryPartnerBonus =
        secondary.meleePartnerDiceBonus ?? (secondaryDice === 1 ? 1 : 0);
      const total =
        primaryMode.dice + secondaryPartnerBonus + secondaryDice + primaryPartnerBonus + diceBonus;
      return { dice: Math.max(0, total), isDualAttack: true };
    }

    return {
      dice: Math.max(0, primaryMode.dice + secondaryDice + diceBonus),
      isDualAttack: true,
    };
  }

  // Adaga equipada na outra mão concede +1 dado para outra arma Melee (não-Dual).
  if (primaryMode.kind === "melee" && isDaggerWeapon(secondary)) {
    const bonus = secondary.meleePartnerDiceBonus ?? 1;
    return {
      dice: Math.max(0, primaryMode.dice + bonus + diceBonus),
      isDualAttack: false,
    };
  }

  return {
    dice: Math.max(0, primaryMode.dice + diceBonus),
    isDualAttack: false,
  };
}

/**
 * Retorna o rank de prioridade de alvo para Ranged e Magic (p. 34):
 * 1. Walker
 * 2. Fatty / Abomination (desempate escolhido pelo jogador)
 * 3. Runner
 * 4. Necromancer
 */
export function getZombieTargetingPriority(
  category: ZombieCategory,
  fattyAbominationTieBreak: "fatty" | "abomination" = "fatty",
): number {
  if (category === "walker") return 1;
  if (category === "fatty") return fattyAbominationTieBreak === "fatty" ? 2 : 2.5;
  if (category === "abomination") return fattyAbominationTieBreak === "abomination" ? 2 : 2.5;
  if (category === "runner") return 3;
  return 4;
}

export function sortEnemiesByTargetingPriority(
  enemies: readonly CombatZoneEnemy[],
  fattyAbominationTieBreak: "fatty" | "abomination" = "fatty",
): readonly CombatZoneEnemy[] {
  const copy = [...enemies];
  Array.prototype.sort.call(copy, (a: CombatZoneEnemy, b: CombatZoneEnemy) => {
    const pa = getZombieTargetingPriority(a.category, fattyAbominationTieBreak);
    const pb = getZombieTargetingPriority(b.category, fattyAbominationTieBreak);
    return pa - pb;
  });
  return copy;
}

function rejectZoneAttack(
  input: ResolveCombatAttackInput,
  attackKind: AttackKind,
  errorCode: CombatErrorCode,
  errorMessage: string,
): ResolveCombatAttackResult {
  return {
    ok: false,
    targetZoneId: input.targetZoneId,
    attackKind,
    isDualAttack: false,
    diceRolled: 0,
    initialRolls: [],
    ammoRerollUsed: false,
    ammoRerollRolls: [],
    totalHits: 0,
    totalMisses: 0,
    hitsApplied: [],
    killedEnemyIds: [],
    survivingEnemyIds: input.enemiesInZone.map((enemy) => enemy.id),
    xpGained: 0,
    friendlyFire: [],
    unloaded: Boolean(input.weaponUnloaded),
    unloadedWeaponIds: [],
    noiseGenerated: false,
    errorCode,
    errorMessage,
  };
}

/**
 * Resolve um ataque completo de Zombicide: Black Plague (pp. 32–35):
 * - Alvo por zona (Ranged/Magic) e escolha livre de alvos (Melee).
 * - Prioridade oficial de alvo (Walker -> Fatty/Abomination com tie-break -> Runner -> Necromancer).
 * - Acertos com dano insuficiente são desperdiçados no alvo (sem acumular dano).
 * - Dual Weapons (incluindo Dual Daggers = 4 dados) e modo duplo (Orcish Crossbow).
 * - Verificação e atualização de recarga (`reloadRequired` / `unloaded`).
 * - Reroll de munição (`plenty-of-arrows` / `plenty-of-bolts`) ANTES do Friendly Fire.
 * - Friendly Fire em erros de Ranged/Magic com escolha de alocação nos sobreviventes da zona.
 */
export function resolveCombatAttack(input: ResolveCombatAttackInput): ResolveCombatAttackResult {
  const activeMode = resolveActiveWeaponMode(input.weapon, input.attackMode);
  if (!activeMode) {
    return rejectZoneAttack(
      input,
      input.attackMode ?? input.weapon.kind,
      COMBAT_ERROR_CODES.INVALID_ATTACK_MODE,
      `Arma "${input.weapon.name}" não suporta o modo "${input.attackMode}".`,
    );
  }

  let isDualAttack = false;
  let secondaryMode: WeaponModeProfile | null = null;

  if (input.secondaryWeapon) {
    if (isDualWeaponPair(input.weapon, input.secondaryWeapon)) {
      secondaryMode = resolveActiveWeaponMode(input.secondaryWeapon, input.attackMode);
      if (!secondaryMode || secondaryMode.kind !== activeMode.kind) {
        return rejectZoneAttack(
          input,
          activeMode.kind,
          COMBAT_ERROR_CODES.INVALID_DUAL_PAIR,
          `A arma secundária "${input.secondaryWeapon.name}" não suporta o mesmo modo de ataque.`,
        );
      }
      isDualAttack = true;
    } else if (!(activeMode.kind === "melee" && isDaggerWeapon(input.secondaryWeapon))) {
      return rejectZoneAttack(
        input,
        activeMode.kind,
        COMBAT_ERROR_CODES.INVALID_DUAL_PAIR,
        `Armas "${input.weapon.name}" e "${input.secondaryWeapon.name}" não formam um par Dual válido.`,
      );
    }
  }

  // Validação de recarga ANTES de rolar dados (0 chamadas de RNG se descarregada)
  if (
    !canFireWeapon(
      {
        reloadRequired: Boolean(activeMode.reloadRequired),
        unloaded: Boolean(input.weaponUnloaded),
      },
      activeMode.kind,
    )
  ) {
    return rejectZoneAttack(
      input,
      activeMode.kind,
      COMBAT_ERROR_CODES.WEAPON_UNLOADED,
      `Arma "${input.weapon.name}" está descarregada e precisa ser recarregada antes de disparar.`,
    );
  }

  if (
    isDualAttack &&
    secondaryMode &&
    !canFireWeapon(
      {
        reloadRequired: Boolean(secondaryMode.reloadRequired),
        unloaded: Boolean(input.secondaryWeaponUnloaded),
      },
      secondaryMode.kind,
    )
  ) {
    return rejectZoneAttack(
      input,
      activeMode.kind,
      COMBAT_ERROR_CODES.WEAPON_UNLOADED,
      `Arma secundária "${input.secondaryWeapon!.name}" está descarregada e precisa ser recarregada.`,
    );
  }

  // Validação de alcance
  if (
    input.distance !== undefined &&
    (!Number.isFinite(input.distance) ||
      input.distance < activeMode.minRange ||
      input.distance > activeMode.maxRange)
  ) {
    return rejectZoneAttack(
      input,
      activeMode.kind,
      COMBAT_ERROR_CODES.OUT_OF_RANGE,
      `Zona alvo "${input.targetZoneId}" está fora do alcance da arma "${input.weapon.name}" (${activeMode.minRange}–${activeMode.maxRange}).`,
    );
  }

  // Validação de Linha de Visão
  const requiresLoS = activeMode.requiresLineOfSight ?? activeMode.kind !== "melee";
  if (requiresLoS && input.hasLineOfSight === false) {
    return rejectZoneAttack(
      input,
      activeMode.kind,
      COMBAT_ERROR_CODES.NO_LINE_OF_SIGHT,
      `Sem linha de visão para a zona "${input.targetZoneId}".`,
    );
  }

  const { dice: diceCount } = calculateAttackDice(
    input.weapon,
    input.secondaryWeapon,
    input.attackMode,
    input.diceBonus ?? 0,
  );

  const accuracy = activeMode.accuracy;
  const accuracyModifier = input.accuracyModifier ?? 0;

  const initialRolls: number[] = [];
  let initialHits = 0;
  let initialMisses = 0;

  for (let i = 0; i < diceCount; i++) {
    let raw = rollSingleDie(6, input.rng);
    if (activeMode.rerollOnes === true && raw === 1) {
      raw = rollSingleDie(6, input.rng);
    }
    initialRolls.push(raw);
    if (raw + accuracyModifier >= accuracy) {
      initialHits++;
    } else {
      initialMisses++;
    }
  }

  // Reroll de munição (Plenty of Arrows / Plenty of Bolts) ocorre ANTES do Friendly Fire!
  const ammoRerollRolls: number[] = [];
  let ammoRerollUsed = false;
  let rerollHits = 0;

  if (input.ammoRerollAvailable === true && initialMisses > 0) {
    ammoRerollUsed = true;
    for (let i = 0; i < initialMisses; i++) {
      const raw = rollSingleDie(6, input.rng);
      ammoRerollRolls.push(raw);
      if (raw + accuracyModifier >= accuracy) {
        rerollHits++;
      }
    }
  }

  const totalHits = initialHits + rerollHits;
  const totalMisses = diceCount - totalHits;
  const effectiveDamage = activeMode.damage + (input.damageBonus ?? 0);

  // Alocação de acertos em zumbis
  const hitsApplied: HitAllocation[] = [];
  const killedEnemyIds: string[] = [];
  let xpGained = 0;

  let remainingEnemies: CombatZoneEnemy[];
  if (activeMode.kind === "melee") {
    // Em Melee, o jogador escolhe a ordem dos alvos livremente
    const preferredOrder = input.preferredTargetIds ?? [];
    const byId = new Map(input.enemiesInZone.map((enemy) => [enemy.id, enemy]));
    const ordered: CombatZoneEnemy[] = [];
    const seen = new Set<string>();
    for (const id of preferredOrder) {
      const found = byId.get(id);
      if (found && !seen.has(id)) {
        ordered.push(found);
        seen.add(id);
      }
    }
    for (const enemy of input.enemiesInZone) {
      if (!seen.has(enemy.id)) {
        ordered.push(enemy);
        seen.add(enemy.id);
      }
    }
    remainingEnemies = ordered;
  } else {
    // Em Ranged e Magic, segue estritamente a ordem de prioridade oficial
    remainingEnemies = [
      ...sortEnemiesByTargetingPriority(
        input.enemiesInZone,
        input.fattyAbominationTieBreak ?? "fatty",
      ),
    ];
  }

  for (let hitIndex = 0; hitIndex < totalHits; hitIndex++) {
    if (remainingEnemies.length === 0) {
      break;
    }

    // Em Melee (p. 33), o jogador divide os acertos livremente entre os alvos possíveis:
    // escolhe o primeiro inimigo na ordem preferida que possa ser eliminado pelo dano efetivo,
    // evitando travar acertos em um Fatty/Abomination invulnerável enquanto houver alvos matáveis na zona.
    // Em Ranged/Magic (p. 34), segue estritamente a ordem de prioridade (índice 0 bloqueia os demais).
    let targetIndex = 0;
    if (activeMode.kind === "melee") {
      const killableIndex = remainingEnemies.findIndex((enemy) => {
        const minDmg = enemy.minDamageToKill ?? DEFAULT_MIN_DAMAGE_BY_CATEGORY[enemy.category];
        return effectiveDamage >= minDmg;
      });
      if (killableIndex !== -1) {
        targetIndex = killableIndex;
      }
    }

    const target = remainingEnemies[targetIndex];
    const minDamage = target.minDamageToKill ?? DEFAULT_MIN_DAMAGE_BY_CATEGORY[target.category];
    const rewardXp = target.rewardXp ?? DEFAULT_XP_BY_CATEGORY[target.category];

    if (effectiveDamage >= minDamage) {
      hitsApplied.push({
        enemyId: target.id,
        category: target.category,
        damageDealt: effectiveDamage,
        killed: true,
        wasted: false,
        rewardXp,
      });
      killedEnemyIds.push(target.id);
      xpGained += rewardXp;
      remainingEnemies.splice(targetIndex, 1);
    } else {
      // Dano insuficiente não acumula; o acerto é desperdiçado no alvo de maior prioridade
      hitsApplied.push({
        enemyId: target.id,
        category: target.category,
        damageDealt: 0,
        killed: false,
        wasted: true,
        rewardXp: 0,
      });
    }
  }

  // Friendly Fire (somente Ranged e Magic; um sobrevivente nunca acerta a si mesmo)
  const friendlyFire: FriendlyFireAllocation[] = [];
  if (activeMode.kind !== "melee" && totalMisses > 0) {
    const eligibleSurvivors = (input.survivorsInZone ?? []).filter(
      (survivor) => survivor.id !== input.attackerId,
    );

    if (eligibleSurvivors.length > 0) {
      const survivorMap = new Map<string, CombatZoneSurvivor>(
        eligibleSurvivors.map((survivor) => [survivor.id, survivor]),
      );

      const requestedOrder = (input.friendlyFireTargetOrder ?? []).filter((id) =>
        survivorMap.has(id),
      );
      const allocationOrder =
        requestedOrder.length > 0
          ? requestedOrder
          : eligibleSurvivors.map((survivor) => survivor.id);

      const hitCountBySurvivor = new Map<string, number>();
      const orderedSurvivorIds: string[] = [];

      for (let i = 0; i < totalMisses; i++) {
        const targetSurvivorId = allocationOrder[i % allocationOrder.length];
        if (!hitCountBySurvivor.has(targetSurvivorId)) {
          orderedSurvivorIds.push(targetSurvivorId);
        }
        hitCountBySurvivor.set(
          targetSurvivorId,
          (hitCountBySurvivor.get(targetSurvivorId) ?? 0) + 1,
        );
      }

      for (const survivorId of orderedSurvivorIds) {
        const hits = hitCountBySurvivor.get(survivorId) ?? 0;
        const survivor = survivorMap.get(survivorId)!;
        const armorSave =
          input.resolveFriendlyFireArmorSaves === true
            ? resolveArmorSave({
                wounds: hits,
                armorTarget: survivor.armorTarget,
                shieldTarget: survivor.shieldTarget,
                hasShield: survivor.hasShield,
                mode: survivor.armorSaveMode,
                ironHideBonus: survivor.ironHideBonus,
                rng: input.rng,
              })
            : undefined;

        friendlyFire.push({
          survivorId,
          hits,
          wounds: hits,
          weaponDamagePerHit: effectiveDamage,
          ...(armorSave ? { armorSave } : {}),
        });
      }
    }
  }

  const unloadedWeaponIds: string[] = [];
  if (activeMode.reloadRequired === true) {
    unloadedWeaponIds.push(input.weapon.instanceId ?? input.weapon.id);
  }
  if (isDualAttack && secondaryMode?.reloadRequired === true && input.secondaryWeapon) {
    unloadedWeaponIds.push(input.secondaryWeapon.instanceId ?? input.secondaryWeapon.id);
  }

  const noiseGenerated = Boolean(activeMode.noisy);

  return {
    ok: true,
    targetZoneId: input.targetZoneId,
    attackKind: activeMode.kind,
    isDualAttack,
    diceRolled: diceCount,
    initialRolls,
    ammoRerollUsed,
    ammoRerollRolls,
    totalHits,
    totalMisses,
    hitsApplied,
    killedEnemyIds,
    survivingEnemyIds: remainingEnemies.map((enemy) => enemy.id),
    xpGained,
    friendlyFire,
    unloaded: unloadedWeaponIds.length > 0,
    unloadedWeaponIds,
    noiseGenerated,
  };
}
