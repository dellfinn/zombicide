import {
  ArrowDownUp,
  Crosshair,
  Dices,
  Flame,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  X,
} from "../icons";
import { EquipmentCardArt } from "./EquipmentCardArt";
import type { InventoryActionOption, ItemDetailInfo, ItemDetailTag } from "./itemDetails";
import type { EquippedItemView } from "./types";
import styles from "./ItemDetailCard.module.css";

export interface ItemDetailCardProps {
  readonly item: EquippedItemView;
  readonly details: ItemDetailInfo;
  readonly slotLabel?: string;
  readonly footerHint?: string;
  readonly isFreeReorganize?: boolean;
  readonly actions?: readonly InventoryActionOption[];
  readonly note?: string | null;
  readonly onAction?: (action: InventoryActionOption) => void;
  readonly onClose?: () => void;
  readonly interactive?: boolean;
}

const TAG_TONE_CLASS: Record<ItemDetailTag["tone"], string> = {
  gold: styles.tagGold,
  crimson: styles.tagCrimson,
  arcane: styles.tagArcane,
  emerald: styles.tagEmerald,
  neutral: styles.tagNeutral,
};

const ACTION_TONE_CLASS: Record<InventoryActionOption["tone"], string> = {
  primary: styles.actionPrimary,
  arcane: styles.actionArcane,
  emerald: styles.actionEmerald,
  danger: styles.actionDanger,
  neutral: styles.actionNeutral,
};

function tagToneClass(tone: ItemDetailTag["tone"]): string {
  return TAG_TONE_CLASS[tone];
}

function actionToneClass(tone: InventoryActionOption["tone"]): string {
  return ACTION_TONE_CLASS[tone];
}

function renderActionIcon(kind: InventoryActionOption["kind"]) {
  switch (kind) {
    case "reload_weapon":
      return <RefreshCw size={13} aria-hidden="true" />;
    case "throw_dragon_bile":
    case "ignite_dragon_fire":
      return <Flame size={13} aria-hidden="true" />;
    case "swap":
      return <ArrowDownUp size={13} aria-hidden="true" />;
    case "consume_food":
      return <Flame size={13} aria-hidden="true" />;
    case "cast_enchantment":
      return <Sparkles size={13} aria-hidden="true" />;
    case "discard":
      return <Trash2 size={13} aria-hidden="true" />;
    case "equip":
      return <Swords size={13} aria-hidden="true" />;
    case "unequip":
      return <Shield size={13} aria-hidden="true" />;
    default:
      return null;
  }
}

export function ItemDetailCard({
  item,
  details,
  slotLabel,
  footerHint,
  isFreeReorganize = false,
  actions,
  note,
  onAction,
  onClose,
  interactive = false,
}: ItemDetailCardProps) {
  return (
    <div
      className={interactive ? `${styles.card} ${styles.cardInteractive}` : styles.card}
      role={interactive ? "dialog" : "tooltip"}
      aria-label={`Detalhes de ${details.name}`}
    >
      <div className={styles.header}>
        <div className={styles.artBox}>
          <EquipmentCardArt item={item} />
        </div>
        <div className={styles.titleCol}>
          <div className={styles.titleRow}>
            <h4 className={styles.name}>{details.name}</h4>
            {onClose ? (
              <button
                type="button"
                className={styles.closeBtn}
                onClick={onClose}
                aria-label="Fechar detalhes do item"
                title="Fechar (ESC)"
              >
                <X size={13} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <div className={styles.subtitleRow}>
            <span className={styles.category}>{details.categoryLabel}</span>
            {slotLabel !== undefined && slotLabel !== "" ? (
              <span className={styles.slotBadge}>{slotLabel}</span>
            ) : null}
          </div>
          <span className={styles.slotHint}>{details.slotHint}</span>
        </div>
      </div>

      {details.weaponStats ? (
        <div className={styles.statsBar} aria-label="Atributos de combate">
          <div className={styles.statCell}>
            <span className={styles.statLabel}>
              <Swords size={10} aria-hidden="true" /> Alcance
            </span>
            <strong className={styles.statValue}>{details.weaponStats.range}</strong>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>
              <Dices size={10} aria-hidden="true" /> Dados
            </span>
            <strong className={styles.statValue}>{details.weaponStats.dice}</strong>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>
              <Crosshair size={10} aria-hidden="true" /> Precisão
            </span>
            <strong className={styles.statValue}>{details.weaponStats.accuracy}</strong>
          </div>
          <div className={styles.statCell}>
            <span className={styles.statLabel}>
              <Flame size={10} aria-hidden="true" /> Dano
            </span>
            <strong className={styles.statValue}>{details.weaponStats.damage}</strong>
          </div>
        </div>
      ) : null}

      {details.meleeProfile ? (
        <div className={styles.secondaryProfile}>
          <span>Perfil Corpo a Corpo:</span>
          <strong>
            Alc {details.meleeProfile.range} · {details.meleeProfile.dice}D ·{" "}
            {details.meleeProfile.accuracy} · Dano {details.meleeProfile.damage}
          </strong>
        </div>
      ) : null}

      {details.armorRoll !== null && details.armorRoll !== "" ? (
        <div className={styles.armorBar}>
          <Shield size={13} aria-hidden="true" />
          <span>Rolagem de Armadura:</span>
          <strong>{details.armorRoll}</strong>
        </div>
      ) : null}

      {details.tags.length > 0 ? (
        <div className={styles.tagsRow}>
          {details.tags.map((tag) => (
            <span key={tag.id} className={`${styles.tag} ${tagToneClass(tag.tone)}`}>
              {tag.label}
            </span>
          ))}
        </div>
      ) : null}

      <p className={styles.description}>{details.description}</p>

      {isFreeReorganize && interactive ? (
        <div className={styles.freeBadge}>Reorganização gratuita ativa (0 PA)</div>
      ) : null}

      {note !== null && note !== undefined && note !== "" ? (
        <p className={styles.note}>{note}</p>
      ) : null}

      {interactive && actions && actions.length > 0 ? (
        <div className={styles.actionsList}>
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              className={`${styles.actionBtn} ${actionToneClass(action.tone)}`}
              disabled={!action.enabled}
              title={action.disabledReason ?? action.label}
              onClick={() => {
                if (action.enabled && onAction) {
                  onAction(action);
                }
              }}
            >
              <span className={styles.actionBtnMain}>
                {renderActionIcon(action.kind)}
                <span>{action.label}</span>
              </span>
              {action.sublabel !== undefined && action.sublabel !== "" ? (
                <span className={styles.actionBtnSub}>{action.sublabel}</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}

      {footerHint !== undefined && footerHint !== "" && !interactive ? (
        <div className={styles.footerHint}>{footerHint}</div>
      ) : null}
    </div>
  );
}
