#!/usr/bin/env node
/**
 * Gera e valida o Catálogo Unificado de Expansões, Manuais e Guias de Regras
 * cruzando:
 *   - catalogo-unificado-zombicide.csv
 *   - zombicide-manuais/referencia-regras-packs-sem-folheto.md
 *   - references/manuals/ (+ metadados PDFKit opcionais)
 *   - references/cards/clean/{survivors,enemies,equipment}.json
 *
 * Saídas:
 *   - docs/catalogo-unificado-validado.json
 *   - apps/web/src/visual/grimoire/unifiedExpansionCatalog.ts
 */

import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = "/Volumes/SSD/Projects/zombicide";
const CSV_PATH = path.join(REPO_ROOT, "catalogo-unificado-zombicide.csv");
const REF_MD_PATH = path.join(
  REPO_ROOT,
  "zombicide-manuais",
  "referencia-regras-packs-sem-folheto.md",
);
const MANUAIS_ROOT = path.join(REPO_ROOT, "zombicide-manuais");
const PDF_META_PATH = "/tmp/zombicide_pdf_meta.json";

const OUT_JSON = path.join(REPO_ROOT, "docs", "catalogo-unificado-validado.json");
const OUT_TS = path.join(
  REPO_ROOT,
  "apps",
  "web",
  "src",
  "visual",
  "grimoire",
  "unifiedExpansionCatalog.ts",
);

function parseCsvLine(line) {
  const fields = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

function parseCsv(rawText) {
  const lines = rawText
    .replaceAll("\r\n", "\n")
    .split("\n")
    .filter((l) => l.trim().length > 0);
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    const row = {};
    headers.forEach((h, idx) => {
      row[h.trim()] = (cols[idx] ?? "").trim();
    });
    return row;
  });
}

function slugify(text) {
  return text
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036F]/g, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "");
}

// Normalizações documentadas em LEIA-ME-catalogo-unificado.md
const CANONICAL_NAME_MAP = {
  "Fatty Bursters Box": "Fatty Bursters",
  "La Compagnia Della Forca": "La Compagnia della Forca",
  "Thundercats Pack 1": "ThunderCats Pack 1",
  "Thundercats Pack 2": "ThunderCats Pack 2",
  "Thundercats Pack 3": "ThunderCats Pack 3",
  "Special Guest Sean A Murray": "Special Guest Sean A. Murray",
};

// Resumos verificados em PT-BR dos 11 PDFs + caixa base Black Plague
const PDF_HIGHLIGHTS = {
  "Black Plague": [
    "Caixa básica medieval (10 missões, 6 sobreviventes, 71 cartas de equipamento e 54 cartas de zumbi).",
    "Introduz dashboards plásticos com slots de Mão/Corpo/Mochila, armaduras com rolagem de defesa, magias de combate/encantamento e Necromantes.",
  ],
  "Green Horde": [
    "Caixa básica independente (60 páginas, PDF digital selecionável): horda de Zumbis Orcs (causam mais dano) e mecânica de Horda acumulada fora do tabuleiro.",
    "Introduz Sebes (Hedges), Poças d’Água (Waterholes), Armas de Cerco (Trabuco / Trebuchet) e 10 novas missões.",
  ],
  "White Death": [
    "Caixa básica independente (56 páginas, PDF digital selecionável): cerco à fortaleza gelada com Muralhas/Ameias (Battlements & Ramparts), Caldeirão de Óleo Fervente e Corrupção.",
    "Introduz Guardas aliados comandáveis, baralhos dedicados de Abominações e Necromantes (Defilers) e 10 missões.",
  ],
  Wulfsburg: [
    "Expansão principal (24 páginas, PDF digital selecionável): 4 novos sobreviventes, Torres elevadas (linha de visão ampliada) e Armas Mágicas.",
    "Introduz Zombie Wolfz e Wolfbomination (3 ações por ativação) e 10 missões.",
  ],
  "Friends and Foes": [
    "Expansão principal (24 páginas, PDF digital selecionável): 4 sobreviventes, Familiares companheiros (animais controláveis com habilidades próprias) e Tainted Walkers.",
    "Traz Tainted Abomination, equipamentos inéditos e 10 missões.",
  ],
  "No Rest for the Wicked": [
    "Expansão de inimigos (8 páginas, PDF digital selecionável): Spectral Walkers (só morrem para Magia/Fogo de Dragão), Swarm of Ratz (ativação extra em enxame), Balista de cerco e Dragão Necromântico.",
  ],
  "Eternal Empire": [
    "Expansão principal de White Death (28 páginas, PDF digital selecionável): 6 novos sobreviventes, mecânica de Chi (Meditação, aprimoramento de armas, encantamentos e armaduras).",
    "Introduz Warden Brutes, God-Eater Abomination, Zonas de Gelo, Pontes, regras de K.O./R.I.P. e 10 missões.",
  ],
  "Horde Box": [
    "Livreto oficial de Stretch Goals de Green Horde (12 páginas, PDF digital selecionável): regras de todas as Abominações/Necromantes exclusivos do Kickstarter.",
    "Inclui também as regras oficiais dos Fatty Bursters (explodem ao morrer, ferindo tudo na zona).",
  ],
  "Fatty Bursters": [
    "Regras oficiais contidas no livreto da Horde Box (references/manuals/03-stretch-goals-kickstarter/Horde-Box_rules.pdf): Brutos explosivos que causam dano em área na zona ao serem eliminados.",
  ],
  "Rat King & Swamp Troll": [
    "Folheto oficial (4 páginas, PDF digital selecionável): Rat King (Necromante que comanda Swarm of Ratz) e Swamp Troll (Abominação regeneradora).",
  ],
  "Climbers & Terrorcotta Walkers": [
    "Folheto oficial (2 páginas, PDF digital selecionável): Climbers (escalam muralhas/ameias sem escada) e Terrorcotta Walkers (estátuas vivas que surgem em zonas especiais).",
  ],
  "Divine Beasts": [
    "Folheto oficial (2 páginas, PDF digital selecionável): 4 Abominações míticas (White Tiger, Black Tortoise, Vermilion Bird, Azure Dragon) com poderes únicos de campo.",
  ],
  "Zombie Bosses Abomination Pack": [
    "Scan de 4 páginas (somente imagem — requer OCR para extração textual automática): Abominotaur (destrói paredes/portas), Abominatroll e Blobination (Abominação ácida que derrete equipamentos).",
  ],
};

// Parseia todos os packs documentados em referencia-regras-packs-sem-folheto.md
function parseReferenceGuides(mdText) {
  const lines = mdText.replaceAll("\r\n", "\n").split("\n");
  const rawSections = [];
  let current = null;

  for (const line of lines) {
    const m = line.match(/^##\s+\d+\.\s+(.+)$/);
    if (m) {
      if (current) rawSections.push(current);
      current = { heading: m[1].trim(), lines: [] };
    } else if (/^##\s+(Lacunas gerais|Resumo de cobertura)/.test(line) || /^#\s+/.test(line)) {
      if (current) {
        rawSections.push(current);
        current = null;
      }
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) rawSections.push(current);

  return rawSections.map((sec) => {
    const body = sec.lines.join("\n").trim();
    const cleanTitle = sec.heading.replace(/\s*\([^)]*\)\s*$/, "").trim();
    const paragraphs = body
      .split(/\n\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const summary = (paragraphs[0] ?? "").replaceAll("**", "").replaceAll("\n", " ").slice(0, 320);
    const hasUnconfirmedGaps = /não confirmad|lacuna/i.test(body);
    const urlMatches = body.match(/https?:\/\/[^\s)>,]+/g) ?? [];
    const sources = [...new Set(urlMatches.map((u) => u.replace(/[.;,]+$/, "")))];

    // Quebra subseções (###) ou blocos curtos para leitura agradável na UI
    const subSections = [];
    let curSub = { heading: "Visão Geral", paragraphs: [] };
    for (const block of paragraphs) {
      if (/^\*\*Fontes?:?\*\*/i.test(block)) continue;
      const subMatch = block.match(/^###\s+(.+)$/);
      if (subMatch) {
        if (curSub.paragraphs.length > 0) subSections.push(curSub);
        curSub = { heading: subMatch[1].trim(), paragraphs: [] };
      } else {
        curSub.paragraphs.push(block);
      }
    }
    if (curSub.paragraphs.length > 0) subSections.push(curSub);

    return {
      rawHeading: sec.heading,
      cleanTitle,
      summary,
      hasUnconfirmedGaps,
      sources,
      sections: subSections,
    };
  });
}

function matchGuideToBox(boxName, guides) {
  const bNorm = slugify(boxName);
  if (bNorm === "npc-1" || bNorm === "npc-2") {
    return guides.find((g) => slugify(g.cleanTitle).includes("npc-1")) ?? null;
  }
  return (
    guides.find((g) => slugify(g.cleanTitle) === bNorm) ??
    guides.find((g) => slugify(g.rawHeading).startsWith(bNorm)) ??
    null
  );
}

function normalizeCategory(rawCat, origem) {
  if (rawCat === "Caixas Basicas") return "base_box";
  if (rawCat === "Expansoes Principais") return "main_expansion";
  if (rawCat === "Stretch Goals") return "stretch_goals";
  if (rawCat === "Inimigos") return "enemies_pack";
  if (rawCat === "Herois/Crossovers") return "heroes_crossover";
  if (origem.includes("imagens")) return "special_guest_promo";
  return "special_guest_promo";
}

function resolvePdfRelPath(obs) {
  const m = obs.match(/(manuais\/[^\s]+\.pdf)/);
  return m ? m[1] : null;
}

function main() {
  const csvRows = parseCsv(fs.readFileSync(CSV_PATH, "utf8"));
  const guides = parseReferenceGuides(fs.readFileSync(REF_MD_PATH, "utf8"));
  const pdfMetaList = fs.existsSync(PDF_META_PATH)
    ? JSON.parse(fs.readFileSync(PDF_META_PATH, "utf8"))
    : [];
  const pdfMetaByPath = new Map(pdfMetaList.map((p) => [p.relPath, p]));

  // Agrupa e normaliza as 72 linhas -> 71 caixas canônicas
  const byCanonical = new Map();
  for (const row of csvRows) {
    const rawItem = row.item;
    const canonicalName = CANONICAL_NAME_MAP[rawItem] ?? rawItem;
    const imgBoxName = row.nome_caixa_imagens.length > 0 ? row.nome_caixa_imagens : null;
    const survivorsCount = Math.trunc(Number(row.sobreviventes ?? "0")) || 0;
    const enemiesCount = Math.trunc(Number(row.inimigos ?? "0")) || 0;
    const equipmentCount = Math.trunc(Number(row.equipamentos ?? "0")) || 0;
    const totalImages = Math.trunc(Number(row.total_imagens ?? "0")) || 0;

    const existing = byCanonical.get(canonicalName);
    if (existing) {
      existing.counts.survivors += survivorsCount;
      existing.counts.enemies += enemiesCount;
      existing.counts.equipment += equipmentCount;
      existing.counts.totalImages += totalImages;
      if (rawItem !== canonicalName && !existing.aliases.includes(rawItem)) {
        existing.aliases.push(rawItem);
      }
      if (imgBoxName && imgBoxName !== canonicalName && !existing.aliases.includes(imgBoxName)) {
        existing.aliases.push(imgBoxName);
      }
      existing.alerts.push(
        "Entradas duplicadas da fonte fundidas (Sean A Murray / Sean A. Murray).",
      );
      continue;
    }

    const aliases = [];
    if (rawItem !== canonicalName) aliases.push(rawItem);
    if (imgBoxName && imgBoxName !== canonicalName && !aliases.includes(imgBoxName)) {
      aliases.push(imgBoxName);
    }

    const pdfRelPath = resolvePdfRelPath(row.arquivo_ou_observacao);
    const pdfExists = pdfRelPath ? fs.existsSync(path.join(MANUAIS_ROOT, pdfRelPath)) : false;
    const pdfMeta = pdfRelPath ? (pdfMetaByPath.get(pdfRelPath) ?? null) : null;
    const guide = matchGuideToBox(canonicalName, guides);

    let manualKind = "none";
    if (canonicalName === "Black Plague") {
      manualKind = "base_core";
    } else if (pdfRelPath && pdfExists) {
      manualKind = pdfMeta?.textSelectable === false ? "pdf_scan" : "pdf_digital";
    } else if (guide) {
      manualKind = "guide_ptbr";
    } else if (/sem folheto/i.test(row.status_manual)) {
      manualKind = "cards_only";
    }

    const category =
      canonicalName === "Black Plague"
        ? "base_box"
        : normalizeCategory(row.categoria_manual, row.origem);

    byCanonical.set(canonicalName, {
      id: slugify(canonicalName),
      name: canonicalName,
      aliases,
      origin: row.origem,
      category,
      manualStatus: row.status_manual,
      manualKind,
      notes: row.arquivo_ou_observacao,
      alerts: row.alerta ? [row.alerta] : [],
      counts: {
        survivors: survivorsCount,
        enemies: enemiesCount,
        equipment: equipmentCount,
        totalImages,
      },
      pdf: pdfRelPath
        ? {
            relPath: `zombicide-manuais/${pdfRelPath}`,
            exists: pdfExists,
            pages: pdfMeta?.pages ?? null,
            sizeMb: pdfMeta ? Number((pdfMeta.bytes / (1024 * 1024)).toFixed(2)) : null,
            textSelectable: pdfMeta?.textSelectable ?? null,
          }
        : null,
      highlights: PDF_HIGHLIGHTS[canonicalName] ?? [],
      guide: guide
        ? {
            title: guide.rawHeading,
            summary: guide.summary,
            hasUnconfirmedGaps: guide.hasUnconfirmedGaps,
            sources: guide.sources,
            sections: guide.sections,
          }
        : null,
    });
  }

  const catRank = {
    base_box: 0,
    main_expansion: 1,
    stretch_goals: 2,
    enemies_pack: 3,
    heroes_crossover: 4,
    special_guest_promo: 5,
  };

  const entries = [...byCanonical.values()].toSorted((a, b) => {
    if (a.name === "Black Plague") return -1;
    if (b.name === "Black Plague") return 1;
    const rDiff = (catRank[a.category] ?? 99) - (catRank[b.category] ?? 99);
    if (rDiff !== 0) return rDiff;
    return a.name.localeCompare(b.name, "pt-BR");
  });

  // Cross-validation summary
  const summary = {
    generatedAt: new Date().toISOString().slice(0, 10),
    totalBoxes: entries.length,
    csvRowsOriginal: csvRows.length,
    pdfCount: entries.filter((e) => e.pdf?.exists).length,
    uniquePdfFiles: new Set(entries.filter((e) => e.pdf?.exists).map((e) => e.pdf.relPath)).size,
    digitalTextPdfs: new Set(
      entries.filter((e) => e.pdf?.exists && e.pdf.textSelectable).map((e) => e.pdf.relPath),
    ).size,
    scanPdfsNeedingOcr: new Set(
      entries
        .filter((e) => e.pdf?.exists && e.pdf.textSelectable === false)
        .map((e) => e.pdf.relPath),
    ).size,
    boxesWithPtBrGuide: entries.filter((e) => e.guide !== null).length,
    boxesWithoutImages: entries.filter((e) => e.counts.totalImages === 0).map((e) => e.name),
    totalImagesCounted: entries.reduce((acc, e) => acc + e.counts.totalImages, 0),
    totalSurvivorsInCsv: entries.reduce((acc, e) => acc + e.counts.survivors, 0),
    totalEnemiesInCsv: entries.reduce((acc, e) => acc + e.counts.enemies, 0),
    totalEquipmentInCsv: entries.reduce((acc, e) => acc + e.counts.equipment, 0),
  };

  fs.writeFileSync(OUT_JSON, JSON.stringify({ summary, boxes: entries }, null, 2) + "\n", "utf8");

  const tsContent = `/**
 * Catálogo unificado e validado de caixas, expansões, manuais PDF e guias PT-BR do Zombicide Fantasy.
 * Gerado por scripts/build-unified-catalog.mjs a partir de:
 *   - catalogo-unificado-zombicide.csv (72 linhas normalizadas em 71 caixas canônicas)
 *   - references/manuals/ (11 PDFs verificados via PDFKit)
 *   - zombicide-manuais/referencia-regras-packs-sem-folheto.md (guias em PT-BR)
 */

export type UnifiedBoxCategory =
  | 'base_box'
  | 'main_expansion'
  | 'stretch_goals'
  | 'enemies_pack'
  | 'heroes_crossover'
  | 'special_guest_promo'

export type UnifiedManualKind =
  | 'base_core'
  | 'pdf_digital'
  | 'pdf_scan'
  | 'guide_ptbr'
  | 'cards_only'
  | 'none'

export interface UnifiedPdfMetadata {
  readonly relPath: string
  readonly exists: boolean
  readonly pages: number | null
  readonly sizeMb: number | null
  readonly textSelectable: boolean | null
}

export interface UnifiedGuideSection {
  readonly heading: string
  readonly paragraphs: readonly string[]
}

export interface UnifiedPackGuide {
  readonly title: string
  readonly summary: string
  readonly hasUnconfirmedGaps: boolean
  readonly sources: readonly string[]
  readonly sections: readonly UnifiedGuideSection[]
}

export interface UnifiedExpansionEntry {
  readonly id: string
  readonly name: string
  readonly aliases: readonly string[]
  readonly origin: string
  readonly category: UnifiedBoxCategory
  readonly manualStatus: string
  readonly manualKind: UnifiedManualKind
  readonly notes: string
  readonly alerts: readonly string[]
  readonly counts: {
    readonly survivors: number
    readonly enemies: number
    readonly equipment: number
    readonly totalImages: number
  }
  readonly pdf: UnifiedPdfMetadata | null
  readonly highlights: readonly string[]
  readonly guide: UnifiedPackGuide | null
}

export const UNIFIED_BOX_CATEGORY_LABELS: Readonly<Record<UnifiedBoxCategory, string>> = {
  base_box: 'Caixas Básicas',
  main_expansion: 'Expansões Principais',
  stretch_goals: 'Stretch Goals',
  enemies_pack: 'Packs de Inimigos',
  heroes_crossover: 'Heróis e Crossovers',
  special_guest_promo: 'Special Guests & Promos',
}

export const UNIFIED_MANUAL_KIND_LABELS: Readonly<Record<UnifiedManualKind, string>> = {
  base_core: 'Jogo Base Integrado',
  pdf_digital: 'PDF Oficial (Texto)',
  pdf_scan: 'PDF Scan (OCR)',
  guide_ptbr: 'Guia PT-BR',
  cards_only: 'Regras nas Cartas',
  none: 'Acervo de Imagens',
}

export const UNIFIED_CATALOG_SUMMARY = ${JSON.stringify(summary, null, 2)} as const

export const UNIFIED_EXPANSION_CATALOG: readonly UnifiedExpansionEntry[] = ${JSON.stringify(entries, null, 2)}
`;

  fs.writeFileSync(OUT_TS, tsContent, "utf8");
  console.log("Unified catalog built successfully:");
  console.log(JSON.stringify(summary, null, 2));
}

main();
