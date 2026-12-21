import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { EQUIPMENT_STANCES, resolveWeaponClipName } from "../stanceResolver.ts";

const REPO_ROOT = fileURLToPath(new URL("../../../../../..", import.meta.url));
const ANIM_DIR = path.join(REPO_ROOT, "previews/animacoes");

const HERO_IDS = ["ann", "baldric", "clovis", "nelly", "samson", "silas"] as const;
const ZOMBIE_AND_NECRO_IDS = [
  "aberracao",
  "abominacao",
  "balofo",
  "balofo-monge",
  "corredor",
  "corredor-esguio",
  "lerda-touca",
  "lerda-vestido",
  "lerdo",
  "lerdo-guarda",
  "lerdo-tunica",
  "necromante",
] as const;

const REQUIRED_BASE_CLIPS = [
  "repouso",
  "andar",
  "correr",
  "atacar",
  "dano",
  "morrer",
  "abrir",
  "magia",
  "beber_pocao",
  "comer",
  "buscar",
] as const;

const REQUIRED_WEAPON_CLIPS = [
  "atacar_dagger",
  "atacar_dual_dagger",
  "atacar_great_sword",
  "atacar_axe",
  "atacar_hammer",
  "atacar_bow",
  "atacar_crossbow",
  "atacar_hand_crossbow",
  "atacar_torch",
  "magia_magic",
  "magia_scroll",
] as const;

interface GlbAnimationEntry {
  readonly name: string;
  readonly channels: unknown[];
  readonly samplers: unknown[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseGlbAnimations(raw: unknown): GlbAnimationEntry[] {
  if (!isRecord(raw) || !Array.isArray(raw.animations)) return [];
  const result: GlbAnimationEntry[] = [];
  for (const item of raw.animations) {
    if (!isRecord(item)) continue;
    if (
      typeof item.name === "string" &&
      Array.isArray(item.channels) &&
      Array.isArray(item.samplers)
    ) {
      result.push({ name: item.name, channels: item.channels, samplers: item.samplers });
    }
  }
  return result;
}

function extractGlbJsonChunk(rawText: string, filePath: string): string {
  assert.equal(rawText.startsWith("glTF"), true, `GLB inválido: ${filePath}`);
  const start = rawText.indexOf('{"asset"');
  assert.ok(start >= 0, `Chunk JSON ausente em ${filePath}`);
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < rawText.length; i += 1) {
    const ch = rawText[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return rawText.slice(start, i + 1);
    }
  }
  throw new Error(`Chunk JSON incompleto em ${filePath}`);
}

function readGlbAnimations(filePath: string): GlbAnimationEntry[] {
  const rawText = fs.readFileSync(filePath, "utf8");
  const jsonText = extractGlbJsonChunk(rawText, filePath);
  return parseGlbAnimations(JSON.parse(jsonText));
}

describe("stanceResolver GLB assets", () => {
  it("todos os 6 GLBs de animação dos heróis contêm os clipes base, de postura e dedicados por armamento", () => {
    const expectedStanceClips = EQUIPMENT_STANCES.flatMap((stance) => [
      `repouso_${stance}`,
      `andar_${stance}`,
      `correr_${stance}`,
      `atacar_${stance}`,
    ]);

    for (const heroId of HERO_IDS) {
      const glbPath = path.join(ANIM_DIR, `${heroId}.glb`);
      assert.equal(fs.existsSync(glbPath), true, `Arquivo ausente: ${glbPath}`);

      const animations = readGlbAnimations(glbPath);
      const clipMap = new Map(animations.map((a) => [a.name.toLowerCase(), a]));

      for (const clipName of REQUIRED_BASE_CLIPS) {
        const clip = clipMap.get(clipName);
        assert.ok(clip, `${heroId}.glb deveria conter o clipe base "${clipName}"`);
        assert.ok(clip.channels.length > 0, `${heroId}.glb clipe "${clipName}" sem channels`);
        assert.ok(clip.samplers.length > 0, `${heroId}.glb clipe "${clipName}" sem samplers`);
      }

      for (const clipName of expectedStanceClips) {
        const clip = clipMap.get(clipName);
        assert.ok(clip, `${heroId}.glb deveria conter o clipe de postura "${clipName}"`);
        assert.ok(clip.channels.length > 0, `${heroId}.glb clipe "${clipName}" sem channels`);
      }

      for (const clipName of REQUIRED_WEAPON_CLIPS) {
        const clip = clipMap.get(clipName);
        assert.ok(clip, `${heroId}.glb deveria conter o clipe de armamento "${clipName}"`);
        assert.ok(clip.channels.length > 0, `${heroId}.glb clipe "${clipName}" sem channels`);
      }
    }
  });

  it("preserva os 12 GLBs de zumbis e necromante válidos e compatíveis com fallback seguro", () => {
    for (const enemyId of ZOMBIE_AND_NECRO_IDS) {
      const glbPath = path.join(ANIM_DIR, `${enemyId}.glb`);
      assert.equal(fs.existsSync(glbPath), true, `Arquivo de inimigo ausente: ${glbPath}`);
      const animations = readGlbAnimations(glbPath);
      const names = animations.map((a) => a.name.toLowerCase());
      assert.ok(names.includes("repouso"), `${enemyId}.glb deve manter "repouso"`);
      assert.ok(names.includes("andar"), `${enemyId}.glb deve manter "andar"`);
      assert.ok(names.includes("atacar"), `${enemyId}.glb deve manter "atacar"`);
      assert.ok(names.includes("morrer"), `${enemyId}.glb deve manter "morrer"`);
      assert.equal(resolveWeaponClipName("ATTACKING", ["espada-longa"], names), "atacar");
      assert.equal(resolveWeaponClipName("IDLE", ["bow"], names), "repouso");
    }
  });
});
