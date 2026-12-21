import { useMemo, useState } from "react";
import { ArrowDownUp, ChevronDown, ChevronUp, ScrollText } from "../icons";
import { formatEventLog } from "./formatters";
import styles from "./EventLogPanel.module.css";
import type { EventLogPanelProps, HudEventCategory } from "./types";

type EventCategoryFilter = HudEventCategory | "all";

function isEventCategoryFilter(value: string): value is EventCategoryFilter {
  return (
    value === "all" ||
    value === "action" ||
    value === "combat" ||
    value === "mission" ||
    value === "rejection" ||
    value === "system"
  );
}

export function EventLogPanel({
  entries,
  maxEntries = 100,
  initialOrder = "desc",
  isCollapsed = true,
  onToggleCollapse,
  explainRejection,
  className,
}: EventLogPanelProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<HudEventCategory | "all">("all");
  const [order, setOrder] = useState<"asc" | "desc">(initialOrder);
  const [localCollapsed, setLocalCollapsed] = useState(isCollapsed);

  const collapsed = onToggleCollapse ? isCollapsed : localCollapsed;
  const toggleCollapsed = () => {
    if (onToggleCollapse) {
      onToggleCollapse(!isCollapsed);
    } else {
      setLocalCollapsed((prev) => !prev);
    }
  };

  const formattedEntries = useMemo(
    () =>
      formatEventLog(
        entries,
        {
          query,
          category,
          limit: maxEntries,
          order,
        },
        explainRejection,
      ),
    [entries, query, category, maxEntries, order, explainRejection],
  );

  const latestPreview = useMemo(() => {
    const desc = formatEventLog(entries, { limit: 2, order: "desc" }, explainRejection);
    return desc;
  }, [entries, explainRejection]);

  if (collapsed) {
    return (
      <button
        type="button"
        className={
          className !== undefined && className !== ""
            ? `${styles.miniFeed} ${className}`
            : styles.miniFeed
        }
        onClick={toggleCollapsed}
        aria-expanded={false}
        aria-label={`Abrir registro completo de eventos (${entries.length})`}
      >
        <span className={styles.miniHeader}>
          <span>Registro · ver tudo</span>
          <ChevronUp size={12} aria-hidden="true" />
        </span>
        {latestPreview.length === 0 ? (
          <span className={styles.miniLine}>Nenhum evento registrado ainda.</span>
        ) : (
          latestPreview.map((entry) => (
            <span key={entry.id} className={styles.miniLine}>
              {entry.actorName !== undefined && entry.actorName !== "" ? (
                <strong className={styles.miniActor}>{entry.actorName}: </strong>
              ) : null}
              {entry.displayMessage}
            </span>
          ))
        )}
      </button>
    );
  }

  return (
    <section
      className={
        className !== undefined && className !== "" ? `${styles.panel} ${className}` : styles.panel
      }
      aria-label="Registro de eventos da partida"
    >
      <div className={styles.header}>
        <h2 className={styles.title}>
          <ScrollText size={13} aria-hidden="true" />
          Registro ({formattedEntries.length})
        </h2>
        <div className={styles.headerControls}>
          <button
            type="button"
            className={styles.toggleButton}
            onClick={() => {
              setOrder((prev) => (prev === "desc" ? "asc" : "desc"));
            }}
            aria-label={
              order === "desc"
                ? "Ordenar do mais antigo para o mais recente"
                : "Ordenar do mais recente para o mais antigo"
            }
            title={order === "desc" ? "Mais recentes primeiro" : "Mais antigos primeiro"}
          >
            <ArrowDownUp size={12} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={styles.toggleButton}
            onClick={toggleCollapsed}
            aria-expanded={true}
            aria-label="Recolher registro de eventos"
          >
            <ChevronDown size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className={styles.controls}>
        <input
          type="search"
          className={styles.searchInput}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
          placeholder="Filtrar eventos ou recusas..."
          aria-label="Pesquisar no registro de eventos"
        />
        <select
          className={styles.categorySelect}
          value={category}
          onChange={(event) => {
            if (isEventCategoryFilter(event.target.value)) {
              setCategory(event.target.value);
            }
          }}
          aria-label="Filtrar por categoria"
        >
          <option value="all">Todas</option>
          <option value="action">Ações</option>
          <option value="combat">Combate</option>
          <option value="mission">Missão</option>
          <option value="rejection">Recusas</option>
          <option value="system">Sistema</option>
        </select>
      </div>

      {formattedEntries.length === 0 ? (
        <div className={styles.empty}>Nenhum evento encontrado para o filtro atual.</div>
      ) : (
        <ol className={styles.list} aria-live="polite">
          {formattedEntries.map((entry) => {
            const entryClass =
              entry.category === "rejection"
                ? `${styles.entry} ${styles.entryRejection}`
                : entry.category === "combat"
                  ? `${styles.entry} ${styles.entryCombat}`
                  : entry.category === "mission"
                    ? `${styles.entry} ${styles.entryMission}`
                    : styles.entry;

            return (
              <li key={entry.id} className={entryClass}>
                <div className={styles.entryMeta}>
                  <span>
                    {entry.categoryLabel}
                    {entry.round !== undefined ? ` · R${entry.round}` : ""}
                  </span>
                  <time>{entry.timestamp}</time>
                </div>
                <p className={styles.entryMessage}>
                  {entry.actorName !== undefined && entry.actorName !== "" ? (
                    <span className={styles.actorName}>{entry.actorName}:</span>
                  ) : null}
                  {entry.displayMessage}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
