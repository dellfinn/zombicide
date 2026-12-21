import { useEffect, useMemo, useState } from "react";
import { screenKitStyles } from "../../ui/screenKit";
import silhouetteWalker from "../../ui/assets/overlays/silhouette-walker.webp";
import { getCachedSurvivorCatalog, loadSurvivorCatalog } from "../catalogLoader";
import { buildGrimoireSurvivorEntries } from "../lightweightData";
import { GrimoireLoadingState } from "../components/GrimoireLoadingState";
import { GrimoirePagination } from "../components/GrimoirePagination";
import { GrimoireSearchBar, type GrimoireFilterOption } from "../components/GrimoireSearchBar";
import type { GrimoireFullSurvivorEntry, GrimoireSurvivorFilter } from "../types";
import styles from "../GrimoireScreen.module.css";

const CATALOG_PAGE_SIZE = 12;
const CORE_BOX_SETS = new Set(["Black Plague", "Green Horde", "White Death"]);

const SURVIVOR_FILTERS: readonly GrimoireFilterOption<GrimoireSurvivorFilter>[] = [
  { id: "all", label: "Todos" },
  { id: "playable", label: "Jogáveis (6)" },
  { id: "black_plague", label: "Black Plague (12)" },
  { id: "with_art", label: "Com Arte" },
  { id: "core_boxes", label: "Caixas Básicas" },
  { id: "special_guests", label: "Special Guests" },
];

export interface SurvivorsTabProps {
  readonly baseUrl: string;
  readonly initialQuery?: string;
  readonly onCountLoaded?: (count: number) => void;
}

export function SurvivorsTab({ baseUrl, initialQuery = "", onCountLoaded }: SurvivorsTabProps) {
  const playableSurvivors = useMemo(() => buildGrimoireSurvivorEntries(), []);
  const hasPlayableOverlay = playableSurvivors.length > 0;

  const cachedEntries = getCachedSurvivorCatalog(baseUrl, hasPlayableOverlay);
  const [loadedEntries, setLoadedEntries] = useState<readonly GrimoireFullSurvivorEntry[] | null>(
    cachedEntries,
  );
  const survivorEntries = cachedEntries ?? loadedEntries;
  const [loadError, setLoadError] = useState<string | null>(null);

  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [survivorFilter, setSurvivorFilter] = useState<GrimoireSurvivorFilter>("all");
  const [page, setPage] = useState(0);
  const [selectedSurvivorId, setSelectedSurvivorId] = useState<string>("clovis");

  if (prevInitialQuery !== initialQuery) {
    setPrevInitialQuery(initialQuery);
    setQuery(initialQuery);
    setSurvivorFilter("all");
    setPage(0);
  }

  const triggerLoad = () => {
    setLoadError(null);
    void loadSurvivorCatalog(baseUrl, playableSurvivors)
      .then((entries) => {
        setLoadedEntries(entries);
        onCountLoaded?.(entries.length);
        return entries;
      })
      .catch((err: unknown) => {
        setLoadError(err instanceof Error ? err.message : "Erro ao carregar sobreviventes.");
      });
  };

  useEffect(() => {
    let active = true;
    const cached = getCachedSurvivorCatalog(baseUrl, hasPlayableOverlay);
    if (cached) {
      onCountLoaded?.(cached.length);
      return () => {
        active = false;
      };
    }

    async function fetchCatalog() {
      try {
        const entries = await loadSurvivorCatalog(baseUrl, playableSurvivors);
        if (!active) return;
        setLoadError(null);
        setLoadedEntries(entries);
        onCountLoaded?.(entries.length);
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "Erro ao carregar sobreviventes.");
      }
    }
    void fetchCatalog();

    return () => {
      active = false;
    };
  }, [baseUrl, hasPlayableOverlay, onCountLoaded, playableSurvivors]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredSurvivors = useMemo(() => {
    if (!survivorEntries) return [];
    return survivorEntries.filter((hero) => {
      if (survivorFilter === "playable" && !hero.isPlayable) return false;
      if (survivorFilter === "black_plague" && !hero.isBlackPlague) return false;
      if (survivorFilter === "with_art" && !hero.hasArt) return false;
      if (survivorFilter === "core_boxes" && !CORE_BOX_SETS.has(hero.set)) return false;
      if (
        survivorFilter === "special_guests" &&
        !hero.set.toLowerCase().includes("special guest")
      ) {
        return false;
      }
      if (!normalizedQuery) return true;
      const allSkills = [
        ...hero.skills.blue,
        ...hero.skills.yellow,
        ...hero.skills.orange,
        ...hero.skills.red,
      ].join(" ");
      return `${hero.name} ${hero.set} ${hero.role} ${hero.bodySpecialization} ${allSkills}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [survivorEntries, survivorFilter, normalizedQuery]);

  const totalSurvivorPages = Math.max(1, Math.ceil(filteredSurvivors.length / CATALOG_PAGE_SIZE));
  const safeSurvivorPage = Math.min(page, totalSurvivorPages - 1);
  const visibleSurvivors = filteredSurvivors.slice(
    safeSurvivorPage * CATALOG_PAGE_SIZE,
    safeSurvivorPage * CATALOG_PAGE_SIZE + CATALOG_PAGE_SIZE,
  );

  const selectedSurvivor =
    filteredSurvivors.find((hero) => hero.id === selectedSurvivorId) ??
    visibleSurvivors[0] ??
    survivorEntries?.[0];

  return (
    <>
      <GrimoireSearchBar
        query={query}
        onQueryChange={(next) => {
          setQuery(next);
          setPage(0);
        }}
        placeholder="Buscar sobrevivente por nome, caixa, skill ou função..."
        filters={SURVIVOR_FILTERS}
        activeFilter={survivorFilter}
        onFilterChange={(next) => {
          setSurvivorFilter(next);
          setPage(0);
        }}
        filterAriaLabel="Filtrar sobreviventes"
      />

      {!survivorEntries ? (
        <GrimoireLoadingState
          label="Convocando Sobreviventes..."
          error={loadError}
          onRetry={triggerLoad}
        />
      ) : (
        <div className={styles.splitLayout}>
          <section
            className={screenKitStyles.panel}
            aria-label="Catálogo completo de sobreviventes"
          >
            <div className={styles.cardGrid}>
              {visibleSurvivors.map((hero) => {
                const isSelected = selectedSurvivor?.id === hero.id;
                const artSrc = hero.imageUrl ?? silhouetteWalker;
                return (
                  <button
                    key={hero.id}
                    type="button"
                    className={`${styles.equipCard} ${isSelected ? styles.equipCardSelected : ""}`}
                    onClick={() => {
                      setSelectedSurvivorId(hero.id);
                    }}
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
                    <span className={styles.equipMiniStats}>Corpo: {hero.bodySpecialization}</span>
                    <span className={styles.equipCategoryTag}>{hero.set}</span>
                  </button>
                );
              })}
            </div>

            <GrimoirePagination
              currentPage={safeSurvivorPage}
              totalPages={totalSurvivorPages}
              totalItems={filteredSurvivors.length}
              itemLabel="sobrevivente(s)"
              onPageChange={setPage}
            />
          </section>

          {selectedSurvivor !== undefined ? (
            <section
              className={`${screenKitStyles.panel} ${styles.detailPanel}`}
              aria-label="Detalhes do sobrevivente selecionado"
            >
              <div className={styles.detailHeader}>
                <h2 className={styles.detailTitle}>{selectedSurvivor.name}</h2>
                <span className={styles.detailSlotBadge}>
                  {selectedSurvivor.set}
                  {selectedSurvivor.isPlayable ? " · Jogável" : ""}
                </span>
              </div>

              <div className={styles.enemyDetailArtWrap}>
                <img
                  src={selectedSurvivor.imageUrl ?? silhouetteWalker}
                  alt={selectedSurvivor.name}
                  className={
                    selectedSurvivor.hasArt ? styles.enemyArtImg : styles.enemySilhouetteImg
                  }
                />
                {!selectedSurvivor.hasArt ? (
                  <span className={styles.enemyNoArtBadge}>Sem arte no acervo</span>
                ) : null}
              </div>

              <div
                className={styles.detailStatsRow}
                style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}
              >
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
                <p style={{ margin: "4px 0 0" }}>{selectedSurvivor.summary}</p>
                {selectedSurvivor.startingWeapons !== null &&
                selectedSurvivor.startingWeapons !== "" ? (
                  <p style={{ margin: "4px 0 0", fontWeight: 700 }}>
                    Início: {selectedSurvivor.startingWeapons}
                  </p>
                ) : null}

                <div className={styles.survivorSkillTiers}>
                  {selectedSurvivor.playableSkills.length > 0 ? (
                    selectedSurvivor.playableSkills.map((s) => (
                      <div
                        key={`${selectedSurvivor.id}-${s.unlockAt}-${s.name}`}
                        className={styles.skillTierRow}
                      >
                        <span
                          className={`${styles.skillTierBadge} ${
                            s.unlockAt === "blue"
                              ? styles.tierBlue
                              : s.unlockAt === "yellow"
                                ? styles.tierYellow
                                : s.unlockAt === "orange"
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
                          <span className={`${styles.skillTierBadge} ${styles.tierBlue}`}>
                            Azul
                          </span>
                          <span>{selectedSurvivor.skills.blue.join(" · ")}</span>
                        </div>
                      ) : null}
                      {selectedSurvivor.skills.yellow.length > 0 ? (
                        <div className={styles.skillTierRow}>
                          <span className={`${styles.skillTierBadge} ${styles.tierYellow}`}>
                            Amarelo
                          </span>
                          <span>{selectedSurvivor.skills.yellow.join(" · ")}</span>
                        </div>
                      ) : null}
                      {selectedSurvivor.skills.orange.length > 0 ? (
                        <div className={styles.skillTierRow}>
                          <span className={`${styles.skillTierBadge} ${styles.tierOrange}`}>
                            Laranja
                          </span>
                          <span>{selectedSurvivor.skills.orange.join(" · ")}</span>
                        </div>
                      ) : null}
                      {selectedSurvivor.skills.red.length > 0 ? (
                        <div className={styles.skillTierRow}>
                          <span className={`${styles.skillTierBadge} ${styles.tierRed}`}>
                            Vermelho
                          </span>
                          <span>{selectedSurvivor.skills.red.join(" · ")}</span>
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              </div>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
