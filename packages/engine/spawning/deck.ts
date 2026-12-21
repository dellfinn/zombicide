/* oxlint-disable max-lines -- catálogo estático oficial das 54 cartas do Zombie Deck (Z01–Z54) */
import type { RandomSource } from "../random/index.ts";
import type { EnemyTypeId } from "./types.ts";

export type DangerLevel = "blue" | "yellow" | "orange" | "red";

export type ZombieCardCategory = "standard" | "extra_activation" | "necromancer" | "double_spawn";

export type ZombieCardLevelEffect =
  | { readonly kind: "none" }
  | {
      readonly kind: "spawn";
      readonly enemyTypeId: EnemyTypeId;
      readonly count: number;
    }
  | {
      readonly kind: "extra_activation";
      readonly enemyTypeId: EnemyTypeId;
    }
  | {
      readonly kind: "necromancer";
      readonly necromancerTypeId?: string;
    }
  | { readonly kind: "double_spawn" };

export interface ZombieSpawnCard {
  readonly id: string;
  readonly number: number;
  readonly category: ZombieCardCategory;
  readonly labelPt: string;
  readonly labelEn: string;
  readonly levels: Readonly<Record<DangerLevel, ZombieCardLevelEffect>>;
}

export interface ZombieDeckState {
  readonly drawPile: readonly string[];
  readonly discardPile: readonly string[];
  readonly cardsById: Readonly<Record<string, ZombieSpawnCard>>;
}

export interface CreateZombieDeckOptions {
  readonly cards?: readonly ZombieSpawnCard[];
  readonly random?: RandomSource;
  readonly shuffle?: boolean;
}

export interface DrawZombieCardResult {
  readonly card: ZombieSpawnCard;
  readonly deck: ZombieDeckState;
  readonly reshuffled: boolean;
}

export interface ZombieDeckConservationResult {
  readonly valid: boolean;
  readonly totalCards: number;
  readonly violations: readonly string[];
}

/**
 * Estoque oficial da caixa base Zombicide: Black Plague (Manual p. 3):
 * 35 Walkers, 14 Fatties, 14 Runners, 1 Abomination, 1 Necromancer = 65 miniaturas.
 */
export const BLACK_PLAGUE_CORE_MINIATURES: Readonly<Record<EnemyTypeId, number>> = {
  walker: 35,
  fatty: 14,
  runner: 14,
  abomination: 1,
  necromancer: 1,
};

const NONE: ZombieCardLevelEffect = { kind: "none" };
const DOUBLE_SPAWN: ZombieCardLevelEffect = { kind: "double_spawn" };
const NECROMANCER: ZombieCardLevelEffect = { kind: "necromancer" };

function spawn(enemyTypeId: EnemyTypeId, count: number): ZombieCardLevelEffect {
  return { kind: "spawn", enemyTypeId, count };
}

function extraActivation(enemyTypeId: EnemyTypeId): ZombieCardLevelEffect {
  return { kind: "extra_activation", enemyTypeId };
}

function makeStandardCard(
  num: number,
  blue: ZombieCardLevelEffect,
  yellow: ZombieCardLevelEffect,
  orange: ZombieCardLevelEffect,
  red: ZombieCardLevelEffect,
): ZombieSpawnCard {
  const id = `Z${String(num).padStart(2, "0")}`;
  return {
    id,
    number: num,
    category: "standard",
    labelPt: "Invasão normal",
    labelEn: "Standard Zombies Invasion",
    levels: { blue, yellow, orange, red },
  };
}

function makeExtraActivationCard(num: number, enemyTypeId: EnemyTypeId): ZombieSpawnCard {
  const id = `Z${String(num).padStart(2, "0")}`;
  const effect = extraActivation(enemyTypeId);
  return {
    id,
    number: num,
    category: "extra_activation",
    labelPt: "Ativação extra",
    labelEn: "Extra Activation",
    // Manual Black Plague p. 26: Extra Activation cards have NO effect at Blue Danger Level!
    levels: {
      blue: NONE,
      yellow: effect,
      orange: effect,
      red: effect,
    },
  };
}

function makeNecromancerCard(num: number): ZombieSpawnCard {
  const id = `Z${String(num).padStart(2, "0")}`;
  return {
    id,
    number: num,
    category: "necromancer",
    labelPt: "Necromante",
    labelEn: "Necromancer",
    levels: {
      blue: NECROMANCER,
      yellow: NECROMANCER,
      orange: NECROMANCER,
      red: NECROMANCER,
    },
  };
}

function makeDoubleSpawnCard(num: number): ZombieSpawnCard {
  const id = `Z${String(num).padStart(2, "0")}`;
  return {
    id,
    number: num,
    category: "double_spawn",
    labelPt: "Entrada em dobro",
    labelEn: "Double Spawn",
    levels: {
      blue: DOUBLE_SPAWN,
      yellow: DOUBLE_SPAWN,
      orange: DOUBLE_SPAWN,
      red: DOUBLE_SPAWN,
    },
  };
}

/**
 * Baralho oficial de 54 cartas de Zumbi de Zombicide: Black Plague (Z01–Z54):
 * - Z01–Z36: 36 cartas de Invasão normal (Standard Zombies Invasion)
 * - Z37–Z40: 4 cartas de Ativação extra (Extra Activation — sem efeito no nível Blue)
 * - Z41–Z46: 6 cartas de Necromante (Necromancer)
 * - Z47–Z54: 8 cartas de Entrada em dobro (Double Spawn)
 */
export const BLACK_PLAGUE_ZOMBIE_DECK: readonly ZombieSpawnCard[] = [
  // Z01–Z36: Standard Zombies Invasion
  makeStandardCard(1, NONE, spawn("runner", 2), spawn("walker", 5), spawn("fatty", 2)),
  makeStandardCard(2, NONE, spawn("fatty", 2), spawn("walker", 5), spawn("walker", 5)),
  makeStandardCard(3, NONE, spawn("walker", 4), spawn("runner", 3), spawn("runner", 2)),
  makeStandardCard(4, spawn("walker", 1), spawn("runner", 1), spawn("fatty", 3), spawn("fatty", 3)),
  makeStandardCard(
    5,
    spawn("walker", 1),
    spawn("fatty", 1),
    spawn("walker", 4),
    spawn("walker", 5),
  ),
  makeStandardCard(
    6,
    spawn("walker", 1),
    spawn("walker", 2),
    spawn("runner", 1),
    spawn("runner", 3),
  ),
  makeStandardCard(7, spawn("walker", 2), spawn("runner", 1), spawn("fatty", 1), spawn("fatty", 3)),
  makeStandardCard(
    8,
    spawn("walker", 3),
    spawn("fatty", 1),
    spawn("walker", 4),
    spawn("walker", 6),
  ),
  makeStandardCard(
    9,
    spawn("fatty", 1),
    spawn("walker", 2),
    spawn("runner", 2),
    spawn("runner", 3),
  ),
  makeStandardCard(
    10,
    spawn("fatty", 1),
    spawn("walker", 2),
    spawn("fatty", 2),
    spawn("walker", 5),
  ),
  makeStandardCard(
    11,
    spawn("runner", 1),
    spawn("walker", 3),
    spawn("walker", 3),
    spawn("walker", 6),
  ),
  makeStandardCard(
    12,
    spawn("runner", 1),
    spawn("walker", 3),
    spawn("walker", 3),
    spawn("walker", 5),
  ),
  makeStandardCard(
    13,
    spawn("abomination", 1),
    spawn("runner", 1),
    spawn("walker", 5),
    spawn("fatty", 2),
  ),
  makeStandardCard(
    14,
    spawn("walker", 2),
    spawn("abomination", 1),
    spawn("fatty", 1),
    spawn("runner", 3),
  ),
  makeStandardCard(
    15,
    spawn("walker", 2),
    spawn("fatty", 1),
    spawn("abomination", 1),
    spawn("walker", 6),
  ),
  makeStandardCard(
    16,
    spawn("walker", 1),
    spawn("walker", 3),
    spawn("runner", 2),
    spawn("abomination", 1),
  ),
  makeStandardCard(
    17,
    spawn("walker", 1),
    spawn("runner", 2),
    spawn("fatty", 3),
    spawn("walker", 6),
  ),
  makeStandardCard(
    18,
    spawn("runner", 1),
    spawn("fatty", 1),
    spawn("walker", 4),
    spawn("walker", 5),
  ),
  makeStandardCard(
    19,
    spawn("walker", 1),
    spawn("walker", 4),
    spawn("runner", 2),
    spawn("fatty", 3),
  ),
  makeStandardCard(
    20,
    spawn("fatty", 1),
    spawn("runner", 1),
    spawn("walker", 6),
    spawn("runner", 2),
  ),
  makeStandardCard(
    21,
    spawn("walker", 1),
    spawn("fatty", 2),
    spawn("runner", 2),
    spawn("walker", 8),
  ),
  makeStandardCard(
    22,
    spawn("fatty", 1),
    spawn("walker", 2),
    spawn("fatty", 2),
    spawn("walker", 7),
  ),
  makeStandardCard(
    23,
    spawn("runner", 1),
    spawn("walker", 4),
    spawn("walker", 4),
    spawn("fatty", 3),
  ),
  makeStandardCard(
    24,
    spawn("fatty", 1),
    spawn("walker", 3),
    spawn("walker", 5),
    spawn("runner", 3),
  ),
  makeStandardCard(
    25,
    spawn("abomination", 1),
    spawn("runner", 1),
    spawn("walker", 5),
    spawn("fatty", 2),
  ),
  makeStandardCard(
    26,
    spawn("walker", 2),
    spawn("abomination", 1),
    spawn("fatty", 1),
    spawn("runner", 3),
  ),
  makeStandardCard(
    27,
    spawn("walker", 2),
    spawn("fatty", 1),
    spawn("abomination", 1),
    spawn("walker", 6),
  ),
  makeStandardCard(
    28,
    spawn("walker", 1),
    spawn("walker", 3),
    spawn("runner", 2),
    spawn("abomination", 1),
  ),
  makeStandardCard(
    29,
    spawn("walker", 1),
    spawn("runner", 2),
    spawn("fatty", 3),
    spawn("walker", 6),
  ),
  makeStandardCard(
    30,
    spawn("runner", 1),
    spawn("fatty", 1),
    spawn("walker", 4),
    spawn("walker", 5),
  ),
  makeStandardCard(
    31,
    spawn("walker", 1),
    spawn("walker", 4),
    spawn("runner", 2),
    spawn("fatty", 3),
  ),
  makeStandardCard(
    32,
    spawn("fatty", 1),
    spawn("runner", 1),
    spawn("walker", 6),
    spawn("runner", 2),
  ),
  makeStandardCard(
    33,
    spawn("walker", 1),
    spawn("fatty", 2),
    spawn("runner", 2),
    spawn("walker", 8),
  ),
  makeStandardCard(
    34,
    spawn("fatty", 1),
    spawn("walker", 2),
    spawn("fatty", 2),
    spawn("walker", 7),
  ),
  makeStandardCard(
    35,
    spawn("runner", 1),
    spawn("walker", 4),
    spawn("walker", 4),
    spawn("fatty", 3),
  ),
  makeStandardCard(
    36,
    spawn("fatty", 1),
    spawn("walker", 3),
    spawn("walker", 5),
    spawn("runner", 3),
  ),

  // Z37–Z40: Extra Activation (4 cartas — sem efeito no nível Blue)
  makeExtraActivationCard(37, "walker"),
  makeExtraActivationCard(38, "walker"),
  makeExtraActivationCard(39, "fatty"),
  makeExtraActivationCard(40, "runner"),

  // Z41–Z46: Necromancer (6 cartas)
  makeNecromancerCard(41),
  makeNecromancerCard(42),
  makeNecromancerCard(43),
  makeNecromancerCard(44),
  makeNecromancerCard(45),
  makeNecromancerCard(46),

  // Z47–Z54: Double Spawn (8 cartas)
  makeDoubleSpawnCard(47),
  makeDoubleSpawnCard(48),
  makeDoubleSpawnCard(49),
  makeDoubleSpawnCard(50),
  makeDoubleSpawnCard(51),
  makeDoubleSpawnCard(52),
  makeDoubleSpawnCard(53),
  makeDoubleSpawnCard(54),
];

function shuffleIds(ids: readonly string[], random?: RandomSource): readonly string[] {
  const arr = [...ids];
  if (!random) return arr;
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function createZombieDeckState(options: CreateZombieDeckOptions = {}): ZombieDeckState {
  const cards = options.cards ?? BLACK_PLAGUE_ZOMBIE_DECK;
  const cardsById: Record<string, ZombieSpawnCard> = {};
  const ids: string[] = [];
  for (const card of cards) {
    cardsById[card.id] = card;
    ids.push(card.id);
  }

  const shouldShuffle = options.shuffle ?? Boolean(options.random);
  const drawPile = shouldShuffle ? shuffleIds(ids, options.random) : ids;

  return {
    drawPile,
    discardPile: [],
    cardsById,
  };
}

/**
 * Compra 1 carta do topo da pilha de compras do Zombie Deck.
 * Quando `drawPile` esvazia, reembaralha automaticamente `discardPile` preservando as 54 cartas.
 */
export function drawZombieCard(deck: ZombieDeckState, random?: RandomSource): DrawZombieCardResult {
  let drawPile = deck.drawPile;
  let discardPile = deck.discardPile;
  let reshuffled = false;

  if (drawPile.length === 0) {
    if (discardPile.length === 0) {
      throw new Error("Zombie Deck vazio: não há cartas na pilha de compras nem no descarte.");
    }
    drawPile = shuffleIds(discardPile, random);
    discardPile = [];
    reshuffled = true;
  }

  const [cardId, ...restDraw] = drawPile;
  if (!Object.hasOwn(deck.cardsById, cardId)) {
    throw new Error(`Carta de Zumbi desconhecida no baralho: "${cardId}".`);
  }
  const card = deck.cardsById[cardId];

  return {
    card,
    deck: {
      ...deck,
      drawPile: restDraw,
      discardPile: [...discardPile, cardId],
    },
    reshuffled,
  };
}

export function checkZombieDeckConservation(
  deck: ZombieDeckState,
  expectedCount = 54,
): ZombieDeckConservationResult {
  const violations: string[] = [];
  const allIds = [...deck.drawPile, ...deck.discardPile];
  const seen = new Set<string>();

  for (const id of allIds) {
    if (seen.has(id)) {
      violations.push(`Carta duplicada no baralho: "${id}".`);
    }
    seen.add(id);
    if (!Object.hasOwn(deck.cardsById, id)) {
      violations.push(`Carta "${id}" ausente em cardsById.`);
    }
  }

  if (allIds.length !== expectedCount) {
    violations.push(`Conservação violada: total=${allIds.length} !== esperado=${expectedCount}.`);
  }

  return {
    valid: violations.length === 0,
    totalCards: allIds.length,
    violations,
  };
}
