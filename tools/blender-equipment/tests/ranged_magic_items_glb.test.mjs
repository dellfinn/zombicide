import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
const EQUIP_DIR = path.join(REPO_ROOT, "previews", "equipamentos");
const MAX_GLB_BYTES = 300 * 1024;

const EXPECTED_FILES = [
  "arco-curto.glb",
  "arco-longo.glb",
  "besta.glb",
  "besta-de-mao.glb",
  "besta-de-repeticao.glb",
  "besta-orc.glb",
  "pergaminho-feitico.glb",
  "pergaminho-encantamento.glb",
  "pergaminho.glb",
  "tocha.glb",
  "bilis-de-dragao.glb",
  "flecha.glb",
  "virote.glb",
  "agua.glb",
  "carne-seca.glb",
  "macas.glb",
];

function parseGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.length >= 28, `${path.basename(filePath)}: GLB too small`);

  const magic = buf.subarray(0, 4).toString("ascii");
  const version = buf.readUInt32LE(4);
  const declaredLength = buf.readUInt32LE(8);
  assert.equal(magic, "glTF", `${path.basename(filePath)}: invalid glTF magic header`);
  assert.equal(version, 2, `${path.basename(filePath)}: expected glTF version 2`);
  assert.equal(declaredLength, buf.length, `${path.basename(filePath)}: declared length mismatch`);

  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  assert.equal(jsonType, 0x4e4f534a, `${path.basename(filePath)}: first chunk must be JSON`);

  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));

  const binHeaderOffset = 20 + jsonLen;
  assert.ok(binHeaderOffset + 8 <= buf.length, `${path.basename(filePath)}: missing BIN chunk`);
  const binType = buf.readUInt32LE(binHeaderOffset + 4);
  assert.equal(binType, 0x004e4942, `${path.basename(filePath)}: second chunk must be BIN`);

  const posAccessors = (gltf.accessors ?? []).filter(
    (a) => a.type === "VEC3" && Array.isArray(a.min) && Array.isArray(a.max),
  );
  assert.ok(posAccessors.length > 0, `${path.basename(filePath)}: missing POSITION accessors with bounds`);

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const acc of posAccessors) {
    for (let i = 0; i < 3; i += 1) {
      assert.ok(Number.isFinite(acc.min[i]) && Number.isFinite(acc.max[i]), "non-finite bounds");
      if (acc.min[i] < min[i]) min[i] = acc.min[i];
      if (acc.max[i] > max[i]) max[i] = acc.max[i];
    }
  }
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];

  return {
    byteLength: buf.length,
    gltf,
    min,
    max,
    size,
    nodeNames: (gltf.nodes ?? []).map((n) => n.name),
    materialNames: (gltf.materials ?? []).map((m) => m.name),
  };
}

test("all 16 ranged, magic and item GLBs exist, pass glTF header checks, are < 300 KB and embed PBR textures", () => {
  for (const filename of EXPECTED_FILES) {
    const filePath = path.join(EQUIP_DIR, filename);
    assert.ok(fs.existsSync(filePath), `Missing expected GLB: ${filename}`);

    const parsed = parseGlb(filePath);
    assert.ok(
      parsed.byteLength > 1024 && parsed.byteLength < MAX_GLB_BYTES,
      `${filename}: size ${parsed.byteLength} bytes must be between 1 KB and 300 KB`,
    );
    assert.ok((parsed.gltf.meshes ?? []).length >= 1, `${filename}: must contain at least 1 mesh`);
    assert.ok((parsed.gltf.materials ?? []).length >= 1, `${filename}: must contain PBR materials`);
    assert.ok((parsed.gltf.images ?? []).length >= 1, `${filename}: must embed at least 1 PNG texture`);
    assert.ok(parsed.size[0] > 0 && parsed.size[1] > 0 && parsed.size[2] > 0, `${filename}: degenerate bounds`);
  }
});

test("bows follow grip-at-origin, ±Y limbs and -X bowstring orientation contract", () => {
  const shortBow = parseGlb(path.join(EQUIP_DIR, "arco-curto.glb"));
  assert.ok(shortBow.size[1] >= 0.9 && shortBow.size[1] <= 1.2, `arco-curto Y span=${shortBow.size[1]}`);
  assert.ok(shortBow.min[1] < -0.4 && shortBow.max[1] > 0.4, "arco-curto must span ±Y around grip");
  assert.ok(shortBow.min[0] < -0.1, "arco-curto bowstring must lie on -X");

  const longBow = parseGlb(path.join(EQUIP_DIR, "arco-longo.glb"));
  assert.ok(longBow.size[1] >= 1.35 && longBow.size[1] <= 1.65, `arco-longo Y span=${longBow.size[1]}`);
  assert.ok(longBow.size[1] > shortBow.size[1], "arco-longo must be taller than arco-curto");
  assert.ok(longBow.min[1] < -0.65 && longBow.max[1] > 0.65, "arco-longo must span ±Y around grip");
  assert.ok(longBow.min[0] < -0.15, "arco-longo bowstring must lie on -X");
});

test("crossbows follow rear-grip origin, +Y firing axis and card-faithful distinct silhouettes", () => {
  const classic = parseGlb(path.join(EQUIP_DIR, "besta.glb"));
  assert.ok(classic.min[1] < -0.1 && classic.max[1] > 0.45, "besta must fire along +Y with rear grip");
  assert.ok(classic.size[0] > 0.65, "besta prod must span ±X");

  const hand = parseGlb(path.join(EQUIP_DIR, "besta-de-mao.glb"));
  assert.ok(hand.size[0] < classic.size[0], "besta-de-mao must be more compact than besta");
  assert.ok(hand.min[1] < -0.08 && hand.max[1] > 0.30, "besta-de-mao firing axis +Y");
  assert.ok(hand.materialNames.includes("Mat_FeatherCream"), "besta-de-mao must include loaded double bolts");

  const repeating = parseGlb(path.join(EQUIP_DIR, "besta-de-repeticao.glb"));
  assert.ok(repeating.max[2] > 0.14, "besta-de-repeticao must include elevated magazine & cocking lever (+Z)");
  assert.ok(repeating.min[1] < -0.15 && repeating.max[1] > 0.45, "besta-de-repeticao firing axis +Y");

  const orc = parseGlb(path.join(EQUIP_DIR, "besta-orc.glb"));
  assert.ok(orc.max[1] > 0.65, "besta-orc must include protruding twin front melee blades (+Y)");
  assert.ok(orc.materialNames.includes("Mat_SteelOrc"), "besta-orc must use riveted weathered steel plates");
  assert.ok(orc.materialNames.includes("Mat_RopeHemp"), "besta-orc must include thick rope bindings");
});

test("spell & enchantment scrolls, torch, dragon bile, ammo and supplies satisfy faithful contracts", () => {
  const spell = parseGlb(path.join(EQUIP_DIR, "pergaminho-feitico.glb"));
  assert.ok(spell.materialNames.includes("Mat_ParchmentSpell"), "spell scroll needs crimson-rune parchment");
  assert.ok(spell.materialNames.includes("Mat_WaxCrimson"), "spell scroll needs crimson skull wax seal");

  for (const name of ["pergaminho-encantamento.glb", "pergaminho.glb"]) {
    const ench = parseGlb(path.join(EQUIP_DIR, name));
    assert.ok(ench.materialNames.includes("Mat_ParchmentEnchant"), `${name} needs enchantment parchment`);
    assert.ok(ench.materialNames.includes("Mat_TasselPurple"), `${name} needs purple cords/pendants`);
  }

  const torch = parseGlb(path.join(EQUIP_DIR, "tocha.glb"));
  assert.ok(torch.nodeNames.includes("Cabo"), "tocha must preserve Cabo node");
  assert.ok(torch.nodeNames.includes("Chama"), "tocha must separate emissive flame node Chama");
  const hasEmissive = (torch.gltf.materials ?? []).some(
    (m) => Array.isArray(m.emissiveFactor) && m.emissiveFactor.some((v) => v > 0.5),
  );
  assert.ok(hasEmissive, "tocha flame must carry emissiveFactor");

  const bile = parseGlb(path.join(EQUIP_DIR, "bilis-de-dragao.glb"));
  assert.ok(bile.materialNames.includes("Mat_CeramicBeige"), "bilis-de-dragao must be fluted beige ceramic");
  assert.ok(bile.materialNames.includes("Mat_RopeHemp"), "bilis-de-dragao must be wrapped in hemp rope");
  assert.ok(bile.materialNames.includes("Mat_ClothPale"), "bilis-de-dragao must have cloth-sealed neck");
  assert.ok(bile.size[1] >= 0.20 && bile.size[1] <= 0.30, `bilis-de-dragao height=${bile.size[1]}`);

  const arrow = parseGlb(path.join(EQUIP_DIR, "flecha.glb"));
  assert.ok(arrow.min[1] >= -0.01 && arrow.max[1] >= 0.65 && arrow.max[1] <= 0.76, "flecha tail at 0, tip +Y");

  const bolt = parseGlb(path.join(EQUIP_DIR, "virote.glb"));
  assert.ok(bolt.min[1] >= -0.01 && bolt.max[1] >= 0.38 && bolt.max[1] <= 0.48, "virote tail at 0, tip +Y");
  assert.ok(bolt.max[1] < arrow.max[1], "virote must be shorter than flecha");

  for (const supply of ["agua.glb", "carne-seca.glb", "macas.glb"]) {
    const parsed = parseGlb(path.join(EQUIP_DIR, supply));
    assert.ok(parsed.size[0] >= 0.08 && parsed.size[0] <= 0.35, `${supply} width out of handheld bounds`);
    assert.ok(parsed.size[1] >= 0.05 && parsed.size[1] <= 0.30, `${supply} height out of handheld bounds`);
  }
});
