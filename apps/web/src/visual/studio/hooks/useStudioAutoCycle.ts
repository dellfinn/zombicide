import { useEffect } from "react";
import type { StudioModelTelemetry } from "../studioCatalog";
import { resolveNextCycleClip } from "./studioStateHelpers";

export function useStudioAutoCycleAndSpacebar(
  autoCycle: boolean,
  clips: StudioModelTelemetry["clips"],
  setSelectedClipName: React.Dispatch<React.SetStateAction<string | null>>,
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>,
): void {
  useEffect(() => {
    let timer: number | null = null;
    if (autoCycle && clips.length > 1) {
      timer = window.setInterval(() => {
        setSelectedClipName((prev) => resolveNextCycleClip(prev, clips));
        setIsPlaying(true);
      }, 2200);
    }
    return () => {
      if (timer !== null) window.clearInterval(timer);
    };
  }, [autoCycle, clips, setSelectedClipName, setIsPlaying]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [setIsPlaying]);
}
