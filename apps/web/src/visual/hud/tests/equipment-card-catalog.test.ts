import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_EQUIPMENT_ENTRIES,
  DEFAULT_ITEM_DEFINITIONS,
} from "../../../../../../packages/engine/scenarios/defaults.ts";
import {
  EQUIPMENT_CARD_ALIASES,
  EQUIPMENT_CARD_CATALOG,
  resolveEquipmentCardArt,
} from "../equipmentCardCatalog.ts";
import { DEMO_CHARACTER_SHEETS } from "../fixtures.ts";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "../../../../public");

const OFFICIAL_BLACK_PLAGUE_IDS = [
  "apples",
  "axe",
  "chainmail-armor",
  "crossbow",
  "dagger",
  "death-strike",
  "dragon-bile",
  "fireball",
  "great-sword",
  "hammer",
  "hand-crossbow",
  "healing",
  "inferno",
  "invisibility",
  "leather-armor",
  "lightning-bolt",
  "longbow",
  "mana-blast",
  "orcish-crossbow",
  "plate-armor",
  "plenty-of-arrows",
  "plenty-of-bolts",
  "repeating-crossbow",
  "repulse",
  "salted-meat",
  "shield",
  "short-bow",
  "short-sword",
  "speed",
  "sword",
  "torch",
  "water",
] as const;

test("catálogo de artes de equipamentos possui todos os 115 arquivos reais em apps/web/public/cards/equipment", () => {
  const entries = Object.values(EQUIPMENT_CARD_CATALOG);
  assert.equal(entries.length, 115);

  for (const entry of entries) {
    assert.ok(
      entry.imagePath.startsWith("/cards/equipment/"),
      `Caminho inesperado: ${entry.imagePath}`,
    );
    const diskPath = path.join(PUBLIC_DIR, entry.imagePath.replace(/^\/+/, ""));
    assert.ok(existsSync(diskPath), `Imagem ausente no disco: ${diskPath}`);
    assert.ok(statSync(diskPath).size > 0, `Imagem vazia no disco: ${diskPath}`);
  }
});

test("todos os 32 equipamentos oficiais de Black Plague existem no engine e resolvem por ID exato", () => {
  for (const id of OFFICIAL_BLACK_PLAGUE_IDS) {
    const def = DEFAULT_ITEM_DEFINITIONS[id];
    assert.ok(def !== undefined, `Equipamento oficial ausente em DEFAULT_ITEM_DEFINITIONS: ${id}`);

    const match = resolveEquipmentCardArt({
      definitionId: def.id,
      name: def.name,
      category: def.category,
    });
    assert.equal(
      match.matchedBy,
      "id",
      `Esperava match exato por ID para ${id}, obteve ${match.matchedBy}`,
    );
    assert.equal(match.entry.slug, id);
    assert.equal(match.entry.isBlackPlague, true);
  }
});

test("os 6 sobreviventes iniciais seguem exatamente as 6 cartas iniciais oficiais de Black Plague", () => {
  const startingCounts = new Map<string, number>();
  for (const charDef of DEFAULT_CHARACTER_CATALOG) {
    assert.equal(
      charDef.startingItemIds.length,
      1,
      `${charDef.id} deve começar com 1 equipamento inicial`,
    );
    for (const itemId of charDef.startingItemIds) {
      startingCounts.set(itemId, (startingCounts.get(itemId) ?? 0) + 1);
      const match = resolveEquipmentCardArt({ definitionId: itemId });
      assert.equal(match.matchedBy, "id");
      assert.equal(match.entry.isBlackPlague, true);
    }
  }

  assert.deepEqual(Object.fromEntries(startingCounts.entries()), {
    hammer: 1,
    "mana-blast": 1,
    "short-bow": 1,
    "short-sword": 3,
  });
});

test("baralho de busca oficial de Black Plague soma exatamente 59 cartas com artes válidas", () => {
  const totalCopies = DEFAULT_EQUIPMENT_ENTRIES.reduce((sum, entry) => sum + entry.copies, 0);
  assert.equal(totalCopies, 59);

  for (const entry of DEFAULT_EQUIPMENT_ENTRIES) {
    const match = resolveEquipmentCardArt({
      definitionId: entry.definition.id,
      name: entry.definition.name,
      category: entry.definition.category,
    });
    assert.equal(match.matchedBy, "id");
    assert.equal(match.entry.isBlackPlague, true);
  }
});

test("aliases legados e fixtures de demonstração resolvem para artes válidas do catálogo", () => {
  for (const [alias, expectedSlug] of Object.entries(EQUIPMENT_CARD_ALIASES)) {
    const match = resolveEquipmentCardArt({ definitionId: alias });
    assert.equal(
      match.entry.slug,
      expectedSlug,
      `Alias ${alias} deveria apontar para ${expectedSlug}`,
    );
  }

  for (const sheet of DEMO_CHARACTER_SHEETS) {
    const items = [...sheet.hands, ...(sheet.armor ? [sheet.armor] : []), ...sheet.backpack];
    for (const item of items) {
      const match = resolveEquipmentCardArt(item);
      assert.notEqual(
        match.matchedBy,
        "category_fallback",
        `Item de fixture ${item.definitionId} (${item.name}) não deveria cair em fallback genérico`,
      );
    }
  }
});
