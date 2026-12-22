import { memo, useMemo, useState } from "react";
import {
  STUDIO_MODELS,
  filterStudioModels,
  type StudioCategoryFilter,
  type StudioModelEntry,
} from "../studioCatalog";
import styles from "../DebugStudio.module.css";

export interface StudioModelSidebarProps {
  readonly selectedModelId: string;
  readonly onSelectModel: (modelId: string) => void;
}

const HERO_COUNT = STUDIO_MODELS.filter((m) => m.kind === "hero").length;
const ENEMY_COUNT = STUDIO_MODELS.filter((m) => m.kind === "enemy").length;
const ITEM_COUNT = STUDIO_MODELS.filter((m) => m.kind === "item").length;

const KIND_META: Readonly<
  Record<StudioModelEntry["kind"], { readonly label: string; readonly className: string }>
> = {
  hero: { label: "Herói", className: styles.kindHero },
  enemy: { label: "Zumbi", className: styles.kindEnemy },
  item: { label: "Item", className: styles.kindItem },
};

function ModelCategoryTabs({
  categoryFilter,
  onChange,
}: {
  readonly categoryFilter: StudioCategoryFilter;
  readonly onChange: (next: StudioCategoryFilter) => void;
}) {
  const tabs: readonly { readonly id: StudioCategoryFilter; readonly label: string }[] = [
    { id: "all", label: `Todos (${STUDIO_MODELS.length})` },
    { id: "hero", label: `Heróis (${HERO_COUNT})` },
    { id: "enemy", label: `Zumbis (${ENEMY_COUNT})` },
    { id: "item", label: `Itens (${ITEM_COUNT})` },
  ];
  return (
    <div className={styles.filterTabs} role="tablist" aria-label="Filtrar categoria">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={categoryFilter === tab.id}
          className={`${styles.pillBtn} ${categoryFilter === tab.id ? styles.pillBtnActive : ""}`}
          onClick={() => {
            onChange(tab.id);
          }}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

function ModelCatalogItem({
  entry,
  active,
  onSelect,
}: {
  readonly entry: StudioModelEntry;
  readonly active: boolean;
  readonly onSelect: (modelId: string) => void;
}) {
  const heightMeters = entry.manifest.heightMeters;
  const kindMeta = KIND_META[entry.kind];
  return (
    <button
      type="button"
      className={`${styles.modelItem} ${active ? styles.modelItemActive : ""}`}
      onClick={() => {
        onSelect(entry.id);
      }}
    >
      <div className={styles.modelItemMeta}>
        <span className={styles.modelItemName}>{entry.label}</span>
        <span className={styles.modelItemSub}>
          {entry.subtitle}
          {heightMeters !== undefined && heightMeters > 0 ? ` · ${heightMeters}m` : ""}
        </span>
      </div>
      <span className={`${styles.kindTag} ${kindMeta.className}`}>{kindMeta.label}</span>
    </button>
  );
}

export const StudioModelSidebar = memo(function StudioModelSidebar({
  selectedModelId,
  onSelectModel,
}: StudioModelSidebarProps) {
  const [categoryFilter, setCategoryFilter] = useState<StudioCategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const filteredModels = useMemo(
    () => filterStudioModels(STUDIO_MODELS, categoryFilter, searchQuery),
    [categoryFilter, searchQuery],
  );

  return (
    <aside className={styles.sidebarLeft} aria-label="Catálogo de modelos">
      <div className={styles.sidebarHeader}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Buscar herói, zumbi ou item..."
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
          }}
          aria-label="Buscar modelo"
        />
        <ModelCategoryTabs categoryFilter={categoryFilter} onChange={setCategoryFilter} />
      </div>
      <div className={styles.modelList}>
        {filteredModels.map((entry) => (
          <ModelCatalogItem
            key={entry.id}
            entry={entry}
            active={entry.id === selectedModelId}
            onSelect={onSelectModel}
          />
        ))}
      </div>
    </aside>
  );
});
