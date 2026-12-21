import type { PlayableParticipantInput } from "../../../packages/engine/scenarios/index.ts";
import { blackPlagueRoster } from "./blackPlagueParty.ts";

export type PartyAssignment = Readonly<Record<string, number>>;
export const localRoster = blackPlagueRoster;
export const standardParty: PartyAssignment = Object.fromEntries(
  localRoster.slice(0, 4).map((character) => [character.id, 1]),
);

export function localPlayers(count: number): string[] {
  return Array.from({ length: count }, (_, i) => (count === 1 ? "Você" : `Jogador ${i + 1}`));
}

export function compileParty(assignments: PartyAssignment, count: number) {
  const names = localPlayers(count);
  const participants: PlayableParticipantInput[] = [];
  const ownerByCharacter: Record<string, string> = {};
  const groupByParticipant: Record<string, number> = {};
  const groups = new Set<number>();
  names.forEach((name, i) => {
    const slot = i + 1;
    for (const character of localRoster) {
      if (assignments[character.id] !== slot) continue;
      const playerId = `local:${character.id}`;
      participants.push({ playerId, characterId: character.id, displayName: character.name });
      ownerByCharacter[character.id] = name;
      groupByParticipant[playerId] = slot;
      groups.add(slot);
    }
  });
  return {
    participants,
    ownerByCharacter,
    groupByParticipant,
    valid: groups.size === names.length && names.length > 0,
  };
}

export function nextGroupTurn(
  order: readonly string[],
  active: string,
  groups?: Readonly<Record<string, number>>,
) {
  const index = order.indexOf(active);
  if (index < 0 || order.length === 0) throw new Error("Turno ativo inválido");
  const group = groups?.[active];
  let step = 1;
  if (group !== undefined) {
    while (
      step < order.length &&
      groups?.[order[(index + step) % order.length]] === group &&
      index + step < order.length
    )
      step++;
  }
  const next = index + step;
  return { playerId: order[next % order.length], wrappedRound: next >= order.length };
}
