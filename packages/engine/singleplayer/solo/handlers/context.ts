import type { CharacterDefinition, CharacterState } from "../../../characters/index.ts";
import type { SoloMatchState } from "../../types.ts";
import { getActiveParticipant } from "../stateSync.ts";

export interface SoloCommandContext {
  readonly activeParticipant: ReturnType<typeof getActiveParticipant>;
  readonly activeCharId: string;
  readonly activeChar: CharacterState;
  readonly activeDef: CharacterDefinition | undefined;
  readonly actorName: string;
}

export function createCommandContext(state: SoloMatchState): SoloCommandContext {
  const activeParticipant = getActiveParticipant(state);
  const activeCharId = activeParticipant.characterId;
  const activeChar = state.match.characters[activeCharId];
  const activeDef = state.match.characterDefinitions[activeCharId];
  const actorName = activeDef?.name ?? activeParticipant.displayName;

  return {
    activeParticipant,
    activeCharId,
    activeChar,
    activeDef,
    actorName,
  };
}
