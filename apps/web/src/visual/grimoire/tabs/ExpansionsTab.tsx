import { useEffect, useMemo, useState } from "react";
import { Skull, Users } from "../../icons";
import { screenKitStyles } from "../../ui/screenKit";
import { getCachedExpansionCatalog, loadExpansionCatalog } from "../catalogLoader";
import { GrimoireLoadingState } from "../components/GrimoireLoadingState";
import { GrimoirePagination } from "../components/GrimoirePagination";
import { GrimoireSearchBar, type GrimoireFilterOption } from "../components/GrimoireSearchBar";
import type { GrimoireExpansionBundle, GrimoireExpansionFilter } from "../types";
import styles from "../GrimoireScreen.module.css";

const CATALOG_PAGE_SIZE = 12;

const EXPANSION_FILTERS: readonly GrimoireFilterOption<GrimoireExpansionFilter>[] = [
  { id: "all", label: "Todas" },
  { id: "has_pdf", label: "Com PDF Oficial" },
  { id: "has_guide", label: "Com Guia PT-BR" },
  { id: "base_box", label: "Caixas Básicas" },
  { id: "main_expansion", label: "Expansões" },
  { id: "stretch_goals", label: "Stretch Goals" },
  { id: "enemies_pack", label: "Inimigos" },
  { id: "heroes_crossover", label: "Heróis / Crossovers" },
  { id: "special_guest_promo", label: "Special Guests" },
];

export interface ExpansionsTabProps {
  readonly onJumpToSurvivors: (boxName: string) => void;
  readonly onJumpToEnemies: (boxName: string) => void;
  readonly onCountLoaded?: (count: number) => void;
}

export function ExpansionsTab({
  onJumpToSurvivors,
  onJumpToEnemies,
  onCountLoaded,
}: ExpansionsTabProps) {
  const cachedBundle = getCachedExpansionCatalog();
  const [loadedBundle, setLoadedBundle] = useState<GrimoireExpansionBundle | null>(cachedBundle);
  const bundle = cachedBundle ?? loadedBundle;
  const [loadError, setLoadError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [expansionFilter, setExpansionFilter] = useState<GrimoireExpansionFilter>("all");
  const [page, setPage] = useState(0);
  const [selectedExpansionId, setSelectedExpansionId] = useState<string>("black-plague");

  const triggerLoad = () => {
    setLoadError(null);
    void loadExpansionCatalog()
      .then((loaded) => {
        setLoadedBundle(loaded);
        onCountLoaded?.(loaded.entries.length);
        return loaded;
      })
      .catch((err: unknown) => {
        setLoadError(err instanceof Error ? err.message : "Erro ao carregar expansões.");
      });
  };

  useEffect(() => {
    let active = true;
    const cached = getCachedExpansionCatalog();
    if (cached) {
      onCountLoaded?.(cached.entries.length);
      return () => {
        active = false;
      };
    }

    async function fetchBundle() {
      try {
        const loaded = await loadExpansionCatalog();
        if (!active) return;
        setLoadError(null);
        setLoadedBundle(loaded);
        onCountLoaded?.(loaded.entries.length);
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "Erro ao carregar expansões.");
      }
    }
    void fetchBundle();

    return () => {
      active = false;
    };
  }, [onCountLoaded]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredExpansions = useMemo(() => {
    if (!bundle) return [];
    return bundle.entries.filter((box) => {
      if (expansionFilter === "has_pdf" && box.pdf?.exists !== true) return false;
      if (expansionFilter === "has_guide" && !box.guide) return false;
      if (
        expansionFilter !== "all" &&
        expansionFilter !== "has_pdf" &&
        expansionFilter !== "has_guide" &&
        box.category !== expansionFilter
      ) {
        return false;
      }
      if (!normalizedQuery) return true;
      const guideText = box.guide ? `${box.guide.title} ${box.guide.summary}` : "";
      return `${box.name} ${box.aliases.join(" ")} ${box.manualStatus} ${box.notes} ${box.highlights.join(" ")} ${guideText}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [bundle, expansionFilter, normalizedQuery]);

  const totalExpansionPages = Math.max(1, Math.ceil(filteredExpansions.length / CATALOG_PAGE_SIZE));
  const safeExpansionPage = Math.min(page, totalExpansionPages - 1);
  const visibleExpansions = filteredExpansions.slice(
    safeExpansionPage * CATALOG_PAGE_SIZE,
    safeExpansionPage * CATALOG_PAGE_SIZE + CATALOG_PAGE_SIZE,
  );

  const selectedExpansion =
    filteredExpansions.find((box) => box.id === selectedExpansionId) ??
    visibleExpansions[0] ??
    bundle?.entries[0];

  return (
    <>
      <GrimoireSearchBar
        query={query}
        onQueryChange={(next) => {
          setQuery(next);
          setPage(0);
        }}
        placeholder="Buscar caixa, expansão, manual PDF ou regra especial..."
        filters={EXPANSION_FILTERS}
        activeFilter={expansionFilter}
        onFilterChange={(next) => {
          setExpansionFilter(next);
          setPage(0);
        }}
        filterAriaLabel="Filtrar expansões e manuais"
      />

      {!bundle ? (
        <GrimoireLoadingState
          label="Desenrolando Manuais e Expansões..."
          error={loadError}
          onRetry={triggerLoad}
        />
      ) : (
        <div className={styles.splitLayout}>
          <section
            className={screenKitStyles.panel}
            aria-label="Catálogo unificado de expansões e manuais"
          >
            <div className={styles.expansionGrid}>
              {visibleExpansions.map((box) => {
                const isSelected = selectedExpansion?.id === box.id;
                const badgeClass =
                  box.manualKind === "pdf_digital" || box.manualKind === "base_core"
                    ? styles.manualBadgePdf
                    : box.manualKind === "pdf_scan"
                      ? styles.manualBadgeScan
                      : box.manualKind === "guide_ptbr"
                        ? styles.manualBadgeGuide
                        : styles.manualBadgeMuted;
                return (
                  <button
                    key={box.id}
                    type="button"
                    className={`${styles.expansionCard} ${
                      isSelected ? styles.equipCardSelected : ""
                    }`}
                    onClick={() => {
                      setSelectedExpansionId(box.id);
                    }}
                  >
                    <div className={styles.expansionHeader}>
                      <span className={styles.zombieName}>{box.name}</span>
                      <span className={badgeClass}>
                        {bundle.meta.manualKindLabels[box.manualKind]}
                      </span>
                    </div>
                    <div className={styles.expansionBadges}>
                      <span className={styles.equipCategoryTag}>
                        {bundle.meta.categoryLabels[box.category]}
                      </span>
                      {box.pdf?.pages !== undefined &&
                      box.pdf.pages !== null &&
                      box.pdf.pages > 0 ? (
                        <span className={styles.equipCategoryTag}>{box.pdf.pages} pág.</span>
                      ) : null}
                      {box.guide ? (
                        <span className={styles.equipCategoryTag}>
                          {box.guide.sections.length} seções
                        </span>
                      ) : null}
                    </div>
                    <div className={styles.expansionCountsRow}>
                      <span>
                        Sobrev.: <strong>{box.counts.survivors}</strong>
                      </span>
                      <span>
                        Inimigos: <strong>{box.counts.enemies}</strong>
                      </span>
                      <span>
                        Equip.: <strong>{box.counts.equipment}</strong>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <GrimoirePagination
              currentPage={safeExpansionPage}
              totalPages={totalExpansionPages}
              totalItems={filteredExpansions.length}
              itemLabel="caixa(s)"
              onPageChange={setPage}
            />
          </section>

          {selectedExpansion !== undefined ? (
            <section
              className={`${screenKitStyles.panel} ${styles.detailPanel}`}
              aria-label="Detalhes da expansão ou manual selecionado"
            >
              <div className={styles.detailHeader}>
                <h2 className={styles.detailTitle}>{selectedExpansion.name}</h2>
                <span className={styles.detailSlotBadge}>
                  {bundle.meta.categoryLabels[selectedExpansion.category]} ·{" "}
                  {bundle.meta.manualKindLabels[selectedExpansion.manualKind]}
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
                  <span className={styles.statCellValue}>
                    {selectedExpansion.counts.totalImages}
                  </span>
                </div>
              </div>

              {selectedExpansion.counts.survivors > 0 || selectedExpansion.counts.enemies > 0 ? (
                <div className={styles.quickJumpRow}>
                  {selectedExpansion.counts.survivors > 0 ? (
                    <button
                      type="button"
                      className={screenKitStyles.btnSecondary}
                      onClick={() => {
                        onJumpToSurvivors(selectedExpansion.name);
                      }}
                    >
                      <Users size={13} aria-hidden="true" />
                      Ver sobreviventes ({selectedExpansion.counts.survivors})
                    </button>
                  ) : null}
                  {selectedExpansion.counts.enemies > 0 ? (
                    <button
                      type="button"
                      className={screenKitStyles.btnSecondary}
                      onClick={() => {
                        onJumpToEnemies(selectedExpansion.name);
                      }}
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
                    Manual PDF{" "}
                    {selectedExpansion.pdf.textSelectable === true
                      ? "Digital (Texto Selecionável)"
                      : "Scan (Requer OCR)"}
                  </strong>
                  <span>
                    {selectedExpansion.pdf.pages ?? "?"} páginas ·{" "}
                    {selectedExpansion.pdf.sizeMb ?? "?"} MB ·{" "}
                    {selectedExpansion.pdf.exists ? "Validado no repositório" : "Ausente"}
                  </span>
                  <span className={styles.pdfMetaPath}>{selectedExpansion.pdf.relPath}</span>
                </div>
              ) : null}

              <div className={styles.parchmentBox}>
                <strong>Status do Manual</strong>
                <p style={{ margin: "4px 0 0" }}>{selectedExpansion.manualStatus}</p>
                {selectedExpansion.notes ? (
                  <p style={{ margin: "4px 0 0", fontSize: 12 }}>{selectedExpansion.notes}</p>
                ) : null}
                {selectedExpansion.aliases.length > 0 ? (
                  <p style={{ margin: "6px 0 0", fontSize: 11 }}>
                    <strong>Aliases normalizados:</strong> {selectedExpansion.aliases.join(", ")}
                  </p>
                ) : null}

                {selectedExpansion.highlights.length > 0 ? (
                  <div style={{ marginTop: 10 }}>
                    <h3 className={styles.guideSectionTitle}>Destaques de Regras</h3>
                    {selectedExpansion.highlights.map((h) => (
                      <p key={h} className={styles.guideParagraph}>
                        • {h}
                      </p>
                    ))}
                  </div>
                ) : null}

                {selectedExpansion.guide ? (
                  <div className={styles.guideScrollBox} style={{ marginTop: 10 }}>
                    {selectedExpansion.guide.hasUnconfirmedGaps ? (
                      <div className={styles.gapWarning}>
                        Este guia compila fontes públicas em PT-BR e sinaliza lacunas marcadas como
                        “não confirmado” até conferência do folheto físico.
                      </div>
                    ) : null}
                    {selectedExpansion.guide.sections.map((sec) => (
                      <div key={sec.heading}>
                        <h3 className={styles.guideSectionTitle}>{sec.heading}</h3>
                        {sec.paragraphs.map((p) => (
                          <p
                            key={`${sec.heading}-${p.slice(0, 64)}`}
                            className={styles.guideParagraph}
                          >
                            {p}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
