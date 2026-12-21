import { X } from "../icons";
import { DANGER_LABELS_PT } from "./debugDirectorEquipment";
import type { DrawerTab, useDebugDirectorController } from "./useDebugDirectorDerived";
import styles from "./DebugDirectorDrawer.module.css";

interface DrawerHeaderAndTabsProps {
  readonly round: number;
  readonly invariants: ReturnType<typeof useDebugDirectorController>["invariants"];
  readonly activeTab: DrawerTab;
  readonly drawPileLength: number;
  readonly onClose: () => void;
  readonly onSelectTab: (tab: DrawerTab) => void;
}

function DrawerTopHeader({
  round,
  invariants,
  onClose,
}: Pick<DrawerHeaderAndTabsProps, "round" | "invariants" | "onClose">) {
  return (
    <div className={styles.drawerHeader}>
      <div className={styles.drawerTitleGroup}>
        <h2 className={styles.drawerTitle}>Debug Loop 3D</h2>
        <span className={styles.drawerSub}>
          Rodada {round} · Perigo {DANGER_LABELS_PT[invariants.highestDangerLevel]} · Baralho{" "}
          {invariants.zombieDeckTotal}/{invariants.zombieDeckExpected}{" "}
          {invariants.zombieDeckValid && invariants.poolValid ? "✓" : "⚠"}
        </span>
      </div>
      <button
        type="button"
        className={styles.iconBtn}
        onClick={onClose}
        title="Minimizar painel para ver o tabuleiro 3D completo"
      >
        <X size={12} aria-hidden="true" />
      </button>
    </div>
  );
}

export function DrawerHeaderAndTabs(props: DrawerHeaderAndTabsProps) {
  const tabs: readonly { readonly id: DrawerTab; readonly label: string }[] = [
    { id: "loop", label: "Fim de Turno" },
    { id: "deck", label: `Cartas (${props.drawPileLength})` },
    { id: "sandbox", label: "Tabuleiro 3D" },
  ];
  return (
    <>
      <DrawerTopHeader round={props.round} invariants={props.invariants} onClose={props.onClose} />
      <div className={styles.tabBar} role="tablist" aria-label="Seções do Debug Loop">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={props.activeTab === tab.id}
            className={`${styles.tabBtn} ${props.activeTab === tab.id ? styles.tabBtnActive : ""}`}
            onClick={() => {
              props.onSelectTab(tab.id);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </>
  );
}
