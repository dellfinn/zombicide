import { memo, type ReactNode } from "react";
import { Play } from "../../icons";
import type { EquipmentStance } from "../../survivors/GltfSurvivorModel";
import { isLoadoutPresetActive } from "../hooks/studioStateHelpers";
import { STUDIO_EQUIPMENT_GROUPS, type StudioLoadoutPreset } from "../studioCatalog";
import styles from "../DebugStudio.module.css";

export interface StudioLoadoutBarProps {
  readonly presets: readonly StudioLoadoutPreset[];
  readonly rightHandItem: string;
  readonly leftHandItem: string;
  readonly activeStance: EquipmentStance;
  readonly weaponTestClip: string;
  readonly canTestWeaponAnimation: boolean;
  readonly stanceBadge: ReactNode;
  readonly onApplyPreset: (preset: StudioLoadoutPreset) => void;
  readonly onTestWeaponAnimation: () => void;
  readonly onChangeRightHand: (itemId: string) => void;
  readonly onChangeLeftHand: (itemId: string) => void;
  readonly onClear: () => void;
}

const RESET_FIELDSET_STYLE = { border: 0, margin: 0, padding: 0, minInlineSize: 0 } as const;

function HandEquipmentSelect({
  label,
  testId,
  value,
  onChange,
}: {
  readonly label: string;
  readonly testId: string;
  readonly value: string;
  readonly onChange: (itemId: string) => void;
}) {
  return (
    <label className={styles.fieldLabel}>
      {label}
      <select
        className={styles.selectInput}
        data-testid={testId}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      >
        <option value="">— Sem equipamento —</option>
        {STUDIO_EQUIPMENT_GROUPS.map((group) => (
          <optgroup key={group.id} label={group.label}>
            {group.options.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.label} ({eq.id})
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function LoadoutPresetGrid({
  presets,
  rightHandItem,
  leftHandItem,
  onApplyPreset,
}: Pick<StudioLoadoutBarProps, "presets" | "rightHandItem" | "leftHandItem" | "onApplyPreset">) {
  return (
    <fieldset
      className={styles.toggleGrid}
      style={RESET_FIELDSET_STYLE}
      aria-label="Presets rápidos de equipamento"
    >
      {presets.map((preset) => {
        const isActivePreset = isLoadoutPresetActive(preset, rightHandItem, leftHandItem);
        return (
          <button
            key={preset.id}
            type="button"
            className={`${styles.ctrlBtn} ${isActivePreset ? styles.ctrlBtnActive : ""}`}
            aria-pressed={isActivePreset}
            data-testid={`preset-${preset.id}`}
            onClick={() => {
              onApplyPreset(preset);
            }}
          >
            {preset.label}
          </button>
        );
      })}
    </fieldset>
  );
}

export const StudioLoadoutBar = memo(function StudioLoadoutBar(props: StudioLoadoutBarProps) {
  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Equipamentos (Ossos)</h3>
        <button type="button" className={styles.pillBtn} onClick={props.onClear}>
          Limpar
        </button>
      </div>
      {props.stanceBadge}
      <button
        type="button"
        className={`${styles.ctrlBtn} ${styles.ctrlBtnPrimary}`}
        data-testid="btn-test-weapon-animation"
        disabled={!props.canTestWeaponAnimation}
        onClick={props.onTestWeaponAnimation}
        title={`Executa o clipe ${props.weaponTestClip} para a postura ${props.activeStance}`}
      >
        <Play size={12} aria-hidden="true" />
        Testar Animação da Arma ({props.weaponTestClip})
      </button>
      <LoadoutPresetGrid
        presets={props.presets}
        rightHandItem={props.rightHandItem}
        leftHandItem={props.leftHandItem}
        onApplyPreset={props.onApplyPreset}
      />
      <div className={styles.equipGrid}>
        <HandEquipmentSelect
          label="Mão Direita (Slot 1)"
          testId="select-right-hand"
          value={props.rightHandItem}
          onChange={props.onChangeRightHand}
        />
        <HandEquipmentSelect
          label="Mão Esquerda (Slot 2)"
          testId="select-left-hand"
          value={props.leftHandItem}
          onChange={props.onChangeLeftHand}
        />
      </div>
    </div>
  );
});
