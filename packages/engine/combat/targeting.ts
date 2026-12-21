import type { AttackKind, CombatZoneEnemy, ZombieCategory } from "./types.ts";
import { DEFAULT_MIN_DAMAGE_BY_CATEGORY } from "./weaponProfiles.ts";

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

export function orderEnemiesForAttack(
  enemiesInZone: readonly CombatZoneEnemy[],
  attackKind: AttackKind,
  preferredTargetIds: readonly string[] = [],
  fattyAbominationTieBreak: "fatty" | "abomination" = "fatty",
): CombatZoneEnemy[] {
  if (attackKind === "melee") {
    const byId = new Map(enemiesInZone.map((enemy) => [enemy.id, enemy]));
    const ordered: CombatZoneEnemy[] = [];
    const seen = new Set<string>();
    for (const id of preferredTargetIds) {
      const found = byId.get(id);
      if (found && !seen.has(id)) {
        ordered.push(found);
        seen.add(id);
      }
    }
    for (const enemy of enemiesInZone) {
      if (!seen.has(enemy.id)) {
        ordered.push(enemy);
        seen.add(enemy.id);
      }
    }
    return ordered;
  }

  return [...sortEnemiesByTargetingPriority(enemiesInZone, fattyAbominationTieBreak)];
}

/**
 * Seleciona o índice do alvo para o próximo acerto:
 * - Em Melee (p. 33): escolhe o primeiro inimigo na ordem preferida eliminável pelo dano efetivo.
 * - Em Ranged/Magic (p. 34): segue estritamente a ordem de prioridade (índice 0 bloqueia os demais).
 */
export function selectHitTargetIndex(
  remainingEnemies: readonly CombatZoneEnemy[],
  attackKind: AttackKind,
  effectiveDamage: number,
): number {
  if (attackKind !== "melee") {
    return 0;
  }
  const killableIndex = remainingEnemies.findIndex((enemy) => {
    const minDmg = enemy.minDamageToKill ?? DEFAULT_MIN_DAMAGE_BY_CATEGORY[enemy.category];
    return effectiveDamage >= minDmg;
  });
  return killableIndex === -1 ? 0 : killableIndex;
}
