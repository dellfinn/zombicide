import type { CharacterDefinition } from "../../characters/index.ts";
import type { CreatePlayableMatchInput, MatchParticipant } from "../types.ts";

export function createExtraSurvivorDefinition(index: number): CharacterDefinition {
  const id = `extra-survivor-${index}`;
  return {
    id,
    name: `Sobrevivente ${index}`,
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: ["short-sword"],
    skills: [
      {
        id: `${id}-blue-action`,
        name: "+1 dado: Combate",
        description: "Adiciona +1 dado em ataques de combate.",
        trigger: "before_attack",
        unlockAt: "blue",
        effect: { kind: "bonus_dice", value: 1 },
      },
      {
        id: `${id}-yellow-action`,
        name: "+1 Ação",
        description: "+1 ação no início do turno.",
        trigger: "on_turn_start",
        unlockAt: "yellow",
        effect: { kind: "bonus_actions", value: 1 },
      },
      {
        id: `${id}-orange-move`,
        name: "+1 Ação Grátis: Movimento",
        description: "1 movimento gratuito por turno.",
        trigger: "before_move",
        unlockAt: "orange",
        effect: { kind: "free_move", value: 1 },
      },
      {
        id: `${id}-red-roll`,
        name: "+1 na Rolagem: Combate",
        description: "+1 em todas as rolagens de combate.",
        trigger: "before_attack",
        unlockAt: "red",
        effect: { kind: "accuracy_modifier", value: 1 },
      },
    ],
  };
}

export function resolveParticipants(
  input: CreatePlayableMatchInput,
  catalog: readonly CharacterDefinition[],
): {
  readonly participants: readonly MatchParticipant[];
  readonly definitionsById: Readonly<Record<string, CharacterDefinition>>;
} {
  if (input.participants.length === 0) {
    throw new Error("É necessário ao menos um participante para iniciar a partida.");
  }
  if (catalog.length === 0) {
    throw new Error("Catálogo de personagens não pode ser vazio.");
  }

  const catalogById: Record<string, CharacterDefinition> = {};
  for (const def of catalog) {
    if (Object.hasOwn(catalogById, def.id)) {
      throw new Error(`Personagem duplicado no catálogo: "${def.id}".`);
    }
    catalogById[def.id] = def;
  }

  const usedPlayerIds = new Set<string>();
  const usedCharacterIds = new Set<string>();
  const participants: MatchParticipant[] = [];
  const definitionsById: Record<string, CharacterDefinition> = {};

  // Primeiro reserva explicitamente os characterIds informados para evitar colisão com seleção automática
  for (const p of input.participants) {
    const playerId = p.playerId.trim();
    if (!playerId) {
      throw new Error("playerId não pode ser vazio.");
    }
    if (usedPlayerIds.has(playerId)) {
      throw new Error(`playerId duplicado na partida: "${playerId}".`);
    }
    usedPlayerIds.add(playerId);

    if (p.characterId !== undefined) {
      if (!Object.hasOwn(catalogById, p.characterId)) {
        throw new Error(`Personagem não encontrado no catálogo: "${p.characterId}".`);
      }
      if (usedCharacterIds.has(p.characterId)) {
        throw new Error(`Personagem duplicado entre participantes: "${p.characterId}".`);
      }
      usedCharacterIds.add(p.characterId);
    }
  }

  const autoPool = catalog.filter((def) => !usedCharacterIds.has(def.id));
  let autoCursor = 0;
  let extraIndex = catalog.length + 1;

  for (const p of input.participants) {
    const playerId = p.playerId.trim();
    let selectedDef: CharacterDefinition;

    if (p.characterId !== undefined) {
      selectedDef = catalogById[p.characterId];
    } else if (autoCursor < autoPool.length) {
      selectedDef = autoPool[autoCursor];
      autoCursor++;
      usedCharacterIds.add(selectedDef.id);
    } else {
      // Suporte oficial a 7+ sobreviventes (p. 37): gera sobreviventes adicionais determinísticos sem teto de 6
      while (usedCharacterIds.has(`extra-survivor-${extraIndex}`)) {
        extraIndex++;
      }
      selectedDef = createExtraSurvivorDefinition(extraIndex);
      extraIndex++;
      usedCharacterIds.add(selectedDef.id);
    }

    definitionsById[selectedDef.id] = structuredClone(selectedDef);
    const trimmedDisplayName = p.displayName?.trim();
    participants.push({
      playerId,
      characterId: selectedDef.id,
      displayName:
        trimmedDisplayName !== undefined && trimmedDisplayName !== ""
          ? trimmedDisplayName
          : selectedDef.name,
    });
  }

  return { participants, definitionsById };
}
