/**
 * Catálogo oficial de artes limpas de equipamentos (Zombicide: Black Plague + expansões).
 * Gerado a partir de references/cards/clean/equipment.json e servido em /cards/equipment/.
 */

export interface EquipmentCardArtEntry {
  readonly slug: string
  readonly nameEn: string
  readonly namePt: string
  readonly category: string
  readonly imagePath: string
  readonly isBlackPlague: boolean
}

export interface EquipmentCardArtQuery {
  readonly definitionId?: string
  readonly name?: string
  readonly category?: string
}

export interface EquipmentCardArtMatch {
  readonly entry: EquipmentCardArtEntry
  readonly src: string
  readonly matchedBy: 'id' | 'alias' | 'name' | 'category_fallback'
}

export const EQUIPMENT_CARD_CATALOG: Readonly<Record<string, EquipmentCardArtEntry>> = {
  "aegis-of-the-tower": {
    "slug": "aegis-of-the-tower",
    "nameEn": "Aegis of the Tower",
    "namePt": "Égide da Torre",
    "category": "shields",
    "imagePath": "/cards/equipment/shields/aegis-of-the-tower.webp",
    "isBlackPlague": false
  },
  "animal-armor": {
    "slug": "animal-armor",
    "nameEn": "Animal Armor",
    "namePt": "Armadura Animal",
    "category": "items",
    "imagePath": "/cards/equipment/items/animal-armor.webp",
    "isBlackPlague": false
  },
  "apples": {
    "slug": "apples",
    "nameEn": "Apples",
    "namePt": "Maçãs",
    "category": "items",
    "imagePath": "/cards/equipment/items/apples.webp",
    "isBlackPlague": true
  },
  "axe": {
    "slug": "axe",
    "nameEn": "Axe",
    "namePt": "Machado",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/axe.webp",
    "isBlackPlague": true
  },
  "axe-of-carnage": {
    "slug": "axe-of-carnage",
    "nameEn": "Axe Of Carnage",
    "namePt": "Machado da Carnificina",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/axe-of-carnage.webp",
    "isBlackPlague": false
  },
  "bang-staff": {
    "slug": "bang-staff",
    "nameEn": "Bang Staff",
    "namePt": "Cajado Peteco",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/bang-staff.webp",
    "isBlackPlague": false
  },
  "bastard-sword": {
    "slug": "bastard-sword",
    "nameEn": "Bastard Sword",
    "namePt": "Espada Bastarda",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/bastard-sword.webp",
    "isBlackPlague": false
  },
  "bone-kukri": {
    "slug": "bone-kukri",
    "nameEn": "Bone Kukri",
    "namePt": "Kukri de Ossos",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/bone-kukri.webp",
    "isBlackPlague": false
  },
  "bone-sword": {
    "slug": "bone-sword",
    "nameEn": "Bone Sword",
    "namePt": "Espada de Ossos",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/bone-sword.webp",
    "isBlackPlague": false
  },
  "chain-lightning": {
    "slug": "chain-lightning",
    "nameEn": "Chain Lightning",
    "namePt": "Cadeia de Raios",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/chain-lightning.webp",
    "isBlackPlague": false
  },
  "chainmail-armor": {
    "slug": "chainmail-armor",
    "nameEn": "Chainmail Armor",
    "namePt": "Cota de Malha",
    "category": "armor",
    "imagePath": "/cards/equipment/armor/chainmail-armor.webp",
    "isBlackPlague": true
  },
  "chaos-longbow": {
    "slug": "chaos-longbow",
    "nameEn": "Chaos Longbow",
    "namePt": "Arco Longo do Caos",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/chaos-longbow.webp",
    "isBlackPlague": false
  },
  "cheetaras-bo-staff": {
    "slug": "cheetaras-bo-staff",
    "nameEn": "Cheetara's Bo Staff",
    "namePt": "Bastão da Cheetara",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/cheetaras-bo-staff.webp",
    "isBlackPlague": false
  },
  "claw-shield": {
    "slug": "claw-shield",
    "nameEn": "Claw Shield",
    "namePt": "Escudo Garra",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/claw-shield.webp",
    "isBlackPlague": false
  },
  "crocca": {
    "slug": "crocca",
    "nameEn": "Crocca",
    "namePt": "Crocca",
    "category": "familiars",
    "imagePath": "/cards/equipment/familiars/crocca.webp",
    "isBlackPlague": false
  },
  "crossbow": {
    "slug": "crossbow",
    "nameEn": "Crossbow",
    "namePt": "Besta",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/crossbow.webp",
    "isBlackPlague": true
  },
  "curved-dagger": {
    "slug": "curved-dagger",
    "nameEn": "Curved Dagger",
    "namePt": "Adaga Curva",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/curved-dagger.webp",
    "isBlackPlague": false
  },
  "dagger": {
    "slug": "dagger",
    "nameEn": "Dagger",
    "namePt": "Adaga",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/dagger.webp",
    "isBlackPlague": true
  },
  "death-gale": {
    "slug": "death-gale",
    "nameEn": "Death Gale",
    "namePt": "Tempestade da Morte",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/death-gale.webp",
    "isBlackPlague": false
  },
  "death-strike": {
    "slug": "death-strike",
    "nameEn": "Death Strike",
    "namePt": "Rajada Fatal",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/death-strike.webp",
    "isBlackPlague": true
  },
  "deflecting-dagger": {
    "slug": "deflecting-dagger",
    "nameEn": "Deflecting Dagger",
    "namePt": "Adaga Defletora",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/deflecting-dagger.webp",
    "isBlackPlague": false
  },
  "dervish-blade": {
    "slug": "dervish-blade",
    "nameEn": "Dervish Blade",
    "namePt": "Lâmina do Dervixe",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/dervish-blade.webp",
    "isBlackPlague": false
  },
  "disintegrate": {
    "slug": "disintegrate",
    "nameEn": "Disintegrate",
    "namePt": "Desintegrar",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/disintegrate.webp",
    "isBlackPlague": false
  },
  "dragon-aura": {
    "slug": "dragon-aura",
    "nameEn": "Dragon Aura",
    "namePt": "Aura Dracônica",
    "category": "enchantments",
    "imagePath": "/cards/equipment/enchantments/dragon-aura.webp",
    "isBlackPlague": false
  },
  "dragon-bile": {
    "slug": "dragon-bile",
    "nameEn": "Dragon Bile",
    "namePt": "Bile de Dragão",
    "category": "items",
    "imagePath": "/cards/equipment/items/dragon-bile.webp",
    "isBlackPlague": true
  },
  "dragon-fire-blade": {
    "slug": "dragon-fire-blade",
    "nameEn": "Dragon Fire Blade",
    "namePt": "Espada de Fogo de Dragão",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/dragon-fire-blade.webp",
    "isBlackPlague": false
  },
  "dwarven-axe": {
    "slug": "dwarven-axe",
    "nameEn": "Dwarven Axe",
    "namePt": "Machado dos Anões",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/dwarven-axe.webp",
    "isBlackPlague": false
  },
  "dwarven-hammer": {
    "slug": "dwarven-hammer",
    "nameEn": "Dwarven Hammer",
    "namePt": "Martelo dos Anões",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/dwarven-hammer.webp",
    "isBlackPlague": false
  },
  "dwarven-shield": {
    "slug": "dwarven-shield",
    "nameEn": "Dwarven Shield",
    "namePt": "Escudo dos Anões",
    "category": "shields",
    "imagePath": "/cards/equipment/shields/dwarven-shield.webp",
    "isBlackPlague": false
  },
  "earthquake": {
    "slug": "earthquake",
    "nameEn": "Earthquake",
    "namePt": "Terremoto",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/earthquake.webp",
    "isBlackPlague": false
  },
  "earthquake-hammer": {
    "slug": "earthquake-hammer",
    "nameEn": "Earthquake Hammer",
    "namePt": "Martelo do Terremoto",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/earthquake-hammer.webp",
    "isBlackPlague": false
  },
  "falchion": {
    "slug": "falchion",
    "nameEn": "Falchion",
    "namePt": "Bracamarte",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/falchion.webp",
    "isBlackPlague": false
  },
  "fire-bolt": {
    "slug": "fire-bolt",
    "nameEn": "Fire Bolt",
    "namePt": "Raio de Fogo",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/fire-bolt.webp",
    "isBlackPlague": false
  },
  "fireball": {
    "slug": "fireball",
    "nameEn": "Fireball",
    "namePt": "Bola de Fogo",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/fireball.webp",
    "isBlackPlague": true
  },
  "flaming-great-sword": {
    "slug": "flaming-great-sword",
    "nameEn": "Flaming Great Sword",
    "namePt": "Espada Longa Flamejante",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/flaming-great-sword.webp",
    "isBlackPlague": false
  },
  "fury-of-aykay-the-47th": {
    "slug": "fury-of-aykay-the-47th",
    "nameEn": "Fury Of Aykay the 47th",
    "namePt": "Fúria de Aykay, o 47º",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/fury-of-aykay-the-47th.webp",
    "isBlackPlague": false
  },
  "gavel-of-approval": {
    "slug": "gavel-of-approval",
    "nameEn": "Gavel of Approval",
    "namePt": "Martelo da Aprovação",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/gavel-of-approval.webp",
    "isBlackPlague": false
  },
  "ghost-sight": {
    "slug": "ghost-sight",
    "nameEn": "Ghost Sight",
    "namePt": "Visão de Fantasma",
    "category": "enchantments",
    "imagePath": "/cards/equipment/enchantments/ghost-sight.webp",
    "isBlackPlague": false
  },
  "gog": {
    "slug": "gog",
    "nameEn": "Gog",
    "namePt": "Gog",
    "category": "familiars",
    "imagePath": "/cards/equipment/familiars/gog.webp",
    "isBlackPlague": false
  },
  "grappling-lance": {
    "slug": "grappling-lance",
    "nameEn": "Grappling Lance",
    "namePt": "Lança com Arpéu",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/grappling-lance.webp",
    "isBlackPlague": false
  },
  "great-axe": {
    "slug": "great-axe",
    "nameEn": "Great Axe",
    "namePt": "Grão Machado",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/great-axe.webp",
    "isBlackPlague": false
  },
  "great-sword": {
    "slug": "great-sword",
    "nameEn": "Great Sword",
    "namePt": "Espada Longa",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/great-sword.webp",
    "isBlackPlague": true
  },
  "hammer": {
    "slug": "hammer",
    "nameEn": "Hammer",
    "namePt": "Martelo",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/hammer.webp",
    "isBlackPlague": true
  },
  "hand-crossbow": {
    "slug": "hand-crossbow",
    "nameEn": "Hand Crossbow",
    "namePt": "Besta de Mão",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/hand-crossbow.webp",
    "isBlackPlague": true
  },
  "healing": {
    "slug": "healing",
    "nameEn": "Healing",
    "namePt": "Cura",
    "category": "enchantments",
    "imagePath": "/cards/equipment/enchantments/healing.webp",
    "isBlackPlague": true
  },
  "heavy-crossbow": {
    "slug": "heavy-crossbow",
    "nameEn": "Heavy Crossbow",
    "namePt": "Besta Pesada",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/heavy-crossbow.webp",
    "isBlackPlague": false
  },
  "heavy-dagger": {
    "slug": "heavy-dagger",
    "nameEn": "Heavy Dagger",
    "namePt": "Adaga Pesada",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/heavy-dagger.webp",
    "isBlackPlague": false
  },
  "heavy-sword": {
    "slug": "heavy-sword",
    "nameEn": "Heavy Sword",
    "namePt": "Espada Pesada",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/heavy-sword.webp",
    "isBlackPlague": false
  },
  "hell-goat": {
    "slug": "hell-goat",
    "nameEn": "Hell Goat",
    "namePt": "Cabra do Inferno",
    "category": "enchantments",
    "imagePath": "/cards/equipment/enchantments/hell-goat.webp",
    "isBlackPlague": false
  },
  "holy-orb-of-death": {
    "slug": "holy-orb-of-death",
    "nameEn": "Holy Orb of Death",
    "namePt": "Orbe Sagrada da Morte",
    "category": "items",
    "imagePath": "/cards/equipment/items/holy-orb-of-death.webp",
    "isBlackPlague": false
  },
  "horn-bow": {
    "slug": "horn-bow",
    "nameEn": "Horn Bow",
    "namePt": "Arco de Chifre",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/horn-bow.webp",
    "isBlackPlague": false
  },
  "ice-blast": {
    "slug": "ice-blast",
    "nameEn": "Ice Blast",
    "namePt": "Explosão de Gelo",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/ice-blast.webp",
    "isBlackPlague": false
  },
  "inferno": {
    "slug": "inferno",
    "nameEn": "Inferno",
    "namePt": "Inferno",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/inferno.webp",
    "isBlackPlague": true
  },
  "invisibility": {
    "slug": "invisibility",
    "nameEn": "Invisibility",
    "namePt": "Invisibilidade",
    "category": "enchantments",
    "imagePath": "/cards/equipment/enchantments/invisibility.webp",
    "isBlackPlague": true
  },
  "ironclad-zombie-wolfz": {
    "slug": "ironclad-zombie-wolfz",
    "nameEn": "Ironclad: Zombie Wolfz",
    "namePt": "Encouraçado: Loboz Zumbis",
    "category": "enchantments",
    "imagePath": "/cards/equipment/enchantments/ironclad-zombie-wolfz.webp",
    "isBlackPlague": false
  },
  "jump": {
    "slug": "jump",
    "nameEn": "Jump",
    "namePt": "Pulo",
    "category": "enchantments",
    "imagePath": "/cards/equipment/enchantments/jump.webp",
    "isBlackPlague": false
  },
  "kings-mace": {
    "slug": "kings-mace",
    "nameEn": "King's Mace",
    "namePt": "Maça do Rei",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/kings-mace.webp",
    "isBlackPlague": false
  },
  "kits-and-kats-bombs-and-capsules": {
    "slug": "kits-and-kats-bombs-and-capsules",
    "nameEn": "Kit's and Kat's Bombs and Capsules",
    "namePt": "Cápsula de Bombas de Kit e Kat",
    "category": "items",
    "imagePath": "/cards/equipment/items/kits-and-kats-bombs-and-capsules.webp",
    "isBlackPlague": false
  },
  "lava-burst": {
    "slug": "lava-burst",
    "nameEn": "Lava Burst",
    "namePt": "Explosão de Lava",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/lava-burst.webp",
    "isBlackPlague": false
  },
  "leather-armor": {
    "slug": "leather-armor",
    "nameEn": "Leather Armor",
    "namePt": "Armadura de Couro",
    "category": "armor",
    "imagePath": "/cards/equipment/armor/leather-armor.webp",
    "isBlackPlague": true
  },
  "lightning-ball": {
    "slug": "lightning-ball",
    "nameEn": "Lightning Ball",
    "namePt": "Bola de Raios",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/lightning-ball.webp",
    "isBlackPlague": false
  },
  "lightning-bolt": {
    "slug": "lightning-bolt",
    "nameEn": "Lightning Bolt",
    "namePt": "Relâmpago",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/lightning-bolt.webp",
    "isBlackPlague": true
  },
  "longbow": {
    "slug": "longbow",
    "nameEn": "Longbow",
    "namePt": "Arco Longo",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/longbow.webp",
    "isBlackPlague": true
  },
  "mace": {
    "slug": "mace",
    "nameEn": "Mace",
    "namePt": "Maça",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/mace.webp",
    "isBlackPlague": false
  },
  "mace-gun": {
    "slug": "mace-gun",
    "nameEn": "Mace Gun",
    "namePt": "Pistola-Maça",
    "category": "mixed",
    "imagePath": "/cards/equipment/mixed/mace-gun.webp",
    "isBlackPlague": false
  },
  "magic-ball-of-destiny": {
    "slug": "magic-ball-of-destiny",
    "nameEn": "Magic Ball of Destiny",
    "namePt": "Bola Mágica do Destino",
    "category": "items",
    "imagePath": "/cards/equipment/items/magic-ball-of-destiny.webp",
    "isBlackPlague": false
  },
  "magog": {
    "slug": "magog",
    "nameEn": "Magog",
    "namePt": "Magog",
    "category": "familiars",
    "imagePath": "/cards/equipment/familiars/magog.webp",
    "isBlackPlague": false
  },
  "mana-blast": {
    "slug": "mana-blast",
    "nameEn": "Mana Blast",
    "namePt": "Explosão de Mana",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/mana-blast.webp",
    "isBlackPlague": true
  },
  "norse-shield": {
    "slug": "norse-shield",
    "nameEn": "Norse Shield",
    "namePt": "Escudo Nórdico",
    "category": "shields",
    "imagePath": "/cards/equipment/shields/norse-shield.webp",
    "isBlackPlague": false
  },
  "norse-sword": {
    "slug": "norse-sword",
    "nameEn": "Norse Sword",
    "namePt": "Espada Nórdica",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/norse-sword.webp",
    "isBlackPlague": false
  },
  "nucifer": {
    "slug": "nucifer",
    "nameEn": "Nucifer",
    "namePt": "Nucifer",
    "category": "familiars",
    "imagePath": "/cards/equipment/familiars/nucifer.webp",
    "isBlackPlague": false
  },
  "orcish-bow": {
    "slug": "orcish-bow",
    "nameEn": "Orcish Bow",
    "namePt": "Aco Orc",
    "category": "mixed",
    "imagePath": "/cards/equipment/mixed/orcish-bow.webp",
    "isBlackPlague": false
  },
  "orcish-crossbow": {
    "slug": "orcish-crossbow",
    "nameEn": "Orcish Crossbow",
    "namePt": "Besta Orc",
    "category": "mixed",
    "imagePath": "/cards/equipment/mixed/orcish-crossbow.webp",
    "isBlackPlague": true
  },
  "panthros-nunchuck": {
    "slug": "panthros-nunchuck",
    "nameEn": "Panthro's Nunchuck",
    "namePt": "Nunchuck do Panthro",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/panthros-nunchuck.webp",
    "isBlackPlague": false
  },
  "pit-fighter-gloves": {
    "slug": "pit-fighter-gloves",
    "nameEn": "Pit Fighter Gloves",
    "namePt": "Luvas de Lutador",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/pit-fighter-gloves.webp",
    "isBlackPlague": false
  },
  "plague-mask": {
    "slug": "plague-mask",
    "nameEn": "Plague Mask",
    "namePt": "Máscara da Peste",
    "category": "items",
    "imagePath": "/cards/equipment/items/plague-mask.webp",
    "isBlackPlague": false
  },
  "plate-armor": {
    "slug": "plate-armor",
    "nameEn": "Plate Armor",
    "namePt": "Armadura de Placas",
    "category": "armor",
    "imagePath": "/cards/equipment/armor/plate-armor.webp",
    "isBlackPlague": true
  },
  "plenty-of-arrows": {
    "slug": "plenty-of-arrows",
    "nameEn": "Plenty Of Arrows",
    "namePt": "Muitas Flechas",
    "category": "items",
    "imagePath": "/cards/equipment/items/plenty-of-arrows.webp",
    "isBlackPlague": true
  },
  "plenty-of-bolts": {
    "slug": "plenty-of-bolts",
    "nameEn": "Plenty Of Bolts",
    "namePt": "Muitos Virotes",
    "category": "items",
    "imagePath": "/cards/equipment/items/plenty-of-bolts.webp",
    "isBlackPlague": true
  },
  "power-wave": {
    "slug": "power-wave",
    "nameEn": "Power Wave",
    "namePt": "Onda de Poder",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/power-wave.webp",
    "isBlackPlague": false
  },
  "quicksilver-sword": {
    "slug": "quicksilver-sword",
    "nameEn": "Quicksilver Sword",
    "namePt": "Espada Mercurial",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/quicksilver-sword.webp",
    "isBlackPlague": false
  },
  "repeating-crossbow": {
    "slug": "repeating-crossbow",
    "nameEn": "Repeating Crossbow",
    "namePt": "Besta de Repetição",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/repeating-crossbow.webp",
    "isBlackPlague": true
  },
  "repulse": {
    "slug": "repulse",
    "nameEn": "Repulse",
    "namePt": "Repulsão",
    "category": "enchantments",
    "imagePath": "/cards/equipment/enchantments/repulse.webp",
    "isBlackPlague": true
  },
  "salted-meat": {
    "slug": "salted-meat",
    "nameEn": "Salted Meat",
    "namePt": "Carne Seca",
    "category": "items",
    "imagePath": "/cards/equipment/items/salted-meat.webp",
    "isBlackPlague": true
  },
  "scimitar": {
    "slug": "scimitar",
    "nameEn": "Scimitar",
    "namePt": "Cimtarra",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/scimitar.webp",
    "isBlackPlague": false
  },
  "seth": {
    "slug": "seth",
    "nameEn": "Seth",
    "namePt": "Seth",
    "category": "familiars",
    "imagePath": "/cards/equipment/familiars/seth.webp",
    "isBlackPlague": false
  },
  "shield": {
    "slug": "shield",
    "nameEn": "Shield",
    "namePt": "Escudo",
    "category": "shields",
    "imagePath": "/cards/equipment/shields/shield.webp",
    "isBlackPlague": true
  },
  "shield-gauntlet": {
    "slug": "shield-gauntlet",
    "nameEn": "Shield Gauntlet",
    "namePt": "Manopla-Escudo",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/shield-gauntlet.webp",
    "isBlackPlague": false
  },
  "shield-of-ages": {
    "slug": "shield-of-ages",
    "nameEn": "Shield Of Ages",
    "namePt": "Escudo das Eras",
    "category": "shields",
    "imagePath": "/cards/equipment/shields/shield-of-ages.webp",
    "isBlackPlague": false
  },
  "short-bow": {
    "slug": "short-bow",
    "nameEn": "Short Bow",
    "namePt": "Arco Curto",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/short-bow.webp",
    "isBlackPlague": true
  },
  "short-sword": {
    "slug": "short-sword",
    "nameEn": "Short Sword",
    "namePt": "Espada Curta",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/short-sword.webp",
    "isBlackPlague": true
  },
  "slithes-battleaxe": {
    "slug": "slithes-battleaxe",
    "nameEn": "Slithe's Battleaxe",
    "namePt": "Machado de Batalha do Slithe",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/slithes-battleaxe.webp",
    "isBlackPlague": false
  },
  "speed": {
    "slug": "speed",
    "nameEn": "Speed",
    "namePt": "Velocidade",
    "category": "enchantments",
    "imagePath": "/cards/equipment/enchantments/speed.webp",
    "isBlackPlague": true
  },
  "spiked-armor": {
    "slug": "spiked-armor",
    "nameEn": "Spiked Armor",
    "namePt": "Armadura de Pontas",
    "category": "armor",
    "imagePath": "/cards/equipment/armor/spiked-armor.webp",
    "isBlackPlague": false
  },
  "spiked-bow": {
    "slug": "spiked-bow",
    "nameEn": "Spiked Bow",
    "namePt": "Arco com Pontas",
    "category": "mixed",
    "imagePath": "/cards/equipment/mixed/spiked-bow.webp",
    "isBlackPlague": false
  },
  "steel-bow": {
    "slug": "steel-bow",
    "nameEn": "Steel Bow",
    "namePt": "Arco de Aço",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/steel-bow.webp",
    "isBlackPlague": false
  },
  "storm-bow": {
    "slug": "storm-bow",
    "nameEn": "Storm Bow",
    "namePt": "Arco da Tempestade",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/storm-bow.webp",
    "isBlackPlague": false
  },
  "sword": {
    "slug": "sword",
    "nameEn": "Sword",
    "namePt": "Espada",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/sword.webp",
    "isBlackPlague": true
  },
  "sword-gauntlet": {
    "slug": "sword-gauntlet",
    "nameEn": "Sword Gauntlet",
    "namePt": "Manopla-Espada",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/sword-gauntlet.webp",
    "isBlackPlague": false
  },
  "sword-of-omens": {
    "slug": "sword-of-omens",
    "nameEn": "Sword of Omens",
    "namePt": "Espada Justiceira",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/sword-of-omens.webp",
    "isBlackPlague": false
  },
  "telekinetic-blast": {
    "slug": "telekinetic-blast",
    "nameEn": "Telekinetic Blast",
    "namePt": "Explosão Telecinética",
    "category": "spells",
    "imagePath": "/cards/equipment/spells/telekinetic-blast.webp",
    "isBlackPlague": false
  },
  "time-machine": {
    "slug": "time-machine",
    "nameEn": "Time Machine",
    "namePt": "Máquina do Tempo",
    "category": "items",
    "imagePath": "/cards/equipment/items/time-machine.webp",
    "isBlackPlague": false
  },
  "torch": {
    "slug": "torch",
    "nameEn": "Torch",
    "namePt": "Tocha",
    "category": "items",
    "imagePath": "/cards/equipment/items/torch.webp",
    "isBlackPlague": true
  },
  "transmutation": {
    "slug": "transmutation",
    "nameEn": "Transmutation",
    "namePt": "Transmutação",
    "category": "enchantments",
    "imagePath": "/cards/equipment/enchantments/transmutation.webp",
    "isBlackPlague": false
  },
  "tremor": {
    "slug": "tremor",
    "nameEn": "Tremor",
    "namePt": "Tremor",
    "category": "enchantments",
    "imagePath": "/cards/equipment/enchantments/tremor.webp",
    "isBlackPlague": false
  },
  "tygras-bolo-whip": {
    "slug": "tygras-bolo-whip",
    "nameEn": "Tygra's Bolo Whip",
    "namePt": "Chicote do Tygra",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/tygras-bolo-whip.webp",
    "isBlackPlague": false
  },
  "vampire-crossbow": {
    "slug": "vampire-crossbow",
    "nameEn": "Vampire Crossbow",
    "namePt": "Besta Vampírica",
    "category": "ranged",
    "imagePath": "/cards/equipment/ranged/vampire-crossbow.webp",
    "isBlackPlague": false
  },
  "vanadis": {
    "slug": "vanadis",
    "nameEn": "Vanadis",
    "namePt": "Vanadis",
    "category": "familiars",
    "imagePath": "/cards/equipment/familiars/vanadis.webp",
    "isBlackPlague": false
  },
  "vatan": {
    "slug": "vatan",
    "nameEn": "Vatan",
    "namePt": "Vatan",
    "category": "familiars",
    "imagePath": "/cards/equipment/familiars/vatan.webp",
    "isBlackPlague": false
  },
  "war-cleaver": {
    "slug": "war-cleaver",
    "nameEn": "War Cleaver",
    "namePt": "Cutelo de Batalha",
    "category": "melee",
    "imagePath": "/cards/equipment/melee/war-cleaver.webp",
    "isBlackPlague": false
  },
  "water": {
    "slug": "water",
    "nameEn": "Water",
    "namePt": "Água",
    "category": "items",
    "imagePath": "/cards/equipment/items/water.webp",
    "isBlackPlague": true
  },
  "wintergrad-fur": {
    "slug": "wintergrad-fur",
    "nameEn": "Wintergrad Fur",
    "namePt": "Pelagem de Wintergrad",
    "category": "armor",
    "imagePath": "/cards/equipment/armor/wintergrad-fur.webp",
    "isBlackPlague": false
  },
  "wintergrad-gloves": {
    "slug": "wintergrad-gloves",
    "nameEn": "Wintergrad Gloves",
    "namePt": "Luvas  de Wintergrad",
    "category": "items",
    "imagePath": "/cards/equipment/items/wintergrad-gloves.webp",
    "isBlackPlague": false
  },
  "wintergrad-hat": {
    "slug": "wintergrad-hat",
    "nameEn": "Wintergrad Hat",
    "namePt": "Chapéu  de Wintergrad",
    "category": "items",
    "imagePath": "/cards/equipment/items/wintergrad-hat.webp",
    "isBlackPlague": false
  },
  "wintergrad-shoes": {
    "slug": "wintergrad-shoes",
    "nameEn": "Wintergrad Shoes",
    "namePt": "Sapatos de Wintergrad",
    "category": "items",
    "imagePath": "/cards/equipment/items/wintergrad-shoes.webp",
    "isBlackPlague": false
  }
}

export const EQUIPMENT_CARD_ALIASES: Readonly<Record<string, string>> = {
  'battle-axe': 'axe',
  'buckler': 'shield',
  'broquel': 'shield',
  'chainmail': 'chainmail-armor',
  'cota-malha': 'chainmail-armor',
  'cota-de-malha': 'chainmail-armor',
  'espada-curta': 'short-sword',
  'espada-longa': 'great-sword',
  'espada': 'sword',
  'adaga': 'dagger',
  'machado': 'axe',
  'machado-de-batalha': 'axe',
  'martelo': 'hammer',
  'arco-curto': 'short-bow',
  'arco-longo': 'longbow',
  'arco-teixo': 'longbow',
  'bow': 'longbow',
  'besta': 'crossbow',
  'besta-de-mao': 'hand-crossbow',
  'besta-de-repeticao': 'repeating-crossbow',
  'besta-orc': 'orcish-crossbow',
  'tocha': 'torch',
  'lantern': 'torch',
  'lanterna': 'torch',
  'frasco-oleo': 'dragon-bile',
  'bilis-de-dragao': 'dragon-bile',
  'bile-de-dragao': 'dragon-bile',
  'elixir': 'healing',
  'cura': 'healing',
  'explosao-de-mana': 'mana-blast',
  'bola-de-fogo': 'fireball',
  'relampago': 'lightning-bolt',
  'rajada-fatal': 'death-strike',
  'foice': 'war-cleaver',
  'virote': 'plenty-of-bolts',
  'sino': 'torch',
}

const CATEGORY_FALLBACK_SLUG: Readonly<Record<string, string>> = {
  armor: 'chainmail-armor',
  spell: 'mana-blast',
  consumable: 'apples',
  utility: 'torch',
  weapon: 'short-sword',
}

function normalizeLookupKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

const BY_NORMALIZED_NAME: ReadonlyMap<string, EquipmentCardArtEntry> = (() => {
  const map = new Map<string, EquipmentCardArtEntry>()
  for (const entry of Object.values(EQUIPMENT_CARD_CATALOG)) {
    map.set(normalizeLookupKey(entry.nameEn), entry)
    map.set(normalizeLookupKey(entry.namePt), entry)
  }
  return map
})()

function withBaseUrl(imagePath: string, baseUrl?: string): string {
  const cleanPath = imagePath.replace(/^\/+/, '')
  if (!baseUrl || baseUrl === '/') {
    return `/${cleanPath}`
  }
  return `${baseUrl.replace(/\/+$/, '')}/${cleanPath}`
}

export function resolveEquipmentCardArt(
  query: EquipmentCardArtQuery,
  baseUrl?: string,
): EquipmentCardArtMatch {
  const idKey = query.definitionId ? normalizeLookupKey(query.definitionId) : ''
  if (idKey) {
    const direct = EQUIPMENT_CARD_CATALOG[idKey]
    if (direct) {
      return { entry: direct, src: withBaseUrl(direct.imagePath, baseUrl), matchedBy: 'id' }
    }
    const aliasSlug = EQUIPMENT_CARD_ALIASES[idKey]
    if (aliasSlug && EQUIPMENT_CARD_CATALOG[aliasSlug]) {
      const aliased = EQUIPMENT_CARD_CATALOG[aliasSlug]
      return { entry: aliased, src: withBaseUrl(aliased.imagePath, baseUrl), matchedBy: 'alias' }
    }
  }

  const nameKey = query.name ? normalizeLookupKey(query.name) : ''
  if (nameKey) {
    const byName = BY_NORMALIZED_NAME.get(nameKey)
    if (byName) {
      return { entry: byName, src: withBaseUrl(byName.imagePath, baseUrl), matchedBy: 'name' }
    }
    const aliasByName = EQUIPMENT_CARD_ALIASES[nameKey]
    if (aliasByName && EQUIPMENT_CARD_CATALOG[aliasByName]) {
      const aliased = EQUIPMENT_CARD_CATALOG[aliasByName]
      return { entry: aliased, src: withBaseUrl(aliased.imagePath, baseUrl), matchedBy: 'alias' }
    }
  }

  const fallbackSlug = CATEGORY_FALLBACK_SLUG[(query.category ?? '').toLowerCase()] ?? 'short-sword'
  const fallback = EQUIPMENT_CARD_CATALOG[fallbackSlug] ?? EQUIPMENT_CARD_CATALOG['short-sword']
  return {
    entry: fallback,
    src: withBaseUrl(fallback.imagePath, baseUrl),
    matchedBy: 'category_fallback',
  }
}
