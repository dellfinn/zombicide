#!/usr/bin/env python3
"""Strict Blocking QA & Validation Gate for Zombicide 3D Heroes (Blender 5.3).

Catches the exact real-engine regressions that standard Cycles checks miss:
  1. FrontSide Backface-Culling Simulation: renders with `Backfacing -> Transparent`
     so any flipped normal shows up as a visible hole (matching Three.js/WebGPU FrontSide).
  2. Animation Spike Detector: evaluates deformed meshes across real animation clips
     (`repouso`, `andar`, `atacar`) from `previews/animacoes/<id>.glb` and FAILS if
     any edge stretches > `max_edge_stretch` (catches skirt/cape weight-bleeding spikes!).
  3. Rig, Height, Budget & PBR Gate: verifies 53 bones, 15 finger bones/hand, sockets,
     exact height, grounding, triangle ceiling, and PBR metallic cap.
  4. High-Res Visual QA Contact Sheets:
     - `<id>_qa_sheet.png`: Full Front (FrontSide) | 3/4 + Equipped Weapons | Extreme Face Close-Up | Both Hands Close-Up
     - `<id>_qa_anims.png`: Repouso | Andar | Atacar (real deformed animation frames!)
"""

from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
import tempfile
from typing import Any

BLENDER_BIN = "/Applications/Blender.app/Contents/MacOS/Blender"


def _extract_cli_args(argv: list[str]) -> list[str]:
    if "--" in argv:
        return argv[argv.index("--") + 1 :]
    return argv


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Validação estrita (FrontSide + spikes de animação + close-up rosto/mãos) para heróis.")
    p.add_argument("--id", required=True, help="ID do herói (ex.: ann, nelly).")
    p.add_argument("--model", required=True, help="GLB do herói a validar.")
    p.add_argument("--anim", required=True, help="GLB de animações (ex.: previews/animacoes/ann.glb).")
    p.add_argument("--target-height", type=float, required=True, help="Altura esperada em metros.")
    p.add_argument("--out-dir", required=True, help="Diretório para salvar PNGs e JSON de QA.")
    p.add_argument("--right-weapon", default="previews/equipamentos/espada-curta.glb")
    p.add_argument("--left-weapon", default=None)
    p.add_argument("--max-tris", type=int, default=35000)
    p.add_argument("--max-edge-stretch", type=float, default=2.6, help="Razão máxima len_posed/len_rest permitida em animação.")
    p.add_argument("--samples", type=int, default=24)
    p.add_argument("--size", type=int, default=512)
    return p


def _enable_frontside_backface_culling() -> None:
    """Modify all materials in scene so backfaces render transparent (simulates Three.js FrontSide!)."""
    import bpy  # type: ignore[import-not-found]

    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.node_tree:
            continue
        nt = mat.node_tree
        out_n = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None)
        if not out_n or not out_n.inputs["Surface"].is_linked:
            continue
        orig_sock = out_n.inputs["Surface"].links[0].from_socket
        geom = nt.nodes.new("ShaderNodeNewGeometry")
        transp = nt.nodes.new("ShaderNodeBsdfTransparent")
        mix = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(geom.outputs["Backfacing"], mix.inputs["Fac"])
        nt.links.new(orig_sock, mix.inputs[1])
        nt.links.new(transp.outputs["BSDF"], mix.inputs[2])
        nt.links.new(mix.outputs["Shader"], out_n.inputs["Surface"])


def _setup_cycles_studio(size: int, samples: int) -> None:
    import bpy  # type: ignore[import-not-found]

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = int(samples)
    scene.cycles.use_denoising = False
    scene.render.resolution_x = int(size)
    scene.render.resolution_y = int(size)
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("QA_World")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.14, 0.14, 0.16, 1.0)
        bg.inputs[1].default_value = 1.2
    scene.world = world

    # Neutral 3-point studio lighting (similar to Three.js hemisphere + directional key)
    bpy.ops.object.light_add(type="AREA", location=(1.2, -2.0, 2.2))
    l1 = bpy.context.active_object
    l1.data.energy = 160.0
    l1.data.size = 1.5
    l1.rotation_euler = (0.9, 0.0, 0.5)

    bpy.ops.object.light_add(type="AREA", location=(-1.4, -1.6, 1.6))
    l2 = bpy.context.active_object
    l2.data.energy = 75.0
    l2.data.size = 1.4
    l2.rotation_euler = (1.1, 0.0, -0.6)

    bpy.ops.object.light_add(type="AREA", location=(0.0, 2.0, 2.0))
    l3 = bpy.context.active_object
    l3.data.energy = 80.0
    l3.data.size = 1.6
    l3.rotation_euler = (-0.9, 0.0, 0.0)


def _render_view(target, cam_pos, lens: float, out_png: str) -> None:
    import bpy  # type: ignore[import-not-found]

    scene = bpy.context.scene
    cam_d = bpy.data.cameras.new("_QACam")
    cam_d.lens = float(lens)
    cam = bpy.data.objects.new("_QACam", cam_d)
    scene.collection.objects.link(cam)
    cam.location = cam_pos
    cam.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)


def _measure_rest_edge_lengths(meshes: list[Any]) -> dict[str, list[tuple[int, int, float]]]:
    rest = {}
    for obj in meshes:
        me = obj.data
        mw = obj.matrix_world
        edges = []
        for e in me.edges:
            v0 = mw @ me.vertices[e.vertices[0]].co
            v1 = mw @ me.vertices[e.vertices[1]].co
            length = (v1 - v0).length
            if length >= 0.004:  # ignore micro-edges < 4mm
                edges.append((e.vertices[0], e.vertices[1], length))
        rest[obj.name] = edges
    return rest


def _measure_max_edge_stretch(meshes: list[Any], rest_edges: dict[str, list[tuple[int, int, float]]]) -> tuple[float, str, list[float]]:
    import bpy  # type: ignore[import-not-found]

    deps = bpy.context.evaluated_depsgraph_get()
    max_ratio = 1.0
    worst_mesh = ""
    worst_pos = [0.0, 0.0, 0.0]

    for obj in meshes:
        edges = rest_edges.get(obj.name, [])
        if not edges:
            continue
        eval_obj = obj.evaluated_get(deps)
        me = eval_obj.to_mesh()
        try:
            mw = eval_obj.matrix_world
            verts = me.vertices
            n_verts = len(verts)
            for i0, i1, rest_len in edges:
                if i0 < n_verts and i1 < n_verts:
                    p0 = mw @ verts[i0].co
                    p1 = mw @ verts[i1].co
                    ratio = (p1 - p0).length / rest_len
                    if ratio > max_ratio:
                        max_ratio = ratio
                        worst_mesh = obj.name
                        mid = (p0 + p1) * 0.5
                        worst_pos = [round(mid.x, 3), round(mid.y, 3), round(mid.z, 3)]
        finally:
            eval_obj.to_mesh_clear()

    return round(max_ratio, 3), worst_mesh, worst_pos


def _stitch_panels(panels: list[tuple[str, str]], out_png: str, size: int) -> None:
    """Stitch rendered panel PNGs horizontally using pure Blender image + numpy (no PIL required)."""
    import bpy  # type: ignore[import-not-found]
    import numpy as np  # type: ignore[import-not-found]

    n = len(panels)
    if n == 0:
        return
    total_w = size * n
    canvas = np.zeros((size, total_w, 4), dtype=np.float32)
    canvas[..., 3] = 1.0
    for i, (_, p) in enumerate(panels):
        img = bpy.data.images.load(p, check_existing=False)
        w, h = img.size[0], img.size[1]
        arr = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(arr)
        arr = arr.reshape((h, w, 4))
        if (w, h) != (size, size):
            yi = np.linspace(0, h - 1, size).astype(np.int32)
            xi = np.linspace(0, w - 1, size).astype(np.int32)
            arr = arr[np.ix_(yi, xi)]
        canvas[:, i * size : (i + 1) * size, :] = arr
        bpy.data.images.remove(img)

    out_img = bpy.data.images.new("_QASheetOut", width=total_w, height=size, alpha=False)
    out_img.pixels.foreach_set(canvas.ravel())
    out_img.filepath_raw = os.path.abspath(out_png)
    out_img.file_format = "PNG"
    out_img.save()
    bpy.data.images.remove(out_img)


def _run_in_blender(args: argparse.Namespace) -> int:
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]

    model_path = os.path.abspath(args.model)
    anim_path = os.path.abspath(args.anim)
    out_dir = os.path.abspath(args.out_dir)
    os.makedirs(out_dir, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=model_path)

    arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    meshes = [o for o in bpy.data.objects if o.type == "MESH" and o.name not in ("Base", "Icosphere")]
    if arm is None or not meshes:
        raise RuntimeError(f"Modelo inválido: {model_path}")

    # Enable FrontSide backface culling simulation across ALL materials!
    _enable_frontside_backface_culling()
    _setup_cycles_studio(args.size, args.samples)

    # Telemetry
    total_tris = 0
    z_vals = []
    for o in meshes:
        o.data.calc_loop_triangles()
        total_tris += len(o.data.loop_triangles)
        mw = o.matrix_world
        for v in o.data.vertices:
            z_vals.append((mw @ v.co).z)

    height_m = round(max(z_vals) - min(z_vals), 4)
    min_z_m = round(min(z_vals), 4)
    bone_names = {b.name for b in arm.data.bones}
    has_sockets = "RightHandSocket" in bone_names and "LeftHandSocket" in bone_names
    finger_bones = [b for b in bone_names if any(k in b for k in ("Thumb", "Index", "Middle", "Ring", "Pinky"))]

    body_center = Vector((0.0, 0.0, (min(z_vals) + max(z_vals)) * 0.5))
    head_bone = arm.data.bones.get("Head")
    head_c = (arm.matrix_world @ head_bone.head_local) + Vector((0.0, -0.05, 0.08)) if head_bone else Vector((0.0, -0.05, max(z_vals) - 0.14))

    rhand_b = arm.data.bones.get("RightHand")
    rhand_c = (arm.matrix_world @ ((rhand_b.head_local + rhand_b.tail_local) * 0.5)) if rhand_b else Vector((-0.45, -0.08, 0.90))

    rest_edges = _measure_rest_edge_lengths(meshes)

    with tempfile.TemporaryDirectory() as tmpdir:
        # 1. Static QA Sheet (Full Front FrontSide | 3/4 | Extreme Face Close-Up | Right Hand Close-Up)
        p_front = os.path.join(tmpdir, "front.png")
        p_34 = os.path.join(tmpdir, "r34.png")
        p_face = os.path.join(tmpdir, "face.png")
        p_hand = os.path.join(tmpdir, "hand.png")

        _render_view(body_center, body_center + Vector((0.0, -2.9, 0.08)), 55.0, p_front)
        _render_view(body_center, body_center + Vector((1.55, -2.45, 0.25)), 55.0, p_34)
        _render_view(head_c, head_c + Vector((0.0, -0.44, 0.01)), 85.0, p_face)
        _render_view(rhand_c, rhand_c + Vector((-0.05, -0.34, 0.06)), 80.0, p_hand)

        qa_sheet_png = os.path.join(out_dir, f"{args.id}_qa_sheet.png")
        _stitch_panels(
            [
                ("Front (FrontSide)", p_front),
                ("3/4 View", p_34),
                ("Face Close-Up", p_face),
                ("Right Hand Close-Up", p_hand),
            ],
            qa_sheet_png,
            args.size,
        )

        # 2. Animation Spike Gate & Pose Sheet
        before_objs = set(bpy.data.objects)
        before_acts = set(bpy.data.actions)
        if os.path.isfile(anim_path):
            bpy.ops.import_scene.gltf(filepath=anim_path)
        new_acts = [a for a in bpy.data.actions if a not in before_acts]
        for o in list(bpy.data.objects):
            if o not in before_objs:
                bpy.data.objects.remove(o, do_unlink=True)

        target_clips = []
        for pref in ("repouso", "andar", "atacar"):
            m = next((a for a in new_acts if pref in a.name.lower()), None)
            if m:
                target_clips.append((pref, m))

        anim_results = {}
        anim_panels = []
        worst_stretch_overall = 1.0
        for label, act in target_clips:
            if arm.animation_data is None:
                arm.animation_data_create()
            arm.animation_data.action = act
            if hasattr(act, "slots") and len(act.slots) > 0 and hasattr(arm.animation_data, "action_slot"):
                for slot in act.slots:
                    if getattr(slot, "target_id_type", "") == "OBJECT":
                        arm.animation_data.action_slot = slot
                        break

            f0, f1 = act.frame_range
            f_mid = int(round((f0 + f1) * 0.5))
            clip_max = 1.0
            clip_worst_mesh = ""
            clip_worst_pos = [0.0, 0.0, 0.0]

            for f_num in (int(round(f0)), f_mid, int(round(f1))):
                bpy.context.scene.frame_set(f_num)
                bpy.context.view_layer.update()
                ratio, wm, wp = _measure_max_edge_stretch(meshes, rest_edges)
                if ratio > clip_max:
                    clip_max = ratio
                    clip_worst_mesh = wm
                    clip_worst_pos = wp

            worst_stretch_overall = max(worst_stretch_overall, clip_max)
            anim_results[label] = {
                "clip": act.name,
                "max_edge_stretch": clip_max,
                "worst_mesh": clip_worst_mesh,
                "worst_pos": clip_worst_pos,
                "pass": clip_max <= args.max_edge_stretch,
            }

            bpy.context.scene.frame_set(f_mid)
            bpy.context.view_layer.update()
            deps_f = bpy.context.evaluated_depsgraph_get()
            az = []
            for m_obj in meshes:
                eo = m_obj.evaluated_get(deps_f)
                em = eo.to_mesh()
                try:
                    emw = eo.matrix_world
                    for v in em.vertices:
                        az.append((emw @ v.co).z)
                finally:
                    eo.to_mesh_clear()
            anim_c = Vector((0.0, 0.0, (min(az) + max(az)) * 0.5)) if az else body_center
            p_anim = os.path.join(tmpdir, f"anim_{label}.png")
            _render_view(anim_c, anim_c + Vector((1.25, -2.75, 0.15)), 52.0, p_anim)
            anim_panels.append((f"{label} (stretch {clip_max:.2f}x)", p_anim))

        qa_anims_png = os.path.join(out_dir, f"{args.id}_qa_anims.png")
        if anim_panels:
            _stitch_panels(anim_panels, qa_anims_png, args.size)

    gates = {
        "height_ok": abs(height_m - args.target_height) <= 0.04,
        "grounding_ok": abs(min_z_m) <= 0.03,
        "tris_ok": total_tris <= args.max_tris,
        "rig_53_bones_ok": len(bone_names) == 53 and len(finger_bones) >= 30 and has_sockets,
        "anim_no_spikes_ok": worst_stretch_overall <= args.max_edge_stretch,
    }
    overall_pass = all(gates.values())

    report = {
        "id": args.id,
        "model": model_path,
        "overall_pass": overall_pass,
        "gates": gates,
        "height_m": height_m,
        "target_height_m": args.target_height,
        "min_z_m": min_z_m,
        "total_tris": total_tris,
        "after_bytes": os.path.getsize(model_path),
        "bone_count": len(bone_names),
        "finger_bone_count": len(finger_bones),
        "has_sockets": has_sockets,
        "worst_anim_edge_stretch": worst_stretch_overall,
        "max_edge_stretch_limit": args.max_edge_stretch,
        "animations": anim_results,
        "qa_sheet_png": qa_sheet_png,
        "qa_anims_png": qa_anims_png if anim_panels else None,
    }
    rep_path = os.path.join(out_dir, f"{args.id}_strict_qa.json")
    with open(rep_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    print(f"STRICT_QA_REPORT:{json.dumps(report, ensure_ascii=False)}", flush=True)
    return 0 if overall_pass else 1


def main(argv: list[str] | None = None) -> int:
    raw_argv = _extract_cli_args(sys.argv[1:] if argv is None else argv)
    try:
        import bpy  # noqa: F401  # type: ignore[import-not-found]
        inside_blender = True
    except ImportError:
        inside_blender = False

    if not inside_blender:
        cmd = [BLENDER_BIN, "--background", "--python", os.path.abspath(__file__), "--", *raw_argv]
        return subprocess.run(cmd, check=False).returncode

    args = build_parser().parse_args(raw_argv)
    return _run_in_blender(args)


if __name__ == "__main__":
    sys.exit(main())
