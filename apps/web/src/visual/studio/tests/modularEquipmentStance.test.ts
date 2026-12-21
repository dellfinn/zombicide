import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  resolveEquipmentAttachment,
  type EquipmentAttachmentConfig,
} from "../../equipment/attachmentConfig.ts";
import type { EquipmentAssetId } from "../../assets/assetManifest.ts";

type EquipmentStance =
  | "unarmed"
  | "sword_1h"
  | "heavy_2h"
  | "sword_shield"
  | "bow"
  | "crossbow"
  | "magic";

const SWORD_1H_ITEMS = new Set(["espada", "espada-curta", "adaga", "machado"]);
const HEAVY_2H_ITEMS = new Set(["martelo", "machado-duplo"]);
const BOW_ITEMS = new Set(["arco-curto", "arco-longo"]);
const CROSSBOW_ITEMS = new Set(["besta", "besta-de-mao", "besta-de-repeticao", "besta-orc"]);
const MAGIC_ITEMS = new Set([
  "grimorio",
  "grimorio-azul",
  "pergaminho",
  "tocha",
  "bilis-de-dragao",
]);

function resolveEquipmentStance(equippedItemIds: readonly string[]): EquipmentStance {
  const items = equippedItemIds.map((id) => id.trim().toLowerCase()).filter(Boolean);
  if (items.length === 0) return "unarmed";
  if (items.some((id) => CROSSBOW_ITEMS.has(id))) return "crossbow";
  if (items.some((id) => BOW_ITEMS.has(id))) return "bow";
  if (items.some((id) => HEAVY_2H_ITEMS.has(id))) return "heavy_2h";
  if (items.includes("escudo")) return "sword_shield";
  if (items.some((id) => MAGIC_ITEMS.has(id))) return "magic";
  if (items.some((id) => SWORD_1H_ITEMS.has(id))) return "sword_1h";
  return "unarmed";
}

function resolveCollisionFreeLoadout(
  characterId: string,
  equippedItemIds: readonly EquipmentAssetId[],
): readonly { itemId: EquipmentAssetId; config: EquipmentAttachmentConfig }[] {
  const initial = equippedItemIds
    .slice(0, 2)
    .map((itemId, slotIndex) => ({
      itemId,
      config: resolveEquipmentAttachment(characterId, itemId, slotIndex),
    }))
    .filter((entry) => entry.config.visibleWhenEquipped);

  const occupied = new Set<string>();
  for (const entry of initial) {
    if (entry.config.handedness === "left" || entry.config.handedness === "right") {
      occupied.add(entry.config.boneName);
    }
  }

  const resolved: { itemId: EquipmentAssetId; config: EquipmentAttachmentConfig }[] = [];
  for (const entry of initial) {
    if (entry.config.handedness !== "either") {
      resolved.push(entry);
      continue;
    }
    let boneName = entry.config.boneName;
    if (occupied.has(boneName)) {
      boneName = boneName === "RightHand" ? "LeftHand" : "RightHand";
    }
    occupied.add(boneName);
    resolved.push(
      boneName === entry.config.boneName
        ? entry
        : { itemId: entry.itemId, config: Object.assign({}, entry.config, { boneName }) },
    );
  }
  return resolved;
}

const HERO_IDS = ["ann", "baldric", "clovis", "nelly", "samson", "silas"] as const;

const EXPECTED_PRESETS: readonly {
  readonly id: string;
  readonly label: string;
  readonly items: readonly string[];
  readonly expectedStance: EquipmentStance;
}[] = [
  { id: "unarmed", label: "Desarmado", items: [], expectedStance: "unarmed" },
  { id: "sword", label: "Espada", items: ["espada"], expectedStance: "sword_1h" },
  {
    id: "sword-shield",
    label: "Espada + Escudo",
    items: ["espada", "escudo"],
    expectedStance: "sword_shield",
  },
  { id: "bow", label: "Arco", items: ["arco-curto"], expectedStance: "bow" },
  { id: "dagger", label: "Adaga", items: ["adaga"], expectedStance: "sword_1h" },
  { id: "hammer", label: "Martelo", items: ["martelo"], expectedStance: "heavy_2h" },
  { id: "magic", label: "Magia", items: ["grimorio"], expectedStance: "magic" },
];

describe("Debug Studio — posturas e presets modulares de equipamento", () => {
  it("deriva EquipmentStance corretamente para todos os 7 presets e tipos de arma", () => {
    for (const preset of EXPECTED_PRESETS) {
      assert.equal(
        resolveEquipmentStance(preset.items),
        preset.expectedStance,
        `Preset ${preset.label} deveria derivar postura ${preset.expectedStance}`,
      );
    }

    assert.equal(resolveEquipmentStance(["besta-orc"]), "crossbow");
    assert.equal(resolveEquipmentStance(["besta-de-mao"]), "crossbow");
    assert.equal(resolveEquipmentStance(["arco-longo"]), "bow");
    assert.equal(resolveEquipmentStance(["machado-duplo"]), "heavy_2h");
    assert.equal(resolveEquipmentStance(["escudo"]), "sword_shield");
    assert.equal(resolveEquipmentStance(["escudo", "espada"]), "sword_shield");
    assert.equal(resolveEquipmentStance(["grimorio-azul"]), "magic");
    assert.equal(resolveEquipmentStance(["tocha"]), "magic");
    assert.equal(resolveEquipmentStance(["bilis-de-dragao"]), "magic");
    assert.equal(resolveEquipmentStance(["espada-curta"]), "sword_1h");
    assert.equal(resolveEquipmentStance(["machado"]), "sword_1h");
    assert.equal(resolveEquipmentStance(["armadura-de-placas"]), "unarmed");
  });

  it("garante que combinações duplas nunca colidam na mesma mão para nenhum herói", () => {
    const dualCombos: readonly (readonly [EquipmentAssetId, EquipmentAssetId])[] = [
      ["espada", "escudo"],
      ["escudo", "espada"],
      ["adaga", "adaga"],
      ["espada", "adaga"],
      ["machado", "escudo"],
    ];

    for (const heroId of HERO_IDS) {
      for (const combo of dualCombos) {
        const loadout = resolveCollisionFreeLoadout(heroId, combo);
        assert.equal(
          loadout.length,
          2,
          `${heroId} com [${combo.join(", ")}] deve resolver 2 itens visíveis`,
        );
        assert.notEqual(
          loadout[0].config.boneName,
          loadout[1].config.boneName,
          `Colisão de osso detectada para ${heroId} com [${combo.join(", ")}]: ambos em ${loadout[0].config.boneName}`,
        );
      }
    }
  });

  it("expõe os 7 presets rápidos e postura derivada no DebugStudio.tsx sem recarregar GLB no StudioViewport3D.tsx", async () => {
    const { fileURLToPath } = await import("node:url");
    const debugStudioSrc = readFileSync(
      fileURLToPath(new URL("../DebugStudio.tsx", import.meta.url)),
      "utf8",
    );
    const gltfLoaderSrc = readFileSync(
      fileURLToPath(new URL("../viewport/useStudioGltfLoader.ts", import.meta.url)),
      "utf8",
    );
    const stageSrc = readFileSync(
      fileURLToPath(new URL("../viewport/StudioCharacterStage.tsx", import.meta.url)),
      "utf8",
    );

    for (const preset of EXPECTED_PRESETS) {
      assert.ok(
        debugStudioSrc.includes(`label: "${preset.label}"`) ||
          debugStudioSrc.includes(`label: '${preset.label}'`) ||
          debugStudioSrc.includes(`label: "${preset.label} `),
        `DebugStudio.tsx deve expor o preset rápido "${preset.label}"`,
      );
    }
    assert.ok(
      debugStudioSrc.includes('data-testid="studio-active-stance"'),
      "DebugStudio.tsx deve exibir a postura ativa derivada",
    );
    assert.ok(
      debugStudioSrc.includes("activeStance={activeStance}"),
      "DebugStudio.tsx deve repassar activeStance para StudioViewport3D",
    );

    // O efeito de carregamento do GLB não pode depender de equippedItemIds ou activeStance
    const glbEffectMatch = gltfLoaderSrc.match(
      /loadModelWithAnimations\([\s\S]*?\}, \[([^\]]+)\]\)/,
    );
    assert.ok(glbEffectMatch, "Efeito de carregamento do GLB não encontrado");
    const glbDeps = glbEffectMatch[1];
    assert.ok(
      !glbDeps.includes("equippedItemIds") &&
        !glbDeps.includes("equippedKey") &&
        !glbDeps.includes("activeStance") &&
        !glbDeps.includes("effectiveStance"),
      `Troca de equipamento/postura não deve recarregar o GLB em useStudioGltfLoader.ts (deps: ${glbDeps})`,
    );
    assert.ok(
      stageSrc.includes("resolveEquipmentLoadoutWithFallback"),
      "StudioCharacterStage.tsx deve usar resolveEquipmentLoadoutWithFallback",
    );
    assert.ok(
      stageSrc.includes("crossFadeTo"),
      "StudioCharacterStage.tsx deve usar crossFadeTo ao alternar postura/clipe",
    );
  });
});
