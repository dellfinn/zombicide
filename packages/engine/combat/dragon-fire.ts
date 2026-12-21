/* oxlint-disable max-lines-per-function -- mecânica completa de Dragon Bile e Dragon Fire (manual p. 35) */
import type { ZoneId } from "../navigation/types.ts";
import { COMBAT_ERROR_CODES } from "./errors.ts";
import type {
  DragonBileToken,
  PlaceDragonBileOptions,
  PlaceDragonBileResult,
  ResolveDragonFireInput,
  ResolveDragonFireResult,
  ZombieCategory,
} from "./types.ts";

const DEFAULT_XP_BY_CATEGORY: Readonly<Record<ZombieCategory, number>> = {
  walker: 1,
  fatty: 1,
  runner: 1,
  necromancer: 1,
  abomination: 5,
};

/**
 * Coloca um token de Dragon Bile em `targetZoneId` (alcance 0–1 + LoS).
 * Respeita o limite máximo de 4 tokens no tabuleiro: ao colocar o 5º, move o token
 * mais antigo (ou o escolhido via `options.replaceTokenId`) para a nova zona.
 * Não gera ruído.
 */
export function placeDragonBileToken(
  tokens: readonly DragonBileToken[],
  targetZoneId: ZoneId,
  maxTokens = 4,
  options: PlaceDragonBileOptions = {},
): PlaceDragonBileResult {
  if (options.hasDragonBileInHand === false) {
    return {
      ok: false,
      tokens,
      noiseGenerated: false,
      actionCost: 0,
      errorCode: COMBAT_ERROR_CODES.DRAGON_BILE_REQUIRED,
      errorMessage: "Carta Dragon Bile deve estar equipada em Mão.",
    };
  }

  if (
    options.distance !== undefined &&
    (!Number.isFinite(options.distance) || options.distance < 0 || options.distance > 1)
  ) {
    return {
      ok: false,
      tokens,
      noiseGenerated: false,
      actionCost: 0,
      errorCode: COMBAT_ERROR_CODES.OUT_OF_RANGE,
      errorMessage: `Dragon Bile exige alcance 0–1 (distância informada: ${options.distance}).`,
    };
  }

  if (options.hasLineOfSight === false) {
    return {
      ok: false,
      tokens,
      noiseGenerated: false,
      actionCost: 0,
      errorCode: COMBAT_ERROR_CODES.NO_LINE_OF_SIGHT,
      errorMessage: `Sem linha de visão para a zona "${targetZoneId}".`,
    };
  }

  const effectiveMax = Math.max(1, Math.floor(maxTokens));
  const nextOrder = tokens.reduce((max, token) => Math.max(max, token.placedOrder), 0) + 1;

  if (tokens.length >= effectiveMax) {
    let tokenToMove: DragonBileToken | undefined;
    if (options.replaceTokenId !== undefined) {
      tokenToMove = tokens.find((token) => token.id === options.replaceTokenId);
    }
    tokenToMove ??= tokens.reduce((oldest, current) =>
      current.placedOrder < oldest.placedOrder ? current : oldest,
    );

    const movedToken: DragonBileToken = {
      id: tokenToMove.id,
      zoneId: targetZoneId,
      placedOrder: nextOrder,
    };

    const nextTokens = [...tokens.filter((token) => token.id !== tokenToMove.id), movedToken];

    return {
      ok: true,
      tokens: nextTokens,
      placedToken: movedToken,
      movedFromZoneId: tokenToMove.zoneId,
      noiseGenerated: false,
      actionCost: 1,
      discardedCard: "dragon-bile",
    };
  }

  const placedToken: DragonBileToken = {
    id: `dragon-bile-${nextOrder}`,
    zoneId: targetZoneId,
    placedOrder: nextOrder,
  };

  return {
    ok: true,
    tokens: [...tokens, placedToken],
    placedToken,
    noiseGenerated: false,
    actionCost: 1,
    discardedCard: "dragon-bile",
  };
}

/**
 * Resolve a ignição de Dragon Fire com Tocha (p. 35):
 * - Exige token de Dragon Bile na zona alvo (alcance 0–1 + LoS).
 * - Remove o token de Dragon Bile.
 * - Elimina TODOS os zumbis (incluindo Abominação e Necromante) e TODOS os sobreviventes
 *   na zona, ignorando armadura/escudo.
 * - Não gera ruído (`noiseGenerated: false`).
 * - Atribui todo o XP dos zumbis mortos ao `throwerSurvivorId` (sobreviventes mortos não dão XP).
 */
export function resolveDragonFireIgnition(input: ResolveDragonFireInput): ResolveDragonFireResult {
  if (input.hasTorchInHand === false) {
    return {
      ok: false,
      targetZoneId: input.targetZoneId,
      remainingTokens: input.dragonBileTokens,
      killedZombieIds: [],
      killedSurvivorIds: [],
      ignoresArmor: true,
      noiseGenerated: false,
      xpAwardedToSurvivorId: input.throwerSurvivorId,
      xpGained: 0,
      actionCost: 0,
      errorCode: COMBAT_ERROR_CODES.TORCH_REQUIRED,
      errorMessage: "Carta Torch deve estar equipada em Mão para ignição.",
    };
  }

  if (
    input.distance !== undefined &&
    (!Number.isFinite(input.distance) || input.distance < 0 || input.distance > 1)
  ) {
    return {
      ok: false,
      targetZoneId: input.targetZoneId,
      remainingTokens: input.dragonBileTokens,
      killedZombieIds: [],
      killedSurvivorIds: [],
      ignoresArmor: true,
      noiseGenerated: false,
      xpAwardedToSurvivorId: input.throwerSurvivorId,
      xpGained: 0,
      actionCost: 0,
      errorCode: COMBAT_ERROR_CODES.OUT_OF_RANGE,
      errorMessage: `Ignição de Dragon Fire exige alcance 0–1 (distância informada: ${input.distance}).`,
    };
  }

  if (input.hasLineOfSight === false) {
    return {
      ok: false,
      targetZoneId: input.targetZoneId,
      remainingTokens: input.dragonBileTokens,
      killedZombieIds: [],
      killedSurvivorIds: [],
      ignoresArmor: true,
      noiseGenerated: false,
      xpAwardedToSurvivorId: input.throwerSurvivorId,
      xpGained: 0,
      actionCost: 0,
      errorCode: COMBAT_ERROR_CODES.NO_LINE_OF_SIGHT,
      errorMessage: `Sem linha de visão para a zona "${input.targetZoneId}".`,
    };
  }

  const tokenIndex = input.dragonBileTokens.findIndex(
    (token) => token.zoneId === input.targetZoneId,
  );
  if (tokenIndex === -1) {
    return {
      ok: false,
      targetZoneId: input.targetZoneId,
      remainingTokens: input.dragonBileTokens,
      killedZombieIds: [],
      killedSurvivorIds: [],
      ignoresArmor: true,
      noiseGenerated: false,
      xpAwardedToSurvivorId: input.throwerSurvivorId,
      xpGained: 0,
      actionCost: 0,
      errorCode: COMBAT_ERROR_CODES.NO_DRAGON_BILE_TOKEN,
      errorMessage: `Nenhum token de Dragon Bile presente na zona "${input.targetZoneId}".`,
    };
  }

  const removedToken = input.dragonBileTokens[tokenIndex];
  const remainingTokens = [
    ...input.dragonBileTokens.slice(0, tokenIndex),
    ...input.dragonBileTokens.slice(tokenIndex + 1),
  ];

  const killedZombieIds = input.zombiesInZone.map((zombie) => zombie.id);
  const killedSurvivorIds = input.survivorsInZone.map((survivor) => survivor.id);
  const xpGained = input.zombiesInZone.reduce(
    (sum, zombie) => sum + (zombie.rewardXp ?? DEFAULT_XP_BY_CATEGORY[zombie.category]),
    0,
  );

  return {
    ok: true,
    targetZoneId: input.targetZoneId,
    remainingTokens,
    removedTokenId: removedToken.id,
    killedZombieIds,
    killedSurvivorIds,
    ignoresArmor: true,
    noiseGenerated: false,
    xpAwardedToSurvivorId: input.throwerSurvivorId,
    xpGained,
    actionCost: 1,
    discardedCard: "torch",
  };
}
