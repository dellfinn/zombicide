/**
 * Catálogo unificado e validado de caixas, expansões, manuais PDF e guias PT-BR do Zombicide Fantasy.
 * Gerado por scripts/build-unified-catalog.mjs a partir de:
 *   - catalogo-unificado-zombicide.csv (72 linhas normalizadas em 71 caixas canônicas)
 *   - references/manuals/ (11 PDFs verificados via PDFKit)
 *   - zombicide-manuais/referencia-regras-packs-sem-folheto.md (guias em PT-BR)
 */

export type UnifiedBoxCategory =
  | 'base_box'
  | 'main_expansion'
  | 'stretch_goals'
  | 'enemies_pack'
  | 'heroes_crossover'
  | 'special_guest_promo'

export type UnifiedManualKind =
  | 'base_core'
  | 'pdf_digital'
  | 'pdf_scan'
  | 'guide_ptbr'
  | 'cards_only'
  | 'none'

export interface UnifiedPdfMetadata {
  readonly relPath: string
  readonly exists: boolean
  readonly pages: number | null
  readonly sizeMb: number | null
  readonly textSelectable: boolean | null
}

export interface UnifiedGuideSection {
  readonly heading: string
  readonly paragraphs: readonly string[]
}

export interface UnifiedPackGuide {
  readonly title: string
  readonly summary: string
  readonly hasUnconfirmedGaps: boolean
  readonly sources: readonly string[]
  readonly sections: readonly UnifiedGuideSection[]
}

export interface UnifiedExpansionEntry {
  readonly id: string
  readonly name: string
  readonly aliases: readonly string[]
  readonly origin: string
  readonly category: UnifiedBoxCategory
  readonly manualStatus: string
  readonly manualKind: UnifiedManualKind
  readonly notes: string
  readonly alerts: readonly string[]
  readonly counts: {
    readonly survivors: number
    readonly enemies: number
    readonly equipment: number
    readonly totalImages: number
  }
  readonly pdf: UnifiedPdfMetadata | null
  readonly highlights: readonly string[]
  readonly guide: UnifiedPackGuide | null
}

export const UNIFIED_BOX_CATEGORY_LABELS: Readonly<Record<UnifiedBoxCategory, string>> = {
  base_box: 'Caixas Básicas',
  main_expansion: 'Expansões Principais',
  stretch_goals: 'Stretch Goals',
  enemies_pack: 'Packs de Inimigos',
  heroes_crossover: 'Heróis e Crossovers',
  special_guest_promo: 'Special Guests & Promos',
}

export const UNIFIED_MANUAL_KIND_LABELS: Readonly<Record<UnifiedManualKind, string>> = {
  base_core: 'Jogo Base Integrado',
  pdf_digital: 'PDF Oficial (Texto)',
  pdf_scan: 'PDF Scan (OCR)',
  guide_ptbr: 'Guia PT-BR',
  cards_only: 'Regras nas Cartas',
  none: 'Acervo de Imagens',
}

export const UNIFIED_CATALOG_SUMMARY = {
  "generatedAt": "2026-12-20",
  "totalBoxes": 71,
  "csvRowsOriginal": 72,
  "pdfCount": 12,
  "uniquePdfFiles": 11,
  "digitalTextPdfs": 10,
  "scanPdfsNeedingOcr": 1,
  "boxesWithPtBrGuide": 29,
  "boxesWithoutImages": [
    "Celestial Knights",
    "Virtues of Bushido",
    "Warlords of the Rising Sun"
  ],
  "totalImagesCounted": 528,
  "totalSurvivorsInCsv": 317,
  "totalEnemiesInCsv": 97,
  "totalEquipmentInCsv": 114
} as const

export const UNIFIED_EXPANSION_CATALOG: readonly UnifiedExpansionEntry[] = [
  {
    "id": "black-plague",
    "name": "Black Plague",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "base_box",
    "manualStatus": "manual já baixado antes (fora da lista dos 40)",
    "manualKind": "base_core",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 6,
      "enemies": 5,
      "equipment": 31,
      "totalImages": 42
    },
    "pdf": null,
    "highlights": [
      "Caixa básica medieval (10 missões, 6 sobreviventes, 71 cartas de equipamento e 54 cartas de zumbi).",
      "Introduz dashboards plásticos com slots de Mão/Corpo/Mochila, armaduras com rolagem de defesa, magias de combate/encantamento e Necromantes."
    ],
    "guide": {
      "title": "Black Plague Ultimate Survivors",
      "summary": "O que é / como entra. Caixa exclusiva do Kickstarter de *Green Horde* (onda 2), com versões \"ultimate\" dos seis heróis originais de *Black Plague*, em esculturas novas. Não confundir com os Ultimate Survivors da linha moderna (Season 1), que são outro produto, de outro cenário. Usam-se no lugar das versões comuns dos m",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Black_Plague_Ultimate_Survivors",
        "https://board-game-rules.com/boardgames/zombicide-green-horde/zombicide-black-plague-ultimate-survivors/"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**O que é / como entra.** Caixa exclusiva do Kickstarter de *Green Horde* (onda 2), com versões \"ultimate\" dos seis heróis originais de *Black Plague*, em esculturas novas. **Não confundir** com os Ultimate Survivors da linha moderna (Season 1), que são outro produto, de outro cenário. Usam-se no lugar das versões comuns dos mesmos personagens.",
            "**Conteúdo (wiki):** 6 miniaturas e 6 cartas de identidade. Nada além disso (sem dashboards, sem cartas de equipamento).",
            "**Sobreviventes (6):** Ann, Baldric, Clovis, Nelly, Samson e Silas (versões Ultimate).",
            "**Regra especial:** cada um já começa com **duas skills de nível Blue** ativas desde o início da partida, em vez de uma só. É a única diferença estrutural; o resto segue o fluxo normal de subida de nível.",
            "**Skills dos 6 sobreviventes (transcrição da wiki, completa, sem lacunas):**",
            "| Sobrevivente | Blue (2 skills) | Yellow | Orange (2 opções) | Red (3 opções) | Body |\n|---|---|---|---|---|---|\n| Ann (Ultimate) | Bloodlust: Melee; Iron hide | +1 Action | +1 free Melee Action; Spellcaster | +1 Damage: Combat; +1 free Combat Action; +1 to dice roll: Combat | Shield |\n| Baldric (Ultimate) | +1 die: Combat; Spellcaster | +1 Action | +1 free Combat Action; Spellbook | +1 die: Magic; +1 free Combat Action; +1 to dice roll: Combat | ANY Enchantment |\n| Clovis (Ultimate) | +1 die: Melee; Taunt | +1 Action | +1 free Melee Action; Brother in Arms: +1 free Combat Action | +1 to dice roll: Combat; Brother in Arms: +1 free Combat Action; Hit & run | Shield |\n| Nelly (Ultimate) | +1 free Move Action; Lifesaver | +1 Action | Bloodlust: Melee; Shove | +1 free Combat Action; +1 to dice roll: Combat; +1 Zone per Move | Dagger |\n| Samson (Ultimate) | Charge; Iron hide | +1 Action | +1 to dice roll: Combat; Barbarian | +1 Damage: Melee; +1 free Combat Action; Roll 6: +1 die: Melee | Hammer |\n| Silas (Ultimate) | +1 max Range; +1 to dice roll: Ranged | +1 Action | +1 free Ranged Action; Marksman | +1 free Combat Action; Iron rain; Roll 6: +1 die: Ranged | Longbow |",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "green-horde",
    "name": "Green Horde",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "base_box",
    "manualStatus": "baixado",
    "manualKind": "pdf_digital",
    "notes": "references/manuals/01-caixas-basicas/Green-Horde_rulebook.pdf",
    "alerts": [],
    "counts": {
      "survivors": 6,
      "enemies": 5,
      "equipment": 19,
      "totalImages": 30
    },
    "pdf": {
      "relPath": "references/manuals/01-caixas-basicas/Green-Horde_rulebook.pdf",
      "exists": true,
      "pages": 60,
      "sizeMb": 12.24,
      "textSelectable": true
    },
    "highlights": [
      "Caixa básica independente (60 páginas, PDF digital selecionável): horda de Zumbis Orcs (causam mais dano) e mecânica de Horda acumulada fora do tabuleiro.",
      "Introduz Sebes (Hedges), Poças d’Água (Waterholes), Armas de Cerco (Trabuco / Trebuchet) e 10 novas missões."
    ],
    "guide": null
  },
  {
    "id": "white-death",
    "name": "White Death",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "base_box",
    "manualStatus": "baixado",
    "manualKind": "pdf_digital",
    "notes": "references/manuals/01-caixas-basicas/White-Death_rulebook.pdf",
    "alerts": [],
    "counts": {
      "survivors": 6,
      "enemies": 5,
      "equipment": 4,
      "totalImages": 15
    },
    "pdf": {
      "relPath": "references/manuals/01-caixas-basicas/White-Death_rulebook.pdf",
      "exists": true,
      "pages": 56,
      "sizeMb": 21.2,
      "textSelectable": true
    },
    "highlights": [
      "Caixa básica independente (56 páginas, PDF digital selecionável): cerco à fortaleza gelada com Muralhas/Ameias (Battlements & Ramparts), Caldeirão de Óleo Fervente e Corrupção.",
      "Introduz Guardas aliados comandáveis, baralhos dedicados de Abominações e Necromantes (Defilers) e 10 missões."
    ],
    "guide": null
  },
  {
    "id": "eternal-empire",
    "name": "Eternal Empire",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "main_expansion",
    "manualStatus": "baixado",
    "manualKind": "pdf_digital",
    "notes": "references/manuals/02-expansoes-principais/Eternal-Empire_rulebook.pdf",
    "alerts": [],
    "counts": {
      "survivors": 6,
      "enemies": 2,
      "equipment": 0,
      "totalImages": 8
    },
    "pdf": {
      "relPath": "references/manuals/02-expansoes-principais/Eternal-Empire_rulebook.pdf",
      "exists": true,
      "pages": 28,
      "sizeMb": 16.63,
      "textSelectable": true
    },
    "highlights": [
      "Expansão principal de White Death (28 páginas, PDF digital selecionável): 6 novos sobreviventes, mecânica de Chi (Meditação, aprimoramento de armas, encantamentos e armaduras).",
      "Introduz Warden Brutes, God-Eater Abomination, Zonas de Gelo, Pontes, regras de K.O./R.I.P. e 10 missões."
    ],
    "guide": null
  },
  {
    "id": "friends-and-foes",
    "name": "Friends and Foes",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "main_expansion",
    "manualStatus": "baixado",
    "manualKind": "pdf_digital",
    "notes": "references/manuals/02-expansoes-principais/Friends-and-Foes_rulebook.pdf",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 2,
      "equipment": 12,
      "totalImages": 18
    },
    "pdf": {
      "relPath": "references/manuals/02-expansoes-principais/Friends-and-Foes_rulebook.pdf",
      "exists": true,
      "pages": 24,
      "sizeMb": 5.34,
      "textSelectable": true
    },
    "highlights": [
      "Expansão principal (24 páginas, PDF digital selecionável): 4 sobreviventes, Familiares companheiros (animais controláveis com habilidades próprias) e Tainted Walkers.",
      "Traz Tainted Abomination, equipamentos inéditos e 10 missões."
    ],
    "guide": null
  },
  {
    "id": "no-rest-for-the-wicked",
    "name": "No Rest for the Wicked",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "main_expansion",
    "manualStatus": "baixado",
    "manualKind": "pdf_digital",
    "notes": "references/manuals/02-expansoes-principais/No-Rest-for-the-Wicked_rulebook.pdf",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 3,
      "equipment": 0,
      "totalImages": 3
    },
    "pdf": {
      "relPath": "references/manuals/02-expansoes-principais/No-Rest-for-the-Wicked_rulebook.pdf",
      "exists": true,
      "pages": 8,
      "sizeMb": 2.35,
      "textSelectable": true
    },
    "highlights": [
      "Expansão de inimigos (8 páginas, PDF digital selecionável): Spectral Walkers (só morrem para Magia/Fogo de Dragão), Swarm of Ratz (ativação extra em enxame), Balista de cerco e Dragão Necromântico."
    ],
    "guide": null
  },
  {
    "id": "tmnt-timecrash",
    "name": "TMNT Timecrash",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "main_expansion",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 7,
      "enemies": 2,
      "equipment": 0,
      "totalImages": 9
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "TMNT Timecrash (expansão do White Death)",
      "summary": "Na caixa: 23 miniaturas (7 sobreviventes, 15 Foot Ninjas, 1 Shredder), 7 ID cards, 7 cartas de equipamento dupla face (versão inicial / versão Ultimate de cada personagem), 6 cartas de spawn de zumbi, 1 carta de Necromancer, 4 tiles dupla face (39–42), 36 tokens de Chi, 6 tokens de Pizza e o livro de regras com 10 ques",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/TMNT_Timecrash",
        "https://zombicide.fandom.com/wiki/Foot_Ninjas",
        "https://techraptor.net/tabletop/reviews/zombicide-white-death-expansions-review-more-enemies-more-adventure-more-turtles",
        "https://www.miniaturemarket.com/zombicide-white-death-tmnt-timecrash-cmnguf044.html"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa:** 23 miniaturas (7 sobreviventes, 15 Foot Ninjas, 1 Shredder), 7 ID cards,\n7 cartas de equipamento dupla face (versão inicial / versão Ultimate de cada personagem),\n6 cartas de spawn de zumbi, 1 carta de Necromancer, 4 tiles dupla face (39–42),\n36 tokens de Chi, 6 tokens de Pizza e o livro de regras com 10 quests.",
            "**Sobreviventes:** Donatello, Leonardo, Michelangelo, Raphael, April O'Neil, Casey Jones\ne Splinter. Cada um tem uma arma-assinatura própria (bastão do Donatello, ninjatos do\nLeonardo, nunchakus do Michelangelo, sai do Raphael, harpa da April, taco de hóquei do\nCasey, bengala do Splinter), com a versão Ultimate no verso da carta.",
            "**Como entra no jogo:**\n- Expansão do White Death; o conteúdo também pode ser misturado aos jogos Fantasy\n  clássicos (Black Plague / Green Horde).\n- As 6 cartas de spawn (541–546) entram no baralho de zumbis: cada uma gera Foot Ninjas\n  conforme o nível de perigo (1 no azul, 2 no amarelo, 3 no laranja, 4 no vermelho).\n- O Shredder entra como Necromancer (carta própria no baralho de Necromancers).",
            "**Chi e meditação:**\n- O time das Tartarugas usa Chi como recurso: tokens de Chi são acumulados por uma\n  mecânica de meditação e gastos para ativar as skills próprias do time antes de ações\n  de combate, potencializando os ataques.\n- **Não confirmado:** custo exato em ações da meditação, quantidade de Chi ganho por uso,\n  limite de tokens por sobrevivente e o texto exato de cada skill de Chi. As fontes\n  públicas descrevem a mecânica só em termos gerais; os detalhes estão nos ID cards e\n  no livro da caixa.",
            "**Pizza / armas Ultimate:**\n- Tokens de Pizza funcionam como \"Ultimate tokens\": ao pegar um, o personagem vira sua\n  carta de equipamento para o lado Ultimate, com estatísticas de combate melhores.\n- **Não confirmado:** como os tokens de Pizza são colocados no mapa em cada quest e se\n  há custo de ação para pegá-los (isso é definido quest a quest no livro).",
            "**Foot Ninjas:**\n- Contam como Walkers, inclusive na ordem de prioridade de alvo.\n- Spawn diferente: quando uma carta de Foot Ninja é comprada, eles surgem **sobre os\n  Objectives** — o número indicado aparece em cada Objective ainda no tabuleiro. Se não\n  houver Objective restante, nenhum Foot Ninja entra.\n- Bloqueiam o Chi: não é possível gastar Chi antes de uma ação de combate (Magic, Melee\n  ou Ranged) feita numa zona com Foot Ninjas ou mirando uma zona com Foot Ninjas.\n- Estatísticas: como Walker padrão — 1 ação por ativação, dano 1 para matar, 1 XP.\n  (Inferido do \"conta como Walker\"; a wiki não lista uma ficha separada.)",
            "**Shredder (Necromancer):**\n- Segue as regras gerais de Necromancer da caixa base usada.\n- Regra própria relatada em review: sobreviventes que erram ataques contra ele sofrem\n  dano de volta.\n- **Não confirmado:** quantidade desse dano, condições exatas (por dado errado? por ação\n  de combate?) e demais estatísticas próprias. Tratar com cautela até ver a carta.",
            "**Quests:** são 10, seguindo o time das Tartarugas pelo mundo Fantasy contra zumbis,\nFoot Ninjas e o Shredder. Mapas, objetivos e regras especiais de cada uma **não foram\nconfirmáveis** nas fontes públicas consultadas — só existem no livro da caixa.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "wulfsburg",
    "name": "Wulfsburg",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "main_expansion",
    "manualStatus": "baixado",
    "manualKind": "pdf_digital",
    "notes": "references/manuals/02-expansoes-principais/Wulfsburg_rulebook.pdf",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 2,
      "equipment": 15,
      "totalImages": 21
    },
    "pdf": {
      "relPath": "references/manuals/02-expansoes-principais/Wulfsburg_rulebook.pdf",
      "exists": true,
      "pages": 24,
      "sizeMb": 6.6,
      "textSelectable": true
    },
    "highlights": [
      "Expansão principal (24 páginas, PDF digital selecionável): 4 novos sobreviventes, Torres elevadas (linha de visão ampliada) e Armas Mágicas.",
      "Introduz Zombie Wolfz e Wolfbomination (3 ações por ativação) e 10 missões."
    ],
    "guide": null
  },
  {
    "id": "frozen-fortress",
    "name": "Frozen Fortress",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "stretch_goals",
    "manualStatus": "folheto existe, scan atras de login",
    "manualKind": "guide_ptbr",
    "notes": "BoardGamesBot hospeda PDF gated por conta; BGG sem arquivos",
    "alerts": [],
    "counts": {
      "survivors": 54,
      "enemies": 15,
      "equipment": 4,
      "totalImages": 73
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Frozen Fortress (stretch goals do White Death)",
      "summary": "Na caixa: 99 miniaturas, 70 ID cards de sobrevivente, 4 cartas de equipamento (as Wintergrad Clothes), 38 cartas de Abomination, 14 cartas de Necromancer e 1 livro de regras. Além dos inimigos novos, traz cartas de upgrade para Abominações e Necromancers exclusivos antigos (Abominalpha, Abominarat, Grin, Rat King etc.)",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://www.rulespal.com/zombicide-white-death-frozen-fortress/rulebook",
        "https://zombicide.fandom.com/wiki/Frozen_Fortress"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa:** 99 miniaturas, 70 ID cards de sobrevivente, 4 cartas de equipamento\n(as Wintergrad Clothes), 38 cartas de Abomination, 14 cartas de Necromancer e 1 livro\nde regras. Além dos inimigos novos, traz cartas de upgrade para Abominações e\nNecromancers exclusivos antigos (Abominalpha, Abominarat, Grin, Rat King etc.) entrarem\nnos baralhos dedicados do White Death.",
            "**Como entra no jogo:** cartas de Abomination e de Necromancer vão para os respectivos\nbaralhos no setup; as Wintergrad Clothes são embaralhadas no baralho de Vault Weapons;\nsobreviventes são escolhidos normalmente pelos ID cards."
          ]
        },
        {
          "heading": "Abominações novas (16)",
          "paragraphs": [
            "Base comum: 1 ação, causa 1 ferimento, dano 3 / Cauldron / Dragon Fire para matar,\n5 XP, ferimentos ignoram armadura. No White Death, ao morrer deixam uma Vault Weapon\naleatória virada para baixo na zona (pegar custa 1 ação, reorganizar é grátis) e ignoram\nramparts, subindo e descendo das Battlement Walkways sem escada.",
            "- **Amaterasu** — só entra uma vez por partida. Com ela no tabuleiro, o alcance máximo\n  de qualquer arma é 1. Ao ser eliminada, vira troféu do matador e, até o fim do jogo,\n  armas Ranged e Combat Spells ganham +1 de alcance máximo.\n- **Asura** — ao entrar, role um dado: o resultado é o dano mínimo necessário para matá-lo.\n- **Bishamon** — enquanto estiver vivo, ninguém ganha Vault Weapons novas (as que já têm\n  continuam usáveis). Ao morrer, deixa 1d6 Vault Weapons aleatórias viradas para baixo\n  na zona dele.\n- **Chimimōryō** — ao ser eliminado, renasce na hora na Spawn Zone de Necromancer/Defiler\n  mais próxima (empate: jogadores escolhem). Sem Spawn Zone disponível, não renasce.\n- **Hachiman** — só entra uma vez por partida. Com ele vivo, todo zumbi ataca duas vezes\n  quando ataca. Quem o mata fica com a miniatura de troféu e ganha a skill\n  +1 Free Combat Action até o fim do jogo.\n- **Qilin** — quem mata escolhe uma zona qualquer do tabuleiro: todos os zumbis nela são\n  eliminados também, e o matador fica com todo o XP correspondente.\n- **Kijin** — 2 ações por ativação. Enxerga por cima de prédios e Hedges (e é enxergado\n  de volta). Pode atacar a zona-alvo a alcance 0–1 com linha de visão, atingindo todos\n  os sobreviventes dela. Enquanto estiver vivo, cada sobrevivente perde 1 token de\n  Noise (mínimo 0) no início do próprio turno.\n- **Kumiho** — com ela viva, a ordem da fase dos jogadores é sorteada: a cada turno,\n  role um dado por jogador que ainda não jogou; maior resultado joga, empate rola de novo.\n- **Nian** — dano necessário para matar é 4, menos 1 por token de Noise no tabuleiro\n  (mínimo 1; só tokens contam, sobreviventes não). Cauldron e Dragon Fire funcionam normal.\n- **Red Hare** — só entra uma vez por partida. Cada movimento dele anda 2 zonas em vez de\n  1 (destino definido antes de mover). Quem mata fica com a miniatura e ganha a skill\n  +1 Zone per Move até o fim do jogo.\n- **Shakōki Dogū** — só pode ser eliminado se for o único zumbi da zona dele (vale até\n  para Cauldron/Dragon Fire). Depois de cada spawn de zumbi no tabuleiro (exceto\n  Abominações e Necromancers), coloque um zumbi do mesmo tipo na zona dele.\n- **Sōjōbō** — 2 ações por ativação; enxerga por cima de prédios e Hedges; pode atacar a\n  zona-alvo a alcance 0–1 atingindo todos os sobreviventes dela. Só pode ser derrotado\n  por sobrevivente que tenha uma Vault Weapon no inventário. Ao cair: o matador ganha os\n  5 XP normais, sobe até o primeiro marco do próximo nível de perigo e ainda pega uma\n  skill extra à escolha no ID card; todos os outros sobreviventes também sobem até o\n  primeiro marco do próximo nível.\n- **Susano-wo** — enquanto estiver vivo, a Accuracy de todas as armas Ranged é considerada 6.\n- **Takemikazuchi** — sobreviventes não podem entrar na zona dele. Se ele entrar numa\n  zona com sobreviventes, cada um resolve imediatamente um movimento grátis para sair\n  dela, ignorando os zumbis da zona de origem (ordem livre entre os jogadores).\n- **Toyol** — 3 ações por ativação. Em vez de causar ferimentos, cada ferimento que ele\n  causaria rouba 1 carta de equipamento aleatória do inventário do alvo, que vai para\n  uma pilha ao lado do tabuleiro. Quem eliminar o Toyol fica com todas as cartas roubadas\n  e reorganiza o inventário de graça.\n- **Yeti** — ninguém traça linha de visão para ele, a menos que um sobrevivente esteja a\n  alcance 0–1 dele."
          ]
        },
        {
          "heading": "Necromancers novos (6)",
          "paragraphs": [
            "Base comum: causam 1 ferimento, dano 1 para matar, 1 XP, contam como zumbi. No White\nDeath, ao morrer deixam uma Vault Weapon aleatória virada para baixo na zona.",
            "- **Bomoh** — depois de eliminá-lo (recompensas normais), role um dado: 1–3 nada acontece;\n  4–6 ele renasce imediatamente na Spawn Zone inicial.\n- **Death Notes** — produz 3 tokens de Noise no início de cada rodada. Enquanto houver\n  pelo menos 1 token de Noise na zona dele, cada acerto rolado atacando zumbis nessa\n  zona (incluindo ele) é cancelado removendo 1 token de Noise da zona — mesmo token que\n  não tenha vindo dele. Efeitos que matam todos os zumbis da zona (Cauldron, Dragon Fire)\n  ignoram essa proteção.\n- **Hannya** — cada dado errado ao atacar zumbis na zona dela (incluindo ela) causa 1\n  ferimento no sobrevivente atacante. Vale para ações de combate (Magic, Melee, Ranged)\n  e Siege Actions; rolagem de armadura é permitida.\n- **Kaguya** — cada vez que ativa, gera 1 Walker em cada Corruption Zone que tenha pelo\n  menos 1 sobrevivente.\n- **Tengu** — 2 ações por ativação. Quem o elimina ganha 5 XP (como se fosse Abomination)\n  e ainda sobe até o primeiro marco do próximo nível de perigo.\n- **Yuki-onna** — no início de cada rodada, todo sobrevivente com linha de visão para ela\n  recebe 1 token de Freeze no dashboard. No turno seguinte, esse sobrevivente perde 1 ação\n  e descarta o token."
          ]
        },
        {
          "heading": "Daily Spawn Zombies (7)",
          "paragraphs": [
            "Zumbis especiais únicos (1 miniatura de cada), que entram pelas cartas de spawn dos\n\"daily unlocks\". Estatísticas seguem o tipo base (Walker/Brute/Runner), salvo o indicado.",
            "- **Bake-Danuki** (Walker especial) — no início da fase dos jogadores, role um dado; até\n  o fim da rodada ele conta como: 1 = Abomination, 2–3 = Runner, 4–5 = Brute, 6 = Walker.\n- **Kappa** (Walker especial) — último na prioridade de alvo; ataques causam 3 ferimentos.\n  No início da fase dos zumbis, um sobrevivente na zona dele pode descartar uma carta\n  Apple ou Salted Meat para ele não ativar naquela fase.\n- **Yaksha** (Walker especial) — ataques causam 3 ferimentos. Quem o elimina recebe uma\n  Vault Weapon.\n- **Rakshasa** (Walker especial) — último na prioridade de alvo. Quando ataca, todos os\n  sobreviventes na zona dele sofrem 2 ferimentos.\n- **Meng Huo** (Brute especial) — quando seria eliminado, em vez disso é colocado na\n  primeira Spawn Zone. (A fonte não detalha se o XP é concedido mesmo assim — **não\n  confirmado**.)\n- **Zhu Bajie** (Brute especial) — não pode fazer ações de movimento. No início de cada\n  fase dos zumbis, todos os outros zumbis na zona dele ganham 1 ativação extra.\n- **Onryō** (Runner especial) — sempre tem como alvo o sobrevivente com mais XP (AP)."
          ]
        },
        {
          "heading": "Rebecca (sobrevivente exclusiva)",
          "paragraphs": [
            "- No nível azul, o jogador escolhe livremente qualquer skill do White Death ou do\n  Eternal Empire para ela. Se a skill tiver colchetes (ex.: +1 Free [Action] Action),\n  o jogador escolhe também a palavra-chave correspondente."
          ]
        },
        {
          "heading": "Wintergrad Clothes (Vault Weapons)",
          "paragraphs": [
            "- São 4 peças: Fur, Gloves, Hat e Shoes. Embaralhar no baralho de Vault Weapons no setup.\n- Não ocupam espaço no inventário e concedem a skill indicada na carta.\n- Conjunto completo: sobrevivente com as 4 peças pode usar **todas** as suas skills de\n  nível vermelho, independentemente de XP e do nível de perigo atual.\n- **Não confirmado:** qual skill cada peça concede individualmente (as cartas aparecem\n  parcialmente cobertas na ilustração do folheto transcrita).",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "horde-box",
    "name": "Horde Box",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "stretch_goals",
    "manualStatus": "baixado (PDF oficial no CDN da Asmodee, sem link no site)",
    "manualKind": "pdf_digital",
    "notes": "references/manuals/03-stretch-goals-kickstarter/Horde-Box_rules.pdf - 12 paginas; inclui regras dos Fatty Bursters",
    "alerts": [],
    "counts": {
      "survivors": 31,
      "enemies": 13,
      "equipment": 9,
      "totalImages": 53
    },
    "pdf": {
      "relPath": "references/manuals/03-stretch-goals-kickstarter/Horde-Box_rules.pdf",
      "exists": true,
      "pages": 12,
      "sizeMb": 4.02,
      "textSelectable": true
    },
    "highlights": [
      "Livreto oficial de Stretch Goals de Green Horde (12 páginas, PDF digital selecionável): regras de todas as Abominações/Necromantes exclusivos do Kickstarter.",
      "Inclui também as regras oficiais dos Fatty Bursters (explodem ao morrer, ferindo tudo na zona)."
    ],
    "guide": null
  },
  {
    "id": "huntsman-pack",
    "name": "Huntsman Pack",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "stretch_goals",
    "manualStatus": "provavelmente sem documento proprio",
    "manualKind": "guide_ptbr",
    "notes": "Correção de 19/12: a caixa traz 1 folheto de regras, sem texto público transcrito; regras resumidas na referência em português.",
    "alerts": [],
    "counts": {
      "survivors": 17,
      "enemies": 1,
      "equipment": 0,
      "totalImages": 18
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Huntsman Pack",
      "summary": "O que é / como entra. Caixa de stretch goals exclusivos do Kickstarter de *Black Plague* para apoiadores dos níveis Huntsman e Knight. Ressalva à premissa: segundo a wiki, este pack traz um folheto de regras (1 rules leaflet) — ou seja, ele não é um pack \"só cartas\"; o conteúdo desse folheto, porém, não foi localizado ",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Huntsman_Pack",
        "https://zombicide.fandom.com/wiki/Queen_Medea",
        "https://zombicide.fandom.com/wiki/Evil_Troy_(Necromancer",
        "https://zombicide.fandom.com/wiki/NPC_Walkers",
        "https://zombicide.fandom.com/wiki/Zombie_Wolfz",
        "https://zombicide.fandom.com/wiki/Wolfbomination"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**O que é / como entra.** Caixa de stretch goals exclusivos do Kickstarter de *Black Plague* para apoiadores dos níveis Huntsman e Knight. **Ressalva à premissa:** segundo a wiki, este pack **traz um folheto de regras** (1 rules leaflet) — ou seja, ele não é um pack \"só cartas\"; o conteúdo desse folheto, porém, não foi localizado transcrito em fonte pública consultada (**não confirmado** o texto dele).",
            "**Conteúdo (wiki):** 49 miniaturas, 17 cartas de identidade de sobrevivente, 12 cartas (de spawn, nº 143–154), 12 bases brancas, 6 dados pretos, 1 saquinho de dados, 1 moeda metálica de primeiro jogador e 1 folheto de regras.",
            "**Sobreviventes (17):** Bob, Danton, Evil Troy, Falstaff, Gilbert, Hitch, James, Lady Faye, Lucas, Montalban, Morgan, Mortimer, Paul, Piper, Troy, William e Xuxa. Entram como sobreviventes normais: miniatura + carta de identidade no dashboard, equipamento inicial distribuído na preparação como de costume.",
            "**Inimigos (33 miniaturas):**\n- 12 NPC Walkers (4 esculturas de cada: Beheaded, Bishop, Fair Maiden);\n- 5 Walkers, 4 Runners e 4 Brutes comuns (reforço de reserva);\n- 3 Zombie Wolfz e 1 Wolfbomination;\n- 1 Abomination e 1 Necromancer comuns (esculturas alternativas);\n- 1 Queen Medea e 1 Evil Troy (necromantes especiais, abaixo).",
            "**Cartas de spawn:** as 12 cartas (143–154) são só dos dois necromantes especiais: 143–148 trazem Evil Troy em todos os níveis de perigo e 149–154 trazem Queen Medea em todos os níveis. Misturam-se ao baralho de spawn para esses necromantes poderem entrar em jogo.",
            "**Regras especiais transcritas:**\n- **Queen Medea** — segue as regras de necromante, com uma proteção extra: não pode ser eliminada enquanto houver outros zumbis na zona dela; fogo de dragão (Dragon Fire) a elimina normalmente.\n- **Evil Troy (necromante)** — segue as regras de necromante; ao ser \"morto\", volta para a zona de spawn dele e o token de spawn não é removido, salvo se o golpe final for um ataque de Dano 3 ou mais, ou fogo de dragão. Ele também tem carta de identidade, então a mesma miniatura pode ser usada como sobrevivente.\n- **Zombie Wolfz** — 3 ações por rodada: depois da ativação normal de todos os zumbis, Runners e Wolfz agem uma segunda vez (atacar quem estiver na zona, senão mover), e os Wolfz agem ainda uma terceira vez do mesmo jeito. (Regra originária de *Wulfsburg*; aqui vêm miniaturas avulsas.)\n- **Wolfbomination** — regras de Abomination + as mesmas 3 ações dos Wolfz.\n- **NPC Walkers** — Walkers comuns com status \"NPC\": entram pelas cartas de spawn de NPC misturadas ao baralho, com miniatura sorteada (sem escolher escultura; se faltar miniatura NPC, usa-se Walker comum). Quem elimina um NPC pode guardar a miniatura na própria carta de identidade (ganha o XP normalmente) e descartá-la de volta à reserva quando quiser; trocar 5 NPCs de esculturas diferentes rende 1 carta de equipamento de Vault aleatória. Para isso monta-se na preparação um baralho de Vault com os equipamentos de Vault fora da missão. Efeitos de necromantes/abominações que substituem miniaturas fazem o NPC perder o status.\n  - **Lacuna:** a lista de componentes do Huntsman não inclui cartas de spawn de NPC — só as 12 dos necromantes. Como os 12 NPCs deste pack entram sem as caixas NPC-1/NPC-2 (que trazem as cartas) é **não confirmado** nas fontes consultadas; provavelmente o folheto do pack tratava disso.",
            "**Skills dos 17 sobreviventes (transcrição da wiki, completa, sem lacunas):**",
            "| Sobrevivente | Blue | Yellow | Orange (2 opções) | Red (3 opções) | Body |\n|---|---|---|---|---|---|\n| Bob | Lucky | +1 Action | +1 free Magic Action; Hit & run | +1 to dice roll: Magic; Rotten; Spellcaster | Transmutation |\n| Danton | Taunt | +1 Action | Bloodlust: Melee; Born leader | +1 free Melee Action; +1 to dice roll: Melee; Hit & run | Great Sword |\n| Evil Troy | Free reload | +1 Action | +1 to dice roll: Combat; Zombie link | +1 free Melee Action; Rotten; Spellbook | Hand Crossbow |\n| Falstaff | Bloodlust: Melee | +1 Action | +1 to dice roll: Melee; Reaper: Melee | +1 free Combat Action; Regeneration; Super strength | Great Sword |\n| Gilbert | Iron hide | +1 Action | Bloodlust: Melee; Hit & run | +1 free Melee Action; +1 to dice roll: Melee; Barbarian | Shield |\n| Hitch | Slippery | +1 Action | +1 free Melee Action; +1 free Move Action | +1 free Melee Action; +1 to dice roll: Melee; Taunt | Dagger |\n| James | Search: +1 card | +1 Action | +1 max Range; Spellcaster | +1 to dice roll: Combat; Reaper: Combat; Spellbook | Torch |\n| Lady Faye | +1 free Move Action | +1 Action | +1 free Melee Action; Lucky | +1 Damage: Melee; Iron hide; Reaper: Combat | Apples |\n| Lucas | Born leader | +1 Action | +1 to dice roll: Melee; Reaper: Combat | +1 free Combat Action; Ironclad: Walker; Spellcaster | Short Sword |\n| Montalban | Hit & run | +1 Action | +1 free Move Action; +1 free Melee Action | +1 free Combat Action; +1 free Move Action; Iron hide | Shield |\n| Morgan | +1 die: Combat | +1 Action | +1 die: Magic; +1 die: Melee | Roll 6: +1 die: Magic; Roll 6: +1 die: Melee; Spellbook | Lightning Bolt |\n| Mortimer | Starts with a Great Sword | +1 Action | +1 free Combat Action; Born leader | +1 Damage: Melee; +1 to dice roll: Combat; Charge | Great Sword |\n| Paul | +1 die: Combat | +1 Action | +1 to dice roll: Melee; +1 to dice roll: Ranged | +1 free Melee Action; +1 free Move Action; +1 free Ranged Action | Axe |\n| Piper | Starts with a Dagger | +1 Action | +1 die: Melee; +1 free Combat Action | +1 free Move Action; +1 to dice roll: Combat; Hit & run | Dagger |\n| Troy | Free reload | +1 Action | +1 to dice roll: Combat; Iron hide | +1 free Melee Action; +1 free Ranged Action; Spellbook | Hand Crossbow |\n| William | Tough | +1 Action | +1 free Combat Action; Lifesaver | +1 free Combat Action; Bloodlust: Melee; Hit & run | Great Sword |\n| Xuxa | Super strength | +1 Action | +1 to dice roll: Combat; Charge | +1 free Combat Action; Barbarian; Shove | Longbow |",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "knight-pack",
    "name": "Knight Pack",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "stretch_goals",
    "manualStatus": "folheto existe, sem scan em ingles",
    "manualKind": "guide_ptbr",
    "notes": "so versao japonesa localizada no BGG, com login",
    "alerts": [],
    "counts": {
      "survivors": 6,
      "enemies": 3,
      "equipment": 0,
      "totalImages": 9
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Knight Pack (stretch goals Knight do Black Plague)",
      "summary": "Na caixa: 9 miniaturas, 6 ID cards, 18 cartas (14 de spawn) e 1 folheto de regras. Sobreviventes: Gowan, Scowl, Gregoire, Beauregard, Dr. Stormcrow e Chauncey. Inimigos: Abominalpha, Abominarat e o Necromancer Grin.",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Knight_Pack",
        "https://zombicide.fandom.com/wiki/Abominalpha",
        "https://www.rulespal.com/zombicide-black-plague-abominarat-and-dr-stormcrow/rulebook",
        "https://boardgamegeek.com/boardgame/200751/zombicide-black-plague-knight-pack",
        "https://cabanaminis.com/tag/zombicide/"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa:** 9 miniaturas, 6 ID cards, 18 cartas (14 de spawn) e 1 folheto de regras.\nSobreviventes: Gowan, Scowl, Gregoire, Beauregard, Dr. Stormcrow e Chauncey.\nInimigos: Abominalpha, Abominarat e o Necromancer Grin.",
            "**Como entra no jogo:** as cartas de spawn das duas Abominações e do Grin entram no\nbaralho de zumbis (IDs 117–124 e 155–160). Nos níveis mais baixos algumas cartas não\ngeram nada; do amarelo em diante geram a Abominação correspondente. As cartas do Grin\ngeram o Grin em qualquer nível. Em jogos White Death, os três também têm cartas nos\nbaralhos dedicados de Abomination/Necromancer (vieram no upgrade pack do Frozen Fortress).",
            "**Regras gerais das duas Abominações:** dano mínimo 3 para matar (ou Dragon Fire),\n5 XP, ferimentos que causam ignoram rolagem de armadura.",
            "**Abominalpha:**\n- 3 ações por ativação, ativando em sequência como Runners/Wolfz (primeira ação junto\n  com todos, segunda junto com os Runners, terceira sozinho).\n- Enquanto estiver no tabuleiro, todo spawn que colocaria Runners (de qualquer tipo)\n  coloca o mesmo número de Zombie Wolfz no lugar.\n- Prioridade de alvo: a de Abomination.",
            "**Abominarat:**\n- 1 ação por ativação, estatísticas padrão de Abomination.\n- Spawn especial: ao ser gerado, entra numa zona a 1 de distância da zona mais barulhenta\n  do tabuleiro, ligada a ela por passagem aberta. Havendo mais de uma zona elegível, ou\n  nenhuma passagem aberta, os jogadores escolhem onde ele entra.\n- Prioridade de alvo: a de Abomination.",
            "**Grin (Necromancer):**\n- Segue as regras gerais de Necromancer (1 ação, dano 1 para matar, 1 XP, prioridade\n  de Necromancer).\n- Regra própria relatada por fonte de comunidade: sempre que um zumbi na mesma zona que\n  o Grin ativa, o Grin também ativa junto — ele se move/foge muito mais rápido que um\n  Necromancer comum.\n- **Não confirmado em fonte oficial/transcrição:** a redação exata dessa regra (se vale\n  para qualquer zumbi ou só alguns tipos, e se há limite por fase). A única fonte\n  localizada é um blog de pintura da comunidade; usar como referência provisória.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "berserker-walkers",
    "name": "Berserker Walkers",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "enemies_pack",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 1,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Berserker Walkers (White Death)",
      "summary": "Na caixa: 18 miniaturas (3 esculturas diferentes), 12 cartas de spawn de Zumbi e as regras do pack. Exclusivo de Kickstarter; compatível com Black Plague, Green Horde e White Death.",
      "hasUnconfirmedGaps": false,
      "sources": [
        "https://www.kickstarter.com/projects/cmon/zombicide-white-death/posts/3778541",
        "https://board-game-rules.com/boardgames/zombicide-white-death/zombicide-berserker-walkers/"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa:** 18 miniaturas (3 esculturas diferentes), 12 cartas de\nspawn de Zumbi e as regras do pack. Exclusivo de Kickstarter;\ncompatível com Black Plague, Green Horde e White Death.",
            "**Como entra no jogo:** as cartas de spawn entram no baralho de\nZumbis normalmente (a fonte oficial não detalha numeração nem\nquantidades por nível de perigo).",
            "**Regra especial (única, mas central):** Berserker Walkers são imunes\na projéteis e magia ofensiva à distância — **só podem ser eliminados\ncom Ações de Combate Corpo a Corpo (Melee)**. A exceção são efeitos\nque eliminam todos os Zumbis de uma Zona (ex.: Dragon Fire), que\ncontinuam funcionando contra eles. Na prática: arqueiros e magos\nviram suporte, e armas de haste (polearms) ganham valor por bater de\nlonge ainda contando como Melee no White Death.",
            "**Estatísticas:** seguem o perfil de Walker (1 Ação, Dano 1 para\nmatar, 1 AP). Ressalva: nenhuma fonte pública consultada reproduz a\ntabela do folheto, então a posição exata na prioridade de alvo\n(presumivelmente a dos Walkers) **não está confirmada** aqui. Também\nnão confundir com os Berserkers da linha moderna (Prison Outbreak),\nque têm regras próprias diferentes.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "climbers-terrorcotta-walkers",
    "name": "Climbers & Terrorcotta Walkers",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "enemies_pack",
    "manualStatus": "baixado",
    "manualKind": "pdf_digital",
    "notes": "references/manuals/04-inimigos-chefes-npcs/Climbers-and-Terrorcotta-Walkers_rules.pdf",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 2,
      "equipment": 0,
      "totalImages": 2
    },
    "pdf": {
      "relPath": "references/manuals/04-inimigos-chefes-npcs/Climbers-and-Terrorcotta-Walkers_rules.pdf",
      "exists": true,
      "pages": 2,
      "sizeMb": 2.35,
      "textSelectable": true
    },
    "highlights": [
      "Folheto oficial (2 páginas, PDF digital selecionável): Climbers (escalam muralhas/ameias sem escada) e Terrorcotta Walkers (estátuas vivas que surgem em zonas especiais)."
    ],
    "guide": null
  },
  {
    "id": "crossfire-pack",
    "name": "Crossfire Pack",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "enemies_pack",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 1,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Crossfire Pack",
      "summary": "Na caixa: 27 miniaturas (12 Crossbow Guards e 15 Deadbolt Walkers), 6 cartas de Delayed Ranged Action, 6 cartas de spawn de Deadbolt Walker (nº 577–582), 2 reference cards e 1 folheto de regras. Compatível com Black Plague, Green Horde e White Death.",
      "hasUnconfirmedGaps": false,
      "sources": [
        "https://www.rulespal.com/zombicide-crossfire-pack/rulebook",
        "https://zombicide.fandom.com/wiki/Crossfire_Pack",
        "https://www.zombicide.com/pg/crossfire-pack/"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa:** 27 miniaturas (12 Crossbow Guards e 15 Deadbolt Walkers),\n6 cartas de Delayed Ranged Action, 6 cartas de spawn de Deadbolt Walker\n(nº 577–582), 2 reference cards e 1 folheto de regras. Compatível com\nBlack Plague, Green Horde e White Death."
          ]
        },
        {
          "heading": "Crossbow Guards (guardas de besta)",
          "paragraphs": [
            "- São NPCs aliados, do mesmo tipo dos Guards do White Death, mas\n  **sem ataque corpo a corpo**: só atiram.\n- **No White Death:** na preparação, você pode trocar qualquer número\n  de Guards comuns por Crossbow Guards.\n- **No Black Plague / Green Horde:** coloque até 2 Guards (de qualquer\n  tipo) em cada Zona com um Objetivo. Valem as regras gerais de Guard\n  adaptadas: contam como Sobreviventes para efeitos de jogo, morrem com\n  1 Ferimento, contam como 1 token de Barulho, sofrem Friendly Fire,\n  não podem ser alvo de Encantamentos, não têm ações próprias e a\n  morte deles não faz o grupo perder (a menos que o grupo combine a\n  variante mais difícil, em que perder qualquer Guard é derrota).\n- **Comandar Guards (BP/GH):** uma vez por turno, um Sobrevivente pode\n  gastar 1 Ação para designar uma Zona com pelo menos 1 Guard e um\n  tipo (comum ou de besta); todos os Guards daquele tipo na Zona fazem\n  a mesma ação ao mesmo tempo: **Mover** (todos para a mesma Zona de\n  destino, podendo dividir o grupo) ou **Combate à Distância** (1 dado\n  por Guard, rolados juntos; o AP das mortes vai para o Sobrevivente\n  que deu a ordem; vale a ordem de prioridade de alvo). Guards podem\n  ser comandados várias vezes na mesma rodada por Sobreviventes\n  diferentes. Não é preciso linha de visão até eles."
          ]
        },
        {
          "heading": "Delayed Ranged Combat (tiro atrasado)",
          "paragraphs": [
            "- Em vez de designar uma Zona, o jogador pega uma carta de Delayed\n  Ranged Action disponível. Essas cartas não são Equipamento: não\n  podem ser trocadas nem perdidas.\n- Em qualquer momento da **Fase dos Zumbis seguinte**, o jogador pode\n  descartar a carta para fazer um ataque à distância com os Crossbow\n  Guards de uma Zona à escolha (só Crossbow Guards, não Guards\n  comuns), resolvido como o combate à distância de Guards acima.\n- Se vários jogadores quiserem usar na mesma Fase dos Zumbis, resolve\n  na ordem de turno a partir do primeiro jogador.\n- Cartas não usadas são descartadas na Fase Final."
          ]
        },
        {
          "heading": "Deadbolt Walkers (zumbis de besta)",
          "paragraphs": [
            "- **Entrada no jogo:** embaralhe as cartas de spawn deles no baralho\n  de Zumbis. Para ajustar a dificuldade: cartas 577–579 trazem menos\n  Deadbolts; 580–582 trazem mais.\n- **Estatísticas:** 1 Ação; Dano mínimo 1 para matar; 1 AP ao morrer;\n  mesma posição dos Walkers na ordem de prioridade de alvo.\n- **Regra especial:** ao ativar, se houver Sobrevivente em Alcance 0–3\n  e em linha de visão, ele **ataca à distância** em vez de se mover:\n  faz um ataque de Zumbi contra a Zona designada, causando **2\n  Ferimentos, sem rolagem de Armadura**. Se várias Zonas forem\n  elegíveis, o alvo segue as prioridades usuais (Zona com mais\n  Sobreviventes; depois a mais barulhenta; empate, os jogadores\n  escolhem).",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "deadeye-walkers",
    "name": "Deadeye Walkers",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "enemies_pack",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 1,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Deadeye Walkers",
      "summary": "Na caixa: 21 miniaturas em 3 modelos diferentes e 6 cartas de spawn.",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Deadeye_Walkers",
        "https://www.zombicide.com/pg/deadeye-walkers/"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa:** 21 miniaturas em 3 modelos diferentes e 6 cartas de spawn.",
            "**Como entra no jogo:** as 6 cartas de spawn entram no baralho de zumbis.",
            "**Regras:**\n- Para quase tudo, contam como Walkers comuns: mesma posição na prioridade de alvo,\n  1 ação por ativação, dano 1 para matar, 1 XP por abate.\n- A diferença é o arco: se ao ativar tiverem linha de visão para algum sobrevivente a\n  alcance 0–3, eles **atacam à distância** em vez de se mover, resolvendo um ataque de\n  zumbi normal contra a zona escolhida.\n- Escolha da zona-alvo, nesta ordem: (1) zona com mais sobreviventes; (2) zona mais\n  barulhenta; (3) empate nos dois critérios, os jogadores escolhem.\n- Sem linha de visão para ninguém no alcance, ativam como Walker comum (movem-se em\n  direção ao alvo).\n- **Não confirmado:** se beneficiam de cartas de ativação extra de Walkers. As descrições\n  oficiais dizem \"como Walkers para a maioria dos fins\", mas não tratam disso\n  explicitamente nas fontes consultadas.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "divine-beasts",
    "name": "Divine Beasts",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "enemies_pack",
    "manualStatus": "baixado",
    "manualKind": "pdf_digital",
    "notes": "references/manuals/04-inimigos-chefes-npcs/Divine-Beasts_rules.pdf",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 4,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": {
      "relPath": "references/manuals/04-inimigos-chefes-npcs/Divine-Beasts_rules.pdf",
      "exists": true,
      "pages": 2,
      "sizeMb": 0.82,
      "textSelectable": true
    },
    "highlights": [
      "Folheto oficial (2 páginas, PDF digital selecionável): 4 Abominações míticas (White Tiger, Black Tortoise, Vermilion Bird, Azure Dragon) com poderes únicos de campo."
    ],
    "guide": null
  },
  {
    "id": "fatty-bursters",
    "name": "Fatty Bursters",
    "aliases": [
      "Fatty Bursters Box"
    ],
    "origin": "lista dos 40 manuais",
    "category": "enemies_pack",
    "manualStatus": "regras dentro do booklet da Horde Box",
    "manualKind": "pdf_digital",
    "notes": "ver references/manuals/03-stretch-goals-kickstarter/Horde-Box_rules.pdf",
    "alerts": [
      "nome da caixa nas imagens: Fatty Bursters Box"
    ],
    "counts": {
      "survivors": 0,
      "enemies": 1,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": {
      "relPath": "references/manuals/03-stretch-goals-kickstarter/Horde-Box_rules.pdf",
      "exists": true,
      "pages": 12,
      "sizeMb": 4.02,
      "textSelectable": true
    },
    "highlights": [
      "Regras oficiais contidas no livreto da Horde Box (references/manuals/03-stretch-goals-kickstarter/Horde-Box_rules.pdf): Brutos explosivos que causam dano em área na zona ao serem eliminados."
    ],
    "guide": null
  },
  {
    "id": "murder-of-crowz",
    "name": "Murder of Crowz",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "enemies_pack",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 1,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Murder of Crowz (Black Plague)",
      "summary": "Na caixa: 15 miniaturas de Crowz (cada uma é um bando) e 12 cartas de spawn, com as regras de uso. Atenção: existe um produto homônimo da linha moderna; os versos das cartas são diferentes e um não expande o outro.",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://boardgamegeek.com/boardgame/179634/zombicide-black-plague-murder-of-crowz",
        "https://zombicide.fandom.com/wiki/Fantasy_Zombies"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa:** 15 miniaturas de Crowz (cada uma é um bando) e 12 cartas de spawn, com as\nregras de uso. Atenção: existe um produto homônimo da linha moderna; os versos das\ncartas são diferentes e um não expande o outro.",
            "**Como entra no jogo:** as 12 cartas de spawn entram no baralho de zumbis.",
            "**Regras:**\n- Estatísticas: 1 ação por ativação, dano 1 para matar, 1 XP por abate.\n- Movimento de voo: numa ação de movimento, andam até **3 zonas**.\n- Ignoram obstáculos ao se mover: ramparts, portas fechadas e paredes não os param\n  (entram em prédios por janelas quebradas, buracos no telhado etc.).\n- Rota travada: definido o destino, voam direto para ele, **sem se dividir** em grupos\n  e sem mudar de direção no caminho, ignorando tudo que estiver no trajeto.\n- Prioridade de alvo: na ordem clássica (Black Plague/Green Horde) ficam logo no topo,\n  antes dos Walkers comuns; na ordem do White Death, ficam no mesmo nível dos Walkers\n  (junto com Swarm of Ratz). Isso já aparece nas tabelas dos livros baixados.\n- **Não confirmado:** interação com cartas de ativação extra e com efeitos que prendem\n  zumbis numa zona (ex.: zonas que impedem permanecer nelas) — as fontes públicas\n  consultadas não detalham esses casos para a versão Black Plague.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "npc-1",
    "name": "NPC-1",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "enemies_pack",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 1,
      "equipment": 3,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "NPC-1 e NPC-2 (Notorious Plagued Characters)",
      "summary": "Na caixa (cada um): 20 miniaturas (5 modelos diferentes, 4 de cada), 20 bases brancas para destacar os NPCs dos zumbis comuns, 12 cartas de spawn e 3 Vault Weapons novas. - NPC-1: enfermeiras, carcereiros, dançarinas, mouros e anões zumbis. - NPC-2: monges, garçonetes de taverna, bardos elfos, nobres e bobos da corte z",
      "hasUnconfirmedGaps": false,
      "sources": [
        "https://www.rulespal.com/zombicide-black-plague-npc-1/rulebook",
        "https://www.kickstarter.com/projects/coolminiornot/zombicide-black-plague/posts/1263870",
        "https://www.nobleknight.com/P/2147631165/NPC-1-Notoriously-Plagued-Characters"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa (cada um):** 20 miniaturas (5 modelos diferentes, 4 de cada), 20 bases brancas\npara destacar os NPCs dos zumbis comuns, 12 cartas de spawn e 3 Vault Weapons novas.\n- NPC-1: enfermeiras, carcereiros, dançarinas, mouros e anões zumbis.\n- NPC-2: monges, garçonetes de taverna, bardos elfos, nobres e bobos da corte zumbis.",
            "**Como entra no jogo:**\n- No setup, monte um baralho de Vault com todos os artefatos de Vault que você tiver e\n  que não sejam citados na quest escolhida; ele serve para efeitos que mandam comprar\n  cartas de Vault.\n- As cartas de spawn de NPC entram no baralho de zumbis normal. Ao gerar NPCs, pegue as\n  miniaturas **aleatoriamente**, sem escolher o modelo. Se acabarem as miniaturas de NPC,\n  complete com Walkers comuns.",
            "**Regras:**\n- NPCs são Walkers comuns com o status especial \"NPC\": mesma prioridade de alvo dos\n  Walkers (você pode escolher mirar neles entre os Walkers da zona), 1 ação por ativação,\n  dano 1 para matar, 1 XP por abate, e se beneficiam das ativações extras de Walkers.\n- **Colecionar:** ao matar um NPC, você pode guardar a miniatura no dashboard do\n  sobrevivente que atacou, em vez de devolvê-la à reserva. Miniaturas guardadas podem\n  ser descartadas de volta à reserva a qualquer momento, sem ganhar XP de novo.\n- **Troca:** ao descartar de uma vez **5 NPCs de modelos diferentes** que você coletou,\n  o sobrevivente ganha um artefato do baralho de Vault e pode reorganizar o inventário\n  na hora, de graça; depois o baralho de Vault é reembaralhado.\n- **Divergência entre fontes (não resolvida):** a transcrição do folheto no RulesPal diz\n  que o jogador **escolhe** qualquer artefato do baralho de Vault. Já a descrição da\n  campanha do Kickstarter e um resumo da wiki falam em artefato **aleatório**, e esse\n  resumo ainda acrescenta **+5 XP** na troca, algo que a transcrição do folheto não\n  menciona. Recomendação prática: seguir o folheto transcrito (escolha livre, sem XP\n  extra) ou combinar com a mesa antes da partida."
          ]
        }
      ]
    }
  },
  {
    "id": "npc-2",
    "name": "NPC-2",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "enemies_pack",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 0,
      "equipment": 3,
      "totalImages": 3
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "NPC-1 e NPC-2 (Notorious Plagued Characters)",
      "summary": "Na caixa (cada um): 20 miniaturas (5 modelos diferentes, 4 de cada), 20 bases brancas para destacar os NPCs dos zumbis comuns, 12 cartas de spawn e 3 Vault Weapons novas. - NPC-1: enfermeiras, carcereiros, dançarinas, mouros e anões zumbis. - NPC-2: monges, garçonetes de taverna, bardos elfos, nobres e bobos da corte z",
      "hasUnconfirmedGaps": false,
      "sources": [
        "https://www.rulespal.com/zombicide-black-plague-npc-1/rulebook",
        "https://www.kickstarter.com/projects/coolminiornot/zombicide-black-plague/posts/1263870",
        "https://www.nobleknight.com/P/2147631165/NPC-1-Notoriously-Plagued-Characters"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa (cada um):** 20 miniaturas (5 modelos diferentes, 4 de cada), 20 bases brancas\npara destacar os NPCs dos zumbis comuns, 12 cartas de spawn e 3 Vault Weapons novas.\n- NPC-1: enfermeiras, carcereiros, dançarinas, mouros e anões zumbis.\n- NPC-2: monges, garçonetes de taverna, bardos elfos, nobres e bobos da corte zumbis.",
            "**Como entra no jogo:**\n- No setup, monte um baralho de Vault com todos os artefatos de Vault que você tiver e\n  que não sejam citados na quest escolhida; ele serve para efeitos que mandam comprar\n  cartas de Vault.\n- As cartas de spawn de NPC entram no baralho de zumbis normal. Ao gerar NPCs, pegue as\n  miniaturas **aleatoriamente**, sem escolher o modelo. Se acabarem as miniaturas de NPC,\n  complete com Walkers comuns.",
            "**Regras:**\n- NPCs são Walkers comuns com o status especial \"NPC\": mesma prioridade de alvo dos\n  Walkers (você pode escolher mirar neles entre os Walkers da zona), 1 ação por ativação,\n  dano 1 para matar, 1 XP por abate, e se beneficiam das ativações extras de Walkers.\n- **Colecionar:** ao matar um NPC, você pode guardar a miniatura no dashboard do\n  sobrevivente que atacou, em vez de devolvê-la à reserva. Miniaturas guardadas podem\n  ser descartadas de volta à reserva a qualquer momento, sem ganhar XP de novo.\n- **Troca:** ao descartar de uma vez **5 NPCs de modelos diferentes** que você coletou,\n  o sobrevivente ganha um artefato do baralho de Vault e pode reorganizar o inventário\n  na hora, de graça; depois o baralho de Vault é reembaralhado.\n- **Divergência entre fontes (não resolvida):** a transcrição do folheto no RulesPal diz\n  que o jogador **escolhe** qualquer artefato do baralho de Vault. Já a descrição da\n  campanha do Kickstarter e um resumo da wiki falam em artefato **aleatório**, e esse\n  resumo ainda acrescenta **+5 XP** na troca, algo que a transcrição do folheto não\n  menciona. Recomendação prática: seguir o folheto transcrito (escolha livre, sem XP\n  extra) ou combinar com a mesa antes da partida."
          ]
        }
      ]
    }
  },
  {
    "id": "rat-king-swamp-troll",
    "name": "Rat King & Swamp Troll",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "enemies_pack",
    "manualStatus": "baixado",
    "manualKind": "pdf_digital",
    "notes": "references/manuals/04-inimigos-chefes-npcs/Rat-King-and-Swamp-Troll_rules.pdf",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 2,
      "equipment": 0,
      "totalImages": 2
    },
    "pdf": {
      "relPath": "references/manuals/04-inimigos-chefes-npcs/Rat-King-and-Swamp-Troll_rules.pdf",
      "exists": true,
      "pages": 4,
      "sizeMb": 0.44,
      "textSelectable": true
    },
    "highlights": [
      "Folheto oficial (4 páginas, PDF digital selecionável): Rat King (Necromante que comanda Swarm of Ratz) e Swamp Troll (Abominação regeneradora)."
    ],
    "guide": null
  },
  {
    "id": "zombie-bosses-abomination-pack",
    "name": "Zombie Bosses Abomination Pack",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "enemies_pack",
    "manualStatus": "scan obtido (Scribd)",
    "manualKind": "pdf_scan",
    "notes": "references/manuals/04-inimigos-chefes-npcs/Zombie-Bosses-Abomination-Pack_rules-scan.pdf - 4 paginas",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 3,
      "equipment": 0,
      "totalImages": 3
    },
    "pdf": {
      "relPath": "references/manuals/04-inimigos-chefes-npcs/Zombie-Bosses-Abomination-Pack_rules-scan.pdf",
      "exists": true,
      "pages": 4,
      "sizeMb": 0.55,
      "textSelectable": false
    },
    "highlights": [
      "Scan de 4 páginas (somente imagem — requer OCR para extração textual automática): Abominotaur (destrói paredes/portas), Abominatroll e Blobination (Abominação ácida que derrete equipamentos)."
    ],
    "guide": null
  },
  {
    "id": "b-sieged-crossover-pack",
    "name": "B-Sieged Crossover Pack",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "sem folheto separado",
    "manualKind": "guide_ptbr",
    "notes": "so ID cards dos herois",
    "alerts": [],
    "counts": {
      "survivors": 8,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 8
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "B-Sieged Crossover Pack",
      "summary": "O que é / como entra. Pack crossover do Kickstarter de *B-Sieged: Sons of the Abyss*: quem apoiou no nível Defender ou acima recebeu cartas de identidade para usar os heróis de *B-Sieged* como sobreviventes em *Zombicide: Black Plague*. É um pack só de cartas — não traz miniaturas (usa-se as do *B-Sieged*), nem cartas ",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/B-Sieged_Crossover_Pack"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**O que é / como entra.** Pack crossover do Kickstarter de *B-Sieged: Sons of the Abyss*: quem apoiou no nível Defender ou acima recebeu cartas de identidade para usar os heróis de *B-Sieged* como sobreviventes em *Zombicide: Black Plague*. É um pack **só de cartas** — não traz miniaturas (usa-se as do *B-Sieged*), nem cartas de spawn, equipamento ou referência, segundo a lista de componentes da wiki. Na prática, cada herói entra como um sobrevivente comum: carta de identidade no dashboard, miniatura correspondente e equipamento inicial distribuído na preparação como de costume.",
            "**Conteúdo (wiki):** 8 cartas de identidade de sobrevivente.",
            "**Sobreviventes (8) e skills transcritas:**",
            "| Sobrevivente | Blue | Orange (1 de 2) | Red (1 de 3) | Body |\n|---|---|---|---|---|\n| Bjorn | Tough | +1 to dice roll: Melee / Reaper: Melee | +1 die: Melee / +1 free Combat Action / Iron hide | Shield |\n| Khaz Maghur | +1 max Range | +1 die: Ranged / +1 to dice roll: Ranged | +1 Damage: Ranged / +1 free Combat Action / Iron rain | Crossbow |\n| Eileen | +1 to dice roll: Ranged | +1 die: Ranged / Marksman | +1 Damage: Ranged / +1 free Combat Action / +1 free Move Action | Longbow |\n| Kador | Spellbook | +1 free Enchantment Action / +1 free Magic Action | +1 free Combat Action / +1 to dice roll: Magic / Spellcaster | Torch |\n| Lugh | Reaper: Melee | +1 free Melee Action / Iron hide | +1 die: Combat / +1 free Combat Action / Super strength | Hammer |\n| Myrinia | +1 free Search Action | +1 die: Combat / +1 free Melee Action | +1 free Combat Action / Hit & run / Zombie link | Dagger |\n| Orobox | +1 Damage: Melee | Frenzy: Combat / Shove | +1 free Combat Action / +1 to dice roll: Combat / Bloodlust: Melee | Axe |\n| Osvith | +1 die: Melee | +1 to dice roll: Melee / Lifesaver | +1 Damage: Melee / +1 free Combat Action / Bloodlust: Combat | Shield |",
            "Todos têm **+1 Action** no nível Yellow, conforme a transcrição.",
            "**Regras especiais:** nenhuma além das skills das próprias cartas foi localizada em fonte pública — são skills padrão da linha Fantasy, sem mecânica nova do pack (**não confirmado** se as cartas traziam algum texto adicional impresso além da identidade).",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "black-plague-ultimate-survivors",
    "name": "Black Plague Ultimate Survivors",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "sem folheto separado",
    "manualKind": "guide_ptbr",
    "notes": "skills nos ID cards; nenhum folheto listado",
    "alerts": [],
    "counts": {
      "survivors": 6,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 6
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Black Plague Ultimate Survivors",
      "summary": "O que é / como entra. Caixa exclusiva do Kickstarter de *Green Horde* (onda 2), com versões \"ultimate\" dos seis heróis originais de *Black Plague*, em esculturas novas. Não confundir com os Ultimate Survivors da linha moderna (Season 1), que são outro produto, de outro cenário. Usam-se no lugar das versões comuns dos m",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Black_Plague_Ultimate_Survivors",
        "https://board-game-rules.com/boardgames/zombicide-green-horde/zombicide-black-plague-ultimate-survivors/"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**O que é / como entra.** Caixa exclusiva do Kickstarter de *Green Horde* (onda 2), com versões \"ultimate\" dos seis heróis originais de *Black Plague*, em esculturas novas. **Não confundir** com os Ultimate Survivors da linha moderna (Season 1), que são outro produto, de outro cenário. Usam-se no lugar das versões comuns dos mesmos personagens.",
            "**Conteúdo (wiki):** 6 miniaturas e 6 cartas de identidade. Nada além disso (sem dashboards, sem cartas de equipamento).",
            "**Sobreviventes (6):** Ann, Baldric, Clovis, Nelly, Samson e Silas (versões Ultimate).",
            "**Regra especial:** cada um já começa com **duas skills de nível Blue** ativas desde o início da partida, em vez de uma só. É a única diferença estrutural; o resto segue o fluxo normal de subida de nível.",
            "**Skills dos 6 sobreviventes (transcrição da wiki, completa, sem lacunas):**",
            "| Sobrevivente | Blue (2 skills) | Yellow | Orange (2 opções) | Red (3 opções) | Body |\n|---|---|---|---|---|---|\n| Ann (Ultimate) | Bloodlust: Melee; Iron hide | +1 Action | +1 free Melee Action; Spellcaster | +1 Damage: Combat; +1 free Combat Action; +1 to dice roll: Combat | Shield |\n| Baldric (Ultimate) | +1 die: Combat; Spellcaster | +1 Action | +1 free Combat Action; Spellbook | +1 die: Magic; +1 free Combat Action; +1 to dice roll: Combat | ANY Enchantment |\n| Clovis (Ultimate) | +1 die: Melee; Taunt | +1 Action | +1 free Melee Action; Brother in Arms: +1 free Combat Action | +1 to dice roll: Combat; Brother in Arms: +1 free Combat Action; Hit & run | Shield |\n| Nelly (Ultimate) | +1 free Move Action; Lifesaver | +1 Action | Bloodlust: Melee; Shove | +1 free Combat Action; +1 to dice roll: Combat; +1 Zone per Move | Dagger |\n| Samson (Ultimate) | Charge; Iron hide | +1 Action | +1 to dice roll: Combat; Barbarian | +1 Damage: Melee; +1 free Combat Action; Roll 6: +1 die: Melee | Hammer |\n| Silas (Ultimate) | +1 max Range; +1 to dice roll: Ranged | +1 Action | +1 free Ranged Action; Marksman | +1 free Combat Action; Iron rain; Roll 6: +1 die: Ranged | Longbow |",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "celestial-knights",
    "name": "Celestial Knights",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [
      "sem imagens no ZBC_DB"
    ],
    "counts": {
      "survivors": 0,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 0
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Celestial Knights",
      "summary": "Na caixa: 5 Sobreviventes cavaleiros, 1 Guard especial (Princess Stellar), 6 ID cards, 6 skill reference cards e 1 folheto de regras. Os 6 personagens jogáveis são Alrakis, Eridan, Markan, Mirak, Sadir e a Avenging Princess Stellar (a Stellar tem miniatura e ID card próprios e pode entrar de dois jeitos, abaixo).",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://www.kickstarter.com/projects/cmon/zombicide-white-death/posts/3788377",
        "https://zombicide.fandom.com/wiki/Celestial_Knights",
        "https://board-game-rules.com/boardgames/zombicide-white-death/zombicide-celestial-knights/"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa:** 5 Sobreviventes cavaleiros, 1 Guard especial (Princess\nStellar), 6 ID cards, 6 skill reference cards e 1 folheto de regras.\nOs 6 personagens jogáveis são Alrakis, Eridan, Markan, Mirak, Sadir e\na Avenging Princess Stellar (a Stellar tem miniatura e ID card\npróprios e pode entrar de dois jeitos, abaixo)."
          ]
        },
        {
          "heading": "Celestial Attacks",
          "paragraphs": [
            "- Cada cavaleiro tem um **Celestial Attack** único, descrito na sua\n  skill reference card, ativado com **1 Ação**.\n- Depois de usado, o ataque fica **esgotado** e precisa ser\n  recarregado antes de usar de novo. Pode ser usado e recarregado\n  várias vezes na partida.\n- **Recarga:** no próprio turno, o cavaleiro gasta **3 Ações** para\n  recarregar. Alternativa: gastar menos Ações e **sofrer 1 Ferimento\n  por Ação economizada** (ex.: recarregar com 1 Ação custa 2\n  Ferimentos). A descrição oficial da campanha formula de forma um\n  pouco diferente (\"se ferido, gasta 1 Ação a menos por Ferimento que\n  tiver\"), mas as descrições de produto convergem para a versão do\n  custo em Ferimentos; o folheto físico é a palavra final."
          ]
        },
        {
          "heading": "Princess Stellar: dois modos",
          "paragraphs": [
            "- **Como Guard especial (Celestial Host):** só entra na Quest se\n  houver pelo menos um Celestial Knight no grupo. Além de mover e\n  atacar como Guard, ela **acelera a recarga** dos Celestial Attacks\n  dos cavaleiros (o desconto exato não consta nas fontes públicas\n  consultadas — conferir no folheto/reference card). Se ela for\n  eliminada, **a partida é perdida imediatamente** (modo escolta).\n- **Como Sobrevivente (Avenging Princess Stellar):** joga como\n  personagem normal controlado por um jogador, com o próprio\n  Celestial Attack de dano e alcance extremos, capaz de atravessar\n  obstáculos; nesse modo ela não concede o bônus de recarga.",
            "**Lacuna:** os efeitos individuais de cada Celestial Attack (alcance,\ndados, dano, efeitos colaterais de Alrakis, Eridan, Markan, Mirak e\nSadir) estão nas skill reference cards físicas e **não foram\nencontrados transcritos** em fonte pública confiável; não vou\ninventá-los aqui.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "comic-book-extras-road-to-hell",
    "name": "Comic Book Extras (Road to Hell)",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 12,
      "enemies": 3,
      "equipment": 0,
      "totalImages": 15
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Comic Book Extras (Road to Hell)",
      "summary": "Promo da pré-venda do quadrinho *CMON Comics Vol. 2* (história no cenário Black Plague). Compatível com Black Plague/Green Horde/White Death; também traz cartas crossover para Massive Darkness 2.",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Comic_Book_Extras_(Road_to_Hell",
        "https://zombicide.fandom.com/wiki/Erinn",
        "https://zombicide.fandom.com/wiki/Lord_Janas",
        "https://zombicide.fandom.com/wiki/Marike_Abomination",
        "https://www.kickstarter.com/projects/cmon/zombicide-green-horde/posts/3708804"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "Promo da pré-venda do quadrinho *CMON Comics Vol. 2* (história no cenário\nBlack Plague). Compatível com Black Plague/Green Horde/White Death; também\ntraz cartas crossover para Massive Darkness 2.",
            "**Na caixa**: 15 miniaturas, 12 ID cards de sobrevivente, 17 mini-cards,\n1 folheto de quest e cartas crossover de Massive Darkness 2."
          ]
        },
        {
          "heading": "Como entra no jogo",
          "paragraphs": [
            "- Sobreviventes entram normalmente na escolha de equipe. Repare que dois deles\n  têm forma alternativa (Lotas/Lotas Werewolf e Otto/Otto Armored): são\n  miniaturas e ID cards separados para o mesmo personagem em estados\n  diferentes, não dois sobreviventes simultâneos.\n- Os 3 zumbis especiais entram pelas 14 cartas de spawn numeradas 403–416,\n  embaralhadas no baralho de zumbis:\n  - **403–408**: Erinn em todos os níveis de perigo.\n  - **409–412**: nada no Azul; Lord Janas do Amarelo em diante.\n  - **413–416**: nada no Azul; Marike Abomination do Amarelo em diante.\n- O folheto traz **1 quest exclusiva** baseada na história do quadrinho\n  (grupo tentando resgatar o mago Einar). **Não confirmado**: mapa, objetivos\n  e regras especiais dessa quest não estão transcritos em fonte pública\n  localizada; sem o folheto físico não dá pra reproduzi-la fielmente."
          ]
        },
        {
          "heading": "Sobreviventes (skills por nível)",
          "paragraphs": [
            "Todos têm +1 Action no Amarelo. A segunda skill azul é a skill de Guarda\n(White Death). Skills padrão seguem os livros-base.",
            "| Sobrevivente | Azul | Laranja (escolha 1) | Vermelho (escolha 1) |\n|---|---|---|---|\n| Cord Dankwart | Começa com Sword; +1 Ação grátis de Guarda | +1 no dado: Melee / Search: +1 carta | +1 Ação grátis de Combate / Brother in Arms (+1 no dado: Combate) / Tactician |\n| Drakka | +1 dado: Melee; Guardas com +1 no dado: Melee | +1 Ação grátis de Melee / Tough | +1 Dano: Melee / Battle Rage / Born Leader |\n| Einar | +1 dado: Magic; Guardas com Steady Hand | +1 Ação grátis de Magic / Trick Shot | Frenzy: Magic / Mana Rain / Spellcaster |\n| Freya | Hold Your Nose; Guardas com Hit & Run | Charge / Search: +1 carta | +1 Ação grátis de Melee / Slippery / Sprint |\n| Lewyn | Spellbook; Guardas com Evade | +1 Ação grátis de Enchantment / Point Blank | +1 Ação grátis de Magic / +1 no dado: Magic / Double Casting |\n| Lotas | Lucky; Guardas com Lucky | Transformação em lobisomem (ver abaixo) | — (progressão segue na forma Werewolf) |\n| Lotas (Werewolf) | Bloodlust: Melee; Guardas com Dano 2: Melee | +1 Ação grátis de Melee / Frenzy: Melee | Regeneration / Sprint / Super Strength |\n| Marike | Barbarian; Guardas com Tough | +1 no dado: Melee / 6 rolado: +1 dado de Combate | +1 Ação grátis de Combate / Battle Rage / Frenzy: Melee |\n| Neto Orash | Born Leader; Guardas com Dano 2: Ranged | +1 no dado: Melee / Tactician | +1 dado: Melee / +1 Ação grátis de Melee / Swordmaster |\n| Otto | Taunt; Guardas com Push | +1 dado: Combate / Is That All You've Got? | +1 Ação grátis de Combate / Bloodlust: Melee / Reaper: Melee |\n| Otto (Armored) | Iron Hide; Guardas com Evade | +1 Ação grátis de Melee / Tough | Ironclad: Brute / Shove / Super Strength |\n| Rainer | Marksman; Guardas com Iron Rain | Point Blank / Tactician | +1 Dano: Ranged / +1 Ação grátis de Ranged / Iron Rain |",
            "Observações práticas:",
            "- **Lotas** é o caso especial do pack: a progressão dele troca o ID card pela\n  forma Werewolf (miniatura própria, skills bem mais agressivas). O gatilho\n  exato da transformação (nível, ferimento, quest) **não foi confirmado** em\n  fonte pública; a tabela de skills sugere a virada ao atingir o Laranja, mas\n  trate isso como hipótese até conferir o folheto/cartas.\n- Otto e Otto (Armored) são o mesmo paladino em duas versões de ID card\n  (provavelmente ligadas à quest/história); escolha uma por partida."
          ]
        },
        {
          "heading": "Zumbis especiais",
          "paragraphs": [
            "- **Erinn** — usa regras de **Necromante** (1 Ação, Dano 1 pra matar, 1 XP).\n  Extra: no fim da Fase dos Zumbis, surge 1 Walker na Zona dela.\n- **Lord Janas** — apesar da origem de necromante, joga como **Abominação**\n  (1 Ação, Dano 3/Dragon Fire pra matar, 5 XP). Extra: quando ele surge, o\n  sobrevivente com mais XP é movido imediatamente para a Zona dele.\n- **Marike Abomination** — **Abominação** padrão nas estatísticas. Extra:\n  ganha +1 Ação adicional para cada sobrevivente em sua Linha de Visão quando\n  ativa (ou seja, quanto mais gente olhando pra ela, mais ela age).",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "hero-box-1",
    "name": "Hero Box-1",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "sem folheto separado",
    "manualKind": "guide_ptbr",
    "notes": "regras nas cartas; conteudo nao lista folheto",
    "alerts": [],
    "counts": {
      "survivors": 5,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 5
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Hero Box-1",
      "summary": "O que é / como entra. Caixa pequena de varejo da onda *Black Plague* (também incluída nos pledges Huntsman/Knight do Kickstarter). Sem regra nova: são sobreviventes extras + material para jogar com mais gente.",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Hero_Box-1",
        "https://www.kickstarter.com/projects/cmon/zombicide-black-plague",
        "https://www.rulespal.com/zombicide-black-plague/rulebook"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**O que é / como entra.** Caixa pequena de varejo da onda *Black Plague* (também incluída nos pledges Huntsman/Knight do Kickstarter). Sem regra nova: são sobreviventes extras + material para jogar com mais gente.",
            "**Conteúdo (wiki):** 5 miniaturas de sobrevivente, 5 cartas de identidade, 2 dashboards plásticos, 2 bases coloridas, 16 marcadores (8 por dashboard) e 2 cartas de equipamento inicial (1 Hammer e 1 Short Sword).",
            "**Sobreviventes (5):** Arnaud, Glynda (Glynda Battlestout), Julian, Sylvia (Sylvia Samedi) e Tucker.",
            "**Regra especial (na verdade, do manual base):** os 2 dashboards extras permitem partidas com 7 ou 8 sobreviventes. Nesse caso, para cada sobrevivente além do sexto, entra 1 carta de equipamento inicial extra no bolo distribuído na preparação e adiciona-se 1 token de spawn extra para cada 2 sobreviventes acima de seis (arredondando para cima) — regra transcrita no manual de *Black Plague* (RulesPal).",
            "**Skills dos 5 sobreviventes (transcrição da wiki, completa, sem lacunas):**",
            "| Sobrevivente | Blue | Yellow | Orange (2 opções) | Red (3 opções) | Body |\n|---|---|---|---|---|---|\n| Arnaud | +1 free Search Action | +1 Action | +1 die: Melee; +1 free Move Action | +1 free Combat Action; Iron hide; Reaper: Combat | Torch |\n| Glynda | Tough | +1 Action | +1 free Melee Action; Iron hide | +1 Damage: Melee; +1 free Combat Action; +1 to dice roll: Melee | Hammer |\n| Julian | Hold your nose | +1 Action | +1 Damage: Melee; Hit & run | +1 free Combat Action; Jump; Reaper: Combat | Dagger |\n| Sylvia | Taunt | +1 Action | Swordmaster; Reaper: Melee | +1 die: Combat; +1 free Combat Action; +1 to dice roll: Combat | Axe |\n| Tucker | Shove | +1 Action | Lucky; Spellcaster | +1 die: Combat; +1 free Combat Action; Free reload | Axe |",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "iron-maiden-pack-1",
    "name": "Iron Maiden Pack 1",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 2,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 2
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Iron Maiden Pack 1",
      "summary": "Pack crossover multi-jogo: 6 miniaturas do Eddie, 58 cartas e 1 folheto. Para a linha Fantasy, só três Eddies têm material: Pharaoh, Samurai e Reaper. Undead, Trooper e Cyborg Eddie são para outras eras/jogos (2nd Edition, Undead or Alive, Invader, Cthulhu: Death May Die etc.) e não têm cartas Fantasy.",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Iron_Maiden_Pack_1",
        "https://preorder.cmon.com/iron-maiden/",
        "https://www.kickstarter.com/projects/cmon/zombicide-green-horde/posts/3635644"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "Pack crossover multi-jogo: 6 miniaturas do Eddie, 58 cartas e 1 folheto.\nPara a linha Fantasy, só três Eddies têm material: **Pharaoh, Samurai e\nReaper**. Undead, Trooper e Cyborg Eddie são para outras eras/jogos\n(2nd Edition, Undead or Alive, Invader, Cthulhu: Death May Die etc.) e não\ntêm cartas Fantasy."
          ]
        },
        {
          "heading": "Como entra no jogo (Fantasy)",
          "paragraphs": [
            "- Cada um dos três pode ser **sobrevivente** (ID card) **ou inimigo**\n  (cartas de spawn), nunca os dois ao mesmo tempo com a mesma miniatura.\n- Cartas de spawn Fantasy: Reaper Eddie Necromante nº 371–376, Pharaoh Eddie\n  Abominação nº 377–380, Samurai Eddie Abominação nº 381–384.\n- Equipamentos Fantasy do pack: **Reaper's Scythe** (começa com o Reaper\n  Eddie sobrevivente) e **Maiden Japan**, a katana do Samurai Eddie.\n  **Não confirmado**: estatísticas exatas (dados/precisão/dano) dessas duas\n  armas não estão transcritas nas fontes consultadas; confira as cartas."
          ]
        },
        {
          "heading": "Eddies como sobreviventes",
          "paragraphs": [
            "Todos têm +1 Action no Amarelo e uma skill azul exclusiva com nome de música:",
            "- **Pharaoh Eddie** — Azul: *Powerslave* (1x por turno, gaste 1 Ação para\n  afastar todos os zumbis a Alcance 1 e em Linha de Visão para 1 Zona de\n  distância). Laranja: +1 Ação grátis de Ranged ou Spellbook. Vermelho:\n  +1 Ação grátis de Magic, Born Leader ou Brother in Arms (+1 dado: Ranged).\n  Começa com Fireball no corpo.\n- **Samurai Eddie** — Azul: *Flash of the Blade* (começa com a Maiden Japan;\n  cada 6 rolado num ataque com ela causa 2 de dano num zumbi a Alcance 1 em\n  Linha de Visão, ignorando a prioridade de alvo). Laranja: Bloodlust: Melee\n  ou Taunt. Vermelho: +1 Ação grátis de Melee, Reaper: Melee ou Slippery.\n- **Reaper Eddie** — Azul: *Dance of Death* (começa com a Reaper's Scythe e,\n  usando ela, tem a skill Reaper: Melee). Laranja: Jump ou Tactician.\n  Vermelho: +1 Ação grátis de Melee, Bloodlust: Melee ou Lucky."
          ]
        },
        {
          "heading": "Eddies como inimigos",
          "paragraphs": [
            "- **Reaper Eddie (Necromante)** — estatísticas de Necromante. Extra brutal:\n  no início da Fase dos Zumbis, o sobrevivente em Linha de Visão mais próximo\n  dele **morre** (empate: jogadores escolhem). Mate-o antes que a fase vire.\n- **Pharaoh Eddie (Abominação)** — estatísticas de Abominação, mas ele **não\n  se move nem ataca**. Em compensação, todo zumbi que ativa numa Zona sem\n  sobreviventes faz 1 Ação extra. É um \"comandante\" estacionário: o perigo é\n  a horda acelerada, não ele.\n- **Samurai Eddie (Abominação)** — estatísticas de Abominação. Extra: no fim\n  da Fase dos Zumbis, ele elimina o zumbi não-Abominação mais próximo para\n  causar 1 Ferimento no sobrevivente mais próximo em sua Linha de Visão.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "iron-maiden-pack-2",
    "name": "Iron Maiden Pack 2",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 1,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Iron Maiden Pack 2",
      "summary": "Mesmo formato crossover: 6 miniaturas, 46 cartas, 1 dashboard (do Cthulhu: Death May Die) e 1 folheto. Na linha Fantasy entram só Shaman Eddie e Mummy Eddie, mais o equipamento Beast's Head. Asylum, Bounty Hunter, Bassist e Killer Eddie não têm cartas Fantasy.",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Iron_Maiden_Pack_2",
        "https://preorder.cmon.com/iron-maiden/",
        "https://www.kickstarter.com/projects/cmon/zombicide-green-horde/posts/3635644"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "Mesmo formato crossover: 6 miniaturas, 46 cartas, 1 dashboard (do Cthulhu:\nDeath May Die) e 1 folheto. Na linha Fantasy entram só **Shaman Eddie** e\n**Mummy Eddie**, mais o equipamento **Beast's Head**. Asylum, Bounty Hunter,\nBassist e Killer Eddie não têm cartas Fantasy."
          ]
        },
        {
          "heading": "Como entra no jogo (Fantasy)",
          "paragraphs": [
            "- Shaman e Mummy podem ser sobrevivente ou inimigo (miniatura única).\n- Cartas de spawn Fantasy: Shaman Eddie Necromante nº 385–390, Mummy Eddie\n  Abominação nº 391–394.\n- **Beast's Head**: arma de Vault (artefato) do pack. A regra temática\n  confirmada pela CMON: ela é capaz de dizimar hordas quando seus ataques\n  acumulam três rolagens especiais **6–6–6**. **Não confirmado**:\n  estatísticas base da arma e o efeito exato ao completar o 6-6-6 (alcance,\n  quem morre, se acumula entre turnos) não estão transcritos nas fontes;\n  confira a carta."
          ]
        },
        {
          "heading": "Eddies como sobreviventes",
          "paragraphs": [
            "- **Shaman Eddie** — Azul: *Death or Glory* (1x por turno, de graça: escolha\n  outro sobrevivente na sua Zona para sofrer 1 Ferimento; você faz 1 Ação\n  grátis e em seguida ele também faz 1 Ação grátis). Laranja: +1 Ação grátis\n  de Enchantment ou de Magic. Vermelho: Double Casting, Frenzy: Magic ou\n  Slippery. Começa com Dagger no corpo.\n- **Mummy Eddie** — Azul: *Heaven Can Wait* (gaste 1 Ação para colocar a\n  carta Sarcophagus na sua Zona; se você for eliminado, volta na Zona do\n  Sarcophagus com 2 de Vida, a carta sai do jogo e todos os zumbis daquela\n  Zona, exceto Abominações, são eliminados). Laranja: +1 no dado: Melee ou\n  Ironclad: Walker. Vermelho: Bloodlust: Melee, Lifesaver ou Zombie Link.\n  Começa com Lightning Ball no corpo."
          ]
        },
        {
          "heading": "Eddies como inimigos",
          "paragraphs": [
            "- **Shaman Eddie (Necromante)** — estatísticas de Necromante. Extra: no\n  início da Fase dos Zumbis, remova todos os outros zumbis não-Abominação da\n  Zona dele; a ativação dele ganha Ações extras iguais ao número de zumbis\n  removidos assim. Ou seja, ele \"consome\" a própria escolta para agir várias\n  vezes.\n- **Mummy Eddie (Abominação)** — estatísticas de Abominação. Extra: ao\n  surgir, coloque a carta Sarcophagus na Zona dele; quando ele for eliminado,\n  ele **renasce** na Zona do Sarcophagus. O Sarcophagus em si pode ser\n  destruído com um acerto Melee. Na prática: destrua o sarcófago primeiro,\n  ou ele volta.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "iron-maiden-pack-3",
    "name": "Iron Maiden Pack 3",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 2,
      "equipment": 0,
      "totalImages": 2
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Iron Maiden Pack 3",
      "summary": "Pack só de chefões: 2 miniaturas grandes, 27 cartas e 1 folheto. Não tem sobreviventes em nenhuma era; Fear e Wicker Eddie são sempre inimigos.",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Iron_Maiden_Pack_3",
        "https://zombicide.fandom.com/wiki/Fear_Eddie_(Fantasy",
        "https://zombicide.fandom.com/wiki/Wicker_Eddie_(Fantasy",
        "https://preorder.cmon.com/iron-maiden/"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "Pack só de chefões: 2 miniaturas grandes, 27 cartas e 1 folheto. **Não tem\nsobreviventes** em nenhuma era; Fear e Wicker Eddie são sempre inimigos."
          ]
        },
        {
          "heading": "Como entra no jogo (Fantasy)",
          "paragraphs": [
            "- Cartas de spawn Fantasy: Fear Eddie Abominação nº 385–388 e Wicker Eddie\n  Abominação nº 389–402 (a numeração se sobrepõe à do Pack 2 na wiki;\n  confira os números impressos nas suas cartas).\n- Ambos usam estatísticas de Abominação (Dano 3/Dragon Fire, 5 XP), com as\n  exceções abaixo."
          ]
        },
        {
          "heading": "Regras especiais",
          "paragraphs": [
            "- **Fear Eddie** — **não se move**. Quando ele ativa, qualquer sobrevivente\n  que estiver numa Zona **sem outro sobrevivente** sofre 1 Ferimento. A\n  contramedida é andar sempre em dupla ou mais enquanto ele estiver no mapa.\n- **Wicker Eddie** — só pode ser eliminado com **2 Dragon Fire no mesmo\n  Round**. Dano 3 comum não resolve. Planeje bile + tocha (ou fontes\n  equivalentes de Dragon Fire) em dobro antes de encará-lo; a CMON descreve\n  ele como uma força que exige \"muito Dragon Fire\".",
            "**Não confirmado**: se Fear/Wicker têm alguma regra adicional de spawn ou de\nativação extra além das acima; as fontes só registram essas regras centrais.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "la-compagnia-della-forca",
    "name": "La Compagnia della Forca",
    "aliases": [
      "La Compagnia Della Forca"
    ],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "sem folheto separado",
    "manualKind": "guide_ptbr",
    "notes": "Correção de 19/12: tem folheto de missão além da reference card, sem texto público transcrito; regras resumidas na referência em português.",
    "alerts": [
      "nome da caixa nas imagens: La Compagnia Della Forca"
    ],
    "counts": {
      "survivors": 12,
      "enemies": 0,
      "equipment": 1,
      "totalImages": 13
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "La Compagnia della Forca",
      "summary": "O que é / como entra. Pack de personagens exclusivo da Lucca Comics & Games 2023, inspirado no quadrinho italiano homônimo de Magnus e Romanini, para o Zombicide Fantasy (*Black Plague*). Ressalva à premissa: segundo a wiki, o pack traz um folheto de missão (1 quest leaflet), além da carta de referência — ou seja, não ",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/La_Compagnia_Della_Forca",
        "https://gamefound.com/en/projects/asmodee/dead-men-tales/updates/84"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**O que é / como entra.** Pack de personagens exclusivo da Lucca Comics & Games 2023, inspirado no quadrinho italiano homônimo de Magnus e Romanini, para o Zombicide Fantasy (*Black Plague*). **Ressalva à premissa:** segundo a wiki, o pack **traz um folheto de missão** (1 quest leaflet), além da carta de referência — ou seja, não é um pack só de cartas; o conteúdo desse folheto e o texto da carta de referência não foram localizados transcritos (**não confirmado**).",
            "**Conteúdo da edição original de 2023 (wiki):** 13 miniaturas, 12 cartas de identidade de sobrevivente, 12 cartas de spawn (nº 371–382), 2 cartas de necromante, 1 carta de equipamento, 1 carta de referência e 1 folheto de missão.",
            "> **Atenção — edição futura diferente:** a campanha de *Zombicide: Dead Men Tales* (Gamefound/Asmodee) anunciou uma reedição revista do pack, com 15 miniaturas, 28 cartas de identidade (cartas no estilo antigo e no estilo novo), 12 cartas de spawn, 4 cartas de necromante, 2 cartas de equipamento e 1 carta de referência, incluindo 2 sobreviventes novos (Occhidolci e Lattemiele). Os números e a lista abaixo são os da **edição original de 2023**; as skills dos 2 personagens novos são **não confirmadas** nas fontes consultadas.",
            "**Sobreviventes (12) e skills transcritas:**",
            "| Sobrevivente | Blue | Orange (1 de 2) | Red (1 de 3) | Body |\n|---|---|---|---|---|\n| Annalisa | Marksman | +1 die: Ranged / +1 to dice roll: Ranged | +1 max Range / Reaper: Ranged / Roll 6: +1 die: Ranged | Longbow |\n| Bertrand | Slippery | +1 die: Ranged / Free reload | +1 free Ranged Action / Brother in Arms: +1 to dice roll: Combat / Trick shot | Transmutation |\n| Bran | Hit & run | +1 die: Combat / Born leader | +1 free Melee Action / +1 free Move Action / Tactician | Short Sword |\n| Captain Goliath | Starts with a Hammer | +1 die: Melee / +1 to dice roll: Melee | +1 Damage: Melee / +1 free Melee Action / Tactician | Hammer |\n| Ciacco | Starts with an Axe | +1 die: Melee / Lifesaver | +1 Damage: Melee / Bloodlust: Melee / Break-in | Axe |\n| Doctor Nadir | Spellcaster | +1 die: Magic / Spellbook | +1 Damage: Magic / +1 free Magic Action / Mana rain | Transmutation |\n| Grand Vizier | Starts with Crocca | +1 free Magic Action / Spellbook | +1 die: Magic / Spellcaster / Zombie link | Crocca |\n| Imperial Messenger | Taunt | 2 Zones per Move Action / Brother in Arms: Search: +1 Card | +1 free Move Action / +1 free Search Action / Born leader | Healing |\n| Rosencranz | Lucky | +1 free Search Action / Scavenger | Ambidextrous / Destiny / Lifesaver | Torch |\n| Sir Crumb | Low profile | Brother in Arms: +1 die: Melee / Iron hide | Lifesaver / Lucky / Slippery | Shield |\n| Sir Percy | Starts with a Sword | +1 Damage with Sword / +1 to dice roll: Melee | +1 die: Melee / +1 free Combat Action / Roll 6: +1 die: Melee | Sword |\n| The Sparrow | +1 Damage with Sword | Spellcaster / Tactician | +1 free Combat Action / Reaper: Melee / Slippery | Sword |",
            "Todos têm **+1 Action** no nível Yellow, conforme a transcrição.",
            "**Inimigos / uso alternativo:**\n- **Grand Vizier e The Sparrow** têm dupla função: além de sobreviventes, entram como necromantes pelas cartas de spawn 371–382 (371–376 Grand Vizier, 377–382 The Sparrow, em todos os níveis de perigo), que se misturam ao baralho de spawn. Não se usa a mesma miniatura dos dois lados ao mesmo tempo — é uma escolha de montagem da partida (**não confirmado** se há regra impressa proibindo explicitamente o uso simultâneo; é a consequência prática de haver uma miniatura de cada).\n- **Crocca** é a 13ª miniatura e a única carta de equipamento do pack: um Familiar (mecânica estreada em *Friends and Foes*), cujo \"handler\" é o sobrevivente com a carta dele na mochila. Skills transcritas do Crocca: 3 Zones per Move Action, Bird's-eye view, Low profile, Search e Slippery; se estiver na mesma zona que o handler, este também ganha Bird's-eye view. O Grand Vizier já começa com o Crocca (skill Blue \"Starts with Crocca\").",
            "**Regras especiais transcritas:**\n- **Imperial Messenger + Rosencranz:** são sobreviventes separados, mas duas skills do Messenger só funcionam em dupla com o Rosencranz — a de Orange (Brother in Arms: Search: +1 Card) exige os dois na mesma zona, e o Born leader de Red só pode dar a ação grátis ao Rosencranz. A descrição oficial da reedição resume a dupla do mesmo modo: o Messenger potencializa o Rosencranz com ação extra e busca melhorada quando jogam lado a lado.\n- **Grand Vizier (necromante):** regras de necromante, com duas exceções — não pode ser eliminado enquanto houver outros zumbis na zona dele; e, se ativar sem zumbis na zona, move-se até 2 zonas em vez de 1. (A wiki também registra variante para *White Death* como Defiler: mantém a proteção e, em vez de se mover mais, desloca 2 zonas o token de spawn de onde veio.)\n- **The Sparrow (necromante):** regras de necromante, entrando em jogo acompanhado de 2 \"Shadow Knights\", representados por 2 Brutes. A descrição oficial da reedição o apresenta como ameaça mais agressiva, que exige mais dano para cair e chega com reforços — o detalhe numérico disso (quanto dano) é **não confirmado** na transcrição da wiki. (A wiki registra variante Defiler para *White Death* com os 2 Shadow Knights imóveis; o texto dessa página cita \"Grand Vizier\" nesse trecho, o que parece erro de edição da wiki — **não confirmado**.)",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "massive-darkness-2-crossover-pack",
    "name": "Massive Darkness 2 Crossover Pack",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 28,
      "enemies": 7,
      "equipment": 0,
      "totalImages": 35
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Massive Darkness 2 Crossover Pack",
      "summary": "Existem dois packs diferentes com nomes parecidos; vale separar.",
      "hasUnconfirmedGaps": false,
      "sources": [
        "https://store.401games.ca/collections/board-games/products/massive-darkness-2-zombicide-fantasy-crossover-pack-kickstarter-optional-buy",
        "https://board-game-rules.com/boardgames/zombicide-green-horde/massive-darkness-2-zombicide-fantasy-crossover-pack/",
        "https://www.sixfeetundergames.com/shop/Board-Games/p/Zombicide-White-Death-Massive-Darkness-2-Crossover.htm",
        "https://board-game-rules.com/boardgames/zombicide-white-death/massive-darkness-2-zombicide-white-death-crossover-pack/"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "Existem **dois packs diferentes** com nomes parecidos; vale separar."
          ]
        },
        {
          "heading": "A) MD2: Zombicide Fantasy Crossover Pack (2021, código MD-KS12)",
          "paragraphs": [
            "Pack de cartas (165 cartas, 1 dashboard de Boss e 1 folheto) que\nconverte conteúdo **nos dois sentidos** entre Massive Darkness 2:\nHellscape e Zombicide Fantasy (Black Plague/Green Horde). Não traz\nminiaturas: usa as dos jogos que você já tem, e só cobre conteúdo de\nvarejo (nada de Special Guest Boxes nem exclusivos de Kickstarter).",
            "- **Zombicide → Massive Darkness 2:** 25 Hero Cards (Sobreviventes do\n  Black Plague, Wulfsburg, Hero Box-1, Green Horde e Friends and\n  Foes viram Heróis do MD2); 54 cartas de Mob e 30 de Roaming Monster\n  (Zumbis viram inimigos do MD2 — ex.: Walkers como Mob liderado por\n  um Fatty, Runners liderados pela Abominação, Wolfz liderados pela\n  Wolfbomination, Deadeye Walkers como Mob usando esculturas\n  diferentes para minions e líder); 1 dashboard de Boss.\n- **Massive Darkness 2 → Zombicide:** 28 ID cards (Heróis do MD2:\n  Hellscape viram Sobreviventes de Black Plague/Green Horde) e 28\n  cartas de Abominação (Mobs/Roaming Monsters/Bosses do MD2 — como\n  Reaper, Baalberith, Cerberus — viram Abominações no Zombicide,\n  entrando no baralho de Abominações).",
            "Na prática, a \"regra\" do crossover é a própria carta convertida:\nvocê joga com as regras do jogo de destino e usa os valores e\nhabilidades impressos na carta de conversão. O folheto cobre os\ndetalhes de adaptação; o conteúdo exato dele **não está transcrito**\nem fonte pública consultada."
          ]
        },
        {
          "heading": "B) White Death: Massive Darkness 2 Crossover (2024)",
          "paragraphs": [
            "Pack menor, de **um sentido só**: leva conteúdo não-exclusivo da\ncampanha do White Death para dentro do Massive Darkness 2. Só cartas\n(19 Hero Cards, 30 cartas de Mob, 42 de Roaming Monster e 14 Item\nCards, segundo listagem de varejo), sem miniaturas — precisa das\ncaixas correspondentes e da caixa básica do Massive Darkness 2.",
            "- **White Death:** 6 Heróis (Ogon, Yasuke, Sarnaï, Dragomir, Lorna,\n  Jenia) e 2 Roaming Monsters (Khan Abomination e Defiler\n  Necromancer).\n- **Eternal Empire:** 6 Heróis (Jianrui, Yinying, Shao, Zhi Shen, Zhi\n  Yang, Fengbao) e 1 Mob (Warden Brutes).\n- **Divine Beasts:** 4 Roaming Monsters (White Tiger, Black Tortoise,\n  Vermilion Bird, Azure Dragon).\n- **TMNT Timecrash:** 7 Heróis (os quatro Tartarugas, April O'Neil,\n  Splinter e Casey Jones), 1 Mob (Foot Ninjas), 1 Roaming Monster\n  (Shredder) e 14 Item Cards.",
            "Note que este pack **não** traz nada do MD2 para o Zombicide; para o\nsentido inverso na era White Death, não há pack equivalente nas\nfontes consultadas.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "massive-darkness-crossover-pack",
    "name": "Massive Darkness Crossover Pack",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "sem folheto separado",
    "manualKind": "guide_ptbr",
    "notes": "conjunto de cartas apenas",
    "alerts": [],
    "counts": {
      "survivors": 21,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 21
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Massive Darkness Crossover Pack (o primeiro)",
      "summary": "O que é / como entra. Add-on opcional exclusivo do Kickstarter do primeiro *Massive Darkness*, ligando os dois jogos nos dois sentidos. Não confundir com os crossovers de *Massive Darkness 2* e *3*, nem com o set de crossover de *Green Horde* para *Massive Darkness*. No sentido que interessa ao Zombicide: são cartas de",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Massive_Darkness_Crossover_Pack",
        "https://board-game-rules.com/boardgames/zombicide-black-plague/zombicide-black-plague-wulfsburg/massive-darkness-black-plague-crossover-set/",
        "https://ephralon.de/en/miniaturen-brettspiele-tabletops/mini-gedanken/215-massive-darkness-unboxing"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**O que é / como entra.** Add-on opcional exclusivo do Kickstarter do primeiro *Massive Darkness*, ligando os dois jogos nos dois sentidos. **Não confundir** com os crossovers de *Massive Darkness 2* e *3*, nem com o set de crossover de *Green Horde* para *Massive Darkness*. No sentido que interessa ao Zombicide: são cartas de identidade para usar os heróis de *Massive Darkness* como sobreviventes em *Black Plague* (compatível com *Green Horde* pela intercambialidade da linha). **Não vêm miniaturas** — é preciso ter as miniaturas de *Massive Darkness* (caixa base e expansões/exclusivos correspondentes) e uma caixa base de Zombicide Fantasy.",
            "**Conteúdo:** pelo lado Zombicide, 21 cartas de identidade de sobrevivente (wiki). O set físico completo tem mais de 50 cartas, porque o outro sentido (conteúdo de *Black Plague* dentro de *Massive Darkness*) inclui cartas de herói dos sobreviventes de *Black Plague*/*Wulfsburg*/Hero Box-1 e cartas para usar zumbis, Wolfz, Deadeye Walkers e abominações como monstros em *Massive Darkness* — esse lado não é detalhado aqui por ser regra do outro jogo.",
            "**Sobreviventes (21):** Ajax, Azrael, Bjorn, Elias, Lil'Ned, Malleus, Mila, Moira, Myriam, Ostara, Owen, Sarah, Sibyl, Sicarius, Siegfried, Silence, Sylvan, Valerie, Victoria, Whisper e Zoe.",
            "**Regra especial:** nenhuma além da conversão — entram como sobreviventes comuns, com 1 skill Blue, e o equipamento inicial é o indicado na carta (linha \"Body\" da tabela). Sem dashboards extras no pack: para jogar com mais de 6 sobreviventes vale a regra geral de 7+ (dashboards de outra caixa).",
            "**Skills dos 21 sobreviventes (transcrição da wiki, completa, sem lacunas):**",
            "| Sobrevivente | Blue | Yellow | Orange (2 opções) | Red (3 opções) | Body |\n|---|---|---|---|---|---|\n| Bjorn | Bloodlust: Melee | +1 Action | +1 Damage: Melee; +1 free Melee Action | +1 free Combat Action; +1 to dice roll: Melee; Shove | Short Bow |\n| Elias | +1 free Magic Action | +1 Action | +1 die: Magic; Spellbook | +1 die: Combat; +1 to dice roll: Combat; Spellcaster | Torch |\n| Owen | Iron hide | +1 Action | +1 free Melee Action; Taunt | +1 free Combat Action; Regeneration; Zombie link | Shield |\n| Sibyl | +1 Zone per Move | +1 Action | +1 free Ranged Action; +1 to dice roll: Ranged | +1 to dice roll: Melee; +1 free Combat Action; Hit & run | Dagger |\n| Siegfried | Frenzy: Combat | +1 Action | +1 die: Combat; Bloodlust: Melee | +1 Damage: Melee; +1 free Combat Action; Taunt | Hammer |\n| Whisper | +1 Damage: Melee | +1 Action | +1 free Melee Action; Hit & run | +1 free Combat Action; +1 free Move Action; Reaper: Combat | Crossbow |\n| Sylvan | +1 Damage: Ranged | +1 Action | +1 free Ranged Action; Ambidextrous | +1 die: Combat; +1 free Combat Action; Hit & run | Longbow |\n| Valerie | Tough | +1 Action | Bloodlust: Melee; Reaper: Combat | +1 Damage: Combat; +1 free Combat Action; +1 to dice roll: Combat | Dagger |\n| Victoria | +1 to dice roll: Melee | +1 Action | +1 to dice roll: Magic; Iron hide | +1 Damage: Combat; +1 free Combat Action; Bloodlust: Melee | Healing |\n| Lil'Ned | Reaper: Melee | +1 Action | +1 Damage: Melee; Shove | +1 free Melee Action; +1 to dice roll: Melee; Frenzy: Melee | Hammer |\n| Myriam | Point-blank | +1 Action | Hit & run; Spellcaster | +1 free Combat Action; +1 max Range; Iron hide | Speed |\n| Sicarius | Swordmaster | +1 Action | +1 free Move Action; +1 die: Melee | +1 free Combat Action; +1 to dice roll: Melee; +1 die: Melee | Dagger |\n| Azrael | Born leader | +1 Action | +1 free Move Action; +1 to dice roll: Melee | +1 Damage: Melee; +1 free Combat Action; Iron hide | Dagger |\n| Mila | Shove | +1 Action | +1 to dice roll: Melee; Bloodlust: Melee | +1 Damage: Melee; +1 free Combat Action; Jump | Short Bow |\n| Zoe | Taunt | +1 Action | +1 free Melee Action; Frenzy: Combat | +1 free Combat Action; Barbarian; Iron hide | Hammer |\n| Ajax | +1 Damage: Magic | +1 Action | +1 die: Magic; Slippery | +1 free Combat Action; +1 to dice roll: Magic; Regeneration | Dragon Bile |\n| Sarah | Lifesaver | +1 Action | +1 free Melee Action; Hit & run | +1 free Combat Action; +1 to dice roll: Melee; Ironclad: Walker | Dagger |\n| Silence | +1 free Move Action | +1 Action | +1 free Melee Action; Lucky | +1 to dice roll: Melee; Bloodlust: Melee; Slippery | Dagger |\n| Malleus | Bloodlust: Magic | +1 Action | +1 die: Combat; Spellbook | +1 free Combat Action; Lucky; Spellcaster | Healing |\n| Moira | +1 to dice roll: Magic | +1 Action | +1 free Magic Action; Hit & run | +1 Damage: Magic; Roll 6: +1 die: Magic; Zombie link | Torch |\n| Ostara | Reaper: Melee | +1 Action | Bloodlust: Melee; Iron hide | +1 free Combat Action; +1 to dice roll: Melee; Shove | Shield |",
            "Observações: todos têm \"+1 Action\" no Yellow. A coluna Body mistura armas/itens e magias (Healing, Speed), como transcrito. No Sicarius, \"+1 die: Melee\" aparece no Orange e também no Red na transcrição da wiki — mantido como está, **não confirmado** se é erro de transcrição ou da carta.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "thundercats-pack-1",
    "name": "ThunderCats Pack 1",
    "aliases": [
      "Thundercats Pack 1"
    ],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "sem folheto separado",
    "manualKind": "guide_ptbr",
    "notes": "1 reference card",
    "alerts": [
      "nome da caixa nas imagens: Thundercats Pack 1"
    ],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 4,
      "totalImages": 8
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "ThunderCats Pack 1",
      "summary": "O que é / como entra. Primeiro dos três packs promocionais ThunderCats para *Zombicide: Black Plague* (linha Fantasy). Traz 4 personagens jogáveis como sobreviventes — incluindo o vilão Slithe, que aqui joga do lado dos sobreviventes — cada um com sua arma característica em carta de equipamento. Entram como sobrevivent",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Thundercats_Pack_1"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**O que é / como entra.** Primeiro dos três packs promocionais ThunderCats para *Zombicide: Black Plague* (linha Fantasy). Traz 4 personagens jogáveis como sobreviventes — incluindo o vilão Slithe, que aqui joga do lado dos sobreviventes — cada um com sua arma característica em carta de equipamento. Entram como sobreviventes normais (miniatura + carta de identidade); as armas características são cartas de equipamento do pack. **Não confirmado** em fonte pública consultada se a carta de referência manda entregar cada arma ao dono na preparação ou se elas entram no baralho de equipamento — a wiki só diz que cada personagem tem sua \"Signature Weapon\" para equipá-lo adequadamente.",
            "**Conteúdo (wiki):** 4 miniaturas, 4 cartas de identidade de sobrevivente, 4 cartas de equipamento e 1 carta de referência.",
            "**Sobreviventes (4) e skills transcritas:**",
            "| Sobrevivente | Blue | Orange (1 de 2) | Red (1 de 3) | Body |\n|---|---|---|---|---|\n| Lion-O | Born leader | Destiny / Roll 6: +1 die: Combat | +1 free Combat Action / Brother in Arms: +1 die: Combat / Shove | Sword of Omens OU Claw Shield |\n| Cheetara | Sprint | Blitz / Charge | 2 Zones per Move Action / Slippery / Zombie link | Cheetara's Bo Staff |\n| Snarf | Hold your nose | Brother in Arms: +1 die: Combat / Slippery | Lifesaver / Lucky / Roll 6: +1 die: Combat | Shield |\n| Slithe | Born leader | +1 to dice roll: Combat / Bloodlust: Melee | Charge / Frenzy: Combat / Barbarian | Slithe's Battle Axe |",
            "Todos têm **+1 Action** no nível Yellow, conforme a transcrição.",
            "**Equipamentos (4):** Sword of Omens, Claw Shield, Cheetara's Bo Staff e Slithe's Battleaxe. Os atributos (alcance, dados, precisão, dano) dessas cartas não foram localizados transcritos em fonte pública — **não confirmado**. A Sword of Omens tem ainda papel no Pack 3: é o ímã que atrai o Mumm-Ra Abominação (ver seção 5).",
            "**Regras especiais:** nenhuma mecânica nova além das skills das cartas foi localizada; o texto da carta de referência é **não confirmado**.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "thundercats-pack-2",
    "name": "ThunderCats Pack 2",
    "aliases": [
      "Thundercats Pack 2"
    ],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "sem folheto separado",
    "manualKind": "guide_ptbr",
    "notes": "1 reference card",
    "alerts": [
      "nome da caixa nas imagens: Thundercats Pack 2"
    ],
    "counts": {
      "survivors": 0,
      "enemies": 0,
      "equipment": 3,
      "totalImages": 3
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "ThunderCats Pack 2",
      "summary": "O que é / como entra. Segundo pack ThunderCats para *Black Plague*: mais 5 personagens jogáveis como sobreviventes (incluindo o vilão Jackalman do lado dos sobreviventes), com armas características em cartas de equipamento. Mesma observação do Pack 1 quanto à entrega das armas na preparação: não confirmado o procedimen",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Thundercats_Pack_2"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**O que é / como entra.** Segundo pack ThunderCats para *Black Plague*: mais 5 personagens jogáveis como sobreviventes (incluindo o vilão Jackalman do lado dos sobreviventes), com armas características em cartas de equipamento. Mesma observação do Pack 1 quanto à entrega das armas na preparação: **não confirmado** o procedimento exato da carta de referência.",
            "**Conteúdo (wiki):** 5 miniaturas, 5 cartas de identidade de sobrevivente, 7 cartas de equipamento e 1 carta de referência. (Uma listagem de varejo do bundle dos três packs fala em 5 cartas de equipamento neste pack; a contagem detalhada da wiki — 1 + 2 + 4 — soma 7 e foi a adotada aqui. Divergência registrada, **não confirmado** qual contagem vale para cada edição/idioma.)",
            "**Sobreviventes (5) e skills transcritas:**",
            "| Sobrevivente | Blue | Orange (1 de 2) | Red (1 de 3) | Body |\n|---|---|---|---|---|\n| Tygra | Tactician | +1 max Range / Double casting | +1 to dice roll: Magic / Shove / Spellcaster | Tygra's Bolo Whip |\n| Panthro | Tough | Battle Rage / Taunt | +1 free Melee Action / Ironclad: Walker / Super strength | Panthro's Nunchucks |\n| WilyKit | Low profile | Sprint / Trick shot | +1 free Move Action / +1 free Ranged Action / Slippery | Kit's and Kat's Bombs and Capsules |\n| WilyKat | Hit & run | Low profile / Marksman | 2 Zones per Move Action / Slippery / Zombie link | Kit's and Kat's Bombs and Capsules |\n| Jackalman | +1 die: Melee | Brother in Arms: +1 die: Ranged / Charge | +1 free Melee Action / Roll 6: +1 die: Ranged / Shove | Axe |",
            "Todos têm **+1 Action** no nível Yellow, conforme a transcrição. (A página do pack na wiki diz \"4 Survivors\" no texto, mas lista os 5 nomes — inconsistência da wiki; são 5 cartas de identidade e 5 miniaturas.)",
            "**Equipamentos (7):** 1× Tygra's Bolo Whip, 2× Panthro's Nunchuck e 4× Kit's and Kat's Bombs and Capsules. Atributos das cartas: **não confirmado** (não localizados transcritos). Note que o Jackalman não tem arma característica própria na lista — o Body dele é um Axe comum.",
            "**Regras especiais:** nenhuma mecânica nova além das skills das cartas foi localizada; o texto da carta de referência é **não confirmado**. A skill \"Battle Rage\" do Panthro aparece sem link/definição na wiki — definição **não confirmada** nas fontes consultadas.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "thundercats-pack-3",
    "name": "ThunderCats Pack 3",
    "aliases": [
      "Thundercats Pack 3"
    ],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "sem folheto separado",
    "manualKind": "guide_ptbr",
    "notes": "1 reference card",
    "alerts": [
      "nome da caixa nas imagens: Thundercats Pack 3"
    ],
    "counts": {
      "survivors": 0,
      "enemies": 1,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "ThunderCats Pack 3",
      "summary": "O que é / como entra. Terceiro pack ThunderCats para *Black Plague*, só de inimigo: o Mumm-Ra em duas formas, necromante e abominação, com regras próprias de transformação/regeneração descritas na carta de referência. As 4 cartas de spawn dele (nº 367–370, Mumm-Ra em todos os níveis de perigo) são embaralhadas no baral",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Thundercats_Pack_3",
        "https://zatu.com/en-au/blogs/reviews/thundercats-promo-pack-3-zombicide-review"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**O que é / como entra.** Terceiro pack ThunderCats para *Black Plague*, só de inimigo: o Mumm-Ra em duas formas, necromante e abominação, com regras próprias de transformação/regeneração descritas na carta de referência. As 4 cartas de spawn dele (nº 367–370, Mumm-Ra em todos os níveis de perigo) são embaralhadas no baralho de zumbis na preparação; cada carta dele comprada sai do jogo em vez de ir para o descarte, segundo a descrição de uma resenha que detalha o funcionamento do pack.",
            "**Conteúdo (wiki):** 2 miniaturas (Mumm-Ra necromante e Mumm-Ra abominação), 4 cartas de spawn, 1 carta de abominação e 1 carta de referência.",
            "**Regras especiais (síntese da wiki + resenha Zatu):**\n- **Entrada como necromante:** na primeira carta de Mumm-Ra comprada na fase de spawn, ele entra como necromante comum (regras de necromante) e a carta é removida do jogo.\n- **Transformação:** ao comprar outra carta de Mumm-Ra, se ele já tiver sido morto, volta como necromante; se ainda estiver no tabuleiro como necromante, **transforma-se na forma abominação** (troca-se a miniatura). Se uma nova carta sair enquanto ele já é abominação, nada acontece (a carta ainda assim sai do jogo, pela regra geral acima — detalhe conforme a resenha).\n- **Forma abominação:** regras de abominação, com 2 ações, dano 2, alcance 0–1 e dano 3 para ser destruído, segundo a resenha. Se a Sword of Omens (Pack 1) estiver em jogo, ele se move em direção a ela.\n- **Regeneração:** ao ser derrotado como abominação, ele não morre de vez — volta como necromante na zona de spawn mais próxima. Como só há 4 cartas dele e cada uma sai do jogo ao ser comprada, depois da quarta carta ele pode ser eliminado em definitivo (ressalva da resenha: se o baralho de zumbis for reembaralhado, isso muda — **não confirmado** como a carta de referência trata o reembaralhamento, já que as cartas removidas não voltariam ao baralho).\n- Na prática, é possível enfrentar a forma abominação mais de uma vez na mesma partida; a resenha recomenda matá-lo ainda como necromante, antes da transformação.",
            "**Lacunas:** texto exato da carta de referência e da carta de abominação **não confirmado**; pontos de experiência concedidos por cada forma e ordem de prioridade de alvo não foram localizados transcritos (**não confirmado**).",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "tmnt-bebop-rocksteady",
    "name": "TMNT Bebop & Rocksteady",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 2,
      "equipment": 0,
      "totalImages": 2
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "TMNT Bebop & Rocksteady",
      "summary": "Promo exclusiva de convenção (SDCC 2024) para a linha Fantasy, pensada como complemento do Timecrash/White Death, mas compatível com qualquer caixa-base Fantasy (Black Plague, Green Horde, White Death).",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://koboldskeep.com/products/teenage-mutant-ninja-turtles-bebop-rocksteady-convention-exclusive-box",
        "https://board-game-rules.com/boardgames/zombicide-white-death/zombicide-white-death-teenage-mutant-ninja-turtles-timecrash/zombicide-teenage-mutant-ninja-turtles-bebop-rocksteady/",
        "https://zombicide.fandom.com/wiki/Fantasy_Zombies"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "Promo exclusiva de convenção (SDCC 2024) para a linha Fantasy, pensada como\ncomplemento do Timecrash/White Death, mas compatível com qualquer caixa-base\nFantasy (Black Plague, Green Horde, White Death).",
            "**Na caixa**: 2 miniaturas de Abominação (Bebop e Rocksteady), 6 cartas de\nspawn de zumbi, 2 cartas de Abominação e 1 folheto de regras. As cartas de\nspawn Fantasy são as de nº 583–588."
          ]
        },
        {
          "heading": "Como entra no jogo",
          "paragraphs": [
            "- As cartas de spawn entram no baralho de zumbis e as cartas de Abominação no\n  baralho de Abominações (variante White Death), como qualquer Abominação\n  especial.\n- O conceito confirmado pela descrição oficial: **sozinho, cada um é mais\n  fácil de derrotar que uma Abominação tradicional; juntos no tabuleiro,\n  formam uma dupla \"imparável\"**. A decisão tática do pack é justamente\n  evitar que os dois estejam em jogo ao mesmo tempo."
          ]
        },
        {
          "heading": "Lacunas (não confirmado)",
          "paragraphs": [
            "As fontes públicas localizadas **não transcrevem a mecânica exata** do\nfolheto. Em especial, não foi possível confirmar:",
            "- quanto de dano mata cada um sozinho (se é Dano 2, por exemplo) e quanto\n  passa a ser com os dois em jogo;\n- se \"imparável\" significa imunidade total, dano maior, ações extras ou\n  outra coisa;\n- estatísticas individuais (ações, ferimentos causados, XP) e se há regra de\n  spawn forçado do parceiro.",
            "Portanto, para jogar fielmente é preciso o folheto físico/cartas da caixa.\nQualquer número além do conceito acima seria chute, e este documento não\nchuta. (Existe um módulo de fã antigo para os vilões TMNT da linha moderna,\nmas ele **não** é a regra deste pack e não foi usado aqui.)",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "virtues-of-bushido",
    "name": "Virtues of Bushido",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "sem folheto separado",
    "manualKind": "guide_ptbr",
    "notes": "1 reference card; sem folheto",
    "alerts": [
      "sem imagens no ZBC_DB"
    ],
    "counts": {
      "survivors": 0,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 0
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Virtues of Bushido",
      "summary": "O que é / como entra. Pack de personagens exclusivo do Kickstarter de *White Death* (onda 3): sete samurais sobreviventes. Como toda a linha fantasy é intercambiável, podem jogar em *Black Plague*/*Green Horde*, mas foram desenhados no padrão de *White Death* (ver skills Blue abaixo).",
      "hasUnconfirmedGaps": true,
      "sources": [
        "https://zombicide.fandom.com/wiki/Virtues_of_Bushido",
        "https://zombicide.fandom.com/wiki/Katana",
        "https://zombicide.fandom.com/wiki/Katana_(Chi",
        "https://zombicide.fandom.com/wiki/Category:Fantasy_Chi",
        "https://zombicide.fandom.com/wiki/Category:Fantasy_Guard",
        "https://www.zombicide.com/white-death/",
        "https://www.zombicide.com/eternal-empire/"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**O que é / como entra.** Pack de personagens exclusivo do Kickstarter de *White Death* (onda 3): sete samurais sobreviventes. Como toda a linha fantasy é intercambiável, podem jogar em *Black Plague*/*Green Horde*, mas foram desenhados no padrão de *White Death* (ver skills Blue abaixo).",
            "**Conteúdo (wiki):** 7 miniaturas, 7 cartas de identidade, 7 cartas de equipamento e 1 carta de referência.",
            "**Sobreviventes (7):** Homare, Isamu, Jin, Makoto, Rei, Tadashi e Yoshitada.",
            "**Equipamento:** cada um começa com uma Katana; as 7 cartas são dupla-face, com Katana de um lado e Katana (Chi) do outro. As duas faces, segundo a wiki, têm a habilidade \"Roll 6: +1 Damage\" (rolar 6 soma +1 de dano); os números da arma (alcance, dados, precisão, dano) não estão transcritos em texto nas páginas consultadas (**lacuna**). O Chi é o recurso da expansão *Eternal Empire*: pela regra geral transcrita na wiki, meditar (1x por turno, sem zumbis/corrupção na zona) enche a reserva até 3 tokens, e gasta-se no máximo 1 Chi por ação para ativar skill de Chi, recastar um encantamento ou aprimorar uma arma. **Não confirmado:** nenhuma fonte pública consultada traz a regra de virar a carta para a face Chi (quando, custo, duração) — provavelmente está na carta de referência do pack, cujo conteúdo não foi localizado transcrito.",
            "**Skills Blue duplas e Guards:** no padrão da onda *White Death*, cada sobrevivente tem 2 skills Blue desde o início, e a segunda é uma skill de comando de Guards (ex.: Homare tem Shove + \"Guards: Push\"). Guards são os soldados NPC de *White Death*: uma vez por turno, um sobrevivente pode gastar 1 ação para mandar todos os Guards de uma zona (sem precisar de linha de visão) moverem, atacarem ou mexerem num caldeirão (este último exige 3+ Guards na zona); eles agem ao mesmo tempo, caem com 1 ferimento, contam como ruído e sofrem fogo amigo. Sem Guards na mesa (partida comum de *Black Plague*/*Green Horde*), a skill de Guards simplesmente não tem alvo — **não confirmado** se a carta de referência do pack traz alguma adaptação para esse caso; o conteúdo exato dela não foi localizado transcrito (**lacuna**).",
            "**Skills dos 7 sobreviventes (transcrição da wiki, completa, sem lacunas):**",
            "| Sobrevivente | Blue (2 skills) | Yellow | Orange (2 opções) | Red (3 opções) | Body |\n|---|---|---|---|---|---|\n| Homare | Shove; Guards: Push | +1 Action | +1 die: Combat; +1 free Combat Action | +1 die: Combat; +1 free Melee Action; +1 free Move Action | Katana |\n| Isamu | Damage 2: Melee; Guards: Damage 2: Melee | +1 Action | +1 die: Melee; +1 free Melee Action | +1 free Combat Action; Roll 6: +1 Damage: Melee; Shove | Katana |\n| Jin | +1 free Move Action; Guards: Evade | +1 Action | +1 free Melee Action; Hit & run | +1 free Combat Action; Escalation: Melee; Jump | Katana |\n| Makoto | Hold your nose; +1 free Guard Action | +1 Action | +1 free Melee Action; Is that all you've got? | +1 free Combat Action; Jump; Lucky | Katana |\n| Rei | +1 to dice roll: Melee; Guards: Damage 2: Melee | +1 Action | +1 die: Melee; Swordmaster | +1 die: Melee; +1 free Melee Action; Bloodlust: Melee | Katana |\n| Tadashi | Marksman; Guards: Damage 2: Ranged | +1 Action | +1 free Melee Action; +1 free Ranged Action | +1 free Combat Action; Damage 2: Melee; Damage 2: Ranged | Katana |\n| Yoshitada | Escalation: Melee; +1 free Guard Action | +1 Action | +1 free Melee Action; Roll 6: +1 die: Melee | +1 die: Combat; +1 free Combat Action; Brother in Arms: +1 free Combat Action | Katana |",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "warlords-of-the-middle-kingdom",
    "name": "Warlords of the Middle Kingdom",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [],
    "counts": {
      "survivors": 1,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Warlords of the Middle Kingdom",
      "summary": "Na caixa: 10 miniaturas — 8 Sobreviventes (Cao Cao, Guan Yu, Liu Bei, Sima Yi, Sun Jian, Zhang Fei, Zhou Yu e Zhuge Liang), 1 Necromante (Zhang Jiao) e 1 Abominação (Dong Zhuo) —, 8 ID cards, 1 carta de Necromante, 1 carta de Abominação e 1 folheto de regras.",
      "hasUnconfirmedGaps": false,
      "sources": [
        "https://zombicide.fandom.com/wiki/Warlords_of_the_Middle_Kingdom",
        "https://zombicide.fandom.com/wiki/Dong_Zhuo",
        "https://zombicide.fandom.com/wiki/Zhang_Jiao",
        "https://kickstarter.com/projects/cmon/zombicide-white-death/posts/3781706"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa:** 10 miniaturas — 8 Sobreviventes (Cao Cao, Guan Yu, Liu\nBei, Sima Yi, Sun Jian, Zhang Fei, Zhou Yu e Zhuge Liang), 1\nNecromante (Zhang Jiao) e 1 Abominação (Dong Zhuo) —, 8 ID cards, 1\ncarta de Necromante, 1 carta de Abominação e 1 folheto de regras.",
            "**Como entra no jogo:** os Sobreviventes entram como personagens\nnormais. As cartas de Zhang Jiao e Dong Zhuo entram nos respectivos\nbaralhos de Necromante e Abominação (uso padrão desses baralhos no\nWhite Death e expansões)."
          ]
        },
        {
          "heading": "Zhang Jiao (Necromante)",
          "paragraphs": [
            "- Segue as regras normais de Necromante (1 Ação, Dano 1 para matar,\n  1 AP, foge para a Zona de Spawn, etc.).\n- **Regra especial:** enquanto ele estiver no tabuleiro, **todo\n  Walker eliminado renasce imediatamente na Zona do Zhang Jiao**.\n  Ou seja, matar Walkers sem matar ele primeiro só reposiciona a\n  horda em volta dele."
          ]
        },
        {
          "heading": "Dong Zhuo (Abominação)",
          "paragraphs": [
            "- Segue as regras normais de Abominação (1 Ação, Dano 3 para matar\n  ou Dragon Fire/Cauldron, 5 AP, Ferimentos dele ignoram Armadura).\n- **Regra especial:** enquanto ele estiver no tabuleiro, **nenhum\n  Sobrevivente pode fazer Ação de Busca (Search)**. Quem quiser\n  equipamento novo precisa se equipar antes de ele aparecer — ou\n  derrubá-lo primeiro.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "warlords-of-the-rising-sun",
    "name": "Warlords of the Rising Sun",
    "aliases": [],
    "origin": "lista dos 40 manuais",
    "category": "heroes_crossover",
    "manualStatus": "folheto existe, sem scan localizado",
    "manualKind": "guide_ptbr",
    "notes": "busca em BGG/Scribd/archive.org/tesera/1jour-1jeu sem resultado acessivel",
    "alerts": [
      "sem imagens no ZBC_DB"
    ],
    "counts": {
      "survivors": 0,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 0
    },
    "pdf": null,
    "highlights": [],
    "guide": {
      "title": "Warlords of the Rising Sun",
      "summary": "Na caixa: 9 miniaturas — 8 Sobreviventes (Akechi Mitsuhide, Hattori Hanzō, Ishida Mitsunari, Oda Nobunaga, Takeda Shingen, Tokugawa Ieyasu, Toyotomi Hideyoshi e Uesugi Kenshin) e 1 Necromante (Fūma Kotarō) —, 8 ID cards, 3 cartas de Necromante e 1 folheto de regras.",
      "hasUnconfirmedGaps": false,
      "sources": [
        "https://zombicide.fandom.com/wiki/Warlords_of_the_Rising_Sun",
        "https://zombicide.fandom.com/wiki/Fuma_Kotaro",
        "https://www.kickstarter.com/projects/cmon/zombicide-white-death/posts/3779786"
      ],
      "sections": [
        {
          "heading": "Visão Geral",
          "paragraphs": [
            "**Na caixa:** 9 miniaturas — 8 Sobreviventes (Akechi Mitsuhide,\nHattori Hanzō, Ishida Mitsunari, Oda Nobunaga, Takeda Shingen,\nTokugawa Ieyasu, Toyotomi Hideyoshi e Uesugi Kenshin) e 1 Necromante\n(Fūma Kotarō) —, 8 ID cards, **3 cartas de Necromante** e 1 folheto\nde regras.",
            "**Como entra no jogo:** os Sobreviventes entram como personagens\nnormais. As **3 cartas do Fūma Kotarō são embaralhadas no baralho de\nNecromantes** — é isso que faz o efeito dele mudar durante a partida."
          ]
        },
        {
          "heading": "Fūma Kotarō (Necromante)",
          "paragraphs": [
            "- Segue as regras normais de Necromante (1 Ação, Dano 1 para matar,\n  1 AP, fuga, Zona de Spawn própria etc.).\n- **Regra especial:** enquanto ele estiver no tabuleiro, **todos os\n  Walkers ganham uma imunidade**, definida pela carta dele que foi\n  comprada: imunidade a Ações de **Magia**, de **Combate Corpo a\n  Corpo** ou de **Combate à Distância** (uma carta para cada tipo).\n- A carta comprada fica ao lado do tabuleiro como lembrete. Se outra\n  carta do Fūma Kotarō for comprada depois, descarte a anterior (a\n  imunidade muda para a da nova carta) e ele ainda ganha a Ativação\n  extra normal de Necromante. Se ele for eliminado, descarte a carta\n  e a imunidade acaba.\n- Atenção ao alcance: a imunidade vale para **Walkers** (não para\n  Runners, Brutes/Fatties, Abominações ou o próprio Kotarō, segundo a\n  wiki). Efeitos que eliminam todos os Zumbis da Zona não são Ações\n  de ataque de um tipo específico; a fonte não detalha essa interação,\n  então trate como ponto a confirmar no folheto.",
            "---"
          ]
        }
      ]
    }
  },
  {
    "id": "benson-box",
    "name": "Benson Box",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 1,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "chang-e-and-hou-yi-box",
    "name": "Chang' E and Hou Yi Box",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 2,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 2
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "cmon-promo-cards-2016",
    "name": "CMON Promo Cards 2016",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 0,
      "equipment": 1,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "dice-tower-2024-promos",
    "name": "Dice Tower 2024 Promos",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 0,
      "equipment": 2,
      "totalImages": 2
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "erik-the-summoner-box",
    "name": "Erik the Summoner Box",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 1,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "game-night-kit",
    "name": "Game Night Kit",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 1,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "grom-and-thalia-box",
    "name": "Grom and Thalia Box",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 2,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 2
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "homer-box",
    "name": "Homer Box",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 1,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "jennika-box",
    "name": "Jennika Box",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 1,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "liam-box",
    "name": "Liam Box",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 1,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "north-the-halfling-box",
    "name": "North the Halfling Box",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 1,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-adrian-smith",
    "name": "Special Guest Adrian Smith",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-adrian-smith-2",
    "name": "Special Guest Adrian Smith 2",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 3,
      "equipment": 0,
      "totalImages": 3
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-carl-critchlow",
    "name": "Special Guest Carl Critchlow",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 3,
      "enemies": 1,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-edouard-guiton",
    "name": "Special Guest Edouard Guiton",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-gipi",
    "name": "Special Guest Gipi",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-john-howe",
    "name": "Special Guest John Howe",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 2,
      "totalImages": 6
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-jovem-nerd",
    "name": "Special Guest Jovem Nerd",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-karl-kopinski",
    "name": "Special Guest Karl Kopinski",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-marc-simonetti",
    "name": "Special Guest Marc Simonetti",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-naiade",
    "name": "Special Guest Naïade",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-neal-adams",
    "name": "Special Guest Neal Adams",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-paolo-parente",
    "name": "Special Guest Paolo Parente",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-paul-bonner",
    "name": "Special Guest Paul Bonner",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-paul-bonner-2",
    "name": "Special Guest Paul Bonner 2",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 1,
      "equipment": 0,
      "totalImages": 5
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-sean-a-murray",
    "name": "Special Guest Sean A. Murray",
    "aliases": [
      "Special Guest Sean A Murray"
    ],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [
      "grafia duplicada da mesma caixa Special Guest (com e sem ponto)",
      "Entradas duplicadas da fonte fundidas (Sean A Murray / Sean A. Murray)."
    ],
    "counts": {
      "survivors": 3,
      "enemies": 1,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "special-guest-stefan-kopinski",
    "name": "Special Guest Stefan Kopinski",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 4,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 4
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "time-machine-pnp",
    "name": "Time Machine PNP",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 0,
      "enemies": 0,
      "equipment": 1,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "usagi-yojimbo-box",
    "name": "Usagi Yojimbo Box",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 1,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  },
  {
    "id": "willow-box",
    "name": "Willow Box",
    "aliases": [],
    "origin": "só nas imagens do ZBC_DB",
    "category": "special_guest_promo",
    "manualStatus": "fora da lista dos 40 manuais",
    "manualKind": "none",
    "notes": "",
    "alerts": [],
    "counts": {
      "survivors": 1,
      "enemies": 0,
      "equipment": 0,
      "totalImages": 1
    },
    "pdf": null,
    "highlights": [],
    "guide": null
  }
]
