/**
 * Catálogo oficial de sobreviventes (Zombicide: Black Plague + expansões e Special Guests).
 * Gerado a partir de references/cards/clean/survivors.json e servido em /cards/survivors/.
 * Nomes de caixas normalizados conforme LEIA-ME-catalogo-unificado.md.
 */

export interface SurvivorCatalogSkills {
  readonly blue: readonly string[]
  readonly yellow: readonly string[]
  readonly orange: readonly string[]
  readonly red: readonly string[]
}

export interface SurvivorCardCatalogEntry {
  readonly id: string
  readonly slug: string
  readonly name: string
  readonly set: string
  readonly boxSlug: string
  readonly category: string
  readonly isBlackPlague: boolean
  readonly isBlackPlagueCore: boolean
  readonly isBlackPlagueUltimate: boolean
  readonly role: string
  readonly body: string
  readonly skills: SurvivorCatalogSkills
  readonly imagePath: string | null
}

export const SURVIVOR_CARD_CATALOG: readonly SurvivorCardCatalogEntry[] = [
  {
    "id": "ann",
    "slug": "ann",
    "name": "Ann",
    "set": "Black Plague",
    "boxSlug": "black-plague",
    "category": "black-plague",
    "isBlackPlague": true,
    "isBlackPlagueCore": true,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "bloodlust_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/black-plague/ann.webp"
  },
  {
    "id": "baldric",
    "slug": "baldric",
    "name": "Baldric",
    "set": "Black Plague",
    "boxSlug": "black-plague",
    "category": "black-plague",
    "isBlackPlague": true,
    "isBlackPlagueCore": true,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "sword",
    "skills": {
      "blue": [
        "spellcaster"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellbook"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/black-plague/baldric.webp"
  },
  {
    "id": "clovis",
    "slug": "clovis",
    "name": "Clovis",
    "set": "Black Plague",
    "boxSlug": "black-plague",
    "category": "black-plague",
    "isBlackPlague": true,
    "isBlackPlagueCore": true,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "shield",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "swordmaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/black-plague/clovis.webp"
  },
  {
    "id": "nelly",
    "slug": "nelly",
    "name": "Nelly",
    "set": "Black Plague",
    "boxSlug": "black-plague",
    "category": "black-plague",
    "isBlackPlague": true,
    "isBlackPlagueCore": true,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "slippery"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/black-plague/nelly.webp"
  },
  {
    "id": "samson",
    "slug": "samson",
    "name": "Samson",
    "set": "Black Plague",
    "boxSlug": "black-plague",
    "category": "black-plague",
    "isBlackPlague": true,
    "isBlackPlagueCore": true,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "shield",
    "skills": {
      "blue": [
        "iron_hide"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "barbarian"
      ]
    },
    "imagePath": "/cards/survivors/black-plague/samson.webp"
  },
  {
    "id": "silas",
    "slug": "silas",
    "name": "Silas",
    "set": "Black Plague",
    "boxSlug": "black-plague",
    "category": "black-plague",
    "isBlackPlague": true,
    "isBlackPlagueCore": true,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "sword",
    "skills": {
      "blue": [
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "point_blank"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "iron_rain"
      ]
    },
    "imagePath": "/cards/survivors/black-plague/silas.webp"
  },
  {
    "id": "ultimate_ann",
    "slug": "ultimate-ann",
    "name": "Ultimate Ann",
    "set": "Black Plague Ultimate Survivors",
    "boxSlug": "black-plague-ultimate",
    "category": "black-plague-ultimate",
    "isBlackPlague": true,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": true,
    "role": "melee; magic",
    "body": "shield",
    "skills": {
      "blue": [
        "bloodlust_[action]",
        "iron_hide"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellcaster"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/black-plague-ultimate/ultimate-ann.webp"
  },
  {
    "id": "ultimate_baldric",
    "slug": "ultimate-baldric",
    "name": "Ultimate Baldric",
    "set": "Black Plague Ultimate Survivors",
    "boxSlug": "black-plague-ultimate",
    "category": "black-plague-ultimate",
    "isBlackPlague": true,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": true,
    "role": "melee; ranged; magic",
    "body": "any_enchantment",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "spellcaster"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellbook"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/black-plague-ultimate/ultimate-baldric.webp"
  },
  {
    "id": "ultimate_clovis",
    "slug": "ultimate-clovis",
    "name": "Ultimate Clovis",
    "set": "Black Plague Ultimate Survivors",
    "boxSlug": "black-plague-ultimate",
    "category": "black-plague-ultimate",
    "isBlackPlague": true,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": true,
    "role": "melee; support",
    "body": "shield",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]"
      ],
      "red": [
        "plus_1_roll_[action]",
        "brother_in_arms_[game_effect]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/black-plague-ultimate/ultimate-clovis.webp"
  },
  {
    "id": "ultimate_nelly",
    "slug": "ultimate-nelly",
    "name": "Ultimate Nelly",
    "set": "Black Plague Ultimate Survivors",
    "boxSlug": "black-plague-ultimate",
    "category": "black-plague-ultimate",
    "isBlackPlague": true,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": true,
    "role": "melee; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "lifesaver"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "shove"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "plus_1_zone_move"
      ]
    },
    "imagePath": "/cards/survivors/black-plague-ultimate/ultimate-nelly.webp"
  },
  {
    "id": "ultimate_samson",
    "slug": "ultimate-samson",
    "name": "Ultimate Samson",
    "set": "Black Plague Ultimate Survivors",
    "boxSlug": "black-plague-ultimate",
    "category": "black-plague-ultimate",
    "isBlackPlague": true,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": true,
    "role": "melee",
    "body": "hammer",
    "skills": {
      "blue": [
        "charge",
        "iron_hide"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "barbarian"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/black-plague-ultimate/ultimate-samson.webp"
  },
  {
    "id": "ultimate_silas",
    "slug": "ultimate-silas",
    "name": "Ultimate Silas",
    "set": "Black Plague Ultimate Survivors",
    "boxSlug": "black-plague-ultimate",
    "category": "black-plague-ultimate",
    "isBlackPlague": true,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": true,
    "role": "ranged",
    "body": "longbow",
    "skills": {
      "blue": [
        "plus_1_max_range",
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "marksman"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "iron_rain",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/black-plague-ultimate/ultimate-silas.webp"
  },
  {
    "id": "bjorn_bs",
    "slug": "bjorn-bs",
    "name": "Bjorn BS",
    "set": "B-Sieged Crossover Pack",
    "boxSlug": "b-sieged-crossover-pack",
    "category": "expansions/b-sieged-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "shield",
    "skills": {
      "blue": [
        "tough"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "iron_hide"
      ]
    },
    "imagePath": "/cards/survivors/expansions/b-sieged-crossover-pack/bjorn-bs.webp"
  },
  {
    "id": "eileen",
    "slug": "eileen",
    "name": "Eileen",
    "set": "B-Sieged Crossover Pack",
    "boxSlug": "b-sieged-crossover-pack",
    "category": "expansions/b-sieged-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "longbow",
    "skills": {
      "blue": [
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "marksman"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/b-sieged-crossover-pack/eileen.webp"
  },
  {
    "id": "kador",
    "slug": "kador",
    "name": "Kador",
    "set": "B-Sieged Crossover Pack",
    "boxSlug": "b-sieged-crossover-pack",
    "category": "expansions/b-sieged-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "torch",
    "skills": {
      "blue": [
        "spellbook"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/b-sieged-crossover-pack/kador.webp"
  },
  {
    "id": "khaz_magichur",
    "slug": "khaz-magichur",
    "name": "Khaz Magichur",
    "set": "B-Sieged Crossover Pack",
    "boxSlug": "b-sieged-crossover-pack",
    "category": "expansions/b-sieged-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "crossbow",
    "skills": {
      "blue": [
        "plus_1_max_range"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "iron_rain"
      ]
    },
    "imagePath": "/cards/survivors/expansions/b-sieged-crossover-pack/khaz-magichur.webp"
  },
  {
    "id": "lugh",
    "slug": "lugh",
    "name": "Lugh",
    "set": "B-Sieged Crossover Pack",
    "boxSlug": "b-sieged-crossover-pack",
    "category": "expansions/b-sieged-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "hammer",
    "skills": {
      "blue": [
        "reaper_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "iron_hide"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/b-sieged-crossover-pack/lugh.webp"
  },
  {
    "id": "myrinia",
    "slug": "myrinia",
    "name": "Myrinia",
    "set": "B-Sieged Crossover Pack",
    "boxSlug": "b-sieged-crossover-pack",
    "category": "expansions/b-sieged-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "hit_run",
        "zombie_link"
      ]
    },
    "imagePath": "/cards/survivors/expansions/b-sieged-crossover-pack/myrinia.webp"
  },
  {
    "id": "orobox",
    "slug": "orobox",
    "name": "Orobox",
    "set": "B-Sieged Crossover Pack",
    "boxSlug": "b-sieged-crossover-pack",
    "category": "expansions/b-sieged-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "axe",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "frenzy_[action]",
        "shove"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "bloodlust_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/b-sieged-crossover-pack/orobox.webp"
  },
  {
    "id": "osvith",
    "slug": "osvith",
    "name": "Osvith",
    "set": "B-Sieged Crossover Pack",
    "boxSlug": "b-sieged-crossover-pack",
    "category": "expansions/b-sieged-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "shield",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "lifesaver"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "bloodlust_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/b-sieged-crossover-pack/osvith.webp"
  },
  {
    "id": "benson",
    "slug": "benson",
    "name": "Benson",
    "set": "Benson Box",
    "boxSlug": "benson-box",
    "category": "expansions/benson-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "born_leader"
      ],
      "red": [
        "plus_1_damage_[action]",
        "lucky",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/benson-box/benson.webp"
  },
  {
    "id": "chang_e",
    "slug": "chang-e",
    "name": "Chang' E",
    "set": "Chang' E and Hou Yi Box",
    "boxSlug": "chang-e-and-hou-yi-box",
    "category": "expansions/chang-e-and-hou-yi-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "jump_(chi)",
    "skills": {
      "blue": [
        "jump",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "escalation_[action]",
        "freeze_[action]",
        "sprint"
      ]
    },
    "imagePath": "/cards/survivors/expansions/chang-e-and-hou-yi-box/chang-e.webp"
  },
  {
    "id": "hou_yi",
    "slug": "hou-yi",
    "name": "Hou Yi",
    "set": "Chang' E and Hou Yi Box",
    "boxSlug": "chang-e-and-hou-yi-box",
    "category": "expansions/chang-e-and-hou-yi-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "war_bow_(chi)",
    "skills": {
      "blue": [
        "plus_1_roll_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_damage_[action]"
      ],
      "red": [
        "plus_1_max_range",
        "escalation_[action]",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/chang-e-and-hou-yi-box/hou-yi.webp"
  },
  {
    "id": "cord_dankwart",
    "slug": "cord-dankwart",
    "name": "Cord Dankwart",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "great_sword",
    "skills": {
      "blue": [
        "starts_with_[equipment]",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "search_plus_1_card"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]",
        "tactician"
      ]
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/cord-dankwart.webp"
  },
  {
    "id": "drakka",
    "slug": "drakka",
    "name": "Drakka",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "great_axe",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "tough"
      ],
      "red": [
        "plus_1_damage_[action]",
        "battle_rage",
        "born_leader"
      ]
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/drakka.webp"
  },
  {
    "id": "einar",
    "slug": "einar",
    "name": "Einar",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "disintegrate",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "trick_shot"
      ],
      "red": [
        "frenzy_[action]",
        "mana_rain",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/einar.webp"
  },
  {
    "id": "freya",
    "slug": "freya",
    "name": "Freya",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "hold_your_nose",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "charge",
        "search_plus_1_card"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "slippery",
        "sprint"
      ]
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/freya.webp"
  },
  {
    "id": "lewyn",
    "slug": "lewyn",
    "name": "Lewyn",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "lightning_bolt",
    "skills": {
      "blue": [
        "spellbook",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "point_blank"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "double_casting"
      ]
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/lewyn.webp"
  },
  {
    "id": "lotas",
    "slug": "lotas",
    "name": "Lotas",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "sword",
    "skills": {
      "blue": [
        "lucky",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "trasform_werewolf"
      ],
      "red": []
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/lotas.webp"
  },
  {
    "id": "lotas_(werewolf)",
    "slug": "lotas-werewolf",
    "name": "Lotas (Werewolf)",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "sword",
    "skills": {
      "blue": [
        "bloodlust_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "frenzy_[action]"
      ],
      "red": [
        "regeneration",
        "sprint",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/lotas-werewolf.webp"
  },
  {
    "id": "marike",
    "slug": "marike",
    "name": "Marike",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "great_axe",
    "skills": {
      "blue": [
        "barbarian",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "roll_6_plus_1_die_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "battle_rage",
        "frenzy_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/marike.webp"
  },
  {
    "id": "neto_orash",
    "slug": "neto-orash",
    "name": "Neto Orash",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "sword",
    "skills": {
      "blue": [
        "born_leader",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "tactician"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "swordmaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/neto-orash.webp"
  },
  {
    "id": "otto",
    "slug": "otto",
    "name": "Otto",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "sword",
    "skills": {
      "blue": [
        "taunt",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "is_that_all_youve_got"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/otto.webp"
  },
  {
    "id": "otto_(armored)",
    "slug": "otto-armored",
    "name": "Otto (Armored)",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "sword",
    "skills": {
      "blue": [
        "iron_hide",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "tough"
      ],
      "red": [
        "ironclad_[zombie]",
        "shove",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/otto-armored.webp"
  },
  {
    "id": "rainer",
    "slug": "rainer",
    "name": "Rainer",
    "set": "Comic Book Extras (Road to Hell)",
    "boxSlug": "comic-book-extras-road-to-hell",
    "category": "expansions/comic-book-extras-road-to-hell",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "war_bow",
    "skills": {
      "blue": [
        "marksman",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "point_blank",
        "tactician"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "iron_rain"
      ]
    },
    "imagePath": "/cards/survivors/expansions/comic-book-extras-road-to-hell/rainer.webp"
  },
  {
    "id": "fengbao",
    "slug": "fengbao",
    "name": "Fengbao",
    "set": "Eternal Empire",
    "boxSlug": "eternal-empire",
    "category": "expansions/eternal-empire",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "war_bow_(chi)",
    "skills": {
      "blue": [
        "chi_[skill]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "marksman"
      ]
    },
    "imagePath": "/cards/survivors/expansions/eternal-empire/fengbao.webp"
  },
  {
    "id": "jianrui",
    "slug": "jianrui",
    "name": "Jianrui",
    "set": "Eternal Empire",
    "boxSlug": "eternal-empire",
    "category": "expansions/eternal-empire",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "dragon_lance_(chi)",
    "skills": {
      "blue": [
        "chi_[skill]",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "chi_[skill]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/eternal-empire/jianrui.webp"
  },
  {
    "id": "shao",
    "slug": "shao",
    "name": "Shao",
    "set": "Eternal Empire",
    "boxSlug": "eternal-empire",
    "category": "expansions/eternal-empire",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "halberd_(chi)",
    "skills": {
      "blue": [
        "chi_[skill]",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "chi_[skill]",
        "shove"
      ],
      "red": [
        "chi_[skill]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/eternal-empire/shao.webp"
  },
  {
    "id": "yinying",
    "slug": "yinying",
    "name": "Yinying",
    "set": "Eternal Empire",
    "boxSlug": "eternal-empire",
    "category": "expansions/eternal-empire",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger_(chi)",
    "skills": {
      "blue": [
        "chi_[skill]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "bloodlust_[action]"
      ],
      "red": [
        "chi_[skill]",
        "sprint",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/eternal-empire/yinying.webp"
  },
  {
    "id": "zhi_shen",
    "slug": "zhi-shen",
    "name": "Zhi Shen",
    "set": "Eternal Empire",
    "boxSlug": "eternal-empire",
    "category": "expansions/eternal-empire",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "power_blast_(chi)",
    "skills": {
      "blue": [
        "chi_[skill]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "chi_[skill]",
        "spellcaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/eternal-empire/zhi-shen.webp"
  },
  {
    "id": "zhi_yang",
    "slug": "zhi-yang",
    "name": "Zhi Yang",
    "set": "Eternal Empire",
    "boxSlug": "eternal-empire",
    "category": "expansions/eternal-empire",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "any_enchantment",
    "skills": {
      "blue": [
        "chi_[skill]",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/eternal-empire/zhi-yang.webp"
  },
  {
    "id": "doran",
    "slug": "doran",
    "name": "Doran",
    "set": "Friends and Foes",
    "boxSlug": "friends-and-foes",
    "category": "expansions/friends-and-foes",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "power_wave",
    "skills": {
      "blue": [
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "spellbook"
      ],
      "red": [
        "plus_1_die_[action]",
        "roll_6_plus_1_die_[action]",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/friends-and-foes/doran.webp"
  },
  {
    "id": "kabral",
    "slug": "kabral",
    "name": "Kabral",
    "set": "Friends and Foes",
    "boxSlug": "friends-and-foes",
    "category": "expansions/friends-and-foes",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "heavy_dagger",
    "skills": {
      "blue": [
        "shove"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "barbarian",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/friends-and-foes/kabral.webp"
  },
  {
    "id": "katelyn",
    "slug": "katelyn",
    "name": "Katelyn",
    "set": "Friends and Foes",
    "boxSlug": "friends-and-foes",
    "category": "expansions/friends-and-foes",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic; support",
    "body": "horn_bow",
    "skills": {
      "blue": [
        "brother_in_arms_[game_effect]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "sprint"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "roll_6_plus_1_damage_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/friends-and-foes/katelyn.webp"
  },
  {
    "id": "solveig",
    "slug": "solveig",
    "name": "Solveig",
    "set": "Friends and Foes",
    "boxSlug": "friends-and-foes",
    "category": "expansions/friends-and-foes",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "heavy_sword",
    "skills": {
      "blue": [
        "born_leader"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "bloodlust_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/friends-and-foes/solveig.webp"
  },
  {
    "id": "alghara_steel_sworn",
    "slug": "alghara-steel-sworn",
    "name": "Alghara Steel-Sworn",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "slippery",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "jump"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/alghara-steel-sworn.webp"
  },
  {
    "id": "andrea",
    "slug": "andrea",
    "name": "Andrea",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "taunt"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/andrea.webp"
  },
  {
    "id": "artema",
    "slug": "artema",
    "name": "Artema",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "iron_hide",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "damage_2_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "barbarian"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/artema.webp"
  },
  {
    "id": "badang",
    "slug": "badang",
    "name": "Badang",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "super_strength",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "tough"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "jump"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/badang.webp"
  },
  {
    "id": "byakko_maru",
    "slug": "byakko-maru",
    "name": "Byakko-Maru",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "bloodlust_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "roll_6_plus_1_damage_[action]",
        "escalation_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/byakko-maru.webp"
  },
  {
    "id": "caishen_ye",
    "slug": "caishen-ye",
    "name": "Caishen Ye",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "any_enchantment",
    "skills": {
      "blue": [
        "can_search_more_than_once",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "is_that_all_youve_got"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "escalation_[action]",
        "hoard"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/caishen-ye.webp"
  },
  {
    "id": "cao_ren",
    "slug": "cao-ren",
    "name": "Cao Ren",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "great_sword",
    "skills": {
      "blue": [
        "shove",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "tough"
      ],
      "red": [
        "bloodlust_[action]",
        "damage_2_[action]",
        "iron_hide"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/cao-ren.webp"
  },
  {
    "id": "cirina_black_mantle",
    "slug": "cirina-black-mantle",
    "name": "Cirina Black-Mantle",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "any_enchantment",
    "skills": {
      "blue": [
        "spellcaster",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "lucky"
      ],
      "red": [
        "plus_1_die_[action]",
        "damage_2_[action]",
        "freeze_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/cirina-black-mantle.webp"
  },
  {
    "id": "cristina",
    "slug": "cristina",
    "name": "Cristina",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "power_blast",
    "skills": {
      "blue": [
        "spellcaster",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "marksman"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/cristina.webp"
  },
  {
    "id": "da_qiao",
    "slug": "da-qiao",
    "name": "Da Qiao",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "any_combat_spell",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "ironclad_[zombie]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "ironclad_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/da-qiao.webp"
  },
  {
    "id": "date_masamune",
    "slug": "date-masamune",
    "name": "Date Masamune",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "sword",
    "skills": {
      "blue": [
        "escalation_[action]",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]",
        "born_leader"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/date-masamune.webp"
  },
  {
    "id": "dd",
    "slug": "dd",
    "name": "DD",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "disintegrate",
    "skills": {
      "blue": [
        "bloodlust_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "lucky"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/dd.webp"
  },
  {
    "id": "dian_wei",
    "slug": "dian-wei",
    "name": "Dian Wei",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "halberd",
    "skills": {
      "blue": [
        "plus_1_damage_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "shove"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "escalation_[action]",
        "swordmaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/dian-wei.webp"
  },
  {
    "id": "diao_chan",
    "slug": "diao-chan",
    "name": "Diao Chan",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; support",
    "body": "war_bow",
    "skills": {
      "blue": [
        "taunt",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "marksman"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/diao-chan.webp"
  },
  {
    "id": "gan_ning",
    "slug": "gan-ning",
    "name": "Gan Ning",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "great_axe",
    "skills": {
      "blue": [
        "jump",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "damage_2_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/gan-ning.webp"
  },
  {
    "id": "genghis_khan",
    "slug": "genghis-khan",
    "name": "Genghis Khan",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "any_shield",
    "skills": {
      "blue": [
        "born_leader",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/genghis-khan.webp"
  },
  {
    "id": "haya",
    "slug": "haya",
    "name": "Haya",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "crossbow",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_max_range",
        "marksman"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/haya.webp"
  },
  {
    "id": "honda_takadatsu",
    "slug": "honda-takadatsu",
    "name": "Honda Takadatsu",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "any_polearm",
    "skills": {
      "blue": [
        "lucky",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "regeneration"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/honda-takadatsu.webp"
  },
  {
    "id": "hong_var",
    "slug": "hong-var",
    "name": "Hong Var",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "ice_storm",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "roll_6_plus_1_damage_[action]",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "spellbook"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/hong-var.webp"
  },
  {
    "id": "hua_mulan",
    "slug": "hua-mulan",
    "name": "Hua Mulan",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "jump",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/hua-mulan.webp"
  },
  {
    "id": "ichiro",
    "slug": "ichiro",
    "name": "Ichiro",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "slippery",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/ichiro.webp"
  },
  {
    "id": "jade_empress",
    "slug": "jade-empress",
    "name": "Jade Empress",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "jump",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "hoard"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/jade-empress.webp"
  },
  {
    "id": "jie_ke",
    "slug": "jie-ke",
    "name": "Jie Ke",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "any_enchantment",
    "skills": {
      "blue": [
        "lucky",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "jump"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/jie-ke.webp"
  },
  {
    "id": "jiraiya",
    "slug": "jiraiya",
    "name": "Jiraiya",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "jump",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "lucky"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/jiraiya.webp"
  },
  {
    "id": "kido_maru",
    "slug": "kido-maru",
    "name": "Kido-Maru",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "sword",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "swordmaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "taunt"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/kido-maru.webp"
  },
  {
    "id": "kodai_in",
    "slug": "kodai-in",
    "name": "Kodai-In",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "jump",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "born_leader",
        "damage_2_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "escalation_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/kodai-in.webp"
  },
  {
    "id": "kurokage_maru",
    "slug": "kurokage-maru",
    "name": "Kurokage-Maru",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "katana",
    "skills": {
      "blue": [
        "damage_2_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "hit_run",
        "roll_6_plus_1_damage_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/kurokage-maru.webp"
  },
  {
    "id": "lakshmana",
    "slug": "lakshmana",
    "name": "Lakshmana",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "war_bow",
    "skills": {
      "blue": [
        "brother_in_arms_[game_effect]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "brother_in_arms_[game_effect]",
        "damage_2_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/lakshmana.webp"
  },
  {
    "id": "lu_bu",
    "slug": "lu-bu",
    "name": "Lu Bu",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged",
    "body": "halberd",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/lu-bu.webp"
  },
  {
    "id": "maki",
    "slug": "maki",
    "name": "Maki",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "great_axe",
    "skills": {
      "blue": [
        "taunt",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_damage_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "escalation_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/maki.webp"
  },
  {
    "id": "midoriko",
    "slug": "midoriko",
    "name": "Midoriko",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "any_enchantment",
    "skills": {
      "blue": [
        "shove",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "lucky",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/midoriko.webp"
  },
  {
    "id": "miyamoto_musashi",
    "slug": "miyamoto-musashi",
    "name": "Miyamoto Musashi",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "plus_1_roll_[action]",
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "lucky"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/miyamoto-musashi.webp"
  },
  {
    "id": "mu_guiying",
    "slug": "mu-guiying",
    "name": "Mu Guiying",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic; support",
    "body": "any_enchantment",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/mu-guiying.webp"
  },
  {
    "id": "nezha",
    "slug": "nezha",
    "name": "Nezha",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; support",
    "body": "sprint",
    "skills": {
      "blue": [
        "jump",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/nezha.webp"
  },
  {
    "id": "ohori_tsuruhime",
    "slug": "ohori-tsuruhime",
    "name": "Ohori Tsuruhime",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "war_bow",
    "skills": {
      "blue": [
        "reaper_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "escalation_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "lucky"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/ohori-tsuruhime.webp"
  },
  {
    "id": "okuni",
    "slug": "okuni",
    "name": "Okuni",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "any_enchantment",
    "skills": {
      "blue": [
        "slippery",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]",
        "spellbook"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/okuni.webp"
  },
  {
    "id": "rajaraja_chola",
    "slug": "rajaraja-chola",
    "name": "Rajaraja Chola",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "born_leader",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "shove"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "bloodlust_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/rajaraja-chola.webp"
  },
  {
    "id": "rama",
    "slug": "rama",
    "name": "Rama",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "war_bow",
    "skills": {
      "blue": [
        "roll_6_plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "roll_6_plus_1_damage_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_max_range",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/rama.webp"
  },
  {
    "id": "rebecca",
    "slug": "rebecca",
    "name": "Rebecca",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "any_enchantment",
    "skills": {
      "blue": [
        "choose_any_skill",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "freeze_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "lifesaver"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/rebecca.webp"
  },
  {
    "id": "renart",
    "slug": "renart",
    "name": "Renart",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "power_blast",
    "skills": {
      "blue": [
        "slippery",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_damage_[action]",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/renart.webp"
  },
  {
    "id": "richard",
    "slug": "richard",
    "name": "Richard",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "war_bow",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "damage_2_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_max_range",
        "iron_rain"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/richard.webp"
  },
  {
    "id": "sanada_yukimura",
    "slug": "sanada-yukimura",
    "name": "Sanada Yukimura",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "halberd",
    "skills": {
      "blue": [
        "barbarian",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "lucky"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/sanada-yukimura.webp"
  },
  {
    "id": "sarana_far_sight",
    "slug": "sarana-far-sight",
    "name": "Sarana Far-Sight",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; support",
    "body": "horn_bow",
    "skills": {
      "blue": [
        "plus_1_max_range",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_roll_[action]",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/sarana-far-sight.webp"
  },
  {
    "id": "sha_wujing",
    "slug": "sha-wujing",
    "name": "Sha Wujing",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "any_enchantment",
    "skills": {
      "blue": [
        "hoard",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "bloodlust_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/sha-wujing.webp"
  },
  {
    "id": "she_saihua",
    "slug": "she-saihua",
    "name": "She Saihua",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "any_combat_spell",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "roll_6_plus_1_die_[action]",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/she-saihua.webp"
  },
  {
    "id": "sun_wukong",
    "slug": "sun-wukong",
    "name": "Sun Wukong",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "any_polearm",
    "skills": {
      "blue": [
        "sprint",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "jump"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "lucky",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/sun-wukong.webp"
  },
  {
    "id": "tang_sanzang",
    "slug": "tang-sanzang",
    "name": "Tang Sanzang",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "any_combat_spell",
    "skills": {
      "blue": [
        "damage_2_[action]",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "escalation_[action]",
        "spellbook"
      ],
      "red": [
        "plus_1_roll_[action]",
        "lucky",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/tang-sanzang.webp"
  },
  {
    "id": "the_young_phoenix",
    "slug": "the-young-phoenix",
    "name": "The Young Phoenix",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "any_combat_spell",
    "skills": {
      "blue": [
        "spellbook",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "freeze_[action]",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/the-young-phoenix.webp"
  },
  {
    "id": "tomoe_gozen",
    "slug": "tomoe-gozen",
    "name": "Tomoe Gozen",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "sprint",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "swordmaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/tomoe-gozen.webp"
  },
  {
    "id": "wei_yan",
    "slug": "wei-yan",
    "name": "Wei Yan",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "halberd",
    "skills": {
      "blue": [
        "taunt",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "barbarian",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "escalation_[action]",
        "roll_6_plus_1_damage_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/wei-yan.webp"
  },
  {
    "id": "xiahou_yuan",
    "slug": "xiahou-yuan",
    "name": "Xiahou Yuan",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; support",
    "body": "war_bow",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "damage_2_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "escalation_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/xiahou-yuan.webp"
  },
  {
    "id": "xu_chu",
    "slug": "xu-chu",
    "name": "Xu Chu",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "great_axe",
    "skills": {
      "blue": [
        "shove",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_damage_[action]",
        "roll_6_plus_1_die_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "barbarian",
        "lucky"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/xu-chu.webp"
  },
  {
    "id": "yi_sun_sin",
    "slug": "yi-sun-sin",
    "name": "Yi Sun-Sin",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "sword",
    "skills": {
      "blue": [
        "tough",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "hit_run",
        "roll_6_plus_1_damage_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]",
        "born_leader"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/yi-sun-sin.webp"
  },
  {
    "id": "zhao_yun",
    "slug": "zhao-yun",
    "name": "Zhao Yun",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "any_polearm",
    "skills": {
      "blue": [
        "bloodlust_[action]",
        "close_quarter_master"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/frozen-fortress/zhao-yun.webp"
  },
  {
    "id": "bruce",
    "slug": "bruce",
    "name": "Bruce",
    "set": "Game Night Kit",
    "boxSlug": "game-night-kit",
    "category": "expansions/game-night-kit",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "sword",
    "skills": {
      "blue": [
        "slippery"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "swordmaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "lucky"
      ]
    },
    "imagePath": "/cards/survivors/expansions/game-night-kit/bruce.webp"
  },
  {
    "id": "asim",
    "slug": "asim",
    "name": "Asim",
    "set": "Green Horde",
    "boxSlug": "green-horde",
    "category": "expansions/green-horde",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "curved_dagger",
    "skills": {
      "blue": [
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "spellbook"
      ],
      "red": [
        "plus_1_die_[action]",
        "roll_6_plus_1_die_[action]",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/green-horde/asim.webp"
  },
  {
    "id": "berin",
    "slug": "berin",
    "name": "Berin",
    "set": "Green Horde",
    "boxSlug": "green-horde",
    "category": "expansions/green-horde",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dwarven_axe",
    "skills": {
      "blue": [
        "shove"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "bloodlust_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/green-horde/berin.webp"
  },
  {
    "id": "johannes",
    "slug": "johannes",
    "name": "Johannes",
    "set": "Green Horde",
    "boxSlug": "green-horde",
    "category": "expansions/green-horde",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; support",
    "body": "crossbow",
    "skills": {
      "blue": [
        "transmutation"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_max_range",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/green-horde/johannes.webp"
  },
  {
    "id": "megan",
    "slug": "megan",
    "name": "Megan",
    "set": "Green Horde",
    "boxSlug": "green-horde",
    "category": "expansions/green-horde",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic",
    "body": "speed",
    "skills": {
      "blue": [
        "double_casting"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellbook"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/green-horde/megan.webp"
  },
  {
    "id": "rolf",
    "slug": "rolf",
    "name": "Rolf",
    "set": "Green Horde",
    "boxSlug": "green-horde",
    "category": "expansions/green-horde",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "great_axe",
    "skills": {
      "blue": [
        "bloodlust_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "jump"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "battle_rage",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/green-horde/rolf.webp"
  },
  {
    "id": "seli",
    "slug": "seli",
    "name": "Seli",
    "set": "Green Horde",
    "boxSlug": "green-horde",
    "category": "expansions/green-horde",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "curved_dagger",
    "skills": {
      "blue": [
        "jump"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]",
        "zombie_link"
      ]
    },
    "imagePath": "/cards/survivors/expansions/green-horde/seli.webp"
  },
  {
    "id": "grom",
    "slug": "grom",
    "name": "Grom",
    "set": "Grom and Thalia Box",
    "boxSlug": "grom-and-thalia-box",
    "category": "expansions/grom-and-thalia-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "great_sword",
    "skills": {
      "blue": [
        "barbarian"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_damage_[action]",
        "shove"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "bloodlust_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/grom-and-thalia-box/grom.webp"
  },
  {
    "id": "thalia",
    "slug": "thalia",
    "name": "Thalia",
    "set": "Grom and Thalia Box",
    "boxSlug": "grom-and-thalia-box",
    "category": "expansions/grom-and-thalia-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "bloodlust_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/grom-and-thalia-box/thalia.webp"
  },
  {
    "id": "arnaud",
    "slug": "arnaud",
    "name": "Arnaud",
    "set": "Hero Box-1",
    "boxSlug": "hero-box-1",
    "category": "expansions/hero-box-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "torch",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "iron_hide",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/hero-box-1/arnaud.webp"
  },
  {
    "id": "glynda",
    "slug": "glynda",
    "name": "Glynda",
    "set": "Hero Box-1",
    "boxSlug": "hero-box-1",
    "category": "expansions/hero-box-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "hammer",
    "skills": {
      "blue": [
        "tough"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "iron_hide"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/hero-box-1/glynda.webp"
  },
  {
    "id": "julian",
    "slug": "julian",
    "name": "Julian",
    "set": "Hero Box-1",
    "boxSlug": "hero-box-1",
    "category": "expansions/hero-box-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "hold_your_nose"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_damage_[action]",
        "hit_run"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "jump",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/hero-box-1/julian.webp"
  },
  {
    "id": "sylvia",
    "slug": "sylvia",
    "name": "Sylvia",
    "set": "Hero Box-1",
    "boxSlug": "hero-box-1",
    "category": "expansions/hero-box-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "axe",
    "skills": {
      "blue": [
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "swordmaster",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/hero-box-1/sylvia.webp"
  },
  {
    "id": "tucker",
    "slug": "tucker",
    "name": "Tucker",
    "set": "Hero Box-1",
    "boxSlug": "hero-box-1",
    "category": "expansions/hero-box-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "axe",
    "skills": {
      "blue": [
        "shove"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "lucky",
        "spellcaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "free_reload"
      ]
    },
    "imagePath": "/cards/survivors/expansions/hero-box-1/tucker.webp"
  },
  {
    "id": "homer",
    "slug": "homer",
    "name": "Homer",
    "set": "Homer Box",
    "boxSlug": "homer-box",
    "category": "expansions/homer-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "tactician"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/homer-box/homer.webp"
  },
  {
    "id": "anton_guffen",
    "slug": "anton-guffen",
    "name": "Anton Guffen",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "repulse",
    "skills": {
      "blue": [
        "iron_hide"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_zone_move"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "point_blank",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/anton-guffen.webp"
  },
  {
    "id": "asmodeus",
    "slug": "asmodeus",
    "name": "Asmodeus",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "curved_dagger",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "slippery"
      ],
      "red": [
        "plus_1_damage_[action]",
        "rotten",
        "taunt"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/asmodeus.webp"
  },
  {
    "id": "badger",
    "slug": "badger",
    "name": "Badger",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "healing",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "regeneration",
        "swordmaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_roll_[action]",
        "ironclad_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/badger.webp"
  },
  {
    "id": "billy",
    "slug": "billy",
    "name": "Billy",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "norse_shield",
    "skills": {
      "blue": [
        "lifesaver"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "reaper_[action]",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/billy.webp"
  },
  {
    "id": "brannog",
    "slug": "brannog",
    "name": "Brannog",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dwarven_hammer",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "iron_hide"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "ironclad_[zombie]",
        "tough"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/brannog.webp"
  },
  {
    "id": "brix_moonshine",
    "slug": "brix-moonshine",
    "name": "Brix Moonshine",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic; support",
    "body": "curved_dagger",
    "skills": {
      "blue": [
        "brother_in_arms_[game_effect]",
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "barbarian",
        "mana_rain"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/brix-moonshine.webp"
  },
  {
    "id": "cassius",
    "slug": "cassius",
    "name": "Cassius",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "falchion",
    "skills": {
      "blue": [
        "battle_rage"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "swordmaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "ironclad_[zombie]",
        "iron_hide"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/cassius.webp"
  },
  {
    "id": "countess_ordelia",
    "slug": "countess-ordelia",
    "name": "Countess Ordelia",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; support",
    "body": "hand_crossbow",
    "skills": {
      "blue": [
        "born_leader"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "brother_in_arms_[game_effect]",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_roll_[action]",
        "brother_in_arms_[game_effect]",
        "taunt"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/countess-ordelia.webp"
  },
  {
    "id": "earl_jaimie",
    "slug": "earl-jaimie",
    "name": "Earl Jaimie",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "death_gale",
    "skills": {
      "blue": [
        "zombie_link"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "born_leader",
        "double_casting"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/earl-jaimie.webp"
  },
  {
    "id": "finarton",
    "slug": "finarton",
    "name": "Finarton",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "only_great_axe_or_shield",
    "skills": {
      "blue": [
        "giant",
        "throw"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "reach",
        "slippery"
      ],
      "red": [
        "plus_1_roll_[action]",
        "barbarian",
        "battle_rage"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/finarton.webp"
  },
  {
    "id": "fylguria",
    "slug": "fylguria",
    "name": "Fylguria",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "lightning_ball",
    "skills": {
      "blue": [
        "jump"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "born_leader"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "mana_rain"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/fylguria.webp"
  },
  {
    "id": "gannicus",
    "slug": "gannicus",
    "name": "Gannicus",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "tremor",
    "skills": {
      "blue": [
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "shove"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/gannicus.webp"
  },
  {
    "id": "grayson_grüber",
    "slug": "grayson-gruber",
    "name": "Grayson Grüber",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "death_gale",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "spellbook",
        "spellcaster"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/grayson-gruber.webp"
  },
  {
    "id": "hyg",
    "slug": "hyg",
    "name": "Hyg",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "great_axe",
    "skills": {
      "blue": [
        "brother_in_arms_[game_effect]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "born_leader"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]",
        "swordmaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/hyg.webp"
  },
  {
    "id": "hyld",
    "slug": "hyld",
    "name": "Hyld",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "norse_shield",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "born_leader",
        "lifesaver"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/hyld.webp"
  },
  {
    "id": "jeanne",
    "slug": "jeanne",
    "name": "Jeanne",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dragon_bile",
    "skills": {
      "blue": [
        "born_leader"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "brother_in_arms_[game_effect]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/jeanne.webp"
  },
  {
    "id": "kelsey",
    "slug": "kelsey",
    "name": "Kelsey",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "healing",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "double_casting",
        "spellbook"
      ],
      "red": [
        "plus_1_max_range",
        "plus_1_roll_[action]",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/kelsey.webp"
  },
  {
    "id": "lividia",
    "slug": "lividia",
    "name": "Lividia",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; support",
    "body": "norse_shield",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "marksman"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "lifesaver"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/lividia.webp"
  },
  {
    "id": "lorentz",
    "slug": "lorentz",
    "name": "Lorentz",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "longbow",
    "skills": {
      "blue": [
        "plus_1_max_range"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "marksman"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/lorentz.webp"
  },
  {
    "id": "princess_ayla",
    "slug": "princess-ayla",
    "name": "Princess Ayla",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "tremor",
    "skills": {
      "blue": [
        "super_strength"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "lifesaver"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/princess-ayla.webp"
  },
  {
    "id": "rocco",
    "slug": "rocco",
    "name": "Rocco",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "ghost_sight",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_max_range"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_roll_[action]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/rocco.webp"
  },
  {
    "id": "ryan_john",
    "slug": "ryan-john",
    "name": "Ryan John",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "norse_shield",
    "skills": {
      "blue": [
        "lucky",
        "roll_6_plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "born_leader"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "barbarian",
        "bloodlust_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/ryan-john.webp"
  },
  {
    "id": "sigrun",
    "slug": "sigrun",
    "name": "Sigrun",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "scimitar",
    "skills": {
      "blue": [
        "hit_run"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "charge"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_zone_move"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/sigrun.webp"
  },
  {
    "id": "sir_schwarz",
    "slug": "sir-schwarz",
    "name": "Sir Schwarz",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "norse_sword",
    "skills": {
      "blue": [
        "is_that_all_youve_got"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "regeneration"
      ],
      "red": [
        "plus_1_roll_[action]",
        "charge",
        "iron_hide"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/sir-schwarz.webp"
  },
  {
    "id": "spearhead",
    "slug": "spearhead",
    "name": "Spearhead",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "torch",
    "skills": {
      "blue": [
        "jump"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "ambidextrous",
        "iron_rain"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "frenzy_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/spearhead.webp"
  },
  {
    "id": "the_deathmaster",
    "slug": "the-deathmaster",
    "name": "The Deathmaster",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "great_axe",
    "skills": {
      "blue": [
        "reaper_[action]",
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "barbarian",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/the-deathmaster.webp"
  },
  {
    "id": "the_marquis",
    "slug": "the-marquis",
    "name": "The Marquis",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "falchion",
    "skills": {
      "blue": [
        "jump",
        "swordmaster"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "born_leader"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/the-marquis.webp"
  },
  {
    "id": "thomas",
    "slug": "thomas",
    "name": "Thomas",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "healing",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellcaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/thomas.webp"
  },
  {
    "id": "ygraine",
    "slug": "ygraine",
    "name": "Ygraine",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "norse_sword",
    "skills": {
      "blue": [
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_damage_[action]",
        "bloodlust_[action]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/ygraine.webp"
  },
  {
    "id": "zanzibar",
    "slug": "zanzibar",
    "name": "Zanzibar",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "ghost_sight",
    "skills": {
      "blue": [
        "spellbook",
        "spellcaster"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "born_leader"
      ],
      "red": [
        "plus_1_die_[action]",
        "double_casting",
        "mana_rain"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/zanzibar.webp"
  },
  {
    "id": "zee",
    "slug": "zee",
    "name": "Zee",
    "set": "Horde Box",
    "boxSlug": "horde-box",
    "category": "expansions/horde-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "telekinetic_blast",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "spellbook",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "double_casting",
        "ironclad_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/horde-box/zee.webp"
  },
  {
    "id": "bob",
    "slug": "bob",
    "name": "Bob",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "transmutation",
    "skills": {
      "blue": [
        "lucky"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_roll_[action]",
        "rotten",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/bob.webp"
  },
  {
    "id": "danton",
    "slug": "danton",
    "name": "Danton",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "great_sword",
    "skills": {
      "blue": [
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "born_leader"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/danton.webp"
  },
  {
    "id": "evil_troy",
    "slug": "evil-troy",
    "name": "Evil Troy",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "hand_crossbow",
    "skills": {
      "blue": [
        "free_reload"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "zombie_link"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "rotten",
        "spellbook"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/evil-troy.webp"
  },
  {
    "id": "falstaff",
    "slug": "falstaff",
    "name": "Falstaff",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "great_sword",
    "skills": {
      "blue": [
        "bloodlust_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "regeneration",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/falstaff.webp"
  },
  {
    "id": "gilbert",
    "slug": "gilbert",
    "name": "Gilbert",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "shield",
    "skills": {
      "blue": [
        "iron_hide"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "hit_run"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "barbarian"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/gilbert.webp"
  },
  {
    "id": "hitch",
    "slug": "hitch",
    "name": "Hitch",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "slippery"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "taunt"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/hitch.webp"
  },
  {
    "id": "james",
    "slug": "james",
    "name": "James",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; magic; support",
    "body": "torch",
    "skills": {
      "blue": [
        "search_plus_1_card"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_max_range",
        "spellcaster"
      ],
      "red": [
        "plus_1_roll_[action]",
        "reaper_[action]",
        "spellbook"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/james.webp"
  },
  {
    "id": "lady_faye",
    "slug": "lady-faye",
    "name": "Lady Faye",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "apples",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "lucky"
      ],
      "red": [
        "plus_1_damage_[action]",
        "iron_hide",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/lady-faye.webp"
  },
  {
    "id": "lucas",
    "slug": "lucas",
    "name": "Lucas",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "short_sword",
    "skills": {
      "blue": [
        "born_leader"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "ironclad_[zombie]",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/lucas.webp"
  },
  {
    "id": "montalban",
    "slug": "montalban",
    "name": "Montalban",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "shield",
    "skills": {
      "blue": [
        "hit_run"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "iron_hide"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/montalban.webp"
  },
  {
    "id": "morgan",
    "slug": "morgan",
    "name": "Morgan",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic",
    "body": "lightning_bolt",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_die_[action]"
      ],
      "red": [
        "roll_6_plus_1_die_[action]",
        "roll_6_plus_1_die_[action]",
        "spellbook"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/morgan.webp"
  },
  {
    "id": "mortimer",
    "slug": "mortimer",
    "name": "Mortimer",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "great_sword",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "born_leader"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_roll_[action]",
        "charge"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/mortimer.webp"
  },
  {
    "id": "paul",
    "slug": "paul",
    "name": "Paul",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged",
    "body": "axe",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/paul.webp"
  },
  {
    "id": "piper",
    "slug": "piper",
    "name": "Piper",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/piper.webp"
  },
  {
    "id": "troy",
    "slug": "troy",
    "name": "Troy",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "hand_crossbow",
    "skills": {
      "blue": [
        "free_reload"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "iron_hide"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "spellbook"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/troy.webp"
  },
  {
    "id": "william",
    "slug": "william",
    "name": "William",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "great_sword",
    "skills": {
      "blue": [
        "tough"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "lifesaver"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/william.webp"
  },
  {
    "id": "xuxa",
    "slug": "xuxa",
    "name": "Xuxa",
    "set": "Huntsman Pack",
    "boxSlug": "huntsman-pack",
    "category": "expansions/huntsman-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "longbow",
    "skills": {
      "blue": [
        "super_strength"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "charge"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "barbarian",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/huntsman-pack/xuxa.webp"
  },
  {
    "id": "pharaoh_eddie",
    "slug": "pharaoh-eddie",
    "name": "Pharaoh Eddie",
    "set": "Iron Maiden Pack 1",
    "boxSlug": "iron-maiden-pack-1",
    "category": "expansions/iron-maiden-pack-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; magic; support",
    "body": "fireball",
    "skills": {
      "blue": [
        "powerslave"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellbook"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "born_leader",
        "brother_in_arms_[game_effect]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/iron-maiden-pack-1/pharaoh-eddie.webp"
  },
  {
    "id": "reaper_eddie",
    "slug": "reaper-eddie",
    "name": "Reaper Eddie",
    "set": "Iron Maiden Pack 1",
    "boxSlug": "iron-maiden-pack-1",
    "category": "expansions/iron-maiden-pack-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "reapers_scythe",
    "skills": {
      "blue": [
        "dance_of_death"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "jump",
        "tactician"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]",
        "lucky"
      ]
    },
    "imagePath": "/cards/survivors/expansions/iron-maiden-pack-1/reaper-eddie.webp"
  },
  {
    "id": "mummy_eddie",
    "slug": "mummy-eddie",
    "name": "Mummy Eddie",
    "set": "Iron Maiden Pack 2",
    "boxSlug": "iron-maiden-pack-2",
    "category": "expansions/iron-maiden-pack-2",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "lightning_ball",
    "skills": {
      "blue": [
        "heaven_can_wait"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "ironclad_[zombie]"
      ],
      "red": [
        "bloodlust_[action]",
        "lifesaver",
        "zombie_link"
      ]
    },
    "imagePath": "/cards/survivors/expansions/iron-maiden-pack-2/mummy-eddie.webp"
  },
  {
    "id": "shaman_eddie",
    "slug": "shaman-eddie",
    "name": "Shaman Eddie",
    "set": "Iron Maiden Pack 2",
    "boxSlug": "iron-maiden-pack-2",
    "category": "expansions/iron-maiden-pack-2",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "death_or_glory"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "double_casting",
        "frenzy_[action]",
        "slippery"
      ]
    },
    "imagePath": "/cards/survivors/expansions/iron-maiden-pack-2/shaman-eddie.webp"
  },
  {
    "id": "jennika",
    "slug": "jennika",
    "name": "Jennika",
    "set": "Jennika Box",
    "boxSlug": "jennika-box",
    "category": "expansions/jennika-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "jennikas_tekko_kagi",
    "skills": {
      "blue": [
        "jump",
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "hit_run",
        "turtle_bonus_[skill]"
      ],
      "red": [
        "one_free_turtle_power",
        "reaper_[action]",
        "roll_6_plus_1_damage_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/jennika-box/jennika.webp"
  },
  {
    "id": "beauregard",
    "slug": "beauregard",
    "name": "Beauregard",
    "set": "Knight Pack",
    "boxSlug": "knight-pack",
    "category": "expansions/knight-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "shield",
    "skills": {
      "blue": [
        "collector_[zombie]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "reaper_[action]"
      ],
      "red": [
        "bloodlust_[action]",
        "ironclad_[zombie]",
        "slippery"
      ]
    },
    "imagePath": "/cards/survivors/expansions/knight-pack/beauregard.webp"
  },
  {
    "id": "chauncey",
    "slug": "chauncey",
    "name": "Chauncey",
    "set": "Knight Pack",
    "boxSlug": "knight-pack",
    "category": "expansions/knight-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "bastard_sword",
    "skills": {
      "blue": [
        "swordmaster"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "frenzy_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/knight-pack/chauncey.webp"
  },
  {
    "id": "dr._stormcrow",
    "slug": "dr-stormcrow",
    "name": "Dr. Stormcrow",
    "set": "Knight Pack",
    "boxSlug": "knight-pack",
    "category": "expansions/knight-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "hold_your_nose"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "zombie_link"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/knight-pack/dr-stormcrow.webp"
  },
  {
    "id": "gowan",
    "slug": "gowan",
    "name": "Gowan",
    "set": "Knight Pack",
    "boxSlug": "knight-pack",
    "category": "expansions/knight-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "bastard_sword",
    "skills": {
      "blue": [
        "regeneration"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ],
      "red": [
        "ironclad_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/knight-pack/gowan.webp"
  },
  {
    "id": "gregoire",
    "slug": "gregoire",
    "name": "Gregoire",
    "set": "Knight Pack",
    "boxSlug": "knight-pack",
    "category": "expansions/knight-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "crossbow",
    "skills": {
      "blue": [
        "ironclad_[zombie]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_damage_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]",
        "regeneration"
      ]
    },
    "imagePath": "/cards/survivors/expansions/knight-pack/gregoire.webp"
  },
  {
    "id": "scowl",
    "slug": "scowl",
    "name": "Scowl",
    "set": "Knight Pack",
    "boxSlug": "knight-pack",
    "category": "expansions/knight-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "axe",
    "skills": {
      "blue": [
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "jump"
      ]
    },
    "imagePath": "/cards/survivors/expansions/knight-pack/scowl.webp"
  },
  {
    "id": "annalisa",
    "slug": "annalisa",
    "name": "Annalisa",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "longbow",
    "skills": {
      "blue": [
        "marksman"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_max_range",
        "reaper_[action]",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/annalisa.webp"
  },
  {
    "id": "bertrand",
    "slug": "bertrand",
    "name": "Bertrand",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; support",
    "body": "transmutation",
    "skills": {
      "blue": [
        "slippery"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "free_reload"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]",
        "trick_shot"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/bertrand.webp"
  },
  {
    "id": "brand",
    "slug": "brand",
    "name": "Brand",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "short_sword",
    "skills": {
      "blue": [
        "hit_run"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "born_leader"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "tactician"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/brand.webp"
  },
  {
    "id": "captain_goliath",
    "slug": "captain-goliath",
    "name": "Captain Goliath",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "hammer",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "tactician"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/captain-goliath.webp"
  },
  {
    "id": "ciacco",
    "slug": "ciacco",
    "name": "Ciacco",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "axe",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "lifesaver"
      ],
      "red": [
        "plus_1_damage_[action]",
        "bloodlust_[action]",
        "break_in"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/ciacco.webp"
  },
  {
    "id": "doctor_nadir",
    "slug": "doctor-nadir",
    "name": "Doctor Nadir",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "transmutation",
    "skills": {
      "blue": [
        "spellcaster"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "spellbook"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "mana_rain"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/doctor-nadir.webp"
  },
  {
    "id": "grand_vizier",
    "slug": "grand-vizier",
    "name": "Grand Vizier",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "crocca",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellbook"
      ],
      "red": [
        "plus_1_die_[action]",
        "spellcaster",
        "zombie_link"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/grand-vizier.webp"
  },
  {
    "id": "imperial_messenger",
    "slug": "imperial-messenger",
    "name": "Imperial Messenger",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "healing",
    "skills": {
      "blue": [
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "two_zones_move",
        "brother_in_arms_[game_effect]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "born_leader"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/imperial-messenger.webp"
  },
  {
    "id": "rosencranz",
    "slug": "rosencranz",
    "name": "Rosencranz",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "torch",
    "skills": {
      "blue": [
        "lucky"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "scavenger"
      ],
      "red": [
        "ambidextrous",
        "destiny",
        "lifesaver"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/rosencranz.webp"
  },
  {
    "id": "sir_crumb",
    "slug": "sir-crumb",
    "name": "Sir Crumb",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "shield",
    "skills": {
      "blue": [
        "low_profile"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "brother_in_arms_[game_effect]",
        "iron_hide"
      ],
      "red": [
        "lifesaver",
        "lucky",
        "slippery"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/sir-crumb.webp"
  },
  {
    "id": "sir_percy",
    "slug": "sir-percy",
    "name": "Sir Percy",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "sword",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_damage_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/sir-percy.webp"
  },
  {
    "id": "the_sparrow",
    "slug": "the-sparrow",
    "name": "The Sparrow",
    "set": "La Compagnia della Forca",
    "boxSlug": "la-compagnia-della-forca",
    "category": "expansions/la-compagnia-della-forca",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic",
    "body": "sword",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "spellcaster",
        "tactician"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "reaper_[action]",
        "slippery"
      ]
    },
    "imagePath": "/cards/survivors/expansions/la-compagnia-della-forca/the-sparrow.webp"
  },
  {
    "id": "liam",
    "slug": "liam",
    "name": "Liam",
    "set": "Liam Box",
    "boxSlug": "liam-box",
    "category": "expansions/liam-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "curved_dagger",
    "skills": {
      "blue": [
        "zombie_link"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_damage_[action]",
        "slippery"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "rotten"
      ]
    },
    "imagePath": "/cards/survivors/expansions/liam-box/liam.webp"
  },
  {
    "id": "berko",
    "slug": "berko",
    "name": "Berko",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "any_melee_weapon",
    "skills": {
      "blue": [
        "sprint"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_damage_[action]",
        "jump"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "two_zones_move",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/berko.webp"
  },
  {
    "id": "cassiel",
    "slug": "cassiel",
    "name": "Cassiel",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "any_shield",
    "skills": {
      "blue": [
        "sprint"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "charge"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "shove",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/cassiel.webp"
  },
  {
    "id": "daisy",
    "slug": "daisy",
    "name": "Daisy",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "any_equipment",
    "skills": {
      "blue": [
        "break_in"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "matching_set"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "regeneration",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/daisy.webp"
  },
  {
    "id": "dylan",
    "slug": "dylan",
    "name": "Dylan",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic",
    "body": "any_dagger",
    "skills": {
      "blue": [
        "lucky"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_action",
        "plus_1_damage_[action]",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/dylan.webp"
  },
  {
    "id": "ego",
    "slug": "ego",
    "name": "Ego",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "any_combat_spell",
    "skills": {
      "blue": [
        "spellbook"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "spellcaster"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "two_zones_move"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/ego.webp"
  },
  {
    "id": "father_corvus",
    "slug": "father-corvus",
    "name": "Father Corvus",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "any_dagger",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "collector_[zombie]",
        "roll_6_plus_1_die_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/father-corvus.webp"
  },
  {
    "id": "feydra",
    "slug": "feydra",
    "name": "Feydra",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "any_dagger",
    "skills": {
      "blue": [
        "low_profile"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "hit_run",
        "roll_6_plus_1_die_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "shove",
        "slippery"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/feydra.webp"
  },
  {
    "id": "gera",
    "slug": "gera",
    "name": "Gera",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "any_axe",
    "skills": {
      "blue": [
        "tough"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "iron_hide"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/gera.webp"
  },
  {
    "id": "gheta",
    "slug": "gheta",
    "name": "Gheta",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "any_axe",
    "skills": {
      "blue": [
        "frenzy_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "is_that_all_youve_got"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "charge",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/gheta.webp"
  },
  {
    "id": "harin",
    "slug": "harin",
    "name": "Harin",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "any_sword",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_zone_move",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "ironclad_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/harin.webp"
  },
  {
    "id": "harriet",
    "slug": "harriet",
    "name": "Harriet",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "any_combat_spell",
    "skills": {
      "blue": [
        "spellcaster"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "rotten",
        "zombie_link"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "ironclad_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/harriet.webp"
  },
  {
    "id": "irk",
    "slug": "irk",
    "name": "Irk",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "healing",
    "skills": {
      "blue": [
        "lifesaver"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "mana_rain",
        "spellcaster"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/irk.webp"
  },
  {
    "id": "ivan",
    "slug": "ivan",
    "name": "Ivan",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "any_axe",
    "skills": {
      "blue": [
        "frenzy_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/ivan.webp"
  },
  {
    "id": "jebediah",
    "slug": "jebediah",
    "name": "Jebediah",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "any_equipment",
    "skills": {
      "blue": [
        "sprint"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "free_reload"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "ironclad_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/jebediah.webp"
  },
  {
    "id": "kaylee",
    "slug": "kaylee",
    "name": "Kaylee",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "any_equipment",
    "skills": {
      "blue": [
        "ambidextrous"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "charge",
        "trick_shot"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "shove",
        "slippery"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/kaylee.webp"
  },
  {
    "id": "lyn",
    "slug": "lyn",
    "name": "Lyn",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; support",
    "body": "any_crossbow",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "battle_rage",
        "slippery"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "ironclad_[zombie]",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/lyn.webp"
  },
  {
    "id": "mathrin",
    "slug": "mathrin",
    "name": "Mathrin",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "any_combat_spell",
    "skills": {
      "blue": [
        "roll_6_plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "reaper_[action]",
        "spellcaster"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "ironclad_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/mathrin.webp"
  },
  {
    "id": "mist",
    "slug": "mist",
    "name": "Mist",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "any_dagger",
    "skills": {
      "blue": [
        "break_in"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_zone_move",
        "slippery"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/mist.webp"
  },
  {
    "id": "mortemyr",
    "slug": "mortemyr",
    "name": "Mortemyr",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "any_combat_spell",
    "skills": {
      "blue": [
        "zombie_link"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "rotten",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "ironclad_[zombie]",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/mortemyr.webp"
  },
  {
    "id": "nahias",
    "slug": "nahias",
    "name": "Nahias",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "any_crossbow",
    "skills": {
      "blue": [
        "marksman"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "slippery"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/nahias.webp"
  },
  {
    "id": "riya",
    "slug": "riya",
    "name": "Riya",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "any_sword",
    "skills": {
      "blue": [
        "marksman"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "charge",
        "slippery"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/riya.webp"
  },
  {
    "id": "ryff",
    "slug": "ryff",
    "name": "Ryff",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "any_shield",
    "skills": {
      "blue": [
        "born_leader"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "destiny",
        "lucky"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]",
        "search_plus_1_card"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/ryff.webp"
  },
  {
    "id": "sir_ronen",
    "slug": "sir-ronen",
    "name": "Sir Ronen",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "any_sword",
    "skills": {
      "blue": [
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "ironclad_[zombie]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "regeneration"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/sir-ronen.webp"
  },
  {
    "id": "thalia_md2",
    "slug": "thalia-md2",
    "name": "Thalia MD2",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "healing",
    "skills": {
      "blue": [
        "born_leader"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "slippery",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/thalia-md2.webp"
  },
  {
    "id": "valdis",
    "slug": "valdis",
    "name": "Valdis",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "any_combat_spell",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "hit_run",
        "spellcaster"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "ironclad_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/valdis.webp"
  },
  {
    "id": "victor",
    "slug": "victor",
    "name": "Victor",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "any_shield",
    "skills": {
      "blue": [
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "tough"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "regeneration",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/victor.webp"
  },
  {
    "id": "ygraine_md2",
    "slug": "ygraine-md2",
    "name": "Ygraine MD2",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "any_combat_spell",
    "skills": {
      "blue": [
        "rotten"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "spellcaster",
        "zombie_link"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "ironclad_[zombie]",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/ygraine-md2.webp"
  },
  {
    "id": "zuri",
    "slug": "zuri",
    "name": "Zuri",
    "set": "Massive Darkness 2 Crossover Pack",
    "boxSlug": "massive-darkness-2-crossover-pack",
    "category": "expansions/massive-darkness-2-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "healing",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "shove"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-2-crossover-pack/zuri.webp"
  },
  {
    "id": "ajax",
    "slug": "ajax",
    "name": "Ajax",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "dragon_bile",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "slippery"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "regeneration"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/ajax.webp"
  },
  {
    "id": "azrael",
    "slug": "azrael",
    "name": "Azrael",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "born_leader"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "iron_hide"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/azrael.webp"
  },
  {
    "id": "bjorn_md",
    "slug": "bjorn-md",
    "name": "Bjorn MD",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "short_bow",
    "skills": {
      "blue": [
        "bloodlust_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/bjorn-md.webp"
  },
  {
    "id": "elias",
    "slug": "elias",
    "name": "Elias",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "torch",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "spellbook"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_roll_[action]",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/elias.webp"
  },
  {
    "id": "lilned",
    "slug": "lilned",
    "name": "Lil'Ned",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "hammer",
    "skills": {
      "blue": [
        "reaper_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_damage_[action]",
        "shove"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "frenzy_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/lilned.webp"
  },
  {
    "id": "malleus",
    "slug": "malleus",
    "name": "Malleus",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "healing",
    "skills": {
      "blue": [
        "bloodlust_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "spellbook"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "lucky",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/malleus.webp"
  },
  {
    "id": "mila",
    "slug": "mila",
    "name": "Mila",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "short_bow",
    "skills": {
      "blue": [
        "shove"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "jump"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/mila.webp"
  },
  {
    "id": "moira",
    "slug": "moira",
    "name": "Moira",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "torch",
    "skills": {
      "blue": [
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_damage_[action]",
        "roll_6_plus_1_die_[action]",
        "zombie_link"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/moira.webp"
  },
  {
    "id": "myriam",
    "slug": "myriam",
    "name": "Myriam",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; magic",
    "body": "speed",
    "skills": {
      "blue": [
        "point_blank"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "hit_run",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_max_range",
        "iron_hide"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/myriam.webp"
  },
  {
    "id": "ostara",
    "slug": "ostara",
    "name": "Ostara",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "shield",
    "skills": {
      "blue": [
        "reaper_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "iron_hide"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/ostara.webp"
  },
  {
    "id": "owen",
    "slug": "owen",
    "name": "Owen",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "shield",
    "skills": {
      "blue": [
        "iron_hide"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "taunt"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "regeneration",
        "zombie_link"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/owen.webp"
  },
  {
    "id": "sarah",
    "slug": "sarah",
    "name": "Sarah",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "lifesaver"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "ironclad_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/sarah.webp"
  },
  {
    "id": "sibyl",
    "slug": "sibyl",
    "name": "Sibyl",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "plus_1_zone_move"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_roll_[action]",
        "plus_1_free_[action]_action",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/sibyl.webp"
  },
  {
    "id": "sicarius",
    "slug": "sicarius",
    "name": "Sicarius",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "swordmaster"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_die_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/sicarius.webp"
  },
  {
    "id": "siegfried",
    "slug": "siegfried",
    "name": "Siegfried",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "hammer",
    "skills": {
      "blue": [
        "frenzy_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "taunt"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/siegfried.webp"
  },
  {
    "id": "silence",
    "slug": "silence",
    "name": "Silence",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "lucky"
      ],
      "red": [
        "plus_1_roll_[action]",
        "bloodlust_[action]",
        "slippery"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/silence.webp"
  },
  {
    "id": "sylvan",
    "slug": "sylvan",
    "name": "Sylvan",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "longbow",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "ambidextrous"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/sylvan.webp"
  },
  {
    "id": "valerie",
    "slug": "valerie",
    "name": "Valerie",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "tough"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/valerie.webp"
  },
  {
    "id": "victoria",
    "slug": "victoria",
    "name": "Victoria",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic",
    "body": "healing",
    "skills": {
      "blue": [
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "iron_hide"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "bloodlust_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/victoria.webp"
  },
  {
    "id": "whisper",
    "slug": "whisper",
    "name": "Whisper",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "crossbow",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/whisper.webp"
  },
  {
    "id": "zoe",
    "slug": "zoe",
    "name": "Zoe",
    "set": "Massive Darkness Crossover Pack",
    "boxSlug": "massive-darkness-crossover-pack",
    "category": "expansions/massive-darkness-crossover-pack",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "hammer",
    "skills": {
      "blue": [
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "frenzy_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "barbarian",
        "iron_hide"
      ]
    },
    "imagePath": "/cards/survivors/expansions/massive-darkness-crossover-pack/zoe.webp"
  },
  {
    "id": "north_the_halfling",
    "slug": "north-the-halfling",
    "name": "North the Halfling",
    "set": "North the Halfling Box",
    "boxSlug": "north-the-halfling-box",
    "category": "expansions/north-the-halfling-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "torch",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "slippery"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "lucky"
      ]
    },
    "imagePath": "/cards/survivors/expansions/north-the-halfling-box/north-the-halfling.webp"
  },
  {
    "id": "culnar",
    "slug": "culnar",
    "name": "Cul'Nar",
    "set": "Special Guest Adrian Smith",
    "boxSlug": "special-guest-adrian-smith",
    "category": "expansions/special-guest-adrian-smith",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "shield",
    "skills": {
      "blue": [
        "zombie_link"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "shove"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "bloodlust_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-adrian-smith/culnar.webp"
  },
  {
    "id": "gurbak",
    "slug": "gurbak",
    "name": "Gurbak",
    "set": "Special Guest Adrian Smith",
    "boxSlug": "special-guest-adrian-smith",
    "category": "expansions/special-guest-adrian-smith",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "earthquake_hammer",
    "skills": {
      "blue": [
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "reaper_[action]",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-adrian-smith/gurbak.webp"
  },
  {
    "id": "jorvak",
    "slug": "jorvak",
    "name": "Jorvak",
    "set": "Special Guest Adrian Smith",
    "boxSlug": "special-guest-adrian-smith",
    "category": "expansions/special-guest-adrian-smith",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "ironclad:_zombie_wolfz",
    "skills": {
      "blue": [
        "ironclad_[zombie]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-adrian-smith/jorvak.webp"
  },
  {
    "id": "shakeel",
    "slug": "shakeel",
    "name": "Sha'Keel",
    "set": "Special Guest Adrian Smith",
    "boxSlug": "special-guest-adrian-smith",
    "category": "expansions/special-guest-adrian-smith",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "swordmaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-adrian-smith/shakeel.webp"
  },
  {
    "id": "black_currant",
    "slug": "black-currant",
    "name": "Black Currant",
    "set": "Special Guest Carl Critchlow",
    "boxSlug": "special-guest-carl-critchlow",
    "category": "expansions/special-guest-carl-critchlow",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "great_sword",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "shove"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "iron_hide",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-carl-critchlow/black-currant.webp"
  },
  {
    "id": "persephone",
    "slug": "persephone",
    "name": "Persephone",
    "set": "Special Guest Carl Critchlow",
    "boxSlug": "special-guest-carl-critchlow",
    "category": "expansions/special-guest-carl-critchlow",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "bastard_sword",
    "skills": {
      "blue": [
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-carl-critchlow/persephone.webp"
  },
  {
    "id": "thrud",
    "slug": "thrud",
    "name": "Thrud",
    "set": "Special Guest Carl Critchlow",
    "boxSlug": "special-guest-carl-critchlow",
    "category": "expansions/special-guest-carl-critchlow",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "axe",
    "skills": {
      "blue": [
        "barbarian"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "super_strength"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-carl-critchlow/thrud.webp"
  },
  {
    "id": "brickborn",
    "slug": "brickborn",
    "name": "Brickborn",
    "set": "Special Guest Edouard Guiton",
    "boxSlug": "special-guest-edouard-guiton",
    "category": "expansions/special-guest-edouard-guiton",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "hammer",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "shove"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-edouard-guiton/brickborn.webp"
  },
  {
    "id": "hewelin",
    "slug": "hewelin",
    "name": "Hewelin",
    "set": "Special Guest Edouard Guiton",
    "boxSlug": "special-guest-edouard-guiton",
    "category": "expansions/special-guest-edouard-guiton",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "swordmaster"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "born_leader"
      ],
      "red": [
        "plus_1_roll_[action]",
        "charge",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-edouard-guiton/hewelin.webp"
  },
  {
    "id": "kaila",
    "slug": "kaila",
    "name": "Kaila",
    "set": "Special Guest Edouard Guiton",
    "boxSlug": "special-guest-edouard-guiton",
    "category": "expansions/special-guest-edouard-guiton",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "reaper_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "lucky"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "frenzy_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-edouard-guiton/kaila.webp"
  },
  {
    "id": "shalheira",
    "slug": "shalheira",
    "name": "Shalheira",
    "set": "Special Guest Edouard Guiton",
    "boxSlug": "special-guest-edouard-guiton",
    "category": "expansions/special-guest-edouard-guiton",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "longbow",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "marksman"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-edouard-guiton/shalheira.webp"
  },
  {
    "id": "celia_la_santa",
    "slug": "celia-la-santa",
    "name": "Celia La Santa",
    "set": "Special Guest Gipi",
    "boxSlug": "special-guest-gipi",
    "category": "expansions/special-guest-gipi",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; magic; support",
    "body": "healing",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellcaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "lifesaver"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-gipi/celia-la-santa.webp"
  },
  {
    "id": "donna_carlotta",
    "slug": "donna-carlotta",
    "name": "Donna Carlotta",
    "set": "Special Guest Gipi",
    "boxSlug": "special-guest-gipi",
    "category": "expansions/special-guest-gipi",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "hammer",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "barbarian"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-gipi/donna-carlotta.webp"
  },
  {
    "id": "pipino",
    "slug": "pipino",
    "name": "Pipino",
    "set": "Special Guest Gipi",
    "boxSlug": "special-guest-gipi",
    "category": "expansions/special-guest-gipi",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "great_sword",
    "skills": {
      "blue": [
        "frenzy_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "iron_hide",
        "super_strength"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "is_that_all_youve_got",
        "zombie_link"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-gipi/pipino.webp"
  },
  {
    "id": "the_little_prince",
    "slug": "the-little-prince",
    "name": "The Little Prince",
    "set": "Special Guest Gipi",
    "boxSlug": "special-guest-gipi",
    "category": "expansions/special-guest-gipi",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "sword",
    "skills": {
      "blue": [
        "hit_run"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "taunt"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "ironclad_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-gipi/the-little-prince.webp"
  },
  {
    "id": "cyrine",
    "slug": "cyrine",
    "name": "Cyrine",
    "set": "Special Guest John Howe",
    "boxSlug": "special-guest-john-howe",
    "category": "expansions/special-guest-john-howe",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "dragon_aura",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "spellbook",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-john-howe/cyrine.webp"
  },
  {
    "id": "dravog",
    "slug": "dravog",
    "name": "Dravog",
    "set": "Special Guest John Howe",
    "boxSlug": "special-guest-john-howe",
    "category": "expansions/special-guest-john-howe",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "great_sword",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "blitz"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "regeneration"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-john-howe/dravog.webp"
  },
  {
    "id": "gorvin",
    "slug": "gorvin",
    "name": "Gorvin",
    "set": "Special Guest John Howe",
    "boxSlug": "special-guest-john-howe",
    "category": "expansions/special-guest-john-howe",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "axe",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-john-howe/gorvin.webp"
  },
  {
    "id": "hildir",
    "slug": "hildir",
    "name": "Hildir",
    "set": "Special Guest John Howe",
    "boxSlug": "special-guest-john-howe",
    "category": "expansions/special-guest-john-howe",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "hell_goat",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "rotten"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "spellcaster",
        "zombie_link"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-john-howe/hildir.webp"
  },
  {
    "id": "johrgrund",
    "slug": "johrgrund",
    "name": "Johrgrund",
    "set": "Special Guest Jovem Nerd",
    "boxSlug": "special-guest-jovem-nerd",
    "category": "expansions/special-guest-jovem-nerd",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "hit_run"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "charge"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "frenzy_[action]",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-jovem-nerd/johrgrund.webp"
  },
  {
    "id": "korin",
    "slug": "korin",
    "name": "Korin",
    "set": "Special Guest Jovem Nerd",
    "boxSlug": "special-guest-jovem-nerd",
    "category": "expansions/special-guest-jovem-nerd",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "shield",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "lifesaver"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "iron_hide",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-jovem-nerd/korin.webp"
  },
  {
    "id": "ruff_ghanor",
    "slug": "ruff-ghanor",
    "name": "Ruff Ghanor",
    "set": "Special Guest Jovem Nerd",
    "boxSlug": "special-guest-jovem-nerd",
    "category": "expansions/special-guest-jovem-nerd",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "hammer",
    "skills": {
      "blue": [
        "shove"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "iron_hide"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "lucky",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-jovem-nerd/ruff-ghanor.webp"
  },
  {
    "id": "the_prior",
    "slug": "the-prior",
    "name": "The Prior",
    "set": "Special Guest Jovem Nerd",
    "boxSlug": "special-guest-jovem-nerd",
    "category": "expansions/special-guest-jovem-nerd",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "hammer",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "ironclad_[zombie]",
        "lifesaver"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-jovem-nerd/the-prior.webp"
  },
  {
    "id": "dame_ahelissa",
    "slug": "dame-ahelissa",
    "name": "Dame Ahelissa",
    "set": "Special Guest Karl Kopinski",
    "boxSlug": "special-guest-karl-kopinski",
    "category": "expansions/special-guest-karl-kopinski",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "lifesaver"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "iron_hide",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-karl-kopinski/dame-ahelissa.webp"
  },
  {
    "id": "garuk",
    "slug": "garuk",
    "name": "Garuk",
    "set": "Special Guest Karl Kopinski",
    "boxSlug": "special-guest-karl-kopinski",
    "category": "expansions/special-guest-karl-kopinski",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "axe",
    "skills": {
      "blue": [
        "bloodlust_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "barbarian"
      ],
      "red": [
        "plus_1_die_[action]",
        "shove",
        "taunt"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-karl-kopinski/garuk.webp"
  },
  {
    "id": "marcus",
    "slug": "marcus",
    "name": "Marcus",
    "set": "Special Guest Karl Kopinski",
    "boxSlug": "special-guest-karl-kopinski",
    "category": "expansions/special-guest-karl-kopinski",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; magic; support",
    "body": "invisibility",
    "skills": {
      "blue": [
        "slippery"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "marksman"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "mana_rain"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-karl-kopinski/marcus.webp"
  },
  {
    "id": "ulfo",
    "slug": "ulfo",
    "name": "Ulfo",
    "set": "Special Guest Karl Kopinski",
    "boxSlug": "special-guest-karl-kopinski",
    "category": "expansions/special-guest-karl-kopinski",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "axe",
    "skills": {
      "blue": [
        "born_leader"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-karl-kopinski/ulfo.webp"
  },
  {
    "id": "antha",
    "slug": "antha",
    "name": "Antha",
    "set": "Special Guest Marc Simonetti",
    "boxSlug": "special-guest-marc-simonetti",
    "category": "expansions/special-guest-marc-simonetti",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "healing",
    "skills": {
      "blue": [
        "destiny"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "spellcaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-marc-simonetti/antha.webp"
  },
  {
    "id": "cadence",
    "slug": "cadence",
    "name": "Cadence",
    "set": "Special Guest Marc Simonetti",
    "boxSlug": "special-guest-marc-simonetti",
    "category": "expansions/special-guest-marc-simonetti",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "longbow",
    "skills": {
      "blue": [
        "marksman"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-marc-simonetti/cadence.webp"
  },
  {
    "id": "lady_grimm",
    "slug": "lady-grimm",
    "name": "Lady Grimm",
    "set": "Special Guest Marc Simonetti",
    "boxSlug": "special-guest-marc-simonetti",
    "category": "expansions/special-guest-marc-simonetti",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "hammer",
    "skills": {
      "blue": [
        "shove"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "charge"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "is_that_all_youve_got"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-marc-simonetti/lady-grimm.webp"
  },
  {
    "id": "redcap_rodney",
    "slug": "redcap-rodney",
    "name": "Redcap Rodney",
    "set": "Special Guest Marc Simonetti",
    "boxSlug": "special-guest-marc-simonetti",
    "category": "expansions/special-guest-marc-simonetti",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "axe",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "zombie_link"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-marc-simonetti/redcap-rodney.webp"
  },
  {
    "id": "merieil",
    "slug": "merieil",
    "name": "Merieil",
    "set": "Special Guest Naïade",
    "boxSlug": "special-guest-naiade",
    "category": "expansions/special-guest-naiade",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "transmutation",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellcaster"
      ],
      "red": [
        "iron_rain",
        "mana_rain",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-naiade/merieil.webp"
  },
  {
    "id": "milo",
    "slug": "milo",
    "name": "Milo",
    "set": "Special Guest Naïade",
    "boxSlug": "special-guest-naiade",
    "category": "expansions/special-guest-naiade",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "speed",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "slippery",
        "spellcaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-naiade/milo.webp"
  },
  {
    "id": "ostokar",
    "slug": "ostokar",
    "name": "Ostokar",
    "set": "Special Guest Naïade",
    "boxSlug": "special-guest-naiade",
    "category": "expansions/special-guest-naiade",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "speed",
    "skills": {
      "blue": [
        "zombie_link"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-naiade/ostokar.webp"
  },
  {
    "id": "thundergut",
    "slug": "thundergut",
    "name": "Thundergut",
    "set": "Special Guest Naïade",
    "boxSlug": "special-guest-naiade",
    "category": "expansions/special-guest-naiade",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "hammer",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-naiade/thundergut.webp"
  },
  {
    "id": "alainon",
    "slug": "alainon",
    "name": "Alainon",
    "set": "Special Guest Neal Adams",
    "boxSlug": "special-guest-neal-adams",
    "category": "expansions/special-guest-neal-adams",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "torch",
    "skills": {
      "blue": [
        "hold_your_nose"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "is_that_all_youve_got"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "lucky"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-neal-adams/alainon.webp"
  },
  {
    "id": "golor",
    "slug": "golor",
    "name": "Golor",
    "set": "Special Guest Neal Adams",
    "boxSlug": "special-guest-neal-adams",
    "category": "expansions/special-guest-neal-adams",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "hammer",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-neal-adams/golor.webp"
  },
  {
    "id": "gronstag",
    "slug": "gronstag",
    "name": "Gronstag",
    "set": "Special Guest Neal Adams",
    "boxSlug": "special-guest-neal-adams",
    "category": "expansions/special-guest-neal-adams",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "flaming_great_sword",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "barbarian"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-neal-adams/gronstag.webp"
  },
  {
    "id": "yrina",
    "slug": "yrina",
    "name": "Yrina",
    "set": "Special Guest Neal Adams",
    "boxSlug": "special-guest-neal-adams",
    "category": "expansions/special-guest-neal-adams",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "jump"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-neal-adams/yrina.webp"
  },
  {
    "id": "arnwal",
    "slug": "arnwal",
    "name": "Arnwal",
    "set": "Special Guest Paolo Parente",
    "boxSlug": "special-guest-paolo-parente",
    "category": "expansions/special-guest-paolo-parente",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "jump"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "slippery"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "two_zones_move"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paolo-parente/arnwal.webp"
  },
  {
    "id": "konrad",
    "slug": "konrad",
    "name": "Konrad",
    "set": "Special Guest Paolo Parente",
    "boxSlug": "special-guest-paolo-parente",
    "category": "expansions/special-guest-paolo-parente",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "shield",
    "skills": {
      "blue": [
        "swordmaster"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "frenzy_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paolo-parente/konrad.webp"
  },
  {
    "id": "sköll",
    "slug": "skoll",
    "name": "Sköll",
    "set": "Special Guest Paolo Parente",
    "boxSlug": "special-guest-paolo-parente",
    "category": "expansions/special-guest-paolo-parente",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "great_sword",
    "skills": {
      "blue": [
        "regeneration"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "reaper_[action]",
        "super_strength"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]",
        "iron_hide"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paolo-parente/skoll.webp"
  },
  {
    "id": "undraal",
    "slug": "undraal",
    "name": "Undraal",
    "set": "Special Guest Paolo Parente",
    "boxSlug": "special-guest-paolo-parente",
    "category": "expansions/special-guest-paolo-parente",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "charge"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "born_leader"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "lifesaver"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paolo-parente/undraal.webp"
  },
  {
    "id": "genevieve",
    "slug": "genevieve",
    "name": "Genevieve",
    "set": "Special Guest Paul Bonner",
    "boxSlug": "special-guest-paul-bonner",
    "category": "expansions/special-guest-paul-bonner",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "crossbow",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paul-bonner/genevieve.webp"
  },
  {
    "id": "klom",
    "slug": "klom",
    "name": "Klom",
    "set": "Special Guest Paul Bonner",
    "boxSlug": "special-guest-paul-bonner",
    "category": "expansions/special-guest-paul-bonner",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "axe",
    "skills": {
      "blue": [
        "barbarian"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "super_strength"
      ],
      "red": [
        "bloodlust_[action]",
        "regeneration",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paul-bonner/klom.webp"
  },
  {
    "id": "lord_bazak",
    "slug": "lord-bazak",
    "name": "Lord Bazak",
    "set": "Special Guest Paul Bonner",
    "boxSlug": "special-guest-paul-bonner",
    "category": "expansions/special-guest-paul-bonner",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "great_sword",
    "skills": {
      "blue": [
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "iron_hide"
      ],
      "red": [
        "bloodlust_[action]",
        "roll_6_plus_1_die_[action]",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paul-bonner/lord-bazak.webp"
  },
  {
    "id": "mizar",
    "slug": "mizar",
    "name": "Mizar",
    "set": "Special Guest Paul Bonner",
    "boxSlug": "special-guest-paul-bonner",
    "category": "expansions/special-guest-paul-bonner",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "death_strike",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellbook"
      ],
      "red": [
        "lucky",
        "marksman",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paul-bonner/mizar.webp"
  },
  {
    "id": "carol_black_oak",
    "slug": "carol-black-oak",
    "name": "Carol Black-Oak",
    "set": "Special Guest Paul Bonner 2",
    "boxSlug": "special-guest-paul-bonner-2",
    "category": "expansions/special-guest-paul-bonner-2",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "dwarven_hammer",
    "skills": {
      "blue": [
        "collector_[zombie]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "collector_[zombie]",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "charge",
        "collector_[zombie]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paul-bonner-2/carol-black-oak.webp"
  },
  {
    "id": "kirag",
    "slug": "kirag",
    "name": "Kirag",
    "set": "Special Guest Paul Bonner 2",
    "boxSlug": "special-guest-paul-bonner-2",
    "category": "expansions/special-guest-paul-bonner-2",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; magic; support",
    "body": "dwarven_hammer",
    "skills": {
      "blue": [
        "tactician",
        "no_move_actions"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "born_leader",
        "plus_1_max_range"
      ],
      "red": [
        "brother_in_arms_[game_effect]",
        "brother_in_arms_[game_effect]",
        "brother_in_arms_[game_effect]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paul-bonner-2/kirag.webp"
  },
  {
    "id": "thorg",
    "slug": "thorg",
    "name": "Thorg",
    "set": "Special Guest Paul Bonner 2",
    "boxSlug": "special-guest-paul-bonner-2",
    "category": "expansions/special-guest-paul-bonner-2",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "dragon_bile",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "carries_kirag"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "jump",
        "slippery"
      ],
      "red": [
        "brother_in_arms_[game_effect]",
        "brother_in_arms_[game_effect]",
        "brother_in_arms_[game_effect]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paul-bonner-2/thorg.webp"
  },
  {
    "id": "tola",
    "slug": "tola",
    "name": "Tola",
    "set": "Special Guest Paul Bonner 2",
    "boxSlug": "special-guest-paul-bonner-2",
    "category": "expansions/special-guest-paul-bonner-2",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "norse_shield",
    "skills": {
      "blue": [
        "plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "barbarian",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-paul-bonner-2/tola.webp"
  },
  {
    "id": "birmbauer",
    "slug": "birmbauer",
    "name": "Birmbauer",
    "set": "Special Guest Sean A. Murray",
    "boxSlug": "special-guest-sean-a-murray",
    "category": "expansions/special-guest-sean-a-murray",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "lightning_ball",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_max_range"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "point_blank"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-sean-a-murray/birmbauer.webp"
  },
  {
    "id": "kendra",
    "slug": "kendra",
    "name": "Kendra",
    "set": "Special Guest Sean A. Murray",
    "boxSlug": "special-guest-sean-a-murray",
    "category": "expansions/special-guest-sean-a-murray",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic; support",
    "body": "telekinetic_blast",
    "skills": {
      "blue": [
        "slippery"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-sean-a-murray/kendra.webp"
  },
  {
    "id": "spellbones",
    "slug": "spellbones",
    "name": "Spellbones",
    "set": "Special Guest Sean A. Murray",
    "boxSlug": "special-guest-sean-a-murray",
    "category": "expansions/special-guest-sean-a-murray",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "ghost_sight",
    "skills": {
      "blue": [
        "lucky"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "zombie_link"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]",
        "rotten"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-sean-a-murray/spellbones.webp"
  },
  {
    "id": "azure",
    "slug": "azure",
    "name": "Azure",
    "set": "Special Guest Stefan Kopinski",
    "boxSlug": "special-guest-stefan-kopinski",
    "category": "expansions/special-guest-stefan-kopinski",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "longbow",
    "skills": {
      "blue": [
        "swordmaster"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "hit_run",
        "reaper_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-stefan-kopinski/azure.webp"
  },
  {
    "id": "gaak",
    "slug": "gaak",
    "name": "Gaak",
    "set": "Special Guest Stefan Kopinski",
    "boxSlug": "special-guest-stefan-kopinski",
    "category": "expansions/special-guest-stefan-kopinski",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "short_sword",
    "skills": {
      "blue": [
        "reaper_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "hit_run",
        "rotten"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-stefan-kopinski/gaak.webp"
  },
  {
    "id": "the_blackheart",
    "slug": "the-blackheart",
    "name": "The Blackheart",
    "set": "Special Guest Stefan Kopinski",
    "boxSlug": "special-guest-stefan-kopinski",
    "category": "expansions/special-guest-stefan-kopinski",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "invisibility",
    "skills": {
      "blue": [
        "zombie_link"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "is_that_all_youve_got"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "reaper_[action]",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-stefan-kopinski/the-blackheart.webp"
  },
  {
    "id": "ysabel",
    "slug": "ysabel",
    "name": "Ysabel",
    "set": "Special Guest Stefan Kopinski",
    "boxSlug": "special-guest-stefan-kopinski",
    "category": "expansions/special-guest-stefan-kopinski",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "axe",
    "skills": {
      "blue": [
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_damage_[action]",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "taunt"
      ]
    },
    "imagePath": "/cards/survivors/expansions/special-guest-stefan-kopinski/ysabel.webp"
  },
  {
    "id": "cheetara",
    "slug": "cheetara",
    "name": "Cheetara",
    "set": "ThunderCats Pack 1",
    "boxSlug": "thundercats-pack-1",
    "category": "expansions/thundercats-pack-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "cheetaras_bo_staff",
    "skills": {
      "blue": [
        "sprint"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "blitz",
        "charge"
      ],
      "red": [
        "two_zones_move",
        "slippery",
        "zombie_link"
      ]
    },
    "imagePath": "/cards/survivors/expansions/thundercats-pack-1/cheetara.webp"
  },
  {
    "id": "lion_o",
    "slug": "lion-o",
    "name": "Lion-O",
    "set": "ThunderCats Pack 1",
    "boxSlug": "thundercats-pack-1",
    "category": "expansions/thundercats-pack-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "sword_of_omens_or_claw_shield",
    "skills": {
      "blue": [
        "born_leader"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "destiny",
        "roll_6_plus_1_die_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]",
        "shove"
      ]
    },
    "imagePath": "/cards/survivors/expansions/thundercats-pack-1/lion-o.webp"
  },
  {
    "id": "slithe",
    "slug": "slithe",
    "name": "Slithe",
    "set": "ThunderCats Pack 1",
    "boxSlug": "thundercats-pack-1",
    "category": "expansions/thundercats-pack-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "slithes_battleaxe",
    "skills": {
      "blue": [
        "born_leader"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_roll_[action]",
        "bloodlust_[action]"
      ],
      "red": [
        "charge",
        "frenzy_[action]",
        "barbarian"
      ]
    },
    "imagePath": "/cards/survivors/expansions/thundercats-pack-1/slithe.webp"
  },
  {
    "id": "snarf",
    "slug": "snarf",
    "name": "Snarf",
    "set": "ThunderCats Pack 1",
    "boxSlug": "thundercats-pack-1",
    "category": "expansions/thundercats-pack-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "shield",
    "skills": {
      "blue": [
        "hold_your_nose"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "brother_in_arms_[game_effect]",
        "slippery"
      ],
      "red": [
        "lifesaver",
        "lucky",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/thundercats-pack-1/snarf.webp"
  },
  {
    "id": "april_oneil",
    "slug": "april-oneil",
    "name": "April O'Neil",
    "set": "TMNT Timecrash",
    "boxSlug": "tmnt-timecrash",
    "category": "expansions/tmnt-timecrash",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "aprils_harp",
    "skills": {
      "blue": [
        "starts_with_[equipment]",
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "spellcaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "spellbook"
      ]
    },
    "imagePath": "/cards/survivors/expansions/tmnt-timecrash/april-oneil.webp"
  },
  {
    "id": "casey_jones",
    "slug": "casey-jones",
    "name": "Casey Jones",
    "set": "TMNT Timecrash",
    "boxSlug": "tmnt-timecrash",
    "category": "expansions/tmnt-timecrash",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "caseys_hockey_stick",
    "skills": {
      "blue": [
        "starts_with_[equipment]",
        "improvised_weapon_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "shove"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "jump"
      ]
    },
    "imagePath": "/cards/survivors/expansions/tmnt-timecrash/casey-jones.webp"
  },
  {
    "id": "donatello",
    "slug": "donatello",
    "name": "Donatello",
    "set": "TMNT Timecrash",
    "boxSlug": "tmnt-timecrash",
    "category": "expansions/tmnt-timecrash",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "donatellos_bo_staff",
    "skills": {
      "blue": [
        "starts_with_[equipment]",
        "transmutation"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "turtle_bonus_[skill]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "turtle_focus_plus_3_dice_combat"
      ]
    },
    "imagePath": "/cards/survivors/expansions/tmnt-timecrash/donatello.webp"
  },
  {
    "id": "leonardo",
    "slug": "leonardo",
    "name": "Leonardo",
    "set": "TMNT Timecrash",
    "boxSlug": "tmnt-timecrash",
    "category": "expansions/tmnt-timecrash",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "leonardos_ninjatos",
    "skills": {
      "blue": [
        "starts_with_[equipment]",
        "brother_in_arms_[game_effect]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "sprint",
        "turtle_bonus_[skill]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "turtle_focus_plus_2_dice_roll_combat"
      ]
    },
    "imagePath": "/cards/survivors/expansions/tmnt-timecrash/leonardo.webp"
  },
  {
    "id": "michelangelo",
    "slug": "michelangelo",
    "name": "Michelangelo",
    "set": "TMNT Timecrash",
    "boxSlug": "tmnt-timecrash",
    "category": "expansions/tmnt-timecrash",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "michelangelos_nunchakus",
    "skills": {
      "blue": [
        "starts_with_[equipment]",
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "turtle_bonus_[skill]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "lucky",
        "turtle_focus_plus_3_dice_combat"
      ]
    },
    "imagePath": "/cards/survivors/expansions/tmnt-timecrash/michelangelo.webp"
  },
  {
    "id": "raphael",
    "slug": "raphael",
    "name": "Raphael",
    "set": "TMNT Timecrash",
    "boxSlug": "tmnt-timecrash",
    "category": "expansions/tmnt-timecrash",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "raphaels_sai",
    "skills": {
      "blue": [
        "starts_with_[equipment]",
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "turtle_bonus_[skill]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "barbarian",
        "turtle_focus_damage_3_combat"
      ]
    },
    "imagePath": "/cards/survivors/expansions/tmnt-timecrash/raphael.webp"
  },
  {
    "id": "splinter",
    "slug": "splinter",
    "name": "Splinter",
    "set": "TMNT Timecrash",
    "boxSlug": "tmnt-timecrash",
    "category": "expansions/tmnt-timecrash",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "splinters_cane",
    "skills": {
      "blue": [
        "starts_with_[equipment]",
        "hit_run"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_damage_[action]",
        "turtle_power_2_for_1"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_roll_[action]",
        "one_free_turtle_power"
      ]
    },
    "imagePath": "/cards/survivors/expansions/tmnt-timecrash/splinter.webp"
  },
  {
    "id": "miyamoto_usagi",
    "slug": "miyamoto-usagi",
    "name": "Miyamoto Usagi",
    "set": "Usagi Yojimbo Box",
    "boxSlug": "usagi-yojimbo-box",
    "category": "expansions/usagi-yojimbo-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "katana",
    "skills": {
      "blue": [
        "plus_1_roll_[action]",
        "starts_with_[equipment]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "hit_run",
        "jump"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/usagi-yojimbo-box/miyamoto-usagi.webp"
  },
  {
    "id": "cao_cao",
    "slug": "cao-cao",
    "name": "Cao Cao",
    "set": "Warlords of the Middle Kingdom",
    "boxSlug": "warlords-of-the-middle-kingdom",
    "category": "expansions/warlords-of-the-middle-kingdom",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "zombie_link",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "taunt"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "hit_run"
      ]
    },
    "imagePath": "/cards/survivors/expansions/warlords-of-the-middle-kingdom/cao-cao.webp"
  },
  {
    "id": "dragomir",
    "slug": "dragomir",
    "name": "Dragomir",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "crossbow",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "range_plus_2_[skill]"
      ],
      "red": [
        "plus_1_roll_[action]",
        "escalation_[action]",
        "iron_hide"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/dragomir.webp"
  },
  {
    "id": "dragomir_ee",
    "slug": "dragomir-ee",
    "name": "Dragomir EE",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "crossbow_(chi)",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "range_plus_2_[skill]"
      ],
      "red": [
        "plus_1_roll_[action]",
        "escalation_[action]",
        "iron_hide"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/dragomir-ee.webp"
  },
  {
    "id": "jenia",
    "slug": "jenia",
    "name": "Jenia",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "horn_bow",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "chi_[skill]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_roll_[action]",
        "iron_hide",
        "chi_[skill]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/jenia.webp"
  },
  {
    "id": "jenia_ee",
    "slug": "jenia-ee",
    "name": "Jenia EE",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "horn_bow_(chi)",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "chi_[skill]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_roll_[action]",
        "iron_hide",
        "chi_[skill]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/jenia-ee.webp"
  },
  {
    "id": "lorna",
    "slug": "lorna",
    "name": "Lorna",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic; support",
    "body": "spear",
    "skills": {
      "blue": [
        "search_2_cards",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "born_leader"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/lorna.webp"
  },
  {
    "id": "lorna_ee",
    "slug": "lorna-ee",
    "name": "Lorna EE",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic; support",
    "body": "spear",
    "skills": {
      "blue": [
        "search_2_cards",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "born_leader"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/lorna-ee.webp"
  },
  {
    "id": "ogon",
    "slug": "ogon",
    "name": "Ogon",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "combat_shield",
    "skills": {
      "blue": [
        "search_2_cards",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "chi_[skill]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "born_leader",
        "chi_[skill]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/ogon.webp"
  },
  {
    "id": "ogon_ee",
    "slug": "ogon-ee",
    "name": "Ogon EE",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "combat_shield",
    "skills": {
      "blue": [
        "search_2_cards",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "chi_[skill]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "born_leader",
        "chi_[skill]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/ogon-ee.webp"
  },
  {
    "id": "sarnaï",
    "slug": "sarnai",
    "name": "Sarnaï",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "ice_storm",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "freeze_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/sarnai.webp"
  },
  {
    "id": "sarnaï_ee",
    "slug": "sarnai-ee",
    "name": "Sarnaï EE",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "ice_storm",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "freeze_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "super_strength"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/sarnai-ee.webp"
  },
  {
    "id": "yasuke",
    "slug": "yasuke",
    "name": "Yasuke",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "katana",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "freeze_[action]"
      ],
      "red": [
        "chi_[skill]",
        "chi_[skill]",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/yasuke.webp"
  },
  {
    "id": "yasuke_ee",
    "slug": "yasuke-ee",
    "name": "Yasuke EE",
    "set": "White Death",
    "boxSlug": "white-death",
    "category": "expansions/white-death",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "katana_(chi)",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "freeze_[action]"
      ],
      "red": [
        "chi_[skill]",
        "chi_[skill]",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": "/cards/survivors/expansions/white-death/yasuke-ee.webp"
  },
  {
    "id": "willow",
    "slug": "willow",
    "name": "Willow",
    "set": "Willow Box",
    "boxSlug": "willow-box",
    "category": "expansions/willow-box",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "longbow",
    "skills": {
      "blue": [
        "plus_1_roll_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "hit_run"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/willow-box/willow.webp"
  },
  {
    "id": "ariane",
    "slug": "ariane",
    "name": "Ariane",
    "set": "Wulfsburg",
    "boxSlug": "wulfsburg",
    "category": "expansions/wulfsburg",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "crossbow",
    "skills": {
      "blue": [
        "jump"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_roll_[action]",
        "spellcaster"
      ]
    },
    "imagePath": "/cards/survivors/expansions/wulfsburg/ariane.webp"
  },
  {
    "id": "karl",
    "slug": "karl",
    "name": "Karl",
    "set": "Wulfsburg",
    "boxSlug": "wulfsburg",
    "category": "expansions/wulfsburg",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic",
    "body": "fireball",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_max_range",
        "marksman"
      ]
    },
    "imagePath": "/cards/survivors/expansions/wulfsburg/karl.webp"
  },
  {
    "id": "morrigan",
    "slug": "morrigan",
    "name": "Morrigan",
    "set": "Wulfsburg",
    "boxSlug": "wulfsburg",
    "category": "expansions/wulfsburg",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "dagger",
    "skills": {
      "blue": [
        "reaper_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellcaster"
      ],
      "red": [
        "plus_1_damage_[action]",
        "plus_1_roll_[action]",
        "bloodlust_[action]"
      ]
    },
    "imagePath": "/cards/survivors/expansions/wulfsburg/morrigan.webp"
  },
  {
    "id": "theo",
    "slug": "theo",
    "name": "Theo",
    "set": "Wulfsburg",
    "boxSlug": "wulfsburg",
    "category": "expansions/wulfsburg",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; support",
    "body": "sword",
    "skills": {
      "blue": [
        "sprint"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_roll_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "charge",
        "marksman"
      ]
    },
    "imagePath": "/cards/survivors/expansions/wulfsburg/theo.webp"
  },
  {
    "id": "alrakis",
    "slug": "alrakis",
    "name": "Alrakis",
    "set": "Celestial Knights",
    "boxSlug": "celestial-knights",
    "category": "expansions/celestial-knights",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "only_armor",
    "skills": {
      "blue": [
        "iron_hide"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]",
        "shove"
      ]
    },
    "imagePath": null
  },
  {
    "id": "avenging_princess_stellar",
    "slug": "avenging-princess-stellar",
    "name": "Avenging Princess Stellar",
    "set": "Celestial Knights",
    "boxSlug": "celestial-knights",
    "category": "expansions/celestial-knights",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "only_armor",
    "skills": {
      "blue": [
        "born_leader"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "brother_in_arms_[game_effect]",
        "hit_run"
      ],
      "red": [
        "plus_1_action",
        "plus_1_roll_[action]",
        "brother_in_arms_[game_effect]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "eridan",
    "slug": "eridan",
    "name": "Eridan",
    "set": "Celestial Knights",
    "boxSlug": "celestial-knights",
    "category": "expansions/celestial-knights",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "only_armor",
    "skills": {
      "blue": [
        "taunt"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_damage_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "spellcaster"
      ]
    },
    "imagePath": null
  },
  {
    "id": "markan",
    "slug": "markan",
    "name": "Markan",
    "set": "Celestial Knights",
    "boxSlug": "celestial-knights",
    "category": "expansions/celestial-knights",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "only_armor",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "barbarian"
      ]
    },
    "imagePath": null
  },
  {
    "id": "mirak",
    "slug": "mirak",
    "name": "Mirak",
    "set": "Celestial Knights",
    "boxSlug": "celestial-knights",
    "category": "expansions/celestial-knights",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "only_armor",
    "skills": {
      "blue": [
        "lifesaver"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "escalation_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "close_quarter_master",
        "super_strength"
      ]
    },
    "imagePath": null
  },
  {
    "id": "sadir",
    "slug": "sadir",
    "name": "Sadir",
    "set": "Celestial Knights",
    "boxSlug": "celestial-knights",
    "category": "expansions/celestial-knights",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "only_armor",
    "skills": {
      "blue": [
        "roll_6_plus_1_damage_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "slippery"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_max_range",
        "plus_1_roll_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "huang_gai",
    "slug": "huang-gai",
    "name": "Huang Gai",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "great_sword",
    "skills": {
      "blue": [
        "damage_2_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "escalation_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]",
        "shove"
      ]
    },
    "imagePath": null
  },
  {
    "id": "huang_zhong",
    "slug": "huang-zhong",
    "name": "Huang Zhong",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "war_bow",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "marksman"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "escalation_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "inugami",
    "slug": "inugami",
    "name": "Inugami",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "sword",
    "skills": {
      "blue": [
        "regeneration",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "damage_2_[action]",
        "escalation_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "komatsuhime",
    "slug": "komatsuhime",
    "name": "Komatsuhime",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; support",
    "body": "war_bow",
    "skills": {
      "blue": [
        "freeze_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_max_range"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "escalation_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "kotahi",
    "slug": "kotahi",
    "name": "Kotahi",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "combat_shield",
    "skills": {
      "blue": [
        "taunt",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_damage_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "escalation_[action]",
        "jump"
      ]
    },
    "imagePath": null
  },
  {
    "id": "lapu_lapu",
    "slug": "lapu-lapu",
    "name": "Lapu Lapu",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "shove",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "taunt"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "escalation_[action]",
        "freeze_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "ma_chao",
    "slug": "ma-chao",
    "name": "Ma Chao",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "guisarme",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "charge"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "maeda_matsu",
    "slug": "maeda-matsu",
    "name": "Maeda Matsu",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; magic; support",
    "body": "great_sword",
    "skills": {
      "blue": [
        "sprint",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellcaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "spellbook"
      ]
    },
    "imagePath": null
  },
  {
    "id": "marquis_of_mao",
    "slug": "marquis-of-mao",
    "name": "Marquis of Mao",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "dagger",
    "skills": {
      "blue": [
        "improvised_weapon_[action]",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "damage_2_[action]",
        "jump"
      ]
    },
    "imagePath": null
  },
  {
    "id": "meili",
    "slug": "meili",
    "name": "Meili",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "horn_bow",
    "skills": {
      "blue": [
        "hit_run",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "point_blank"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "damage_2_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "saika_magicoichi",
    "slug": "saika-magicoichi",
    "name": "Saika magicoichi",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "horn_bow",
    "skills": {
      "blue": [
        "plus_1_max_range",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_damage_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "hit_run",
        "lucky"
      ]
    },
    "imagePath": null
  },
  {
    "id": "sun_quan",
    "slug": "sun-quan",
    "name": "Sun Quan",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "sword",
    "skills": {
      "blue": [
        "reaper_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "damage_2_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "barbarian"
      ]
    },
    "imagePath": null
  },
  {
    "id": "sun_tzu",
    "slug": "sun-tzu",
    "name": "Sun Tzu",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "any_combat_spell",
    "skills": {
      "blue": [
        "brother_in_arms_[game_effect]",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "brother_in_arms_[game_effect]",
        "lucky"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "suzuka_gozen",
    "slug": "suzuka-gozen",
    "name": "Suzuka Gozen",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "slippery",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "reaper_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_zone_move",
        "spellcaster"
      ]
    },
    "imagePath": null
  },
  {
    "id": "uesugi_aya",
    "slug": "uesugi-aya",
    "name": "Uesugi Aya",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "any_enchantment",
    "skills": {
      "blue": [
        "spellbook",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "damage_2_[action]",
        "double_casting"
      ]
    },
    "imagePath": null
  },
  {
    "id": "zuo_ci",
    "slug": "zuo-ci",
    "name": "Zuo Ci",
    "set": "Frozen Fortress",
    "boxSlug": "frozen-fortress",
    "category": "expansions/frozen-fortress",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "sprint",
    "skills": {
      "blue": [
        "spellbook",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "escalation_[action]",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "roll_6_plus_1_damage_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "samurai_eddie",
    "slug": "samurai-eddie",
    "name": "Samurai Eddie",
    "set": "Iron Maiden Pack 1",
    "boxSlug": "iron-maiden-pack-1",
    "category": "expansions/iron-maiden-pack-1",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "maiden_japan",
    "skills": {
      "blue": [
        "flash_of_the_blade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "taunt"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "reaper_[action]",
        "slippery"
      ]
    },
    "imagePath": null
  },
  {
    "id": "jackalman",
    "slug": "jackalman",
    "name": "Jackalman",
    "set": "ThunderCats Pack 2",
    "boxSlug": "thundercats-pack-2",
    "category": "expansions/thundercats-pack-2",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; support",
    "body": "axe",
    "skills": {
      "blue": [
        "plus_1_die_[action]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "brother_in_arms_[game_effect]",
        "charge"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]",
        "shove"
      ]
    },
    "imagePath": null
  },
  {
    "id": "panthro",
    "slug": "panthro",
    "name": "Panthro",
    "set": "ThunderCats Pack 2",
    "boxSlug": "thundercats-pack-2",
    "category": "expansions/thundercats-pack-2",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "panthros_nunchuck",
    "skills": {
      "blue": [
        "tough"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "battle_rage",
        "taunt"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "ironclad_[zombie]",
        "super_strength"
      ]
    },
    "imagePath": null
  },
  {
    "id": "tygra",
    "slug": "tygra",
    "name": "Tygra",
    "set": "ThunderCats Pack 2",
    "boxSlug": "thundercats-pack-2",
    "category": "expansions/thundercats-pack-2",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged; magic; support",
    "body": "tygras_bolo_whip",
    "skills": {
      "blue": [
        "tactician"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_max_range",
        "double_casting"
      ],
      "red": [
        "plus_1_roll_[action]",
        "shove",
        "spellcaster"
      ]
    },
    "imagePath": null
  },
  {
    "id": "wilykat",
    "slug": "wilykat",
    "name": "WilyKat",
    "set": "ThunderCats Pack 2",
    "boxSlug": "thundercats-pack-2",
    "category": "expansions/thundercats-pack-2",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "kits_and_kats_bombs_and_capsules",
    "skills": {
      "blue": [
        "hit_run"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "low_profile",
        "marksman"
      ],
      "red": [
        "two_zones_move",
        "slippery",
        "zombie_link"
      ]
    },
    "imagePath": null
  },
  {
    "id": "wilykit",
    "slug": "wilykit",
    "name": "WilyKit",
    "set": "ThunderCats Pack 2",
    "boxSlug": "thundercats-pack-2",
    "category": "expansions/thundercats-pack-2",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "kits_and_kats_bombs_and_capsules",
    "skills": {
      "blue": [
        "low_profile"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "sprint",
        "trick_shot"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "slippery"
      ]
    },
    "imagePath": null
  },
  {
    "id": "homare",
    "slug": "homare",
    "name": "Homare",
    "set": "Virtues of Bushido",
    "boxSlug": "virtues-of-bushido",
    "category": "expansions/virtues-of-bushido",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "katana",
    "skills": {
      "blue": [
        "shove",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": null
  },
  {
    "id": "isamu",
    "slug": "isamu",
    "name": "Isamu",
    "set": "Virtues of Bushido",
    "boxSlug": "virtues-of-bushido",
    "category": "expansions/virtues-of-bushido",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "katana",
    "skills": {
      "blue": [
        "damage_2_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_damage_[action]",
        "shove"
      ]
    },
    "imagePath": null
  },
  {
    "id": "jin",
    "slug": "jin",
    "name": "Jin",
    "set": "Virtues of Bushido",
    "boxSlug": "virtues-of-bushido",
    "category": "expansions/virtues-of-bushido",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "katana",
    "skills": {
      "blue": [
        "plus_1_free_[action]_action",
        "guards_evade"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "hit_run"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "escalation_[action]",
        "jump"
      ]
    },
    "imagePath": null
  },
  {
    "id": "makoto",
    "slug": "makoto",
    "name": "Makoto",
    "set": "Virtues of Bushido",
    "boxSlug": "virtues-of-bushido",
    "category": "expansions/virtues-of-bushido",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "katana",
    "skills": {
      "blue": [
        "hold_your_nose",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "is_that_all_youve_got"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "jump",
        "lucky"
      ]
    },
    "imagePath": null
  },
  {
    "id": "rei",
    "slug": "rei",
    "name": "Rei",
    "set": "Virtues of Bushido",
    "boxSlug": "virtues-of-bushido",
    "category": "expansions/virtues-of-bushido",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "katana",
    "skills": {
      "blue": [
        "plus_1_roll_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "swordmaster"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "bloodlust_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "tadashi",
    "slug": "tadashi",
    "name": "Tadashi",
    "set": "Virtues of Bushido",
    "boxSlug": "virtues-of-bushido",
    "category": "expansions/virtues-of-bushido",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged",
    "body": "katana",
    "skills": {
      "blue": [
        "marksman",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "damage_2_[action]",
        "damage_2_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "yoshitada",
    "slug": "yoshitada",
    "name": "Yoshitada",
    "set": "Virtues of Bushido",
    "boxSlug": "virtues-of-bushido",
    "category": "expansions/virtues-of-bushido",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "katana",
    "skills": {
      "blue": [
        "escalation_[action]",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "guan_yu",
    "slug": "guan-yu",
    "name": "Guan Yu",
    "set": "Warlords of the Middle Kingdom",
    "boxSlug": "warlords-of-the-middle-kingdom",
    "category": "expansions/warlords-of-the-middle-kingdom",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "guisarme",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "escalation_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "damage_2_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "liu_bei",
    "slug": "liu-bei",
    "name": "Liu Bei",
    "set": "Warlords of the Middle Kingdom",
    "boxSlug": "warlords-of-the-middle-kingdom",
    "category": "expansions/warlords-of-the-middle-kingdom",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "sword",
    "skills": {
      "blue": [
        "brother_in_arms_[game_effect]",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "shove"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "brother_in_arms_[game_effect]",
        "roll_6_plus_1_damage_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "sima_yi",
    "slug": "sima-yi",
    "name": "Sima Yi",
    "set": "Warlords of the Middle Kingdom",
    "boxSlug": "warlords-of-the-middle-kingdom",
    "category": "expansions/warlords-of-the-middle-kingdom",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "jump",
    "skills": {
      "blue": [
        "slippery",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "spellbook",
        "spellcaster"
      ]
    },
    "imagePath": null
  },
  {
    "id": "sun_jian",
    "slug": "sun-jian",
    "name": "Sun Jian",
    "set": "Warlords of the Middle Kingdom",
    "boxSlug": "warlords-of-the-middle-kingdom",
    "category": "expansions/warlords-of-the-middle-kingdom",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "great_sword",
    "skills": {
      "blue": [
        "bloodlust_[action]",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "hit_run"
      ],
      "red": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action",
        "damage_2_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "zhang_fei",
    "slug": "zhang-fei",
    "name": "Zhang Fei",
    "set": "Warlords of the Middle Kingdom",
    "boxSlug": "warlords-of-the-middle-kingdom",
    "category": "expansions/warlords-of-the-middle-kingdom",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "halberd",
    "skills": {
      "blue": [
        "shove",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "damage_2_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_die_[action]",
        "sprint"
      ]
    },
    "imagePath": null
  },
  {
    "id": "zhou_yu",
    "slug": "zhou-yu",
    "name": "Zhou Yu",
    "set": "Warlords of the Middle Kingdom",
    "boxSlug": "warlords-of-the-middle-kingdom",
    "category": "expansions/warlords-of-the-middle-kingdom",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; support",
    "body": "sword",
    "skills": {
      "blue": [
        "freeze_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "damage_2_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "hit_run"
      ]
    },
    "imagePath": null
  },
  {
    "id": "zhuge_liang",
    "slug": "zhuge-liang",
    "name": "Zhuge Liang",
    "set": "Warlords of the Middle Kingdom",
    "boxSlug": "warlords-of-the-middle-kingdom",
    "category": "expansions/warlords-of-the-middle-kingdom",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic",
    "body": "power_blast",
    "skills": {
      "blue": [
        "spellbook",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "lucky",
        "spellcaster"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action"
      ]
    },
    "imagePath": null
  },
  {
    "id": "akechi_mitsuhide",
    "slug": "akechi-mitsuhide",
    "name": "Akechi Mitsuhide",
    "set": "Warlords of the Rising Sun",
    "boxSlug": "warlords-of-the-rising-sun",
    "category": "expansions/warlords-of-the-rising-sun",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "ranged",
    "body": "war_bow",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "damage_2_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "escalation_[action]",
        "point_blank"
      ]
    },
    "imagePath": null
  },
  {
    "id": "hattori_hanzo",
    "slug": "hattori-hanzo",
    "name": "Hattori Hanzo",
    "set": "Warlords of the Rising Sun",
    "boxSlug": "warlords-of-the-rising-sun",
    "category": "expansions/warlords-of-the-rising-sun",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee",
    "body": "dagger",
    "skills": {
      "blue": [
        "reaper_[action]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "escalation_[action]",
        "hit_run"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "jump",
        "roll_6_plus_1_damage_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "ishida_mitsunari",
    "slug": "ishida-mitsunari",
    "name": "Ishida Mitsunari",
    "set": "Warlords of the Rising Sun",
    "boxSlug": "warlords-of-the-rising-sun",
    "category": "expansions/warlords-of-the-rising-sun",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "magic; support",
    "body": "repulse",
    "skills": {
      "blue": [
        "can_search_more_than_once",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "spellbook"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_free_[action]_action",
        "freeze_[action]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "oda_nobunaga",
    "slug": "oda-nobunaga",
    "name": "Oda Nobunaga",
    "set": "Warlords of the Rising Sun",
    "boxSlug": "warlords-of-the-rising-sun",
    "category": "expansions/warlords-of-the-rising-sun",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "katana",
    "skills": {
      "blue": [
        "born_leader",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_die_[action]",
        "brother_in_arms_[game_effect]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "plus_1_roll_[action]",
        "brother_in_arms_[game_effect]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "takeda_shingen",
    "slug": "takeda-shingen",
    "name": "Takeda Shingen",
    "set": "Warlords of the Rising Sun",
    "boxSlug": "warlords-of-the-rising-sun",
    "category": "expansions/warlords-of-the-rising-sun",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic",
    "body": "katana",
    "skills": {
      "blue": [
        "plus_1_die_[action]",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "escalation_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "hit_run",
        "ironclad_[zombie]"
      ]
    },
    "imagePath": null
  },
  {
    "id": "tokugawa_ieyasu",
    "slug": "tokugawa-ieyasu",
    "name": "Tokugawa Ieyasu",
    "set": "Warlords of the Rising Sun",
    "boxSlug": "warlords-of-the-rising-sun",
    "category": "expansions/warlords-of-the-rising-sun",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "power_blast",
    "skills": {
      "blue": [
        "lucky",
        "guards_push"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "bloodlust_[action]",
        "slippery"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_damage_[action]",
        "slippery"
      ]
    },
    "imagePath": null
  },
  {
    "id": "toyotomi_hideyoshi",
    "slug": "toyotomi-hideyoshi",
    "name": "Toyotomi Hideyoshi",
    "set": "Warlords of the Rising Sun",
    "boxSlug": "warlords-of-the-rising-sun",
    "category": "expansions/warlords-of-the-rising-sun",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "support",
    "body": "great_sword",
    "skills": {
      "blue": [
        "born_leader",
        "plus_1_free_[action]_action"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "plus_1_free_[action]_action",
        "shove"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "bloodlust_[action]",
        "taunt"
      ]
    },
    "imagePath": null
  },
  {
    "id": "uesugi_kenshin",
    "slug": "uesugi-kenshin",
    "name": "Uesugi Kenshin",
    "set": "Warlords of the Rising Sun",
    "boxSlug": "warlords-of-the-rising-sun",
    "category": "expansions/warlords-of-the-rising-sun",
    "isBlackPlague": false,
    "isBlackPlagueCore": false,
    "isBlackPlagueUltimate": false,
    "role": "melee; ranged; magic; support",
    "body": "katana",
    "skills": {
      "blue": [
        "once_per_turn_[skill]",
        "guards_[skill]"
      ],
      "yellow": [
        "plus_1_action"
      ],
      "orange": [
        "lucky",
        "roll_6_plus_1_die_[action]"
      ],
      "red": [
        "plus_1_free_[action]_action",
        "roll_6_plus_1_damage_[action]",
        "spellcaster"
      ]
    },
    "imagePath": null
  }
]

export function formatSurvivorSkillId(rawSkill: string): string {
  return rawSkill
    .replace(/^plus_(\d+)_/, '+$1 ')
    .replace(/_/g, ' ')
    .replace(/\b[a-z]/g, ch => ch.toUpperCase())
    .replace(/\[Action\]/gi, '(Ação)')
}

export function resolveSurvivorCardImageUrl(
  entry: Pick<SurvivorCardCatalogEntry, 'imagePath'>,
  baseUrl = '/',
): string | null {
  if (!entry.imagePath) return null
  const cleanPath = entry.imagePath.replace(/^\/+/, '')
  if (!baseUrl || baseUrl === '/') {
    return `/${cleanPath}`
  }
  return `${baseUrl.replace(/\/+$/, '')}/${cleanPath}`
}
