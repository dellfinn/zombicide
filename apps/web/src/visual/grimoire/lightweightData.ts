import cardNames from "../../cardNames.json";
import aaahhCardArt from "../ui/assets/overlays/aaahh-zombie-art.webp";
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
} from "../../../../../packages/engine/scenarios";
import { EQUIPMENT_CARD_CATALOG, resolveEquipmentCardArt } from "../hud/equipmentCardCatalog";
import { SURVIVOR_CARD_ASSETS } from "../hud/survivorCardAssets";
import { DEFAULT_CHARACTERS } from "../lobby/lobbyRules";
import { GRIMOIRE_CATALOG_COUNTS } from "./catalogCounts";
import type {
  GrimoireCatalogCounts,
  GrimoireEquipmentCategory,
  GrimoireEquipmentEntry,
  GrimoireRuleSection,
  GrimoireSurvivorEntry,
  GrimoireZombieCardEntry,
} from "./types";

function withBaseUrl(assetPath: string, baseUrl = "/"): string {
  const cleanBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const cleanPath = assetPath.replace(/^\/+/, "");
  return `${cleanBase}${cleanPath}`;
}

function mapCatalogCategory(
  rawCategory: string,
  namePt: string,
): Exclude<GrimoireEquipmentCategory, "all"> {
  const lower = namePt.toLowerCase();
  if (
    rawCategory === "armor" ||
    rawCategory === "shields" ||
    lower.includes("armadura") ||
    lower.includes("escudo") ||
    lower.includes("cota")
  ) {
    return "armor";
  }
  if (
    rawCategory === "spells" ||
    rawCategory === "enchantments" ||
    lower.includes("bola de fogo") ||
    lower.includes("relâmpago") ||
    lower.includes("mana") ||
    lower.includes("cura") ||
    lower.includes("invisibilidade") ||
    lower.includes("repulsão") ||
    lower.includes("velocidade") ||
    lower.includes("rajada") ||
    lower.includes("inferno")
  ) {
    return "spell";
  }
  if (
    rawCategory === "ranged" ||
    rawCategory === "mixed" ||
    lower.includes("arco") ||
    lower.includes("besta")
  ) {
    return "ranged";
  }
  if (
    rawCategory === "items" ||
    lower.includes("tocha") ||
    lower.includes("água") ||
    lower.includes("maçã") ||
    lower.includes("carne") ||
    lower.includes("bile") ||
    lower.includes("flecha") ||
    lower.includes("virote") ||
    lower.includes("aaahh")
  ) {
    return "utility";
  }
  return "melee";
}

const CATEGORY_LABELS: Readonly<Record<Exclude<GrimoireEquipmentCategory, "all">, string>> = {
  melee: "Corpo a Corpo",
  ranged: "Distância",
  spell: "Magia",
  armor: "Armadura",
  utility: "Utilitário",
};

function normalizeCardText(s: string): string {
  return s
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036F]/g, "")
    .toLowerCase()
    .trim();
}

function getCardNameEntries(prefix: string): [string, readonly string[]][] {
  const list: [string, readonly string[]][] = [];
  for (const [code, pair] of Object.entries(cardNames)) {
    if (code.startsWith(prefix)) {
      list.push([code, pair]);
    }
  }
  list.sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  return list;
}

function findMatchingItemDef(namePt: string, nameEn: string) {
  const pt = normalizeCardText(namePt);
  const en = normalizeCardText(nameEn);
  return Object.values(DEFAULT_ITEM_DEFINITIONS).find(
    (def) =>
      normalizeCardText(def.name) === pt ||
      normalizeCardText(def.id).replaceAll("-", " ") === en ||
      normalizeCardText(def.id).replaceAll("-", " ") === pt,
  );
}

export function buildGrimoireEquipmentEntries(baseUrl = "/"): readonly GrimoireEquipmentEntry[] {
  const rawEntries = getCardNameEntries("E");

  const grouped = new Map<string, { codes: string[]; namePt: string; nameEn: string }>();
  for (const [code, pair] of rawEntries) {
    const namePt = pair[0] ?? code;
    const nameEn = pair[1] ?? namePt;
    const key = namePt.toLowerCase();
    const existing = grouped.get(key);
    if (existing) {
      existing.codes.push(code);
    } else {
      grouped.set(key, { codes: [code], namePt, nameEn });
    }
  }

  const entries = [...grouped.values()].map(({ codes, namePt, nameEn }) => {
    const isTrap = namePt.toLowerCase().includes("aaahh");
    const art = resolveEquipmentCardArt({ name: nameEn || namePt }, baseUrl);
    const def = findMatchingItemDef(namePt, nameEn);
    const meta = (def?.metadata ?? {}) as Record<string, unknown>;
    const category = mapCatalogCategory(art.entry.category, namePt);
    const isWeaponOrSpell =
      !isTrap && (category === "melee" || category === "ranged" || category === "spell");

    let range = isWeaponOrSpell ? (category === "ranged" ? "1-2" : "0") : "—";
    let dice = isWeaponOrSpell ? "1" : "—";
    let accuracy = isWeaponOrSpell ? "4+" : "—";
    let damage = isWeaponOrSpell ? "1" : "—";
    let specialTag: string | null = null;

    if (typeof meta.rangeMin === "number" && typeof meta.rangeMax === "number") {
      range =
        meta.rangeMin === meta.rangeMax ? `${meta.rangeMin}` : `${meta.rangeMin}-${meta.rangeMax}`;
    }
    if (typeof meta.dice === "number") dice = String(meta.dice);
    if (typeof meta.accuracy === "number") accuracy = `${meta.accuracy}+`;
    if (typeof meta.damage === "number") damage = String(meta.damage);

    const armorRoll = meta.armorRoll ?? meta.armorValue ?? meta.armor ?? meta.saveThreshold;
    if (typeof armorRoll === "number" || typeof armorRoll === "string") {
      specialTag = `Defesa ${armorRoll}+`;
    } else if (meta.illuminates === true) {
      specialTag = "Ilumina Zona";
    } else if (typeof meta.heal === "number") {
      specialTag = `Cura +${meta.heal} Vida`;
    } else if (
      meta.ammoReroll !== undefined &&
      meta.ammoReroll !== false &&
      meta.ammoReroll !== ""
    ) {
      specialTag = "Rerrola Munição";
    } else if (isTrap) {
      specialTag = "Armadilha · Surge 1 Caminhante";
    }

    const slotLabel = isTrap
      ? "Evento de Busca"
      : category === "armor"
        ? "Corpo / Escudo"
        : category === "utility"
          ? "Mochila / Mão"
          : "Mão (1 Slot)";

    const metaDesc = typeof meta.description === "string" ? meta.description : null;
    const rulesText =
      metaDesc ??
      (isTrap
        ? "Ao revelar esta carta durante uma busca, coloque imediatamente 1 Caminhante na zona do sobrevivente."
        : category === "armor"
          ? "Permite rolagem de armadura para absorver ferimentos recebidos em combate."
          : category === "utility"
            ? "Item utilitário ou consumível obtido durante buscas em zonas internas."
            : `Equipamento de ${CATEGORY_LABELS[category].toLowerCase()} disponível no baralho da vigília (${codes.length}x no baralho).`);

    const codeLabel =
      codes.length > 1 ? `${codes[0]}–${codes.at(-1)} · ${codes.length}x` : codes[0];

    return {
      code: codeLabel,
      namePt,
      nameEn,
      imageUrl: isTrap ? aaahhCardArt : art.src,
      category,
      categoryLabel: CATEGORY_LABELS[category],
      range,
      dice,
      accuracy,
      damage,
      specialTag,
      slotLabel,
      rulesText,
    };
  });

  const rank: Record<Exclude<GrimoireEquipmentCategory, "all">, number> = {
    melee: 0,
    ranged: 1,
    spell: 2,
    armor: 3,
    utility: 4,
  };
  entries.sort(
    (a, b) => rank[a.category] - rank[b.category] || a.namePt.localeCompare(b.namePt, "pt-BR"),
  );
  return entries;
}

export function buildGrimoireZombieEntries(baseUrl = "/"): readonly GrimoireZombieCardEntry[] {
  return getCardNameEntries("Z").map(([code, pair]) => {
    const namePt = pair[0] ?? code;
    const nameEn = pair[1] ?? namePt;
    const lower = `${namePt} ${nameEn}`.toLowerCase();
    let kindLabel = "Horda Padrão";
    let summary =
      "Gera reforços conforme o maior nível de perigo (Azul, Amarelo, Laranja ou Vermelho) entre os sobreviventes.";
    let imagePath = "/cards/enemies/walkers/walker.webp";
    if (lower.includes("necromante") || lower.includes("necromancer")) {
      kindLabel = "Necromante";
      summary =
        "Adiciona uma nova zona de entrada de zumbis e tenta escapar do tabuleiro se não for abatido.";
      imagePath = "/cards/enemies/necromancers/standard-necromancer.webp";
    } else if (lower.includes("abomina") || lower.includes("abomination")) {
      kindLabel = "Abominação";
      summary = "Criatura de 3 de resistência: só pode ser abatida com dano 3 ou Fogo de Dragão.";
      imagePath = "/cards/enemies/abominations/standard-abomination.webp";
    } else if (lower.includes("corredor") || lower.includes("runner")) {
      kindLabel = "Ativação Extra";
      summary = "Todos os zumbis do tipo indicado no tabuleiro recebem uma ativação imediata.";
      imagePath = "/cards/enemies/runners/runner.webp";
    } else if (
      lower.includes("bruto") ||
      lower.includes("gordo") ||
      lower.includes("fatty") ||
      lower.includes("brute")
    ) {
      kindLabel = "Ativação Extra";
      summary = "Todos os zumbis do tipo indicado no tabuleiro recebem uma ativação imediata.";
      imagePath = "/cards/enemies/brutes/brute.webp";
    } else if (lower.includes("dupl") || lower.includes("double")) {
      kindLabel = "Entrada Dupla";
      summary = "A próxima zona de entrada recebe duas cartas de zumbis consecutivas.";
      imagePath = "/cards/enemies/walkers/walker.webp";
    } else if (lower.includes("ativa") || lower.includes("extra")) {
      kindLabel = "Ativação Extra";
      summary = "Todos os zumbis do tipo indicado no tabuleiro recebem uma ativação imediata.";
      imagePath = "/cards/enemies/walkers/walker.webp";
    }
    return {
      code,
      namePt,
      nameEn,
      kindLabel,
      summary,
      imageUrl: withBaseUrl(imagePath, baseUrl),
    };
  });
}

export function buildGrimoireSurvivorEntries(): readonly GrimoireSurvivorEntry[] {
  const roleMap = new Map(DEFAULT_CHARACTERS.map((c) => [c.id, c]));
  return DEFAULT_CHARACTER_CATALOG.map((char) => {
    const asset = SURVIVOR_CARD_ASSETS[char.id];
    const meta = roleMap.get(char.id);
    const startingWeapons = char.startingItemIds
      .map((id) => DEFAULT_ITEM_DEFINITIONS[id]?.name ?? id)
      .join(", ");
    return {
      id: char.id,
      name: char.name,
      role: meta?.role ?? "Sobrevivente",
      summary: meta?.summary ?? "",
      portraitUrl: asset?.portraitUrl ?? "",
      idCardUrl: asset?.idCardUrl ?? "",
      bodySpecialization: asset?.bodySpecialization ?? "Armadura",
      startingWeapons,
      skills: char.skills.map((s) => ({
        unlockAt: s.unlockAt,
        name: s.name,
        description: s.description,
      })),
    };
  });
}

export function buildGrimoireRuleSections(
  counts: GrimoireCatalogCounts = GRIMOIRE_CATALOG_COUNTS,
): readonly GrimoireRuleSection[] {
  return [
    {
      id: "phases",
      title: "Estrutura da Rodada",
      bullets: [
        "Fase dos Jogadores: cada sobrevivente executa 3 Pontos de Ação (PA) na ordem do grupo.",
        "Fase dos Zumbis: zumbis atacam sobreviventes na mesma zona ou avançam 1 zona (Corredores têm 2 ações).",
        "Reforços: novas cartas de zumbi são reveladas em cada zona de entrada conforme o nível de perigo da mesa.",
        "Fim de Rodada: fichas de barulho são removidas e o marcador de Primeiro Jogador avança.",
      ],
    },
    {
      id: "actions",
      title: "Ações dos Sobreviventes (1 PA)",
      bullets: [
        "Mover: desloca-se para uma zona adjacente acessível (+1 PA por cada zumbi presente na zona de origem).",
        "Atacar: rola os dados da arma equipada; cada resultado ≥ Acerto elimina inimigos conforme o dano da arma.",
        "Buscar: 1 vez por turno em zona interna sem zumbis, compra uma carta do baralho de equipamentos.",
        "Abrir Porta: requer arma corpo a corpo equipada; revela interiores escuros e pode gerar barulho.",
        "Acender Farol / Interagir: ativa objetivos da missão na zona atual.",
      ],
    },
    {
      id: "danger",
      title: "Níveis de Perigo e Progressão",
      bullets: [
        "Azul (0–6 XP): habilidade inicial ativa e reforços leves.",
        "Amarelo (7–18 XP): desbloqueia +1 Ação permanente por turno.",
        "Laranja (19–42 XP): desbloqueia uma habilidade avançada e intensifica a horda.",
        "Vermelho (43+ XP): habilidade suprema desbloqueada e pressão máxima nas zonas de entrada.",
      ],
    },
    {
      id: "catalog-meta",
      title: "Acervo Integrado",
      bullets: [
        `${Object.keys(EQUIPMENT_CARD_CATALOG).length} artes de equipamento em alta definição + 71 códigos oficiais (E01–E71).`,
        `${counts.enemies} inimigos e zumbis catalogados (${counts.enemiesWithArt} artes) + 54 cartas de invasão (Z01–Z54).`,
        `${counts.survivors} sobreviventes catalogados (${counts.survivorsWithArt} artes em alta definição; 6 jogáveis no tabuleiro 3D atual).`,
        `${counts.expansions} caixas e expansões unificadas (${counts.uniquePdfFiles} manuais PDF validados + ${counts.boxesWithPtBrGuide} guias de regras em PT-BR).`,
      ],
    },
  ];
}
