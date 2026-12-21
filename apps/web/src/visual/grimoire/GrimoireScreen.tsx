import { useCallback, useMemo, useState } from "react";
import { ScrollText, Shield, Skull, Swords, Users } from "../icons";
import { OrnateTabs, ScreenBackdrop, screenKitStyles, type OrnateTabItem } from "../ui/screenKit";
import { GRIMOIRE_CATALOG_COUNTS } from "./catalogCounts";
import { buildGrimoireEquipmentEntries } from "./lightweightData";
import { BestiaryTab } from "./tabs/BestiaryTab";
import { EquipmentTab } from "./tabs/EquipmentTab";
import { ExpansionsTab } from "./tabs/ExpansionsTab";
import { RulesTab } from "./tabs/RulesTab";
import { SurvivorsTab } from "./tabs/SurvivorsTab";
import { useRenderCounter } from "../../perf/renderProfiler";
import type { GrimoireTab } from "./types";

export interface GrimoireScreenProps {
  readonly onBackHome: () => void;
  readonly onOpenLegacy2D?: () => void;
}

export function GrimoireScreen({ onBackHome, onOpenLegacy2D }: GrimoireScreenProps) {
  useRenderCounter("GrimoireScreen");
  const baseUrl = import.meta.env.BASE_URL ?? "/";
  const equipmentEntries = useMemo(() => buildGrimoireEquipmentEntries(baseUrl), [baseUrl]);

  const [activeTab, setActiveTab] = useState<GrimoireTab>("equipment");
  const [enemyCount, setEnemyCount] = useState<number>(GRIMOIRE_CATALOG_COUNTS.enemies);
  const [survivorCount, setSurvivorCount] = useState<number>(GRIMOIRE_CATALOG_COUNTS.survivors);
  const [expansionCount, setExpansionCount] = useState<number>(GRIMOIRE_CATALOG_COUNTS.expansions);
  const [survivorJumpQuery, setSurvivorJumpQuery] = useState("");
  const [enemyJumpQuery, setEnemyJumpQuery] = useState("");

  const tabs = useMemo<readonly OrnateTabItem<GrimoireTab>[]>(
    () => [
      {
        id: "equipment",
        label: "Equipamentos",
        badge: equipmentEntries.length,
        icon: <Swords size={14} aria-hidden="true" />,
      },
      {
        id: "zombies",
        label: "Zumbis",
        badge: enemyCount,
        icon: <Skull size={14} aria-hidden="true" />,
      },
      {
        id: "survivors",
        label: "Sobreviventes",
        badge: survivorCount,
        icon: <Users size={14} aria-hidden="true" />,
      },
      {
        id: "expansions",
        label: "Expansões e Manuais",
        badge: expansionCount,
        icon: <ScrollText size={14} aria-hidden="true" />,
      },
      {
        id: "rules",
        label: "Guia de Regras",
        icon: <Shield size={14} aria-hidden="true" />,
      },
    ],
    [equipmentEntries.length, enemyCount, survivorCount, expansionCount],
  );

  const handleTabChange = useCallback((next: GrimoireTab) => {
    if (next !== "survivors") setSurvivorJumpQuery("");
    if (next !== "zombies") setEnemyJumpQuery("");
    setActiveTab(next);
  }, []);

  const handleJumpToBoxSurvivors = useCallback((boxName: string) => {
    setSurvivorJumpQuery(boxName);
    setActiveTab("survivors");
  }, []);

  const handleJumpToBoxEnemies = useCallback((boxName: string) => {
    setEnemyJumpQuery(boxName);
    setActiveTab("zombies");
  }, []);

  return (
    <ScreenBackdrop
      title="Grimório e Acervo"
      eyebrow="Vigília de Cinzas — Compêndio"
      backLabel="Home"
      onBack={onBackHome}
      headerRight={
        onOpenLegacy2D ? (
          <button type="button" className={screenKitStyles.btnSecondary} onClick={onOpenLegacy2D}>
            <Shield size={14} aria-hidden="true" />
            Scanner 2D Legado
          </button>
        ) : null
      }
    >
      <div style={{ display: "flex", justifyContent: "center" }}>
        <OrnateTabs
          tabs={tabs}
          activeId={activeTab}
          onChange={handleTabChange}
          ariaLabel="Seções do Grimório"
        />
      </div>

      {activeTab === "equipment" ? <EquipmentTab entries={equipmentEntries} /> : null}

      {activeTab === "zombies" ? (
        <BestiaryTab
          baseUrl={baseUrl}
          initialQuery={enemyJumpQuery}
          onCountLoaded={setEnemyCount}
        />
      ) : null}

      {activeTab === "survivors" ? (
        <SurvivorsTab
          baseUrl={baseUrl}
          initialQuery={survivorJumpQuery}
          onCountLoaded={setSurvivorCount}
        />
      ) : null}

      {activeTab === "expansions" ? (
        <ExpansionsTab
          onJumpToSurvivors={handleJumpToBoxSurvivors}
          onJumpToEnemies={handleJumpToBoxEnemies}
          onCountLoaded={setExpansionCount}
        />
      ) : null}

      {activeTab === "rules" ? <RulesTab /> : null}
    </ScreenBackdrop>
  );
}
