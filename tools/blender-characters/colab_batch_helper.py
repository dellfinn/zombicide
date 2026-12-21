#!/usr/bin/env python3
"""Local helper for packing inputs and importing Google Colab batch 3D outputs.

Subcommands:
  pack   - Collects clean front concept images into `zombicide_inputs_batch.zip`
           with a `batch_manifest.json` ready to upload to Colab.
  import - Unpacks `zombicide_outputs_batch.zip` (or a folder of raw GLBs),
           runs Blender 5.3 optimization (head/eye protection, Draco + WebP),
           applies the canonical Zombicide armature when a template exists, and
           renders 4-angle EEVEE studio turntables.

Never overwrites the 106 active game GLBs in `previews/herois/` or `previews/inimigos/`.
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from typing import Any

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
DEFAULT_INPUTS_DIR = os.path.join(REPO_ROOT, "previews", "pipeline", "generated", "inputs")
DEFAULT_PACK_ZIP = os.path.join(
    REPO_ROOT, "previews", "pipeline", "colab_export", "zombicide_inputs_batch.zip"
)
DEFAULT_OUT_DIR = os.path.join(REPO_ROOT, "previews", "pipeline", "generated")
OPTIMIZE_SCRIPT = os.path.join(SCRIPT_DIR, "optimize_for_web.py")
AUTORIG_SCRIPT = os.path.join(SCRIPT_DIR, "autorig_character.py")
BLENDER_BIN = "/Applications/Blender.app/Contents/MacOS/Blender"
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}

# Canonical Zombicide: Black Plague registry mapping character keys -> archetype, template rig & quality tier
CHARACTER_REGISTRY: dict[str, dict[str, str]] = {
    "ann": {
        "archetype": "humanoid_hero",
        "template_rig": "previews/herois/ann.glb",
        "anim_glb": "previews/animacoes/ann.glb",
        "quality_tier": "high",
    },
    "baldric": {
        "archetype": "humanoid_hero",
        "template_rig": "previews/herois/baldric.glb",
        "anim_glb": "previews/animacoes/baldric.glb",
        "quality_tier": "high",
    },
    "clovis": {
        "archetype": "humanoid_hero",
        "template_rig": "previews/herois/clovis.glb",
        "anim_glb": "previews/animacoes/clovis.glb",
        "quality_tier": "high",
    },
    "nelly": {
        "archetype": "humanoid_hero",
        "template_rig": "previews/herois/nelly.glb",
        "anim_glb": "previews/animacoes/nelly.glb",
        "quality_tier": "high",
    },
    "samson": {
        "archetype": "humanoid_hero",
        "template_rig": "previews/herois/samson.glb",
        "anim_glb": "previews/animacoes/samson.glb",
        "quality_tier": "high",
    },
    "silas": {
        "archetype": "humanoid_hero",
        "template_rig": "previews/herois/silas.glb",
        "anim_glb": "previews/animacoes/silas.glb",
        "quality_tier": "high",
    },
    "abominacao": {
        "archetype": "humanoid_brute",
        "template_rig": "previews/inimigos/abominacao.glb",
        "anim_glb": "previews/animacoes/abominacao.glb",
        "quality_tier": "high",
    },
    "aberracao": {
        "archetype": "humanoid_brute",
        "template_rig": "previews/inimigos/aberracao.glb",
        "anim_glb": "previews/animacoes/aberracao.glb",
        "quality_tier": "high",
    },
    "balofo": {
        "archetype": "humanoid_brute",
        "template_rig": "previews/inimigos/balofo.glb",
        "anim_glb": "previews/animacoes/balofo.glb",
        "quality_tier": "high",
    },
    "corredor": {
        "archetype": "humanoid_zombie",
        "template_rig": "previews/inimigos/corredor.glb",
        "anim_glb": "previews/animacoes/corredor.glb",
        "quality_tier": "balanced",
    },
    "lerdo": {
        "archetype": "humanoid_zombie",
        "template_rig": "previews/inimigos/lerdo.glb",
        "anim_glb": "previews/animacoes/lerdo.glb",
        "quality_tier": "balanced",
    },
    "necromante": {
        "archetype": "humanoid_zombie",
        "template_rig": "previews/inimigos/necromante.glb",
        "anim_glb": "previews/animacoes/necromante.glb",
        "quality_tier": "high",
    },
}

TIER_MAX_TRIS: dict[str, int] = {
    "high": 28000,
    "balanced": 16000,
}

_STRIP_SUFFIXES = (
    "_colab_raw",
    "_colab_hq",
    "_ai3d_raw",
    "_ai3d_web",
    "_3d_ref",
    "_front",
    "_shape",
    "_raw",
    "_ref",
)


def _normalize_id(filename: str) -> str:
    stem = Path(filename).stem.lower()
    changed = True
    while changed:
        changed = False
        for suf in _STRIP_SUFFIXES:
            if stem.endswith(suf) and len(stem) > len(suf):
                stem = stem[: -len(suf)]
                changed = True
    stem = re.sub(r"[^a-z0-9_]+", "_", stem).strip("_")
    return stem or "character"


def resolve_character_profile(filename: str) -> dict[str, Any]:
    """Map an input image or Colab output GLB filename to its canonical archetype & rig."""
    clean_id = _normalize_id(filename)
    matched_key = None
    for key in sorted(CHARACTER_REGISTRY.keys(), key=len, reverse=True):
        if clean_id == key or clean_id.startswith(f"{key}_"):
            matched_key = key
            break

    if matched_key is not None:
        entry = CHARACTER_REGISTRY[matched_key]
        tier = entry["quality_tier"]
        return {
            "id": clean_id,
            "canonicalKey": matched_key,
            "archetype": entry["archetype"],
            "templateRig": entry["template_rig"],
            "animGlb": entry["anim_glb"],
            "qualityTier": tier,
            "recommendedMaxTris": TIER_MAX_TRIS[tier],
        }

    return {
        "id": clean_id,
        "canonicalKey": None,
        "archetype": "humanoid_hero",
        "templateRig": None,
        "animGlb": None,
        "qualityTier": "high",
        "recommendedMaxTris": TIER_MAX_TRIS["high"],
    }


def cmd_pack(args: argparse.Namespace) -> int:
    inputs_dir = Path(os.path.abspath(args.inputs_dir))
    out_zip = Path(os.path.abspath(args.out_zip))
    if not inputs_dir.is_dir():
        print(f"ERRO: pasta de entradas não encontrada: {inputs_dir}", file=sys.stderr)
        return 2

    all_images = sorted(
        p for p in inputs_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS
    )
    if args.include_pattern:
        all_images = [p for p in all_images if p.match(args.include_pattern)]

    selected: list[Path] = []
    for p in all_images:
        stem = p.stem.lower()
        if args.single_view_only and (
            stem.endswith("_back") or stem.endswith("_right") or stem.endswith("_left")
        ):
            continue
        selected.append(p)

    if not selected:
        print("ERRO: nenhuma imagem selecionada para empacotar.", file=sys.stderr)
        return 2

    items = [
        {
            "filename": p.name,
            **resolve_character_profile(p.name),
        }
        for p in selected
    ]
    tier_counts: dict[str, int] = {}
    for item in items:
        tier = str(item["qualityTier"])
        tier_counts[tier] = tier_counts.get(tier, 0) + 1

    manifest = {
        "schemaVersion": "1.1.0",
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "items": items,
    }

    out_zip.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("batch_manifest.json", json.dumps(manifest, indent=2, ensure_ascii=False))
        for p in selected:
            zf.write(p, arcname=p.name)

    payload = {
        "zip": str(out_zip),
        "count": len(selected),
        "bytes": out_zip.stat().st_size,
        "tierCounts": tier_counts,
        "files": [p.name for p in selected],
    }
    print(f"COLAB_PACK_DONE:{json.dumps(payload, ensure_ascii=False)}")
    return 0


def _render_turntable(glb_path: str, out_png: str) -> None:
    if not os.path.isfile(BLENDER_BIN):
        return
    with tempfile.TemporaryDirectory() as tmpdir:
        expr = (
            "import os, sys, bpy; "
            f"sys.path.insert(0, {SCRIPT_DIR!r}); "
            "from character_style_kit import reset_scene, compute_visible_bounds, setup_character_studio_rig, render_camera_view; "
            "reset_scene(); "
            f"bpy.ops.import_scene.gltf(filepath={os.path.abspath(glb_path)!r}); "
            "meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name != 'Icosphere']; "
            "min_v, max_v, center, radius = compute_visible_bounds(meshes); "
            "setup_character_studio_rig(center, radius, size=512, exposure=0.30); "
            f"[render_camera_view(center, radius, v, os.path.join({tmpdir!r}, f'{{v}}.png')) for v in ('front', '34', 'side', 'back')]"
        )
        subprocess.check_call([BLENDER_BIN, "--background", "--python-expr", expr])
        stitch = (
            "import os; from PIL import Image, ImageDraw; "
            f"rdir = {tmpdir!r}; "
            "views = [('Front 3D', 'front.png'), ('3/4 3D', '34.png'), ('Side 3D', 'side.png'), ('Back 3D', 'back.png')]; "
            "sheet = Image.new('RGB', (512 * 4, 548), (21, 26, 34)); "
            "draw = ImageDraw.Draw(sheet); "
            "[sheet.paste(Image.open(os.path.join(rdir, f)).convert('RGB'), (i * 512, 36)) or draw.text((i * 512 + 14, 10), lbl, fill=(235, 240, 248)) for i, (lbl, f) in enumerate(views)]; "
            f"sheet.save({os.path.abspath(out_png)!r})"
        )
        os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
        subprocess.check_call(["uv", "run", "--with", "pillow", "python3", "-c", stitch])


def _select_glbs(source_dir: Path) -> list[Path]:
    all_glbs = sorted(p for p in source_dir.rglob("*.glb") if p.is_file())
    raw_ids = {p.stem[:-4] for p in all_glbs if p.stem.lower().endswith("_raw")}
    selected: list[Path] = []
    for p in all_glbs:
        stem_low = p.stem.lower()
        if stem_low.endswith("_shape") and stem_low[:-6] in raw_ids:
            continue
        selected.append(p)
    return selected


def cmd_import(args: argparse.Namespace) -> int:
    out_dir = Path(os.path.abspath(args.out_dir))
    out_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmpdir:
        if args.zip:
            zip_path = Path(os.path.abspath(args.zip))
            if not zip_path.is_file():
                print(f"ERRO: ZIP não encontrado: {zip_path}", file=sys.stderr)
                return 2
            source_dir = Path(tmpdir)
            with zipfile.ZipFile(zip_path, "r") as zf:
                zf.extractall(source_dir)
        else:
            source_dir = Path(os.path.abspath(args.dir))
            if not source_dir.is_dir():
                print(f"ERRO: pasta não encontrada: {source_dir}", file=sys.stderr)
                return 2

        glbs = _select_glbs(source_dir)
        if not glbs:
            print("ERRO: nenhum arquivo .glb encontrado na origem.", file=sys.stderr)
            return 2

        summary: list[dict[str, Any]] = []
        for glb in glbs:
            profile = resolve_character_profile(glb.name)
            cid = profile["id"]
            raw_dst = out_dir / f"{cid}_colab_raw.glb"
            hq_dst = out_dir / f"{cid}_colab_hq.glb"
            hq_report = out_dir / f"{cid}_colab_hq_report.json"
            rig_dst = out_dir / f"{cid}_colab_rigged.glb"
            rig_report = out_dir / f"{cid}_colab_rig_report.json"
            turntable_png = out_dir / f"{cid}_colab_turntable.png"

            max_tris_used = (
                int(args.max_tris)
                if args.max_tris is not None
                else int(profile["recommendedMaxTris"])
            )
            normal_strength_used = 0.0 if args.no_normal_map else float(args.normal_map_strength)

            entry: dict[str, Any] = {
                **profile,
                "sourceGlb": glb.name,
                "rawGlb": str(raw_dst),
                "hqGlb": str(hq_dst),
                "riggedGlb": None,
                "turntablePng": None,
                "maxTrisUsed": max_tris_used,
                "normalMapStrength": normal_strength_used,
            }

            if args.dry_run:
                summary.append(entry)
                continue

            shutil.copyfile(glb, raw_dst)
            opt_cmd = [
                sys.executable,
                OPTIMIZE_SCRIPT,
                "--input",
                str(raw_dst),
                "--output",
                str(hq_dst),
                "--archetype",
                profile["archetype"],
                "--max-tris",
                str(max_tris_used),
                "--max-texture-size",
                str(args.max_texture_size),
                "--rotate-y",
                str(args.rotate_y),
                "--normal-map-strength",
                str(normal_strength_used),
                "--report",
                str(hq_report),
            ]
            subprocess.check_call(opt_cmd)

            final_preview_glb = hq_dst
            tpl_rel = profile.get("templateRig")
            tpl_abs = os.path.join(REPO_ROOT, tpl_rel) if tpl_rel else None
            if (not args.skip_rig) and tpl_abs and os.path.isfile(tpl_abs):
                rig_cmd = [
                    sys.executable,
                    AUTORIG_SCRIPT,
                    "--input",
                    str(hq_dst),
                    "--template-rig",
                    tpl_abs,
                    "--output",
                    str(rig_dst),
                    "--archetype",
                    profile["archetype"],
                    "--max-texture-size",
                    str(args.max_texture_size),
                    "--report",
                    str(rig_report),
                ]
                subprocess.check_call(rig_cmd)
                entry["riggedGlb"] = str(rig_dst)
                final_preview_glb = rig_dst

            if not args.skip_render:
                _render_turntable(str(final_preview_glb), str(turntable_png))
                entry["turntablePng"] = str(turntable_png)

            summary.append(entry)

    summary_path = out_dir / "colab_import_summary.json"
    result_doc = {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "dryRun": bool(args.dry_run),
        "count": len(summary),
        "items": summary,
    }
    if not args.dry_run:
        summary_path.write_text(json.dumps(result_doc, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"COLAB_IMPORT_DONE:{json.dumps(result_doc, ensure_ascii=False)}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Empacota entradas e importa lotes 3D do Google Colab (Hunyuan3D-2.1)."
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_pack = sub.add_parser("pack", help="Cria ZIP de imagens limpas para upload no Colab.")
    p_pack.add_argument("--inputs-dir", default=DEFAULT_INPUTS_DIR)
    p_pack.add_argument("--out-zip", default=DEFAULT_PACK_ZIP)
    p_pack.add_argument("--include-pattern", default=None)
    p_pack.add_argument(
        "--all-views",
        dest="single_view_only",
        action="store_false",
        default=True,
        help="Inclui também recortes _back/_left/_right no ZIP.",
    )
    p_pack.set_defaults(func=cmd_pack)

    p_imp = sub.add_parser("import", help="Importa, otimiza e aplica auto-rig nos GLBs do Colab.")
    src = p_imp.add_mutually_exclusive_group(required=True)
    src.add_argument("--zip", help="Caminho do zombicide_outputs_batch.zip baixado do Colab.")
    src.add_argument("--dir", help="Pasta local com arquivos .glb brutos.")
    p_imp.add_argument("--out-dir", default=DEFAULT_OUT_DIR)
    p_imp.add_argument(
        "--max-tris",
        type=int,
        default=None,
        help="Sobrescreve o orçamento automático por tier (padrão: 28000 high / 16000 balanced).",
    )
    p_imp.add_argument("--max-texture-size", type=int, default=2048)
    p_imp.add_argument(
        "--normal-map-strength",
        type=float,
        default=0.55,
        help="Força do Normal Map Sobel automático gerado quando ausente (padrão: 0.55).",
    )
    p_imp.add_argument(
        "--no-normal-map",
        action="store_true",
        help="Desativa geração automática de Normal Map Sobel na importação.",
    )
    p_imp.add_argument("--rotate-y", type=float, default=0.0)
    p_imp.add_argument("--skip-rig", action="store_true")
    p_imp.add_argument("--skip-render", action="store_true")
    p_imp.add_argument("--dry-run", action="store_true")
    p_imp.set_defaults(func=cmd_import)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    sys.exit(main())
