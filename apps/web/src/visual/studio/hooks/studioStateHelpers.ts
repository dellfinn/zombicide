import type { StudioRightTab } from "../studioCatalog";

export const FRAME_STEP_SEC = 1 / 30;

export function clampSeekTime(nextTime: number, durationSec: number): number {
  const safeDuration = Math.max(durationSec, 0);
  return Math.max(0, Math.min(nextTime, safeDuration));
}

export function resolveNextClipOnLoad(
  prevClip: string | null,
  clips: readonly { readonly name: string }[],
): string | null {
  if (clips.length === 0) return prevClip;
  if (
    prevClip !== null &&
    prevClip.length > 0 &&
    clips.some((c) => c.name.toLowerCase() === prevClip.toLowerCase())
  ) {
    return prevClip;
  }
  const idle = clips.find((c) => c.name.toLowerCase() === "repouso");
  return idle ? idle.name : clips[0].name;
}

export function resolveNextCycleClip(
  prevClip: string | null,
  clips: readonly { readonly name: string }[],
): string | null {
  if (clips.length === 0) return prevClip;
  const idx = clips.findIndex(
    (c) =>
      prevClip !== null && prevClip.length > 0 && c.name.toLowerCase() === prevClip.toLowerCase(),
  );
  const nextIdx = (idx + 1) % clips.length;
  return clips[nextIdx].name;
}

export function buildStudioDocumentTitle(modelLabel: string, activeTab: StudioRightTab): string {
  const tabSuffix =
    activeTab === "pipeline"
      ? " (Pipeline QA)"
      : activeTab === "simulator"
        ? " (Simulador Loop)"
        : activeTab === "vfx"
          ? " (Galeria VFX)"
          : "";
  return `Debug Studio 3D · ${modelLabel}${tabSuffix} — Vigília de Cinzas`;
}

export function isLoadoutPresetActive(
  preset: { readonly rightHandItem: string; readonly leftHandItem: string },
  rightHandItem: string,
  leftHandItem: string,
): boolean {
  return rightHandItem === preset.rightHandItem && leftHandItem === preset.leftHandItem;
}

export function formatActiveStanceLabel(stanceLabel: string, stance: string): string {
  return `${stanceLabel} (${stance})`;
}
