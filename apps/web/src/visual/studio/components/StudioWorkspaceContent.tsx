import type { ReactNode } from "react";
import type { EquipmentStance } from "../../survivors/GltfSurvivorModel";
import type {
  UseStudioAnimationStateResult,
  UseStudioLoadoutResult,
  UseStudioViewportControlsResult,
} from "../hooks";
import type { StudioLoadoutPreset, StudioModelEntry, StudioRightTab } from "../studioCatalog";
import styles from "../DebugStudio.module.css";
import { StudioInspectorPanel } from "./StudioInspectorPanel";
import { StudioModelSidebar } from "./StudioModelSidebar";
import { StudioViewport } from "./StudioViewport";

export interface StudioWorkspaceContentProps {
  readonly activeTab: StudioRightTab;
  readonly selectedModel: StudioModelEntry;
  readonly activeStance: EquipmentStance;
  readonly loadout: UseStudioLoadoutResult;
  readonly loadoutPresets: readonly StudioLoadoutPreset[];
  readonly animation: UseStudioAnimationStateResult;
  readonly viewport: UseStudioViewportControlsResult;
  readonly weaponTestClip: string;
  readonly stanceBadge: ReactNode;
  readonly handleSelectModel: (modelId: string) => void;
  readonly handleApplyLoadoutPreset: (preset: StudioLoadoutPreset) => void;
  readonly handleTestWeaponAnimation: () => void;
}

function buildViewportProps(p: StudioWorkspaceContentProps) {
  return {
    model: p.selectedModel,
    selectedClipName: p.animation.selectedClipName,
    activeStance: p.activeStance,
    activeStanceLabel: p.loadout.activeStanceLabel,
    equippedItemIds: p.loadout.equippedItemIds,
    isPlaying: p.animation.isPlaying,
    forceLoop: p.animation.forceLoop,
    autoCycle: p.animation.autoCycle,
    playbackSpeed: p.animation.playbackSpeed,
    currentTimeSec: p.animation.currentTimeSec,
    durationSec: p.animation.durationSec,
    seekTimeSec: p.animation.seekTimeSec,
    seekVersion: p.animation.seekVersion,
    clipReplayVersion: p.animation.clipReplayVersion,
    telemetry: p.animation.telemetry,
    hidePresentationNodes: p.viewport.hidePresentationNodes,
    showBase: p.viewport.showBase,
    showGrid: p.viewport.showGrid,
    showSkeleton: p.viewport.showSkeleton,
    showWireframe: p.viewport.showWireframe,
    showBounds: p.viewport.showBounds,
    autoRotate: p.viewport.autoRotate,
    lightingPreset: p.viewport.lightingPreset,
    cameraPreset: p.viewport.cameraPreset,
    cameraResetVersion: p.viewport.cameraResetVersion,
    onTelemetryChange: p.animation.handleTelemetryChange,
    onPlaybackProgress: p.animation.handlePlaybackProgress,
    onClipEnded: p.animation.handleClipEnded,
    onTogglePlay: p.animation.togglePlay,
    onStepFrame: p.animation.handleStepFrame,
    onRestartClip: p.animation.handleRestartClip,
    onToggleForceLoop: p.animation.toggleForceLoop,
    onToggleAutoCycle: p.animation.toggleAutoCycle,
    onChangePlaybackSpeed: p.animation.setPlaybackSpeed,
    onScrub: p.animation.handleScrub,
  };
}

function buildInspectorProps(p: StudioWorkspaceContentProps) {
  return {
    activeTab: p.activeTab,
    selectedModel: p.selectedModel,
    selectedClipName: p.animation.selectedClipName,
    telemetry: p.animation.telemetry,
    availableClipSet: p.animation.availableClipSet,
    coverage: p.animation.coverage,
    loadoutPresets: p.loadoutPresets,
    rightHandItem: p.loadout.rightHandItem,
    leftHandItem: p.loadout.leftHandItem,
    activeStance: p.activeStance,
    weaponTestClip: p.weaponTestClip,
    stanceBadge: p.stanceBadge,
    showSkeleton: p.viewport.showSkeleton,
    showWireframe: p.viewport.showWireframe,
    showBounds: p.viewport.showBounds,
    showGrid: p.viewport.showGrid,
    showBase: p.viewport.showBase,
    hidePresentationNodes: p.viewport.hidePresentationNodes,
    onSelectModel: p.handleSelectModel,
    onSelectClip: p.animation.handleSelectClip,
    onSelectVisualState: p.animation.handleSelectVisualState,
    onApplyLoadoutPreset: p.handleApplyLoadoutPreset,
    onTestWeaponAnimation: p.handleTestWeaponAnimation,
    onChangeRightHand: p.loadout.setRightHandItem,
    onChangeLeftHand: p.loadout.setLeftHandItem,
    onClearLoadout: p.loadout.clearLoadout,
    onToggleSkeleton: p.viewport.toggleShowSkeleton,
    onToggleWireframe: p.viewport.toggleShowWireframe,
    onToggleBounds: p.viewport.toggleShowBounds,
    onToggleGrid: p.viewport.toggleShowGrid,
    onToggleBase: p.viewport.toggleShowBase,
    onToggleHidePresentationNodes: p.viewport.toggleHidePresentationNodes,
  };
}

export function StudioWorkspaceContent(props: StudioWorkspaceContentProps) {
  return (
    <div
      className={`${styles.workspace} ${props.activeTab === "pipeline" ? styles.workspacePipeline : ""}`}
    >
      <StudioModelSidebar
        selectedModelId={props.selectedModel.id}
        onSelectModel={props.handleSelectModel}
      />
      <StudioViewport {...buildViewportProps(props)} />
      <StudioInspectorPanel {...buildInspectorProps(props)} />
    </div>
  );
}
