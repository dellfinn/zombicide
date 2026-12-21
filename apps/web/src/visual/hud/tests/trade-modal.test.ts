import assert from "node:assert/strict";
import test from "node:test";

import { computeTradePreview } from "../tradeHelpers.ts";
import type { CharacterSheetViewModel } from "../types.ts";

function makeSheet(
  id: string,
  name: string,
  handsCount: number,
  backpackCount: number,
  hasArmor = false,
): CharacterSheetViewModel {
  return {
    characterId: id,
    name,
    controllerId: `solo-${id}`,
    zoneId: "t0:w",
    health: 3,
    maxHealth: 3,
    actionsRemaining: 2,
    xp: 2,
    dangerLevel: "blue",
    pressureLevel: 0,
    isActiveTurn: true,
    unlockedSkills: [],
    hands: Array.from({ length: handsCount }, (_, i) => ({
      instanceId: `${id}-hand-${i}`,
      definitionId: "short-sword",
      name: `Espada ${i + 1}`,
      category: "weapon" as const,
    })),
    backpack: Array.from({ length: backpackCount }, (_, i) => ({
      instanceId: `${id}-pack-${i}`,
      definitionId: "torch",
      name: `Tocha ${i + 1}`,
      category: "utility" as const,
    })),
    armor: hasArmor
      ? {
          instanceId: `${id}-armor`,
          definitionId: "chainmail",
          name: "Cota de Malha",
          category: "armor" as const,
        }
      : null,
    handCapacity: 2,
    backpackCapacity: 5,
    actions: [],
  };
}

test("computeTradePreview bloqueia envio sem nenhum item selecionado", () => {
  const clovis = makeSheet("clovis", "Clovis", 2, 5);
  const silas = makeSheet("silas", "Silas", 1, 1);

  const preview = computeTradePreview(clovis, silas, [], []);
  assert.equal(preview.canConfirm, false);
  assert.match(preview.blockReason ?? "", /Selecione ao menos 1 item/i);
});

test("computeTradePreview permite entrega unidirecional quando destinatário tem espaço", () => {
  const clovis = makeSheet("clovis", "Clovis", 2, 5);
  const silas = makeSheet("silas", "Silas", 1, 1);

  const preview = computeTradePreview(clovis, silas, ["clovis-pack-0"], []);
  assert.equal(preview.canConfirm, true);
  assert.equal(preview.blockReason, null);
  assert.equal(preview.actorUsedAfter, 6);
  assert.equal(preview.allyUsedAfter, 3);
});

test("computeTradePreview permite troca 1-por-1 mesmo com mochila e mãos cheias (7/7)", () => {
  const clovis = makeSheet("clovis", "Clovis", 2, 5);
  const silas = makeSheet("silas", "Silas", 2, 5);

  const preview = computeTradePreview(clovis, silas, ["clovis-hand-0"], ["silas-hand-0"]);
  assert.equal(preview.canConfirm, true);
  assert.equal(preview.actorUsedAfter, 7);
  assert.equal(preview.allyUsedAfter, 7);
});

test("computeTradePreview bloqueia quando Clovis está cheio (7/7) e tenta receber sem entregar", () => {
  const clovis = makeSheet("clovis", "Clovis", 2, 5);
  const silas = makeSheet("silas", "Silas", 1, 1);

  const preview = computeTradePreview(clovis, silas, [], ["silas-hand-0"]);
  assert.equal(preview.canConfirm, false);
  assert.match(preview.blockReason ?? "", /Clovis.*sem espaço/i);
});
