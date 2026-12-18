#!/usr/bin/env python3
"""
Extrai texto estruturado (Markdown + JSON) e imagens de mapas/referência
de docs/rulebook-black-plague.pdf para docs/rulebook/.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import pypdfium2 as pdfium
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent.parent
PDF_PATH = ROOT / "docs" / "rulebook-black-plague.pdf"
OUT_DIR = ROOT / "docs" / "rulebook"
QUESTS_DIR = OUT_DIR / "quests"
MAPS_DIR = OUT_DIR / "maps"
IMAGES_DIR = OUT_DIR / "images"

# Correções de small-caps / fonte estilizada do InDesign
CASE_FIXES: list[tuple[str, str]] = [
    (r"\bobjeCtives\b", "Objectives"),
    (r"\bspeCial rules\b", "Special Rules"),
    (r"\bCombat CharaCteristiCs\b", "Combat Characteristics"),
    (r"\bmelee aCtion\b", "Melee Action"),
    (r"\branged aCtion\b", "Ranged Action"),
    (r"\bmagiC aCtion\b", "Magic Action"),
    (r"\bColored spaWn Zones\b", "Colored Spawn Zones"),
    (r"\brunning out oF miniatures\b", "Running Out of Miniatures"),
    (r"\bdouble spaWn\b", "Double Spawn"),
    (r"\bextra aCtivation\b", "Extra Activation"),
    (r"\bdragon Fire\b", "Dragon Fire"),
    (r"\bvault artiFaCts\b", "Vault Artifacts"),
    (r"\bvault doors\b", "Vault Doors"),
    (r"\bFriendly Fire\b", "Friendly Fire"),
    (r"\btarget priority order\b", "Target Priority Order"),
    (r"\bdual Weapons\b", "Dual Weapons"),
    (r"\breloading\b", "Reloading"),
]

# Mapeamento das 11 Quests (páginas 1-indexed)
QUEST_PAGES: list[dict[str, Any]] = [
    {"number": 0, "text_pages": [38, 39], "map_page": 39},
    {"number": 1, "text_pages": [40], "map_page": 40},
    {"number": 2, "text_pages": [41], "map_page": 41},
    {"number": 3, "text_pages": [42], "map_page": 42},
    {"number": 4, "text_pages": [43], "map_page": 43},
    {"number": 5, "text_pages": [44], "map_page": 44},
    {"number": 6, "text_pages": [45], "map_page": 45},
    {"number": 7, "text_pages": [46], "map_page": 46},
    {"number": 8, "text_pages": [47], "map_page": 47},
    {"number": 9, "text_pages": [48], "map_page": 48},
    {"number": 10, "text_pages": [49, 50], "map_page": 50},
]

# Páginas de referência visual importantes para renderizar em PNG
REFERENCE_IMAGES: list[tuple[int, str, str]] = [
    (3, "p03-components.png", "Game Components (Tiles, Miniatures, Dashboards, Cards)"),
    (7, "p07-setup.png", "Board & Survivor Dashboard Setup"),
    (10, "p10-line-of-sight.png", "Line of Sight Diagrams"),
    (11, "p11-movement.png", "Movement & Zones Diagrams"),
    (12, "p12-equipment-card.png", "Reading an Equipment Card"),
    (18, "p18-zombies.png", "The Zombies Reference (Stats & Types)"),
    (56, "p56-round-summary.png", "Game Round Summary (Quick Reference)"),
]

# Capítulos de regras (páginas 1-indexed)
RULE_SECTIONS: list[tuple[str, list[int]]] = [
    ("Table of Contents", [2]),
    ("Game Components", [3, 4]),
    ("Get Medieval!", [5]),
    ("Setup", [6, 7]),
    ("Game Overview", [8]),
    ("The Basics (Definitions, Line of Sight, Movement)", [9, 10, 11]),
    ("Equipment Cards, Combat Characteristics, Noise, Experience & Inventory", [12, 13, 14, 15, 16, 17]),
    ("The Zombies", [18]),
    ("Players' Phase", [19, 20, 21, 22]),
    ("Zombies' Phase & Spawning", [23, 24, 25, 26, 27, 28]),
    ("Necromancers & Necromancer Cabals", [29, 30, 31]),
    ("Combat (Melee, Ranged, Magic, Dragon Fire, Dual Wield, Reloading)", [32, 33, 34, 35]),
    ("Vaults & Vault Artifacts", [36, 37]),
    ("Game Round Summary (Quick Reference)", [56]),
]

TILE_TOKEN_RE = re.compile(r"^[1-9][RV]$")


def clean_text(raw: str) -> str:
    """Normaliza quebras de linha, espaços antes de pontuação, hifenizações e capitulares."""
    text = raw.replace("\r\n", "\n").replace("\r", "\n")
    # Remove rodapés padrão de página
    text = re.sub(
        r"(?m)^\s*(?:BLACK PLAGUE\s*-\s*[A-Z' ]+|[A-Z' ]+\s*-\s*ZOMBICIDE)\s*$",
        "",
        text,
    )
    # Remove número de página isolado no final
    text = re.sub(r"(?m)^\s*\d{1,2}\s*$", "", text)
    # Corrige drop caps (uma letra maiúscula isolada numa linha seguida pelo resto da palavra)
    text = re.sub(r"(?m)^([A-Z])\s*\n([a-z])", r"\1\2", text)
    # Junta palavras hifenizadas na quebra de linha
    text = re.sub(r"([A-Za-z])-\s*\n([a-z])", r"\1\2", text)
    # Normaliza espaços antes de pontuação comum do InDesign
    text = re.sub(r"\s+([.,;:!?])", r"\1", text)
    text = re.sub(r"(\d)\s+\.", r"\1.", text)
    # Aplica correções de capitalização estilizada
    for pattern, repl in CASE_FIXES:
        text = re.sub(pattern, repl, text)
    # Remove espaços extras nas pontas das linhas
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    # Compacta múltiplas linhas vazias
    cleaned: list[str] = []
    for line in lines:
        if not line:
            if cleaned and cleaned[-1] != "":
                cleaned.append("")
        else:
            cleaned.append(line)
    return "\n".join(cleaned).strip()


def reflow_paragraphs(lines: list[str]) -> str:
    """Agrupa linhas quebradas de parágrafos mantendo bullets e subtítulos."""
    out: list[str] = []
    buf: list[str] = []

    def flush() -> None:
        if buf:
            out.append(" ".join(buf))
            buf.clear()

    for line in lines:
        if not line:
            flush()
            continue
        if line.startswith(("•", "-", "*")):
            flush()
            # Normaliza sub-bullets com '-'
            if line.startswith("- "):
                buf.append("  - " + line[2:].strip())
            elif line.startswith("•"):
                buf.append("- " + line[1:].strip())
            else:
                buf.append(line)
        else:
            if buf:
                buf.append(line)
            else:
                buf.append(line)
    flush()
    return "\n".join(out)


def parse_quest(reader: PdfReader, spec: dict[str, Any]) -> dict[str, Any]:
    """Extrai metadados, narrativa, objetivos, regras especiais, grid de tiles e legenda."""
    qnum = spec["number"]
    combined_raw = "\n".join(
        reader.pages[p - 1].extract_text() or "" for p in spec["text_pages"]
    )
    cleaned = clean_text(combined_raw)
    lines = [l for l in cleaned.splitlines() if l]

    # Remove cabeçalho geral "QUESTS" se existir
    if lines and lines[0].upper() == "QUESTS":
        lines = lines[1:]

    # Localiza linha de dificuldade (ex: "EASY / 6+ SURVIVORS / 60 MINUTES")
    meta_idx = -1
    for i, line in enumerate(lines[:10]):
        if "/" in line and any(
            k in line.upper() for k in ("EASY", "MEDIUM", "HARD")
        ):
            meta_idx = i
            break

    header_lines = lines[:meta_idx] if meta_idx > 0 else lines[:2]
    meta_line = lines[meta_idx] if meta_idx >= 0 else ""
    body_lines = lines[meta_idx + 1 :] if meta_idx >= 0 else lines[2:]

    # Monta título limpo sem repetir "QUEST N:"
    header_joined = " ".join(header_lines)
    title = re.sub(rf"^QUEST\s+{qnum}\s*:\s*", "", header_joined, flags=re.IGNORECASE).strip()

    meta_parts = [p.strip() for p in meta_line.split("/")]
    difficulty = meta_parts[0] if len(meta_parts) > 0 else ""
    survivors = meta_parts[1] if len(meta_parts) > 1 else ""
    duration = meta_parts[2] if len(meta_parts) > 2 else ""

    # Separa seções do corpo: Story -> Tiles needed -> Objectives -> Special Rules -> Map Grid / Legend
    tiles_idx = -1
    obj_idx = -1
    rules_idx = -1
    grid_start_idx = -1

    for i, line in enumerate(body_lines):
        low = line.lower()
        if tiles_idx == -1 and low.startswith("tiles needed"):
            tiles_idx = i
        elif obj_idx == -1 and low == "objectives":
            obj_idx = i
        elif rules_idx == -1 and low == "special rules":
            rules_idx = i

    # Encontra onde começa o grid de tiles (linhas compostas apenas por tokens [1-9][RV])
    search_from = max(rules_idx, obj_idx, tiles_idx, 0)
    for i in range(search_from, len(body_lines)):
        tokens = body_lines[i].split()
        if tokens and all(TILE_TOKEN_RE.match(t) for t in tokens):
            grid_start_idx = i
            break

    story_lines = body_lines[:tiles_idx] if tiles_idx >= 0 else []
    tiles_raw_lines = (
        body_lines[tiles_idx:obj_idx]
        if tiles_idx >= 0 and obj_idx > tiles_idx
        else []
    )
    obj_lines = (
        body_lines[obj_idx + 1 : rules_idx]
        if obj_idx >= 0 and rules_idx > obj_idx
        else []
    )
    rules_end = grid_start_idx if grid_start_idx >= 0 else len(body_lines)
    special_rules_lines = (
        body_lines[rules_idx + 1 : rules_end] if rules_idx >= 0 else []
    )

    # Extrai grid de tiles e legenda
    tile_grid: list[list[str]] = []
    legend_lines: list[str] = []
    if grid_start_idx >= 0:
        idx = grid_start_idx
        while idx < len(body_lines):
            tokens = body_lines[idx].split()
            if tokens and all(TILE_TOKEN_RE.match(t) for t in tokens):
                tile_grid.append(tokens)
                idx += 1
            else:
                break
        legend_lines = body_lines[idx:]

    # Extrai lista de tiles needed
    tiles_text = " ".join(tiles_raw_lines)
    tiles_needed = re.findall(r"\b[1-9][RV]\b", tiles_text)

    # Junta legenda (alguns rótulos quebram em duas linhas como "Player\nstarting area" ou "Vault\ndoor")
    legend: list[str] = []
    for line in legend_lines:
        if legend and line[0].islower():
            legend[-1] = f"{legend[-1]} {line}"
        else:
            legend.append(line)

    # Quebra objetivos e regras especiais em itens limpos
    objectives_md = reflow_paragraphs(obj_lines)
    special_rules_md = reflow_paragraphs(special_rules_lines)
    story = " ".join(story_lines).strip()

    qid = f"quest-{qnum:02d}"
    map_rel = f"docs/rulebook/maps/{qid}-map.png"
    doc_rel = f"docs/rulebook/quests/{qid}.md"

    return {
        "number": qnum,
        "id": qid,
        "title": title,
        "difficulty": difficulty,
        "survivors": survivors,
        "duration": duration,
        "pages": spec["text_pages"],
        "mapPage": spec["map_page"],
        "mapImage": map_rel,
        "docFile": doc_rel,
        "tilesNeeded": tiles_needed,
        "tileGrid": tile_grid,
        "story": story,
        "objectives": objectives_md,
        "specialRules": special_rules_md,
        "legend": legend,
    }


def render_page_png(doc: pdfium.PdfDocument, page_number: int, out_path: Path, scale: float = 2.0) -> None:
    page = doc[page_number - 1]
    bitmap = page.render(scale=scale)
    pil_image = bitmap.to_pil()
    pil_image.save(out_path, format="PNG", optimize=True)


def write_quest_md(quest: dict[str, Any]) -> str:
    grid_rows = "\n".join(" ".join(row) for row in quest["tileGrid"])
    legend_bullets = "\n".join(f"- {item}" for item in quest["legend"])
    pages_str = ", ".join(str(p) for p in quest["pages"])
    tiles_str = ", ".join(quest["tilesNeeded"])

    return (
        f"# Quest {quest['number']}: {quest['title']}\n\n"
        f"| Campo | Valor |\n"
        f"|---|---|\n"
        f"| **ID** | `{quest['id']}` |\n"
        f"| **Dificuldade** | {quest['difficulty']} |\n"
        f"| **Sobreviventes** | {quest['survivors']} |\n"
        f"| **Duração estimada** | {quest['duration']} |\n"
        f"| **Páginas no manual** | {pages_str} |\n"
        f"| **Peças necessárias** | {tiles_str} |\n"
        f"| **Mapa (imagem)** | `../maps/{quest['id']}-map.png` |\n\n"
        f"## Narrativa\n\n"
        f"{quest['story']}\n\n"
        f"## Disposição das Peças (Grid)\n\n"
        f"```text\n{grid_rows}\n```\n\n"
        f"![Mapa da Quest {quest['number']}: {quest['title']}](../maps/{quest['id']}-map.png)\n\n"
        f"## Objetivos\n\n"
        f"{quest['objectives']}\n\n"
        f"## Regras Especiais\n\n"
        f"{quest['specialRules']}\n\n"
        f"## Legenda do Mapa\n\n"
        f"{legend_bullets}\n"
    )


def build_rules_md(reader: PdfReader) -> str:
    parts: list[str] = [
        "# Zombicide: Black Plague — Regras Completas (Extraídas do Manual Oficial)\n",
        "> Fonte: `docs/rulebook-black-plague.pdf` (páginas 2–37 e 56). Texto normalizado para leitura direta por IA.\n",
    ]
    for section_title, pages in RULE_SECTIONS:
        page_range = f"p. {pages[0]}" if len(pages) == 1 else f"pp. {pages[0]}–{pages[-1]}"
        parts.append(f"\n## {section_title} ({page_range})\n")
        for p in pages:
            raw = reader.pages[p - 1].extract_text() or ""
            cleaned = clean_text(raw)
            parts.append(f"\n<!-- page {p} -->\n\n{cleaned}\n")
    return "\n".join(parts).strip() + "\n"


def build_skills_md(reader: PdfReader) -> str:
    parts: list[str] = [
        "# Zombicide: Black Plague — Glossário de Habilidades (Skills)\n",
        "> Fonte: `docs/rulebook-black-plague.pdf` (páginas 51–54).\n",
    ]
    raw_all = "\n".join(
        clean_text(reader.pages[p - 1].extract_text() or "") for p in range(51, 55)
    )
    lines = [l for l in raw_all.splitlines() if l]
    # Agrupa cada skill (linhas que contêm " – ")
    entries: list[str] = []
    intro: list[str] = []
    in_skills = False
    for line in lines:
        if line.upper() == "SKILLS":
            continue
        if " – " in line:
            in_skills = True
            name, desc = line.split(" – ", 1)
            entries.append(f"- **{name.strip()}** — {desc.strip()}")
        elif not in_skills:
            intro.append(line)
        else:
            entries[-1] = f"{entries[-1]} {line}"

    if intro:
        parts.append("\n" + " ".join(intro) + "\n")
    parts.append("\n" + "\n".join(entries) + "\n")
    return "\n".join(parts).strip() + "\n"


def main() -> None:
    if not PDF_PATH.exists():
        raise FileNotFoundError(f"PDF não encontrado: {PDF_PATH}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    QUESTS_DIR.mkdir(parents=True, exist_ok=True)
    MAPS_DIR.mkdir(parents=True, exist_ok=True)
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)

    reader = PdfReader(str(PDF_PATH))
    pdf_doc = pdfium.PdfDocument(str(PDF_PATH))

    # 1. Regras completas e glossário de Skills
    (OUT_DIR / "rules.md").write_text(build_rules_md(reader), encoding="utf-8")
    (OUT_DIR / "skills.md").write_text(build_skills_md(reader), encoding="utf-8")

    # 2. Renderizar imagens de referência geral
    for page_num, filename, _desc in REFERENCE_IMAGES:
        render_page_png(pdf_doc, page_num, IMAGES_DIR / filename, scale=2.0)

    # 3. Extrair todas as 11 Quests + renderizar mapas
    quests: list[dict[str, Any]] = []
    for spec in QUEST_PAGES:
        quest = parse_quest(reader, spec)
        quests.append(quest)

        # Renderiza imagem do mapa
        render_page_png(
            pdf_doc,
            spec["map_page"],
            MAPS_DIR / f"{quest['id']}-map.png",
            scale=2.0,
        )

        # Escreve arquivo individual da quest
        (QUESTS_DIR / f"{quest['id']}.md").write_text(
            write_quest_md(quest), encoding="utf-8"
        )

    # 4. Escreve quests.json estruturado
    (OUT_DIR / "quests.json").write_text(
        json.dumps(
            {
                "source": "docs/rulebook-black-plague.pdf",
                "totalQuests": len(quests),
                "quests": quests,
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    # 5. Escreve quests.md consolidado
    table_rows = [
        "| # | Missão | Dificuldade | Sobreviventes | Duração | Peças | Arquivo |",
        "|---:|---|---|---|---|---|---|",
    ]
    for q in quests:
        tiles_str = ", ".join(q["tilesNeeded"])
        table_rows.append(
            f"| {q['number']} | **{q['title']}** | {q['difficulty']} | {q['survivors']} | {q['duration']} | {tiles_str} | [`{q['id']}.md`](quests/{q['id']}.md) |"
        )

    consolidated = [
        "# Zombicide: Black Plague — Todas as Missões (Quests 0 a 10)\n",
        "> Fonte: `docs/rulebook-black-plague.pdf` (páginas 38–50). Cada missão também possui um arquivo individual em `docs/rulebook/quests/` e imagem do mapa em `docs/rulebook/maps/`.\n",
        "\n".join(table_rows),
        "",
    ]
    for q in quests:
        consolidated.append(
            f"\n## Quest {q['number']}: {q['title']}\n\n"
            f"- **Dificuldade**: {q['difficulty']} · **Sobreviventes**: {q['survivors']} · **Duração**: {q['duration']}\n"
            f"- **Peças**: {', '.join(q['tilesNeeded'])}\n"
            f"- **Mapa**: [`maps/{q['id']}-map.png`](maps/{q['id']}-map.png)\n\n"
            f"### Objetivos\n\n{q['objectives']}\n\n"
            f"### Regras Especiais\n\n{q['specialRules']}\n"
        )
    (OUT_DIR / "quests.md").write_text("\n".join(consolidated), encoding="utf-8")

    # 6. Escreve README.md mestre em docs/rulebook/
    ref_rows = "\n".join(
        f"- [`images/{fname}`](images/{fname}) — p. {p}: {desc}"
        for p, fname, desc in REFERENCE_IMAGES
    )
    readme = (
        "# Guia Extraído — Zombicide: Black Plague (IA-Ready)\n\n"
        "Documentação estruturada extraída de [`docs/rulebook-black-plague.pdf`](../rulebook-black-plague.pdf) "
        "para consulta rápida por humanos e agentes de IA (regras, habilidades, itens/cofres, inimigos, dificuldades e todas as 11 missões com mapas em PNG).\n\n"
        "## Arquivos disponíveis\n\n"
        "- [`rules.md`](rules.md) — Regras completas (páginas 2–37 e resumo da rodada na p. 56).\n"
        "- [`skills.md`](skills.md) — Glossário completo de habilidades (páginas 51–54).\n"
        "- [`quests.md`](quests.md) — Resumo consolidado de todas as missões (Quests 0 a 10).\n"
        "- [`quests.json`](quests.json) — Catálogo estruturado em JSON das 11 missões (metadados, peças, grid, objetivos, regras especiais, legendas e caminhos de imagem).\n"
        "- `quests/quest-00.md` … `quests/quest-10.md` — Um arquivo individual por missão.\n"
        "- `maps/quest-00-map.png` … `maps/quest-10-map.png` — Renderizações em alta resolução (144 DPI) dos mapas de cada missão.\n\n"
        "## Imagens de referência geral\n\n"
        f"{ref_rows}\n\n"
        "## Resumo das 11 Missões\n\n"
        + "\n".join(table_rows)
        + "\n\n"
        "## Como regenerar\n\n"
        "```bash\npython3 scripts/extract-rulebook.py\n```\n"
    )
    (OUT_DIR / "README.md").write_text(readme, encoding="utf-8")

    print(f"Extração concluída: {len(quests)} quests, {len(REFERENCE_IMAGES)} imagens de referência, rules.md, skills.md, quests.json e README.md gerados em {OUT_DIR}")


if __name__ == "__main__":
    main()
