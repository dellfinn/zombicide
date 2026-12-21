import { useCallback, useEffect, useMemo, useState } from "react";
import {
  buildStudioUrl,
  getStudioModelById,
  parseStudioTabFromSearch,
  type StudioModelEntry,
  type StudioRightTab,
} from "../studioCatalog";
import { buildStudioDocumentTitle } from "./studioStateHelpers";

export interface UseStudioSelectionResult {
  readonly selectedModelId: string;
  readonly selectedModel: StudioModelEntry;
  readonly activeTab: StudioRightTab;
  readonly setActiveTab: (tab: StudioRightTab) => void;
  readonly selectModel: (modelId: string) => StudioModelEntry;
}

export function useStudioSelection(initialModelId?: string | null): UseStudioSelectionResult {
  const [selectedModelId, setSelectedModelId] = useState<string>(
    () => getStudioModelById(initialModelId).id,
  );
  const [activeTab, setActiveTab] = useState<StudioRightTab>(() =>
    typeof window !== "undefined" ? parseStudioTabFromSearch(window.location.search) : "inspector",
  );

  const selectedModel = useMemo(() => getStudioModelById(selectedModelId), [selectedModelId]);

  // Sincroniza URL (?modelo=<id>&aba=pipeline) ao trocar personagem ou aba
  useEffect(() => {
    if (typeof window === "undefined") return;
    const targetUrl = buildStudioUrl(selectedModel.id, activeTab);
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== targetUrl) {
      window.history.replaceState(
        { studio: true, modelId: selectedModel.id, tab: activeTab },
        "",
        targetUrl,
      );
    }
    document.title = buildStudioDocumentTitle(selectedModel.label, activeTab);
  }, [selectedModel.id, selectedModel.label, activeTab]);

  const selectModel = useCallback((modelId: string) => {
    const next = getStudioModelById(modelId);
    setSelectedModelId(next.id);
    return next;
  }, []);

  return {
    selectedModelId,
    selectedModel,
    activeTab,
    setActiveTab,
    selectModel,
  };
}
