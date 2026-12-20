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
  GRIMOIRE_RULE_SECTIONS,
  buildGrimoireEnemyEntries,
  buildGrimoireEquipmentEntries,
  buildGrimoireSurvivorEntries,
  buildGrimoireZombieEntries,
  type GrimoireEnemyFilter,
  type GrimoireEquipmentCategory,
} from './grimoireData'
import styles from './GrimoireScreen.module.css'

export interface GrimoireScreenProps {
  readonly onBackHome: () => void
  readonly onOpenLegacy2D?: () => void
}

type GrimoireTab = 'equipment' | 'zombies' | 'survivors' | 'rules'

const PAGE_SIZE = 8
const ENEMY_PAGE_SIZE = 12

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

const CATEGORY_SILHOUETTES: Readonly<Record<EnemyCardCategory, string>> = {
  walkers: silhouetteWalker,
  runners: silhouetteRunner,
  brutes: silhouetteFatty,
  necromancers: silhouetteNecromancer,
  abominations: silhouetteAbomination,
  swarms: silhouetteRunner,
}

export function GrimoireScreen({
  onBackHome,
  onOpenLegacy2D,
}: GrimoireScreenProps) {
  const baseUrl = import.meta.env.BASE_URL ?? '/'
  const equipmentEntries = useMemo(() => buildGrimoireEquipmentEntries(baseUrl), [baseUrl])
  const enemyEntries = useMemo(() => buildGrimoireEnemyEntries(baseUrl), [baseUrl])
  const zombieDeckEntries = useMemo(() => buildGrimoireZombieEntries(baseUrl), [baseUrl])
  const survivorEntries = useMemo(() => buildGrimoireSurvivorEntries(), [])

  const [activeTab, setActiveTab] = useState<GrimoireTab>('equipment')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<GrimoireEquipmentCategory>('all')
  const [enemyFilter, setEnemyFilter] = useState<GrimoireEnemyFilter>('all')
  const [page, setPage] = useState(0)
  const [selectedCode, setSelectedCode] = useState<string>(
    () => equipmentEntries[0]?.code ?? 'E01',
  )
  const [selectedEnemyId, setSelectedEnemyId] = useState<string>(
    () => enemyEntries[0]?.id ?? 'walker',
  )

  const tabs = useMemo<readonly OrnateTabItem<GrimoireTab>[]>(
    () => [
      { id: 'equipment', label: 'Equipamentos', badge: equipmentEntries.length, icon: <Swords size={14} aria-hidden="true" /> },
      { id: 'zombies', label: 'Zumbis', badge: enemyEntries.length, icon: <Skull size={14} aria-hidden="true" /> },
      { id: 'survivors', label: 'Sobreviventes', badge: survivorEntries.length, icon: <Users size={14} aria-hidden="true" /> },
      { id: 'rules', label: 'Guia de Regras', icon: <ScrollText size={14} aria-hidden="true" /> },
    ],
    [equipmentEntries.length, enemyEntries.length, survivorEntries.length],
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

  const totalEnemyPages = Math.max(1, Math.ceil(filteredEnemies.length / ENEMY_PAGE_SIZE))
  const safeEnemyPage = Math.min(page, totalEnemyPages - 1)
  const visibleEnemies = filteredEnemies.slice(
    safeEnemyPage * ENEMY_PAGE_SIZE,
    safeEnemyPage * ENEMY_PAGE_SIZE + ENEMY_PAGE_SIZE,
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
        <section className={styles.survivorDetailGrid} aria-label="Sobreviventes da Vigília">
          {survivorEntries.map(hero => (
            <article key={hero.id} className={styles.survivorCodexCard}>
              <img
                src={hero.portraitUrl}
                alt={hero.name}
                className={styles.survivorCodexPortrait}
              />
              <div>
                <h2 className={screenKitStyles.panelTitle} style={{ marginBottom: 4 }}>
                  {hero.name} · {hero.role}
                </h2>
                <p className={styles.zombieSummary} style={{ margin: '0 0 6px' }}>
                  {hero.summary}
                </p>
                <p className={styles.zombieSub} style={{ margin: 0 }}>
                  Início: <strong style={{ color: '#f3d89d' }}>{hero.startingWeapons}</strong> · Corpo:{' '}
                  <strong style={{ color: '#f3d89d' }}>{hero.bodySpecialization}</strong>
                </p>
                <ul className={styles.skillList}>
                  {hero.skills.map(skill => (
                    <li key={`${hero.id}-${skill.unlockAt}-${skill.name}`}>
                      <strong style={{ textTransform: 'capitalize' }}>{skill.unlockAt}:</strong>{' '}
                      {skill.name}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </section>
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
