/**
 * Catálogo oficial de inimigos e zumbis (Zombicide: Black Plague + expansões).
 * Gerado a partir de references/cards/clean/enemies.json e servido em /cards/enemies/.
 */

export type EnemyCardCategory =
  | 'walkers'
  | 'runners'
  | 'brutes'
  | 'necromancers'
  | 'abominations'
  | 'swarms'

export interface EnemyCardStats {
  readonly actions: number | string
  readonly range: string
  readonly damage: number | string
  readonly move: number | string
  readonly lethal: number | string
  readonly ap: number | string
}

export interface EnemyCardCatalogEntry {
  readonly id: string
  readonly slug: string
  readonly nameEn: string
  readonly namePt: string
  readonly category: EnemyCardCategory
  readonly enemyClass: string
  readonly sets: readonly string[]
  readonly isBlackPlague: boolean
  readonly stats: EnemyCardStats
  readonly rulesEn: string
  readonly rulesPt: string
  readonly imagePath: string | null
}

export const ENEMY_CATEGORY_LABELS: Readonly<Record<EnemyCardCategory, string>> = {
  walkers: 'Lerdos',
  runners: 'Corredores',
  brutes: 'Brutos',
  necromancers: 'Necromantes',
  abominations: 'Abominações',
  swarms: 'Enxames',
}

export const ENEMY_CARD_CATALOG: readonly EnemyCardCatalogEntry[] = [
  {
    "id": "walker",
    "slug": "walker",
    "nameEn": "Walker",
    "namePt": "Lerdo",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Black Plague"
    ],
    "isBlackPlague": true,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Standard Walker.",
    "rulesPt": "Lerdo Comum.",
    "imagePath": "/cards/enemies/walkers/walker.webp"
  },
  {
    "id": "runner",
    "slug": "runner",
    "nameEn": "Runner",
    "namePt": "Corredor",
    "category": "runners",
    "enemyClass": "runner",
    "sets": [
      "Black Plague"
    ],
    "isBlackPlague": true,
    "stats": {
      "actions": 2,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Standard Runner.",
    "rulesPt": "Corredor Comum.",
    "imagePath": "/cards/enemies/runners/runner.webp"
  },
  {
    "id": "brute",
    "slug": "brute",
    "nameEn": "Brute",
    "namePt": "Bruto",
    "category": "brutes",
    "enemyClass": "brute",
    "sets": [
      "Black Plague"
    ],
    "isBlackPlague": true,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 2,
      "ap": 1
    },
    "rulesEn": "Standard Brute.",
    "rulesPt": "Bruto Comum.",
    "imagePath": "/cards/enemies/brutes/brute.webp"
  },
  {
    "id": "standard_necromancer",
    "slug": "standard-necromancer",
    "nameEn": "Standard Necromancer",
    "namePt": "Necromante Padrão",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Black Plague"
    ],
    "isBlackPlague": true,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Standard Necromancer Rules.",
    "rulesPt": "Regras básicas de Necromante.",
    "imagePath": "/cards/enemies/necromancers/standard-necromancer.webp"
  },
  {
    "id": "standard_abomination",
    "slug": "standard-abomination",
    "nameEn": "Standard Abomination",
    "namePt": "Abominação Padrão",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Black Plague"
    ],
    "isBlackPlague": true,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Standard Abomination Rules.",
    "rulesPt": "Regras básicas de Abominação.",
    "imagePath": "/cards/enemies/abominations/standard-abomination.webp"
  },
  {
    "id": "bake_danuki",
    "slug": "bake-danuki",
    "nameEn": "Bake-Danuki",
    "namePt": "Bake-Danuki",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": "?",
      "range": "",
      "damage": "?",
      "move": "?",
      "lethal": "?",
      "ap": "?"
    },
    "rulesEn": "At the beginning of the Players phase roll a die. Until the end of the Round, Bake-Danuki is considered as: 1: an Abomination, 2-3: a Runner, 4-5: a Brute, 6: a Walker.",
    "rulesPt": "No início da Fase dos Jogadores, role um dado. Até o final da Rodada, Bake-Danuki é considerado como: 1: uma Abominação, 2-3: um Corredor, 4-5: um Bruto, 6: um Lerdo.",
    "imagePath": "/cards/enemies/walkers/bake-danuki.webp"
  },
  {
    "id": "climbers",
    "slug": "climbers",
    "nameEn": "Climbers",
    "namePt": "Escaladores",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Climbers & Terrorcotta Walkers"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Climbers can cross Ramparts (Wulfsburg), Barriers, and Ledges (Green Horde) when moving. Climbers ignore Ramparts and don't need Stairs to climb on, or leave Battlement Walkways (White Death).",
    "rulesPt": "Escaladores podem subir Muralhas, Barreiras e Barrancos quando se movem. Escaladores ignoram Muralhas e não precisam de Escadas para descer ou deixar Passadiças de Ameias.",
    "imagePath": "/cards/enemies/walkers/climbers.webp"
  },
  {
    "id": "deadeye_walker",
    "slug": "deadeye-walker",
    "nameEn": "Deadeye Walker",
    "namePt": "Lerdo Arqueiro",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Deadeye Walkers"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "0-3",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Attack whenever they activate while having a Line Of Sight on a Survivor (or more) at Range 0-3. Then, they perform a standard Zombie Attack on the designated Zone. If several Zones are eligible, they choose their target according to these priorities: The Zone with the most Survivors. The noisiest Zone. If all eligible Zones have the same amount of Survivors and Noise, the players choose.",
    "rulesPt": "Ataca sempre que ativar enquanto houver Linha de Visão de um Sobrevivente (ou mais) no Alcance 0-3. Então realizam um Ataque Comum de Zumbi na Zona alvo. Se houverem várias Zonas, eles escolhem de acordo com estas prioridades: A Zona com mais sobreviventes. A Zona mais barulhenta. Se todas as Zonas elegíveis possuírem a mesma quantidade de Sobreviventes e Barulho os jogadores decidem.",
    "imagePath": "/cards/enemies/walkers/deadeye-walker.webp"
  },
  {
    "id": "spectral_walkers",
    "slug": "spectral-walkers",
    "nameEn": "Spectral Walkers",
    "namePt": "Lerdo Espectral",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "No Rest for the Wicked"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Can only be killed with Ballistae, Combat Spells, Vault weapons, Magic Equipment, and Dragon Fire.",
    "rulesPt": "Só pode ser abatido com Balista, Feitiços de Combate, Armas de Cripta, Equipamento Mágico e Fogo de Dragão.",
    "imagePath": "/cards/enemies/walkers/spectral-walkers.webp"
  },
  {
    "id": "tainted_walker",
    "slug": "tainted-walker",
    "nameEn": "Tainted Walker",
    "namePt": "Lerdo Maculado",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Friends and Foes"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "A Survivor killing a Tainted Walker standing in their Zone endures a single hit in return, inflicting 2 Wounds. An Armor roll is allowed.",
    "rulesPt": "Um Sobrevivente que abater um Lerdo Maculado estando na mesma zona recebe um ataque de 2 de dano. Rolagens de armadura são permitidas.",
    "imagePath": "/cards/enemies/walkers/tainted-walker.webp"
  },
  {
    "id": "npc_walker",
    "slug": "npc-walker",
    "nameEn": "NPC Walker",
    "namePt": "Lerdo NPC",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "NPC-1",
      "NPC-2",
      "Huntsman Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Stack NPCs killed by the survivor with the dashboard. Trade five different for an Vault Card.",
    "rulesPt": "Acumule NPCs abatidos pelo Sobrevivente ao lado do tabuleiro. Troque cinco diferentes por uma Carta de Cripta.",
    "imagePath": "/cards/enemies/walkers/npc-walker.webp"
  },
  {
    "id": "deadbolt_walkers",
    "slug": "deadbolt-walkers",
    "nameEn": "Deadbolt Walkers",
    "namePt": "Lerdo Virote Mortal",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Crossfire Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "0-3",
      "damage": 2,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Attack whenever they activate while having a Line Of Sight on a Survivor (or more) at Range 0-3. Then, they perform a standard Zombie Attack on the designated Zone. If several Zones are eligible, they choose their target according to these priorities: The Zone with the most Survivors. The noisiest Zone. If all eligible Zones have the same amount of Survivors and Noise, the players choose. Wounds inflicted by Deadbolt Walkers can’t be prevented by Armor rolls.",
    "rulesPt": "Ataca sempre que ativar enquanto houver Lina de Visão de um Sobrevivente (ou mais) no Alcance 0-3. Então realizam um Ataque Comum de Zumbi na Zona alvo. Se houverem várias Zonas, eles escolhem de acordo com estas prioridades: A Zona com mais sobreviventes. A Zona mais barulhenta. Se todas as Zonas elegíveis possuírem a mesma quantidade de Sobreviventes e Barulho os jogadores decidem. Ferimentos causados por Lerdos Virote Mortal não podem ser prevenidos por rolagens de Armadura.",
    "imagePath": "/cards/enemies/walkers/deadbolt-walkers.webp"
  },
  {
    "id": "walker_wd",
    "slug": "walker-wd",
    "nameEn": "Walker WD",
    "namePt": "Lerdo WD",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "White Death"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Standard Walker.",
    "rulesPt": "Lerdo Comum.",
    "imagePath": "/cards/enemies/walkers/walker-wd.webp"
  },
  {
    "id": "berserker_walkers",
    "slug": "berserker-walkers",
    "nameEn": "Berserker Walkers",
    "namePt": "Lerdos Berserker",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Berserker Walkers"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Can only be eliminated with Melee Actions. They are still affected by game effects eliminating all Zombies in the Zone.",
    "rulesPt": "Só pode ser eliminado com Ações Corpo a Corpo. Eles ainda podem ser eliminados por efeitos que eliminam todos os Zumbis na Zona.",
    "imagePath": "/cards/enemies/walkers/berserker-walkers.webp"
  },
  {
    "id": "terrorcotta_walkers",
    "slug": "terrorcotta-walkers",
    "nameEn": "Terrorcotta Walkers",
    "namePt": "Lerdos de Terrorcota",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Climbers & Terrorcotta Walkers"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "At the start of each Zombies Phase, locate every Zone with 1 to 4 Terrorcotta Walker miniatures. Then, spawn Terrorcotta Walkers in each of these Zones until there are 5 Terrorcotta Walkers there. If there are not enough miniatures, choose the Zones which receive the remaining Terrorcotta Walkers. Then, all Terrorcotta Walkers perform 1 extra Activation. Note: This special Spawn does not trigger the 'Combat reflexes' Skill.",
    "rulesPt": "No começo de cada Fase dos Zumbis, localuze todas as Zonas que houver de 1 a 4 Lerdos de Terracota. Então faça surgir Lerdos de Terracota em cada uma desta Zonas até que hajam 5 Lerdos de Terracota. Se não houver mais miniaturas escolha as Zonas que receberam os Lerdos de Terracota restantes. Então todos os Lerdos de Terracota realizam 1 Ativação Extra. Nota: Esta entrada especial não ativa a Habilidade 'Reflexos de Combate'.",
    "imagePath": "/cards/enemies/walkers/terrorcotta-walkers.webp"
  },
  {
    "id": "foot_ninjas",
    "slug": "foot-ninjas",
    "nameEn": "Foot Ninjas",
    "namePt": "Ninjas do Pé",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "TMNT Timecrash"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Foot Ninjas are Walkers and have the same Targeting Priority Level as Walkers. Foot Ninjas spawn on Objectives. Each time a Foot Ninja Zombie card is drawn, spawn the indicated number of Foot Ninjas on each Objective. If there are no Objectives left, don't spawn any Foot Ninjas. Chi cannot be spent before performing Combat Actions (Magic, Melee, or Ranged) in Zones containing Foot Ninjas or aimed at such Zones.",
    "rulesPt": "Ninjas do Pé são Lerdos e possuem o mesmo Nível de Prioridade que Lerdos. Ninjas do Pé surgem em Objetivos. Sempre que uma carta de Ninja do Pé é comprada, coloque a quantidade indicada de Ninjas do Pé em cada Objetivo. Se não houverem Objetivos restantes, Ninjas do Pé não surgem. Chi não pode ser gasto ao realizar Ações de Combate em Zonas contendo Ninjas do Pé ou alvejando-as.",
    "imagePath": "/cards/enemies/walkers/foot-ninjas.webp"
  },
  {
    "id": "orc_walker",
    "slug": "orc-walker",
    "nameEn": "Orc Walker",
    "namePt": "Orc Lerdo",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Green Horde"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Orc Walker",
    "rulesPt": "Orc Lerdo",
    "imagePath": "/cards/enemies/walkers/orc-walker.webp"
  },
  {
    "id": "runner_wd",
    "slug": "runner-wd",
    "nameEn": "Runner WD",
    "namePt": "Corredor WD",
    "category": "runners",
    "enemyClass": "runner",
    "sets": [
      "White Death"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 2,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Standard Runner.",
    "rulesPt": "Corredor Comum.",
    "imagePath": "/cards/enemies/runners/runner-wd.webp"
  },
  {
    "id": "orc_runner",
    "slug": "orc-runner",
    "nameEn": "Orc Runner",
    "namePt": "Orc Corredor",
    "category": "runners",
    "enemyClass": "runner",
    "sets": [
      "Green Horde"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 2,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Orc Runner",
    "rulesPt": "Orc Corredor",
    "imagePath": "/cards/enemies/runners/orc-runner.webp"
  },
  {
    "id": "brute_wd",
    "slug": "brute-wd",
    "nameEn": "Brute WD",
    "namePt": "Bruto WD",
    "category": "brutes",
    "enemyClass": "brute",
    "sets": [
      "White Death"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 2,
      "ap": 1
    },
    "rulesEn": "Standard Brute.",
    "rulesPt": "Bruto Comum.",
    "imagePath": "/cards/enemies/brutes/brute-wd.webp"
  },
  {
    "id": "fatty_bursters",
    "slug": "fatty-bursters",
    "nameEn": "Fatty Bursters",
    "namePt": "Brutos Explosivos",
    "category": "brutes",
    "enemyClass": "brute",
    "sets": [
      "Fatty Bursters Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 2,
      "ap": 1
    },
    "rulesEn": "Drawing a Fatty Burster card first provides an extra Activation to all Fatty Bursters on the board, then spawns a Fatty Burster in the indicated Zone. Fatty Bursters don’t Attack. Instead, they explode whenever a Survivor stands in their Zone or ends a Move Action in their Zone. Fatty Bursters also explode upon being eliminated by a Survivor’s Combat or Siege Action. The explosion inflicts Damage 2 (no Armor roll) to all Actors in the Zone. A Survivor eliminating a Fatty Burster with a Combat or Siege Action earns all adrenaline points from additional Zombies eliminated by the ensuing explosion.",
    "rulesPt": "Comprar uma carta de Brutos Explosivos primeiro garante uma ativação extra para todos os Brutos Explosivos no tabuleiro e depois realiza a entrada na zona indicada. Brutos Explosivos não atacam. Ao invés disso, eles explodem sempre que um Sobrevivente entra ou encerra uma Ação de movimento em sua zona. Eles também explodem ao serem eliminados por uma Ação de Combate ou de Cerco de um Sobrevivente. A explosão causa 2 de dano (sem rolagem de armadura) para todos os Atores na zona. O Sobrevivente que realizou a Ação de Combate que eliminou o Bruto Explosivo ganha todos os pontos de adrenalina provenientes da explosão.",
    "imagePath": "/cards/enemies/brutes/fatty-bursters.webp"
  },
  {
    "id": "warden_brutes",
    "slug": "warden-brutes",
    "nameEn": "Warden Brutes",
    "namePt": "Brutos Vigia",
    "category": "brutes",
    "enemyClass": "brute",
    "sets": [
      "Eternal Empire"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 2,
      "ap": 1
    },
    "rulesEn": "As long as any Warden Brutes are on the board, Zombies can only be eliminated with: Combat Actions where Chi is spent (either to enhance the Survivor's weapon or to use a Chi Skill). Game effects eliminating all Actors in the target Zone (Cauldron or Dragon Fire, for example).",
    "rulesPt": "Enquanto houver qualquer Bruto Vigia no tabuleiro, Zumbis só podem ser eliminados com Ações de Combate que gastarm Chi. (Proveniente de armas ou Habilidades). Efeitos de jogo que eliminam todos os Atores na Zona continuam funcionando normalmente.",
    "imagePath": "/cards/enemies/brutes/warden-brutes.webp"
  },
  {
    "id": "orc_brute",
    "slug": "orc-brute",
    "nameEn": "Orc Brute",
    "namePt": "Orc Bruto",
    "category": "brutes",
    "enemyClass": "brute",
    "sets": [
      "Green Horde"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 3,
      "move": 1,
      "lethal": 2,
      "ap": 1
    },
    "rulesEn": "Orc Brute",
    "rulesPt": "Orc Bruto",
    "imagePath": "/cards/enemies/brutes/orc-brute.webp"
  },
  {
    "id": "bomoh",
    "slug": "bomoh",
    "nameEn": "Bomoh",
    "namePt": "Bomoh",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Roll a die after eliminating the Bomoh (rewards are still earned): 1-3: Nothing happens. 4-6: The Bomoh respawns immediately on the Starting Spawn Zone.",
    "rulesPt": "Role um dado após eliminar o Bomoh (as recompensas ainda são ganhas): 1-3: Nada acontece. 4-6: O Bomoh ressurge imediatamente na Zona de Entrada Inicial.",
    "imagePath": "/cards/enemies/necromancers/bomoh.webp"
  },
  {
    "id": "count_temeraire",
    "slug": "count-temeraire",
    "nameEn": "Count Temeraire",
    "namePt": "Conde Temeraire",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Discard an equipment card from each Survivor during an End phase: deal Damage 1 to Count Temeraire. If he escapes, each survivor must discard an equipment card (if available).",
    "rulesPt": "Descarte 1 equipamento de cada Sobreviente durante uma fase final: cause 1 de dano ao Conde Temeraire. Se ele escapar todos descartam um equipamento (se possível).",
    "imagePath": "/cards/enemies/necromancers/count-temeraire.webp"
  },
  {
    "id": "death_notes",
    "slug": "death-notes",
    "nameEn": "Death Notes",
    "namePt": "Death Notes",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Death Notes produce 3 Noise tokens at the start of each Game Round. As long as there is a least 1 Noise token in Death Notes' Zone, each hit rolled while attacking Zombies in this Zone (including Death Notes themselves) is cancelled, removing 1 Noise token from this Zone instead (even if it was not produced by Death Notes in the first place). Game effects killing all Zombies in the target Zone (Cauldron or Dragon Fire) are not affected by this rule.",
    "rulesPt": "Os Death Notes produzem 3 fichas de Barulho no início de cada Rodada. Enquanto houver pelo menos 1 ficha de Barulho na Zona dos Death Notes, cada acerto rolado ao atacar Zumbis nesta Zona (incluindo os próprios Death Notes) é cancelado, removendo 1 ficha de Barulho desta Zona no lugar (mesmo que não tenha sido produzida pelos Death Notes originalmente). Efeitos de jogo que eliminam todos os Zumbis na Zona alvo (Caldeirão ou Fogo de Dragão) não são afetados por esta regra.",
    "imagePath": "/cards/enemies/necromancers/death-notes.webp"
  },
  {
    "id": "shredder",
    "slug": "shredder",
    "nameEn": "Shredder",
    "namePt": "Destruidor",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "TMNT Timecrash"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Each miss rolled while attacking Shredder's Zone inflicts 1 Wound on the Survivor attacking. This rule also applies when making attacks on Zombies other than Shredder and if the attacking Survivor is not in the same Zone.",
    "rulesPt": "Cada erro rolado enquanto ataca a Zona do Destruidor inflinge 1 Ferimento no Sobrevivente atacante. Essa regra também se aplica ao atacar outros Zumbis na Zona do Destruidor ou se o Sobrevivente atacante não estiver na mesma Zona.",
    "imagePath": "/cards/enemies/necromancers/shredder.webp"
  },
  {
    "id": "reaper_eddie",
    "slug": "reaper-eddie",
    "nameEn": "Reaper Eddie",
    "namePt": "Eddie Ceifador",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Iron Maiden Pack 1"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 3,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "At the start of the Zombies' Phase, the Survivor in Line of Sight closest to Reaper Eddie is killed (players choose if tied).",
    "rulesPt": "No começo da Fase dos Zumbis, o Sobreviente na Linha de Visão mais próximo de Eddie Ceifador é eliminado.",
    "imagePath": "/cards/enemies/necromancers/reaper-eddie.webp"
  },
  {
    "id": "shaman_eddie",
    "slug": "shaman-eddie",
    "nameEn": "Shaman Eddie",
    "namePt": "Eddie Xamã",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Iron Maiden Pack 2"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": "1+",
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "At the start of the Zombies' Phase, remove all other non-Abomination Zombies in his Zone. His Activation gains a number of Actions equal to the number of Zombies removed.",
    "rulesPt": "No começo da Fase dos Zumbis, remova todos os outros Zumbis não Abominação em sua Zona. Sua Ativação ganha o número de Ações igual ao número de Zumbis removidos.",
    "imagePath": "/cards/enemies/necromancers/shaman-eddie.webp"
  },
  {
    "id": "erik_the_summoner",
    "slug": "erik-the-summoner",
    "nameEn": "Erik the Summoner",
    "namePt": "Erik o Invocador",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Erik the Summoner Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "His Necromancer spawn zone moves along with his miniature. If he escapes, the spawn zone stays.",
    "rulesPt": "Sua zona de entrada de Necromante se move com ele. Se ele escapar, a zona continua.",
    "imagePath": "/cards/enemies/necromancers/erik-the-summoner.webp"
  },
  {
    "id": "erinn",
    "slug": "erinn",
    "nameEn": "Erinn",
    "namePt": "Erinn",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Comic Book Extras (Road to Hell)"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "At the end of the Zombie's Phase, spawn 1 Walker in Erinn's Zone.",
    "rulesPt": "No fim da Fase dos Zumbis, adicione 1 Lerdo na Zona de Erinn.",
    "imagePath": "/cards/enemies/necromancers/erinn.webp"
  },
  {
    "id": "evil_troy",
    "slug": "evil-troy",
    "nameEn": "Evil Troy",
    "namePt": "Evil Troy",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Huntsman Pack",
      "Evil Troy Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "When killed, put him back in his Spawn Zone and don't remove a Spawn Token, unless a Damage 3 (or more) Attack, or Dragon Fire, was used.",
    "rulesPt": "Quando eliminado o coloque de volta em sua Zona de aparecimento a menos que um ataque de dano 3 ou Fogo de Dragão tenha sido utilizado.",
    "imagePath": "/cards/enemies/necromancers/evil-troy.webp"
  },
  {
    "id": "foalan,_haunter_of_northweald",
    "slug": "foalan-haunter-of-northweald",
    "nameEn": "Foalan, Haunter of Northweald",
    "namePt": "Foalan, Assombração de Northweald",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Special Guest Paul Bonner 2"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "If any Survivor enters Faolan's Zone, or if Faolan enters a Survivor's Zone, the Survivor immediately suffers a hit for Damage 2",
    "rulesPt": "Se qualquer Sobrevivente entrar na zona de Faolan ou Faolan entrar na zona do Sobrevivente, ele imediatamente sofre um ataque de 2 de dano.",
    "imagePath": "/cards/enemies/necromancers/foalan-haunter-of-northweald.webp"
  },
  {
    "id": "grand_vizier",
    "slug": "grand-vizier",
    "nameEn": "Grand Vizier",
    "namePt": "Grand Vizier",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "La Compagnia Della Forca"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": "1/2",
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Cannot be eliminated if there are other Zombies in his Zone. If there are no Zombies in his Zone when he activates, he moves up to 2 Zones instead of 1.",
    "rulesPt": "Não pode ser eliminada se houver outros Zumbis em sua zona. Se não houverem Zumbis em sua Zona quando ele Ativar, ele se move 2 Zonas ao invés de 1.",
    "imagePath": "/cards/enemies/necromancers/grand-vizier.webp"
  },
  {
    "id": "grand_inquisitor_innsmouth",
    "slug": "grand-inquisitor-innsmouth",
    "nameEn": "Grand Inquisitor Innsmouth",
    "namePt": "Grande Inquisidor Innsmouth",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Special Guest Sean A. Murray"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "No Line Of Sight can be drawn to Innsmouth's Zone by Actors outside of it.",
    "rulesPt": "Não é possivel traçar linha de visão para Grande Inquisidor Innsmouth de fora de sua zona.",
    "imagePath": "/cards/enemies/necromancers/grand-inquisitor-innsmouth.webp"
  },
  {
    "id": "grin",
    "slug": "grin",
    "nameEn": "Grin",
    "namePt": "Grin",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Knight Pack",
      "Grin and Scowl Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 2,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "2 zone movement.",
    "rulesPt": "2 zonas por movimento.",
    "imagePath": "/cards/enemies/necromancers/grin.webp"
  },
  {
    "id": "hannya",
    "slug": "hannya",
    "nameEn": "Hannya",
    "namePt": "Hannya",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Each miss rolled while attacking Zombies in Hannya's Zone (including Hannya itself) inflicts 1 Wound to the Survivor performing the attack. This rule applies for Combat Actions (Magic, Melee, or Ranged) and Siege Actions (Green Horde). Armor rolls are allowed.",
    "rulesPt": "Cada erro rolado ao atacar Zumbis na Zona de Hannya (incluindo o próprio Hannya) inflige 1 Ferimento ao Sobrevivente que realizou o ataque. Esta regra se aplica a Ações de Combate (Magia, Corpo a Corpo ou Longo Alcance) e Ações de Cerco (Green Horde). Rolagens de Armadura são permitidas.",
    "imagePath": "/cards/enemies/necromancers/hannya.webp"
  },
  {
    "id": "kaguya",
    "slug": "kaguya",
    "nameEn": "Kaguya",
    "namePt": "Kaguya",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Each time Kaguya activates, Spawn 1 Walker in each Corruption Zone with 1 or more Survivor.",
    "rulesPt": "Cada vez que Kaguya é ativada, coloque 1 Lerdo em cada Zona de Corrupção que contenha 1 ou mais Sobreviventes.",
    "imagePath": "/cards/enemies/necromancers/kaguya.webp"
  },
  {
    "id": "lord_of_skulls",
    "slug": "lord-of-skulls",
    "nameEn": "Lord of Skulls",
    "namePt": "Lorde dos Crânios",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Special Guest Adrian Smith 2"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Spawns with both Doom and Gloom, if they are in the Zombie reserve.",
    "rulesPt": "Entra com Doom e Gloom, se eles estiverem na reserva de Zumbis.",
    "imagePath": "/cards/enemies/necromancers/lord-of-skulls.webp"
  },
  {
    "id": "mumm_ra_necromancer",
    "slug": "mumm-ra-necromancer",
    "nameEn": "Mumm-Ra Necromancer",
    "namePt": "Mumm-Ra Necromante",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Thundercats Pack 3"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Whenever you draw a Necromancer card and Mumm-Ra (Necromancer) is on the board, replace Mumm-Ra (Necromancer) with Mumm-Ra (Abomination) instead.",
    "rulesPt": "Sempre que você comprar uma carta de Necromante e Mumm-Ra (Necromante) estiver no tabuleiro, troque Mumm-Ra (Necromante) por Mumm-Ra (Abominação) ao invés disso.",
    "imagePath": "/cards/enemies/necromancers/mumm-ra-necromancer.webp"
  },
  {
    "id": "orc_necromancer",
    "slug": "orc-necromancer",
    "nameEn": "Orc Necromancer",
    "namePt": "Necromante Orc",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Green Horde"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Orc Necromancer",
    "rulesPt": "Necromante Orc",
    "imagePath": "/cards/enemies/necromancers/orc-necromancer.webp"
  },
  {
    "id": "defiler_necromancer",
    "slug": "defiler-necromancer",
    "nameEn": "Defiler Necromancer",
    "namePt": "Necromante Profanador",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "White Death"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": "",
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Put a Defiler Spawn Zone in its entry Zone. The Defiler Spawn Zone spawns Zombies last during the Spawn Step, including the Game Round it was set on the board. Defiler Necromancers place a Corruption token in their entry Zone, if there is none, creating a Corruption Zone. Each time the Defiler Necromancer would move (including during an extra Activation), the Zombie Spawn token it came from is moved instead. It moves 1 Zone towards the Beacon, taking the shortest route, going through walls and climbing Battlement Walkways. If several routes share the same length, players choose. Place a Corruption token in the destination Zone, if there is none, creating a Corruption Zone. Whenever Corruption reaches a Zone with an Objective, the Objective token is discarded (maybe foiling the game as well, according to the Quest’s objectives). If Corruption reaches the Beacon’s Zone, the game is lost. The Defiler Necromancer attacks any Survivor standing in its Zone during its Activation, instead of moving. Whenever a Defiler Necromancer is eliminated remove its Defiler Spawn token.",
    "rulesPt": "Coloque uma ficha de Zona de Entrada de Profanadores em sua Zona de entrada. A Zona de Entrada de Profanadores é a última a fazer Zumbis entrarem na Fase de Entrada, incluindo na Rodada em que é colocada em jogo. Necromantes Profanadores colocam uma ficha de Corrupção em sua Zona de entrada, se não houver uma, crie uma Zona de Corrupção. Cada vez que o Necromante Profanador for se mover (incluindo Ativação Extra), a Zona de entrada de Zumbis que surgiu sem move ao invés disso. Ela se move 1 Zona em direção ao Farol, pegando a rota mais curta, atravessando paredes e subindo Passadiças de Ameias. Se múltiplas rotas possuírem a mesma distância os jogadores escolhem. Coloque uma ficha de Corrupção na Zona destino se não houver uma, criando uma Zona de Corrupção. Sempre que a Corrupção alcançar a Zona com um Objetivo, a ficha de Objetivo é descartada (o que pode ocasionar em derrota de acordo com os objetivos da Missão escolhida). Se a Corrupção alcançar a Zona do Farol, os jogadores perdem o jogo. O Necromante Profanador ataca qualquer Sobrevivente em sua Zona em sua Ativação ao invés de se mover. Sempre que o Necromante Profanador for eliminado, remova sua Zona de Entrada de Profanadores.",
    "imagePath": "/cards/enemies/necromancers/defiler-necromancer.webp"
  },
  {
    "id": "the_sparrow",
    "slug": "the-sparrow",
    "nameEn": "The Sparrow",
    "namePt": "O Pardal",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "La Compagnia Della Forca"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Spawns with 2 \"Shadow Knights\" (use 2 Brutes to represent them).",
    "rulesPt": "Entra com 2 Cavaleiros das Sombras (use 2 Brutos para representá-los)",
    "imagePath": "/cards/enemies/necromancers/the-sparrow.webp"
  },
  {
    "id": "ostokar",
    "slug": "ostokar",
    "nameEn": "Ostokar",
    "namePt": "Ostokar",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Special Guest Naïade"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Each time he gets an Extra Activation, all Zombies in his Zone also get an Extra Activation.",
    "rulesPt": "Sempre que ele ganhar uma Ativação extra, todos os zumbis em sua zona também ganham.",
    "imagePath": "/cards/enemies/necromancers/ostokar.webp"
  },
  {
    "id": "queen_medea",
    "slug": "queen-medea",
    "nameEn": "Queen Medea",
    "namePt": "Queen Medea",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Huntsman Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Cannot be eliminated if there are other Zombies in her Zone. Dragon Fire eliminates her as normal.",
    "rulesPt": "Não pode ser eliminada se houver outros Zumbis em sua zona. Fogo de Dragão funciona normalmente.",
    "imagePath": "/cards/enemies/necromancers/queen-medea.webp"
  },
  {
    "id": "queen_severa",
    "slug": "queen-severa",
    "nameEn": "Queen Severa",
    "namePt": "Rainha Severa",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "0-3",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Have a 3 range attack.",
    "rulesPt": "Possui alcance de ataque 3",
    "imagePath": "/cards/enemies/necromancers/queen-severa.webp"
  },
  {
    "id": "rat_king",
    "slug": "rat-king",
    "nameEn": "Rat King",
    "namePt": "Rato Rei",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Rat King & Swamp Troll"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "When the Rat King spawns, also spawn the indicated number of Swarms of Ratz with it, according to the current Danger Level. After the Rat King performs an Extra Activation, add 1 Swarm Of Ratz miniature in its Zone (if available). Then, all Swarms Of Ratz on the board get an Extra Activation.",
    "rulesPt": "Quando Rato Rei Entra, também entra o número indicado de Enxame de Ratoz com ele de acordo com o Nível de Perigo. Depois que Rato Rei realizar uma Ação Extra, adicione 1 Enxame de Ratoz em sua Zona. Então todos os Enxames de Ratoz no tabuleiro ganham uma Ativação Extra.",
    "imagePath": "/cards/enemies/necromancers/rat-king.webp"
  },
  {
    "id": "tengu",
    "slug": "tengu",
    "nameEn": "Tengu",
    "namePt": "Tengu",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 2,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "The Survivor eliminating Tengu earns the usual 1 AP for eliminating a Necromancer, then earn enough AP to get to the first notch of the next Danger Level.",
    "rulesPt": "O Sobrevivente que eliminar Tengu ganha os Pontos de Adrenalina usuais (1) por eliminar um Necromante, e então ganha PA o suficiente para chegar ao primeiro marco do próximo Nível de Perigo.",
    "imagePath": "/cards/enemies/necromancers/tengu.webp"
  },
  {
    "id": "the_blackheart",
    "slug": "the-blackheart",
    "nameEn": "The Blackheart",
    "namePt": "The Blackheart",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Special Guest Stefan Kopinski"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 2,
      "ap": 1
    },
    "rulesEn": "Need 2 damage to be killed.",
    "rulesPt": "Precisa de 2 de dano para ser eliminado.",
    "imagePath": "/cards/enemies/necromancers/the-blackheart.webp"
  },
  {
    "id": "to_me_ku_pa",
    "slug": "to-me-ku-pa",
    "nameEn": "To-Me Ku-Pa",
    "namePt": "To-Me Ku-Pa",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Special Guest Carl Critchlow"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Spawns with a Standard Abomination. If none are available: extra Activation for all Standard Abominations.",
    "rulesPt": "Entra em jogo com uma Abominação Padrão. Se nenhuma estiver disponível: Ativação extra para todas Abominações Padrão.",
    "imagePath": "/cards/enemies/necromancers/to-me-ku-pa.webp"
  },
  {
    "id": "yuki_onna",
    "slug": "yuki-onna",
    "nameEn": "Yuki-onna",
    "namePt": "Yuki-onna",
    "category": "necromancers",
    "enemyClass": "necromancer",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "At the start of each Game Round, each Survivor having a Line of Sight on the Yuki-Onna gets 1 Freeze token on their Dashboard, representing the Necromancer's icy hold over them. A Survivor with a Freeze token loses 1 Action at the start of their ensuing Turn. Then, discard the Freeze token.",
    "rulesPt": "No início de cada Rodada, cada Sobrevivente que tiver Linha de Visão para a Yuki-onna recebe 1 ficha de Congelamento em sua Ficha de Sobrevivente, representando o domínio gélido do Necromante sobre eles. Um Sobrevivente com uma ficha de Congelamento perde 1 Ação no início do seu Turno subsequente. Em seguida, descarte a ficha de Congelamento.",
    "imagePath": "/cards/enemies/necromancers/yuki-onna.webp"
  },
  {
    "id": "ablobination",
    "slug": "ablobination",
    "nameEn": "Ablobination",
    "namePt": "Abolhominável",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Zombie Bosses Abomination Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "0-1",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Hits everyone in the range.",
    "rulesPt": "Acerta todos em seu alcance.",
    "imagePath": "/cards/enemies/abominations/ablobination.webp"
  },
  {
    "id": "abominabunny",
    "slug": "abominabunny",
    "nameEn": "Abominabunny",
    "namePt": "Abominabunny",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": "",
      "move": 1,
      "lethal": "",
      "ap": 5
    },
    "rulesEn": "Targets all Survivors in its Zone upon Attacking. Kills every Survivor it targets, no matter the remaining Health, Armor, or additional game effects. Can only be killed with a Dragon Fire effect.",
    "rulesPt": "Acerta todos os Sobreviventes na zona alvo. Elimina todos os alvos, não importando vida restante, rolagem de armadura ou efeitos de jogo. Só pode ser eliminado com Fogo de Dragão.",
    "imagePath": "/cards/enemies/abominations/abominabunny.webp"
  },
  {
    "id": "god_eater_abomination",
    "slug": "god-eater-abomination",
    "nameEn": "God-Eater Abomination",
    "namePt": "Abominação Devoradora de Deuses",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Eternal Empire"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "God-Eater Abominations ignore ramparts and don't need Stairs to climb on or leave Battlement Walkways. A God-Eater Abomination attacks as usual, but always moves towards the nearest Zone with a Chi Statue. If several Chi Statues are within the same distance, players choose. If no Chi Statue remains on the board, the God-Eater Abomination behaves like a typical Abomination. A God-Eater Abomination attacks Chi Statues as if they were Survivors, destroying them with a single Attack. Broken Chi Statues can no longer be used. If a God-Eater Abomination attacks in a Zone with both a Chi Statue and Survivors, players choose the target. Upon elimination, place a random Vault Weapon if any are available, facedown, in the God-Eater Abomination's Zone. Any Survivor in this Zone may spend an Action to take the Vault Weapon. They may then reorganize their inventory for free.",
    "rulesPt": "Abominação Devoradora de Deuses ignora muralhas e não precisa de Escadas para subir ou descer de Passadiças de Ameias. Abominação Devoradora de Deuses ataca normalmente, mas sempre se move em direção a Zona com uma Estátua Chi mais próxima. Se várias Estátuas Chi estiverem na mesma distancia os jogadores escolhem. Se não houverem Estátuas Chi restantes, Abominação Devoradora de Deuses se comporta como uma Abominação comum. Abominação Devoradora de Deuses ataca Estátuas Chi como se fossem Sobreviventes, destruindo-as com um Ataque. Estátuas de Chi quebradas não podem mais ser utilizadas. Se Abominação Devoradora de Deuses atacar em uma Zona com uma Estátua de Chi e um Sobrevivente os jogadores decidem o alvo. Ao ser eliminado coloque uma Arma de Cripta aleatória virada para baixo na Zona da Abominação Devoradora de Deuses. Qualquer Sobrevivente na Zona pode gastar uma Ação para pegar a Arma de Cripta. Ele pode então reorganizar seu inventário gratuitamente.",
    "imagePath": "/cards/enemies/abominations/god-eater-abomination.webp"
  },
  {
    "id": "khan_abomination",
    "slug": "khan-abomination",
    "nameEn": "Khan Abomination",
    "namePt": "Abominação Khan",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "White Death"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Khan Abominations ignore Ramparts and don’t need Stairs to climb on, or leave, Battlement Walkways. Upon elimination, place a random Vault Weapon (if any is available), facedown, in the Khan Abomination’s Zone. Any Survivor in this Zone may spend an Action to take the Vault Weapon. Then, they may reorganize their inventory for free.",
    "rulesPt": "Abominação Khan ignora muralhas e não precisa de Escadas para subir ou descer de Passadiças de Ameias. Ao ser eliminado coloque uma Arma de Cripta aleatória virada para baixo na Zona da Abominação Khan. Qualquer Sobrevivente na Zona pode gastar uma Ação para pegar a Arma de Cripta. Ele pode então reorganizar seu inventário gratuitamente.",
    "imagePath": "/cards/enemies/abominations/khan-abomination.webp"
  },
  {
    "id": "tainted_abomination",
    "slug": "tainted-abomination",
    "nameEn": "Tainted Abomination",
    "namePt": "Abominação Maculada",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Friends and Foes"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 3,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "A Survivor killing a Tainted Abomination standing in their Zone endures a single hit in return, inflicting 3 Wounds. No Armor roll is allowed.",
    "rulesPt": "Um Sobrevivente que abater uma Abominação Maculada estando na mesma zona recebe um ataque de 3 de dano. Rolagens de armadura não são permitidas.",
    "imagePath": "/cards/enemies/abominations/tainted-abomination.webp"
  },
  {
    "id": "orc_abomination",
    "slug": "orc-abomination",
    "nameEn": "Orc Abomination",
    "namePt": "Abominação Orc",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Green Horde"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 3,
      "move": 1,
      "lethal": 3,
      "ap": 1
    },
    "rulesEn": "Orc Abomination",
    "rulesPt": "Abominação Orc",
    "imagePath": "/cards/enemies/abominations/orc-abomination.webp"
  },
  {
    "id": "abominalpha",
    "slug": "abominalpha",
    "nameEn": "Abominalpha",
    "namePt": "Abominalfa",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Knight Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 3,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "3 Actions. As long as an Abominalpha is on the board, when Runners (of any type) are spawned, spawn the same number of Zombie Wolfz instead.",
    "rulesPt": "3 Ações. Enquanto Abominalfa estiver em jogo, sempre que houver uma entrada de Corredores, coloque Loboz Zumbis no lugar.",
    "imagePath": "/cards/enemies/abominations/abominalpha.webp"
  },
  {
    "id": "abominarat",
    "slug": "abominarat",
    "nameEn": "Abominarat",
    "namePt": "Abominarato",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Knight Pack",
      "Abominarat and Dr Stormcrow Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "When an Abominarat Spawn Card is drawn, it spawns 1 Zone away from the noisiest Zone on the board, in a Zone with an open passage to it.",
    "rulesPt": "Quando Abominarato entra, sua entrada será a uma zona de distância da zona mais barulhenta do tabuleiro, com passagem livre para ela.",
    "imagePath": "/cards/enemies/abominations/abominarat.webp"
  },
  {
    "id": "abominotaur",
    "slug": "abominotaur",
    "nameEn": "Abominotaur",
    "namePt": "Abominatouro",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Zombie Bosses Abomination Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Breaks walls and doors while mooving.",
    "rulesPt": "Quebra paredes e portas enquanto se move.",
    "imagePath": "/cards/enemies/abominations/abominotaur.webp"
  },
  {
    "id": "abominatroll",
    "slug": "abominatroll",
    "nameEn": "Abominatroll",
    "namePt": "Abominatrol",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Zombie Bosses Abomination Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": "1/3",
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": "",
      "ap": 5
    },
    "rulesEn": "Can only be killed by Dragon Fire. Have 3 Actions to spend whenever they activate while having a Line Of Sight on a Survivor.",
    "rulesPt": "Só pode ser abatido com Fogo de Dragão. Possui 3 Ações caso possua Linha de Visão a pelo menos um Sobrevivente no inicio de sua Ativação.",
    "imagePath": "/cards/enemies/abominations/abominatroll.webp"
  },
  {
    "id": "baalberith",
    "slug": "baalberith",
    "nameEn": "Baalberith",
    "namePt": "Baalberith",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Massive Darkness 2 Crossover Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Upon Activation, choose the closest Survivor in Line of Sight (players choose if tied). That Survivor performs up to 1 Move and 1 Combat Action to attack another Survivor, if possible.",
    "rulesPt": "Quando Ativa, seleciona o Sobreviente mais próximo dentro da Linha de Visão. Este Sobrevivente realiza 1 Ação de Movimento e 1 Ação de Combate para atacar outro Sobrevivente, se possível.",
    "imagePath": "/cards/enemies/abominations/baalberith.webp"
  },
  {
    "id": "banshee",
    "slug": "banshee",
    "nameEn": "Banshee",
    "namePt": "Banshee",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Massive Darkness 2 Crossover Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "After Activation, all Survivors at Range 0-1 get a special Noise token. At the end of Banshee's next Activation, all Survivors with such a Noise token are killed. Remove these Noise tokens if Banshee is killed.",
    "rulesPt": "Depois da Ativação, todos os Sobreviventes no Alcance 0-1 ganham uma ficha de Barulho especial. No final da próxima Ativação da Banshee, todos os Sobreviventes com esta ficha de Barulho são eliminados. Remova as fichas se Banshee for eliminada.",
    "imagePath": "/cards/enemies/abominations/banshee.webp"
  },
  {
    "id": "bebop",
    "slug": "bebop",
    "nameEn": "Bebop",
    "namePt": "Bebop",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "TMNT Bebop & Rocksteady"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "0-0/0-1",
      "damage": 1,
      "move": 1,
      "lethal": "2/3",
      "ap": 5
    },
    "rulesEn": "Only requires 2 damage to be eliminated. At the start of the Zombie Phase, if Rocksteady is not already on the board, spawn him on the Spawn Zone closest to Bebop. If Rocksteady is on the board: Requires Damage 3 to eliminate. Gains Reach (Can Attack at Range 1).",
    "rulesPt": "Requer apenas Dano 2 para ser eliminado. No início da Fase dos Zumbis, se Rocksteady ainda não estiver no tabuleiro, coloque-o na Zona de Entrada mais próxima de Bebop. Se Rocksteady estiver no tabuleiro: Requer Dano 3 para ser eliminado. Ganha Alcance (Pode atacar no Alcance 1).",
    "imagePath": "/cards/enemies/abominations/bebop.webp"
  },
  {
    "id": "bishamon",
    "slug": "bishamon",
    "nameEn": "Bishamon",
    "namePt": "Bishamon",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "As long as Bishamon is on the board, Survivors cannot earn new Vault Weapons. They still can use the ones they already own. Upon elimination, place 1D6 random Vault Weapons (if any are available), facedown, in Bishamon's Zone. Any Survivor in this Zone may spend an Action to take 1 Vault Weapon. Then, they may reorganize their inventory for free.",
    "rulesPt": "Enquanto Bishamon estiver no tabuleiro, os Sobreviventes não podem ganhar novas Armas de Cripta. Eles ainda podem usar as que já possuem. Ao ser eliminado, coloque 1D6 (role um dado de 6 faces) Armas de Cripta aleatórias (se houver alguma disponível), viradas para baixo, na Zona de Bishamon. Qualquer Sobrevivente nesta Zona pode gastar uma Ação para pegar 1 Arma de Cripta. Em seguida, eles podem reorganizar seu inventário de graça.",
    "imagePath": "/cards/enemies/abominations/bishamon.webp"
  },
  {
    "id": "horseman",
    "slug": "horseman",
    "nameEn": "Horseman",
    "namePt": "Cavaleiro",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Massive Darkness 2 Crossover Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 2,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "As long as Horseman is in play, Survivors cannot perform Enchantment and Magic Actions.",
    "rulesPt": "Enquanto Cavaleiro estiver em jogo, Sobreviventes não podem realizar Ações de Encantamento e Mágicas.",
    "imagePath": "/cards/enemies/abominations/horseman.webp"
  },
  {
    "id": "cerberus",
    "slug": "cerberus",
    "nameEn": "Cerberus",
    "namePt": "Cérbero",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Massive Darkness 2 Crossover Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 2,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Cerberus moves up to 2 Zones per Activation. After its Activation, all Survivors in its Zone receive 1 Wound.",
    "rulesPt": "Cérbero se move até 2 Zonas por Ativação. Depois de sua Ativação, todos os Sobreviventes em sua Zona recebem 1 Ferimento.",
    "imagePath": "/cards/enemies/abominations/cerberus.webp"
  },
  {
    "id": "chromatiz",
    "slug": "chromatiz",
    "nameEn": "Chromatiz",
    "namePt": "Chromatiz",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": "2/3",
      "range": "",
      "damage": "2/3",
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "At the start of each of Chromatiz’s activations, determine how many Actions it has and what Damage it deals during this activation:\nChromatiz has 3 Actions, but only 2 Actions if any female Survivors are within Line Of Sight.\nChromatiz inflicts Damage 3, but only Damage 2 if any male Survivors are within Line Of Sight.\nFamiliars don’t count.",
    "rulesPt": "No início da ativação de Chromatiz escolha um dos efeitos:\nChromatiz tem 3 ações, mas somente 2 ações se qualquer Sobrevivente mulher estiver em sua linha de visão.\nChromatiz inflinge dano 3, mas somente dano 2 se qualquer sobrevivente homem estiver em sua linha de visão.",
    "imagePath": "/cards/enemies/abominations/chromatiz.webp"
  },
  {
    "id": "doom",
    "slug": "doom",
    "nameEn": "Doom",
    "namePt": "Doom",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Special Guest Adrian Smith 2"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 2,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Moves up to 2 Zones per Activation to reach their target Zone and considers the Lord of Skulls’ Zone as the noisiest on the board.",
    "rulesPt": "2 zonas por movimento e sempre considera a zona de Lorde dos Crânios como a zona mais barulhenta.",
    "imagePath": "/cards/enemies/abominations/doom.webp"
  },
  {
    "id": "azure_dragon",
    "slug": "azure-dragon",
    "nameEn": "Azure Dragon",
    "namePt": "Dragão Azul",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Divine Beasts"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "At the start of the Zombies Phase, all Survivors within Range 2 and in Line of Sight suffer 1 Wound. Instead of performing a normal Action, at the beginning of the Zombies Phase, draw 1 Action card from the Azure Dragon Action deck and perform the Action listed on the card. If there are no Action cards to draw, shuffle the discarded Action cards to create a new deck and draw from that. When the Azure Dragon is eliminated the Survivor eliminating it earns the AP, along with the 'Lucky' Skill card. The Skill rewarded is considered acquired at Blue Level and kept until the end of the game. It does not occupy an Inventory slot and cannot be traded, discarded or lost.",
    "rulesPt": "No início da Fase dos Zumbis, todos os Sobreviventes no Alcance 2 e na Linha de Visão sofrem 1 Ferimento. Em vez de realizar uma Ação normal, no início da Fase dos Zumbis, compre 1 carta de Ação do baralho de Ação do Dragão Azul e realize a Ação listada na carta. Se não houver cartas de Ação para comprar, embaralhe as cartas de Ação descartadas para criar um novo baralho e compre dele. Quando o Dragão Azul for eliminado, o Sobrevivente que o eliminar ganha PA, junto com a carta de Habilidade 'Sortudo'. A Habilidade recompensada é considerada adquirida no Nível Azul e mantida até o final do jogo. Ela não ocupa um espaço no Inventário e não pode ser trocada, descartada ou perdida.",
    "imagePath": "/cards/enemies/abominations/azure-dragon.webp"
  },
  {
    "id": "feral_dragon",
    "slug": "feral-dragon",
    "nameEn": "Feral Dragon",
    "namePt": "Dragão Feral",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "0-1",
      "damage": 2,
      "move": 1,
      "lethal": 2,
      "ap": 1
    },
    "rulesEn": "Attacks by breathing fire at the Zone with the most Survivors within Range 0-1 (if there are any). No Line Of Sight is required, and the fire breath can be done diagonally. If several Zones are eligible, players choose. All Zombies standing in the target Zone are killed, no matter their type and immunities. No adrenaline point is gained. Survivors automatically scramble to escape the Dragon Breath unscathed. Roll a die on the Compass card for each Survivor and Siege Engine miniature in the target Zone. It is pushed 1 Zone away in the corresponding direction (this is not a Move). A Survivor or Siege Engine can’t leave the board or cross a wall this way. Instead, it stays in the Zone. A Survivor still standing in the target Zone suffers 2 Wounds (no Armor roll). A Siege Engine still standing in the target Zone is destroyed. If the target Zone is a Waterhole Zone, the Dragon doesn’t Attack (it knows fire would be a waste).",
    "rulesPt": "Ataca com uma baforada de fogo na zona com mais Sobreviventes dentro de seu alcance. Não necessita de linha de visão e pode ser realizado na diagonal. Todos os Zumbis na zona são eliminados, não importando imunidades ou tipo e nenhum ponto de adrenaline é ganho. Então os Sobreviventes automaticamente tentam se esquivar do ataque. Role um dado na carta de bússola para cada Sobrevivente e Arma de Cerco. Eles se movem 1 zona na direção designada. Se não for possível realizar o movimento o Sobrevivente recebe 2 de dano e a Arma de Cerco é destruída. Se for uma zona de charco o Dragão não ataca.",
    "imagePath": "/cards/enemies/abominations/feral-dragon.webp"
  },
  {
    "id": "necromantic_dragon",
    "slug": "necromantic-dragon",
    "nameEn": "Necromantic Dragon",
    "namePt": "Dragão Necromântico",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "No Rest for the Wicked"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "0-1",
      "damage": "",
      "move": 1,
      "lethal": 2,
      "ap": 1
    },
    "rulesEn": "Attacks by spawning a Zombie card in the zone with the most survivor withing his range. No line of sight is required and can be done diagonally.",
    "rulesPt": "Ataca realizando uma entrada de Zumbi na zona alvo dentro de seu alcance. Não precisa de linha de visão e pode ser realizado na diagonal.",
    "imagePath": "/cards/enemies/abominations/necromantic-dragon.webp"
  },
  {
    "id": "wicker_eddie",
    "slug": "wicker-eddie",
    "nameEn": "Wicker Eddie",
    "namePt": "Eddie de Vime",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Iron Maiden Pack 3"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Wicker Eddie can only be eliminated by using 2 Dragon Fire on the same Round.",
    "rulesPt": "Eddie de Vime só pode ser eliminado utilizando 2 Fogo de Dragão na mesma Rodada.",
    "imagePath": "/cards/enemies/abominations/wicker-eddie.webp"
  },
  {
    "id": "fear_eddie",
    "slug": "fear-eddie",
    "nameEn": "Fear Eddie",
    "namePt": "Eddie do Medo",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Iron Maiden Pack 3"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "0-1",
      "damage": 1,
      "move": "",
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Fear Eddie cannot Move. When Fear Eddie activates, any Survivor in a Zone without another Survivor suffers 1 Wound.",
    "rulesPt": "Eddie do Medo não pode se Mover. Quando Eddie do Medo for ativado, qualquer Sobreviente em uma Zona sem nenhum outro Sobrevivente sofre 1 Ferimento.",
    "imagePath": "/cards/enemies/abominations/fear-eddie.webp"
  },
  {
    "id": "pharaoh_eddie",
    "slug": "pharaoh-eddie",
    "nameEn": "Pharaoh Eddie",
    "namePt": "Eddie Faraó",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Iron Maiden Pack 1"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": "",
      "range": "",
      "damage": "",
      "move": "",
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Pharaoh Eddie cannot Move or Attack. All Zombies activating in a Zone with no Survivors perform 1 extra Action.",
    "rulesPt": "Eddie Faraó não pode se Mover ou Atacar. Todos os Zumbis ativando em uma Zona sem Sobreviventes realizam 1 Ação extra.",
    "imagePath": "/cards/enemies/abominations/pharaoh-eddie.webp"
  },
  {
    "id": "swamp_lurker",
    "slug": "swamp-lurker",
    "nameEn": "Swamp Lurker",
    "namePt": "Espreitador do Pântano",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 3,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "As long as it stands in a Waterhole Zone, cannot be targeted by Attacks or killed in any way. Other game effects, like Skills or the chosen Quest’s special rules, still apply.",
    "rulesPt": "Enquanto estiver em uma zona de charco não pode ser alvo de ataques ou eliminado de forma alguma. Outros efeitos de jogo como habilidades e regras especiais da missão escolhida continuam funcionando.",
    "imagePath": "/cards/enemies/abominations/swamp-lurker.webp"
  },
  {
    "id": "zombie_giant",
    "slug": "zombie-giant",
    "nameEn": "Zombie Giant",
    "namePt": "Gigante Zumbi",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 2,
      "range": "0-1",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Can trace Lines Of Sight over buildings and Hegdes to Zones beyond them. Likewise, Actors in these Zones can trace Lines Of Sight to the Zombie Giant. At the start of each Zombies’ Phase, before any Zombies activate, a Zombie Giant throws a Zombie standing in its Zone at the Survivors (Dragons and Giants are excluded). The thrown Zombie is chosen following the Targeting Priority Order. Its miniature is removed from the board, then placed up to 2 Zones closer to its target Zone, within the Zombie Giant’s Line Of Sight. If several Zombies share the same Priority Order, and several destination Zones can be designated, players choose.",
    "rulesPt": "Possui linha de visão sobre construções, assim como também pode ser visto. No começo da fase dos Zumbis arremessa um Zumbi que esteja em sua zona em direção aos Sobreviventes. O Zumbi é escolhido de acordo com a ordem de prioridade. O Zumbi é posicionado até 2 zonas próximo da zona alvo, dentro da linha de visão do Gigante Zumbi.",
    "imagePath": "/cards/enemies/abominations/zombie-giant.webp"
  },
  {
    "id": "gloom",
    "slug": "gloom",
    "nameEn": "Gloom",
    "namePt": "Gloom",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Special Guest Adrian Smith 2"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 2,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Moves up to 2 Zones per Activation to reach their target Zone and considers the Lord of Skulls’ Zone as the noisiest on the board.",
    "rulesPt": "2 zonas por movimento e sempre considera a zona de Lorde dos Crânios como a zona mais barulhenta.",
    "imagePath": "/cards/enemies/abominations/gloom.webp"
  },
  {
    "id": "gorgomination",
    "slug": "gorgomination",
    "nameEn": "Gorgomination",
    "namePt": "Gorgominação",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Spawns in the noisiest Zone on the board, if it’s a building Zone. If the noisiest Zone is not a building Zone, the spawns in the nearest building Zone. Ignores walls and closed doors to set its route, and goes through them to move.",
    "rulesPt": "Aparece na zona mais barulhenta, caso seja uma estrutura. Caso não seja, aparece na estrutura mais próxima. Ignora paredes e portas ao se mover.",
    "imagePath": "/cards/enemies/abominations/gorgomination.webp"
  },
  {
    "id": "vault_warden",
    "slug": "vault-warden",
    "nameEn": "Vault Warden",
    "namePt": "Guardião da Cripta",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "A Survivor killing the Vault Warden gets a random Vault weapon card drawn from the deck (in addition to the usual 5 experience points).",
    "rulesPt": "O Sobrevivente que eliminar o Guardião da Cripta ganha uma carta de Cripta.",
    "imagePath": "/cards/enemies/abominations/vault-warden.webp"
  },
  {
    "id": "hachiman",
    "slug": "hachiman",
    "nameEn": "Hachiman",
    "namePt": "Hachiman",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Hachiman can only spawn once per game. As long as Hachiman is on the board, all Zombies attack twice whenever they attack. The Survivor eliminating Hachiman earns its miniature and keeps it near their Dashboard as a trophy. The Survivor earns the '+1 free Combat Action' Skill until the end of the game.",
    "rulesPt": "Hachiman só pode entrar no tabuleiro uma vez por jogo. Enquanto Hachiman estiver no tabuleiro, todos os Zumbis atacam duas vezes sempre que atacarem. O Sobrevivente que eliminar Hachiman ganha sua miniatura e a mantém perto de sua Ficha como um troféu. O Sobrevivente ganha a Habilidade '+1 Ação de Combate grátis' até o final do jogo.",
    "imagePath": "/cards/enemies/abominations/hachiman.webp"
  },
  {
    "id": "horde_brother",
    "slug": "horde-brother",
    "nameEn": "Horde Brother",
    "namePt": "Irmão da Horda",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 3,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "When is spawned, add another Abomination miniature (your choice) in the Horde. If no Abomination can be added to the Horde, the immediately gets an Extra Activation.",
    "rulesPt": "Quando surgir adicione uma Abominação a sua escolha à Horda. Se não houver nenhuma Abominação disponível ganha uma ativação extra imediatamente.",
    "imagePath": "/cards/enemies/abominations/horde-brother.webp"
  },
  {
    "id": "kijin",
    "slug": "kijin",
    "nameEn": "Kijin",
    "namePt": "Kijin",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 2,
      "range": "0-1",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "The Kijin can trace Lines of Sight over buildings and Hedges (Green Horde) to Zones beyond them. Likewise, Actors in these Zones can trace Lines of Sight to the Kijin. All Survivors standing in its target Zone suffer the Attack. As long as the Kijin is on the board, each Survivor loses 1 Chi (down to a minimum of O) at the start of their Turn.",
    "rulesPt": "O Kijin pode traçar Linhas de Visão sobre prédios e Sebes (Green Horde) para Zonas além deles. Da mesma forma, Atores nessas Zonas podem traçar Linhas de Visão para o Kijin. Todos os Sobreviventes que estiverem em sua Zona alvo sofrem o Ataque. Enquanto o Kijin estiver no tabuleiro, cada Sobrevivente perde 1 Chi (até o mínimo de 0) no início do seu Turno.",
    "imagePath": "/cards/enemies/abominations/kijin.webp"
  },
  {
    "id": "kumiho",
    "slug": "kumiho",
    "nameEn": "Kumiho",
    "namePt": "Kumiho",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "As long as Kumiho is on the board, the Players Phase is played at random. Roll a die for each player who did not play their Turn yet. The player getting the highest roll plays their Turn. Re-roll in case of a tie. Keep on until each player has played their Turn.",
    "rulesPt": "Enquanto Kumiho estiver no tabuleiro, a Fase dos Jogadores é jogada de forma aleatória. Role um dado para cada jogador que ainda não jogou seu Turno. O jogador que obtiver a maior rolagem joga o seu Turno. Role novamente em caso de empate. Continue até que cada jogador tenha jogado o seu Turno.",
    "imagePath": "/cards/enemies/abominations/kumiho.webp"
  },
  {
    "id": "werezombie",
    "slug": "werezombie",
    "nameEn": "Werezombie",
    "namePt": "Lobizumbi",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Whenever is killed, immediately replace it with another available Abomination in your collection (you choose). If no Abomination is available, all Abominations on the board immediately get an Extra Activation.",
    "rulesPt": "Sempre que for abatido, coloque uma Abominação à sua escolha em seu lugar. Se não houver nenhuma disponível todas ganham uma ativação extra.",
    "imagePath": "/cards/enemies/abominations/werezombie.webp"
  },
  {
    "id": "wolfbomination",
    "slug": "wolfbomination",
    "nameEn": "Wolfbomination",
    "namePt": "Lobomição",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Wulfsburg"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 3,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "3 Actions per Activation.",
    "rulesPt": "3 Ações por Ativação.",
    "imagePath": "/cards/enemies/abominations/wolfbomination.webp"
  },
  {
    "id": "lord_janas",
    "slug": "lord-janas",
    "nameEn": "Lord Janas",
    "namePt": "Lord Janas",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Comic Book Extras (Road to Hell)"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "When Lord Janas spawns, move the Survivor with the highest Experience into his Zone.",
    "rulesPt": "Quando Lord Janas surge, mova o Sobrevivente com mais experiência para sua Zona.",
    "imagePath": "/cards/enemies/abominations/lord-janas.webp"
  },
  {
    "id": "marike_abomination",
    "slug": "marike-abomination",
    "nameEn": "Marike Abomination",
    "namePt": "Marike Abominação",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Comic Book Extras (Road to Hell)"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": "1+",
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Gains 1 additional Action for each Survivor in Line of Sight when it Activates.",
    "rulesPt": "Quando Ativar ganha 1 Ação adicional para cada Sobrevivente em sua Linha de Visão.",
    "imagePath": "/cards/enemies/abominations/marike-abomination.webp"
  },
  {
    "id": "nian",
    "slug": "nian",
    "nameEn": "Nian",
    "namePt": "Nian",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 4,
      "ap": 5
    },
    "rulesEn": "The Nian requires Damage 4 to be eliminated, minus 1 per Noise token on the board, to a minimum of 1. Cauldrons and Dragon Fire work as usual. NOTE: Survivors don't count toward the total. Only actual Noise tokens count!",
    "rulesPt": "O Nian requer Dano 4 para ser eliminado, menos 1 para cada ficha de Barulho no tabuleiro, até o mínimo de 1. Caldeirões e Fogo de Dragão funcionam normalmente. NOTA: Sobreviventes não contam para o total. Apenas as próprias fichas de Barulho contam!",
    "imagePath": "/cards/enemies/abominations/nian.webp"
  },
  {
    "id": "the_reaper",
    "slug": "the-reaper",
    "nameEn": "The Reaper",
    "namePt": "O Ceifador",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Massive Darkness 2 Crossover Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 2,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "At the end of each of The Reaper's Activations, each Survivor at Range 1 and within Line of Sight receives 1 Wound.",
    "rulesPt": "A cada final de turno da  Ativação do Ceifador, cada Sobrevivente no Alcance 1 e dentro da Linha de Visão recebe 1 Ferimento",
    "imagePath": "/cards/enemies/abominations/the-reaper.webp"
  },
  {
    "id": "the_magenta_covfefe_of_aargh",
    "slug": "the-magenta-covfefe-of-aargh",
    "nameEn": "The Magenta Covfefe of Aargh",
    "namePt": "O Covfefe Magenta de Aargh",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "As long as they have a Line of Sight on the Magenta Covfefe of Aargh, Survivors need to spend an extra Action whenever they want to perform a Move Action. Doesn’t apply if the Survivor stands in the same Zone as the Magenta Covfefe of Aargh. The normal penalty for having a Zombie in the same Zone still applies, though.",
    "rulesPt": "Enquanto o Sobrevivente tiver linha de visão para O Covfefe Magenta de Aargh ele precisa gastar uma ação extra para realizar ações de movimento. Não se aplica caso o Sobrevivente esteja na mesma zona que O Covfefe Magenta de Aargh, porém ainda sofre a penalidade de estar em a mesma zona que um Zumbi.",
    "imagePath": "/cards/enemies/abominations/the-magenta-covfefe-of-aargh.webp"
  },
  {
    "id": "vermillion_bird",
    "slug": "vermillion-bird",
    "nameEn": "Vermillion Bird",
    "namePt": "Pássaro Vermelho",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Divine Beasts"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 5
    },
    "rulesEn": "At the start of the Zombies Phase, other Zombies in the Vermillion Bird's Zone gain 1 Move Action. Instead of performing a normal Action, at the beginning of the Zombies Phase, draw 1 Action card from the Vermillion Bird Action deck and perform the Action listed on the card. If there are no Action cards to draw, remove the Vermillion Bird from the game and at the next End Phase spawn the White Tiger in the closest Spawn Zone. Last in Targeting Priority Order. Cannot be eliminated by Guards Attacks, and can only be eliminated by 2 hits with a Ranged weapon on a single Attack Action. When the Vermillion Bird is eliminated spawn the White Tiger in the closest Spawn Zone (if tied, players choose). The Survivor eliminating it earns the AP, along with the 'Sprint' Skill card. The Skill rewarded is considered acquired at Blue Level and kept until the end of the game. It does not occupy an Inventory slot and cannot be traded, discarded or lost.",
    "rulesPt": "No início da Fase dos Zumbis, outros Zumbis na Zona do Pássaro Vermelho ganham 1 Ação de Movimento. Em vez de realizar uma Ação normal, no início da Fase dos Zumbis, compre 1 carta de Ação do baralho de Ação do Pássaro Vermelho e realize a Ação listada na carta. Se não houver cartas de Ação para comprar, remova o Pássaro Vermelho do jogo e na próxima Fase Final coloque o Tigre Branco na Zona de Entrada mais próxima. Último na Ordem de Prioridade de Alvos. Não pode ser eliminado por Ataques de Guardas, e só pode ser eliminado por 2 acertos com uma arma de Longo Alcance em uma única Ação de Ataque. Quando o Pássaro Vermelho for eliminado, coloque o Tigre Branco na Zona de Entrada mais próxima (em caso de empate, os jogadores escolhem). O Sobrevivente que o eliminar ganha PA, junto com a carta de Habilidade 'Corrida'. A Habilidade recompensada é considerada adquirida no Nível Azul e mantida até o final do jogo. Ela não ocupa um espaço de Inventário e não pode ser trocada, descartada ou perdida.",
    "imagePath": "/cards/enemies/abominations/vermillion-bird.webp"
  },
  {
    "id": "siege_breaker",
    "slug": "siege-breaker",
    "nameEn": "Siege Breaker",
    "namePt": "Quebra Cerco",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Horde Box"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 3,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Prioritizes Moving toward Siege Engines rather than toward Survivors. Standard Zombie Move rules apply, favoring the closest Siege Engine over Survivors. Whenever the Siege Breaker and a Siege Engine are in the same Zone, the Siege Engine is destroyed. Be careful: according to the Quest’s briefing, this situation can lead to defeat!",
    "rulesPt": "Prioriza o movimento em direção a Armas de Cerco. Quando estiver em uma zona com uma Arma de Cerco ela imediatamente é destruída. Cuidado: dependendo da missão isto pode levar a uma derrota!",
    "imagePath": "/cards/enemies/abominations/siege-breaker.webp"
  },
  {
    "id": "queen_caenedra",
    "slug": "queen-caenedra",
    "nameEn": "Queen Caenedra",
    "namePt": "Rainha Caenedra",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Massive Darkness 2 Crossover Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Attacks against Queen Caenedra from Range 0-1 roll 2 less dice.",
    "rulesPt": "Ataques contra Rainda Caenedra no Alcance 0-1 rolam 2 dados a menos.",
    "imagePath": "/cards/enemies/abominations/queen-caenedra.webp"
  },
  {
    "id": "rocksteady",
    "slug": "rocksteady",
    "nameEn": "Rocksteady",
    "namePt": "Rocksteady",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "TMNT Bebop & Rocksteady"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": "1/2",
      "move": 1,
      "lethal": "2/3",
      "ap": 5
    },
    "rulesEn": "Only requires Damage 2 to eliminate. At the start of the Zombie Phase, if Bebop is not already on the board, spawn him on the Spawn Zone closest to Rocksteady. If Bebop is on the board: Requires Damage 3 to eliminate. Deals Damage 2.",
    "rulesPt": "Requer apenas Dano 2 para ser eliminado. No início da Fase dos Zumbis, se Bebop ainda não estiver no tabuleiro, coloque-o na Zona de Entrada mais próxima de Rocksteady. Se Bebop estiver no tabuleiro: Requer Dano 3 para ser eliminado. Causa Dano 2.",
    "imagePath": "/cards/enemies/abominations/rocksteady.webp"
  },
  {
    "id": "susano_wo",
    "slug": "susano-wo",
    "nameEn": "Susano-wo",
    "namePt": "Susano-wo",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "As long as Susano-wo is on the board, the Accuracy value of all Ranged weapons is considered to be 6.",
    "rulesPt": "Enquanto Susano-wo estiver no tabuleiro, o valor de Precisão de todas as armas de Longo Alcance é considerado como sendo 6.",
    "imagePath": "/cards/enemies/abominations/susano-wo.webp"
  },
  {
    "id": "black_tortoise",
    "slug": "black-tortoise",
    "nameEn": "Black Tortoise",
    "namePt": "Tartaruga Negra",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Divine Beasts"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 5
    },
    "rulesEn": "Instead of performing a normal Action, at the beginning of the Zombies Phase, draw 1 Action card from the Black Tortoise Action deck and perform the Action listed on the card. If there are no Action cards to draw, remove the Black Tortoise from the game and at the next End Phase spawn the Azure Dragon in the closest Spawn Zone. Last in Targeting Priority Order. Cannot be eliminated by Guards Attacks, and can only be eliminated by 2 hits with a Vault weapon on a single Attack Action. Other non-Abomination Zombies within Range 1 and in Line of Sight of the Black Tortoise need 2 Damage to eliminated. When the Black Tortoise is eliminated spawn the Azure Dragon in the closest Spawn Zone (if tied, players choose). The Survivor eliminating it earns the AP, along with the 'Iron hide' Skill card. The Skill rewarded is considered acquired at Blue Level and kept until the end of the game. It does not occupy an Inventory slot and cannot be traded, discarded or lost.",
    "rulesPt": "Em vez de realizar uma Ação normal, no início da Fase dos Zumbis, compre 1 carta de Ação do baralho de Ação da Tartaruga Negra e realize a Ação listada na carta. Se não houver cartas de Ação para comprar, remova a Tartaruga Negra do jogo e na próxima Fase Final coloque o Dragão Azul na Zona de Entrada mais próxima. Último na Ordem de Prioridade de Alvos. Não pode ser eliminada por Ataques de Guardas, e só pode ser eliminada por 2 acertos com uma Arma de Cripta em uma única Ação de Ataque. Outros Zumbis que não sejam Abominações no Alcance 1 e na Linha de Visão da Tartaruga Negra precisam de Dano 2 para serem eliminados. Quando a Tartaruga Negra for eliminada, coloque o Dragão Azul na Zona de Entrada mais próxima (em caso de empate, os jogadores escolhem). O Sobrevivente que a eliminar ganha PA, junto com a carta de Habilidade 'Pele de Ferro'. A Habilidade recompensada é considerada adquirida no Nível Azul e mantida até o final do jogo. Ela não ocupa um espaço no Inventário e não pode ser trocada, descartada ou perdida.",
    "imagePath": "/cards/enemies/abominations/black-tortoise.webp"
  },
  {
    "id": "white_tiger",
    "slug": "white-tiger",
    "nameEn": "White Tiger",
    "namePt": "Tigre Branco",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Divine Beasts"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 1,
      "ap": 5
    },
    "rulesEn": "At the start of the Zombies Phase, other Zombies within Range 1 of the White Tiger gain 1 free Melee Action. Instead of performing a normal Action, at the beginning of the Zombies Phase, draw 1 Action card from the White Tiger Action deck and perform the Action listed on the card. If there are no Action cards to draw, remove the White Tiger from the game and at the next End Phase spawn the Black Tortoise in the closest Spawn Zone. Last in Targeting Priority Order. Cannot be eliminated by Guards Attacks, and can only be eliminated by 2 hits with a Melee weapon on a single Attack Action. When the White Tiger is eliminated spawn the Black Tortoise in the closest Spawn Zone (if tied, players choose). The Survivor eliminating it earns the AP, along with the 'Bloodlust: Combat' Skill card. The Skill rewarded is considered acquired at Blue Level and kept until the end of the game. It does not occupy an Inventory slot and cannot be traded, discarded or lost.",
    "rulesPt": "No início da Fase dos Zumbis, outros Zumbis no Alcance 1 do Tigre Branco ganham 1 Ação Corpo a Corpo grátis. Em vez de realizar uma Ação normal, no início da Fase dos Zumbis, compre 1 carta de Ação do baralho de Ação do Tigre Branco e realize a Ação listada na carta. Se não houver cartas de Ação para comprar, remova o Tigre Branco do jogo e na próxima Fase Final coloque a Tartaruga Negra na Zona de Entrada mais próxima. Último na Ordem de Prioridade de Alvos. Não pode ser eliminado por Ataques de Guardas, e só pode ser eliminado por 2 acertos com uma arma Corpo a Corpo em uma única Ação de Ataque. Quando o Tigre Branco for eliminado, coloque a Tartaruga Negra na Zona de Entrada mais próxima (em caso de empate, os jogadores escolhem). O Sobrevivente que o eliminar ganha os PA, junto com a carta de Habilidade 'Sede de Sangue: Combate'. A Habilidade recompensada é considerada adquirida no Nível Azul e mantida até o final do jogo. Ela não ocupa um espaço no Inventário e não pode ser trocada, descartada ou perdida.",
    "imagePath": "/cards/enemies/abominations/white-tiger.webp"
  },
  {
    "id": "toyol",
    "slug": "toyol",
    "nameEn": "Toyol",
    "namePt": "Toyol",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 3,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "For each Wound it would inflict, Toyol instead steals 1 random Equipment card from its target Survivor's inventory. Place these stolen cards near the board, in a pile. The Survivor eliminating Toyol immediately earns all stolen cards. They can reorganize their inventory, for free.",
    "rulesPt": "Para cada Ferimento que infligiria, Toyol rouba 1 carta de Equipamento aleatória do inventário do Sobrevivente alvo. Coloque essas cartas roubadas perto do tabuleiro, em uma pilha. O Sobrevivente que eliminar o Toyol ganha imediatamente todas as cartas roubadas. Eles podem reorganizar seu inventário de graça.",
    "imagePath": "/cards/enemies/abominations/toyol.webp"
  },
  {
    "id": "swamp_troll",
    "slug": "swamp-troll",
    "nameEn": "Swamp Troll",
    "namePt": "Trol do Pântano",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Rat King & Swamp Troll"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "The Swamp Troll is spawned in the noisiest Zone on the board if it’s a Waterhole Zone. If the noisiest Zone is not a Waterhole Zone, the Swamp Troll spawns in the Waterhole Zone closest to it. If several Waterhole Zones are eligible, players choose. If there are no Waterhole Zones on the board, the Swamp Troll spawns in the Spawn Zone closest to the noisiest Zone instead.",
    "rulesPt": "Entra na zona mais barulhenta se for uma zona de charco. Se a zona mais barulhenta não for uma zona de charco, entra na zona de charco mais próxima. Se não houverem zonas de charco no tabuleiro, entra na zona de entrada mais próxima da zona mais barulhenta.",
    "imagePath": "/cards/enemies/abominations/swamp-troll.webp"
  },
  {
    "id": "hugbear",
    "slug": "hugbear",
    "nameEn": "Hugbear",
    "namePt": "Urso Abraçador",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Massive Darkness 2 Crossover Pack"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Survivors must spend 3 Move Actions to leave Hugbear's Zone.",
    "rulesPt": "Sobreviventes precisam gastar 3 Ações de Movimentos para deixar a Zona do Urso Abraçador.",
    "imagePath": "/cards/enemies/abominations/hugbear.webp"
  },
  {
    "id": "yeti",
    "slug": "yeti",
    "nameEn": "Yeti",
    "namePt": "Yeti",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "No Line of Sight can be traced to the Yeti, unless a Survivor stands within Range 0-1 of it.",
    "rulesPt": "Nenhuma Linha de Visão pode ser traçada para o Yeti, a menos que um Sobrevivente esteja no Alcance 0-1 dele.",
    "imagePath": "/cards/enemies/abominations/yeti.webp"
  },
  {
    "id": "murder_of_crowz",
    "slug": "murder-of-crowz",
    "nameEn": "Murder of Crowz",
    "namePt": "Bando de Corvoz",
    "category": "swarms",
    "enemyClass": "murder_of_crowz",
    "sets": [
      "Murder of Crowz"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 3,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Ignores all obstacles. 3 zone movement",
    "rulesPt": "Ignora todos os obstáculos. 3 zonas por movimento.",
    "imagePath": "/cards/enemies/swarms/murder-of-crowz.webp"
  },
  {
    "id": "swarm_of_ratz",
    "slug": "swarm-of-ratz",
    "nameEn": "Swarm of Ratz",
    "namePt": "Enxame de Ratoz",
    "category": "swarms",
    "enemyClass": "swarm_of_ratz",
    "sets": [
      "No Rest for the Wicked"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 2,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Get an Extra Activation each time a Swarm of Ratz Zombie card is drawn. 2 zones per activation. Ignore obstacles except walls and doors.",
    "rulesPt": "Ganha uma ativação extra sempre que uma carta de Exame de Ratoz é comprada. 2 zonas por movimento. Ignora obstáculos com excessão de paredes e portas.",
    "imagePath": "/cards/enemies/swarms/swarm-of-ratz.webp"
  },
  {
    "id": "zombie_wolfz",
    "slug": "zombie-wolfz",
    "nameEn": "Zombie Wolfz",
    "namePt": "Loboz Zumbis",
    "category": "swarms",
    "enemyClass": "wolfz",
    "sets": [
      "Wulfsburg"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 3,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "3 Actions per Activation.",
    "rulesPt": "3 Ações por Ativação.",
    "imagePath": "/cards/enemies/swarms/zombie-wolfz.webp"
  },
  {
    "id": "kappa",
    "slug": "kappa",
    "nameEn": "Kappa",
    "namePt": "Kappa",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 3,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Last in target priority. At the beginning of the Zombies phase, a Survivor in Kappa's Zone may discard an Apple or Salted Meat card, if they do, Kappa does not activate during this Enemy Phase.",
    "rulesPt": "Último na prioridade de alvos. No início da Fase dos Zumbis, um Sobrevivente na Zona do Kappa pode descartar uma carta de Maçãs ou Carne Seca. Se o fizer, o Kappa não é ativado durante esta Fase Inimiga.",
    "imagePath": null
  },
  {
    "id": "rakshasa",
    "slug": "rakshasa",
    "nameEn": "Rakshasa",
    "namePt": "Rakshasa",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Last in target priority. When Rakshasa attacks, all Survivors in his Zone suffer 2 Wounds.",
    "rulesPt": "Último na prioridade de alvos. Quando o Rakshasa ataca, todos os Sobreviventes em sua Zona sofrem 2 Ferimentos.",
    "imagePath": null
  },
  {
    "id": "yaksha",
    "slug": "yaksha",
    "nameEn": "Yaksha",
    "namePt": "Yaksha",
    "category": "walkers",
    "enemyClass": "walker",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 3,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "When Yaksha is eliminated, the Survivor who eliminated it receives a Vault Weapon.",
    "rulesPt": "Quando o Yaksha é eliminado, o Sobrevivente que o eliminou recebe uma Arma de Cripta.",
    "imagePath": null
  },
  {
    "id": "onryō",
    "slug": "onryo",
    "nameEn": "Onryō",
    "namePt": "Onryō",
    "category": "runners",
    "enemyClass": "runner",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 2,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 1,
      "ap": 1
    },
    "rulesEn": "Onryō always targets the Survivor with the most AP.",
    "rulesPt": "Onryō sempre tem como alvo o Sobrevivente com mais PA.",
    "imagePath": null
  },
  {
    "id": "meng_huo",
    "slug": "meng-huo",
    "nameEn": "Meng Huo",
    "namePt": "Meng Huo",
    "category": "brutes",
    "enemyClass": "brute",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 2,
      "ap": 1
    },
    "rulesEn": "When Meng Huo would be eliminated, place him in the first Spawn Zone instead.",
    "rulesPt": "Quando Meng Huo for ser eliminado, coloque-o na primeira Zona de Entrada em vez disso.",
    "imagePath": null
  },
  {
    "id": "zhu_bajie",
    "slug": "zhu-bajie",
    "nameEn": "Zhu Bajie",
    "namePt": "Zhu Bajie",
    "category": "brutes",
    "enemyClass": "brute",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 2,
      "ap": 1
    },
    "rulesEn": "Zhu Bajie cannot perform Move Actions. At the beginning of each Zombies phase, all other Zombies in his Zone gain 1 extra Activation.",
    "rulesPt": "Zhu Bajie não pode realizar Ações de Movimento. No início de cada Fase dos Zumbis, todos os outros Zumbis em sua Zona ganham 1 Ativação extra.",
    "imagePath": null
  },
  {
    "id": "amaterasu",
    "slug": "amaterasu",
    "nameEn": "Amaterasu",
    "namePt": "Amaterasu",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Amaterasu can only spawn once per game. As long as she is on the board, the maximum Range of all weapons is limited to 1. When Amaterasu is eliminated, set her miniature near the board as a trophy. The maximum Range of all Combat Spells and Ranged weapons gets +1 until the end of the game.",
    "rulesPt": "Amaterasu só pode entrar no tabuleiro uma vez por jogo. Enquanto ela estiver no tabuleiro, o Alcance máximo de todas as armas é limitado a 1. Quando Amaterasu for eliminada, coloque sua miniatura perto do tabuleiro como um troféu. O Alcance máximo de todos os Feitiços de Combate e armas de Longo Alcance ganha +1 até o final do jogo.",
    "imagePath": null
  },
  {
    "id": "asura",
    "slug": "asura",
    "nameEn": "Asura",
    "namePt": "Asura",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": "?",
      "ap": 5
    },
    "rulesEn": "Roll a die whenever an Asura spawns. The result is the minimum Damage required to eliminate it.",
    "rulesPt": "Role um dado sempre que um Asura entrar no tabuleiro. O resultado é o Dano mínimo necessário para eliminá-lo.",
    "imagePath": null
  },
  {
    "id": "chimimōryō",
    "slug": "chimimoryo",
    "nameEn": "Chimimōryō",
    "namePt": "Chimimōryō",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Upon elimination, Chimimōryō immediately respawns on the nearest Necromancer or Defiler Spawn Zone (if none is available, Chimimōryō does not respawn). If several Necromancer Spawn Zones are at the same distance, players choose.",
    "rulesPt": "Ao ser eliminado, o Chimimōryō ressurge imediatamente na Zona de Entrada de Necromante ou Profanador mais próxima (se nenhuma estiver disponível, o Chimimōryō não ressurge). Se várias Zonas de Entrada de Necromante estiverem à mesma distância, os jogadores escolhem.",
    "imagePath": null
  },
  {
    "id": "mummy_eddie",
    "slug": "mummy-eddie",
    "nameEn": "Mummy Eddie",
    "namePt": "Eddie Múmia",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Iron Maiden Pack 2"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "When Mummy Eddie spawns, place the Sarcophagus card in his Zone. When eliminated, respawn him in the Sarcophagus Zone. The Sarcophagus can be eliminated with a Melee hit.",
    "rulesPt": "Quando Eddie Múmia surgir, coloque a carta de Sarcófago em sua Zona. Quando eliminado, ressurgirá na Zona do Sarcófago. O Sarcófago pode ser eliminado com um acerto Corpo a Corpo.",
    "imagePath": null
  },
  {
    "id": "samurai_eddie",
    "slug": "samurai-eddie",
    "nameEn": "Samurai Eddie",
    "namePt": "Eddie Samurai",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Iron Maiden Pack 1"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 2,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "At the end of the Zombies' Phase, Samurai Eddie eliminates the closest non-Abomination Zombie to deal 1 Wound to the closest Survivor in Line of Sight.",
    "rulesPt": "No fim da Fase dos Zumbis, Eddie Samurai elimina o inimigo não Abominação mais próximo para causar 1 Ferimento ao Sobrevivente mais próximo em sua Linha de Visão.",
    "imagePath": null
  },
  {
    "id": "mumm_ra_abomination",
    "slug": "mumm-ra-abomination",
    "nameEn": "Mumm-Ra Abomination",
    "namePt": "Mumm-Ra Abominação",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Thundercats Pack 3"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 2,
      "range": "0-1",
      "damage": 2,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "If the Sword of Omens is in play, Mumm-Ra moves towards it. When defeated, spawn Mumm-Ra (Necromancer) on the closest Spawn Zone.",
    "rulesPt": "Se Espada Justiceira estiver em jogo, Mumm-Ra se move em direção a ela. Quando derrotado, coloque Mumm-Ra (Necromante) na Zona de Entrada mais próxima.",
    "imagePath": null
  },
  {
    "id": "qilin",
    "slug": "qilin",
    "nameEn": "Qilin",
    "namePt": "Qilin",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "The player whose Survivor eliminated the Qilin immediately chooses a Zone on the board. All Zombies in the designated Zone are eliminated as well. The Survivor earns all corresponding AP.",
    "rulesPt": "O jogador cujo Sobrevivente eliminou o Qilin escolhe imediatamente uma Zona no tabuleiro. Todos os Zumbis na Zona designada são eliminados também. O Sobrevivente ganha todo PA correspondente.",
    "imagePath": null
  },
  {
    "id": "red_hare",
    "slug": "red-hare",
    "nameEn": "Red Hare",
    "namePt": "Red Hare",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "The Red Hare can only spawn once per game. Each time the Red Hare performs a Move, it Moves 2 Zones instead of 1. The destination Zone is defined before the Move and does not change along the way. The Survivor eliminating the Red Hare earns its miniature, set near their Dashboard as a trophy. The Survivor earns the '+1 Zone per Move' Skill until the end of the game.",
    "rulesPt": "O Red Hare só pode entrar no tabuleiro uma vez por jogo. Toda vez que o Red Hare realiza um Movimento, ele Move 2 Zonas em vez de 1. A Zona de destino é definida antes do Movimento e não muda ao longo do caminho. O Sobrevivente que eliminar o Red Hare ganha sua miniatura, colocada perto de sua Ficha como um troféu. O Sobrevivente ganha a Habilidade '+1 Zona por Movimento' até o final do jogo.",
    "imagePath": null
  },
  {
    "id": "shakōki_dogū",
    "slug": "shakoki-dogu",
    "nameEn": "Shakōki Dogū",
    "namePt": "Shakōki Dogū",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Shakōki Dogū cannot be eliminated unless it is the only Zombie in its Zone (this also applies to game effects eliminating all Zombies in the target Zone, like Cauldron or Dragon Fire). After each Zombie spawn on the board (except Abominations and Necromancers), place a Zombie of the same type in Shakōki Dogu's Zone.",
    "rulesPt": "O Shakōki Dogū não pode ser eliminado a menos que seja o único Zumbi em sua Zona (isso também se aplica a efeitos de jogo que eliminam todos os Zumbis na Zona alvo, como Caldeirão ou Fogo de Dragão). Após cada entrada de Zumbi no tabuleiro (exceto Abominações e Necromantes), coloque um Zumbi do mesmo tipo na Zona do Shakōki Dogū.",
    "imagePath": null
  },
  {
    "id": "sōjōbō",
    "slug": "sojobo",
    "nameEn": "Sōjōbō",
    "namePt": "Sōjōbō",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 2,
      "range": "0-1",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Sōjōbō can trace Lines of Sight over buildings and Hedges (Green Horde) to Zones beyond them. Likewise, Actors in these Zones can trace Lines of Sight to Sōjōbō. All Survivors standing in its target Zone suffer the Attack. Sōjōbō can only defeated by a Survivor with a Vault Weapon in their inventory. When Sōjōbō is eliminated: The Survivor who eliminated it earns the usual 5 AP, then earns enough AP to get to the first notch of the next Danger Level AND another Skill of their choosing on their ID Card, no matter the Danger Level. All other Survivors earn enough AP to get to the first notch of the next Danger Level.",
    "rulesPt": "Sōjōbō pode traçar Linhas de Visão sobre prédios e Sebes (Green Horde) para Zonas além deles. Da mesma forma, Atores nessas Zonas podem traçar Linhas de Visão para Sōjōbō. Todos os Sobreviventes que estiverem em sua Zona alvo sofrem o Ataque. Sōjōbō só pode ser derrotado por um Sobrevivente com uma Arma de Cripta em seu inventário. Quando Sōjōbō é eliminado: O Sobrevivente que o eliminou ganha os habituais 5 PA, e então ganha PA suficiente para chegar ao primeiro marco do próximo Nível de Perigo E mais uma Habilidade de sua escolha na sua Ficha de Personagem, independentemente do Nível de Perigo. Todos os outros Sobreviventes ganham PA suficiente para chegar ao primeiro marco do próximo Nível de Perigo.",
    "imagePath": null
  },
  {
    "id": "takemikazuchi",
    "slug": "takemikazuchi",
    "nameEn": "Takemikazuchi",
    "namePt": "Takemikazuchi",
    "category": "abominations",
    "enemyClass": "abomination",
    "sets": [
      "Frozen Fortress"
    ],
    "isBlackPlague": false,
    "stats": {
      "actions": 1,
      "range": "",
      "damage": 1,
      "move": 1,
      "lethal": 3,
      "ap": 5
    },
    "rulesEn": "Survivors cannot enter Takemikazuchi's Zone. Each Survivor standing in a Zone where Takemikazuchi enters, immediately resolves 1 Move to exit this Zone, ignoring Zombies in the starting Zone. These free Moves are resolved in any order of the players' choosing.",
    "rulesPt": "Sobreviventes não podem entrar na Zona de Takemikazuchi. Cada Sobrevivente que estiver em uma Zona onde Takemikazuchi entrar, resolve imediatamente 1 Movimento para sair desta Zona, ignorando Zumbis na Zona inicial. Esses Movimentos grátis são resolvidos em qualquer ordem à escolha dos jogadores.",
    "imagePath": null
  }
]

export function withBaseUrl(assetPath: string, baseUrl = '/'): string {
  const cleanPath = assetPath.replace(/^\/+/, '')
  if (!baseUrl || baseUrl === '/') {
    return `/${cleanPath}`
  }
  return `${baseUrl.replace(/\/+$/, '')}/${cleanPath}`
}

export function resolveEnemyCardImageUrl(
  entry: Pick<EnemyCardCatalogEntry, 'imagePath'>,
  baseUrl = '/',
): string | null {
  if (!entry.imagePath) return null
  return withBaseUrl(entry.imagePath, baseUrl)
}
