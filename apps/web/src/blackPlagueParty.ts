import type { CharacterDefinition } from "../../../packages/engine/characters/index.ts";
import type { AttackKind } from "../../../packages/engine/combat/index.ts";

export const blackPlagueManual =
  "https://www.zombicide.com/dl/rulebook-black-plague-pt-br.pdf#page=51";

export const blueSkills = {
  clovis: {
    name: "Dado extra corpo a corpo",
    description: "Rola um dado adicional quando ataca corpo a corpo.",
    enabled: true,
  },
  nelly: {
    name: "Movimento extra",
    description: "Pode fazer uma ação de movimento gratuita por turno.",
    enabled: true,
  },
  samson: {
    name: "Pele de Ferro",
    description: "Tem defesa 5+ sem armadura e recebe +1 nas rolagens de armadura quando equipada.",
    enabled: false,
  },
  ann: {
    name: "Sede de Sangue: Corpo a Corpo",
    description:
      "Com uma ação, avança até duas zonas rumo a zumbis e ataca corpo a corpo de graça.",
    enabled: false,
  },
  baldric: {
    name: "Conjurador",
    description: "Pode fazer uma ação gratuita de magia ou encantamento a cada turno.",
    enabled: true,
  },
  silas: {
    name: "Bônus em ataques à distância",
    description: "Soma 1 ao resultado de cada dado de ataque à distância.",
    enabled: true,
  },
} as const;

export const laterSkills = {
  clovis: {
    orange: "Ação corpo a corpo extra ou Mestre Espadachim.",
    red: "Ação de combate extra, +1 nos resultados de combate ou Bate e Corre.",
  },
  nelly: {
    orange: "Sede de Sangue corpo a corpo ou Liso.",
    red: "Ação de combate extra, +1 nos resultados de combate ou Bate e Corre.",
  },
  samson: {
    orange: "Dado extra em combate ou +1 nos resultados corpo a corpo.",
    red: "Dano extra no corpo a corpo, ação de combate extra ou Bárbaro.",
  },
  ann: {
    orange: "Ação mágica extra ou ação corpo a corpo extra.",
    red: "Ação de combate extra, +1 nos resultados de combate ou dados extras ao tirar 6.",
  },
  baldric: {
    orange: "Ação mágica extra ou Livro de Feitiços.",
    red: "Dado extra de magia, ação de combate extra ou +1 nos resultados corpo a corpo.",
  },
  silas: {
    orange: "Ação de alcance extra ou Queima-Roupa.",
    red: "Dado extra à distância, ação de combate extra ou Chuva de Ferro.",
  },
} as const;

const kits = {
  clovis: "short-sword",
  nelly: "dagger",
  samson: "battle-axe",
  ann: "short-sword",
  baldric: "fire-bolt",
  silas: "longbow",
} as const;
const rosterIds = ["clovis", "nelly", "samson", "ann", "baldric", "silas"] as const;

export const blackPlagueRoster: readonly CharacterDefinition[] = rosterIds.map((id) => {
  return {
    id,
    name: id[0].toUpperCase() + id.slice(1),
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: [kits[id]],
    skills: [
      {
        id: `${id}-yellow-action`,
        name: "Ação adicional",
        description: "Uma ação a mais no turno a partir do nível amarelo.",
        trigger: "on_turn_start",
        unlockAt: "yellow",
        effect: { kind: "bonus_actions", value: 1 },
      },
    ],
  };
});

export function attackBonuses(character: string, kind: AttackKind, hasUsedFreeAction: boolean) {
  return {
    diceBonus: character === "clovis" && kind === "melee" ? 1 : 0,
    accuracyModifier: character === "silas" && kind === "ranged" ? 1 : 0,
    free: character === "baldric" && kind === "magic" && !hasUsedFreeAction,
  };
}

export function hasFreeMove(character: string, used: readonly string[]) {
  return character === "nelly" && !used.includes(character);
}
