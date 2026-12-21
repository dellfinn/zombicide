import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  FRAME_STEP_SEC,
  buildStudioDocumentTitle,
  clampSeekTime,
  formatActiveStanceLabel,
  isLoadoutPresetActive,
  resolveNextClipOnLoad,
  resolveNextCycleClip,
} from "../hooks/studioStateHelpers.ts";

describe("DebugStudio — decomposição em hooks/subcomponentes e helpers puros", () => {
  it("preserva contratos públicos de DebugStudio.tsx e mantém a sidebar com filtros isolados", () => {
    const debugStudioSrc = readFileSync(
      fileURLToPath(new URL("../DebugStudio.tsx", import.meta.url)),
      "utf8",
    );
    const sidebarSrc = readFileSync(
      fileURLToPath(new URL("../components/StudioModelSidebar.tsx", import.meta.url)),
      "utf8",
    );

    assert.ok(debugStudioSrc.includes("export interface DebugStudioProps"));
    assert.ok(
      debugStudioSrc.includes("export interface StudioLoadoutPreset") ||
        debugStudioSrc.includes("export type { StudioLoadoutPreset }"),
    );
    assert.ok(debugStudioSrc.includes("export const STUDIO_LOADOUT_PRESETS"));
    assert.ok(debugStudioSrc.includes("export function DebugStudio"));
    assert.ok(debugStudioSrc.includes("useStudioSelection"));
    assert.ok(debugStudioSrc.includes("useStudioLoadout"));
    assert.ok(debugStudioSrc.includes("useStudioAnimationState"));
    assert.ok(debugStudioSrc.includes("useStudioViewportControls"));

    // Filtros de busca da sidebar ficam encapsulados em StudioModelSidebar para evitar re-render do palco 3D
    assert.ok(
      !debugStudioSrc.includes("searchQuery") && !debugStudioSrc.includes("categoryFilter"),
      "DebugStudio.tsx não deve manter estado de busca/categoria da sidebar na raiz",
    );
    assert.ok(
      sidebarSrc.includes("memo(") && sidebarSrc.includes("searchQuery"),
      "StudioModelSidebar.tsx deve ser memoizado e encapsular searchQuery",
    );
  });

  it("limita o tempo de seek dentro da duração do clipe e define passo de 30fps", () => {
    assert.equal(FRAME_STEP_SEC, 1 / 30);
    assert.equal(clampSeekTime(-1, 2.5), 0);
    assert.equal(clampSeekTime(1.2, 2.5), 1.2);
    assert.equal(clampSeekTime(5, 2.5), 2.5);
    assert.equal(clampSeekTime(1, 0), 0);
  });

  it("resolve corretamente o clipe inicial ao carregar telemetria e o próximo clipe no ciclo automático", () => {
    const clips = [{ name: "andar" }, { name: "Repouso" }, { name: "atacar" }];

    // Preserva clipe existente (case-insensitive)
    assert.equal(resolveNextClipOnLoad("repouso", clips), "repouso");
    assert.equal(resolveNextClipOnLoad("ATACAR", clips), "ATACAR");

    // Fallback para repouso quando clipe anterior não existe
    assert.equal(resolveNextClipOnLoad("magia", clips), "Repouso");

    // Fallback para o primeiro clipe quando repouso não existe
    assert.equal(resolveNextClipOnLoad("magia", [{ name: "andar" }, { name: "correr" }]), "andar");

    // Lista vazia mantém anterior
    assert.equal(resolveNextClipOnLoad("repouso", []), "repouso");

    // Ciclo automático avança circularmente
    assert.equal(resolveNextCycleClip("andar", clips), "Repouso");
    assert.equal(resolveNextCycleClip("Repouso", clips), "atacar");
    assert.equal(resolveNextCycleClip("atacar", clips), "andar");
    assert.equal(resolveNextCycleClip(null, clips), "andar");
  });

  it("formata título do documento por aba, detecta preset ativo e formata rótulo de postura", () => {
    assert.equal(
      buildStudioDocumentTitle("Ann", "inspector"),
      "Debug Studio 3D · Ann — Vigília de Cinzas",
    );
    assert.equal(
      buildStudioDocumentTitle("Samson", "pipeline"),
      "Debug Studio 3D · Samson (Pipeline QA) — Vigília de Cinzas",
    );
    assert.equal(
      buildStudioDocumentTitle("Clovis", "simulator"),
      "Debug Studio 3D · Clovis (Simulador Loop) — Vigília de Cinzas",
    );

    const preset = { rightHandItem: "espada", leftHandItem: "escudo" };
    assert.equal(isLoadoutPresetActive(preset, "espada", "escudo"), true);
    assert.equal(isLoadoutPresetActive(preset, "espada", ""), false);

    assert.equal(
      formatActiveStanceLabel("Espada + Escudo", "sword_shield"),
      "Espada + Escudo (sword_shield)",
    );
  });
});
