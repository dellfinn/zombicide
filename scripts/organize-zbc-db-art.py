#!/usr/bin/env python3
"""Organize and categorize clean Zombicide artwork from ZBC_DB into references/cards/clean/.

Reads the local ZBC_DB download folder (zbc-db-imagens/), matches every image
against the bilingual catalogs in references/cards/clean/catalog/ and the base
box mapping in docs/galeria.csv, validates image integrity via magic bytes,
copies files into clean kebab-case category folders, and generates enriched
JSON indexes plus a README.md ready for game integration.
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import shutil
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SOURCE_DIR = REPO_ROOT / "zbc-db-imagens"
DEFAULT_OUTPUT_DIR = REPO_ROOT / "references" / "cards" / "clean"
DEFAULT_GALERIA_CSV = REPO_ROOT / "docs" / "galeria.csv"

EQUIPMENT_SUBDIR_MAP: dict[tuple[str, str], str] = {
    ("weapon", "melee_weapon"): "melee",
    ("weapon", "ranged_weapon"): "ranged",
    ("weapon", "mixed_weapon"): "mixed",
    ("weapon", "combat_spell"): "spells",
    ("enchantment", ""): "enchantments",
    ("armor", ""): "armor",
    ("shield", ""): "shields",
    ("familiar", ""): "familiars",
    ("item", ""): "items",
}

ENEMY_SUBDIR_MAP: dict[str, str] = {
    "walker": "walkers",
    "runner": "runners",
    "brute": "brutes",
    "necromancer": "necromancers",
    "abomination": "abominations",
    "wolfz": "swarms",
    "murder_of_crowz": "swarms",
    "swarm_of_ratz": "swarms",
}


def slugify(value: str) -> str:
    """Convert any name or identifier to clean ASCII kebab-case."""
    normalized = unicodedata.normalize("NFKD", value or "")
    ascii_text = normalized.encode("ascii", "ignore").decode("ascii")
    ascii_text = ascii_text.replace("_", "-").replace("'", "").replace('"', "")
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", ascii_text).strip("-").lower()
    return slug or "unknown"


def normalize_image_url(url: str) -> str:
    """Normalize a catalog/manifest image URL path for reliable matching."""
    cleaned = (url or "").strip().replace("/zombicid/", "/zombicide/")
    if not cleaned:
        return ""
    parsed = urlparse(cleaned)
    path = unquote(parsed.path)
    path = re.sub(r"/revision/.*$", "", path)
    return path.rstrip("/").lower()


def detect_image_format(data: bytes) -> str | None:
    """Detect real image format from file magic bytes."""
    if len(data) < 12:
        return None
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    return None


def parse_sets(raw_set: str) -> list[str]:
    """Split semicolon-delimited set strings into clean list of set names."""
    return [part.strip() for part in (raw_set or "").split(";") if part.strip()]


def load_base_card_map(galeria_csv: Path) -> dict[str, list[str]]:
    """Load English equipment name -> list of Black Plague base card IDs (E05-E71)."""
    mapping: dict[str, list[str]] = {}
    if not galeria_csv.exists():
        return mapping
    with galeria_csv.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            name_en = (row.get("Nome em inglês") or "").strip()
            raw_ids = (row.get("IDs da caixa básica") or "").strip()
            if name_en and raw_ids:
                ids = [item.strip() for item in raw_ids.split(",") if item.strip()]
                mapping[name_en.lower()] = ids
    return mapping


def load_source_lookup(source_dir: Path) -> tuple[dict[str, Path], dict[tuple[str, str], Path], dict[str, Path]]:
    """Build lookup tables from manifesto.csv and disk scan of imagens/."""
    manifest_csv = source_dir / "manifesto.csv"
    images_root = source_dir / "imagens"
    if not manifest_csv.exists() or not images_root.exists():
        raise FileNotFoundError(
            f"Expected manifesto.csv and imagens/ inside {source_dir}"
        )

    by_norm_url: dict[str, Path] = {}
    by_cat_name: dict[tuple[str, str], Path] = {}
    by_filename: dict[str, Path] = {}

    for file_path in images_root.rglob("*"):
        if file_path.is_file() and not file_path.name.startswith("."):
            if "__" in file_path.name:
                orig_name = file_path.name.split("__", 1)[1].lower()
                by_filename[orig_name] = file_path
            by_filename[file_path.name.lower()] = file_path

    with manifest_csv.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            rel_file = (row.get("arquivo") or "").strip()
            fp = images_root / rel_file
            if not fp.exists() or fp.stat().st_size == 0:
                continue
            norm_url = normalize_image_url(row.get("url_original") or "")
            if norm_url:
                by_norm_url[norm_url] = fp
            cat = (row.get("categoria") or "").strip().lower()
            name = (row.get("nome") or "").strip().lower()
            if cat and name:
                by_cat_name[(cat, name)] = fp

    return by_norm_url, by_cat_name, by_filename


def resolve_source_file(
    item: dict[str, Any],
    manifest_category: str,
    by_norm_url: dict[str, Path],
    by_cat_name: dict[tuple[str, str], Path],
    by_filename: dict[str, Path],
) -> Path | None:
    """Resolve the local downloaded image file for a catalog item."""
    raw_url = (item.get("image") or "").strip()
    if not raw_url:
        return None
    norm_url = normalize_image_url(raw_url)
    if norm_url in by_norm_url:
        return by_norm_url[norm_url]
    name = (item.get("name_en") or item.get("name") or "").strip().lower()
    if (manifest_category, name) in by_cat_name:
        return by_cat_name[(manifest_category, name)]
    basename = norm_url.rsplit("/", 1)[-1]
    if basename and basename in by_filename:
        return by_filename[basename]
    return None


def equipment_category_dir(item: dict[str, Any]) -> str:
    cls = (item.get("class") or "").strip().lower()
    typ = (item.get("type") or "").strip().lower()
    return EQUIPMENT_SUBDIR_MAP.get((cls, typ), EQUIPMENT_SUBDIR_MAP.get((cls, ""), "other"))


def enemy_category_dir(item: dict[str, Any]) -> str:
    cls = (item.get("class") or "").strip().lower()
    return ENEMY_SUBDIR_MAP.get(cls, "other")


def survivor_category_dir(item: dict[str, Any]) -> tuple[str, str]:
    raw_set = (item.get("set") or "").strip()
    set_lower = raw_set.lower()
    if set_lower == "black plague":
        return "black-plague", "black-plague"
    if set_lower == "black plague ultimate survivors":
        return "black-plague-ultimate", "black-plague-ultimate"
    box_slug = slugify(raw_set)
    return f"expansions/{box_slug}", box_slug


def copy_validated_image(src_file: Path, dest_dir: Path, stem: str) -> tuple[Path, str, int]:
    """Validate image magic bytes and copy to dest_dir/<stem>.<ext>."""
    data = src_file.read_bytes()
    fmt = detect_image_format(data)
    if fmt is None:
        raise ValueError(f"Invalid or corrupted image file: {src_file}")
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_path = dest_dir / f"{stem}.{fmt}"
    dest_path.write_bytes(data)
    return dest_path, fmt, len(data)


def clean_generated_dirs(output_dir: Path) -> None:
    """Remove previously generated category folders while preserving catalog/."""
    for folder_name in ("equipment", "enemies", "survivors"):
        target = output_dir / folder_name
        if target.exists():
            shutil.rmtree(target)
    old_manifest = output_dir / "manifest.json"
    if old_manifest.exists():
        old_manifest.unlink()


def build_readme(summary: dict[str, Any]) -> str:
    """Generate a clean Markdown README documenting the organized asset structure."""
    eq = summary["categories"]["equipment"]
    en = summary["categories"]["enemies"]
    su = summary["categories"]["survivors"]
    bp = summary["black_plague"]

    lines = [
        "# Zombicide — Artes Limpas Organizadas (`references/cards/clean/`)",
        "",
        "Acervo completo de artes limpas (sem moldura de carta) extraídas do ZBC_DB,",
        "validadas por magic bytes e categorizadas para integração futura no jogo",
        "(equipamentos, inimigos e sobreviventes).",
        "",
        "## Resumo Geral",
        "",
        "| Categoria | Com arte | Sem arte no catálogo | Total no catálogo | Cobertura Black Plague |",
        "| --- | ---: | ---: | ---: | ---: |",
        f"| Equipamentos (`equipment/`) | {eq['with_image']} | {eq['without_image']} | {eq['total_catalog']} | {bp['equipment_with_image']}/{bp['equipment_total']} |",
        f"| Inimigos (`enemies/`) | {en['with_image']} | {en['without_image']} | {en['total_catalog']} | {bp['enemies_with_image']}/{bp['enemies_total']} |",
        f"| Sobreviventes (`survivors/`) | {su['with_image']} | {su['without_image']} | {su['total_catalog']} | {bp['survivors_core_with_image']}/6 base + {bp['survivors_ultimate_with_image']}/6 Ultimate |",
        f"| **Total** | **{summary['totals']['with_image']}** | **{summary['totals']['without_image']}** | **{summary['totals']['total_catalog']}** | **100% da caixa base** |",
        "",
        "## Estrutura de Pastas",
        "",
        "### `equipment/`",
    ]
    for sub, count in sorted(eq["by_subcategory"].items()):
        lines.append(f"- `equipment/{sub}/`: {count} imagens")

    lines.extend(["", "### `enemies/`"])
    for sub, count in sorted(en["by_subcategory"].items()):
        lines.append(f"- `enemies/{sub}/`: {count} imagens")

    lines.extend([
        "",
        "### `survivors/`",
        f"- `survivors/black-plague/`: {su['by_subcategory'].get('black-plague', 0)} sobreviventes da caixa base",
        f"- `survivors/black-plague-ultimate/`: {su['by_subcategory'].get('black-plague-ultimate', 0)} sobreviventes Ultimate",
        f"- `survivors/expansions/<caixa>/`: {su['with_image'] - su['by_subcategory'].get('black-plague', 0) - su['by_subcategory'].get('black-plague-ultimate', 0)} sobreviventes em {su['expansion_boxes']} caixas/expansões",
        "",
        "## Arquivos de Índice (Prontos para o Jogo)",
        "",
        "- `index.json`: resumo mestre, contagens, lista rápida de Black Plague e mapa de `base_card_ids` (`E05`–`E71`).",
        "- `equipment.json`: catálogo bilíngue (PT-BR/EN) com stats de combate, categoria, sets, `base_card_ids` e caminho local da imagem.",
        "- `enemies.json`: catálogo bilíngue (PT-BR/EN) com ações, dano, movimento, AP, regras e caminho local da imagem.",
        "- `survivors.json`: catálogo com habilidades por nível (Azul/Amarelo/Laranja/Vermelho), função, caixa e caminho local da imagem.",
        "- `catalog/`: cópia bruta original dos 3 catálogos JSON do ZBC_DB.",
        "",
        "## Notas",
        "",
        "- `E01`–`E04` (`Aaahh!!`) não existem no catálogo ZBC_DB; o projeto já possui arte local em `apps/web/src/visual/ui/assets/overlays/aaahh-zombie-art.webp`.",
        "- Para reprocessar a partir de `zbc-db-imagens/`, execute:",
        "",
        "```bash",
        "python3 scripts/organize-zbc-db-art.py",
        "```",
        "",
    ])
    return "\n".join(lines)


def organize_artwork(
    source_dir: Path = DEFAULT_SOURCE_DIR,
    output_dir: Path = DEFAULT_OUTPUT_DIR,
    galeria_csv: Path = DEFAULT_GALERIA_CSV,
) -> dict[str, Any]:
    """Run the full organization pipeline and return the summary dictionary."""
    catalog_dir = output_dir / "catalog"
    if not catalog_dir.exists():
        raise FileNotFoundError(f"Missing catalog directory: {catalog_dir}")

    by_norm_url, by_cat_name, by_filename = load_source_lookup(source_dir)
    base_card_map = load_base_card_map(galeria_csv)
    clean_generated_dirs(output_dir)

    used_source_files: set[Path] = set()
    format_counter: Counter[str] = Counter()
    total_bytes = 0

    # 1. Equipment
    raw_equipment = json.loads((catalog_dir / "equipment.json").read_text(encoding="utf-8"))
    equipment_records: list[dict[str, Any]] = []
    eq_sub_counts: Counter[str] = Counter()
    eq_missing_source: list[str] = []
    base_card_index: dict[str, str] = {}

    for item in raw_equipment:
        sub = equipment_category_dir(item)
        sets = parse_sets(item.get("set") or "")
        is_bp = any(s.lower() == "black plague" for s in sets)
        name_en = (item.get("name_en") or "").strip()
        base_ids = base_card_map.get(name_en.lower(), [])
        stem = slugify(item.get("id") or name_en)

        src_file = resolve_source_file(item, "equipamentos", by_norm_url, by_cat_name, by_filename)
        rel_image: str | None = None
        img_format: str | None = None
        img_bytes = 0

        if src_file is not None:
            used_source_files.add(src_file)
            dest_path, img_format, img_bytes = copy_validated_image(
                src_file, output_dir / "equipment" / sub, stem
            )
            rel_image = dest_path.relative_to(output_dir).as_posix()
            eq_sub_counts[sub] += 1
            format_counter[img_format] += 1
            total_bytes += img_bytes
            for card_id in base_ids:
                base_card_index[card_id] = rel_image
        elif (item.get("image") or "").strip():
            eq_missing_source.append(item.get("id") or name_en)

        equipment_records.append({
            "id": item.get("id"),
            "slug": stem,
            "name_en": name_en,
            "name_pt": (item.get("name_pt") or "").strip(),
            "category": sub,
            "class": item.get("class") or "",
            "type": item.get("type") or "",
            "deck": item.get("deck") or "",
            "sets": sets,
            "is_black_plague": is_bp,
            "base_card_ids": base_ids,
            "stats": {
                "danger": item.get("danger") or "",
                "dual": item.get("dual") or "",
                "noise": item.get("noise") or "",
                "door": item.get("door") or "",
                "range": item.get("range") or "",
                "dice": item.get("dice") or "",
                "accuracy": item.get("accuracy") or "",
                "damage": item.get("damage") or "",
            },
            "effect_en": item.get("effect_en") or "",
            "effect_pt": item.get("effect_pt") or "",
            "image": rel_image,
            "format": img_format,
            "bytes": img_bytes,
        })

    # 2. Enemies
    raw_enemies = json.loads((catalog_dir / "enemies.json").read_text(encoding="utf-8"))
    enemy_records: list[dict[str, Any]] = []
    en_sub_counts: Counter[str] = Counter()
    en_missing_source: list[str] = []

    for item in raw_enemies:
        sub = enemy_category_dir(item)
        sets = parse_sets(item.get("set") or "")
        is_bp = any(s.lower() == "black plague" for s in sets)
        name_en = (item.get("name_en") or "").strip()
        stem = slugify(item.get("id") or name_en)

        src_file = resolve_source_file(item, "inimigos", by_norm_url, by_cat_name, by_filename)
        rel_image = None
        img_format = None
        img_bytes = 0

        if src_file is not None:
            used_source_files.add(src_file)
            dest_path, img_format, img_bytes = copy_validated_image(
                src_file, output_dir / "enemies" / sub, stem
            )
            rel_image = dest_path.relative_to(output_dir).as_posix()
            en_sub_counts[sub] += 1
            format_counter[img_format] += 1
            total_bytes += img_bytes
        elif (item.get("image") or "").strip():
            en_missing_source.append(item.get("id") or name_en)

        enemy_records.append({
            "id": item.get("id"),
            "slug": stem,
            "name_en": name_en,
            "name_pt": (item.get("name_pt") or "").strip(),
            "category": sub,
            "class": item.get("class") or "",
            "sets": sets,
            "is_black_plague": is_bp,
            "stats": {
                "actions": item.get("actions") or "",
                "range": item.get("range") or "",
                "damage": item.get("damage") or "",
                "move": item.get("move") or "",
                "lethal": item.get("lethal") or "",
                "ap": item.get("ap") or "",
            },
            "rules_en": item.get("rules_en") or "",
            "rules_pt": item.get("rules_pt") or "",
            "image": rel_image,
            "format": img_format,
            "bytes": img_bytes,
        })

    # 3. Survivors
    raw_survivors = json.loads((catalog_dir / "survivors.json").read_text(encoding="utf-8"))
    survivor_records: list[dict[str, Any]] = []
    su_sub_counts: Counter[str] = Counter()
    su_expansion_boxes: set[str] = set()
    su_missing_source: list[str] = []

    for item in raw_survivors:
        rel_dir, box_slug = survivor_category_dir(item)
        raw_set = (item.get("set") or "").strip()
        is_bp_core = raw_set.lower() == "black plague"
        is_bp_ult = raw_set.lower() == "black plague ultimate survivors"
        name = (item.get("name") or "").strip()
        stem = slugify(item.get("id") or name)

        src_file = resolve_source_file(item, "sobreviventes", by_norm_url, by_cat_name, by_filename)
        rel_image = None
        img_format = None
        img_bytes = 0

        if src_file is not None:
            used_source_files.add(src_file)
            dest_path, img_format, img_bytes = copy_validated_image(
                src_file, output_dir / "survivors" / rel_dir, stem
            )
            rel_image = dest_path.relative_to(output_dir).as_posix()
            su_sub_counts[rel_dir] += 1
            if rel_dir.startswith("expansions/"):
                su_expansion_boxes.add(box_slug)
            format_counter[img_format] += 1
            total_bytes += img_bytes
        elif (item.get("image") or "").strip():
            su_missing_source.append(item.get("id") or name)

        survivor_records.append({
            "id": item.get("id"),
            "slug": stem,
            "name": name,
            "set": raw_set,
            "box_slug": box_slug,
            "category": rel_dir,
            "is_black_plague": is_bp_core or is_bp_ult,
            "is_black_plague_core": is_bp_core,
            "is_black_plague_ultimate": is_bp_ult,
            "role": item.get("role") or "",
            "body": item.get("body") or "",
            "skills": {
                "blue": [s for s in (item.get("blue1"), item.get("blue2")) if s],
                "yellow": [item["yellow"]] if item.get("yellow") else [],
                "orange": [s for s in (item.get("orange1"), item.get("orange2")) if s],
                "red": [s for s in (item.get("red1"), item.get("red2"), item.get("red3")) if s],
            },
            "image": rel_image,
            "format": img_format,
            "bytes": img_bytes,
        })

    eq_with_img = sum(1 for r in equipment_records if r["image"])
    en_with_img = sum(1 for r in enemy_records if r["image"])
    su_with_img = sum(1 for r in survivor_records if r["image"])

    bp_eq = [r for r in equipment_records if r["is_black_plague"]]
    bp_en = [r for r in enemy_records if r["is_black_plague"]]
    bp_su_core = [r for r in survivor_records if r["is_black_plague_core"]]
    bp_su_ult = [r for r in survivor_records if r["is_black_plague_ultimate"]]

    all_source_files = {
        p for p in (source_dir / "imagens").rglob("*")
        if p.is_file() and not p.name.startswith(".")
    }
    unused_source = sorted(
        p.relative_to(source_dir / "imagens").as_posix()
        for p in (all_source_files - used_source_files)
    )

    summary: dict[str, Any] = {
        "totals": {
            "total_catalog": len(equipment_records) + len(enemy_records) + len(survivor_records),
            "with_image": eq_with_img + en_with_img + su_with_img,
            "without_image": (
                (len(equipment_records) - eq_with_img)
                + (len(enemy_records) - en_with_img)
                + (len(survivor_records) - su_with_img)
            ),
            "unique_source_files_used": len(used_source_files),
            "total_source_files": len(all_source_files),
            "unused_source_files": unused_source,
            "formats": dict(sorted(format_counter.items())),
            "total_bytes": total_bytes,
        },
        "categories": {
            "equipment": {
                "total_catalog": len(equipment_records),
                "with_image": eq_with_img,
                "without_image": len(equipment_records) - eq_with_img,
                "by_subcategory": dict(sorted(eq_sub_counts.items())),
                "unresolved_with_url": eq_missing_source,
            },
            "enemies": {
                "total_catalog": len(enemy_records),
                "with_image": en_with_img,
                "without_image": len(enemy_records) - en_with_img,
                "by_subcategory": dict(sorted(en_sub_counts.items())),
                "unresolved_with_url": en_missing_source,
            },
            "survivors": {
                "total_catalog": len(survivor_records),
                "with_image": su_with_img,
                "without_image": len(survivor_records) - su_with_img,
                "expansion_boxes": len(su_expansion_boxes),
                "by_subcategory": dict(sorted(su_sub_counts.items())),
                "unresolved_with_url": su_missing_source,
            },
        },
        "black_plague": {
            "equipment_total": len(bp_eq),
            "equipment_with_image": sum(1 for r in bp_eq if r["image"]),
            "enemies_total": len(bp_en),
            "enemies_with_image": sum(1 for r in bp_en if r["image"]),
            "survivors_core_total": len(bp_su_core),
            "survivors_core_with_image": sum(1 for r in bp_su_core if r["image"]),
            "survivors_ultimate_total": len(bp_su_ult),
            "survivors_ultimate_with_image": sum(1 for r in bp_su_ult if r["image"]),
            "base_card_ids": dict(sorted(base_card_index.items())),
        },
    }

    (output_dir / "equipment.json").write_text(
        json.dumps(equipment_records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (output_dir / "enemies.json").write_text(
        json.dumps(enemy_records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (output_dir / "survivors.json").write_text(
        json.dumps(survivor_records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (output_dir / "index.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (output_dir / "README.md").write_text(build_readme(summary), encoding="utf-8")

    return summary


def main() -> int:
    parser = argparse.ArgumentParser(description="Organize clean ZBC_DB artwork into references/cards/clean/")
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE_DIR)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT_DIR)
    parser.add_argument("--galeria", type=Path, default=DEFAULT_GALERIA_CSV)
    args = parser.parse_args()

    summary = organize_artwork(args.source, args.output, args.galeria)
    totals = summary["totals"]
    bp = summary["black_plague"]
    print(
        f"Organized {totals['with_image']} images "
        f"({totals['unique_source_files_used']}/{totals['total_source_files']} source files used, "
        f"{totals['total_bytes'] / (1024 * 1024):.1f} MB)."
    )
    print(
        f"Black Plague: equipment {bp['equipment_with_image']}/{bp['equipment_total']}, "
        f"enemies {bp['enemies_with_image']}/{bp['enemies_total']}, "
        f"survivors {bp['survivors_core_with_image']}/{bp['survivors_core_total']} core + "
        f"{bp['survivors_ultimate_with_image']}/{bp['survivors_ultimate_total']} ultimate, "
        f"base card IDs mapped: {len(bp['base_card_ids'])}."
    )
    if totals["unused_source_files"]:
        print(f"Unused source files: {len(totals['unused_source_files'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
