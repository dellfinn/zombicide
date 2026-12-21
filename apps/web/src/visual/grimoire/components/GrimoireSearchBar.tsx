import { Search } from "../../icons";
import styles from "../GrimoireScreen.module.css";

export interface GrimoireFilterOption<T extends string> {
  readonly id: T;
  readonly label: string;
}

export interface GrimoireSearchBarProps<T extends string> {
  readonly query: string;
  readonly onQueryChange: (next: string) => void;
  readonly placeholder: string;
  readonly filters: readonly GrimoireFilterOption<T>[];
  readonly activeFilter: T;
  readonly onFilterChange: (next: T) => void;
  readonly filterAriaLabel: string;
}

export function GrimoireSearchBar<T extends string>({
  query,
  onQueryChange,
  placeholder,
  filters,
  activeFilter,
  onFilterChange,
  filterAriaLabel,
}: GrimoireSearchBarProps<T>) {
  return (
    <div className={styles.controlsBar}>
      <div className={styles.searchWrap}>
        <Search size={15} className={styles.searchIcon} aria-hidden="true" />
        <input
          type="search"
          className={styles.searchInput}
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
          }}
        />
      </div>

      <fieldset
        className={styles.filterPills}
        aria-label={filterAriaLabel}
        style={{ border: 0, margin: 0, padding: 0 }}
      >
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`${styles.filterPill} ${
              activeFilter === f.id ? styles.filterPillActive : ""
            }`}
            onClick={() => {
              onFilterChange(f.id);
            }}
          >
            {f.label}
          </button>
        ))}
      </fieldset>
    </div>
  );
}
