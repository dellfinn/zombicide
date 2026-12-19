#!/usr/bin/env python3
"""
Baixa as imagens de cartas e referências de inimigos mapeadas em docs/galeria.csv,
docs/cartas.csv e docs/fontes.md para references/cards/, validando os bytes de imagem
e gerando references/cards/manifest.json com o relatório completo de cobertura.

Uso:
  python3 scripts/download-cards.py [--force] [--base-only] [--dry-run]
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"
OUT_DIR = ROOT / "references" / "cards"

USER_AGENT = "Mozilla/5.0 (compatible; zombicide-asset-sync/1.0)"
TIMEOUT_SECONDS = 25


@dataclass(frozen=True)
class DownloadTask:
    category: str
    label: str
    source_url: str
    download_url: str
    dest_path: Path
    card_ids: tuple[str, ...] = ()
    expansion: str = ""


def to_raw_github_url(url: str) -> str:
    """Converte URLs github.com/<owner>/<repo>/blob/<ref>/<path> para raw.githubusercontent.com."""
    match = re.match(
        r"^https://github\.com/([^/]+)/([^/]+)/blob/([^/]+)/(.+)$",
        url.strip(),
    )
    if not match:
        return url.strip()
    owner, repo, ref, path = match.groups()
    return f"https://raw.githubusercontent.com/{owner}/{repo}/{ref}/{path}"


def is_valid_image_bytes(data: bytes) -> bool:
    """Valida magic bytes de JPEG, PNG ou WebP para evitar salvar páginas HTML."""
    if len(data) < 12:
        return False
    if data.startswith(b"\xff\xd8\xff"):
        return True
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return True
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return True
    return False


def safe_filename_from_url(url: str) -> str:
    parsed = urllib.parse.urlparse(url)
    name = urllib.parse.unquote(Path(parsed.path).name)
    return re.sub(r"[^A-Za-z0-9._ -]+", "_", name).strip()


def slugify_filename(name: str) -> str:
    stem, ext = Path(name).stem, Path(name).suffix.lower()
    slug = re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-")
    return f"{slug}{ext}"


def collect_equipment_tasks(include_expansions: bool) -> list[DownloadTask]:
    galeria_path = DOCS_DIR / "galeria.csv"
    tasks: list[DownloadTask] = []
    with galeria_path.open("r", encoding="utf-8", newline="") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            ref_url = (row.get("Referência externa") or "").strip()
            if not ref_url:
                continue
            raw_ids = (row.get("IDs da caixa básica") or "").strip()
            card_ids = tuple(
                item.strip() for item in raw_ids.split(",") if item.strip()
            )
            is_base = len(card_ids) > 0
            if not is_base and not include_expansions:
                continue

            subdir = "base" if is_base else "expansions"
            filename = slugify_filename(safe_filename_from_url(ref_url))
            dest = OUT_DIR / "equipment" / subdir / filename
            tasks.append(
                DownloadTask(
                    category=f"equipment/{subdir}",
                    label=f"{row.get('Nome em português', '').strip()} ({row.get('Nome em inglês', '').strip()})",
                    source_url=ref_url,
                    download_url=to_raw_github_url(ref_url),
                    dest_path=dest,
                    card_ids=card_ids,
                    expansion=(row.get("Conjunto") or "").strip(),
                )
            )
    return tasks


def collect_fontes_tasks() -> list[DownloadTask]:
    fontes_path = DOCS_DIR / "fontes.md"
    text = fontes_path.read_text(encoding="utf-8")
    link_pattern = re.compile(r"\[([^\]]+)\]\((https://[^)\s]+\.webp)\)")
    tasks: list[DownloadTask] = []
    seen_urls: set[str] = set()

    for label, url in link_pattern.findall(text):
        if url in seen_urls:
            continue
        seen_urls.add(url)
        fname = safe_filename_from_url(url)

        if "Spawn-Cards-FRONT-" in fname:
            num_match = re.search(r"FRONT-(\d+)\.webp$", fname)
            card_id = f"Z{int(num_match.group(1)):02d}" if num_match else ""
            tasks.append(
                DownloadTask(
                    category="spawn",
                    label=label,
                    source_url=url,
                    download_url=url,
                    dest_path=OUT_DIR / "spawn" / (f"{card_id}-{fname}" if card_id else fname),
                    card_ids=(card_id,) if card_id else (),
                )
            )
        elif "Equipment-Cards" in fname:
            tasks.append(
                DownloadTask(
                    category="official-samples",
                    label=label,
                    source_url=url,
                    download_url=url,
                    dest_path=OUT_DIR / "official-samples" / fname,
                )
            )
        elif re.match(r"^[fm](Abomination|Fatty|Necromancer|Runner|Walkers)", fname):
            tasks.append(
                DownloadTask(
                    category="zombies",
                    label=label,
                    source_url=url,
                    download_url=url,
                    dest_path=OUT_DIR / "zombies" / fname,
                )
            )
    return tasks


def download_one(task: DownloadTask, force: bool, dry_run: bool) -> dict[str, object]:
    rel_dest = task.dest_path.relative_to(ROOT).as_posix()
    if not force and task.dest_path.exists():
        existing = task.dest_path.read_bytes()
        if is_valid_image_bytes(existing):
            return {
                "status": "skipped",
                "category": task.category,
                "label": task.label,
                "path": rel_dest,
                "bytes": len(existing),
                "card_ids": list(task.card_ids),
                "source_url": task.source_url,
            }

    if dry_run:
        return {
            "status": "dry-run",
            "category": task.category,
            "label": task.label,
            "path": rel_dest,
            "bytes": 0,
            "card_ids": list(task.card_ids),
            "source_url": task.source_url,
        }

    req = urllib.request.Request(
        task.download_url,
        headers={"User-Agent": USER_AGENT},
    )
    last_error = ""
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as resp:
                data = resp.read()
            if not is_valid_image_bytes(data):
                return {
                    "status": "failed",
                    "category": task.category,
                    "label": task.label,
                    "path": rel_dest,
                    "error": f"Conteúdo inválido (não é JPEG/PNG/WebP, {len(data)} bytes)",
                    "card_ids": list(task.card_ids),
                    "source_url": task.source_url,
                }
            task.dest_path.parent.mkdir(parents=True, exist_ok=True)
            task.dest_path.write_bytes(data)
            return {
                "status": "downloaded",
                "category": task.category,
                "label": task.label,
                "path": rel_dest,
                "bytes": len(data),
                "card_ids": list(task.card_ids),
                "source_url": task.source_url,
            }
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = str(exc)
            if attempt == 0:
                continue

    return {
        "status": "failed",
        "category": task.category,
        "label": task.label,
        "path": rel_dest,
        "error": last_error,
        "card_ids": list(task.card_ids),
        "source_url": task.source_url,
    }


def build_base_deck_coverage(results: list[dict[str, object]]) -> dict[str, object]:
    """Cruza os 125 exemplares de docs/cartas.csv (E01–E71 e Z01–Z54) com os arquivos baixados."""
    id_to_path: dict[str, str] = {}
    for item in results:
        if item["status"] in ("downloaded", "skipped"):
            for cid in item.get("card_ids", []):
                id_to_path[str(cid)] = str(item["path"])

    cartas_path = DOCS_DIR / "cartas.csv"
    cards_index: list[dict[str, object]] = []
    missing_equipment: list[dict[str, str]] = []
    variant_check_equipment: list[dict[str, str]] = []
    missing_spawn: list[dict[str, str]] = []

    with cartas_path.open("r", encoding="utf-8", newline="") as fh:
        for row in csv.DictReader(fh):
            cid = (row.get("ID") or "").strip()
            name_pt = (row.get("Carta ou categoria") or "").strip()
            name_en = (row.get("Nome ou categoria em inglês") or "").strip()
            match_note = (row.get("Correspondência") or "").strip()
            visual_ref = (row.get("Referência visual") or "").strip()
            image_path = id_to_path.get(cid)

            needs_variant_check = "Verificar variante" in match_note
            entry = {
                "id": cid,
                "name_pt": name_pt,
                "name_en": name_en,
                "image": image_path,
                "needs_variant_check": needs_variant_check,
                "visual_ref": visual_ref,
            }
            cards_index.append(entry)

            if cid.startswith("E"):
                if not image_path:
                    missing_equipment.append({"id": cid, "name_pt": name_pt, "name_en": name_en})
                elif needs_variant_check:
                    variant_check_equipment.append(
                        {"id": cid, "name_pt": name_pt, "name_en": name_en, "image": image_path}
                    )
            elif cid.startswith("Z"):
                if not image_path:
                    missing_spawn.append(
                        {"id": cid, "category": name_pt, "visual_ref": visual_ref}
                    )

    total_e = sum(1 for c in cards_index if str(c["id"]).startswith("E"))
    covered_e = sum(1 for c in cards_index if str(c["id"]).startswith("E") and c["image"])
    total_z = sum(1 for c in cards_index if str(c["id"]).startswith("Z"))
    covered_z = sum(1 for c in cards_index if str(c["id"]).startswith("Z") and c["image"])

    return {
        "summary": {
            "equipment_base_cards_total": total_e,
            "equipment_base_cards_covered": covered_e,
            "equipment_base_cards_missing": len(missing_equipment),
            "equipment_variant_check_needed": len(variant_check_equipment),
            "spawn_cards_total": total_z,
            "spawn_cards_covered": covered_z,
            "spawn_cards_missing": len(missing_spawn),
        },
        "missing_equipment": missing_equipment,
        "variant_check_equipment": variant_check_equipment,
        "missing_spawn_count": len(missing_spawn),
        "missing_spawn_ids": [m["id"] for m in missing_spawn],
        "cards": cards_index,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Baixa imagens de cartas e inimigos mapeadas em docs/ para references/cards/."
    )
    parser.add_argument("--force", action="store_true", help="Rebaixa arquivos já existentes.")
    parser.add_argument(
        "--base-only",
        action="store_true",
        help="Baixa apenas os 32 equipamentos da caixa básica (ignora Wulfsburg/Kickstarter).",
    )
    parser.add_argument("--dry-run", action="store_true", help="Lista o que seria baixado sem gravar.")
    args = parser.parse_args(argv)

    tasks = collect_equipment_tasks(include_expansions=not args.base_only)
    tasks.extend(collect_fontes_tasks())

    results: list[dict[str, object]] = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(download_one, t, args.force, args.dry_run) for t in tasks]
        for fut in as_completed(futures):
            results.append(fut.result())

    results.sort(key=lambda r: (str(r["category"]), str(r["path"])))

    by_category: dict[str, dict[str, int]] = {}
    for item in results:
        cat = str(item["category"])
        bucket = by_category.setdefault(
            cat, {"downloaded": 0, "skipped": 0, "failed": 0, "dry-run": 0}
        )
        bucket[str(item["status"])] += 1

    coverage = build_base_deck_coverage(results)
    manifest = {
        "totals": {
            "tasks": len(tasks),
            "downloaded": sum(1 for r in results if r["status"] == "downloaded"),
            "skipped": sum(1 for r in results if r["status"] == "skipped"),
            "failed": sum(1 for r in results if r["status"] == "failed"),
        },
        "by_category": by_category,
        "base_deck_coverage": coverage["summary"],
        "missing_equipment": coverage["missing_equipment"],
        "variant_check_equipment": coverage["variant_check_equipment"],
        "missing_spawn_ids": coverage["missing_spawn_ids"],
        "files": results,
        "cards": coverage["cards"],
    }

    if not args.dry_run:
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        manifest_path = OUT_DIR / "manifest.json"
        manifest_path.write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

    print(json.dumps({k: v for k, v in manifest.items() if k not in ("files", "cards")}, ensure_ascii=False, indent=2))
    failed = [r for r in results if r["status"] == "failed"]
    if failed:
        print("\nFalhas:", file=sys.stderr)
        for item in failed:
            print(f"  - {item['label']} ({item['source_url']}): {item['error']}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
