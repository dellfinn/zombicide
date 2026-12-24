import { memo, type DragEvent } from "react";
import { DEFAULT_ITEM_DEFINITIONS } from "../../../../../../packages/engine/scenarios";
import { Crosshair, Dices, Flame, Shield, Swords } from "../../icons";
import { EquipmentCardArt } from "../EquipmentCardArt";
import type { InventoryDropTarget, ItemSlotLocation } from "../itemDetails";
import styles from "../ActionBar.module.css";
import type { EquippedItemView } from "../types";
import { formatStatsTooltip, resolveEquipmentStats, type HoveredItemEntry } from "./helpers";

export interface EquipmentSlotsSectionProps {
  readonly leftHand: EquippedItemView | null;
  readonly rightHand: EquippedItemView | null;
  readonly bodyArmor: EquippedItemView | null;
  readonly bodySlotEquipmentId?: string;
  readonly isActiveTurn: boolean;
  readonly hasInventoryAction: boolean;
  readonly canDragItems: boolean;
  readonly activeWeaponInstanceId?: string | null;
  readonly activeAttackMode?: "melee" | "ranged" | "magic" | null;
  readonly isDualModeWeapon?: boolean;
  readonly unloadedWeaponIds?: readonly string[];
  readonly hasFreeReload?: boolean;
  readonly actionsRemaining?: number;
  readonly onReloadWeapon?: (weaponInstanceId: string) => void;
  readonly onSelectAttackWeapon?: (instanceId: string) => void;
  readonly onCycleAttackMode?: () => void;
  readonly isSlotInspected: (
    item: EquippedItemView | null,
    slotLocation: ItemSlotLocation,
  ) => boolean;
  readonly getSlotDragClass: (slotKey: string, target: InventoryDropTarget) => string;
  readonly onItemClick: (item: EquippedItemView | null, slotLocation: ItemSlotLocation) => void;
  readonly onHoverEnter: (entry: HoveredItemEntry) => void;
  readonly onHoverLeave: (instanceId: string | undefined) => void;
  readonly onDragStart: (
    e: DragEvent<HTMLElement>,
    item: EquippedItemView | null,
    slotLocation: ItemSlotLocation,
  ) => void;
  readonly onDragEnd: () => void;
  readonly onDragOverSlot: (
    e: DragEvent<HTMLElement>,
    slotKey: string,
    target: InventoryDropTarget,
  ) => void;
  readonly onDragLeaveSlot: (e: DragEvent<HTMLElement>, slotKey: string) => void;
  readonly onDropOnSlot: (e: DragEvent<HTMLElement>, target: InventoryDropTarget) => void;
}

function renderStatBar(item: EquippedItemView | null, fallbackLabel?: string) {
  if (!item) {
    return <span className={styles.statFallback}>{fallbackLabel ?? "—"}</span>;
  }
  const stats = resolveEquipmentStats(item, DEFAULT_ITEM_DEFINITIONS);
  if (stats.kind === "weapon") {
    return (
      <span className={styles.weaponStatsRow}>
        <span className={styles.statChip} title="Alcance">
          <Swords size={10} aria-hidden="true" />
          <span>{stats.range}</span>
        </span>
        <span className={styles.statChip} title="Dados">
          <Dices size={10} aria-hidden="true" />
          <span>{stats.dice}</span>
        </span>
        <span className={styles.statChip} title="Precisão">
          <Crosshair size={10} aria-hidden="true" />
          <span>{stats.accuracy}</span>
        </span>
        <span className={styles.statChip} title="Dano">
          <Flame size={10} aria-hidden="true" />
          <span>{stats.damage}</span>
        </span>
      </span>
    );
  }
  return <span className={styles.statSingle}>{stats.text}</span>;
}

function isAttackWeaponItem(item: EquippedItemView | null): boolean {
  if (!item) return false;
  return resolveEquipmentStats(item, DEFAULT_ITEM_DEFINITIONS).kind === "weapon";
}

function formatModeChipLabel(mode: "melee" | "ranged" | "magic" | null | undefined): string {
  if (mode === "ranged") return "DIST. ⇄";
  if (mode === "magic") return "MAGIA ⇄";
  return "CORPO ⇄";
}

export const EquipmentSlotsSection = memo(function EquipmentSlotsSection({
  leftHand,
  rightHand,
  bodyArmor,
  bodySlotEquipmentId,
  isActiveTurn,
  hasInventoryAction,
  canDragItems,
  activeWeaponInstanceId = null,
  activeAttackMode = null,
  isDualModeWeapon = false,
  unloadedWeaponIds,
  hasFreeReload = false,
  actionsRemaining = 0,
  onReloadWeapon,
  onSelectAttackWeapon,
  onCycleAttackMode,
  isSlotInspected,
  getSlotDragClass,
  onItemClick,
  onHoverEnter,
  onHoverLeave,
  onDragStart,
  onDragEnd,
  onDragOverSlot,
  onDragLeaveSlot,
  onDropOnSlot,
}: EquipmentSlotsSectionProps) {
  const leftTarget: InventoryDropTarget = { slotLocation: "leftHand", existingItem: leftHand };
  const rightTarget: InventoryDropTarget = { slotLocation: "rightHand", existingItem: rightHand };
  const armorTarget: InventoryDropTarget = { slotLocation: "armor", existingItem: bodyArmor };

  const leftIsWeapon = isAttackWeaponItem(leftHand);
  const rightIsWeapon = isAttackWeaponItem(rightHand);
  const bodyIsWeapon = isAttackWeaponItem(bodyArmor);
  const leftIsUnloaded = Boolean(leftHand && unloadedWeaponIds?.includes(leftHand.instanceId));
  const rightIsUnloaded = Boolean(rightHand && unloadedWeaponIds?.includes(rightHand.instanceId));
  const canReloadNow = isActiveTurn && (hasFreeReload || actionsRemaining >= 1);
  const leftIsActiveWeapon =
    leftIsWeapon &&
    leftHand !== null &&
    activeWeaponInstanceId !== null &&
    (leftHand.instanceId === activeWeaponInstanceId ||
      leftHand.definitionId === activeWeaponInstanceId);
  const rightIsActiveWeapon =
    rightIsWeapon &&
    rightHand !== null &&
    activeWeaponInstanceId !== null &&
    (rightHand.instanceId === activeWeaponInstanceId ||
      rightHand.definitionId === activeWeaponInstanceId);
  const bodyIsActiveWeapon =
    bodyIsWeapon &&
    bodyArmor !== null &&
    activeWeaponInstanceId !== null &&
    (bodyArmor.instanceId === activeWeaponInstanceId ||
      bodyArmor.definitionId === activeWeaponInstanceId);
  const specialBodyItemName =
    bodySlotEquipmentId !== undefined
      ? (DEFAULT_ITEM_DEFINITIONS[bodySlotEquipmentId]?.name ?? null)
      : null;

  return (
    <div className={styles.equipSection} aria-label="Equipamentos ativos">
      {/* Slot 1: Left Hand */}
      <div className={styles.equipSlotWrap}>
        <div
          className={`${styles.elevatedTab} ${leftIsActiveWeapon ? styles.elevatedTabActive : ""}`}
          aria-hidden="true"
        >
          <span>MÃO ESQ.</span>
        </div>
        {leftIsUnloaded && leftHand && isActiveTurn && onReloadWeapon ? (
          <button
            type="button"
            className={`${styles.weaponSelectChip} ${styles.weaponSelectChipReload}`}
            disabled={!canReloadNow}
            title={
              canReloadNow
                ? `Recarregar ${leftHand.name} (${hasFreeReload ? "Grátis" : "1 PA"})`
                : "Descarregada — sem ações (PA) para recarregar agora"
            }
            aria-label={`Recarregar ${leftHand.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onReloadWeapon(leftHand.instanceId);
            }}
          >
            {hasFreeReload ? "RECARR. (0)" : "RECARR. 1PA"}
          </button>
        ) : leftIsWeapon && leftHand && isActiveTurn && onSelectAttackWeapon ? (
          <button
            type="button"
            className={`${styles.weaponSelectChip} ${leftIsActiveWeapon ? styles.weaponSelectChipActive : ""}`}
            title={
              leftIsActiveWeapon
                ? isDualModeWeapon
                  ? "Alternar modo de ataque (Distância / Corpo a Corpo)"
                  : "Arma selecionada para atacar"
                : `Selecionar ${leftHand.name} para atacar`
            }
            aria-label={
              leftIsActiveWeapon
                ? isDualModeWeapon
                  ? `Alternar modo de ataque de ${leftHand.name}`
                  : `${leftHand.name} selecionada para atacar`
                : `Selecionar ${leftHand.name} para atacar`
            }
            aria-pressed={leftIsActiveWeapon}
            onClick={(e) => {
              e.stopPropagation();
              if (leftIsActiveWeapon && isDualModeWeapon && onCycleAttackMode) {
                onCycleAttackMode();
              } else {
                onSelectAttackWeapon(leftHand.instanceId);
              }
            }}
          >
            {leftIsActiveWeapon
              ? isDualModeWeapon
                ? formatModeChipLabel(activeAttackMode)
                : "ATIVA"
              : "USAR"}
          </button>
        ) : null}
        <button
          type="button"
          draggable={Boolean(leftHand && canDragItems)}
          data-drop-slot="leftHand"
          className={`${styles.equipCard} ${styles.equipCardPrimary} ${leftHand ? styles.equipCardFilled : styles.equipCardEmpty} ${leftIsActiveWeapon ? styles.equipCardWeaponActive : ""} ${leftHand && canDragItems ? styles.draggableSlot : ""} ${isSlotInspected(leftHand, "leftHand") ? styles.itemInspectorActive : ""} ${getSlotDragClass("leftHand", leftTarget)}`}
          disabled={!hasInventoryAction && (!leftHand || !isActiveTurn)}
          aria-disabled={!leftHand || undefined}
          onClick={() => {
            onItemClick(leftHand, "leftHand");
          }}
          onDragStart={(e) => {
            onDragStart(e, leftHand, "leftHand");
          }}
          onDragEnd={onDragEnd}
          onDragOver={(e) => {
            onDragOverSlot(e, "leftHand", leftTarget);
          }}
          onDragLeave={(e) => {
            onDragLeaveSlot(e, "leftHand");
          }}
          onDrop={(e) => {
            onDropOnSlot(e, leftTarget);
          }}
          onMouseEnter={() => {
            if (leftHand) onHoverEnter({ item: leftHand, slotLocation: "leftHand" });
          }}
          onMouseLeave={() => {
            onHoverLeave(leftHand?.instanceId);
          }}
          onFocus={() => {
            if (leftHand) onHoverEnter({ item: leftHand, slotLocation: "leftHand" });
          }}
          onBlur={() => {
            onHoverLeave(leftHand?.instanceId);
          }}
          aria-label={
            leftHand
              ? `Mão Esquerda: ${leftHand.name} (${formatStatsTooltip(leftHand, DEFAULT_ITEM_DEFINITIONS)})`
              : "Mão Esquerda: vazio"
          }
          aria-expanded={
            leftHand && hasInventoryAction ? isSlotInspected(leftHand, "leftHand") : undefined
          }
        >
          <span className={styles.equipCanvas}>
            <span className={styles.equipArtWrap}>
              {leftHand ? (
                <EquipmentCardArt item={leftHand} />
              ) : (
                <span className={styles.equipEmptyIcon} aria-hidden="true">
                  <Swords size={26} />
                </span>
              )}
            </span>
            <span className={styles.equipName}>{leftHand ? leftHand.name : "VAZIO"}</span>
          </span>
          <span className={styles.equipStatStrip}>{renderStatBar(leftHand)}</span>
        </button>
      </div>

      <div className={styles.slotDivider} aria-hidden="true" />

      {/* Slot 2: Right Hand */}
      <div className={styles.equipSlotWrap}>
        <div
          className={`${styles.elevatedTab} ${rightIsActiveWeapon ? styles.elevatedTabActive : ""}`}
          aria-hidden="true"
        >
          <span>MÃO DIR.</span>
        </div>
        {rightIsUnloaded && rightHand && isActiveTurn && onReloadWeapon ? (
          <button
            type="button"
            className={`${styles.weaponSelectChip} ${styles.weaponSelectChipReload}`}
            disabled={!canReloadNow}
            title={
              canReloadNow
                ? `Recarregar ${rightHand.name} (${hasFreeReload ? "Grátis" : "1 PA"})`
                : "Descarregada — sem ações (PA) para recarregar agora"
            }
            aria-label={`Recarregar ${rightHand.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onReloadWeapon(rightHand.instanceId);
            }}
          >
            {hasFreeReload ? "RECARR. (0)" : "RECARR. 1PA"}
          </button>
        ) : rightIsWeapon && rightHand && isActiveTurn && onSelectAttackWeapon ? (
          <button
            type="button"
            className={`${styles.weaponSelectChip} ${rightIsActiveWeapon ? styles.weaponSelectChipActive : ""}`}
            title={
              rightIsActiveWeapon
                ? isDualModeWeapon
                  ? "Alternar modo de ataque (Distância / Corpo a Corpo)"
                  : "Arma selecionada para atacar"
                : `Selecionar ${rightHand.name} para atacar`
            }
            aria-label={
              rightIsActiveWeapon
                ? isDualModeWeapon
                  ? `Alternar modo de ataque de ${rightHand.name}`
                  : `${rightHand.name} selecionada para atacar`
                : `Selecionar ${rightHand.name} para atacar`
            }
            aria-pressed={rightIsActiveWeapon}
            onClick={(e) => {
              e.stopPropagation();
              if (rightIsActiveWeapon && isDualModeWeapon && onCycleAttackMode) {
                onCycleAttackMode();
              } else {
                onSelectAttackWeapon(rightHand.instanceId);
              }
            }}
          >
            {rightIsActiveWeapon
              ? isDualModeWeapon
                ? formatModeChipLabel(activeAttackMode)
                : "ATIVA"
              : "USAR"}
          </button>
        ) : null}
        <button
          type="button"
          draggable={Boolean(rightHand && canDragItems)}
          data-drop-slot="rightHand"
          className={`${styles.equipCard} ${styles.equipCardSecondary} ${rightHand ? styles.equipCardFilled : styles.equipCardEmpty} ${rightIsActiveWeapon ? styles.equipCardWeaponActive : ""} ${rightHand && canDragItems ? styles.draggableSlot : ""} ${isSlotInspected(rightHand, "rightHand") ? styles.itemInspectorActive : ""} ${getSlotDragClass("rightHand", rightTarget)}`}
          disabled={!hasInventoryAction && (!rightHand || !isActiveTurn)}
          aria-disabled={!rightHand || undefined}
          onClick={() => {
            onItemClick(rightHand, "rightHand");
          }}
          onDragStart={(e) => {
            onDragStart(e, rightHand, "rightHand");
          }}
          onDragEnd={onDragEnd}
          onDragOver={(e) => {
            onDragOverSlot(e, "rightHand", rightTarget);
          }}
          onDragLeave={(e) => {
            onDragLeaveSlot(e, "rightHand");
          }}
          onDrop={(e) => {
            onDropOnSlot(e, rightTarget);
          }}
          onMouseEnter={() => {
            if (rightHand) onHoverEnter({ item: rightHand, slotLocation: "rightHand" });
          }}
          onMouseLeave={() => {
            onHoverLeave(rightHand?.instanceId);
          }}
          onFocus={() => {
            if (rightHand) onHoverEnter({ item: rightHand, slotLocation: "rightHand" });
          }}
          onBlur={() => {
            onHoverLeave(rightHand?.instanceId);
          }}
          aria-label={
            rightHand
              ? `Mão Direita: ${rightHand.name} (${formatStatsTooltip(rightHand, DEFAULT_ITEM_DEFINITIONS)})`
              : "Mão Direita: vazio"
          }
          aria-expanded={
            rightHand && hasInventoryAction ? isSlotInspected(rightHand, "rightHand") : undefined
          }
        >
          <span className={styles.equipCanvas}>
            <span className={styles.equipArtWrap}>
              {rightHand ? (
                <EquipmentCardArt item={rightHand} />
              ) : (
                <span className={styles.equipEmptyIcon} aria-hidden="true">
                  <Shield size={26} />
                </span>
              )}
            </span>
            <span className={styles.equipName}>{rightHand ? rightHand.name : "VAZIO"}</span>
          </span>
          <span className={styles.equipStatStrip}>{renderStatBar(rightHand)}</span>
        </button>
      </div>

      <div className={styles.slotDivider} aria-hidden="true" />

      {/* Slot 3: Body Armor (no elevated tab, label at bottom like BODY ARMOR) */}
      <div className={`${styles.equipSlotWrap} ${styles.equipSlotArmorWrap}`}>
        {bodyIsWeapon && bodyArmor && isActiveTurn && onSelectAttackWeapon ? (
          <button
            type="button"
            className={`${styles.weaponSelectChip} ${bodyIsActiveWeapon ? styles.weaponSelectChipActive : ""}`}
            title={
              bodyIsActiveWeapon
                ? "Arma equipada no Corpo selecionada para atacar"
                : `Selecionar ${bodyArmor.name} para atacar`
            }
            aria-label={
              bodyIsActiveWeapon
                ? `${bodyArmor.name} selecionada para atacar`
                : `Selecionar ${bodyArmor.name} para atacar`
            }
            aria-pressed={bodyIsActiveWeapon}
            onClick={(e) => {
              e.stopPropagation();
              onSelectAttackWeapon(bodyArmor.instanceId);
            }}
          >
            {bodyIsActiveWeapon ? "ATIVA" : "USAR"}
          </button>
        ) : null}
        <button
          type="button"
          draggable={Boolean(bodyArmor && canDragItems)}
          data-drop-slot="armor"
          className={`${styles.equipCard} ${styles.equipCardArmor} ${bodyArmor ? styles.equipCardFilled : styles.equipCardEmpty} ${bodyIsActiveWeapon ? styles.equipCardWeaponActive : ""} ${bodyArmor && canDragItems ? styles.draggableSlot : ""} ${isSlotInspected(bodyArmor, "armor") ? styles.itemInspectorActive : ""} ${getSlotDragClass("armor", armorTarget)}`}
          disabled={!hasInventoryAction && (!bodyArmor || !isActiveTurn)}
          aria-disabled={!bodyArmor || undefined}
          title={
            !bodyArmor && specialBodyItemName !== null
              ? `Espaço de Corpo: aceita Armadura ou ${specialBodyItemName}`
              : undefined
          }
          onClick={() => {
            onItemClick(bodyArmor, "armor");
          }}
          onDragStart={(e) => {
            onDragStart(e, bodyArmor, "armor");
          }}
          onDragEnd={onDragEnd}
          onDragOver={(e) => {
            onDragOverSlot(e, "armor", armorTarget);
          }}
          onDragLeave={(e) => {
            onDragLeaveSlot(e, "armor");
          }}
          onDrop={(e) => {
            onDropOnSlot(e, armorTarget);
          }}
          onMouseEnter={() => {
            if (bodyArmor) onHoverEnter({ item: bodyArmor, slotLocation: "armor" });
          }}
          onMouseLeave={() => {
            onHoverLeave(bodyArmor?.instanceId);
          }}
          onFocus={() => {
            if (bodyArmor) onHoverEnter({ item: bodyArmor, slotLocation: "armor" });
          }}
          onBlur={() => {
            onHoverLeave(bodyArmor?.instanceId);
          }}
          aria-label={
            bodyArmor
              ? `Corpo: ${bodyArmor.name} (${formatStatsTooltip(bodyArmor, DEFAULT_ITEM_DEFINITIONS)})`
              : specialBodyItemName !== null
                ? `Corpo (Armadura ou ${specialBodyItemName}): vazio`
                : "Armadura: vazio"
          }
          aria-expanded={
            bodyArmor && hasInventoryAction ? isSlotInspected(bodyArmor, "armor") : undefined
          }
        >
          <span className={`${styles.equipCanvas} ${styles.equipCanvasArmor}`}>
            <span className={styles.equipArtWrapArmor}>
              {bodyArmor ? (
                <EquipmentCardArt item={bodyArmor} />
              ) : (
                <span className={styles.equipEmptyIcon} aria-hidden="true">
                  <Shield size={28} />
                </span>
              )}
            </span>
          </span>
          <span className={styles.equipStatStrip}>
            {bodyArmor ? (
              renderStatBar(bodyArmor, "ARMADURA")
            ) : (
              <span className={styles.armorBottomLabel}>
                {specialBodyItemName !== null
                  ? `CORPO / ${specialBodyItemName.toUpperCase()}`
                  : "ARMADURA"}
              </span>
            )}
          </span>
        </button>
      </div>
    </div>
  );
});
