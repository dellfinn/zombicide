import type { CSSProperties } from "react";
import { getSurvivorCardAsset } from "../../hud/survivorCardAssets";
import { ActionPips, HealthPips } from "../SurvivorPips";
import { FiligreeCorners, HeraldicShieldBadge } from "./OrnateDecor";
import styles from "./screenKit.module.css";

export interface SurvivorSelectCardProps {
  readonly characterId: string;
  readonly index?: number;
  readonly name: string;
  readonly role: string;
  readonly startingWeapon?: string;
  readonly blueSkill?: string;
  readonly selected?: boolean;
  readonly disabled?: boolean;
  readonly taken?: boolean;
  readonly orderNumber?: number | null;
  readonly ownerLabel?: string | null;
  readonly ownerIsSelf?: boolean;
  readonly layout?: "vertical" | "horizontal";
  readonly showPips?: boolean;
  readonly onClick?: () => void;
}

export function SurvivorSelectCard({
  characterId,
  index = 0,
  name,
  role,
  startingWeapon,
  blueSkill,
  selected = false,
  disabled = false,
  taken = false,
  orderNumber = null,
  ownerLabel = null,
  ownerIsSelf = false,
  layout = "vertical",
  showPips = true,
  onClick,
}: SurvivorSelectCardProps) {
  const asset = getSurvivorCardAsset(characterId, index);
  const cardStyle: (CSSProperties & { "--peg-color"?: string }) | undefined = asset
    ? { "--peg-color": asset.pegColor }
    : undefined;

  const classes = [
    styles.survivorCard,
    layout === "horizontal" ? styles.survivorCardHorizontal : "",
    selected ? styles.survivorCardSelected : "",
    taken ? styles.survivorCardTaken : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (layout === "vertical") {
    return (
      <button
        type="button"
        className={classes}
        style={cardStyle}
        aria-pressed={selected}
        disabled={disabled || taken}
        onClick={onClick}
      >
        <FiligreeCorners size="sm" active={selected} />

        {orderNumber !== null && orderNumber > 0 ? (
          <HeraldicShieldBadge number={orderNumber} title={`Turno #${orderNumber}`} />
        ) : null}

        <div className={styles.portraitStage}>
          {asset ? <img src={asset.portraitUrl} alt={name} className={styles.portraitImg} /> : null}

          <div className={styles.portraitOverlay}>
            <span className={styles.survivorName}>
              {name}
              {selected && orderNumber === 1 ? " ★" : ""}
            </span>
            {showPips && selected ? (
              <div className={styles.survivorPipsRow}>
                <HealthPips current={3} max={3} />
                <ActionPips remaining={3} max={3} />
              </div>
            ) : null}
          </div>
        </div>

        <div className={styles.survivorFooterStrip}>
          {startingWeapon !== undefined && startingWeapon.length > 0 ? (
            <span className={styles.survivorWeapon} title={startingWeapon}>
              <span className={styles.weaponIconBox} aria-hidden="true">
                ⚔
              </span>
              {startingWeapon}
            </span>
          ) : (
            <span className={styles.survivorRole}>{role}</span>
          )}
          {blueSkill !== undefined && blueSkill.length > 0 ? (
            <span className={styles.survivorSkill} title={blueSkill}>
              {blueSkill}
            </span>
          ) : null}
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={classes}
      style={cardStyle}
      aria-pressed={selected}
      disabled={disabled || taken}
      onClick={onClick}
    >
      <FiligreeCorners size="sm" active={selected} />

      {orderNumber !== null && orderNumber > 0 ? (
        <HeraldicShieldBadge number={orderNumber} title={`Turno #${orderNumber}`} />
      ) : null}

      {asset ? (
        <div className={styles.portraitWrap}>
          <img src={asset.portraitUrl} alt={name} className={styles.portraitImg} />
        </div>
      ) : null}

      <div className={styles.survivorMeta}>
        <span className={styles.survivorName}>
          {name}
          {selected ? " ★" : ""}
        </span>
        <span className={styles.survivorRole}>{role}</span>

        {showPips ? (
          <div className={styles.survivorPipsRow}>
            <HealthPips current={3} max={3} />
            <ActionPips remaining={3} max={3} />
          </div>
        ) : null}

        {ownerLabel !== null && ownerLabel.length > 0 ? (
          <span
            className={[
              styles.ownerPill,
              ownerIsSelf ? styles.ownerPillSelf : taken ? styles.ownerPillTaken : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {ownerLabel}
          </span>
        ) : null}
      </div>
    </button>
  );
}
