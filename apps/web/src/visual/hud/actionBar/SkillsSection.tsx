import { memo } from "react";
import { Flame } from "../../icons";
import styles from "../ActionBar.module.css";
import type { ActivatableSkillView, HudActionKind } from "../types";
import { formatSkillCostLabel, resolveSkillShortcut } from "./helpers";

export interface SkillsSectionProps {
  readonly activatableSkills: readonly ActivatableSkillView[];
  readonly pendingAction: HudActionKind | null;
  readonly onActivateSkill?: (skillId: string) => void;
}

export const SkillsSection = memo(function SkillsSection({
  activatableSkills,
  pendingAction,
  onActivateSkill,
}: SkillsSectionProps) {
  return (
    <>
      {activatableSkills.map((skill, idx) => {
        const disabled = !skill.enabled || pendingAction !== null;
        const shortcut = resolveSkillShortcut(idx);
        const costLabel = formatSkillCostLabel(skill.apCost);
        return (
          <button
            key={`skill-${skill.skillId}`}
            type="button"
            className={`${styles.actionBtn} ${!disabled ? styles.actionBtnPrimary : ""} ${skill.isActive === true ? styles.actionBtnActive : ""}`}
            disabled={disabled}
            aria-disabled={disabled}
            aria-pressed={skill.isActive === true ? true : undefined}
            aria-keyshortcuts={shortcut}
            title={`${skill.name} [${shortcut}] (${costLabel}) — ${skill.disabledReason ?? skill.description}`}
            onClick={() => {
              if (!disabled && onActivateSkill) {
                onActivateSkill(skill.skillId);
              }
            }}
          >
            <span className={styles.actionSquare}>
              <kbd className={styles.keyBadge} aria-hidden="true">
                {shortcut}
              </kbd>
              <span className={styles.actionIcon}>
                <Flame size={25} aria-hidden="true" />
              </span>
            </span>
            <span className={styles.actionLabel}>{skill.shortLabel}</span>
          </button>
        );
      })}
    </>
  );
});
