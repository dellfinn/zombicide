import cardNames from '../../cardNames.json'
import aaahhCardArt from '../ui/assets/overlays/aaahh-zombie-art.webp'
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
} from '../../../../../packages/engine/scenarios'
import {
  EQUIPMENT_CARD_CATALOG,
  resolveEquipmentCardArt,
} from '../hud/equipmentCardCatalog'
import { SURVIVOR_CARD_ASSETS } from '../hud/survivorCardAssets'
import { DEFAULT_CHARACTERS } from '../lobby/lobbyRules'

import {
  ENEMY_CARD_CATALOG,
  ENEMY_CATEGORY_LABELS,
  resolveEnemyCardImageUrl,
  withBaseUrl,
  type EnemyCardCategory,
  type EnemyCardStats,
} from './enemyCardCatalog'
import {
  SURVIVOR_CARD_CATALOG,
  formatSurvivorSkillId,
  resolveSurvivorCardImageUrl,
  type SurvivorCatalogSkills,
} from './survivorCardCatalog'
import {
  UNIFIED_BOX_CATEGORY_LABELS,
  UNIFIED_CATALOG_SUMMARY,
  UNIFIED_EXPANSION_CATALOG,
  UNIFIED_MANUAL_KIND_LABELS,
  type UnifiedBoxCategory,
  type UnifiedExpansionEntry,
} from './unifiedExpansionCatalog'

export type GrimoireEquipmentCategory =
  | 'all'
  | 'melee'
  | 'ranged'
  | 'spell'
  | 'armor'
  | 'utility'

export type GrimoireEnemyFilter =
  | 'all'
  | 'black_plague'
  | EnemyCardCategory
  | 'spawn_deck'

export type GrimoireSurvivorFilter =
  | 'all'
  | 'playable'
  | 'black_plague'
  | 'with_art'
  | 'core_boxes'
  | 'special_guests'

export type GrimoireExpansionFilter =
  | 'all'
  | 'has_pdf'
  | 'has_guide'
  | UnifiedBoxCategory

export interface GrimoireEquipmentEntry {
  readonly code: string
  readonly namePt: string
  readonly nameEn: string
  readonly imageUrl: string
  readonly category: Exclude<GrimoireEquipmentCategory, 'all'>
  readonly categoryLabel: string
  readonly range: string
  readonly dice: string
  readonly accuracy: string
  readonly damage: string
  readonly specialTag: string | null
  readonly slotLabel: string
  readonly rulesText: string
}

export interface GrimoireEnemyEntry {
  readonly id: string
  readonly slug: string
  readonly namePt: string
  readonly nameEn: string
  readonly category: EnemyCardCategory
  readonly categoryLabel: string
  readonly sets: readonly string[]
  readonly isBlackPlague: boolean
  readonly stats: EnemyCardStats
  readonly rulesPt: string
  readonly rulesEn: string
  readonly imageUrl: string | null
  readonly hasArt: boolean
}

export interface GrimoireZombieCardEntry {
  readonly code: string
  readonly namePt: string
  readonly nameEn: string
  readonly kindLabel: string
  readonly summary: string
  readonly imageUrl: string
}

export interface GrimoireSurvivorEntry {
  readonly id: string
  readonly name: string
  readonly role: string
  readonly summary: string
  readonly portraitUrl: string
  readonly idCardUrl: string
  readonly bodySpecialization: string
  readonly startingWeapons: string
  readonly skills: readonly { readonly unlockAt: string; readonly name: string; readonly description: string }[]
}

export interface GrimoireFullSurvivorEntry {
  readonly id: string
  readonly slug: string
  readonly name: string
  readonly set: string
  readonly role: string
  readonly summary: string
  readonly bodySpecialization: string
  readonly startingWeapons: string | null
  readonly isPlayable: boolean
  readonly isBlackPlague: boolean
  readonly isBlackPlagueCore: boolean
  readonly isBlackPlagueUltimate: boolean
  readonly imageUrl: string | null
  readonly hasArt: boolean
  readonly skills: SurvivorCatalogSkills
  readonly playableSkills: readonly { readonly unlockAt: string; readonly name: string; readonly description: string }[]
}

export interface GrimoireRuleSection {
  readonly id: string
  readonly title: string
  readonly bullets: readonly string[]
}

function mapCatalogCategory(
  rawCategory: string,
  namePt: string,
): Exclude<GrimoireEquipmentCategory, 'all'> {
  const lower = namePt.toLowerCase()
  if (rawCategory === 'armor' || rawCategory === 'shields' || lower.includes('armadura') || lower.includes('escudo') || lower.includes('cota')) {
    return 'armor'
  }
  if (rawCategory === 'spells' || rawCategory === 'enchantments' || lower.includes('bola de fogo') || lower.includes('relâmpago') || lower.includes('mana') || lower.includes('cura') || lower.includes('invisibilidade') || lower.includes('repulsão') || lower.includes('velocidade') || lower.includes('rajada') || lower.includes('inferno')) {
    return 'spell'
  }
  if (rawCategory === 'ranged' || rawCategory === 'mixed' || lower.includes('arco') || lower.includes('besta')) {
    return 'ranged'
  }
  if (rawCategory === 'items' || lower.includes('tocha') || lower.includes('água') || lower.includes('maçã') || lower.includes('carne') || lower.includes('bile') || lower.includes('flecha') || lower.includes('virote') || lower.includes('aaahh')) {
    return 'utility'
  }
  return 'melee'
}

const CATEGORY_LABELS: Readonly<Record<Exclude<GrimoireEquipmentCategory, 'all'>, string>> = {
  melee: 'Corpo a Corpo',
  ranged: 'Distância',
  spell: 'Magia',
  armor: 'Armadura',
  utility: 'Utilitário',
}

function findMatchingItemDef(namePt: string, nameEn: string) {
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
  const pt = norm(namePt)
  const en = norm(nameEn)
  return Object.values(DEFAULT_ITEM_DEFINITIONS).find(
    def => norm(def.name) === pt || norm(def.id).replace(/-/g, ' ') === en || norm(def.id).replace(/-/g, ' ') === pt,
  )
}

export function buildGrimoireEquipmentEntries(baseUrl = '/'): readonly GrimoireEquipmentEntry[] {
  const rawEntries = Object.entries(cardNames as unknown as Record<string, readonly string[]>)
    .filter(([code]) => code.startsWith('E'))
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))

  const grouped = new Map<string, { codes: string[]; namePt: string; nameEn: string }>()
  for (const [code, pair] of rawEntries) {
    const namePt = pair[0] ?? code
    const nameEn = pair[1] ?? namePt
    const key = namePt.toLowerCase()
    const existing = grouped.get(key)
    if (existing) {
      existing.codes.push(code)
    } else {
      grouped.set(key, { codes: [code], namePt, nameEn })
    }
  }

  const entries = [...grouped.values()].map(({ codes, namePt, nameEn }) => {
    const isTrap = namePt.toLowerCase().includes('aaahh')
    const art = resolveEquipmentCardArt({ name: nameEn || namePt }, baseUrl)
    const def = findMatchingItemDef(namePt, nameEn)
    const meta = (def?.metadata ?? {}) as Record<string, unknown>
    const category = mapCatalogCategory(art.entry.category, namePt)
    const isWeaponOrSpell = !isTrap && (category === 'melee' || category === 'ranged' || category === 'spell')

    let range = isWeaponOrSpell ? (category === 'ranged' ? '1-2' : '0') : '—'
    let dice = isWeaponOrSpell ? '1' : '—'
    let accuracy = isWeaponOrSpell ? '4+' : '—'
    let damage = isWeaponOrSpell ? '1' : '—'
    let specialTag: string | null = null

    if (typeof meta.rangeMin === 'number' && typeof meta.rangeMax === 'number') {
      range = meta.rangeMin === meta.rangeMax ? `${meta.rangeMin}` : `${meta.rangeMin}-${meta.rangeMax}`
    }
    if (typeof meta.dice === 'number') dice = String(meta.dice)
    if (typeof meta.accuracy === 'number') accuracy = `${meta.accuracy}+`
    if (typeof meta.damage === 'number') damage = String(meta.damage)

    const armorRoll = meta.armorRoll ?? meta.armorValue ?? meta.armor ?? meta.saveThreshold
    if (typeof armorRoll === 'number' || typeof armorRoll === 'string') {
      specialTag = `Defesa ${armorRoll}+`
    } else if (meta.illuminates) {
      specialTag = 'Ilumina Zona'
    } else if (typeof meta.heal === 'number') {
      specialTag = `Cura +${meta.heal} Vida`
    } else if (meta.ammoReroll) {
      specialTag = 'Rerrola Munição'
    } else if (isTrap) {
      specialTag = 'Armadilha · Surge 1 Caminhante'
    }

    const slotLabel =
      isTrap
        ? 'Evento de Busca'
        : category === 'armor'
          ? 'Corpo / Escudo'
          : category === 'utility'
            ? 'Mochila / Mão'
            : 'Mão (1 Slot)'

    const metaDesc = typeof meta.description === 'string' ? meta.description : null
    const rulesText =
      metaDesc ??
      (isTrap
        ? 'Ao revelar esta carta durante uma busca, coloque imediatamente 1 Caminhante na zona do sobrevivente.'
        : category === 'armor'
          ? 'Permite rolagem de armadura para absorver ferimentos recebidos em combate.'
          : category === 'utility'
            ? 'Item utilitário ou consumível obtido durante buscas em zonas internas.'
            : `Equipamento de ${CATEGORY_LABELS[category].toLowerCase()} disponível no baralho da vigília (${codes.length}x no baralho).`)

    const codeLabel =
      codes.length > 1 ? `${codes[0]}–${codes[codes.length - 1]} · ${codes.length}x` : codes[0]

    return {
      code: codeLabel,
      namePt,
      nameEn,
      imageUrl: isTrap ? aaahhCardArt : art.src,
      category,
      categoryLabel: CATEGORY_LABELS[category],
      range,
      dice,
      accuracy,
      damage,
      specialTag,
      slotLabel,
      rulesText,
    }
  })

  const rank: Record<Exclude<GrimoireEquipmentCategory, 'all'>, number> = {
    melee: 0,
    ranged: 1,
    spell: 2,
    armor: 3,
    utility: 4,
  }
  return entries.sort(
    (a, b) => rank[a.category] - rank[b.category] || a.namePt.localeCompare(b.namePt, 'pt-BR'),
  )
}

export function buildGrimoireEnemyEntries(baseUrl = '/'): readonly GrimoireEnemyEntry[] {
  return ENEMY_CARD_CATALOG.map(entry => {
    const imageUrl = resolveEnemyCardImageUrl(entry, baseUrl)
    return {
      id: entry.id,
      slug: entry.slug,
      namePt: entry.namePt,
      nameEn: entry.nameEn,
      category: entry.category,
      categoryLabel: ENEMY_CATEGORY_LABELS[entry.category],
      sets: entry.sets,
      isBlackPlague: entry.isBlackPlague,
      stats: entry.stats,
      rulesPt: entry.rulesPt,
      rulesEn: entry.rulesEn,
      imageUrl,
      hasArt: imageUrl !== null,
    }
  })
}

export function buildGrimoireZombieEntries(baseUrl = '/'): readonly GrimoireZombieCardEntry[] {
  return Object.entries(cardNames as unknown as Record<string, readonly string[]>)
    .filter(([code]) => code.startsWith('Z'))
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([code, pair]) => {
      const namePt = pair[0] ?? code
      const nameEn = pair[1] ?? namePt
      const lower = `${namePt} ${nameEn}`.toLowerCase()
      let kindLabel = 'Horda Padrão'
      let summary = 'Gera reforços conforme o maior nível de perigo (Azul, Amarelo, Laranja ou Vermelho) entre os sobreviventes.'
      let imagePath = '/cards/enemies/walkers/walker.webp'
      if (lower.includes('necromante') || lower.includes('necromancer')) {
        kindLabel = 'Necromante'
        summary = 'Adiciona uma nova zona de entrada de zumbis e tenta escapar do tabuleiro se não for abatido.'
        imagePath = '/cards/enemies/necromancers/standard-necromancer.webp'
      } else if (lower.includes('abomina') || lower.includes('abomination')) {
        kindLabel = 'Abominação'
        summary = 'Criatura de 3 de resistência: só pode ser abatida com dano 3 ou Fogo de Dragão.'
        imagePath = '/cards/enemies/abominations/standard-abomination.webp'
      } else if (lower.includes('corredor') || lower.includes('runner')) {
        kindLabel = 'Ativação Extra'
        summary = 'Todos os zumbis do tipo indicado no tabuleiro recebem uma ativação imediata.'
        imagePath = '/cards/enemies/runners/runner.webp'
      } else if (lower.includes('bruto') || lower.includes('gordo') || lower.includes('fatty') || lower.includes('brute')) {
        kindLabel = 'Ativação Extra'
        summary = 'Todos os zumbis do tipo indicado no tabuleiro recebem uma ativação imediata.'
        imagePath = '/cards/enemies/brutes/brute.webp'
      } else if (lower.includes('dupl') || lower.includes('double')) {
        kindLabel = 'Entrada Dupla'
        summary = 'A próxima zona de entrada recebe duas cartas de zumbis consecutivas.'
        imagePath = '/cards/enemies/walkers/walker.webp'
      } else if (lower.includes('ativa') || lower.includes('extra')) {
        kindLabel = 'Ativação Extra'
        summary = 'Todos os zumbis do tipo indicado no tabuleiro recebem uma ativação imediata.'
        imagePath = '/cards/enemies/walkers/walker.webp'
      }
      return {
        code,
        namePt,
        nameEn,
        kindLabel,
        summary,
        imageUrl: withBaseUrl(imagePath, baseUrl),
      }
    })
}

export function buildGrimoireSurvivorEntries(): readonly GrimoireSurvivorEntry[] {
  const roleMap = new Map(DEFAULT_CHARACTERS.map(c => [c.id, c]))
  return DEFAULT_CHARACTER_CATALOG.map(char => {
    const asset = SURVIVOR_CARD_ASSETS[char.id]
    const meta = roleMap.get(char.id)
    const startingWeapons = char.startingItemIds
      .map(id => DEFAULT_ITEM_DEFINITIONS[id]?.name ?? id)
      .join(', ')
    return {
      id: char.id,
      name: char.name,
      role: meta?.role ?? 'Sobrevivente',
      summary: meta?.summary ?? '',
      portraitUrl: asset?.portraitUrl ?? '',
      idCardUrl: asset?.idCardUrl ?? '',
      bodySpecialization: asset?.bodySpecialization ?? 'Armadura',
      startingWeapons,
      skills: char.skills.map(s => ({
        unlockAt: s.unlockAt,
        name: s.name,
        description: s.description,
      })),
    }
  })
}

export function buildGrimoireFullSurvivorEntries(baseUrl = '/'): readonly GrimoireFullSurvivorEntry[] {
  const playableList = buildGrimoireSurvivorEntries()
  const playableById = new Map(playableList.map(s => [s.id, s]))

  return SURVIVOR_CARD_CATALOG.map(entry => {
    const playable = entry.isBlackPlagueCore ? playableById.get(entry.id) : undefined
    const catalogUrl = resolveSurvivorCardImageUrl(entry, baseUrl)
    const imageUrl = catalogUrl ?? (playable?.portraitUrl || null)
    const rawRole = playable?.role ?? (entry.role ? entry.role.replace(/;/g, ' · ') : 'Sobrevivente')
    const bodySpec = playable?.bodySpecialization ?? (entry.body ? formatSurvivorSkillId(entry.body) : 'Armadura')

    return {
      id: entry.id,
      slug: entry.slug,
      name: entry.name,
      set: entry.set,
      role: rawRole,
      summary: playable?.summary ?? `Sobrevivente da caixa ${entry.set}.`,
      bodySpecialization: bodySpec,
      startingWeapons: playable?.startingWeapons ?? null,
      isPlayable: Boolean(playable),
      isBlackPlague: entry.isBlackPlague,
      isBlackPlagueCore: entry.isBlackPlagueCore,
      isBlackPlagueUltimate: entry.isBlackPlagueUltimate,
      imageUrl,
      hasArt: imageUrl !== null,
      skills: {
        blue: entry.skills.blue.map(formatSurvivorSkillId),
        yellow: entry.skills.yellow.map(formatSurvivorSkillId),
        orange: entry.skills.orange.map(formatSurvivorSkillId),
        red: entry.skills.red.map(formatSurvivorSkillId),
      },
      playableSkills: playable?.skills ?? [],
    }
  })
}

export function buildGrimoireExpansionEntries(): readonly UnifiedExpansionEntry[] {
  return UNIFIED_EXPANSION_CATALOG
}

export const GRIMOIRE_EXPANSION_META = {
  categoryLabels: UNIFIED_BOX_CATEGORY_LABELS,
  manualKindLabels: UNIFIED_MANUAL_KIND_LABELS,
  summary: UNIFIED_CATALOG_SUMMARY,
} as const

export const GRIMOIRE_RULE_SECTIONS: readonly GrimoireRuleSection[] = [
  {
    id: 'phases',
    title: 'Estrutura da Rodada',
    bullets: [
      'Fase dos Jogadores: cada sobrevivente executa 3 Pontos de Ação (PA) na ordem do grupo.',
      'Fase dos Zumbis: zumbis atacam sobreviventes na mesma zona ou avançam 1 zona (Corredores têm 2 ações).',
      'Reforços: novas cartas de zumbi são reveladas em cada zona de entrada conforme o nível de perigo da mesa.',
      'Fim de Rodada: fichas de barulho são removidas e o marcador de Primeiro Jogador avança.',
    ],
  },
  {
    id: 'actions',
    title: 'Ações dos Sobreviventes (1 PA)',
    bullets: [
      'Mover: desloca-se para uma zona adjacente acessível (+1 PA por cada zumbi presente na zona de origem).',
      'Atacar: rola os dados da arma equipada; cada resultado ≥ Acerto elimina inimigos conforme o dano da arma.',
      'Buscar: 1 vez por turno em zona interna sem zumbis, compra uma carta do baralho de equipamentos.',
      'Abrir Porta: requer arma corpo a corpo equipada; revela interiores escuros e pode gerar barulho.',
      'Acender Farol / Interagir: ativa objetivos da missão na zona atual.',
    ],
  },
  {
    id: 'danger',
    title: 'Níveis de Perigo e Progressão',
    bullets: [
      'Azul (0–6 XP): habilidade inicial ativa e reforços leves.',
      'Amarelo (7–18 XP): desbloqueia +1 Ação permanente por turno.',
      'Laranja (19–42 XP): desbloqueia uma habilidade avançada e intensifica a horda.',
      'Vermelho (43+ XP): habilidade suprema desbloqueada e pressão máxima nas zonas de entrada.',
    ],
  },
  {
    id: 'catalog-meta',
    title: 'Acervo Integrado',
    bullets: [
      `${Object.keys(EQUIPMENT_CARD_CATALOG).length} artes de equipamento em alta definição + 71 códigos oficiais (E01–E71).`,
      `${ENEMY_CARD_CATALOG.length} inimigos e zumbis catalogados (${ENEMY_CARD_CATALOG.filter(e => e.imagePath !== null).length} artes) + 54 cartas de invasão (Z01–Z54).`,
      `${SURVIVOR_CARD_CATALOG.length} sobreviventes catalogados (${SURVIVOR_CARD_CATALOG.filter(s => s.imagePath !== null).length} artes em alta definição; 6 jogáveis no tabuleiro 3D atual).`,
      `${UNIFIED_CATALOG_SUMMARY.totalBoxes} caixas e expansões unificadas (${UNIFIED_CATALOG_SUMMARY.uniquePdfFiles} manuais PDF validados + ${UNIFIED_CATALOG_SUMMARY.boxesWithPtBrGuide} guias de regras em PT-BR).`,
    ],
  },
]
