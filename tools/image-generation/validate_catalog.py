#!/usr/bin/env python3
"""Valida o catálogo mestre de geração de imagens-base (tools/image-generation/manifest.json).

Uso:
  python3 tools/image-generation/validate_catalog.py
  python3 tools/image-generation/validate_catalog.py --pending
  python3 tools/image-generation/validate_catalog.py --pending --category equipamentos --json
  python3 tools/image-generation/validate_catalog.py --check-outputs
"""

from __future__ import annotations

import argparse
import json
import struct
import sys
from collections import Counter
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent.parent
DEFAULT_MANIFEST = SCRIPT_DIR / "manifest.json"
REQUIRED_ASSET_FIELDS = (
    "id",
    "name",
    "category",
    "reference_images",
    "target_glb",
    "output_path",
    "landmarks",
)
VALID_CATEGORIES = ("herois", "inimigos", "variantes", "equipamentos")
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def read_png_dimensions(path: Path) -> tuple[int, int] | None:
    """Lê largura e altura diretamente do cabeçalho PNG IHDR sem dependências externas."""
    with path.open("rb") as fh:
        header = fh.read(24)
    if len(header) < 24 or header[:8] != PNG_SIGNATURE or header[12:16] != b"IHDR":
        return None
    width, height = struct.unpack(">II", header[16:24])
    return width, height


def load_manifest(manifest_path: Path = DEFAULT_MANIFEST) -> dict[str, Any]:
    with manifest_path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, dict) or not isinstance(data.get("assets"), list):
        raise ValueError(f"Manifesto inválido em {manifest_path}")
    return data


def validate_catalog(
    manifest_path: Path = DEFAULT_MANIFEST,
    repo_root: Path = REPO_ROOT,
    *,
    check_outputs: bool = False,
) -> dict[str, Any]:
    manifest = load_manifest(manifest_path)
    assets: list[dict[str, Any]] = manifest["assets"]

    errors: list[str] = []
    warnings: list[str] = []
    seen_ids: set[str] = set()
    seen_outputs: set[str] = set()
    seen_glbs: set[str] = set()

    statuses: list[dict[str, Any]] = []
    counts_by_cat: dict[str, dict[str, int]] = {
        cat: {"total": 0, "generated": 0, "pending": 0} for cat in VALID_CATEGORIES
    }

    for idx, asset in enumerate(assets):
        missing_fields = [f for f in REQUIRED_ASSET_FIELDS if f not in asset]
        if missing_fields:
            errors.append(f"Asset #{idx} ({asset.get('id', '?')}) sem campos: {missing_fields}")
            continue

        aid = asset["id"]
        cat = asset["category"]
        if cat not in VALID_CATEGORIES:
            errors.append(f"{aid}: categoria inválida '{cat}'")
            continue

        if aid in seen_ids:
            errors.append(f"ID duplicado: {aid}")
        seen_ids.add(aid)

        out_rel = asset["output_path"]
        if out_rel in seen_outputs:
            errors.append(f"output_path duplicado: {out_rel}")
        seen_outputs.add(out_rel)

        glb_rel = asset["target_glb"]
        if glb_rel in seen_glbs:
            errors.append(f"target_glb duplicado: {glb_rel}")
        seen_glbs.add(glb_rel)

        refs = asset["reference_images"]
        if not isinstance(refs, list) or not refs:
            errors.append(f"{aid}: reference_images deve ser lista não vazia")
        else:
            for ref in refs:
                ref_path = repo_root / ref
                if not ref_path.is_file() or ref_path.stat().st_size == 0:
                    errors.append(f"{aid}: referência ausente ou vazia: {ref}")

        glb_path = repo_root / glb_rel
        if not glb_path.is_file() or glb_path.stat().st_size == 0:
            errors.append(f"{aid}: target_glb ausente ou vazio: {glb_rel}")

        if not isinstance(asset["landmarks"], list) or len(asset["landmarks"]) < 2:
            errors.append(f"{aid}: landmarks deve listar ao menos 2 detalhes visuais")

        out_path = repo_root / out_rel
        generated = out_path.is_file() and out_path.stat().st_size > 0
        output_info: dict[str, Any] = {"exists": generated}

        if generated and check_outputs:
            dims = read_png_dimensions(out_path)
            if dims is None:
                errors.append(f"{aid}: arquivo gerado não é PNG válido: {out_rel}")
            else:
                width, height = dims
                output_info["width"] = width
                output_info["height"] = height
                output_info["size_bytes"] = out_path.stat().st_size
                if width != 1024 or height != 1024:
                    warnings.append(
                        f"{aid}: dimensões {width}x{height} (recomendado 1024x1024): {out_rel}"
                    )

        counts_by_cat[cat]["total"] += 1
        if generated:
            counts_by_cat[cat]["generated"] += 1
        else:
            counts_by_cat[cat]["pending"] += 1

        statuses.append(
            {
                "id": aid,
                "name": asset["name"],
                "category": cat,
                "subcategory": asset.get("subcategory"),
                "status": "generated" if generated else "pending",
                "reference_images": refs,
                "target_glb": glb_rel,
                "output_path": out_rel,
                "output_info": output_info,
            }
        )

    # Cross-check: garantir que nenhum GLB ativo de previews/{herois,inimigos,variantes,equipamentos} ficou de fora
    for cat in VALID_CATEGORIES:
        cat_dir = repo_root / "previews" / cat
        if not cat_dir.is_dir():
            errors.append(f"Diretório de previews ausente: previews/{cat}")
            continue
        for glb in sorted(cat_dir.glob("*.glb")):
            rel = f"previews/{cat}/{glb.name}"
            if rel not in seen_glbs:
                errors.append(f"GLB ativo fora do manifest.json: {rel}")

    cat_counter = Counter(s["status"] for s in statuses)
    return {
        "schemaVersion": manifest.get("schemaVersion"),
        "total": len(statuses),
        "generated": cat_counter.get("generated", 0),
        "pending": cat_counter.get("pending", 0),
        "by_category": counts_by_cat,
        "errors": errors,
        "warnings": warnings,
        "assets": statuses,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Valida o catálogo de geração de imagens 2D -> 3D.")
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument("--category", choices=VALID_CATEGORIES, help="Filtra por categoria.")
    parser.add_argument("--pending", action="store_true", help="Mostra apenas itens pendentes.")
    parser.add_argument("--check-outputs", action="store_true", help="Valida magic bytes e dimensões dos PNGs gerados.")
    parser.add_argument("--json", action="store_true", help="Saída estruturada em JSON.")
    args = parser.parse_args(argv)

    result = validate_catalog(args.manifest, check_outputs=args.check_outputs)
    filtered = result["assets"]
    if args.category:
        filtered = [a for a in filtered if a["category"] == args.category]
    if args.pending:
        filtered = [a for a in filtered if a["status"] == "pending"]

    if args.json:
        payload = {
            "schemaVersion": result["schemaVersion"],
            "total": result["total"],
            "generated": result["generated"],
            "pending": result["pending"],
            "by_category": result["by_category"],
            "errors": result["errors"],
            "warnings": result["warnings"],
            "items": filtered,
        }
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        return 1 if result["errors"] else 0

    print(
        f"Catálogo image-generation v{result['schemaVersion']}: "
        f"{result['generated']}/{result['total']} gerados | {result['pending']} pendentes"
    )
    for cat in VALID_CATEGORIES:
        c = result["by_category"][cat]
        print(f"  - {cat:13s}: {c['generated']:2d}/{c['total']:2d} gerados ({c['pending']} pendentes)")

    if args.pending or args.category:
        label = "pendentes" if args.pending else "itens"
        print(f"\nLista de {label} ({len(filtered)}):")
        for item in filtered:
            refs_joined = ", ".join(item["reference_images"])
            print(f"  [{item['status']:9s}] {item['category']}/{item['id']}")
            print(f"      refs: {refs_joined}")
            print(f"      out : {item['output_path']}")

    if result["warnings"]:
        print(f"\nAvisos ({len(result['warnings'])}):")
        for w in result["warnings"]:
            print(f"  WARN: {w}")

    if result["errors"]:
        print(f"\nErros ({len(result['errors'])}):")
        for e in result["errors"]:
            print(f"  ERROR: {e}")
        return 1

    print("\nOK: todas as referências e GLBs alvo existem no repositório.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
