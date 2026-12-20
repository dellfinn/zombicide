#!/usr/bin/env python3
"""Headless Blender 5.3 character & animation QA auditor for Zombicide.

Executes all 8 pipeline verification gates (Stages 0-7), enforces the 5-20 iteration
calibration loop, renders 4- or 5-panel turnaround comparisons against official
Black Plague concept art + 3D miniature sculpts (`m*-BP.webp`), validates 8-bucket
color signatures, 5-band silhouette ratios, blocking visual landmarks, and renders
5-frame animation contact sheets with automated artifact detection.

Usage:
  /Applications/Blender.app/Contents/MacOS/Blender --background \
    --python tools/blender-characters/audit_character.py -- \
    --id abominacao \
    --label "Abominação" \
    --archetype humanoid_brute \
    --model previews/inimigos/abominacao.glb \
    --anim previews/animacoes/abominacao.glb \
    --visual-spec tools/blender-characters/visual_specs/abominacao.json \
    --out-dir previews/pipeline/abominacao \
    --hide-nodes Base \
    --iterations 5
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import shutil
import sys
from typing import Any

import bpy

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_REPO_ROOT = os.path.abspath(os.path.join(_THIS_DIR, "..", ".."))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

from character_style_kit import (
    collect_mesh_and_rig_telemetry,
    compute_visible_bounds,
    import_character_glb,
    load_archetypes,
    render_camera_view,
    reset_scene,
    setup_character_studio_rig,
)
from compare_character import (
    MAX_ITERATIONS,
    MIN_ITERATIONS,
    build_animation_contact_sheet,
    build_turnaround_comparison,
)


LOOPING_CLIPS = {"repouso", "andar", "correr", "idle", "walk", "run"}


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Audit character GLB + animations in Blender")
    parser.add_argument("--id", required=True)
    parser.add_argument("--label", required=True)
    parser.add_argument("--archetype", required=True)
    parser.add_argument("--model", required=True)
    parser.add_argument("--anim", required=True)
    parser.add_argument("--ref", default=None)
    parser.add_argument("--ref-web", default=None)
    parser.add_argument("--miniature", default=None)
    parser.add_argument("--miniature-web", default=None)
    parser.add_argument("--visual-spec", default=None)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--web-prefix", default="/previews/pipeline")
    parser.add_argument("--hide-nodes", nargs="*", default=["Base"])
    parser.add_argument("--iterations", type=int, default=MIN_ITERATIONS)
    parser.add_argument("--size", type=int, default=384)
    return parser.parse_args(argv)


def _resolve_repo_path(path_value: str | None) -> str | None:
    if not path_value:
        return None
    if os.path.isabs(path_value):
        return path_value
    return os.path.join(_REPO_ROOT, path_value)


def _import_actions_from_glb(anim_glb_path: str) -> list[bpy.types.Action]:
    """Import actions from an animation-only GLB and remove its temporary objects."""
    before_objs = set(bpy.data.objects)
    before_actions = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=anim_glb_path)
    new_objs = [o for o in bpy.data.objects if o not in before_objs]
    new_actions = [a for a in bpy.data.actions if a not in before_actions]

    for act in new_actions:
        act.use_fake_user = True
    for obj in new_objs:
        bpy.data.objects.remove(obj, do_unlink=True)
    return new_actions


def _assign_action(armature: bpy.types.Object, action: bpy.types.Action) -> None:
    if armature.animation_data is None:
        armature.animation_data_create()
    armature.animation_data.action = action
    if hasattr(action, "slots") and len(action.slots) > 0 and hasattr(armature.animation_data, "action_slot"):
        for slot in action.slots:
            if getattr(slot, "target_id_type", "") == "OBJECT":
                armature.animation_data.action_slot = slot
                break


def _reset_pose(armature: bpy.types.Object) -> None:
    if armature.animation_data:
        armature.animation_data.action = None
    for pb in armature.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()


def evaluate_stage_gates(
    archetype_cfg: dict[str, Any],
    telemetry: dict[str, Any],
    palette_metrics: dict[str, Any],
    anim_reports: list[dict[str, Any]],
    visual_spec: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Compute strict PASS/WARN/FAIL gates across all 8 pipeline stages (0-7)."""
    gates: list[dict[str, Any]] = []
    spec = visual_spec or {}
    landmarks: list[dict[str, Any]] = list(spec.get("visualLandmarks", []))
    failed_critical_landmarks = [
        lm for lm in landmarks if lm.get("critical", True) and lm.get("status") == "FAIL"
    ]
    silhouette_spec = spec.get("silhouetteChecks", {})

    # Stage 0 & 1: Action matrix, archetype & official BP reference
    required_clips = [c.lower() for c in archetype_cfg["requiredClips"]]
    present_clips = {r["clip"].lower() for r in anim_reports}
    missing_clips = [c for c in required_clips if c not in present_clips]
    has_mini = bool(spec.get("references", {}).get("miniaturePath"))
    ref_tag = "concept + miniatura oficial -BP" if has_mini else "concept art oficial limpa"
    gates.append({
        "stage": "0-1",
        "name": "Especificação, Arquétipo & Referência BP",
        "status": "PASS" if not missing_clips else "WARN",
        "summary": (
            f"Arquétipo {archetype_cfg['label']} · {len(anim_reports)} clipes · ref: {ref_tag}"
            if not missing_clips
            else f"Clipes obrigatórios ausentes: {', '.join(missing_clips)}"
        ),
    })

    # Stage 2: Silhouette, Scale & Proportions (5-band waist-to-shoulder + landmarks)
    h = telemetry["boundsMeters"]["height"]
    h_min, h_max = archetype_cfg["heightRangeMeters"]
    h_ok = h_min <= h <= h_max
    front_cand = palette_metrics.get("front_vs_ref", {}).get("candidate", {})
    sil_bands = front_cand.get("silhouette_bands", {})
    w2s = float(sil_bands.get("waist_to_shoulder_ratio", 0.0))
    max_w2s = float(silhouette_spec.get("maxWaistToShoulderRatio", 1.25))
    w2s_ok = w2s == 0.0 or w2s <= max_w2s

    sil_issues: list[str] = []
    if not h_ok:
        sil_issues.append(f"altura {h:.2f}m fora de {h_min:.2f}–{h_max:.2f}m")
    if not w2s_ok:
        sil_issues.append(f"cintura/ombro {w2s:.2f} > {max_w2s:.2f}")
    if failed_critical_landmarks:
        sil_issues.append(f"{len(failed_critical_landmarks)}/{len(landmarks)} landmarks críticos reprovados")

    sil_status = "FAIL" if (not w2s_ok or failed_critical_landmarks) else ("PASS" if h_ok else "WARN")
    gates.append({
        "stage": "2",
        "name": "Silhueta, Proporção & Escala",
        "status": sil_status,
        "summary": (
            f"Altura {h:.2f}m · cintura/ombro {w2s:.2f} (máx {max_w2s:.2f}) · "
            + (" ; ".join(sil_issues) if sil_issues else "proporção compatível com referência")
        ),
    })

    # Stage 3: Details, Landmarks, Topology & UVs
    tris = telemetry["triangleCount"]
    rec_max = archetype_cfg["polyBudget"]["recommendedMaxTris"]
    hard_max = archetype_cfg["polyBudget"]["hardCeilingTris"]
    has_uv = len(telemetry["uvLayers"]) > 0
    if not has_uv or tris > hard_max or failed_critical_landmarks:
        topo_status = "FAIL"
    elif tris > rec_max:
        topo_status = "WARN"
    else:
        topo_status = "PASS"

    lm_note = (
        f" · {len(failed_critical_landmarks)} landmark(s) crítico(s) ausente(s)/divergente(s)"
        if failed_critical_landmarks
        else (f" · {len(landmarks)} landmark(s) validados" if landmarks else "")
    )
    gates.append({
        "stage": "3",
        "name": "Detalhes, Landmarks, Topologia & UVs",
        "status": topo_status,
        "summary": (
            f"{tris:,} tris (recomendado ≤ {rec_max:,} · teto {hard_max:,}) · "
            f"{len(telemetry['uvLayers'])} UV(s){lm_note}"
        ),
    })

    # Stage 4-5: Palette, 8-Bucket Color Signature & PBR Lookdev
    front_p = palette_metrics.get("front_vs_ref", {})
    iso_p = palette_metrics.get("iso_vs_ref", {})
    sig_checks = front_p.get("signature_checks", [])
    failed_sigs = [s for s in sig_checks if s.get("status") == "FAIL"]
    hist_dist = float(front_p.get("hist_distance", 0.0))

    if front_p.get("palette_status") == "FAIL" or failed_sigs:
        p_status = "FAIL"
    elif front_p.get("palette_status") == "PASS" or iso_p.get("palette_status") == "PASS":
        p_status = "PASS"
    else:
        p_status = "WARN"

    sig_summary = (
        f" · assinatura reprovada: {', '.join(s['bucket'] for s in failed_sigs)}"
        if failed_sigs
        else (f" · {len(sig_checks)}/{len(sig_checks)} assinaturas OK" if sig_checks else "")
    )
    gates.append({
        "stage": "4-5",
        "name": "Cores, Assinatura Cromática & Texturas PBR",
        "status": p_status,
        "summary": (
            f"HistL1={hist_dist:.3f} · ΔLuma={front_p.get('luma_delta', 0):+.3f} · "
            f"DistRGB={front_p.get('rgb_distance', 0):.3f}{sig_summary}"
        ),
    })

    # Stage 6: Rigging, Weights & Sockets
    bones_lower = {b.lower() for b in telemetry["bones"]}
    req_sockets = archetype_cfg["requiredSockets"]
    missing_sockets = [s for s in req_sockets if not any(s.lower() in b for b in bones_lower)]
    max_inf = telemetry["maxBoneInfluences"]
    rig_ok = len(telemetry["bones"]) >= 18 and not missing_sockets and max_inf <= archetype_cfg["maxBoneInfluences"]
    rig_status = "PASS" if rig_ok else ("WARN" if len(telemetry["bones"]) >= 15 and not missing_sockets else "FAIL")
    gates.append({
        "stage": "6",
        "name": "Rigging, Pesos & Sockets",
        "status": rig_status,
        "summary": (
            f"{telemetry['boneCount']} ossos · máx {max_inf} influências/vértice · "
            + ("todos os sockets presentes" if not missing_sockets else f"sockets faltando: {', '.join(missing_sockets)}")
        ),
    })

    # Stage 7: Animations & Artifact Verification
    fail_anims = [a["clip"] for a in anim_reports if a["status"] == "FAIL"]
    warn_anims = [a["clip"] for a in anim_reports if a["status"] == "WARN"]
    if fail_anims:
        anim_status = "FAIL"
    elif warn_anims:
        anim_status = "WARN"
    else:
        anim_status = "PASS"
    gates.append({
        "stage": "7",
        "name": "Animações & Detecção de Artefatos",
        "status": anim_status,
        "summary": (
            f"{len(anim_reports)} clipes auditados · "
            f"{len(anim_reports) - len(fail_anims) - len(warn_anims)} PASS · "
            f"{len(warn_anims)} WARN · {len(fail_anims)} FAIL"
        ),
    })

    return gates


def main() -> int:
    args = parse_args()
    iterations = max(MIN_ITERATIONS, min(MAX_ITERATIONS, args.iterations))
    archetypes_doc = load_archetypes()
    archetype_cfg = archetypes_doc["archetypes"][args.archetype]

    visual_spec: dict[str, Any] = {}
    if args.visual_spec and os.path.isfile(args.visual_spec):
        with open(args.visual_spec, "r", encoding="utf-8") as f:
            visual_spec = json.load(f)

    spec_refs = visual_spec.get("references", {})
    ref_path = _resolve_repo_path(args.ref or spec_refs.get("conceptPath"))
    ref_web = args.ref_web or spec_refs.get("conceptWebUrl") or ""
    miniature_path = _resolve_repo_path(args.miniature or spec_refs.get("miniaturePath"))
    miniature_web = args.miniature_web or spec_refs.get("miniatureWebUrl")
    signature_checks = visual_spec.get("colorSignatureChecks", [])

    if not ref_path or not os.path.isfile(ref_path):
        raise RuntimeError(f"Concept reference image not found: {ref_path}")

    os.makedirs(args.out_dir, exist_ok=True)
    frames_tmp_dir = os.path.join(args.out_dir, "_tmp_frames")
    os.makedirs(frames_tmp_dir, exist_ok=True)

    reset_scene()
    meshes, armature = import_character_glb(args.model, hide_node_names=args.hide_nodes)
    if not meshes:
        raise RuntimeError(f"No visible meshes found in {args.model}")

    telemetry = collect_mesh_and_rig_telemetry(meshes, armature)
    min_v, max_v, center, radius = compute_visible_bounds(meshes)
    bind_diag = max(0.2, (max_v - min_v).length)

    # 5-to-20 iteration visual calibration & strict verification loop (Stages 2-5)
    exposure_schedule = [
        -0.25, -0.05, 0.15, 0.30, 0.18,
        0.10, 0.22, 0.14, 0.16, 0.15,
        0.05, 0.25, 0.12, 0.20, 0.08,
        0.17, 0.13, 0.19, 0.11, 0.15,
    ]
    iteration_logs: list[dict[str, Any]] = []
    best_metrics: dict[str, Any] | None = None
    best_compare_png = os.path.join(args.out_dir, f"{args.id}_turnaround_compare.png")

    for idx in range(1, iterations + 1):
        exp = exposure_schedule[(idx - 1) % len(exposure_schedule)]
        rig_objs = setup_character_studio_rig(center, radius, size=args.size, exposure=exp)

        front_png = os.path.join(frames_tmp_dir, f"iter_{idx:02d}_front.png")
        r34_png = os.path.join(frames_tmp_dir, f"iter_{idx:02d}_34.png")
        iso_png = os.path.join(frames_tmp_dir, f"iter_{idx:02d}_iso.png")
        iter_compare_png = os.path.join(args.out_dir, f"{args.id}_iter_{idx:02d}_compare.png")

        render_camera_view(center, radius, "front", front_png, ortho=True)
        render_camera_view(center, radius, "34", r34_png, ortho=False)
        render_camera_view(center, radius, "iso", iso_png, ortho=True)

        for o in rig_objs:
            bpy.data.objects.remove(o, do_unlink=True)

        metrics = build_turnaround_comparison(
            ref_path=ref_path,
            front_path=front_png,
            render34_path=r34_png,
            iso_path=iso_png,
            out_png=iter_compare_png,
            label=f"{args.id} | iter {idx:02d}/{iterations:02d} | {telemetry['triangleCount']} tris",
            miniature_path=miniature_path,
            signature_checks=signature_checks,
        )

        front_m = metrics["front_vs_ref"]
        iso_m = metrics["iso_vs_ref"]
        front_rgb = front_m["rgb_distance"]
        iso_rgb = iso_m["rgb_distance"]
        hist_dist = front_m["hist_distance"]
        sig_fails = sum(1 for s in front_m.get("signature_checks", []) if s["status"] == "FAIL")
        score_dist = round((front_rgb + iso_rgb) * 0.35 + hist_dist * 0.30, 4)

        web_compare = f"{args.web_prefix}/{args.id}/{os.path.basename(iter_compare_png)}"
        iteration_logs.append({
            "iteration": idx,
            "exposure": exp,
            "compareUrl": web_compare,
            "frontRgbDistance": front_rgb,
            "isoRgbDistance": iso_rgb,
            "histDistance": hist_dist,
            "signatureFailCount": sig_fails,
            "frontLumaDelta": front_m["luma_delta"],
            "frontSatDelta": front_m["sat_delta"],
            "paletteStatus": front_m["palette_status"],
            "avgRgbDistance": score_dist,
        })

        if best_metrics is None or score_dist < best_metrics["_score_dist"]:
            best_metrics = dict(metrics)
            best_metrics["_score_dist"] = score_dist
            best_metrics["_best_iter"] = idx
            shutil.copyfile(iter_compare_png, best_compare_png)

    # Render back & side views for completeness
    rig_objs = setup_character_studio_rig(center, radius, size=args.size, exposure=0.15)
    render_camera_view(center, radius, "back", os.path.join(args.out_dir, f"{args.id}_back.png"), ortho=True)
    render_camera_view(center, radius, "side", os.path.join(args.out_dir, f"{args.id}_side.png"), ortho=True)

    # Stage 7: Import animations and generate 5-frame contact sheets + artifact telemetry
    actions = _import_actions_from_glb(args.anim)
    anim_reports: list[dict[str, Any]] = []
    thresholds = archetype_cfg["animationThresholds"]

    scene = bpy.context.scene
    if armature is not None:
        for action in sorted(actions, key=lambda a: a.name.lower()):
            clip_name = action.name
            _assign_action(armature, action)
            f_start, f_end = action.frame_range
            if f_end <= f_start:
                f_end = f_start + 24.0

            sample_frames = [f_start + (f_end - f_start) * (i / 4.0) for i in range(5)]
            frame_pngs: list[str] = []
            min_zs: list[float] = []
            max_diag_ratio = 1.0

            for f_idx, frame_num in enumerate(sample_frames):
                scene.frame_set(int(round(frame_num)))
                bpy.context.view_layer.update()
                f_min, f_max, _, _ = compute_visible_bounds(meshes)
                min_zs.append(f_min.z)
                diag = (f_max - f_min).length
                max_diag_ratio = max(max_diag_ratio, diag / bind_diag)

                f_png = os.path.join(frames_tmp_dir, f"anim_{clip_name}_{f_idx}.png")
                render_camera_view(center, radius * 1.15, "34", f_png, ortho=False)
                frame_pngs.append(f_png)

            sheet_filename = f"{args.id}_anim_{clip_name}_sheet.png"
            sheet_path = os.path.join(args.out_dir, sheet_filename)
            is_loop = clip_name.strip().lower() in LOOPING_CLIPS
            report = build_animation_contact_sheet(
                frame_paths=frame_pngs,
                out_png=sheet_path,
                clip_name=clip_name,
                is_loop=is_loop,
                grounding_min_z=min(min_zs) if min_zs else 0.0,
                grounding_max_z=max(min_zs) if min_zs else 0.0,
                bbox_explosion_ratio=max_diag_ratio,
                thresholds=thresholds,
            )
            report["contactSheetUrl"] = f"{args.web_prefix}/{args.id}/{sheet_filename}"
            report["frameRange"] = [round(f_start, 2), round(f_end, 2)]
            anim_reports.append(report)

        _reset_pose(armature)

    for o in rig_objs:
        bpy.data.objects.remove(o, do_unlink=True)

    shutil.rmtree(frames_tmp_dir, ignore_errors=True)

    assert best_metrics is not None
    gates = evaluate_stage_gates(archetype_cfg, telemetry, best_metrics, anim_reports, visual_spec=visual_spec)
    overall_status = (
        "FAIL"
        if any(g["status"] == "FAIL" for g in gates)
        else ("WARN" if any(g["status"] == "WARN" for g in gates) else "PASS")
    )

    front_m = best_metrics["front_vs_ref"]
    qa_report = {
        "id": args.id,
        "label": args.label,
        "archetype": args.archetype,
        "archetypeLabel": archetype_cfg["label"],
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "overallStatus": overall_status,
        "iterationsRun": iterations,
        "iterationPolicy": {"min": MIN_ITERATIONS, "max": MAX_ITERATIONS},
        "bestIteration": best_metrics["_best_iter"],
        "referenceUrl": ref_web,
        "miniatureUrl": miniature_web,
        "panelCount": len(best_metrics.get("panels", [])),
        "turnaroundCompareUrl": f"{args.web_prefix}/{args.id}/{os.path.basename(best_compare_png)}",
        "backViewUrl": f"{args.web_prefix}/{args.id}/{args.id}_back.png",
        "sideViewUrl": f"{args.web_prefix}/{args.id}/{args.id}_side.png",
        "telemetry": telemetry,
        "paletteMetrics": {
            "front_vs_ref": front_m,
            "iso_vs_ref": best_metrics["iso_vs_ref"],
        },
        "colorSignatureChecks": front_m.get("signature_checks", []),
        "silhouetteBands": front_m.get("candidate", {}).get("silhouette_bands", {}),
        "silhouetteChecks": visual_spec.get("silhouetteChecks", {}),
        "visualLandmarks": visual_spec.get("visualLandmarks", []),
        "stageGates": gates,
        "iterations": iteration_logs,
        "animations": anim_reports,
    }

    report_path = os.path.join(args.out_dir, "qa_report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(qa_report, f, indent=2, ensure_ascii=False)

    print(f"AUDIT_DONE:{args.id}:status={overall_status}:iters={iterations}:clips={len(anim_reports)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
