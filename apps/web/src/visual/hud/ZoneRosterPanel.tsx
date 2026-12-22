import type { EnemyArchetype, EnemyHoverIntent, EnemySelectIntent } from "../enemies";
import { ChargeActionIcon, SwordActionIcon } from "../enemies/EnemyArchetypeIcon";
import styles from "./ZoneRosterPanel.module.css";

export interface ZoneRosterEnemyGroup {
  readonly typeId: string;
  readonly archetype: EnemyArchetype;
  readonly label: string;
  readonly pluralLabel: string;
  readonly count: number;
  readonly color: string;
  readonly representativeEnemyId: string;
  readonly canAttackNow: boolean;
  readonly canChargeAttack: boolean;
  readonly minDamageRequired: number;
  readonly needsDragonBile: boolean;
  readonly isHovered: boolean;
  readonly isTargeted: boolean;
}

export interface ZoneRosterHeroItem {
  readonly characterId: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly isAlive: boolean;
  readonly actionsRemaining: number;
}

export interface ZoneRosterPanelProps {
  readonly zoneId: string | null;
  readonly isOwnZone: boolean;
  readonly enemies: readonly ZoneRosterEnemyGroup[];
  readonly heroes: readonly ZoneRosterHeroItem[];
  readonly canTradeInZone: boolean;
  readonly onHoverEnemy?: (intent: EnemyHoverIntent | null) => void;
  readonly onSelectEnemy?: (intent: EnemySelectIntent) => void;
  readonly onSelectHero?: (characterId: string) => void;
  readonly onOpenTrade?: () => void;
  readonly onFocusOwnZone?: () => void;
}

function buildRowTint(hexColor: string): string {
  return `linear-gradient(90deg, ${hexColor}33 0%, rgba(26, 21, 18, 0.92) 78%)`;
}

export function ZoneRosterPanel({
  zoneId,
  isOwnZone,
  enemies,
  heroes,
  canTradeInZone,
  onHoverEnemy,
  onSelectEnemy,
  onSelectHero,
  onOpenTrade,
  onFocusOwnZone,
}: ZoneRosterPanelProps) {
  if (zoneId === null || zoneId.length === 0) return null;
  if (enemies.length === 0 && heroes.length === 0) return null;

  const aliveHeroes = heroes.filter((hero) => hero.isAlive);
  const heroLabel = aliveHeroes.length === 1 ? "1 Herói" : `${aliveHeroes.length} Heróis`;
  const heroNames = aliveHeroes.map((hero) => hero.name).join(" · ");

  const handleHeroesClick = () => {
    if (canTradeInZone && onOpenTrade) {
      onOpenTrade();
      return;
    }
    const nextHero =
      aliveHeroes.find((hero) => !hero.isActive) ?? aliveHeroes[0];
    if (nextHero && onSelectHero) {
      onSelectHero(nextHero.characterId);
    }
  };

  return (
    <aside
      className={styles.panel}
      aria-label={isOwnZone ? "Entidades na sua zona" : `Entidades na zona ${zoneId}`}
    >
      <div className={styles.header}>
        <h3 className={styles.title}>{isOwnZone ? "NA SUA ZONA" : "ZONA SELECIONADA"}</h3>
        {!isOwnZone && onFocusOwnZone ? (
          <button type="button" className={styles.backBtn} onClick={onFocusOwnZone}>
            Sua zona
          </button>
        ) : null}
      </div>

      <div className={styles.list}>
        {enemies.length === 0 ? (
          <div className={styles.emptyState}>Zona limpa — sem zumbis</div>
        ) : (
          enemies.map((entry) => {
            const isInteractive = entry.canAttackNow || entry.canChargeAttack;
            const displayLabel = entry.count === 1 ? entry.label : entry.pluralLabel;
            return (
              <button
                key={entry.typeId}
                type="button"
                className={`${styles.enemyRow} ${
                  isInteractive ? styles.enemyRowInteractive : ""
                } ${entry.isHovered || entry.isTargeted ? styles.enemyRowHighlighted : ""}`}
                style={{
                  background: buildRowTint(entry.color),
                  borderColor:
                    entry.isHovered || entry.isTargeted ? "#f5c969" : `${entry.color}aa`,
                }}
                onMouseEnter={() => {
                  onHoverEnemy?.({
                    kind: "hover_enemy",
                    enemyId: entry.representativeEnemyId,
                    zoneId,
                    typeId: entry.typeId,
                  });
                }}
                onMouseLeave={() => {
                  onHoverEnemy?.(null);
                }}
                onClick={() => {
                  if (!isInteractive) return;
                  onSelectEnemy?.({
                    kind: "select_enemy",
                    enemyId: entry.representativeEnemyId,
                    zoneId,
                    typeId: entry.typeId,
                  });
                }}
                title={
                  entry.canAttackNow
                    ? `Clique para atacar ${entry.label}`
                    : entry.canChargeAttack
                      ? `Clique para avançar e atacar ${entry.label}`
                      : entry.needsDragonBile
                        ? `${entry.label}: requer Bílis de Dragão + Tocha ou Dano 3`
                        : entry.minDamageRequired >= 2
                          ? `${entry.label}: requer arma com Dano ${entry.minDamageRequired}+`
                          : `${entry.count} ${displayLabel} nesta zona`
                }
              >
                <span className={styles.enemyLeft}>
                  <span
                    className={styles.orb}
                    style={{ backgroundColor: entry.color }}
                    aria-hidden="true"
                  />
                  <span className={styles.count}>{entry.count}</span>
                  <span className={styles.label}>{displayLabel}</span>
                </span>
                {entry.canAttackNow ? (
                  <span className={`${styles.actionTag} ${styles.actionTagAttack}`}>
                    <SwordActionIcon size={12} />
                    Atacar
                  </span>
                ) : entry.canChargeAttack ? (
                  <span className={`${styles.actionTag} ${styles.actionTagCharge}`}>
                    <ChargeActionIcon size={12} />
                    Investir
                  </span>
                ) : entry.needsDragonBile ? (
                  <span className={`${styles.actionTag} ${styles.actionTagWarn}`}>Bílis</span>
                ) : entry.minDamageRequired >= 2 ? (
                  <span className={`${styles.actionTag} ${styles.actionTagWarn}`}>
                    {`Dano ${entry.minDamageRequired}+`}
                  </span>
                ) : null}
              </button>
            );
          })
        )}
      </div>

      {aliveHeroes.length > 0 ? (
        <>
          <div className={styles.divider} />
          <button
            type="button"
            className={styles.heroesBtn}
            onClick={handleHeroesClick}
            title={
              canTradeInZone
                ? "Abrir troca de equipamentos com aliado na zona"
                : "Selecionar sobrevivente nesta zona"
            }
          >
            <span className={styles.heroesLeft}>
              <span className={styles.heroOrb} aria-hidden="true" />
              <span className={styles.heroMeta}>
                <span className={styles.heroCountLine}>{heroLabel}</span>
                {heroNames.length > 0 ? <span className={styles.heroNames}>{heroNames}</span> : null}
              </span>
            </span>
            {canTradeInZone ? <span className={styles.tradeChip}>Trocar</span> : null}
          </button>
        </>
      ) : null}
    </aside>
  );
}
