import { useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ScrollText,
  Search,
  Shield,
  Skull,
  Swords,
  Users,
} from '../icons'
import { OrnateTabs, ScreenBackdrop, screenKitStyles, type OrnateTabItem } from '../ui/screenKit'
import silhouetteAbomination from '../ui/assets/overlays/silhouette-abomination.webp'
import silhouetteFatty from '../ui/assets/overlays/silhouette-fatty.webp'
import silhouetteNecromancer from '../ui/assets/overlays/silhouette-necromancer.webp'
import silhouetteRunner from '../ui/assets/overlays/silhouette-runner.webp'
import silhouetteWalker from '../ui/assets/overlays/silhouette-walker.webp'
import type { EnemyCardCategory } from './enemyCardCatalog'
import {
  GRIMOIRE_EXPANSION_META,
  GRIMOIRE_RULE_SECTIONS,
  buildGrimoireEnemyEntries,
  buildGrimoireEquipmentEntries,
  buildGrimoireExpansionEntries,
  buildGrimoireFullSurvivorEntries,
  buildGrimoireZombieEntries,
  type GrimoireEnemyFilter,
  type GrimoireEquipmentCategory,
  type GrimoireExpansionFilter,
  type GrimoireSurvivorFilter,
} from './grimoireData'
import styles from './GrimoireScreen.module.css'

export interface GrimoireScreenProps {
  readonly onBackHome: () => void
  readonly onOpenLegacy2D?: () => void
}

type GrimoireTab = 'equipment' | 'zombies' | 'survivors' | 'expansions' | 'rules'

const PAGE_SIZE = 8
const CATALOG_PAGE_SIZE = 12

const CATEGORY_FILTERS: readonly { id: GrimoireEquipmentCategory; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'melee', label: 'Corpo a Corpo' },
  { id: 'ranged', label: 'Distância' },
  { id: 'spell', label: 'Magia' },
  { id: 'armor', label: 'Armadura' },
  { id: 'utility', label: 'Utilitários' },
]

const ENEMY_FILTERS: readonly { id: GrimoireEnemyFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'black_plague', label: 'Black Plague' },
  { id: 'walkers', label: 'Lerdos' },
  { id: 'runners', label: 'Corredores' },
  { id: 'brutes', label: 'Brutos' },
  { id: 'necromancers', label: 'Necromantes' },
  { id: 'abominations', label: 'Abominações' },
  { id: 'swarms', label: 'Enxames' },
  { id: 'spawn_deck', label: 'Baralho Z01–Z54' },
]

const SURVIVOR_FILTERS: readonly { id: GrimoireSurvivorFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'playable', label: 'Jogáveis (6)' },
  { id: 'black_plague', label: 'Black Plague (12)' },
  { id: 'with_art', label: 'Com Arte' },
  { id: 'core_boxes', label: 'Caixas Básicas' },
  { id: 'special_guests', label: 'Special Guests' },
]

const EXPANSION_FILTERS: readonly { id: GrimoireExpansionFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'has_pdf', label: 'Com PDF Oficial' },
  { id: 'has_guide', label: 'Com Guia PT-BR' },
  { id: 'base_box', label: 'Caixas Básicas' },
  { id: 'main_expansion', label: 'Expansões' },
  { id: 'stretch_goals', label: 'Stretch Goals' },
  { id: 'enemies_pack', label: 'Inimigos' },
  { id: 'heroes_crossover', label: 'Heróis / Crossovers' },
  { id: 'special_guest_promo', label: 'Special Guests' },
]

const CATEGORY_SILHOUETTES: Readonly<Record<EnemyCardCategory, string>> = {
  walkers: silhouetteWalker,
  runners: silhouetteRunner,
  brutes: silhouetteFatty,
  necromancers: silhouetteNecromancer,
  abominations: silhouetteAbomination,
  swarms: silhouetteRunner,
}

const CORE_BOX_SETS = new Set(['Black Plague', 'Green Horde', 'White Death'])

export function GrimoireScreen({
  onBackHome,
  onOpenLegacy2D,
}: GrimoireScreenProps) {
  const baseUrl = import.meta.env.BASE_URL ?? '/'
  const equipmentEntries = useMemo(() => buildGrimoireEquipmentEntries(baseUrl), [baseUrl])
  const enemyEntries = useMemo(() => buildGrimoireEnemyEntries(baseUrl), [baseUrl])
  const zombieDeckEntries = useMemo(() => buildGrimoireZombieEntries(baseUrl), [baseUrl])
  const survivorEntries = useMemo(() => buildGrimoireFullSurvivorEntries(baseUrl), [baseUrl])
  const expansionEntries = useMemo(() => buildGrimoireExpansionEntries(), [])

  const [activeTab, setActiveTab] = useState<GrimoireTab>('equipment')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<GrimoireEquipmentCategory>('all')
  const [enemyFilter, setEnemyFilter] = useState<GrimoireEnemyFilter>('all')
  const [survivorFilter, setSurvivorFilter] = useState<GrimoireSurvivorFilter>('all')
  const [expansionFilter, setExpansionFilter] = useState<GrimoireExpansionFilter>('all')
  const [page, setPage] = useState(0)
  const [selectedCode, setSelectedCode] = useState<string>(
    () => equipmentEntries[0]?.code ?? 'E01',
  )
  const [selectedEnemyId, setSelectedEnemyId] = useState<string>(
    () => enemyEntries[0]?.id ?? 'walker',
  )
  const [selectedSurvivorId, setSelectedSurvivorId] = useState<string>(
    () => survivorEntries[0]?.id ?? 'clovis',
  )
  const [selectedExpansionId, setSelectedExpansionId] = useState<string>(
    () => expansionEntries[0]?.id ?? 'black-plague',
  )

  const tabs = useMemo<readonly OrnateTabItem<GrimoireTab>[]>(
    () => [
      { id: 'equipment', label: 'Equipamentos', badge: equipmentEntries.length, icon: <Swords size={14} aria-hidden="true" /> },
      { id: 'zombies', label: 'Zumbis', badge: enemyEntries.length, icon: <Skull size={14} aria-hidden="true" /> },
      { id: 'survivors', label: 'Sobreviventes', badge: survivorEntries.length, icon: <Users size={14} aria-hidden="true" /> },
      { id: 'expansions', label: 'Expansões e Manuais', badge: expansionEntries.length, icon: <ScrollText size={14} aria-hidden="true" /> },
      { id: 'rules', label: 'Guia de Regras', icon: <Shield size={14} aria-hidden="true" /> },
    ],
    [equipmentEntries.length, enemyEntries.length, survivorEntries.length, expansionEntries.length],
  )

  const normalizedQuery = query.trim().toLowerCase()

  const filteredEquipment = useMemo(() => {
    return equipmentEntries.filter(item => {
      if (category !== 'all' && item.category !== category) return false
      if (!normalizedQuery) return true
      return `${item.code} ${item.namePt} ${item.nameEn} ${item.categoryLabel} ${item.rulesText}`
        .toLowerCase()
        .includes(normalizedQuery)
    })
  }, [equipmentEntries, category, normalizedQuery])

  const totalPages = Math.max(1, Math.ceil(filteredEquipment.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visibleEquipment = filteredEquipment.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE,
  )

  const selectedEquipment =
    filteredEquipment.find(item => item.code === selectedCode) ??
    visibleEquipment[0] ??
    equipmentEntries[0]

  const filteredEnemies = useMemo(() => {
    if (enemyFilter === 'spawn_deck') return []
    return enemyEntries.filter(enemy => {
      if (enemyFilter === 'black_plague' && !enemy.isBlackPlague) return false
      if (enemyFilter !== 'all' && enemyFilter !== 'black_plague' && enemy.category !== enemyFilter) {
        return false
      }
      if (!normalizedQuery) return true
      return `${enemy.namePt} ${enemy.nameEn} ${enemy.categoryLabel} ${enemy.sets.join(' ')} ${enemy.rulesPt} ${enemy.rulesEn}`
        .toLowerCase()
        .includes(normalizedQuery)
    })
  }, [enemyEntries, enemyFilter, normalizedQuery])

  const totalEnemyPages = Math.max(1, Math.ceil(filteredEnemies.length / CATALOG_PAGE_SIZE))
  const safeEnemyPage = Math.min(page, totalEnemyPages - 1)
  const visibleEnemies = filteredEnemies.slice(
    safeEnemyPage * CATALOG_PAGE_SIZE,
    safeEnemyPage * CATALOG_PAGE_SIZE + CATALOG_PAGE_SIZE,
  )

  const selectedEnemy =
    filteredEnemies.find(enemy => enemy.id === selectedEnemyId) ??
    visibleEnemies[0] ??
    enemyEntries[0]

  const filteredZombieDeck = useMemo(() => {
    if (!normalizedQuery) return zombieDeckEntries
    return zombieDeckEntries.filter(z =>
      `${z.code} ${z.namePt} ${z.nameEn} ${z.kindLabel}`.toLowerCase().includes(normalizedQuery),
    )
  }, [zombieDeckEntries, normalizedQuery])

  const filteredSurvivors = useMemo(() => {
    return survivorEntries.filter(hero => {
      if (survivorFilter === 'playable' && !hero.isPlayable) return false
      if (survivorFilter === 'black_plague' && !hero.isBlackPlague) return false
      if (survivorFilter === 'with_art' && !hero.hasArt) return false
      if (survivorFilter === 'core_boxes' && !CORE_BOX_SETS.has(hero.set)) return false
      if (survivorFilter === 'special_guests' && !hero.set.toLowerCase().includes('special guest')) return false
      if (!normalizedQuery) return true
      const allSkills = [
        ...hero.skills.blue,
        ...hero.skills.yellow,
        ...hero.skills.orange,
        ...hero.skills.red,
      ].join(' ')
      return `${hero.name} ${hero.set} ${hero.role} ${hero.bodySpecialization} ${allSkills}`
        .toLowerCase()
        .includes(normalizedQuery)
    })
  }, [survivorEntries, survivorFilter, normalizedQuery])

  const totalSurvivorPages = Math.max(1, Math.ceil(filteredSurvivors.length / CATALOG_PAGE_SIZE))
  const safeSurvivorPage = Math.min(page, totalSurvivorPages - 1)
  const visibleSurvivors = filteredSurvivors.slice(
    safeSurvivorPage * CATALOG_PAGE_SIZE,
    safeSurvivorPage * CATALOG_PAGE_SIZE + CATALOG_PAGE_SIZE,
  )

  const selectedSurvivor =
    filteredSurvivors.find(hero => hero.id === selectedSurvivorId) ??
    visibleSurvivors[0] ??
    survivorEntries[0]

  const filteredExpansions = useMemo(() => {
    return expansionEntries.filter(box => {
      if (expansionFilter === 'has_pdf' && !box.pdf?.exists) return false
      if (expansionFilter === 'has_guide' && !box.guide) return false
      if (
        expansionFilter !== 'all' &&
        expansionFilter !== 'has_pdf' &&
        expansionFilter !== 'has_guide' &&
        box.category !== expansionFilter
      ) {
        return false
      }
      if (!normalizedQuery) return true
      const guideText = box.guide ? `${box.guide.title} ${box.guide.summary}` : ''
      return `${box.name} ${box.aliases.join(' ')} ${box.manualStatus} ${box.notes} ${box.highlights.join(' ')} ${guideText}`
        .toLowerCase()
        .includes(normalizedQuery)
    })
  }, [expansionEntries, expansionFilter, normalizedQuery])

  const totalExpansionPages = Math.max(1, Math.ceil(filteredExpansions.length / CATALOG_PAGE_SIZE))
  const safeExpansionPage = Math.min(page, totalExpansionPages - 1)
  const visibleExpansions = filteredExpansions.slice(
    safeExpansionPage * CATALOG_PAGE_SIZE,
    safeExpansionPage * CATALOG_PAGE_SIZE + CATALOG_PAGE_SIZE,
  )

  const selectedExpansion =
    filteredExpansions.find(box => box.id === selectedExpansionId) ??
    visibleExpansions[0] ??
    expansionEntries[0]

  function jumpToBoxSurvivors(boxName: string) {
    setActiveTab('survivors')
    setSurvivorFilter('all')
    setQuery(boxName)
    setPage(0)
  }

  function jumpToBoxEnemies(boxName: string) {
    setActiveTab('zombies')
    setEnemyFilter('all')
    setQuery(boxName)
    setPage(0)
  }

  return (
    <ScreenBackdrop
      title="Grimório e Acervo"
      eyebrow="Vigília de Cinzas — Compêndio"
      backLabel="Home"
      onBack={onBackHome}
      headerRight={
        onOpenLegacy2D ? (
          <button
            type="button"
            className={screenKitStyles.btnSecondary}
            onClick={onOpenLegacy2D}
          >
            <Shield size={14} aria-hidden="true" />
            Scanner 2D Legado
          </button>
        ) : null
      }
    >
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <OrnateTabs
          tabs={tabs}
          activeId={activeTab}
          onChange={next => {
            setActiveTab(next)
            setPage(0)
          }}
          ariaLabel="Seções do Grimório"
        />
      </div>

      {activeTab === 'equipment' ? (
        <>
          <div className={styles.controlsBar}>
            <div className={styles.searchWrap}>
              <Search size={15} className={styles.searchIcon} aria-hidden="true" />
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Buscar por código (E01), nome ou efeito..."
                value={query}
                onChange={e => {
                  setQuery(e.target.value)
                  setPage(0)
                }}
              />
            </div>

            <div className={styles.filterPills} role="group" aria-label="Filtrar por categoria">
              {CATEGORY_FILTERS.map(f => (
                <button
                  key={f.id}
                  type="button"
                  className={`${styles.filterPill} ${
                    category === f.id ? styles.filterPillActive : ''
                  }`}
                  onClick={() => {
                    setCategory(f.id)
                    setPage(0)
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.splitLayout}>
            <section className={screenKitStyles.panel} aria-label="Grade de equipamentos">
              <div className={styles.cardGrid}>
                {visibleEquipment.map(item => {
                  const isSelected = selectedEquipment?.code === item.code
                  return (
                    <button
                      key={item.code}
                      type="button"
                      className={`${styles.equipCard} ${
                        isSelected ? styles.equipCardSelected : ''
                      }`}
                      onClick={() => setSelectedCode(item.code)}
                    >
                      <div className={styles.equipArtFrame}>
                        <img
                          src={item.imageUrl}
                          alt={item.namePt}
                          className={styles.equipArtImg}
                          loading="lazy"
                        />
                      </div>
                      <span className={styles.equipTitle}>
                        {item.namePt} ({item.code})
                      </span>
                      <span className={styles.equipMiniStats}>
                        {item.specialTag
                          ? item.specialTag
                          : `Alc ${item.range} · ${item.dice}d · ${item.accuracy} · Dano ${item.damage}`}
                      </span>
                      <span className={styles.equipCategoryTag}>{item.categoryLabel}</span>
                    </button>
                  )
                })}
              </div>

              <div className={styles.pagination}>
                <button
                  type="button"
                  className={screenKitStyles.btnSecondary}
                  disabled={safePage <= 0}
                  onClick={() => setPage(p => Math.max(0, p - 1))}
                  aria-label="Página anterior"
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
                <span>
                  Página {safePage + 1} de {totalPages} · {filteredEquipment.length} equipamento(s)
                </span>
                <button
                  type="button"
                  className={screenKitStyles.btnSecondary}
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                  aria-label="Próxima página"
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </div>
            </section>

            {selectedEquipment ? (
              <div
                className={`${screenKitStyles.panel} ${styles.detailPanel}`}
                role="region"
                aria-label="Detalhes do equipamento selecionado"
              >
                <div className={styles.detailHeader}>
                  <h2 className={styles.detailTitle}>
                    {selectedEquipment.namePt} · {selectedEquipment.code}
                  </h2>
                  <span className={styles.detailSlotBadge}>
                    {selectedEquipment.slotLabel} · {selectedEquipment.categoryLabel}
                  </span>
                </div>

                <div className={styles.detailArtWrap}>
                  <img
                    src={selectedEquipment.imageUrl}
                    alt={selectedEquipment.namePt}
                    className={styles.equipArtImg}
                  />
                </div>

                <div className={styles.detailStatsRow}>
                  <div className={styles.statCell}>
                    <span className={styles.statCellLabel}>Alcance</span>
                    <span className={styles.statCellValue}>{selectedEquipment.range}</span>
                  </div>
                  <div className={styles.statCell}>
                    <span className={styles.statCellLabel}>Dados</span>
                    <span className={styles.statCellValue}>{selectedEquipment.dice}</span>
                  </div>
                  <div className={styles.statCell}>
                    <span className={styles.statCellLabel}>Acerto</span>
                    <span className={styles.statCellValue}>{selectedEquipment.accuracy}</span>
                  </div>
                  <div className={styles.statCell}>
                    <span className={styles.statCellLabel}>Dano</span>
                    <span className={styles.statCellValue}>{selectedEquipment.damage}</span>
                  </div>
                </div>

                <div className={styles.parchmentBox}>
                  <strong>{selectedEquipment.nameEn}</strong>
                  <p style={{ margin: '6px 0 0' }}>{selectedEquipment.rulesText}</p>
                  {selectedEquipment.specialTag ? (
                    <p style={{ margin: '6px 0 0', color: '#6b3e0d', fontWeight: 700 }}>
                      Especial: {selectedEquipment.specialTag}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      {activeTab === 'zombies' ? (
        <>
          <div className={styles.controlsBar}>
            <div className={styles.searchWrap}>
              <Search size={15} className={styles.searchIcon} aria-hidden="true" />
              <input
                type="search"
                className={styles.searchInput}
                placeholder={
                  enemyFilter === 'spawn_deck'
                    ? 'Buscar carta do baralho (Z01, Necromante, Abominação)...'
                    : 'Buscar zumbi por nome, expansão ou regra...'
                }
                value={query}
                onChange={e => {
                  setQuery(e.target.value)
                  setPage(0)
                }}
              />
            </div>

            <div className={styles.filterPills} role="group" aria-label="Filtrar zumbis por categoria">
              {ENEMY_FILTERS.map(f => (
                <button
                  key={f.id}
                  type="button"
                  className={`${styles.filterPill} ${
                    enemyFilter === f.id ? styles.filterPillActive : ''
                  }`}
                  onClick={() => {
                    setEnemyFilter(f.id)
                    setPage(0)
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {enemyFilter === 'spawn_deck' ? (
            <section className={screenKitStyles.panel} aria-label="Cartas do Baralho de Zumbis">
              <div className={styles.controlsBar} style={{ marginBottom: 12 }}>
                <span className={screenKitStyles.panelTitle}>Baralho de Invasão (Black Plague)</span>
                <span className={screenKitStyles.panelMeta}>
                  {filteredZombieDeck.length} de {zombieDeckEntries.length} cartas
                </span>
              </div>

              <div className={styles.zombieGrid}>
                {filteredZombieDeck.map(card => (
                  <article key={card.code} className={styles.zombieCard}>
                    <div className={styles.zombieHeader}>
                      <span className={styles.zombieCode}>{card.code}</span>
                      <span className={styles.zombieKind}>{card.kindLabel}</span>
                    </div>
                    <div className={styles.zombieCardBody}>
                      <img
                        src={card.imageUrl}
                        alt={card.namePt}
                        className={styles.zombieCardThumb}
                        loading="lazy"
                      />
                      <div>
                        <div className={styles.zombieName}>{card.namePt}</div>
                        <div className={styles.zombieSub}>{card.nameEn}</div>
                        <p className={styles.zombieSummary} style={{ margin: '4px 0 0' }}>
                          {card.summary}
                        </p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : (
            <div className={styles.splitLayout}>
              <section className={screenKitStyles.panel} aria-label="Bestiário de zumbis e inimigos">
                <div className={styles.cardGrid}>
                  {visibleEnemies.map(enemy => {
                    const isSelected = selectedEnemy?.id === enemy.id
                    const artSrc = enemy.imageUrl ?? CATEGORY_SILHOUETTES[enemy.category]
                    return (
                      <button
                        key={enemy.id}
                        type="button"
                        className={`${styles.equipCard} ${
                          isSelected ? styles.equipCardSelected : ''
                        }`}
                        onClick={() => setSelectedEnemyId(enemy.id)}
                      >
                        <div className={styles.enemyArtFrame}>
                          {enemy.isBlackPlague ? (
                            <span className={styles.enemyBpBadge}>Base</span>
                          ) : null}
                          <img
                            src={artSrc}
                            alt={enemy.namePt}
                            className={enemy.hasArt ? styles.enemyArtImg : styles.enemySilhouetteImg}
                            loading="lazy"
                          />
                          {!enemy.hasArt ? (
                            <span className={styles.enemyNoArtBadge}>Sem arte</span>
                          ) : null}
                        </div>
                        <span className={styles.equipTitle}>{enemy.namePt}</span>
                        <span className={styles.equipMiniStats}>
                          Ações {enemy.stats.actions} · Dano {enemy.stats.damage} · Letal {enemy.stats.lethal} · {enemy.stats.ap} XP
                        </span>
                        <span className={styles.equipCategoryTag}>{enemy.categoryLabel}</span>
                      </button>
                    )
                  })}
                </div>

                <div className={styles.pagination}>
                  <button
                    type="button"
                    className={screenKitStyles.btnSecondary}
                    disabled={safeEnemyPage <= 0}
                    onClick={() => setPage(p => Math.max(0, p - 1))}
                    aria-label="Página anterior"
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                  </button>
                  <span>
                    Página {safeEnemyPage + 1} de {totalEnemyPages} · {filteredEnemies.length} inimigo(s)
                  </span>
                  <button
                    type="button"
                    className={screenKitStyles.btnSecondary}
                    disabled={safeEnemyPage >= totalEnemyPages - 1}
                    onClick={() => setPage(p => Math.min(totalEnemyPages - 1, p + 1))}
                    aria-label="Próxima página"
                  >
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </section>

              {selectedEnemy ? (
                <div
                  className={`${screenKitStyles.panel} ${styles.detailPanel}`}
                  role="region"
                  aria-label="Detalhes do inimigo selecionado"
                >
                  <div className={styles.detailHeader}>
                    <h2 className={styles.detailTitle}>{selectedEnemy.namePt}</h2>
                    <span className={styles.detailSlotBadge}>
                      {selectedEnemy.categoryLabel}
                      {selectedEnemy.isBlackPlague ? ' · Black Plague' : ''}
                    </span>
                  </div>

                  <div className={styles.enemyDetailArtWrap}>
                    <img
                      src={selectedEnemy.imageUrl ?? CATEGORY_SILHOUETTES[selectedEnemy.category]}
                      alt={selectedEnemy.namePt}
                      className={selectedEnemy.hasArt ? styles.enemyArtImg : styles.enemySilhouetteImg}
                    />
                    {!selectedEnemy.hasArt ? (
                      <span className={styles.enemyNoArtBadge}>Sem arte no acervo</span>
                    ) : null}
                  </div>

                  <div className={styles.enemyStatsRow}>
                    <div className={styles.statCell}>
                      <span className={styles.statCellLabel}>Ações</span>
                      <span className={styles.statCellValue}>{selectedEnemy.stats.actions}</span>
                    </div>
                    <div className={styles.statCell}>
                      <span className={styles.statCellLabel}>Mov.</span>
                      <span className={styles.statCellValue}>{selectedEnemy.stats.move}</span>
                    </div>
                    <div className={styles.statCell}>
                      <span className={styles.statCellLabel}>Dano</span>
                      <span className={styles.statCellValue}>{selectedEnemy.stats.damage}</span>
                    </div>
                    <div className={styles.statCell}>
                      <span className={styles.statCellLabel}>Letal</span>
                      <span className={styles.statCellValue}>{selectedEnemy.stats.lethal}</span>
                    </div>
                    <div className={styles.statCell}>
                      <span className={styles.statCellLabel}>XP</span>
                      <span className={styles.statCellValue}>{selectedEnemy.stats.ap}</span>
                    </div>
                  </div>

                  <div className={styles.parchmentBox}>
                    <strong>{selectedEnemy.nameEn}</strong>
                    {selectedEnemy.stats.range ? (
                      <p style={{ margin: '4px 0 0', fontWeight: 700 }}>
                        Alcance: {selectedEnemy.stats.range}
                      </p>
                    ) : null}
                    <p style={{ margin: '6px 0 0' }}>
                      {selectedEnemy.rulesPt || selectedEnemy.rulesEn || 'Inimigo da horda.'}
                    </p>
                    {selectedEnemy.sets.length > 0 ? (
                      <div className={styles.enemySetsRow}>
                        {selectedEnemy.sets.map(setName => (
                          <span key={setName} className={styles.enemySetChip}>
                            {setName}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </>
      ) : null}

      {activeTab === 'survivors' ? (
        <>
          <div className={styles.controlsBar}>
            <div className={styles.searchWrap}>
              <Search size={15} className={styles.searchIcon} aria-hidden="true" />
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Buscar sobrevivente por nome, caixa, skill ou função..."
                value={query}
                onChange={e => {
                  setQuery(e.target.value)
                  setPage(0)
                }}
              />
            </div>

            <div className={styles.filterPills} role="group" aria-label="Filtrar sobreviventes">
              {SURVIVOR_FILTERS.map(f => (
                <button
                  key={f.id}
                  type="button"
                  className={`${styles.filterPill} ${
                    survivorFilter === f.id ? styles.filterPillActive : ''
                  }`}
                  onClick={() => {
                    setSurvivorFilter(f.id)
                    setPage(0)
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.splitLayout}>
            <section className={screenKitStyles.panel} aria-label="Catálogo completo de sobreviventes">
              <div className={styles.cardGrid}>
                {visibleSurvivors.map(hero => {
                  const isSelected = selectedSurvivor?.id === hero.id
                  const artSrc = hero.imageUrl ?? silhouetteWalker
                  return (
                    <button
                      key={hero.id}
                      type="button"
                      className={`${styles.equipCard} ${
                        isSelected ? styles.equipCardSelected : ''
                      }`}
                      onClick={() => setSelectedSurvivorId(hero.id)}
                    >
                      <div className={styles.survivorArtFrame}>
                        {hero.isPlayable ? (
                          <span className={styles.survivorPlayableBadge}>Jogável</span>
                        ) : hero.isBlackPlagueUltimate ? (
                          <span className={styles.survivorUltimateBadge}>Ultimate</span>
                        ) : null}
                        <img
                          src={artSrc}
                          alt={hero.name}
                          className={hero.hasArt ? styles.enemyArtImg : styles.enemySilhouetteImg}
                          loading="lazy"
                        />
                        {!hero.hasArt ? (
                          <span className={styles.enemyNoArtBadge}>Sem arte</span>
                        ) : null}
                      </div>
                      <span className={styles.equipTitle}>{hero.name}</span>
                      <span className={styles.equipMiniStats}>
                        Corpo: {hero.bodySpecialization}
                      </span>
                      <span className={styles.equipCategoryTag}>{hero.set}</span>
                    </button>
                  )
                })}
              </div>

              <div className={styles.pagination}>
                <button
                  type="button"
                  className={screenKitStyles.btnSecondary}
                  disabled={safeSurvivorPage <= 0}
                  onClick={() => setPage(p => Math.max(0, p - 1))}
                  aria-label="Página anterior"
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
                <span>
                  Página {safeSurvivorPage + 1} de {totalSurvivorPages} · {filteredSurvivors.length} sobrevivente(s)
                </span>
                <button
                  type="button"
                  className={screenKitStyles.btnSecondary}
                  disabled={safeSurvivorPage >= totalSurvivorPages - 1}
                  onClick={() => setPage(p => Math.min(totalSurvivorPages - 1, p + 1))}
                  aria-label="Próxima página"
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </div>
            </section>

            {selectedSurvivor ? (
              <div
                className={`${screenKitStyles.panel} ${styles.detailPanel}`}
                role="region"
                aria-label="Detalhes do sobrevivente selecionado"
              >
                <div className={styles.detailHeader}>
                  <h2 className={styles.detailTitle}>{selectedSurvivor.name}</h2>
                  <span className={styles.detailSlotBadge}>
                    {selectedSurvivor.set}
                    {selectedSurvivor.isPlayable ? ' · Jogável' : ''}
                  </span>
                </div>

                <div className={styles.enemyDetailArtWrap}>
                  <img
                    src={selectedSurvivor.imageUrl ?? silhouetteWalker}
                    alt={selectedSurvivor.name}
                    className={selectedSurvivor.hasArt ? styles.enemyArtImg : styles.enemySilhouetteImg}
                  />
                  {!selectedSurvivor.hasArt ? (
                    <span className={styles.enemyNoArtBadge}>Sem arte no acervo</span>
                  ) : null}
                </div>

                <div className={styles.detailStatsRow} style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                  <div className={styles.statCell}>
                    <span className={styles.statCellLabel}>Função</span>
                    <span className={styles.statCellValue} style={{ fontSize: 13 }}>
                      {selectedSurvivor.role}
                    </span>
                  </div>
                  <div className={styles.statCell}>
                    <span className={styles.statCellLabel}>Corpo</span>
                    <span className={styles.statCellValue} style={{ fontSize: 13 }}>
                      {selectedSurvivor.bodySpecialization}
                    </span>
                  </div>
                </div>

                <div className={styles.parchmentBox}>
                  <strong>{selectedSurvivor.set}</strong>
                  <p style={{ margin: '4px 0 0' }}>{selectedSurvivor.summary}</p>
                  {selectedSurvivor.startingWeapons ? (
                    <p style={{ margin: '4px 0 0', fontWeight: 700 }}>
                      Início: {selectedSurvivor.startingWeapons}
                    </p>
                  ) : null}

                  <div className={styles.survivorSkillTiers}>
                    {selectedSurvivor.playableSkills.length > 0 ? (
                      selectedSurvivor.playableSkills.map(s => (
                        <div key={`${selectedSurvivor.id}-${s.unlockAt}-${s.name}`} className={styles.skillTierRow}>
                          <span
                            className={`${styles.skillTierBadge} ${
                              s.unlockAt === 'blue'
                                ? styles.tierBlue
                                : s.unlockAt === 'yellow'
                                  ? styles.tierYellow
                                  : s.unlockAt === 'orange'
                                    ? styles.tierOrange
                                    : styles.tierRed
                            }`}
                          >
                            {s.unlockAt}
                          </span>
                          <span>{s.name}</span>
                        </div>
                      ))
                    ) : (
                      <>
                        {selectedSurvivor.skills.blue.length > 0 ? (
                          <div className={styles.skillTierRow}>
                            <span className={`${styles.skillTierBadge} ${styles.tierBlue}`}>Azul</span>
                            <span>{selectedSurvivor.skills.blue.join(' · ')}</span>
                          </div>
                        ) : null}
                        {selectedSurvivor.skills.yellow.length > 0 ? (
                          <div className={styles.skillTierRow}>
                            <span className={`${styles.skillTierBadge} ${styles.tierYellow}`}>Amarelo</span>
                            <span>{selectedSurvivor.skills.yellow.join(' · ')}</span>
                          </div>
                        ) : null}
                        {selectedSurvivor.skills.orange.length > 0 ? (
                          <div className={styles.skillTierRow}>
                            <span className={`${styles.skillTierBadge} ${styles.tierOrange}`}>Laranja</span>
                            <span>{selectedSurvivor.skills.orange.join(' · ')}</span>
                          </div>
                        ) : null}
                        {selectedSurvivor.skills.red.length > 0 ? (
                          <div className={styles.skillTierRow}>
                            <span className={`${styles.skillTierBadge} ${styles.tierRed}`}>Vermelho</span>
                            <span>{selectedSurvivor.skills.red.join(' · ')}</span>
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      {activeTab === 'expansions' ? (
        <>
          <div className={styles.controlsBar}>
            <div className={styles.searchWrap}>
              <Search size={15} className={styles.searchIcon} aria-hidden="true" />
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Buscar caixa, expansão, manual PDF ou regra especial..."
                value={query}
                onChange={e => {
                  setQuery(e.target.value)
                  setPage(0)
                }}
              />
            </div>

            <div className={styles.filterPills} role="group" aria-label="Filtrar expansões e manuais">
              {EXPANSION_FILTERS.map(f => (
                <button
                  key={f.id}
                  type="button"
                  className={`${styles.filterPill} ${
                    expansionFilter === f.id ? styles.filterPillActive : ''
                  }`}
                  onClick={() => {
                    setExpansionFilter(f.id)
                    setPage(0)
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.splitLayout}>
            <section className={screenKitStyles.panel} aria-label="Catálogo unificado de expansões e manuais">
              <div className={styles.expansionGrid}>
                {visibleExpansions.map(box => {
                  const isSelected = selectedExpansion?.id === box.id
                  const badgeClass =
                    box.manualKind === 'pdf_digital' || box.manualKind === 'base_core'
                      ? styles.manualBadgePdf
                      : box.manualKind === 'pdf_scan'
                        ? styles.manualBadgeScan
                        : box.manualKind === 'guide_ptbr'
                          ? styles.manualBadgeGuide
                          : styles.manualBadgeMuted
                  return (
                    <button
                      key={box.id}
                      type="button"
                      className={`${styles.expansionCard} ${
                        isSelected ? styles.equipCardSelected : ''
                      }`}
                      onClick={() => setSelectedExpansionId(box.id)}
                    >
                      <div className={styles.expansionHeader}>
                        <span className={styles.zombieName}>{box.name}</span>
                        <span className={badgeClass}>
                          {GRIMOIRE_EXPANSION_META.manualKindLabels[box.manualKind]}
                        </span>
                      </div>
                      <div className={styles.expansionBadges}>
                        <span className={styles.equipCategoryTag}>
                          {GRIMOIRE_EXPANSION_META.categoryLabels[box.category]}
                        </span>
                        {box.pdf?.pages ? (
                          <span className={styles.equipCategoryTag}>
                            {box.pdf.pages} pág.
                          </span>
                        ) : null}
                        {box.guide ? (
                          <span className={styles.equipCategoryTag}>
                            {box.guide.sections.length} seções
                          </span>
                        ) : null}
                      </div>
                      <div className={styles.expansionCountsRow}>
                        <span>Sobrev.: <strong>{box.counts.survivors}</strong></span>
                        <span>Inimigos: <strong>{box.counts.enemies}</strong></span>
                        <span>Equip.: <strong>{box.counts.equipment}</strong></span>
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className={styles.pagination}>
                <button
                  type="button"
                  className={screenKitStyles.btnSecondary}
                  disabled={safeExpansionPage <= 0}
                  onClick={() => setPage(p => Math.max(0, p - 1))}
                  aria-label="Página anterior"
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
                <span>
                  Página {safeExpansionPage + 1} de {totalExpansionPages} · {filteredExpansions.length} caixa(s)
                </span>
                <button
                  type="button"
                  className={screenKitStyles.btnSecondary}
                  disabled={safeExpansionPage >= totalExpansionPages - 1}
                  onClick={() => setPage(p => Math.min(totalExpansionPages - 1, p + 1))}
                  aria-label="Próxima página"
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </div>
            </section>

            {selectedExpansion ? (
              <div
                className={`${screenKitStyles.panel} ${styles.detailPanel}`}
                role="region"
                aria-label="Detalhes da expansão ou manual selecionado"
              >
                <div className={styles.detailHeader}>
                  <h2 className={styles.detailTitle}>{selectedExpansion.name}</h2>
                  <span className={styles.detailSlotBadge}>
                    {GRIMOIRE_EXPANSION_META.categoryLabels[selectedExpansion.category]} ·{' '}
                    {GRIMOIRE_EXPANSION_META.manualKindLabels[selectedExpansion.manualKind]}
                  </span>
                </div>

                <div className={styles.detailStatsRow}>
                  <div className={styles.statCell}>
                    <span className={styles.statCellLabel}>Sobrev.</span>
                    <span className={styles.statCellValue}>{selectedExpansion.counts.survivors}</span>
                  </div>
                  <div className={styles.statCell}>
                    <span className={styles.statCellLabel}>Inimigos</span>
                    <span className={styles.statCellValue}>{selectedExpansion.counts.enemies}</span>
                  </div>
                  <div className={styles.statCell}>
                    <span className={styles.statCellLabel}>Equip.</span>
                    <span className={styles.statCellValue}>{selectedExpansion.counts.equipment}</span>
                  </div>
                  <div className={styles.statCell}>
                    <span className={styles.statCellLabel}>Imagens</span>
                    <span className={styles.statCellValue}>{selectedExpansion.counts.totalImages}</span>
                  </div>
                </div>

                {selectedExpansion.counts.survivors > 0 || selectedExpansion.counts.enemies > 0 ? (
                  <div className={styles.quickJumpRow}>
                    {selectedExpansion.counts.survivors > 0 ? (
                      <button
                        type="button"
                        className={screenKitStyles.btnSecondary}
                        onClick={() => jumpToBoxSurvivors(selectedExpansion.name)}
                      >
                        <Users size={13} aria-hidden="true" />
                        Ver sobreviventes ({selectedExpansion.counts.survivors})
                      </button>
                    ) : null}
                    {selectedExpansion.counts.enemies > 0 ? (
                      <button
                        type="button"
                        className={screenKitStyles.btnSecondary}
                        onClick={() => jumpToBoxEnemies(selectedExpansion.name)}
                      >
                        <Skull size={13} aria-hidden="true" />
                        Ver inimigos ({selectedExpansion.counts.enemies})
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {selectedExpansion.pdf ? (
                  <div className={styles.pdfMetaBox}>
                    <strong>
                      Manual PDF {selectedExpansion.pdf.textSelectable ? 'Digital (Texto Selecionável)' : 'Scan (Requer OCR)'}
                    </strong>
                    <span>
                      {selectedExpansion.pdf.pages ?? '?'} páginas · {selectedExpansion.pdf.sizeMb ?? '?'} MB ·{' '}
                      {selectedExpansion.pdf.exists ? 'Validado no repositório' : 'Ausente'}
                    </span>
                    <span className={styles.pdfMetaPath}>{selectedExpansion.pdf.relPath}</span>
                  </div>
                ) : null}

                <div className={styles.parchmentBox}>
                  <strong>Status do Manual</strong>
                  <p style={{ margin: '4px 0 0' }}>{selectedExpansion.manualStatus}</p>
                  {selectedExpansion.notes ? (
                    <p style={{ margin: '4px 0 0', fontSize: 12 }}>{selectedExpansion.notes}</p>
                  ) : null}
                  {selectedExpansion.aliases.length > 0 ? (
                    <p style={{ margin: '6px 0 0', fontSize: 11 }}>
                      <strong>Aliases normalizados:</strong> {selectedExpansion.aliases.join(', ')}
                    </p>
                  ) : null}

                  {selectedExpansion.highlights.length > 0 ? (
                    <div style={{ marginTop: 10 }}>
                      <h3 className={styles.guideSectionTitle}>Destaques de Regras</h3>
                      {selectedExpansion.highlights.map(h => (
                        <p key={h} className={styles.guideParagraph}>• {h}</p>
                      ))}
                    </div>
                  ) : null}

                  {selectedExpansion.guide ? (
                    <div className={styles.guideScrollBox} style={{ marginTop: 10 }}>
                      {selectedExpansion.guide.hasUnconfirmedGaps ? (
                        <div className={styles.gapWarning}>
                          Este guia compila fontes públicas em PT-BR e sinaliza lacunas marcadas como “não confirmado” até conferência do folheto físico.
                        </div>
                      ) : null}
                      {selectedExpansion.guide.sections.map(sec => (
                        <div key={sec.heading}>
                          <h3 className={styles.guideSectionTitle}>{sec.heading}</h3>
                          {sec.paragraphs.map((p, idx) => (
                            <p key={`${sec.heading}-${idx}`} className={styles.guideParagraph}>
                              {p}
                            </p>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      {activeTab === 'rules' ? (
        <section className={styles.rulesGrid} aria-label="Guia rápido de regras">
          {GRIMOIRE_RULE_SECTIONS.map(section => (
            <article key={section.id} className={screenKitStyles.panel}>
              <div className={screenKitStyles.panelHeader}>
                <h2 className={screenKitStyles.panelTitle}>{section.title}</h2>
              </div>
              <ul className={styles.ruleList}>
                {section.bullets.map(bullet => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            </article>
          ))}
        </section>
      ) : null}
    </ScreenBackdrop>
  )
}
