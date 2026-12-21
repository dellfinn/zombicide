import { rollSingleDie } from "../random/index.ts";
import type {
  EffectiveArmorSaveMode,
  ResolveArmorSaveInput,
  ResolveArmorSaveResult,
} from "./types.ts";

/**
 * Resolve testes de Armadura e Escudo segundo o manual Zombicide: Black Plague (p. 23).
 *
 * Regras críticas:
 * - Escolha mutuamente exclusiva entre:
 *   - 'armor_with_shield_reroll': rola no valor da Armadura (ex.: 5+ Couro, 4+ Cota de Malha, 3+ Placas)
 *     e rerola todos os dados falhos juntos 1 vez pelo Escudo.
 *   - 'shield_only': rola no valor do Escudo (4+) SEM reroll.
 * - NUNCA combina o 4+ do Escudo com reroll do Escudo.
 * - Todos os ferimentos recebidos simultaneamente são rolados juntos.
 * - Ataques com `ignoresArmor: true` (Abominação e Dragon Fire) ignoram Armadura e Escudo sem consumir RNG.
 */
// oxlint-disable-next-line max-lines-per-function -- resolução determinística completa de Armadura e Escudo (manual p. 23)
export function resolveArmorSave(input: ResolveArmorSaveInput): ResolveArmorSaveResult {
  const wounds = Math.max(0, Math.floor(input.wounds));
  if (wounds === 0) {
    return {
      woundsIncoming: 0,
      woundsPrevented: 0,
      woundsTaken: 0,
      armorIgnored: Boolean(input.ignoresArmor),
      modeUsed: "none",
      targetUsed: null,
      initialRolls: [],
      rerollRolls: [],
      rerolled: false,
      diceCallsMade: 0,
    };
  }

  if (input.ignoresArmor === true) {
    return {
      woundsIncoming: wounds,
      woundsPrevented: 0,
      woundsTaken: wounds,
      armorIgnored: true,
      modeUsed: "none",
      targetUsed: null,
      initialRolls: [],
      rerollRolls: [],
      rerolled: false,
      diceCallsMade: 0,
    };
  }

  const hasArmor =
    input.armorTarget !== undefined &&
    input.armorTarget !== null &&
    Number.isFinite(input.armorTarget);
  const hasShield = Boolean(input.hasShield);
  const effectiveShieldTarget = hasShield ? (input.shieldTarget ?? 4) : null;
  const ironHideBonus = input.ironHideBonus ?? 0;

  let modeUsed: EffectiveArmorSaveMode = "none";
  let targetUsed: number | null = null;
  let allowReroll = false;

  if (hasArmor && hasShield) {
    const requestedMode = input.mode ?? "armor_with_shield_reroll";
    if (requestedMode === "shield_only") {
      modeUsed = "shield_only";
      targetUsed = effectiveShieldTarget;
      allowReroll = false;
    } else {
      modeUsed = "armor_with_shield_reroll";
      targetUsed = input.armorTarget!;
      allowReroll = true;
    }
  } else if (hasArmor) {
    modeUsed = "armor_only";
    targetUsed = input.armorTarget!;
    allowReroll = false;
  } else if (hasShield) {
    modeUsed = "shield_only";
    targetUsed = effectiveShieldTarget;
    allowReroll = false;
  }

  if (targetUsed === null) {
    return {
      woundsIncoming: wounds,
      woundsPrevented: 0,
      woundsTaken: wounds,
      armorIgnored: false,
      modeUsed: "none",
      targetUsed: null,
      initialRolls: [],
      rerollRolls: [],
      rerolled: false,
      diceCallsMade: 0,
    };
  }

  const initialRolls: number[] = [];
  let diceCallsMade = 0;
  let successes = 0;
  let failedCount = 0;

  for (let i = 0; i < wounds; i++) {
    const raw = rollSingleDie(6, input.rng);
    diceCallsMade++;
    initialRolls.push(raw);
    if (raw + ironHideBonus >= targetUsed) {
      successes++;
    } else {
      failedCount++;
    }
  }

  const rerollRolls: number[] = [];
  let rerolled = false;

  if (allowReroll && failedCount > 0) {
    rerolled = true;
    for (let i = 0; i < failedCount; i++) {
      const raw = rollSingleDie(6, input.rng);
      diceCallsMade++;
      rerollRolls.push(raw);
      if (raw + ironHideBonus >= targetUsed) {
        successes++;
      }
    }
  }

  const woundsPrevented = Math.min(wounds, successes);
  const woundsTaken = wounds - woundsPrevented;

  return {
    woundsIncoming: wounds,
    woundsPrevented,
    woundsTaken,
    armorIgnored: false,
    modeUsed,
    targetUsed,
    initialRolls,
    rerollRolls,
    rerolled,
    diceCallsMade,
  };
}
