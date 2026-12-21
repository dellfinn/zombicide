import {
  debugDrawSpawnCard,
  formatZombieCardEffect,
  stackZombieDeckTop,
  type DebugStepSummary,
  type SoloMatchState,
} from "../../../../../packages/engine/singleplayer";
import type { ZoneId } from "../../../../../packages/engine/navigation";
import { DANGER_LABELS_PT, buildTopDeckPreview } from "./debugDirectorEquipment";
import { FIELDSET_RESET_STYLE } from "./DebugDirectorSpawner";
import styles from "./DebugDirectorDrawer.module.css";

export type CardCategoryFilter =
  | "all"
  | "standard"
  | "double_spawn"
  | "extra_activation"
  | "necromancer";

const DECK_CATEGORY_FILTERS: readonly (readonly [CardCategoryFilter, string])[] = [
  ["all", "Todas"],
  ["standard", "Normal"],
  ["double_spawn", "Double"],
  ["extra_activation", "Extra"],
  ["necromancer", "Necro"],
];

interface DeckTabPanelProps {
  readonly soloState: SoloMatchState;
  readonly highestDangerLevel: "blue" | "yellow" | "orange" | "red";
  readonly targetZoneId: ZoneId;
  readonly cardFilter: CardCategoryFilter;
  readonly selectedCardId: string;
  readonly allZombieCards: readonly SoloMatchState["zombieDeck"]["cardsById"][string][];
  readonly filteredCards: readonly SoloMatchState["zombieDeck"]["cardsById"][string][];
  readonly onSelectFilter: (filter: CardCategoryFilter, firstCardId: string | null) => void;
  readonly onSelectCard: (cardId: string) => void;
  readonly onApply: (summary: DebugStepSummary) => void;
}

function DeckCardActions(props: DeckTabPanelProps) {
  const topPreview = buildTopDeckPreview(props.soloState.zombieDeck.drawPile);
  return (
    <>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.btnStep}
          onClick={() => {
            props.onApply(stackZombieDeckTop(props.soloState, [props.selectedCardId]));
          }}
        >
          Empilhar no Topo
        </button>
        <button
          type="button"
          className={styles.btnPrimary}
          onClick={() => {
            props.onApply(
              debugDrawSpawnCard(props.soloState, {
                zoneId: props.targetZoneId,
                forcedCardId: props.selectedCardId,
              }),
            );
          }}
        >
          Comprar em {props.targetZoneId}
        </button>
      </div>
      <div className={styles.field}>
        Próximas 5 no topo:
        <div className={styles.deckPreview}>
          {topPreview.map((entry) => (
            <span key={entry.key} className={styles.deckChip}>
              {entry.label}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

export function DeckTabPanel(props: DeckTabPanelProps) {
  return (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>Baralho de Spawn (Z01–Z54)</h3>
        <span className={styles.miniBadge}>
          Pilha {props.soloState.zombieDeck.drawPile.length} · Desc{" "}
          {props.soloState.zombieDeck.discardPile.length}
        </span>
      </div>
      <fieldset
        className={styles.pillRow}
        style={FIELDSET_RESET_STYLE}
        aria-label="Filtrar categoria de carta"
      >
        {DECK_CATEGORY_FILTERS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`${styles.pill} ${props.cardFilter === id ? styles.pillActive : ""}`}
            onClick={() => {
              const first = props.allZombieCards.find((c) => id === "all" || c.category === id);
              props.onSelectFilter(id, first ? first.id : null);
            }}
          >
            {label}
          </button>
        ))}
      </fieldset>
      <label className={styles.field}>
        Carta (efeito no nível {DANGER_LABELS_PT[props.highestDangerLevel]})
        <select
          className={styles.select}
          value={props.selectedCardId}
          onChange={(e) => {
            props.onSelectCard(e.target.value);
          }}
          aria-label="Selecionar carta de spawn"
        >
          {props.filteredCards.map((card) => (
            <option key={card.id} value={card.id}>
              {card.id} · {formatZombieCardEffect(card, props.highestDangerLevel)}
            </option>
          ))}
        </select>
      </label>
      <DeckCardActions {...props} />
    </div>
  );
}
