#!/usr/bin/env python3
"""End-to-end free AI Image-to-3D -> Blender 5.3 Draco/WebP -> Three.js runner.

Generates raw .glb meshes via Hugging Face ZeroGPU Spaces and immediately
optimizes them with Blender 5.3 (archetype scale, Y=0 grounding, decimation,
texture cap, Draco + WebP compression).

Outputs go to `previews/pipeline/generated/` by default so the 106 active GLBs
in `previews/` are never overwritten unless `--output` is explicitly provided.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
DEFAULT_OUT_DIR = os.path.join(REPO_ROOT, "previews", "pipeline", "generated")
GENERATE_SCRIPT = os.path.join(SCRIPT_DIR, "generate_image_to_3d.py")
OPTIMIZE_SCRIPT = os.path.join(SCRIPT_DIR, "optimize_for_web.py")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Pipeline completo: Imagem 2D -> Image-to-3D grátis -> Otimização Blender 5.3 (Draco/WebP)."
    )
    parser.add_argument("--id", required=True, help="Identificador do personagem/modelo (ex.: abominacao_v2).")
    parser.add_argument(
        "--archetype",
        default="humanoid_brute",
        help="Arquétipo em archetypes.json (padrão: humanoid_brute).",
    )
    parser.add_argument("--image", help="Imagem 2D principal (fundo neutro, corpo inteiro).")
    parser.add_argument("--front", help="Vista frontal opcional (multi-view).")
    parser.add_argument("--back", help="Vista traseira opcional (multi-view).")
    parser.add_argument("--left", help="Vista lateral esquerda opcional (multi-view).")
    parser.add_argument("--right", help="Vista lateral direita opcional (multi-view).")
    parser.add_argument(
        "--provider",
        default="hunyuan3d-2.1",
        choices=["hunyuan3d-2.1", "hunyuan3d-2mv", "hunyuan3d-2", "trellis2"],
        help="Provedor gratuito de Image-to-3D (padrão: hunyuan3d-2.1).",
    )
    parser.add_argument(
        "--fallback",
        action="store_true",
        help="Aciona fallback automático para outros Spaces caso o provedor principal falhe.",
    )
    parser.add_argument(
        "--shape-only",
        action="store_true",
        help="Gera apenas geometria no Hunyuan3D (sem textura PBR).",
    )
    parser.add_argument("--seed", type=int, default=1234, help="Seed determinística.")
    parser.add_argument("--steps", type=int, default=None, help="Passos de inferência do gerador.")
    parser.add_argument(
        "--skip-generate",
        action="store_true",
        help="Pula a geração remota e otimiza um .glb já existente informado em --raw-glb.",
    )
    parser.add_argument("--raw-glb", help="Caminho de um .glb bruto existente (usado com --skip-generate).")
    parser.add_argument("--output", help="Caminho final do .glb otimizado (opcional).")
    parser.add_argument("--rotate-y", type=float, default=0.0, help="Rotação Y (graus) na otimização.")
    parser.add_argument("--max-tris", type=int, default=None, help="Sobrescreve recommendedMaxTris.")
    parser.add_argument("--target-height", type=float, default=None, help="Sobrescreve altura em metros.")
    parser.add_argument("--max-texture-size", type=int, default=1024, help="Tamanho máximo de textura (px).")
    parser.add_argument("--dry-run", action="store_true", help="Apenas exibe os comandos planejados.")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    os.makedirs(DEFAULT_OUT_DIR, exist_ok=True)
    raw_glb = args.raw_glb or os.path.join(DEFAULT_OUT_DIR, f"{args.id}_raw.glb")
    web_glb = args.output or os.path.join(DEFAULT_OUT_DIR, f"{args.id}_web.glb")
    report_path = os.path.join(DEFAULT_OUT_DIR, f"{args.id}_optimize_report.json")

    gen_cmd: list[str] | None = None
    if not args.skip_generate:
        gen_cmd = ["uv", "run", GENERATE_SCRIPT, "--provider", args.provider, "--out", raw_glb, "--seed", str(args.seed)]
        if args.fallback:
            gen_cmd.append("--fallback")
        if args.shape_only:
            gen_cmd.append("--shape-only")
        if args.steps is not None:
            gen_cmd.extend(["--steps", str(args.steps)])
        for flag, val in (
            ("--image", args.image),
            ("--front", args.front),
            ("--back", args.back),
            ("--left", args.left),
            ("--right", args.right),
        ):
            if val:
                gen_cmd.extend([flag, val])
    elif not args.raw_glb:
        print("ERRO: --skip-generate exige --raw-glb <arquivo.glb>.", file=sys.stderr)
        return 2

    opt_cmd = [
        sys.executable,
        OPTIMIZE_SCRIPT,
        "--input",
        raw_glb,
        "--output",
        web_glb,
        "--archetype",
        args.archetype,
        "--rotate-y",
        str(args.rotate_y),
        "--max-texture-size",
        str(args.max_texture_size),
        "--report",
        report_path,
    ]
    if args.max_tris is not None:
        opt_cmd.extend(["--max-tris", str(args.max_tris)])
    if args.target_height is not None:
        opt_cmd.extend(["--target-height", str(args.target_height)])

    if args.dry_run:
        print(
            json.dumps(
                {
                    "dryRun": True,
                    "id": args.id,
                    "rawGlb": raw_glb,
                    "webGlb": web_glb,
                    "reportPath": report_path,
                    "generateCmd": gen_cmd,
                    "optimizeCmd": opt_cmd,
                },
                indent=2,
                ensure_ascii=False,
            )
        )
        return 0

    if gen_cmd is not None:
        print("=== Etapa 1/2: Geração Image-to-3D (Hugging Face ZeroGPU) ===", flush=True)
        res = subprocess.run(gen_cmd, check=False)
        if res.returncode != 0:
            return res.returncode

    print("=== Etapa 2/2: Otimização Blender 5.3 (Draco + WebP + Escala/Pivô) ===", flush=True)
    res = subprocess.run(opt_cmd, check=False)
    if res.returncode != 0:
        return res.returncode

    print(f"PIPELINE_COMPLETE:{json.dumps({'id': args.id, 'rawGlb': raw_glb, 'webGlb': web_glb, 'report': report_path}, ensure_ascii=False)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
