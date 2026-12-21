/* oxlint-disable max-lines, max-lines-per-function -- ciclo de vida completo do Necromante (spawn, fuga, recompensa e escala 7+) */
import type { ZoneId } from "../navigation/types.ts";
import type { RandomSource } from "../random/index.ts";
import { drawZombieCard, type DangerLevel, type ZombieDeckState } from "./deck.ts";
import { returnSpawnedEnemyToReserve } from "./pool.ts";
import { resolveSpawn } from "./spawning.ts";
import type { EnemyTypeId, SpawnedEnemyRecord, SpawnState } from "./types.ts";

export type SpawnTokenKind = "standard" | "colored" | "necromancer";

export type SpawnTokenColor = "red" | "blue" | "green" | "brown" | "purple" | "grey" | "beige";

export interface BoardSpawnToken {
  readonly id: string;
  readonly zoneId: ZoneId;
  readonly kind: SpawnTokenKind;
  readonly color: SpawnTokenColor;
  readonly active: boolean;
  readonly clockwiseOrder: number;
  readonly ownerNecromancerId?: string;
}

export interface SpawnNecromancerParams {
  readonly spawnState: SpawnState;
  readonly deck: ZombieDeckState;
  readonly spawnTokens: readonly BoardSpawnToken[];
  readonly zoneId: ZoneId;
  readonly dangerLevel: DangerLevel;
  readonly random?: RandomSource;
  /** Habilita modo Necromancer Cabals (permite múltiplos Necromantes simultâneos se houver miniaturas na reserva). */
  readonly allowMultipleNecromancers?: boolean;
  readonly tokenColor?: SpawnTokenColor;
}

export interface SpawnNecromancerResult {
  readonly spawnState: SpawnState;
  readonly deck: ZombieDeckState;
  readonly spawnTokens: readonly BoardSpawnToken[];
  readonly spawnedNecromancer: SpawnedEnemyRecord | null;
  readonly createdToken: BoardSpawnToken | null;
  readonly immediateSpawnedEnemies: readonly SpawnedEnemyRecord[];
  readonly immediateDrawnCardId: string | null;
  readonly extraActivationNecromancers: boolean;
  readonly extraActivationTypes: readonly EnemyTypeId[];
}

export interface ResolveNecromancerEscapeParams {
  readonly spawnState: SpawnState;
  readonly spawnTokens: readonly BoardSpawnToken[];
  readonly necromancerId: string;
  readonly currentZoneId: ZoneId;
  readonly entrySpawnZoneId?: ZoneId;
  readonly survivorCount?: number;
  readonly reason?: "escape_spawn_zone" | "all_spawns_same_zone" | "cabal_dark_ritual";
}

export interface ResolveNecromancerEscapeResult {
  readonly escaped: boolean;
  readonly spawnState: SpawnState;
  readonly spawnTokens: readonly BoardSpawnToken[];
  readonly convertedTokenId: string | null;
  readonly totalSpawnTokens: number;
  readonly spawnTokenLimit: number;
  readonly defeatTriggered: boolean;
  readonly reason?: "escape_spawn_zone" | "all_spawns_same_zone" | "cabal_dark_ritual";
}

export interface ResolveNecromancerKillRewardResult {
  readonly ok: boolean;
  readonly spawnTokens: readonly BoardSpawnToken[];
  readonly removedTokenId: string | null;
  readonly convertedTokenId: string | null;
  readonly errorCode?: "TOKEN_NOT_FOUND" | "NO_TOKENS_TO_REMOVE";
}

/**
 * Regra oficial para 7+ Sobreviventes (Manual p. 37):
 * Adiciona +1 Spawn Token adicional para cada 2 sobreviventes acima de 6 (arredondado para cima).
 * - ≤ 6 sobreviventes: +0 (limite de derrota = 6)
 * - 7–8 sobreviventes: +1 (limite de derrota = 7)
 * - 9–10 sobreviventes: +2 (limite de derrota = 8)
 * - 11–12 sobreviventes: +3 (limite de derrota = 9)
 */
export function getAdditionalSpawnTokensForSurvivors(survivorCount: number): number {
  if (!Number.isFinite(survivorCount) || survivorCount <= 6) {
    return 0;
  }
  return Math.ceil((Math.floor(survivorCount) - 6) / 2);
}

export function getSpawnTokenDefeatLimit(survivorCount = 6): number {
  return 6 + getAdditionalSpawnTokensForSurvivors(survivorCount);
}

/**
 * Empilha Spawn Tokens adicionais nas Spawn Zones existentes para partidas com 7+ sobreviventes (p. 37).
 */
export function applySevenPlusSurvivorsScaling(
  spawnTokens: readonly BoardSpawnToken[],
  survivorCount: number,
  targetZoneIds?: readonly ZoneId[],
): readonly BoardSpawnToken[] {
  const extraCount = getAdditionalSpawnTokensForSurvivors(survivorCount);
  if (extraCount <= 0) return spawnTokens;

  const activeZones =
    targetZoneIds && targetZoneIds.length > 0
      ? targetZoneIds
      : spawnTokens.filter((t) => t.active).map((t) => t.zoneId);

  if (activeZones.length === 0) return spawnTokens;

  const maxOrder = spawnTokens.reduce((max, t) => Math.max(max, t.clockwiseOrder), -1);
  const nextTokens: BoardSpawnToken[] = [...spawnTokens];

  for (let i = 0; i < extraCount; i++) {
    const zoneId = activeZones[i % activeZones.length];
    const id = `spawn-extra-7p-${i + 1}`;
    if (nextTokens.some((t) => t.id === id)) continue;
    nextTokens.push({
      id,
      zoneId,
      kind: "standard",
      color: "red",
      active: true,
      clockwiseOrder: maxOrder + 1 + i,
    });
  }

  return nextTokens;
}

/**
 * Entrada de Necromante (Manual pp. 29–31):
 * - Coloca 1 Necromante + 1 Necromancer Spawn Token na zona e resolve 1 compra imediata naquele token.
 * - Se já houver Necromante em jogo:
 *   - Modo padrão (1 miniatura / reserva vazia): todos os Necromantes em jogo recebem Extra Activation.
 *   - Modo Cabal (`allowMultipleNecromancers: true` e reserva disponível): entra o novo Necromante + token + spawn imediato,
 *     E todos os outros Necromantes já em jogo recebem Extra Activation (p. 31).
 */
export function spawnNecromancer(params: SpawnNecromancerParams): SpawnNecromancerResult {
  const existingNecromancers = params.spawnState.enemies.filter((e) => e.typeId === "necromancer");
  const hasMiniAvailable =
    Object.hasOwn(params.spawnState.pools, "necromancer") &&
    params.spawnState.pools["necromancer"].available > 0;
  const allowMultiple = params.allowMultipleNecromancers === true;

  // Se já existe Necromante no tabuleiro e não podemos/devemos colocar outro, todos os Necromantes ativos ganham Extra Activation
  if (existingNecromancers.length > 0 && (!allowMultiple || !hasMiniAvailable)) {
    return {
      spawnState: params.spawnState,
      deck: params.deck,
      spawnTokens: params.spawnTokens,
      spawnedNecromancer: null,
      createdToken: null,
      immediateSpawnedEnemies: [],
      immediateDrawnCardId: null,
      extraActivationNecromancers: true,
      extraActivationTypes: ["necromancer"],
    };
  }

  // Se não há miniaturas na reserva mesmo sem Necromante (estoque 0), sinaliza Extra Activation
  if (!hasMiniAvailable) {
    return {
      spawnState: params.spawnState,
      deck: params.deck,
      spawnTokens: params.spawnTokens,
      spawnedNecromancer: null,
      createdToken: null,
      immediateSpawnedEnemies: [],
      immediateDrawnCardId: null,
      extraActivationNecromancers: true,
      extraActivationTypes: ["necromancer"],
    };
  }

  const spawnRes = resolveSpawn(params.spawnState, {
    typeId: "necromancer",
    zoneId: params.zoneId,
    count: 1,
    exhaustionPolicy: "partial_and_extra_activation",
  });

  let currentSpawnState = spawnRes.state;
  const spawnedNecromancer = spawnRes.spawnedEnemies[0] ?? null;
  const maxOrder = params.spawnTokens.reduce((max, t) => Math.max(max, t.clockwiseOrder), -1);

  const createdToken: BoardSpawnToken = {
    id: `necromancer-token-${spawnedNecromancer?.id ?? params.spawnTokens.length + 1}`,
    zoneId: params.zoneId,
    kind: "necromancer",
    color: params.tokenColor ?? "purple",
    active: true,
    clockwiseOrder: maxOrder + 1,
    ...(spawnedNecromancer !== null ? { ownerNecromancerId: spawnedNecromancer.id } : {}),
  };

  const nextTokens: BoardSpawnToken[] = [...params.spawnTokens, createdToken];
  const extraActivationTypes: EnemyTypeId[] = [];
  let extraActivationNecromancers = false;

  // Em modo Cabal, se já havia outros Necromantes em jogo, eles ganham Extra Activation (p. 31)
  if (existingNecromancers.length > 0) {
    extraActivationNecromancers = true;
    extraActivationTypes.push("necromancer");
  }

  // Dispara 1 spawn imediato no Necromancer Spawn Token recém-criado (p. 29)
  let currentDeck = params.deck;
  const immediateSpawnedEnemies: SpawnedEnemyRecord[] = [];
  let immediateDrawnCardId: string | null = null;

  if (currentDeck.drawPile.length > 0 || currentDeck.discardPile.length > 0) {
    const draw = drawZombieCard(currentDeck, params.random);
    currentDeck = draw.deck;
    immediateDrawnCardId = draw.card.id;
    const effect = draw.card.levels[params.dangerLevel];

    if (effect.kind === "spawn") {
      const immRes = resolveSpawn(currentSpawnState, {
        typeId: effect.enemyTypeId,
        zoneId: params.zoneId,
        count: effect.count,
        exhaustionPolicy: "partial_and_extra_activation",
      });
      if (immRes.ok) {
        currentSpawnState = immRes.state;
        immediateSpawnedEnemies.push(...immRes.spawnedEnemies);
        if (immRes.extraActivationTriggered && !extraActivationTypes.includes(effect.enemyTypeId)) {
          extraActivationTypes.push(effect.enemyTypeId);
        }
      }
    } else if (effect.kind === "extra_activation") {
      if (!extraActivationTypes.includes(effect.enemyTypeId)) {
        extraActivationTypes.push(effect.enemyTypeId);
      }
    } else if (effect.kind === "necromancer") {
      extraActivationNecromancers = true;
      if (!extraActivationTypes.includes("necromancer")) {
        extraActivationTypes.push("necromancer");
      }
    }
  }

  return {
    spawnState: currentSpawnState,
    deck: currentDeck,
    spawnTokens: nextTokens,
    spawnedNecromancer,
    createdToken,
    immediateSpawnedEnemies,
    immediateDrawnCardId,
    extraActivationNecromancers,
    extraActivationTypes,
  };
}

/**
 * Resolve a fuga de um Necromante (Manual pp. 29–31):
 * - Ao entrar em uma Spawn Zone diferente da sua zona de entrada, OU
 * - Imediatamente se todas as Spawn Zones estiverem na mesma zona, OU
 * - Via Dark Ritual de Necromancer Cabal.
 * Converte seu Necromancer Spawn Token em Red Spawn Token permanente e dispara derrota
 * imediata se total de Spawn Tokens >= limite (6 para ≤6 sobreviventes, escalado para 7+).
 */
export function resolveNecromancerEscape(
  params: ResolveNecromancerEscapeParams,
): ResolveNecromancerEscapeResult {
  const spawnTokenLimit = getSpawnTokenDefeatLimit(params.survivorCount ?? 6);
  const activeTokens = params.spawnTokens.filter((t) => t.active);
  const uniqueSpawnZones = [...new Set(activeTokens.map((t) => t.zoneId))];

  const isAllSameZone =
    uniqueSpawnZones.length === 1 && uniqueSpawnZones[0] === params.currentZoneId;
  const isDifferentSpawnZone =
    uniqueSpawnZones.includes(params.currentZoneId) &&
    params.currentZoneId !== params.entrySpawnZoneId;

  const reason =
    params.reason ??
    (isAllSameZone
      ? "all_spawns_same_zone"
      : isDifferentSpawnZone
        ? "escape_spawn_zone"
        : undefined);

  if (!reason) {
    return {
      escaped: false,
      spawnState: params.spawnState,
      spawnTokens: params.spawnTokens,
      convertedTokenId: null,
      totalSpawnTokens: params.spawnTokens.length,
      spawnTokenLimit,
      defeatTriggered: false,
    };
  }

  const nextSpawnState = returnSpawnedEnemyToReserve(params.spawnState, params.necromancerId);

  let convertedTokenId: string | null = null;
  const nextTokens: BoardSpawnToken[] = params.spawnTokens.map((token) => {
    if (token.kind === "necromancer" && token.ownerNecromancerId === params.necromancerId) {
      convertedTokenId = token.id;
      return {
        ...token,
        kind: "standard",
        color: "red",
        ownerNecromancerId: undefined,
      };
    }
    return token;
  });

  // Fallback caso o token de Necromante não tivesse ownerNecromancerId preenchido
  if (
    convertedTokenId === null &&
    params.entrySpawnZoneId !== undefined &&
    params.entrySpawnZoneId !== ""
  ) {
    const idx = nextTokens.findIndex(
      (t) => t.kind === "necromancer" && t.zoneId === params.entrySpawnZoneId,
    );
    if (idx >= 0) {
      convertedTokenId = nextTokens[idx].id;
      nextTokens[idx] = {
        ...nextTokens[idx],
        kind: "standard",
        color: "red",
        ownerNecromancerId: undefined,
      };
    }
  }

  const totalSpawnTokens = nextTokens.length;
  const defeatTriggered = totalSpawnTokens >= spawnTokenLimit;

  return {
    escaped: true,
    spawnState: nextSpawnState,
    spawnTokens: nextTokens,
    convertedTokenId,
    totalSpawnTokens,
    spawnTokenLimit,
    defeatTriggered,
    reason,
  };
}

/**
 * Recompensa ao matar um Necromante (Manual p. 30):
 * - Remove o Spawn Token escolhido pelo jogador (pode ser o do próprio Necromante ou qualquer outro).
 * - Se o Necromancer Spawn Token do Necromante morto permanecer no tabuleiro, converte-o em Red Spawn Token padrão.
 */
export function resolveNecromancerKillReward(
  spawnTokens: readonly BoardSpawnToken[],
  chosenTokenIdToRemove: string,
  killedNecromancerId?: string,
): ResolveNecromancerKillRewardResult {
  if (spawnTokens.length === 0) {
    return {
      ok: false,
      spawnTokens,
      removedTokenId: null,
      convertedTokenId: null,
      errorCode: "NO_TOKENS_TO_REMOVE",
    };
  }

  const targetIdx = spawnTokens.findIndex((t) => t.id === chosenTokenIdToRemove);
  if (targetIdx < 0) {
    return {
      ok: false,
      spawnTokens,
      removedTokenId: null,
      convertedTokenId: null,
      errorCode: "TOKEN_NOT_FOUND",
    };
  }

  const remaining = [...spawnTokens.slice(0, targetIdx), ...spawnTokens.slice(targetIdx + 1)];

  let convertedTokenId: string | null = null;
  const finalTokens = remaining.map((token) => {
    const belongsToKilled =
      token.kind === "necromancer" &&
      (killedNecromancerId !== undefined ? token.ownerNecromancerId === killedNecromancerId : true);

    if (belongsToKilled && convertedTokenId === null) {
      convertedTokenId = token.id;
      return {
        id: token.id,
        zoneId: token.zoneId,
        kind: "standard" as const,
        color: "red" as const,
        active: token.active,
        clockwiseOrder: token.clockwiseOrder,
        ownerNecromancerId: undefined,
      };
    }
    return token;
  });

  return {
    ok: true,
    spawnTokens: finalTokens,
    removedTokenId: chosenTokenIdToRemove,
    convertedTokenId,
  };
}
