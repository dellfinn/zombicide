import { memo, type DragEvent } from "react";
import { Backpack } from "../../icons";
import type { InventoryDropTarget } from "../itemDetails";
import type { DangerLevel } from "../../ui/uiKitHelpers";
import styles from "../ActionBar.module.css";
import type { ActivatableSkillView, HudActionKind } from "../types";
import type { TacticalActionSlotDescriptor } from "./helpers";
import { TacticalActionIcon } from "./icons";
import { SkillsSection } from "./SkillsSection";

export interface TacticalActionsSectionProps {
  readonly xp: number;
  readonly dangerLevel: DangerLevel;
  readonly xpMarkerPercent: number;
  readonly actionSlots: readonly TacticalActionSlotDescriptor[];
  readonly activatableSkills: readonly ActivatableSkillView[];
  readonly pendingAction: HudActionKind | null;
  readonly activeMode: HudActionKind | null;
  readonly isBackpackOpen: boolean;
  readonly backpackUsed: number;
  readonly backpackMax: number;
  readonly getSlotDragClass: (slotKey: string, target: InventoryDropTarget) => string;
  readonly onTriggerAction: (kind: HudActionKind | undefined, enabled: boolean | undefined) => void;
  readonly onActivateSkill?: (skillId: string) => void;
  readonly onToggleBackpack: () => void;
  readonly onDragOverSlot: (
    e: DragEvent<HTMLElement>,
    slotKey: string,
    target: InventoryDropTarget,
  ) => void;
  readonly onDragLeaveSlot: (e: DragEvent<HTMLElement>, slotKey: string) => void;
  readonly onDropOnSlot: (e: DragEvent<HTMLElement>, target: InventoryDropTarget) => void;
}

export const TacticalActionsSection = memo(function TacticalActionsSection({
  xp,
  dangerLevel,
  xpMarkerPercent,
  actionSlots,
  activatableSkills,
  pendingAction,
  activeMode,
  isBackpackOpen,
  backpackUsed,
  backpackMax,
  getSlotDragClass,
  onTriggerAction,
  onActivateSkill,
  onToggleBackpack,
  onDragOverSlot,
  onDragLeaveSlot,
  onDropOnSlot,
}: TacticalActionsSectionProps) {
  const backpackButtonTarget: InventoryDropTarget = {
    slotLocation: "backpack",
    existingItem: null,
  };

  return (
    <div className={styles.actionsSection}>
      {/* Integrated 4-Color Danger Track along the top bevel + Floating XP Shield */}
      <div className={styles.dangerTrackBevel} aria-label={`Experiência: ${xp} XP`}>
        <div className={styles.xpShieldAnchor} style={{ left: `${xpMarkerPercent}%` }}>
          <div className={styles.xpShieldTag}>
            <span>XP: {xp}</span>
          </div>
          <span className={styles.xpShieldPointer} aria-hidden="true" />
        </div>

        <div className={styles.dangerTrackSegments}>
          <span
            className={`${styles.dangerSeg} ${styles.segBlue} ${
              dangerLevel === "blue" ? styles.dangerSegActive : ""
            }`}
          >
            AZUL 0–6
          </span>
          <span
            className={`${styles.dangerSeg} ${styles.segYellow} ${
              dangerLevel === "yellow" ? styles.dangerSegActive : ""
            }`}
          >
            AMARELO 7–18
          </span>
          <span
            className={`${styles.dangerSeg} ${styles.segOrange} ${
              dangerLevel === "orange" ? styles.dangerSegActive : ""
            }`}
          >
            LARANJA 19–42
          </span>
          <span
            className={`${styles.dangerSeg} ${styles.segRed} ${
              dangerLevel === "red" ? styles.dangerSegActive : ""
            }`}
          >
            VERMELHO 43+
          </span>
        </div>
      </div>

      {/* Row of Sculpted Action Buttons with Labels Below Squares */}
      <div className={styles.actionsRow}>
        {actionSlots.map((slot) => {
          const disabled = slot.btn?.enabled !== true || pendingAction !== null;
          const isModeActive = slot.btn?.kind !== undefined && activeMode === slot.btn.kind;
          return (
            <button
              key={slot.id}
              type="button"
              className={`${styles.actionBtn} ${slot.highlight && !disabled ? styles.actionBtnPrimary : ""} ${isModeActive ? styles.actionBtnActive : ""}`}
              disabled={disabled}
              aria-disabled={disabled}
              aria-pressed={isModeActive ? true : undefined}
              aria-keyshortcuts={slot.shortcut}
              title={`${slot.label} [${slot.shortcut}] — ${slot.btn?.disabledReason ?? "Executar ação (1 PA)"}`}
              onClick={() => {
                onTriggerAction(slot.btn?.kind, slot.btn?.enabled);
              }}
            >
              <span className={styles.actionSquare}>
                <kbd className={styles.keyBadge} aria-hidden="true">
                  {slot.shortcut}
                </kbd>
                <span className={styles.actionIcon}>
                  <TacticalActionIcon id={slot.id} />
                </span>
              </span>
              <span className={styles.actionLabel}>{slot.label}</span>
            </button>
          );
        })}

        <SkillsSection
          activatableSkills={activatableSkills}
          pendingAction={pendingAction}
          onActivateSkill={onActivateSkill}
        />

        <button
          type="button"
          data-drop-slot="backpack-button"
          className={`${styles.actionBtn} ${isBackpackOpen ? styles.actionBtnActive : ""} ${getSlotDragClass("backpack-button", backpackButtonTarget)}`}
          aria-expanded={isBackpackOpen}
          aria-label={`Abrir mochila (${backpackUsed}/${backpackMax})`}
          title={`Mochila (${backpackUsed}/${backpackMax}) — clique para abrir ou solte um item aqui para guardar`}
          onClick={onToggleBackpack}
          onDragOver={(e) => {
            onDragOverSlot(e, "backpack-button", backpackButtonTarget);
          }}
          onDragLeave={(e) => {
            onDragLeaveSlot(e, "backpack-button");
          }}
          onDrop={(e) => {
            onDropOnSlot(e, backpackButtonTarget);
          }}
        >
          <span className={styles.actionSquare}>
            <kbd className={styles.keyBadge} aria-hidden="true">
              I
            </kbd>
            <span className={styles.actionIcon}>
              <Backpack size={25} aria-hidden="true" />
            </span>
          </span>
          <span className={styles.actionLabel}>
            MOCHILA
            <span className={styles.actionSubLabel}>
              ({backpackUsed}/{backpackMax})
            </span>
          </span>
        </button>
      </div>
    </div>
  );
});
