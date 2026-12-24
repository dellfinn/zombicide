import type { DangerLevel } from "../../../../packages/engine/characters/index.ts";
import type { PlayableMatchState } from "../../../../packages/engine/scenarios/index.ts";
import type { RoundPresentationItem } from "../visual/studio/roundPresentationTypes.ts";

const DANGER_ORDER: readonly DangerLevel[] = ["blue", "yellow", "orange", "red"];

export function resolveTableDangerLevel(match: PlayableMatchState): DangerLevel {
  let maxRank = 0;
  for (const ch of Object.values(match.characters)) {
    if (ch.health <= 0) continue;
    const rank = DANGER_ORDER.indexOf(ch.dangerLevel);
    if (rank > maxRank) maxRank = rank;
  }
  return DANGER_ORDER[maxRank] ?? "blue";
}

export function buildMatchTransitionPresentationItems(
  before: PlayableMatchState,
  after: PlayableMatchState,
  options?: { readonly causeLabel?: string; readonly now?: number },
): readonly RoundPresentationItem[] {
  if (before === after || before.matchId !== after.matchId) return [];
  const items: RoundPresentationItem[] = [];
  const stamp = options?.now ?? Date.now();
  const prevTableDanger = resolveTableDangerLevel(before);
  const nextTableDanger = resolveTableDangerLevel(after);
  const tableDangerUp =
    DANGER_ORDER.indexOf(nextTableDanger) > DANGER_ORDER.indexOf(prevTableDanger);

  let seq = 0;
  let tableUpAttributed = false;

  // 1. Subida de Nível de Perigo (individual e/ou da mesa)
  for (const [charId, afterChar] of Object.entries(after.characters)) {
    const beforeChar = before.characters[charId];
    if (beforeChar === undefined || afterChar.health <= 0) continue;
    const prevRank = DANGER_ORDER.indexOf(beforeChar.dangerLevel);
    const nextRank = DANGER_ORDER.indexOf(afterChar.dangerLevel);
    if (nextRank <= prevRank) continue;

    seq += 1;
    const characterName = after.characterDefinitions[charId]?.name ?? charId;
    const causedTableUp =
      tableDangerUp && !tableUpAttributed && afterChar.dangerLevel === nextTableDanger;
    if (causedTableUp) tableUpAttributed = true;

    const unlockedYellowAction = prevRank < 1 && nextRank >= 1;
    const hasPendingSkillChoice = (afterChar.pendingSkillChoices?.length ?? 0) > 0;

    items.push({
      id: `danger-up-${charId}-${seq}-${stamp}`,
      kind: "danger_level_up",
      characterId: charId,
      characterName,
      xp: afterChar.xp,
      previousLevel: beforeChar.dangerLevel,
      nextLevel: afterChar.dangerLevel,
      tableDangerChanged: causedTableUp,
      previousTableDanger: prevTableDanger,
      nextTableDanger,
      hasPendingSkillChoice,
      unlockedYellowAction,
    });
  }

  // 2. Queda de sobreviventes (cobre ataque direto e falha na armadura)
  const remainingSurvivors = Object.values(after.characters).filter((c) => c.health > 0).length;
  for (const [charId, afterChar] of Object.entries(after.characters)) {
    const beforeChar = before.characters[charId];
    if (beforeChar === undefined) continue;
    if (beforeChar.health > 0 && afterChar.health <= 0) {
      seq += 1;
      const survivorName = after.characterDefinitions[charId]?.name ?? charId;
      const zoneId = after.navigation.entities[charId]?.zoneId ?? afterChar.zoneId;
      items.push({
        id: `survivor-death-${charId}-${seq}-${stamp}`,
        kind: "survivor_death",
        characterId: charId,
        survivorName,
        zoneId,
        causeLabel: options?.causeLabel ?? "Ataque Zumbi",
        remainingSurvivors,
        previousTableDanger: prevTableDanger,
        nextTableDanger,
      });
    }
  }

  return items;
}
