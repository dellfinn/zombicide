import {
  getDistance,
  hasLineOfSight,
  type ZoneId,
} from "../../../../packages/engine/navigation/index.ts";
import type { PlayableMatchState } from "../../../../packages/engine/scenarios/index.ts";

export type SurvivorEnchantmentId = "healing" | "invisibility" | "speed";

export interface EnchantmentTargetPendingState {
  readonly enchantmentId: SurvivorEnchantmentId;
  readonly copyInstanceId: string;
}

export type SurvivorEnchantmentCastResolution =
  | { readonly kind: "unavailable"; readonly reason: string }
  | { readonly kind: "cast_now"; readonly targetSurvivorId: string }
  | { readonly kind: "pick_survivor" };

export type EnchantmentZoneClickResolution =
  | { readonly kind: "cast_now"; readonly targetSurvivorId: string }
  | { readonly kind: "ambiguous"; readonly candidateIds: readonly string[] }
  | { readonly kind: "invalid" };

export function getEnchantmentDisplayName(enchantmentId: SurvivorEnchantmentId): string {
  if (enchantmentId === "healing") return "Cura (+1 Vida)";
  if (enchantmentId === "invisibility") return "Invisibilidade";
  return "Velocidade";
}

/**
 * Sobreviventes válidos como alvo de um encantamento de sobrevivente
 * (`healing`, `invisibility` ou `speed`): vivos, não escaparam, em alcance 0–1
 * com linha de visão (e, para `healing`, com ao menos 1 ferimento).
 */
export function getEnchantmentTargetSurvivorIds(
  match: PlayableMatchState,
  actorCharacterId: string,
  enchantmentId: SurvivorEnchantmentId,
): readonly string[] {
  const actorZone =
    match.navigation.entities[actorCharacterId]?.zoneId ??
    match.characters[actorCharacterId]?.zoneId;
  if (actorZone === undefined || actorZone === "") return [];

  const graph = match.navigation.graph;
  const valid: string[] = [];

  for (const participant of match.participants) {
    const charId = participant.characterId;
    if (!Object.hasOwn(match.characters, charId)) continue;
    const char = match.characters[charId];
    if (char.health <= 0) continue;
    if (match.mission.survivors[charId]?.escaped === true) continue;
    if (enchantmentId === "healing" && char.health >= char.maxHealth) continue;

    const targetZone = match.navigation.entities[charId]?.zoneId ?? char.zoneId;
    if (targetZone === "") continue;

    const dist = getDistance(graph, actorZone, targetZone);
    if (dist === null || dist > 1) continue;
    const hasLos = targetZone === actorZone || hasLineOfSight(graph, actorZone, targetZone);
    if (!hasLos) continue;

    valid.push(charId);
  }

  return valid;
}

/**
 * Zonas únicas ocupadas pelos sobreviventes alvo válidos (usadas para destaque no tabuleiro).
 */
export function getEnchantmentTargetZoneIds(
  match: PlayableMatchState,
  targetSurvivorIds: readonly string[],
): readonly ZoneId[] {
  const zones = new Set<ZoneId>();
  for (const charId of targetSurvivorIds) {
    const zoneId =
      match.navigation.entities[charId]?.zoneId ?? match.characters[charId]?.zoneId ?? "";
    if (zoneId !== "") {
      zones.add(zoneId);
    }
  }
  return [...zones];
}

/**
 * Decide se a conjuração de Cura, Invisibilidade ou Velocidade acontece imediatamente
 * (quando só existe 1 alvo válido) ou abre a seleção interativa de sobrevivente.
 */
export function resolveSurvivorEnchantmentCastStep(params: {
  readonly targetSurvivorIds: readonly string[];
  readonly enchantmentId: SurvivorEnchantmentId;
}): SurvivorEnchantmentCastResolution {
  const { targetSurvivorIds, enchantmentId } = params;
  if (targetSurvivorIds.length === 0) {
    return {
      kind: "unavailable",
      reason:
        enchantmentId === "healing"
          ? "Nenhum sobrevivente ferido em alcance 0–1 com linha de visão."
          : "Nenhum sobrevivente vivo em alcance 0–1 com linha de visão.",
    };
  }
  if (targetSurvivorIds.length === 1) {
    return { kind: "cast_now", targetSurvivorId: targetSurvivorIds[0] };
  }
  return { kind: "pick_survivor" };
}

/**
 * Resolve o clique em uma zona durante a seleção de alvo de encantamento:
 * - Se há exatamente 1 sobrevivente válido nessa zona, seleciona-o diretamente.
 * - Se há 2+ sobreviventes válidos na mesma zona, pede clique na miniatura ou retrato.
 */
export function resolveEnchantmentZoneClick(params: {
  readonly match: PlayableMatchState;
  readonly targetSurvivorIds: readonly string[];
  readonly zoneId: ZoneId;
}): EnchantmentZoneClickResolution {
  const { match, targetSurvivorIds, zoneId } = params;
  const candidates = targetSurvivorIds.filter((charId) => {
    const charZone = match.navigation.entities[charId]?.zoneId ?? match.characters[charId]?.zoneId;
    return charZone === zoneId;
  });
  if (candidates.length === 1) {
    return { kind: "cast_now", targetSurvivorId: candidates[0] };
  }
  if (candidates.length > 1) {
    return { kind: "ambiguous", candidateIds: candidates };
  }
  return { kind: "invalid" };
}
