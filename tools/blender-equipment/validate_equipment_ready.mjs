#!/usr/bin/env node
/**
 * Valida os 31 GLBs de staging em `previews/pipeline/generated/equipment_ready/`
 * simulando os contratos de:
 *   - tools/blender-equipment/tests/all_equipment_glb.test.mjs
 *   - tools/blender-equipment/tests/melee_defense_glb.test.mjs
 *   - tools/blender-equipment/tests/ranged_magic_items_glb.test.mjs
 *
 * Separa claramente:
 *   - Contratos geométricos/técnicos obrigatórios (GLB 2.0, < 300 KB, PBR, Draco,
 *     nós Cabo+Chama da tocha, eixos e origens canônicas)
 *   - Deltas esperados em relação a asserts legados de nomes de materiais procedurais
 *     (ex.: Mat_SteelOrc) ou faixas antigas em conflito com manifest.json.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const READY_DIR = path.join(REPO_ROOT, "previews/pipeline/generated/equipment_ready");
const MANIFEST_PATH = path.join(REPO_ROOT, "tools/image-generation/manifest.json");

const MAX_BYTES = 300 * 1024;
const MIN_BYTES = 10 * 1024;

function parseGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  const magic = buf.subarray(0, 4).toString("ascii");
  const version = buf.readUInt32LE(4);
  const declaredLen = buf.readUInt32LE(8);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of gltf.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      const posIdx = prim.attributes?.POSITION;
      if (posIdx === undefined) continue;
      const acc = gltf.accessors?.[posIdx];
      if (!acc?.min || !acc?.max) continue;
      for (let i = 0; i < 3; i += 1) {
        if (acc.min[i] < min[i]) min[i] = acc.min[i];
        if (acc.max[i] > max[i]) max[i] = acc.max[i];
      }
    }
  }
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  return {
    bytes: buf.length,
    kb: +(buf.length / 1024).toFixed(1),
    magic,
    version,
    declaredLen,
    gltf,
    min,
    max,
    size,
    nodeNames: (gltf.nodes ?? []).map((n) => n.name),
    materialNames: (gltf.materials ?? []).map((m) => m.name),
    extensionsUsed: gltf.extensionsUsed ?? [],
  };
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
const equipItems = manifest.assets.filter((a) => a.category === "equipamentos");

const failures = [];
const legacyDeltas = [];
const parsedById = new Map();

function check(cond, msg) {
  if (!cond) failures.push(msg);
}
function checkLegacy(cond, msg) {
  if (!cond) legacyDeltas.push(msg);
}

// 1. Contratos universais (31 itens)
for (const item of equipItems) {
  const filePath = path.join(READY_DIR, `${item.id}.glb`);
  if (!fs.existsSync(filePath)) {
    failures.push(`Ausente: ${item.id}.glb`);
    continue;
  }
  const p = parseGlb(filePath);
  parsedById.set(item.id, p);

  check(p.magic === "glTF" && p.version === 2, `${item.id}: cabeçalho GLB 2.0 inválido`);
  check(p.declaredLen === p.bytes, `${item.id}: tamanho declarado difere do real`);
  check(p.bytes > MIN_BYTES && p.bytes < MAX_BYTES, `${item.id}: tamanho ${p.kb} KB fora de (10 KB, 300 KB)`);
  check((p.gltf.meshes?.length ?? 0) >= 1, `${item.id}: sem malhas`);
  check((p.gltf.materials?.length ?? 0) >= 1, `${item.id}: sem materiais PBR`);
  check((p.gltf.images?.length ?? 0) >= 1, `${item.id}: sem texturas embutidas`);
  const hasBaseColor = (p.gltf.materials ?? []).some(
    (m) => m.pbrMetallicRoughness?.baseColorTexture !== undefined,
  );
  const hasNormal = (p.gltf.materials ?? []).some((m) => m.normalTexture !== undefined);
  check(hasBaseColor, `${item.id}: sem baseColorTexture PBR`);
  check(hasNormal, `${item.id}: sem normalTexture Sobel`);
  check(
    p.extensionsUsed.includes("KHR_draco_mesh_compression"),
    `${item.id}: sem compressão Draco`,
  );
  const exotic = p.extensionsUsed.filter(
    (e) => !["KHR_draco_mesh_compression", "EXT_texture_webp", "KHR_materials_emissive_strength"].includes(e),
  );
  check(exotic.length === 0, `${item.id}: extensões exóticas não permitidas: ${exotic.join(", ")}`);
}

// 2. Contrato `all_equipment_glb.test.mjs`
{
  const torch = parsedById.get("tocha");
  check(torch.nodeNames.includes("Cabo"), "tocha: nó Cabo ausente");
  check(torch.nodeNames.includes("Chama"), "tocha: nó Chama ausente");
  const hasEmissive = (torch.gltf.materials ?? []).some(
    (m) => Array.isArray(m.emissiveFactor) && m.emissiveFactor.some((v) => v > 0.5),
  );
  check(hasEmissive, "tocha: material emissive (>0.5) ausente na Chama");

  const swordLong = parsedById.get("espada-longa");
  check(swordLong.size[1] > 1.0 && swordLong.size[1] < 1.6, `espada-longa Y=${swordLong.size[1].toFixed(3)}m`);

  const shield = parsedById.get("escudo");
  check(shield.size[0] > 0.5 && shield.size[0] < 0.8, `escudo X=${shield.size[0].toFixed(3)}m`);
  check(shield.max[2] > 0.03, `escudo maxZ=${shield.max[2].toFixed(3)}m`);

  const longbow = parsedById.get("arco-longo");
  check(longbow.size[1] > 1.2 && longbow.size[1] < 1.7, `arco-longo Y=${longbow.size[1].toFixed(3)}m`);

  const arrow = parsedById.get("flecha");
  check(arrow.min[1] >= -0.02, `flecha minY=${arrow.min[1].toFixed(3)}m`);
  check(arrow.max[1] > 0.6, `flecha maxY=${arrow.max[1].toFixed(3)}m`);
}

// 3. Contratos geométricos canônicos por família
for (const id of ["adaga", "espada-curta", "espada", "espada-longa", "machado", "machado-duplo", "martelo"]) {
  const p = parsedById.get(id);
  check(p.min[1] < -0.04, `${id}: minY=${p.min[1].toFixed(3)} deve estender abaixo da empunhadura`);
  check(p.max[1] > 0.20, `${id}: maxY=${p.max[1].toFixed(3)} deve estender acima da empunhadura`);
  check(p.max[1] > Math.abs(p.min[1]), `${id}: lâmina (+Y) deve ser maior que cabo (-Y)`);
}

for (const id of ["arco-curto", "arco-longo"]) {
  const p = parsedById.get(id);
  check(p.min[1] < -0.4 && p.max[1] > 0.4, `${id}: deve se estender em ±Y`);
  check(p.min[0] < -0.1, `${id}: corda deve estar em -X (minX=${p.min[0].toFixed(3)})`);
}

for (const id of ["besta", "besta-de-mao", "besta-de-repeticao", "besta-orc"]) {
  const p = parsedById.get(id);
  check(p.min[1] < -0.05 && p.max[1] > 0.28, `${id}: disparo deve apontar +Y com empunhadura traseira`);
  check(p.size[0] > 0.25, `${id}: arco transversal deve cruzar ±X`);
}

{
  const shield = parsedById.get("escudo");
  check(shield.min[2] <= 0.02 && shield.max[2] >= 0.07, `escudo Z=[${shield.min[2].toFixed(3)}, ${shield.max[2].toFixed(3)}]`);
  check(Math.abs(shield.min[0] + shield.max[0]) < 0.02, "escudo simétrico em X");
  check(Math.abs(shield.min[1] + shield.max[1]) < 0.02, "escudo simétrico em Y");
}

for (const id of ["flecha", "virote"]) {
  const p = parsedById.get(id);
  check(p.min[1] >= -0.01 && p.max[1] > 0.30, `${id}: origem na cauda e ponta em +Y`);
}

// 4. Comparação informativa com asserts legados de melee_defense_glb.test.mjs & ranged_magic_items_glb.test.mjs
{
  const martelo = parsedById.get("martelo");
  checkLegacy(
    martelo.size[1] >= 0.64 && martelo.size[1] <= 0.88,
    `melee_defense_glb.test.mjs: martelo Y=${martelo.size[1].toFixed(3)}m vs faixa legada [0.64, 0.88] (manifest.json pede 1.12m)`,
  );
  const machado = parsedById.get("machado");
  checkLegacy(
    machado.max[2] > Math.abs(machado.min[2]) * 1.5,
    `melee_defense_glb.test.mjs: machado tem lâmina em +X (igual ao legado previews/equipamentos/machado.glb), enquanto teste antigo checava +Z`,
  );
  const placas = parsedById.get("armadura-de-placas");
  checkLegacy(
    placas.size[1] <= 0.78,
    `melee_defense_glb.test.mjs: armadura-de-placas Y=${placas.size[1].toFixed(3)}m vs faixa legada [0.50, 0.78] (manifest.json pede 0.82m)`,
  );
  const besta = parsedById.get("besta");
  checkLegacy(
    besta.size[0] > 0.65,
    `ranged_magic_items_glb.test.mjs: besta X=${besta.size[0].toFixed(3)}m vs faixa legada >0.65m`,
  );
  const bestaOrc = parsedById.get("besta-orc");
  checkLegacy(
    bestaOrc.max[1] > 0.65,
    `ranged_magic_items_glb.test.mjs: besta-orc maxY=${bestaOrc.max[1].toFixed(3)}m vs faixa legada >0.65m`,
  );
  const flecha = parsedById.get("flecha");
  checkLegacy(
    flecha.max[1] >= 0.65 && flecha.max[1] <= 0.76,
    `ranged_magic_items_glb.test.mjs: flecha maxY=${flecha.max[1].toFixed(3)}m vs faixa legada [0.65, 0.76] (manifest.json pede 0.78m)`,
  );
  const virote = parsedById.get("virote");
  checkLegacy(
    virote.max[1] >= 0.38 && virote.max[1] <= 0.48,
    `ranged_magic_items_glb.test.mjs: virote maxY=${virote.max[1].toFixed(3)}m vs faixa legada [0.38, 0.48] (manifest.json pede 0.36m)`,
  );
  legacyDeltas.push(
    "ranged_magic_items_glb.test.mjs: nomes de materiais procedurais legados (Mat_FeatherCream, Mat_SteelOrc, Mat_RopeHemp, Mat_ParchmentSpell, etc.) não se aplicam a malhas PBR texturizadas do Hunyuan3D.",
  );
}

console.log(`Validated ${parsedById.size}/${equipItems.length} staged GLBs in ${READY_DIR}`);
console.log(`Mandatory contract failures: ${failures.length}`);
for (const f of failures) console.log(`  [FAIL] ${f}`);
console.log(`Legacy procedural test deltas (for review before promotion): ${legacyDeltas.length}`);
for (const d of legacyDeltas) console.log(`  [DELTA] ${d}`);

process.exit(failures.length > 0 ? 1 : 0);
