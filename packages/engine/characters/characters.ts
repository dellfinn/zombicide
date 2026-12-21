import type {
  CharacterDefinition,
  CharacterState,
  DangerLevel,
  PressureState,
  SkillDefinition,
  SkillTrigger,
} from "./types.ts";

export const DANGER_THRESHOLDS: Readonly<Record<DangerLevel, number>> = {
  blue: 0,
  yellow: 7,
  orange: 19,
  red: 43,
};

const DANGER_ORDER: readonly DangerLevel[] = ["blue", "yellow", "orange", "red"];

export function computeDangerLevel(xp: number): DangerLevel {
  if (xp >= DANGER_THRESHOLDS.red) return "red";
  if (xp >= DANGER_THRESHOLDS.orange) return "orange";
  if (xp >= DANGER_THRESHOLDS.yellow) return "yellow";
  return "blue";
}

export function isDangerAtLeast(current: DangerLevel, required: DangerLevel): boolean {
  return DANGER_ORDER.indexOf(current) >= DANGER_ORDER.indexOf(required);
}

export function getUnlockedSkills(
  definition: CharacterDefinition,
  dangerLevel: DangerLevel,
): readonly SkillDefinition[] {
  const result = definition.skills.filter((skill) => isDangerAtLeast(dangerLevel, skill.unlockAt));
  Array.prototype.sort.call(
    result,
    (a: SkillDefinition, b: SkillDefinition) =>
      (a.priority ?? 0) - (b.priority ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  return result;
}

export function createCharacterState(
  definition: CharacterDefinition,
  input: {
    readonly controllerId: string;
    readonly zoneId: string;
    readonly xp?: number;
    readonly pressureLevel?: number;
  },
): CharacterState {
  const xp = Math.max(0, input.xp ?? 0);
  const dangerLevel = computeDangerLevel(xp);
  const unlocked = getUnlockedSkills(definition, dangerLevel);
  const bonusActions = unlocked
    .filter((s) => s.trigger === "on_turn_start" && s.effect.kind === "bonus_actions")
    .reduce((sum, s) => sum + s.effect.value, 0);

  return {
    characterId: definition.id,
    controllerId: input.controllerId,
    zoneId: input.zoneId,
    health: definition.maxHealth,
    maxHealth: definition.maxHealth,
    xp,
    dangerLevel,
    actionsRemaining: definition.baseActionsPerTurn + bonusActions,
    unlockedSkillIds: unlocked.map((s) => s.id),
    conditions: [],
    pressureLevel: Math.max(0, input.pressureLevel ?? 0),
  };
}

export function awardCharacterXp(
  state: CharacterState,
  definition: CharacterDefinition,
  amount: number,
): CharacterState {
  if (!Number.isInteger(amount) || amount <= 0) return state;
  const nextXp = state.xp + amount;
  const nextDanger = computeDangerLevel(nextXp);
  const unlocked = getUnlockedSkills(definition, nextDanger);
  return {
    ...state,
    xp: nextXp,
    dangerLevel: nextDanger,
    unlockedSkillIds: unlocked.map((s) => s.id),
  };
}

export function getSkillsForTrigger(
  state: CharacterState,
  definition: CharacterDefinition,
  trigger: SkillTrigger,
): readonly SkillDefinition[] {
  const result = definition.skills.filter(
    (s) => s.trigger === trigger && state.unlockedSkillIds.includes(s.id),
  );
  Array.prototype.sort.call(
    result,
    (a: SkillDefinition, b: SkillDefinition) =>
      (a.priority ?? 0) - (b.priority ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  return result;
}

export function createPressureState(scenarioId: string): PressureState {
  return {
    level: 0,
    lightsLost: 0,
    scenarioId,
  };
}

/**
 * Aumenta a pressão da vila ao perder uma luz e reflete o valor na ficha dos personagens
 * sem alterar o cenário selecionado (C13).
 */
export function recordLightLost(
  pressure: PressureState,
  characters: Readonly<Record<string, CharacterState>>,
  lightsLostDelta = 1,
): {
  readonly pressure: PressureState;
  readonly characters: Readonly<Record<string, CharacterState>>;
} {
  if (!Number.isInteger(lightsLostDelta) || lightsLostDelta <= 0) {
    return { pressure, characters };
  }
  const nextPressure: PressureState = {
    ...pressure,
    lightsLost: pressure.lightsLost + lightsLostDelta,
    level: pressure.level + lightsLostDelta,
  };
  const nextCharacters: Record<string, CharacterState> = {};
  for (const [id, char] of Object.entries(characters)) {
    nextCharacters[id] = {
      ...char,
      pressureLevel: nextPressure.level,
    };
  }
  return {
    pressure: nextPressure,
    characters: nextCharacters,
  };
}
