import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  STUDIO_EQUIPMENT_CATEGORIES,
  STUDIO_EQUIPMENT_GROUPS,
  STUDIO_EQUIPMENT_OPTIONS,
  getStudioEquipmentOption,
  resolveStudioEquipmentAssetId,
  resolveStudioEquipmentStance,
  resolveWeaponTestClip,
  type StudioEquipmentCategoryId,
  type StudioEquipmentId,
} from "../studioCatalog.ts";
import { EQUIPMENT_MANIFEST } from "../../assets/assetManifest.ts";

const REQUIRED_EQUIPMENT_BY_CATEGORY: Readonly<
  Record<StudioEquipmentCategoryId, readonly StudioEquipmentId[]>
> = {
  melee: ["adaga", "espada-curta", "espada", "espada-longa", "machado", "machado-duplo", "martelo"],
  ranged: ["arco-curto", "arco-longo", "besta", "besta-de-mao", "besta-de-repeticao", "besta-orc"],
  magic: [
    "pergaminho-feitico",
    "pergaminho-encantamento",
    "pergaminho",
    "grimorio",
    "grimorio-azul",
  ],
  defense: [
    "escudo",
    "tocha",
    "bilis-de-dragao",
    "armadura-de-couro",
    "cota-de-malha",
    "armadura-de-placas",
  ],
};

const REQUIRED_PRESET_LABELS = [
  "Desarmado",
  "Espada",
  "Espada + Escudo",
  "Espada Longa",
  "Adagas Duplas",
  "Machado",
  "Martelo",
  "Arco Curto",
  "Arco Longo",
  "Besta",
  "Besta de Mão",
  "Besta de Repetição",
  "Besta Orc",
  "Feitiço (Pergaminho)",
  "Tocha + Bile",
] as const;

describe("Debug UI Selector — Catálogo completo, presets e animação por armamento", () => {
  it("cobre todos os 24 equipamentos independentes da caixa base nas 4 categorias obrigatórias", () => {
    assert.deepEqual(
      STUDIO_EQUIPMENT_CATEGORIES.map((c) => c.label),
      ["Corpo a corpo", "Arcos & Bestas", "Magia & Pergaminhos", "Escudo & Itens"],
    );
    assert.equal(STUDIO_EQUIPMENT_GROUPS.length, 4);

    const allRequired = Object.values(REQUIRED_EQUIPMENT_BY_CATEGORY).flat();
    assert.equal(allRequired.length, 24);
    assert.equal(STUDIO_EQUIPMENT_OPTIONS.length, 24);

    for (const [category, expectedIds] of Object.entries(REQUIRED_EQUIPMENT_BY_CATEGORY)) {
      const group = STUDIO_EQUIPMENT_GROUPS.find((g) => g.id === category);
      assert.ok(group, `Grupo de categoria "${category}" deve existir`);
      for (const id of expectedIds) {
        const opt = getStudioEquipmentOption(id);
        assert.ok(opt, `Equipamento "${id}" deve estar presente em STUDIO_EQUIPMENT_OPTIONS`);
        assert.equal(
          opt.category,
          category,
          `Equipamento "${id}" deveria pertencer à categoria "${category}"`,
        );
        assert.ok(
          group.options.some((entry) => entry.id === id),
          `Equipamento "${id}" deve aparecer no grupo "${group.label}"`,
        );
      }
    }
  });

  it("resolve fallback seguro de asset GLB para todos os equipamentos (incluindo novos IDs isolados)", () => {
    for (const opt of STUDIO_EQUIPMENT_OPTIONS) {
      const resolved = resolveStudioEquipmentAssetId(opt.id);
      assert.ok(resolved, `Equipamento "${opt.id}" deve resolver um asset GLB válido`);
      assert.ok(
        resolved in EQUIPMENT_MANIFEST,
        `Asset resolvido "${resolved}" para "${opt.id}" deve existir em EQUIPMENT_MANIFEST`,
      );
    }

    // Novos IDs da Task 04 devem sempre resolver com segurança (direto ou fallback)
    assert.ok(resolveStudioEquipmentAssetId("espada-longa"));
    assert.ok(resolveStudioEquipmentAssetId("pergaminho-feitico"));
    assert.ok(resolveStudioEquipmentAssetId("pergaminho-encantamento"));
    assert.equal(resolveStudioEquipmentAssetId(""), null);
  });

  it("deriva postura e mapeia clipe de teste de animação corretamente por armamento", () => {
    // Corpo a corpo 1M e 2M
    assert.equal(resolveStudioEquipmentStance(["espada"]), "sword_1h");
    assert.equal(resolveStudioEquipmentStance(["adaga", "adaga"]), "sword_1h");
    assert.equal(resolveStudioEquipmentStance(["espada-longa"]), "heavy_2h");
    assert.equal(resolveStudioEquipmentStance(["machado-duplo"]), "heavy_2h");
    assert.equal(resolveStudioEquipmentStance(["martelo"]), "heavy_2h");
    assert.equal(resolveStudioEquipmentStance(["espada", "escudo"]), "sword_shield");

    // Arcos & Bestas
    assert.equal(resolveStudioEquipmentStance(["arco-curto"]), "bow");
    assert.equal(resolveStudioEquipmentStance(["arco-longo"]), "bow");
    assert.equal(resolveStudioEquipmentStance(["besta"]), "crossbow");
    assert.equal(resolveStudioEquipmentStance(["besta-de-mao"]), "crossbow");
    assert.equal(resolveStudioEquipmentStance(["besta-de-repeticao"]), "crossbow");
    assert.equal(resolveStudioEquipmentStance(["besta-orc"]), "crossbow");

    // Magia & Itens
    assert.equal(resolveStudioEquipmentStance(["pergaminho-feitico"]), "magic");
    assert.equal(resolveStudioEquipmentStance(["pergaminho-encantamento"]), "magic");
    assert.equal(resolveStudioEquipmentStance(["grimorio-azul"]), "magic");
    assert.equal(resolveStudioEquipmentStance(["tocha", "bilis-de-dragao"]), "magic");
    assert.equal(resolveStudioEquipmentStance([]), "unarmed");

    // Clipes genéricos no GLB atual
    const genericClips = ["repouso", "andar", "atacar", "magia", "morrer"];
    assert.equal(resolveWeaponTestClip(["espada"], genericClips).resolvedClip, "atacar");
    assert.equal(resolveWeaponTestClip(["espada-longa"], genericClips).resolvedClip, "atacar");
    assert.equal(resolveWeaponTestClip(["arco-longo"], genericClips).resolvedClip, "atacar");
    assert.equal(resolveWeaponTestClip(["besta-orc"], genericClips).resolvedClip, "atacar");
    assert.equal(
      resolveWeaponTestClip(["tocha", "bilis-de-dragao"], genericClips).resolvedClip,
      "atacar",
    );
    assert.equal(resolveWeaponTestClip(["pergaminho-feitico"], genericClips).resolvedClip, "magia");
    assert.equal(
      resolveWeaponTestClip(["pergaminho-encantamento"], genericClips).resolvedClip,
      "magia",
    );
    assert.equal(resolveWeaponTestClip(["grimorio"], genericClips).resolvedClip, "magia");
    assert.equal(resolveWeaponTestClip([], genericClips).resolvedClip, "atacar");

    // Quando o GLB tiver clipes especializados por postura (Task 03)
    const stanceClips = [
      "repouso",
      "atacar",
      "atacar_bow",
      "atacar_crossbow",
      "atacar_heavy_2h",
      "magia",
      "magia_magic",
    ];
    assert.equal(resolveWeaponTestClip(["arco-longo"], stanceClips).resolvedClip, "atacar_bow");
    assert.equal(resolveWeaponTestClip(["besta-orc"], stanceClips).resolvedClip, "atacar_crossbow");
    assert.equal(
      resolveWeaponTestClip(["espada-longa"], stanceClips).resolvedClip,
      "atacar_heavy_2h",
    );
    assert.equal(
      resolveWeaponTestClip(["pergaminho-feitico"], stanceClips).resolvedClip,
      "magia_magic",
    );
  });

  it("expõe todos os 15 presets obrigatórios, optgroups e botão Testar Animação da Arma em DebugStudio.tsx", () => {
    const debugStudioSrc = readFileSync(
      fileURLToPath(new URL("../DebugStudio.tsx", import.meta.url)),
      "utf8",
    );
    const loadoutBarSrc = readFileSync(
      fileURLToPath(new URL("../components/StudioLoadoutBar.tsx", import.meta.url)),
      "utf8",
    );
    const combinedStudioSrc = `${debugStudioSrc}\n${loadoutBarSrc}`;
    const viewportSrc = [
      readFileSync(fileURLToPath(new URL("../StudioViewport3D.tsx", import.meta.url)), "utf8"),
      readFileSync(
        fileURLToPath(new URL("../viewport/StudioCharacterStage.tsx", import.meta.url)),
        "utf8",
      ),
    ].join("\n");

    for (const label of REQUIRED_PRESET_LABELS) {
      assert.ok(
        debugStudioSrc.includes(`label: "${label}"`) ||
          debugStudioSrc.includes(`label: '${label}'`),
        `DebugStudio.tsx deve incluir o preset "${label}"`,
      );
    }

    assert.ok(
      combinedStudioSrc.includes("Testar Animação da Arma"),
      'DebugStudio deve exibir o botão "Testar Animação da Arma"',
    );
    assert.ok(
      combinedStudioSrc.includes('data-testid="btn-test-weapon-animation"'),
      'DebugStudio deve expor data-testid="btn-test-weapon-animation"',
    );
    assert.ok(
      combinedStudioSrc.includes("<optgroup"),
      "DebugStudio deve agrupar equipamentos por categoria com <optgroup>",
    );
    assert.ok(
      viewportSrc.includes("resolveStudioEquipmentAssetId"),
      "StudioViewport3D / StudioCharacterStage deve usar resolveStudioEquipmentAssetId para fallback seguro",
    );
    assert.ok(
      viewportSrc.includes("clipReplayVersion"),
      "StudioViewport3D / StudioCharacterStage deve suportar clipReplayVersion para reiniciar clipe ao testar arma",
    );
  });

  it("expõe seção Arsenal / Armas (3D) com equipar e limpar mãos em DebugDirectorDrawer.tsx", () => {
    const drawerSrc = readFileSync(
      fileURLToPath(new URL("../DebugDirectorDrawer.tsx", import.meta.url)),
      "utf8",
    );

    assert.ok(
      drawerSrc.includes("Arsenal / Armas (3D)"),
      'DebugDirectorDrawer.tsx deve incluir a seção "Arsenal / Armas (3D)" na aba Tabuleiro 3D',
    );
    assert.ok(
      drawerSrc.includes("applyDebugSurvivorEquipment"),
      "DebugDirectorDrawer.tsx deve exportar o helper applyDebugSurvivorEquipment",
    );
    assert.ok(
      drawerSrc.includes("Equipar no Herói"),
      'DebugDirectorDrawer.tsx deve ter o botão "Equipar no Herói"',
    );
    assert.ok(
      drawerSrc.includes("Limpar Mãos"),
      'DebugDirectorDrawer.tsx deve ter o botão "Limpar Mãos"',
    );
    assert.ok(
      drawerSrc.includes("STUDIO_EQUIPMENT_GROUPS"),
      "DebugDirectorDrawer.tsx deve reutilizar o catálogo categorizado STUDIO_EQUIPMENT_GROUPS",
    );
  });
});
