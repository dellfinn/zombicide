import { useMemo, useState } from "react";
import { screenKitStyles } from "../../ui/screenKit";
import { GrimoirePagination } from "../components/GrimoirePagination";
import { GrimoireSearchBar, type GrimoireFilterOption } from "../components/GrimoireSearchBar";
import type { GrimoireEquipmentCategory, GrimoireEquipmentEntry } from "../types";
import styles from "../GrimoireScreen.module.css";

const PAGE_SIZE = 8;

const CATEGORY_FILTERS: readonly GrimoireFilterOption<GrimoireEquipmentCategory>[] = [
  { id: "all", label: "Todos" },
  { id: "melee", label: "Corpo a Corpo" },
  { id: "ranged", label: "Distância" },
  { id: "spell", label: "Magia" },
  { id: "armor", label: "Armadura" },
  { id: "utility", label: "Utilitários" },
];

export interface EquipmentTabProps {
  readonly entries: readonly GrimoireEquipmentEntry[];
}

export function EquipmentTab({ entries }: EquipmentTabProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GrimoireEquipmentCategory>("all");
  const [page, setPage] = useState(0);
  const [selectedCode, setSelectedCode] = useState<string>(() => entries[0]?.code ?? "E01");

  const normalizedQuery = query.trim().toLowerCase();

  const filteredEquipment = useMemo(() => {
    return entries.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!normalizedQuery) return true;
      return `${item.code} ${item.namePt} ${item.nameEn} ${item.categoryLabel} ${item.rulesText}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [entries, category, normalizedQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredEquipment.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleEquipment = filteredEquipment.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE,
  );

  const selectedEquipment =
    filteredEquipment.find((item) => item.code === selectedCode) ??
    visibleEquipment[0] ??
    entries[0];

  return (
    <>
      <GrimoireSearchBar
        query={query}
        onQueryChange={(next) => {
          setQuery(next);
          setPage(0);
        }}
        placeholder="Buscar por código (E01), nome ou efeito..."
        filters={CATEGORY_FILTERS}
        activeFilter={category}
        onFilterChange={(next) => {
          setCategory(next);
          setPage(0);
        }}
        filterAriaLabel="Filtrar por categoria"
      />

      <div className={styles.splitLayout}>
        <section className={screenKitStyles.panel} aria-label="Grade de equipamentos">
          <div className={styles.cardGrid}>
            {visibleEquipment.map((item) => {
              const isSelected = selectedEquipment?.code === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  className={`${styles.equipCard} ${isSelected ? styles.equipCardSelected : ""}`}
                  onClick={() => {
                    setSelectedCode(item.code);
                  }}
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
                    {item.specialTag !== null && item.specialTag !== ""
                      ? item.specialTag
                      : `Alc ${item.range} · ${item.dice}d · ${item.accuracy} · Dano ${item.damage}`}
                  </span>
                  <span className={styles.equipCategoryTag}>{item.categoryLabel}</span>
                </button>
              );
            })}
          </div>

          <GrimoirePagination
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filteredEquipment.length}
            itemLabel="equipamento(s)"
            onPageChange={setPage}
          />
        </section>

        {selectedEquipment !== undefined ? (
          <section
            className={`${screenKitStyles.panel} ${styles.detailPanel}`}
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
              <p style={{ margin: "6px 0 0" }}>{selectedEquipment.rulesText}</p>
              {selectedEquipment.specialTag !== null && selectedEquipment.specialTag !== "" ? (
                <p style={{ margin: "6px 0 0", color: "#6b3e0d", fontWeight: 700 }}>
                  Especial: {selectedEquipment.specialTag}
                </p>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}
