import { memo, useMemo, useState } from 'react'
import {
  STUDIO_MODELS,
  filterStudioModels,
  type StudioCategoryFilter,
} from '../studioCatalog'
import styles from '../DebugStudio.module.css'

export interface StudioModelSidebarProps {
  readonly selectedModelId: string
  readonly onSelectModel: (modelId: string) => void
}

const HERO_COUNT = STUDIO_MODELS.filter((m) => m.kind === 'hero').length
const ENEMY_COUNT = STUDIO_MODELS.length - HERO_COUNT

export const StudioModelSidebar = memo(function StudioModelSidebar({
  selectedModelId,
  onSelectModel,
}: StudioModelSidebarProps) {
  const [categoryFilter, setCategoryFilter] = useState<StudioCategoryFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const filteredModels = useMemo(
    () => filterStudioModels(STUDIO_MODELS, categoryFilter, searchQuery),
    [categoryFilter, searchQuery],
  )

  return (
    <div role="complementary" className={styles.sidebarLeft} aria-label="Catálogo de modelos">
      <div className={styles.sidebarHeader}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Buscar herói ou zumbi..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="Buscar modelo"
        />
        <div className={styles.filterTabs} role="tablist" aria-label="Filtrar categoria">
          <button
            type="button"
            role="tab"
            aria-selected={categoryFilter === 'all'}
            className={`${styles.pillBtn} ${
              categoryFilter === 'all' ? styles.pillBtnActive : ''
            }`}
            onClick={() => setCategoryFilter('all')}
          >
            Todos ({STUDIO_MODELS.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={categoryFilter === 'hero'}
            className={`${styles.pillBtn} ${
              categoryFilter === 'hero' ? styles.pillBtnActive : ''
            }`}
            onClick={() => setCategoryFilter('hero')}
          >
            Heróis ({HERO_COUNT})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={categoryFilter === 'enemy'}
            className={`${styles.pillBtn} ${
              categoryFilter === 'enemy' ? styles.pillBtnActive : ''
            }`}
            onClick={() => setCategoryFilter('enemy')}
          >
            Zumbis ({ENEMY_COUNT})
          </button>
        </div>
      </div>

      <div className={styles.modelList}>
        {filteredModels.map((entry) => {
          const active = entry.id === selectedModelId
          return (
            <button
              key={entry.id}
              type="button"
              className={`${styles.modelItem} ${active ? styles.modelItemActive : ''}`}
              onClick={() => onSelectModel(entry.id)}
            >
              <div className={styles.modelItemMeta}>
                <span className={styles.modelItemName}>{entry.label}</span>
                <span className={styles.modelItemSub}>
                  {entry.subtitle}
                  {entry.manifest.heightMeters ? ` · ${entry.manifest.heightMeters}m` : ''}
                </span>
              </div>
              <span
                className={`${styles.kindTag} ${
                  entry.kind === 'hero' ? styles.kindHero : styles.kindEnemy
                }`}
              >
                {entry.kind === 'hero' ? 'Herói' : 'Zumbi'}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
})
