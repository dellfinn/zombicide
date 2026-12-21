import type { ReactNode } from "react";
import type { SoloMatchState } from "../../../../../packages/engine/singleplayer";
import { QuickSpawnerSection } from "./DebugDirectorSpawner";
import { DeckTabPanel, LoopTabPanel, SurvivorsSandboxSection } from "./DebugDirectorTabs";
import type { useDebugDirectorController } from "./useDebugDirectorDerived";
import styles from "./DebugDirectorDrawer.module.css";

type Controller = ReturnType<typeof useDebugDirectorController>;

function buildSpawnerProps(soloState: SoloMatchState, c: Controller) {
  return {
    soloState,
    targetZoneId: c.derived.targetZoneId,
    activeSurvivorZoneId: c.derived.activeSurvivorZoneId,
    enemiesInTargetZone: c.derived.enemiesInTargetZone,
    zoneOptions: c.derived.zoneOptions,
    survivorLocations: c.derived.survivorLocations,
    spawnEnemyType: c.spawnEnemyType,
    spawnCount: c.spawnCount,
    showNoiseControls: true,
    onSelectZone: c.setManualZone,
    onChangeEnemyType: c.setSpawnEnemyType,
    onChangeSpawnCount: c.setSpawnCount,
    onApply: c.applyAndNotify,
  };
}

function DeckTabWrapper({
  soloState,
  c,
}: {
  readonly soloState: SoloMatchState;
  readonly c: Controller;
}) {
  const handleSelectFilter = (filter: typeof c.cardFilter, firstId: string | null) => {
    c.setCardFilter(filter);
    if (firstId !== null) c.setSelectedCardId(firstId);
  };
  return (
    <DeckTabPanel
      soloState={soloState}
      highestDangerLevel={c.invariants.highestDangerLevel}
      targetZoneId={c.derived.targetZoneId}
      cardFilter={c.cardFilter}
      selectedCardId={c.selectedCardId}
      allZombieCards={c.derived.allZombieCards}
      filteredCards={c.filteredCards}
      onSelectCard={c.setSelectedCardId}
      onApply={c.applyAndNotify}
      onSelectFilter={handleSelectFilter}
    />
  );
}

function DrawerTabContent({
  soloState,
  c,
  arsenalSection,
}: {
  readonly soloState: SoloMatchState;
  readonly c: Controller;
  readonly arsenalSection: ReactNode;
}) {
  const spawnerProps = buildSpawnerProps(soloState, c);
  if (c.activeTab === "loop") {
    return (
      <LoopTabPanel
        soloState={soloState}
        activePreset={c.activePreset}
        spawnerProps={spawnerProps}
        onApply={c.applyAndNotify}
        onSelectPreset={c.handleSelectPreset}
      />
    );
  }
  if (c.activeTab === "deck") {
    return <DeckTabWrapper soloState={soloState} c={c} />;
  }
  return (
    <>
      {arsenalSection}
      <QuickSpawnerSection {...spawnerProps} showNoiseControls />
      <SurvivorsSandboxSection
        soloState={soloState}
        targetZoneId={c.derived.targetZoneId}
        onApply={c.applyAndNotify}
      />
    </>
  );
}

export function DrawerActiveTabBody({
  soloState,
  c,
  arsenalSection,
}: {
  readonly soloState: SoloMatchState;
  readonly c: Controller;
  readonly arsenalSection: ReactNode;
}) {
  return (
    <div className={styles.drawerBody}>
      <output className={styles.feedbackBox} aria-live="polite">
        {c.lastFeedback}
      </output>
      <DrawerTabContent soloState={soloState} c={c} arsenalSection={arsenalSection} />
    </div>
  );
}
