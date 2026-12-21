import { useEffect, useMemo, useState } from "react";
import { screenKitStyles } from "../../ui/screenKit";
import silhouetteAbomination from "../../ui/assets/overlays/silhouette-abomination.webp";
import silhouetteFatty from "../../ui/assets/overlays/silhouette-fatty.webp";
import silhouetteNecromancer from "../../ui/assets/overlays/silhouette-necromancer.webp";
import silhouetteRunner from "../../ui/assets/overlays/silhouette-runner.webp";
import silhouetteWalker from "../../ui/assets/overlays/silhouette-walker.webp";
import type { EnemyCardCategory } from "../enemyCardCatalog";
import { getCachedEnemyCatalog, loadEnemyCatalog } from "../catalogLoader";
import { buildGrimoireZombieEntries } from "../lightweightData";
import { GrimoireLoadingState } from "../components/GrimoireLoadingState";
import { GrimoirePagination } from "../components/GrimoirePagination";
import { GrimoireSearchBar, type GrimoireFilterOption } from "../components/GrimoireSearchBar";
import type { GrimoireEnemyEntry, GrimoireEnemyFilter } from "../types";
import styles from "../GrimoireScreen.module.css";

const CATALOG_PAGE_SIZE = 12;

const ENEMY_FILTERS: readonly GrimoireFilterOption<GrimoireEnemyFilter>[] = [
  { id: "all", label: "Todos" },
  { id: "black_plague", label: "Black Plague" },
  { id: "walkers", label: "Lerdos" },
  { id: "runners", label: "Corredores" },
  { id: "brutes", label: "Brutos" },
  { id: "necromancers", label: "Necromantes" },
  { id: "abominations", label: "Abominações" },
  { id: "swarms", label: "Enxames" },
  { id: "spawn_deck", label: "Baralho Z01–Z54" },
];

const CATEGORY_SILHOUETTES: Readonly<Record<EnemyCardCategory, string>> = {
  walkers: silhouetteWalker,
  runners: silhouetteRunner,
  brutes: silhouetteFatty,
  necromancers: silhouetteNecromancer,
  abominations: silhouetteAbomination,
  swarms: silhouetteRunner,
};

export interface BestiaryTabProps {
  readonly baseUrl: string;
  readonly initialQuery?: string;
  readonly onCountLoaded?: (count: number) => void;
}

export function BestiaryTab({ baseUrl, initialQuery = "", onCountLoaded }: BestiaryTabProps) {
  const cachedEnemies = getCachedEnemyCatalog(baseUrl);
  const [loadedEnemies, setLoadedEnemies] = useState<readonly GrimoireEnemyEntry[] | null>(
    cachedEnemies,
  );
  const enemyEntries = cachedEnemies ?? loadedEnemies;
  const [loadError, setLoadError] = useState<string | null>(null);

  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [enemyFilter, setEnemyFilter] = useState<GrimoireEnemyFilter>("all");
  const [page, setPage] = useState(0);
  const [selectedEnemyId, setSelectedEnemyId] = useState<string>("walker");

  const zombieDeckEntries = useMemo(() => buildGrimoireZombieEntries(baseUrl), [baseUrl]);

  if (prevInitialQuery !== initialQuery) {
    setPrevInitialQuery(initialQuery);
    setQuery(initialQuery);
    setEnemyFilter("all");
    setPage(0);
  }

  const triggerLoad = () => {
    setLoadError(null);
    void loadEnemyCatalog(baseUrl)
      .then((entries) => {
        setLoadedEnemies(entries);
        onCountLoaded?.(entries.length);
        return entries;
      })
      .catch((err: unknown) => {
        setLoadError(err instanceof Error ? err.message : "Erro ao carregar bestiário.");
      });
  };

  useEffect(() => {
    let active = true;
    const cached = getCachedEnemyCatalog(baseUrl);
    if (cached) {
      onCountLoaded?.(cached.length);
      return () => {
        active = false;
      };
    }

    async function fetchEnemies() {
      try {
        const entries = await loadEnemyCatalog(baseUrl);
        if (!active) return;
        setLoadError(null);
        setLoadedEnemies(entries);
        onCountLoaded?.(entries.length);
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "Erro ao carregar bestiário.");
      }
    }
    void fetchEnemies();

    return () => {
      active = false;
    };
  }, [baseUrl, onCountLoaded]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredEnemies = useMemo(() => {
    if (!enemyEntries || enemyFilter === "spawn_deck") return [];
    return enemyEntries.filter((enemy) => {
      if (enemyFilter === "black_plague" && !enemy.isBlackPlague) return false;
      if (
        enemyFilter !== "all" &&
        enemyFilter !== "black_plague" &&
        enemy.category !== enemyFilter
      ) {
        return false;
      }
      if (!normalizedQuery) return true;
      return `${enemy.namePt} ${enemy.nameEn} ${enemy.categoryLabel} ${enemy.sets.join(" ")} ${enemy.rulesPt} ${enemy.rulesEn}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [enemyEntries, enemyFilter, normalizedQuery]);

  const totalEnemyPages = Math.max(1, Math.ceil(filteredEnemies.length / CATALOG_PAGE_SIZE));
  const safeEnemyPage = Math.min(page, totalEnemyPages - 1);
  const visibleEnemies = filteredEnemies.slice(
    safeEnemyPage * CATALOG_PAGE_SIZE,
    safeEnemyPage * CATALOG_PAGE_SIZE + CATALOG_PAGE_SIZE,
  );

  const selectedEnemy =
    filteredEnemies.find((enemy) => enemy.id === selectedEnemyId) ??
    visibleEnemies[0] ??
    enemyEntries?.[0];

  const filteredZombieDeck = useMemo(() => {
    if (!normalizedQuery) return zombieDeckEntries;
    return zombieDeckEntries.filter((z) =>
      `${z.code} ${z.namePt} ${z.nameEn} ${z.kindLabel}`.toLowerCase().includes(normalizedQuery),
    );
  }, [zombieDeckEntries, normalizedQuery]);

  return (
    <>
      <GrimoireSearchBar
        query={query}
        onQueryChange={(next) => {
          setQuery(next);
          setPage(0);
        }}
        placeholder={
          enemyFilter === "spawn_deck"
            ? "Buscar carta do baralho (Z01, Necromante, Abominação)..."
            : "Buscar zumbi por nome, expansão ou regra..."
        }
        filters={ENEMY_FILTERS}
        activeFilter={enemyFilter}
        onFilterChange={(next) => {
          setEnemyFilter(next);
          setPage(0);
        }}
        filterAriaLabel="Filtrar zumbis por categoria"
      />

      {enemyFilter === "spawn_deck" ? (
        <section className={screenKitStyles.panel} aria-label="Cartas do Baralho de Zumbis">
          <div className={styles.controlsBar} style={{ marginBottom: 12 }}>
            <span className={screenKitStyles.panelTitle}>Baralho de Invasão (Black Plague)</span>
            <span className={screenKitStyles.panelMeta}>
              {filteredZombieDeck.length} de {zombieDeckEntries.length} cartas
            </span>
          </div>

          <div className={styles.zombieGrid}>
            {filteredZombieDeck.map((card) => (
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
                    <p className={styles.zombieSummary} style={{ margin: "4px 0 0" }}>
                      {card.summary}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : !enemyEntries ? (
        <GrimoireLoadingState
          label="Abrindo Bestiário..."
          error={loadError}
          onRetry={triggerLoad}
        />
      ) : (
        <div className={styles.splitLayout}>
          <section className={screenKitStyles.panel} aria-label="Bestiário de zumbis e inimigos">
            <div className={styles.cardGrid}>
              {visibleEnemies.map((enemy) => {
                const isSelected = selectedEnemy?.id === enemy.id;
                const artSrc = enemy.imageUrl ?? CATEGORY_SILHOUETTES[enemy.category];
                return (
                  <button
                    key={enemy.id}
                    type="button"
                    className={`${styles.equipCard} ${isSelected ? styles.equipCardSelected : ""}`}
                    onClick={() => {
                      setSelectedEnemyId(enemy.id);
                    }}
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
                      Ações {enemy.stats.actions} · Dano {enemy.stats.damage} · Letal{" "}
                      {enemy.stats.lethal} · {enemy.stats.ap} XP
                    </span>
                    <span className={styles.equipCategoryTag}>{enemy.categoryLabel}</span>
                  </button>
                );
              })}
            </div>

            <GrimoirePagination
              currentPage={safeEnemyPage}
              totalPages={totalEnemyPages}
              totalItems={filteredEnemies.length}
              itemLabel="inimigo(s)"
              onPageChange={setPage}
            />
          </section>

          {selectedEnemy !== undefined ? (
            <section
              className={`${screenKitStyles.panel} ${styles.detailPanel}`}
              aria-label="Detalhes do inimigo selecionado"
            >
              <div className={styles.detailHeader}>
                <h2 className={styles.detailTitle}>{selectedEnemy.namePt}</h2>
                <span className={styles.detailSlotBadge}>
                  {selectedEnemy.categoryLabel}
                  {selectedEnemy.isBlackPlague ? " · Black Plague" : ""}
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
                  <p style={{ margin: "4px 0 0", fontWeight: 700 }}>
                    Alcance: {selectedEnemy.stats.range}
                  </p>
                ) : null}
                <p style={{ margin: "6px 0 0" }}>
                  {selectedEnemy.rulesPt || selectedEnemy.rulesEn || "Inimigo da horda."}
                </p>
                {selectedEnemy.sets.length > 0 ? (
                  <div className={styles.enemySetsRow}>
                    {selectedEnemy.sets.map((setName) => (
                      <span key={setName} className={styles.enemySetChip}>
                        {setName}
                      </span>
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
