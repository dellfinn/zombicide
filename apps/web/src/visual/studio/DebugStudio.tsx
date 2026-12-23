import { useCallback, useMemo } from "react";
import { GameplayLoopSimulator } from "./GameplayLoopSimulator";
import { VfxGalleryView } from "./VfxGalleryView";
import { StudioTopBar } from "./components";
import { StudioWorkspaceContent } from "./components/StudioWorkspaceContent";
import {
  useStudioAnimationState,
  useStudioLoadout,
  useStudioSelection,
  useStudioViewportControls,
} from "./hooks";
import { resolveWeaponTestClip, type StudioLoadoutPreset } from "./studioCatalog";
import { useRenderCounter } from "../../perf/renderProfiler";
import styles from "./DebugStudio.module.css";

export interface DebugStudioProps {
  readonly initialModelId?: string | null;
  readonly onBack: () => void;
}

export type { StudioLoadoutPreset };

export const STUDIO_LOADOUT_PRESETS: readonly StudioLoadoutPreset[] = [
  {
    id: "unarmed",
    label: "Desarmado",
    rightHandItem: "",
    leftHandItem: "",
    expectedStance: "unarmed",
  },
  {
    id: "sword",
    label: "Espada",
    rightHandItem: "espada",
    leftHandItem: "",
    expectedStance: "sword_1h",
  },
  {
    id: "sword-shield",
    label: "Espada + Escudo",
    rightHandItem: "espada",
    leftHandItem: "escudo",
    expectedStance: "sword_shield",
  },
  {
    id: "longsword",
    label: "Espada Longa",
    rightHandItem: "espada-longa",
    leftHandItem: "",
    expectedStance: "heavy_2h",
  },
  {
    id: "dagger",
    label: "Adaga",
    rightHandItem: "adaga",
    leftHandItem: "",
    expectedStance: "sword_1h",
  },
  {
    id: "dual-daggers",
    label: "Adagas Duplas",
    rightHandItem: "adaga",
    leftHandItem: "adaga",
    expectedStance: "sword_1h",
  },
  {
    id: "axe",
    label: "Machado",
    rightHandItem: "machado",
    leftHandItem: "",
    expectedStance: "sword_1h",
  },
  {
    id: "hammer",
    label: "Martelo",
    rightHandItem: "martelo",
    leftHandItem: "",
    expectedStance: "heavy_2h",
  },
  {
    id: "short-bow",
    label: "Arco Curto",
    rightHandItem: "arco-curto",
    leftHandItem: "",
    expectedStance: "bow",
  },
  {
    id: "long-bow",
    label: "Arco Longo",
    rightHandItem: "arco-longo",
    leftHandItem: "",
    expectedStance: "bow",
  },
  {
    id: "crossbow",
    label: "Besta",
    rightHandItem: "besta",
    leftHandItem: "",
    expectedStance: "crossbow",
  },
  {
    id: "hand-crossbow",
    label: "Besta de Mão",
    rightHandItem: "besta-de-mao",
    leftHandItem: "",
    expectedStance: "crossbow",
  },
  {
    id: "repeating-crossbow",
    label: "Besta de Repetição",
    rightHandItem: "besta-de-repeticao",
    leftHandItem: "",
    expectedStance: "crossbow",
  },
  {
    id: "orc-crossbow",
    label: "Besta Orc",
    rightHandItem: "besta-orc",
    leftHandItem: "",
    expectedStance: "crossbow",
  },
  {
    id: "magic",
    label: "Magia",
    rightHandItem: "grimorio",
    leftHandItem: "",
    expectedStance: "magic",
  },
  {
    id: "spell-scroll",
    label: "Feitiço (Pergaminho)",
    rightHandItem: "pergaminho-feitico",
    leftHandItem: "",
    expectedStance: "magic",
  },
  {
    id: "torch-bile",
    label: "Tocha + Bile",
    rightHandItem: "tocha",
    leftHandItem: "bilis-de-dragao",
    expectedStance: "magic",
  },
];

function StudioStanceBadge({ label }: { readonly label: string }) {
  return (
    <div className={styles.statBox} aria-live="polite" data-testid="studio-active-stance">
      <span className={styles.statLabel}>Postura Derivada</span>
      <span className={styles.statValue}>Postura: {label}</span>
    </div>
  );
}

function useDebugStudioController(initialModelId: string | null | undefined) {
  const { selectedModel, activeTab, setActiveTab, selectModel } =
    useStudioSelection(initialModelId);
  const loadout = useStudioLoadout(selectedModel);
  const animation = useStudioAnimationState(selectedModel);
  const viewport = useStudioViewportControls();
  const { applyPreset, resetForModel: resetLoadout } = loadout;
  const { setIsPlaying, handleReplayClip, resetForModel: resetAnimation } = animation;

  const weaponTestResolution = useMemo(
    () => resolveWeaponTestClip(loadout.equippedItemIds, animation.availableClipNames),
    [loadout.equippedItemIds, animation.availableClipNames],
  );
  const handleTestWeaponAnimation = useCallback(() => {
    handleReplayClip(weaponTestResolution.resolvedClip);
  }, [handleReplayClip, weaponTestResolution.resolvedClip]);
  const handleSelectModel = useCallback(
    (modelId: string) => {
      resetLoadout(selectModel(modelId));
      resetAnimation();
    },
    [selectModel, resetLoadout, resetAnimation],
  );
  const handleApplyLoadoutPreset = useCallback(
    (preset: StudioLoadoutPreset) => {
      applyPreset(preset);
      setIsPlaying(true);
    },
    [applyPreset, setIsPlaying],
  );
  return {
    selectedModel,
    activeTab,
    setActiveTab,
    loadout,
    animation,
    viewport,
    weaponTestClip: weaponTestResolution.resolvedClip,
    handleTestWeaponAnimation,
    handleSelectModel,
    handleApplyLoadoutPreset,
  };
}

export function DebugStudio({ initialModelId, onBack }: DebugStudioProps) {
  useRenderCounter("DebugStudio");
  const c = useDebugStudioController(initialModelId);
  const { activeStance } = c.loadout;
  return (
    <main className={styles.studioShell} aria-label="Debug Studio 3D de Personagens e Animações">
      <StudioTopBar
        activeTab={c.activeTab}
        cameraPreset={c.viewport.cameraPreset}
        lightingPreset={c.viewport.lightingPreset}
        autoRotate={c.viewport.autoRotate}
        onBack={onBack}
        onSelectTab={c.setActiveTab}
        onSelectCameraPreset={c.viewport.selectCameraPreset}
        onSelectLightingPreset={c.viewport.setLightingPreset}
        onToggleAutoRotate={c.viewport.toggleAutoRotate}
        onResetCamera={c.viewport.resetCamera}
      />
      {c.activeTab === "simulator" ? (
        <GameplayLoopSimulator />
      ) : c.activeTab === "vfx" ? (
        <VfxGalleryView />
      ) : (
        <StudioWorkspaceContent
          activeTab={c.activeTab}
          selectedModel={c.selectedModel}
          activeStance={activeStance}
          loadout={c.loadout}
          loadoutPresets={STUDIO_LOADOUT_PRESETS}
          animation={c.animation}
          viewport={c.viewport}
          weaponTestClip={c.weaponTestClip}
          stanceBadge={<StudioStanceBadge label={c.loadout.activeStanceLabel} />}
          handleSelectModel={c.handleSelectModel}
          handleApplyLoadoutPreset={c.handleApplyLoadoutPreset}
          handleTestWeaponAnimation={c.handleTestWeaponAnimation}
        />
      )}
    </main>
  );
}
