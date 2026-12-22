import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("DoorInstancedLayer aloca InstancedMesh por doorCount e nao pela referencia do array doors", () => {
  const source = readFileSync(
    fileURLToPath(new URL("../DoorInstancedLayer.tsx", import.meta.url)),
    "utf8",
  );
  assert.match(source, /const doorCount = doors\.length;/);
  assert.match(source, /\}, \[template, doorCount\]\);/);
  assert.equal(
    /new THREE\.InstancedMesh\([^)]+\)[\s\S]{0,600}\}, \[template, doors\]\);/.test(source),
    false,
  );
});

test("BoardDecalsLayer usa React.memo e estabiliza spawnZones/beaconZones por chave textual", () => {
  const source = readFileSync(
    fileURLToPath(new URL("../BoardDecalsLayer.tsx", import.meta.url)),
    "utf8",
  );
  assert.match(source, /export const BoardDecalsLayer = memo\(/);
  assert.match(source, /const spawnZonesKey = spawnZones\.join\(/);
  assert.match(source, /\[bounds, zoneBoundsById, spawnZonesKey, beaconZonesKey, seed\]/);
});

test("SurvivorIndicators mantem malhas e materiais montados com visible em vez de recriar a cada turno", () => {
  const source = readFileSync(
    fileURLToPath(new URL("../../survivors/SurvivorIndicators.tsx", import.meta.url)),
    "utf8",
  );
  assert.match(source, /visible=\{showSelectionRing\}/);
  assert.match(source, /visible=\{showActiveRing\}/);
  assert.equal(source.includes("{showActiveRing && ("), false);
  assert.equal(source.includes("{showSelectionRing && ("), false);
});
