#!/usr/bin/env python3
"""Unified Post-AI 3D Character Refinement & Verification Orchestrator.

Chains all Blender 5.3 post-AI cleanup stages on top of an AI-generated raw GLB
without overwriting active `previews/` assets:
  1. `optimize_for_web.py`  -> head+hand detail protection, stray-island cleanup, smoothed Sobel normal, Draco+WebP
  2. `autorig_character.py` -> canonical skeleton fitting (hands/sockets) + Bone Heat + weight-bleeding cleanup
  3. `refine_character_face.py` -> hero facial delighting + selective PBR (or abomination sculpt/eyes/teeth)
  4. Optional `audit_character.py` / `extract_hand_caches.py --validate` verification gate
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from typing import Any

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
DEFAULT_OUT_DIR = os.path.join(REPO_ROOT, "previews", "pipeline", "generated")

OPTIMIZE_SCRIPT = os.path.join(SCRIPT_DIR, "optimize_for_web.py")
AUTORIG_SCRIPT = os.path.join(SCRIPT_DIR, "autorig_character.py")
REFINE_FACE_SCRIPT = os.path.join(SCRIPT_DIR, "refine_character_face.py")
SWAP_HEAD_HANDS_SCRIPT = os.path.join(SCRIPT_DIR, "swap_canonical_head_hands.py")
STRICT_VALIDATE_SCRIPT = os.path.join(SCRIPT_DIR, "validate_character_strict.py")
EXTRACT_HANDS_SCRIPT = os.path.join(SCRIPT_DIR, "extract_hand_caches.py")


def build_refinement_plan(args: argparse.Namespace) -> dict[str, Any]:
    out_dir = os.path.abspath(args.out_dir)
    cid = args.id
    hq_glb = os.path.join(out_dir, f"{cid}_refined_hq.glb")
    hq_report = os.path.join(out_dir, f"{cid}_refined_hq_report.json")
    rig_glb = os.path.join(out_dir, f"{cid}_refined_rigged.glb")
    rig_report = os.path.join(out_dir, f"{cid}_refined_rig_report.json")
    final_glb = os.path.join(out_dir, f"{cid}_refined_final.glb")
    face_report = os.path.join(out_dir, f"{cid}_refined_face_report.json")
    swapped_glb = os.path.join(out_dir, f"{cid}_refined_swapped.glb")
    swap_report = os.path.join(out_dir, f"{cid}_refined_swap_report.json")
    qa_dir = os.path.join(out_dir, f"{cid}_strict_qa")

    steps: list[dict[str, Any]] = []

    opt_cmd = [
        sys.executable,
        OPTIMIZE_SCRIPT,
        "--input",
        os.path.abspath(args.input),
        "--output",
        hq_glb,
        "--archetype",
        args.archetype,
        "--max-tris",
        str(args.max_tris),
        "--max-texture-size",
        str(args.max_texture_size),
        "--normal-map-strength",
        str(args.normal_map_strength),
        "--normal-map-smooth",
        str(args.normal_map_smooth),
        "--remove-small-islands-ratio",
        str(args.remove_small_islands_ratio),
        "--report",
        hq_report,
    ]
    if abs(args.rotate_y) > 1e-6:
        opt_cmd.extend(["--rotate-y", str(args.rotate_y)])
    steps.append({"stage": "optimize", "cmd": opt_cmd, "output": hq_glb, "report": hq_report})

    current_glb = hq_glb
    if args.template_rig:
        rig_cmd = [
            sys.executable,
            AUTORIG_SCRIPT,
            "--input",
            current_glb,
            "--template-rig",
            os.path.abspath(args.template_rig),
            "--output",
            rig_glb,
            "--archetype",
            args.archetype,
            "--max-texture-size",
            str(args.max_texture_size),
            "--report",
            rig_report,
        ]
        if args.no_fit_armature:
            rig_cmd.append("--no-fit-armature")
        if args.no_clean_weight_bleeding:
            rig_cmd.append("--no-clean-weight-bleeding")
        steps.append({"stage": "autorig", "cmd": rig_cmd, "output": rig_glb, "report": rig_report})
        current_glb = rig_glb

    if not args.skip_face_refine:
        face_mode = args.face_mode or ("hero" if args.archetype == "humanoid_hero" else "abomination")
        face_cmd = [
            sys.executable,
            REFINE_FACE_SCRIPT,
            "--input",
            current_glb,
            "--output",
            final_glb,
            "--mode",
            face_mode,
            "--normal-strength",
            str(args.normal_map_strength),
            "--report",
            face_report,
        ]
        steps.append({"stage": "refine_face", "cmd": face_cmd, "output": final_glb, "report": face_report})
        current_glb = final_glb

    if getattr(args, "swap_head_hands", False):
        donor_glb = getattr(args, "donor_glb", None) or args.template_rig
        if not donor_glb:
            raise ValueError("--swap-head-hands requer --donor-glb ou --template-rig.")
        swap_cmd = [
            sys.executable,
            SWAP_HEAD_HANDS_SCRIPT,
            "--body-input",
            current_glb,
            "--donor-glb",
            os.path.abspath(donor_glb),
            "--output",
            swapped_glb,
            "--hand-style",
            str(getattr(args, "hand_style", "bare")),
            "--skin-rgb",
            str(getattr(args, "skin_rgb", "0.76,0.56,0.44")),
            "--iris-rgb",
            str(getattr(args, "iris_rgb", "0.22,0.16,0.10")),
            "--brow-rgb",
            str(getattr(args, "brow_rgb", "0.18,0.12,0.08")),
            "--face-scale",
            str(getattr(args, "face_scale", "1.08,1.02,1.02")),
            "--face-offset",
            str(getattr(args, "face_offset", "0.0,0.0,-0.006")),
            "--hand-scale",
            str(getattr(args, "hand_scale", 0.96)),
            "--wrist-overlap",
            str(getattr(args, "wrist_overlap", 0.018)),
            "--target-max-tris",
            str(args.max_tris),
            "--max-metallic",
            str(getattr(args, "max_metallic", 0.48)),
            "--report",
            swap_report,
        ]
        steps.append({"stage": "swap_head_hands", "cmd": swap_cmd, "output": swapped_glb, "report": swap_report})
        current_glb = swapped_glb

    if getattr(args, "strict_validate", False):
        strict_cmd = [
            sys.executable,
            STRICT_VALIDATE_SCRIPT,
            "--model",
            current_glb,
            "--id",
            cid,
            "--out-dir",
            qa_dir,
        ]
        anim_glb = getattr(args, "anim_glb", None)
        if anim_glb:
            strict_cmd.extend(["--anim", os.path.abspath(anim_glb)])
        target_height = getattr(args, "target_height", None)
        if target_height is not None:
            strict_cmd.extend(["--target-height", str(target_height)])
        steps.append(
            {
                "stage": "strict_validate",
                "cmd": strict_cmd,
                "output": os.path.join(qa_dir, f"{cid}_qa_sheet.png"),
                "report": os.path.join(qa_dir, f"{cid}_strict_qa.json"),
            }
        )

    if args.validate_hands:
        val_cmd = [sys.executable, EXTRACT_HANDS_SCRIPT, "--validate"]
        steps.append({"stage": "validate_hands", "cmd": val_cmd, "output": None, "report": None})

    return {
        "id": cid,
        "archetype": args.archetype,
        "input": os.path.abspath(args.input),
        "final_output": current_glb,
        "steps": steps,
    }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Orquestra refinamento pós-IA completo (otimização + fitting/skinning + swap anatômico + validação estrita)."
    )
    parser.add_argument("--id", required=True, help="Identificador do personagem (ex.: clovis, samson).")
    parser.add_argument("--input", required=True, help="GLB bruto gerado por IA (ex.: previews/pipeline/generated/clovis_3d_colab_raw.glb).")
    parser.add_argument("--archetype", default="humanoid_hero", help="Arquétipo em archetypes.json.")
    parser.add_argument("--template-rig", default=None, help="GLB canônico de rig (ex.: previews/pipeline/backup_legacy_glbs/herois/clovis.glb).")
    parser.add_argument("--out-dir", default=DEFAULT_OUT_DIR)
    parser.add_argument("--max-tris", type=int, default=28500)
    parser.add_argument("--max-texture-size", type=int, default=2048)
    parser.add_argument("--rotate-y", type=float, default=0.0)
    parser.add_argument("--normal-map-strength", type=float, default=0.45)
    parser.add_argument("--normal-map-smooth", type=int, default=1)
    parser.add_argument("--remove-small-islands-ratio", type=float, default=0.0015)
    parser.add_argument("--no-fit-armature", action="store_true")
    parser.add_argument("--no-clean-weight-bleeding", action="store_true")
    parser.add_argument("--face-mode", choices=["hero", "abomination"], default=None)
    parser.add_argument("--skip-face-refine", action="store_true")
    parser.add_argument("--swap-head-hands", action="store_true", help="Aplica swap anatômico de rosto + olhos 3D + mãos canônicas de 5 dedos.")
    parser.add_argument("--donor-glb", default=None, help="GLB doador canônico para --swap-head-hands (padrão: --template-rig).")
    parser.add_argument("--hand-style", choices=["bare", "gauntlet", "glove"], default="bare")
    parser.add_argument("--skin-rgb", default="0.76,0.56,0.44")
    parser.add_argument("--iris-rgb", default="0.22,0.16,0.10")
    parser.add_argument("--brow-rgb", default="0.18,0.12,0.08")
    parser.add_argument("--face-scale", default="1.08,1.02,1.02")
    parser.add_argument("--face-offset", default="0.0,0.0,-0.006")
    parser.add_argument("--hand-scale", type=float, default=0.96)
    parser.add_argument("--wrist-overlap", type=float, default=0.018)
    parser.add_argument("--max-metallic", type=float, default=0.48)
    parser.add_argument("--strict-validate", action="store_true", help="Executa validate_character_strict.py (FrontSide + 3 clipes de animação).")
    parser.add_argument("--anim-glb", default=None, help="GLB de animações para --strict-validate (ex.: previews/animacoes/ann.glb).")
    parser.add_argument("--target-height", type=float, default=None, help="Altura alvo em metros para --strict-validate.")
    parser.add_argument("--validate-hands", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    plan = build_refinement_plan(args)

    if args.dry_run:
        print(f"POST_AI_REFINE_PLAN:{json.dumps(plan, indent=2, ensure_ascii=False)}")
        return 0

    os.makedirs(os.path.abspath(args.out_dir), exist_ok=True)
    for step in plan["steps"]:
        print(f"[refine-post-ai] Executando etapa: {step['stage']}", flush=True)
        res = subprocess.run(step["cmd"], check=False)
        if res.returncode != 0:
            print(f"[refine-post-ai] Etapa '{step['stage']}' falhou (code={res.returncode}).", file=sys.stderr)
            return res.returncode

    print(f"POST_AI_REFINE_DONE:{json.dumps({'id': plan['id'], 'final_output': plan['final_output']}, ensure_ascii=False)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
