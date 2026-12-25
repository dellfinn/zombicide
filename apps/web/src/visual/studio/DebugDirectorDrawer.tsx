import { useMemo } from "react";
import { Sparkles } from "../icons";
import type { DebugStepSummary, SoloMatchState } from "../../../../../packages/engine/singleplayer";
import { EQUIPMENT_STANCE_LABELS } from "../survivors/GltfSurvivorModel";
import { STUDIO_EQUIPMENT_GROUPS, resolveStudioEquipmentStance } from "./studioCatalog";
import {
  DEBUG_ARSENAL_QUICK_PRESETS,
  applyDebugSurvivorEquipment,
  type DebugArsenalPreset,
  type DebugArsenalSelection,
} from "./debugDirectorEquipment";
import { DrawerActiveTabBody } from "./DebugDirectorBody";
import { DrawerHeaderAndTabs } from "./DebugDirectorDrawerHeader";
import {
  useDebugDirectorController,
  type ScenarioNumber,
  type ZoneId,
} from "./useDebugDirectorDerived";
import styles from "./DebugDirectorDrawer.module.css";

const RESET_FIELDSET_STYLE = { border: 0, margin: 0, padding: 0, minInlineSize: 0 } as const;

export {
  DEBUG_ARSENAL_QUICK_PRESETS,
  applyDebugSurvivorEquipment,
  type DebugArsenalPreset,
  type DebugArsenalSelection,
};

export interface DebugDirectorDrawerProps {
  readonly soloState: SoloMatchState;
  readonly selectedZoneId: ZoneId | null;
  readonly onApplyStep: (summary: DebugStepSummary, isPresetReload?: boolean) => void;
  readonly onScenarioChange?: (scenario: ScenarioNumber, presetState: SoloMatchState) => void;
  readonly undoCount?: number;
  readonly redoCount?: number;
  readonly onUndo?: () => void;
  readonly onRedo?: () => void;
}

function ArsenalHandSelect({
  label,
  ariaLabel,
  value,
  onChange,
}: {
  readonly label: string;
  readonly ariaLabel: string;
  readonly value: string;
  readonly onChange: (next: string) => void;
}) {
  return (
    <label className={styles.field}>
      {label}
      <select
        className={styles.select}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      >
        <option value="">— Vazio —</option>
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

interface ArsenalSandboxProps {
  readonly soloState: SoloMatchState;
  readonly characterId: string;
  readonly rightHand: string;
  readonly leftHand: string;
  readonly onChangeCharacter: (id: string) => void;
  readonly onChangeRightHand: (id: string) => void;
  readonly onChangeLeftHand: (id: string) => void;
  readonly onApply: (summary: DebugStepSummary) => void;
}

function ArsenalPresetPills(props: ArsenalSandboxProps) {
  const hasCharacter = props.characterId.length > 0;
  return (
    <fieldset
      className={styles.pillRow}
      style={RESET_FIELDSET_STYLE}
      aria-label="Presets rápidos de arsenal"
    >
      {DEBUG_ARSENAL_QUICK_PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          className={`${styles.pill} ${props.rightHand === preset.rightHandItemId && props.leftHand === preset.leftHandItemId ? styles.pillActive : ""}`}
          onClick={() => {
            props.onChangeRightHand(preset.rightHandItemId);
            props.onChangeLeftHand(preset.leftHandItemId);
            if (hasCharacter) {
              props.onApply(
                applyDebugSurvivorEquipment(props.soloState, props.characterId, {
                  rightHandItemId: preset.rightHandItemId,
                  leftHandItemId: preset.leftHandItemId,
                }),
              );
            }
          }}
        >
          {preset.label}
        </button>
      ))}
    </fieldset>
  );
}

function ArsenalActionButtons(props: ArsenalSandboxProps) {
  const hasCharacter = props.characterId.length > 0;
  return (
    <div className={styles.row}>
      <button
        type="button"
        className={styles.btnPrimary}
        disabled={!hasCharacter}
        data-testid="btn-debug-equip-hero"
        onClick={() => {
          if (!hasCharacter) return;
          props.onApply(
            applyDebugSurvivorEquipment(props.soloState, props.characterId, {
              rightHandItemId: props.rightHand,
              leftHandItemId: props.leftHand,
            }),
          );
        }}
      >
        Equipar no Herói
      </button>
      <button
        type="button"
        className={styles.btnStep}
        disabled={!hasCharacter}
        data-testid="btn-debug-clear-hands"
        onClick={() => {
          if (!hasCharacter) return;
          props.onChangeRightHand("");
          props.onChangeLeftHand("");
          props.onApply(
            applyDebugSurvivorEquipment(props.soloState, props.characterId, {
              rightHandItemId: "",
              leftHandItemId: "",
            }),
          );
        }}
      >
        Limpar Mãos
      </button>
    </div>
  );
}

function ArsenalSandboxSection(props: ArsenalSandboxProps) {
  const { match } = props.soloState;
  const previewStance = useMemo(
    () => resolveStudioEquipmentStance([props.rightHand, props.leftHand]),
    [props.rightHand, props.leftHand],
  );
  return (
    <div className={styles.section} data-testid="debug-arsenal-section">
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>Arsenal / Armas (3D)</h3>
        <span className={styles.miniBadge}>{EQUIPMENT_STANCE_LABELS[previewStance]}</span>
      </div>
      <label className={styles.field}>
        Sobrevivente
        <select
          className={styles.select}
          aria-label="Selecionar sobrevivente para equipar"
          value={props.characterId}
          onChange={(e) => {
            props.onChangeCharacter(e.target.value);
          }}
        >
          {match.participants.map((p) => (
            <option key={p.characterId} value={p.characterId}>
              {p.playerId === match.activePlayerId ? "★ " : ""}
              {match.characterDefinitions[p.characterId]?.name ?? p.displayName}
            </option>
          ))}
        </select>
      </label>
      <ArsenalPresetPills {...props} />
      <ArsenalHandSelect
        label="Mão Direita / Arma Principal"
        ariaLabel="Equipamento da mão direita no tabuleiro 3D"
        value={props.rightHand}
        onChange={props.onChangeRightHand}
      />
      <ArsenalHandSelect
        label="Mão Esquerda / Escudo / Item"
        ariaLabel="Equipamento da mão esquerda no tabuleiro 3D"
        value={props.leftHand}
        onChange={props.onChangeLeftHand}
      />
      <ArsenalActionButtons {...props} />
    </div>
  );
}

function DrawerCollapsedToggle({
  round,
  onOpen,
}: {
  readonly round: number;
  readonly onOpen: () => void;
}) {
  return (
    <div className={styles.dockWrap}>
      <button
        type="button"
        className={styles.togglePill}
        onClick={onOpen}
        aria-label="Abrir painel Debug Loop 3D"
      >
        <Sparkles size={14} aria-hidden="true" />
        Debug Loop 3D · R{round}
      </button>
    </div>
  );
}

export function DebugDirectorDrawer(props: DebugDirectorDrawerProps) {
  const c = useDebugDirectorController(props);
  if (!c.isOpen) {
    return (
      <DrawerCollapsedToggle
        round={props.soloState.match.round}
        onOpen={() => {
          c.setIsOpen(true);
        }}
      />
    );
  }
  return (
    <aside className={styles.dockWrap} aria-label="Painel Debug do Gameplay Loop 3D">
      <div className={styles.drawer}>
        <DrawerHeaderAndTabs
          round={props.soloState.match.round}
          invariants={c.invariants}
          activeTab={c.activeTab}
          drawPileLength={props.soloState.zombieDeck.drawPile.length}
          undoCount={props.undoCount ?? 0}
          redoCount={props.redoCount ?? 0}
          onUndo={props.onUndo}
          onRedo={props.onRedo}
          onClose={() => {
            c.setIsOpen(false);
          }}
          onSelectTab={c.setActiveTab}
        />
        <DrawerActiveTabBody
          soloState={props.soloState}
          c={c}
          arsenalSection={
            <ArsenalSandboxSection
              soloState={props.soloState}
              characterId={c.derived.effectiveArsenalCharacterId}
              rightHand={c.arsenalRightHand}
              leftHand={c.arsenalLeftHand}
              onChangeCharacter={c.setArsenalCharacterId}
              onChangeRightHand={c.setArsenalRightHand}
              onChangeLeftHand={c.setArsenalLeftHand}
              onApply={c.applyAndNotify}
            />
          }
        />
      </div>
    </aside>
  );
}
