import { useCallback, useMemo, useState, type DragEvent } from "react";
import { DEFAULT_ITEM_DEFINITIONS } from "../../../../../packages/engine/scenarios";
import { EndTurnButton } from "../ui";
import { resolveDangerLevelFromXp } from "../ui/uiKitHelpers";
import wingLeftUrl from "../ui/assets/bottom/wing-left.svg";
import wingRightUrl from "../ui/assets/bottom/wing-right.svg";
import { ItemDetailCard } from "./ItemDetailCard";
import { BackpackPopover } from "./actionBar/BackpackPopover";
import { EquipmentSlotsSection } from "./actionBar/EquipmentSlotsSection";
import { TacticalActionsSection } from "./actionBar/TacticalActionsSection";
import {
  buildInventoryActionPayload,
  buildTacticalActionSlots,
  computeSegmentedXpPercent,
  getSlotShortLabel,
  resolveEquipmentStats,
  resolveInspectedEntry,
  type HoveredItemEntry,
  type InspectedItemRef,
} from "./actionBar/helpers";
import { useActionBarShortcuts } from "./actionBar/useActionBarShortcuts";
import { createHudActionIntent, formatCharacterSheet, mapActionBarItems } from "./formatters";
import {
  computeItemActions,
  resolveInventoryDropAction,
  resolveItemDetails,
  type InventoryActionOption,
  type InventoryDragSource,
  type InventoryDropTarget,
  type ItemSlotLocation,
} from "./itemDetails";
import styles from "./ActionBar.module.css";
import type {
  ActionBarProps,
  ActivatableSkillView,
  EquippedItemView,
  HudActionKind,
  HudInventoryAction,
} from "./types";

const EMPTY_STRING_LIST: readonly string[] = [];
const EMPTY_ACTIVATABLE_SKILLS: readonly ActivatableSkillView[] = [];
const EMPTY_BACKPACK_SLOTS: ReturnType<typeof formatCharacterSheet>["backpackSlots"] = [];

export function ActionBar({
  sheet,
  onIntent,
  onSelectItem,
  onInventoryAction,
  freeReorganizeAllowed = false,
  castEnchantmentCopyIdsThisTurn = EMPTY_STRING_LIST,
  unloadedWeaponIds = EMPTY_STRING_LIST,
  hasFreeReload = false,
  canThrowDragonBile = true,
  canIgniteDragonFire = false,
  canCastRepulse = true,
  canCastHealing,
  onReloadWeapon,
  activatableSkills = EMPTY_ACTIVATABLE_SKILLS,
  onActivateSkill,
  activeWeaponInstanceId = null,
  activeAttackMode = null,
  isDualModeWeapon = false,
  onSelectAttackWeapon,
  onCycleAttackMode,
  extraAvailability,
  pendingAction = null,
  activeMode = null,
  className,
}: ActionBarProps) {
  const [isBackpackOpen, setIsBackpackOpen] = useState(false);
  const [hoveredItem, setHoveredItem] = useState<HoveredItemEntry | null>(null);
  const [inspectedItem, setInspectedItem] = useState<InspectedItemRef | null>(null);
  const [dragSource, setDragSource] = useState<InventoryDragSource | null>(null);
  const [dragOverSlotKey, setDragOverSlotKey] = useState<string | null>(null);
  const [prevCharacterId, setPrevCharacterId] = useState(sheet?.characterId);

  if (prevCharacterId !== sheet?.characterId) {
    setPrevCharacterId(sheet?.characterId);
    setInspectedItem(null);
    setHoveredItem(null);
    setDragSource(null);
    setDragOverSlotKey(null);
  }

  const buttons = useMemo(
    () => mapActionBarItems(sheet, extraAvailability),
    [sheet, extraAvailability],
  );
  const byKind = useMemo(() => new Map(buttons.map((btn) => [btn.kind, btn])), [buttons]);
  const equipBtn = byKind.get("equip");
  const endTurnBtn = byKind.get("end_turn");

  const formattedSheet = useMemo(() => (sheet ? formatCharacterSheet(sheet) : null), [sheet]);
  const leftHand = formattedSheet?.handSlots[0]?.item ?? null;
  const rightHand = formattedSheet?.handSlots[1]?.item ?? null;
  const bodyArmor = formattedSheet?.armor ?? null;
  const backpackSlots = formattedSheet?.backpackSlots ?? EMPTY_BACKPACK_SLOTS;
  const backpackUsed = backpackSlots.filter((s) => s.item !== null).length;
  const backpackMax = Math.max(3, backpackSlots.length);

  const xp = sheet?.xp ?? 0;
  const dangerLevel = resolveDangerLevelFromXp(xp);
  const xpMarkerPercent = computeSegmentedXpPercent(xp);

  const inspectedEntry = useMemo(
    () =>
      sheet
        ? resolveInspectedEntry(inspectedItem, leftHand, rightHand, bodyArmor, backpackSlots)
        : null,
    [sheet, inspectedItem, leftHand, rightHand, bodyArmor, backpackSlots],
  );

  const handleCloseInspector = useCallback(() => {
    setInspectedItem(null);
  }, []);
  const handleCloseBackpack = useCallback(() => {
    setIsBackpackOpen(false);
  }, []);
  const handleToggleBackpack = useCallback(() => {
    setIsBackpackOpen((prev) => !prev);
  }, []);

  useActionBarShortcuts({
    sheet,
    pendingAction,
    hasInspectedEntry: Boolean(inspectedEntry),
    isBackpackOpen,
    activatableSkills,
    onActivateSkill,
    onCloseInspector: handleCloseInspector,
    onCloseBackpack: handleCloseBackpack,
    onIntent,
    byKind,
  });

  const trigger = useCallback(
    (kind: HudActionKind | undefined, enabled: boolean | undefined) => {
      if (!sheet || !kind || enabled !== true || pendingAction !== null) return;
      onIntent(createHudActionIntent(kind, sheet.characterId));
    },
    [sheet, pendingAction, onIntent],
  );

  const actionSlots = useMemo(
    () => buildTacticalActionSlots(byKind, pendingAction),
    [byKind, pendingAction],
  );

  const endDisabled = endTurnBtn?.enabled !== true || pendingAction !== null;
  const shouldPulseEnd =
    !endDisabled && Boolean(sheet && sheet.isActiveTurn && sheet.actionsRemaining <= 0);

  const handleItemClick = useCallback(
    (item: EquippedItemView | null, slotLocation: ItemSlotLocation) => {
      if (!sheet || !item) return;
      const isHandWeapon =
        (slotLocation === "leftHand" || slotLocation === "rightHand" || slotLocation === "armor") &&
        resolveEquipmentStats(item, DEFAULT_ITEM_DEFINITIONS).kind === "weapon";
      if (isHandWeapon && sheet.isActiveTurn && onSelectAttackWeapon) {
        onSelectAttackWeapon(item.instanceId);
        if (activeMode === "attack") {
          setHoveredItem(null);
          setInspectedItem(null);
          return;
        }
      }
      if (onInventoryAction) {
        setHoveredItem(null);
        setInspectedItem((prev) =>
          prev && prev.instanceId === item.instanceId && prev.slotLocation === slotLocation
            ? null
            : { instanceId: item.instanceId, slotLocation },
        );
        return;
      }
      if (onSelectItem) {
        onSelectItem(sheet.characterId, item);
      } else if (equipBtn?.enabled === true) {
        onIntent({
          type: "equip",
          characterId: sheet.characterId,
          itemInstanceId: item.instanceId,
        });
      }
    },
    [
      sheet,
      activeMode,
      onSelectAttackWeapon,
      onInventoryAction,
      onSelectItem,
      equipBtn?.enabled,
      onIntent,
    ],
  );

  const handleHoverLeave = useCallback((instanceId: string | undefined) => {
    setHoveredItem((prev) => (prev?.item.instanceId === instanceId ? null : prev));
  }, []);

  const handleExecuteInventoryAction = useCallback(
    (option: InventoryActionOption) => {
      if (!sheet || !inspectedEntry || !onInventoryAction || !option.enabled) return;
      onInventoryAction(
        buildInventoryActionPayload(sheet.characterId, inspectedEntry.item.instanceId, option),
      );
      setInspectedItem(null);
    },
    [sheet, inspectedEntry, onInventoryAction],
  );

  const canDragItems = Boolean(
    sheet &&
    onInventoryAction &&
    sheet.isActiveTurn &&
    (freeReorganizeAllowed || sheet.actionsRemaining >= 1),
  );

  const getDropActionForTarget = useCallback(
    (target: InventoryDropTarget): HudInventoryAction | null => {
      if (!dragSource || !sheet) return null;
      return resolveInventoryDropAction(dragSource, target, sheet, DEFAULT_ITEM_DEFINITIONS, {
        freeReorganizeAllowed,
      });
    },
    [dragSource, sheet, freeReorganizeAllowed],
  );

  const handleDragStart = useCallback(
    (e: DragEvent<HTMLElement>, item: EquippedItemView | null, slotLocation: ItemSlotLocation) => {
      if (!item || !canDragItems) {
        e.preventDefault();
        return;
      }
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", item.instanceId);
      setDragSource({ instanceId: item.instanceId, item, slotLocation });
      setHoveredItem(null);
      setInspectedItem(null);
    },
    [canDragItems],
  );

  const handleDragEnd = useCallback(() => {
    setDragSource(null);
    setDragOverSlotKey(null);
  }, []);

  const handleDragOverSlot = useCallback(
    (e: DragEvent<HTMLElement>, slotKey: string, target: InventoryDropTarget) => {
      if (!dragSource) return;
      e.preventDefault();
      const action = getDropActionForTarget(target);
      e.dataTransfer.dropEffect = action ? "move" : "none";
      setDragOverSlotKey((prev) => (prev === slotKey ? prev : slotKey));
    },
    [dragSource, getDropActionForTarget],
  );

  const handleDragLeaveSlot = useCallback((e: DragEvent<HTMLElement>, slotKey: string) => {
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
    setDragOverSlotKey((prev) => (prev === slotKey ? null : prev));
  }, []);

  const handleDropOnSlot = useCallback(
    (e: DragEvent<HTMLElement>, target: InventoryDropTarget) => {
      e.preventDefault();
      const action = getDropActionForTarget(target);
      setDragSource(null);
      setDragOverSlotKey(null);
      if (action && onInventoryAction) {
        onInventoryAction(action);
      }
    },
    [getDropActionForTarget, onInventoryAction],
  );

  const getSlotDragClass = useCallback(
    (slotKey: string, target: InventoryDropTarget): string => {
      if (!dragSource) return "";
      if (target.existingItem && dragSource.instanceId === target.existingItem.instanceId) {
        return styles.draggingSource;
      }
      const action = getDropActionForTarget(target);
      if (dragOverSlotKey === slotKey) {
        return action ? styles.dropTargetValid : styles.dropTargetInvalid;
      }
      return action ? styles.dropTargetHint : "";
    },
    [dragSource, dragOverSlotKey, getDropActionForTarget],
  );

  const hoveredBaseDetails = hoveredItem
    ? resolveItemDetails(
        hoveredItem.item,
        DEFAULT_ITEM_DEFINITIONS,
        sheet?.bodySlotEquipmentId !== undefined
          ? { bodySlotEquipmentId: sheet.bodySlotEquipmentId }
          : undefined,
      )
    : null;
  const hoveredDetails =
    hoveredBaseDetails && hoveredItem && unloadedWeaponIds.includes(hoveredItem.item.instanceId)
      ? {
          ...hoveredBaseDetails,
          tags: [
            { id: "unloaded", label: "Descarregada", tone: "crimson" as const },
            ...hoveredBaseDetails.tags,
          ],
        }
      : hoveredBaseDetails;

  const inspectedActionModel =
    inspectedEntry && sheet
      ? computeItemActions(
          inspectedEntry.item,
          inspectedEntry.slotLocation,
          sheet,
          DEFAULT_ITEM_DEFINITIONS,
          {
            freeReorganizeAllowed,
            castEnchantmentCopyIdsThisTurn,
            unloadedWeaponIds,
            hasFreeReload,
            canThrowDragonBile,
            canIgniteDragonFire,
            canCastRepulse,
            canCastHealing,
          },
        )
      : null;

  const isSlotInspected = useCallback(
    (item: EquippedItemView | null, slotLocation: ItemSlotLocation) =>
      Boolean(
        item &&
        inspectedEntry &&
        inspectedEntry.item.instanceId === item.instanceId &&
        inspectedEntry.slotLocation === slotLocation,
      ),
    [inspectedEntry],
  );

  return (
    <nav
      className={
        className !== undefined && className !== "" ? `${styles.dock} ${className}` : styles.dock
      }
      aria-label="Barra tática do sobrevivente"
    >
      {hoveredItem && hoveredDetails && !inspectedEntry && !dragSource && sheet ? (
        <div className={styles.itemTooltipAnchor}>
          <ItemDetailCard
            item={hoveredItem.item}
            details={hoveredDetails}
            slotLabel={getSlotShortLabel(hoveredItem.slotLocation)}
            footerHint={
              onInventoryAction ? "Arraste para equipar/substituir ou clique para ações" : undefined
            }
          />
        </div>
      ) : null}

      {inspectedEntry && inspectedActionModel && sheet ? (
        <div className={styles.itemInspectorAnchor}>
          <ItemDetailCard
            item={inspectedEntry.item}
            details={inspectedActionModel.details}
            slotLabel={inspectedActionModel.slotLabel}
            isFreeReorganize={inspectedActionModel.isFreeReorganize}
            actions={inspectedActionModel.actions}
            note={inspectedActionModel.note}
            interactive
            onAction={handleExecuteInventoryAction}
            onClose={handleCloseInspector}
          />
        </div>
      ) : null}

      {isBackpackOpen && sheet ? (
        <BackpackPopover
          backpackSlots={backpackSlots}
          backpackUsed={backpackUsed}
          backpackMax={backpackMax}
          hasInventoryAction={Boolean(onInventoryAction)}
          canDragItems={canDragItems}
          isSlotInspected={isSlotInspected}
          getSlotDragClass={getSlotDragClass}
          onItemClick={handleItemClick}
          onHoverEnter={setHoveredItem}
          onHoverLeave={handleHoverLeave}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragOverSlot={handleDragOverSlot}
          onDragLeaveSlot={handleDragLeaveSlot}
          onDropOnSlot={handleDropOnSlot}
        />
      ) : null}

      <div className={styles.chassisOuter}>
        <img
          src={wingLeftUrl}
          alt=""
          aria-hidden="true"
          className={styles.wingLeft}
          draggable={false}
        />

        <div className={styles.chassisMain}>
          <EquipmentSlotsSection
            leftHand={leftHand}
            rightHand={rightHand}
            bodyArmor={bodyArmor}
            bodySlotEquipmentId={sheet?.bodySlotEquipmentId}
            isActiveTurn={Boolean(sheet?.isActiveTurn)}
            hasInventoryAction={Boolean(onInventoryAction)}
            canDragItems={canDragItems}
            activeWeaponInstanceId={activeWeaponInstanceId}
            activeAttackMode={activeAttackMode}
            isDualModeWeapon={isDualModeWeapon}
            unloadedWeaponIds={unloadedWeaponIds}
            hasFreeReload={hasFreeReload}
            actionsRemaining={sheet?.actionsRemaining ?? 0}
            onReloadWeapon={onReloadWeapon}
            onSelectAttackWeapon={onSelectAttackWeapon}
            onCycleAttackMode={onCycleAttackMode}
            isSlotInspected={isSlotInspected}
            getSlotDragClass={getSlotDragClass}
            onItemClick={handleItemClick}
            onHoverEnter={setHoveredItem}
            onHoverLeave={handleHoverLeave}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragOverSlot={handleDragOverSlot}
            onDragLeaveSlot={handleDragLeaveSlot}
            onDropOnSlot={handleDropOnSlot}
          />

          <div className={styles.sectionDivider} aria-hidden="true">
            <span className={styles.sectionDividerCrest} />
          </div>

          <TacticalActionsSection
            xp={xp}
            dangerLevel={dangerLevel}
            xpMarkerPercent={xpMarkerPercent}
            actionSlots={actionSlots}
            activatableSkills={activatableSkills}
            pendingAction={pendingAction}
            activeMode={activeMode}
            isBackpackOpen={isBackpackOpen}
            backpackUsed={backpackUsed}
            backpackMax={backpackMax}
            getSlotDragClass={getSlotDragClass}
            onTriggerAction={trigger}
            onActivateSkill={onActivateSkill}
            onToggleBackpack={handleToggleBackpack}
            onDragOverSlot={handleDragOverSlot}
            onDragLeaveSlot={handleDragLeaveSlot}
            onDropOnSlot={handleDropOnSlot}
          />
        </div>

        <div className={styles.endTurnWrap}>
          <EndTurnButton
            label={pendingAction === "end_turn" ? "AGUARDE" : "ENCERRAR TURNO"}
            shortcutHint="Enter"
            disabled={endDisabled}
            pulse={shouldPulseEnd}
            className={styles.endTurnMedallion}
            onClick={() => {
              trigger("end_turn", endTurnBtn?.enabled);
            }}
          />
          <img
            src={wingRightUrl}
            alt=""
            aria-hidden="true"
            className={styles.wingRight}
            draggable={false}
          />
        </div>
      </div>
    </nav>
  );
}
