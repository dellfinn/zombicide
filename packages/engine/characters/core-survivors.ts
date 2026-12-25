import { SKILL_REGISTRY } from "./skills-registry.ts";
import type {
  CharacterDefinition,
  CoreSurvivorId,
  DangerLevel,
  SkillDefinition,
  SkillId,
  SkillTierWithChoice,
  SurvivorSkillTree,
} from "./types.ts";

/**
 * Árvores oficiais de habilidades dos 6 Sobreviventes Core da caixa base de
 * Zombicide: Black Plague, conferidas diretamente contra as fichas oficiais
 * (`references/characters/id-*.webp`) e `docs/rulebook/skills.md`.
 */
export const CORE_SURVIVOR_SKILL_TREES: Readonly<Record<CoreSurvivorId, SurvivorSkillTree>> = {
  ann: {
    survivorId: "ann",
    name: "Ann",
    bodySlotEquipmentId: "dagger",
    defaultStartingItemId: "short-sword",
    blue: "bloodlust_melee",
    yellow: "plus_1_action",
    orange: ["plus_1_free_magic_action", "plus_1_free_melee_action"],
    red: ["plus_1_free_combat_action", "plus_1_to_dice_roll_combat", "roll_6_plus_1_die_combat"],
  },
  baldric: {
    survivorId: "baldric",
    name: "Baldric",
    bodySlotEquipmentId: "sword",
    defaultStartingItemId: "mana-blast",
    blue: "spellcaster",
    yellow: "plus_1_action",
    orange: ["plus_1_free_magic_action", "spellbook"],
    red: ["plus_1_die_magic", "plus_1_free_combat_action", "plus_1_to_dice_roll_melee"],
  },
  clovis: {
    survivorId: "clovis",
    name: "Clovis",
    bodySlotEquipmentId: "shield",
    defaultStartingItemId: "short-sword",
    blue: "plus_1_die_melee",
    yellow: "plus_1_action",
    orange: ["plus_1_free_melee_action", "swordmaster"],
    red: ["plus_1_free_combat_action", "plus_1_to_dice_roll_combat", "hit_and_run"],
  },
  nelly: {
    survivorId: "nelly",
    name: "Nelly",
    bodySlotEquipmentId: "dagger",
    defaultStartingItemId: "short-sword",
    blue: "plus_1_free_move_action",
    yellow: "plus_1_action",
    orange: ["bloodlust_melee", "slippery"],
    red: ["plus_1_free_combat_action", "plus_1_to_dice_roll_combat", "hit_and_run"],
  },
  samson: {
    survivorId: "samson",
    name: "Samson",
    bodySlotEquipmentId: "shield",
    defaultStartingItemId: "hammer",
    blue: "iron_hide",
    yellow: "plus_1_action",
    orange: ["plus_1_die_combat", "plus_1_to_dice_roll_melee"],
    red: ["plus_1_damage_melee", "plus_1_free_combat_action", "barbarian"],
  },
  silas: {
    survivorId: "silas",
    name: "Silas",
    bodySlotEquipmentId: "sword",
    defaultStartingItemId: "short-bow",
    blue: "plus_1_to_dice_roll_ranged",
    yellow: "plus_1_action",
    orange: ["plus_1_free_ranged_action", "point_blank"],
    red: ["plus_1_die_ranged", "plus_1_free_combat_action", "iron_rain"],
  },
};

export const CORE_SURVIVOR_IDS: readonly CoreSurvivorId[] = [
  "ann",
  "baldric",
  "clovis",
  "nelly",
  "samson",
  "silas",
];

function buildSkillDefinition(skillId: SkillId, unlockAt: DangerLevel): SkillDefinition {
  const meta = SKILL_REGISTRY[skillId];
  return {
    id: skillId,
    skillId,
    name: meta.name,
    description: meta.description,
    trigger: meta.trigger,
    unlockAt,
    effect: meta.effect,
    category: meta.category,
    ...(meta.typedFreeAction !== undefined ? { typedFreeAction: meta.typedFreeAction } : {}),
  };
}

function buildCoreCharacterDefinition(tree: SurvivorSkillTree): CharacterDefinition {
  const skills: SkillDefinition[] = [
    buildSkillDefinition(tree.blue, "blue"),
    buildSkillDefinition(tree.yellow, "yellow"),
    ...tree.orange.map((id) => buildSkillDefinition(id, "orange")),
    ...tree.red.map((id) => buildSkillDefinition(id, "red")),
  ];
  return {
    id: tree.survivorId,
    name: tree.name,
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: [tree.defaultStartingItemId],
    bodySlotEquipmentId: tree.bodySlotEquipmentId,
    skillTree: tree,
    skills,
  };
}

export const CORE_SURVIVOR_DEFINITIONS: Readonly<Record<CoreSurvivorId, CharacterDefinition>> = {
  ann: buildCoreCharacterDefinition(CORE_SURVIVOR_SKILL_TREES.ann),
  baldric: buildCoreCharacterDefinition(CORE_SURVIVOR_SKILL_TREES.baldric),
  clovis: buildCoreCharacterDefinition(CORE_SURVIVOR_SKILL_TREES.clovis),
  nelly: buildCoreCharacterDefinition(CORE_SURVIVOR_SKILL_TREES.nelly),
  samson: buildCoreCharacterDefinition(CORE_SURVIVOR_SKILL_TREES.samson),
  silas: buildCoreCharacterDefinition(CORE_SURVIVOR_SKILL_TREES.silas),
};

export function isCoreSurvivorId(id: string): id is CoreSurvivorId {
  return Object.prototype.hasOwnProperty.call(CORE_SURVIVOR_SKILL_TREES, id);
}

export function getCoreSurvivorSkillTree(survivorId: string): SurvivorSkillTree | undefined {
  if (!isCoreSurvivorId(survivorId)) return undefined;
  return CORE_SURVIVOR_SKILL_TREES[survivorId];
}

export function getTierSkillOptions(
  survivorId: string,
  tier: SkillTierWithChoice,
  customTree?: SurvivorSkillTree,
): readonly SkillId[] {
  const tree = customTree ?? getCoreSurvivorSkillTree(survivorId);
  if (!tree) return [];
  return tree[tier];
}
