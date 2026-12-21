export type RandomSource = () => number;

export interface DiceRollOptions {
  readonly sides?: number;
  readonly accuracy?: number;
  readonly modifier?: number;
  readonly rerollOnes?: boolean;
}

export interface DiceRollResult {
  readonly rolls: readonly number[];
  readonly effectiveRolls: readonly number[];
  readonly hits: number;
  readonly accuracy: number;
  readonly sides: number;
  readonly callsMade: number;
}

/**
 * Gerador pseudoaleatório determinístico (Mulberry32) para reprodução exata em testes e replays.
 */
export function createSeededRandom(seed: number): RandomSource {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rollSingleDie(sides: number, random: RandomSource): number {
  const sample = random();
  const clamped = Number.isFinite(sample) ? Math.min(Math.max(sample, 0), 0.9999999999) : 0;
  return Math.floor(clamped * sides) + 1;
}

export function rollDice(
  count: number,
  random: RandomSource,
  options: DiceRollOptions = {},
): DiceRollResult {
  const sides = options.sides ?? 6;
  const accuracy = options.accuracy ?? 4;
  const modifier = options.modifier ?? 0;

  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`Quantidade de dados inválida: ${count}`);
  }
  if (!Number.isInteger(sides) || sides < 2) {
    throw new Error(`Número de faces do dado inválido: ${sides}`);
  }

  const rolls: number[] = [];
  const effectiveRolls: number[] = [];
  let callsMade = 0;
  let hits = 0;

  for (let i = 0; i < count; i++) {
    let raw = rollSingleDie(sides, random);
    callsMade++;
    if (options.rerollOnes === true && raw === 1) {
      raw = rollSingleDie(sides, random);
      callsMade++;
    }
    const effective = raw + modifier;
    rolls.push(raw);
    effectiveRolls.push(effective);
    if (effective >= accuracy) {
      hits++;
    }
  }

  return {
    rolls,
    effectiveRolls,
    hits,
    accuracy,
    sides,
    callsMade,
  };
}
