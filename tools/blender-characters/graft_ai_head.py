#!/usr/bin/env python3
"""Graft a high-resolution close-up AI Head GLB onto a rigged AI Body GLB (Blender 5.3).

Two-part human character pipeline:
  1. Generate full body in A-pose (`<id>_3d_ref.png` -> rigged 53-bone body GLB).
  2. Generate tight head/neck bust close-up (`<id>_3d_head_ref.png` -> `<id>_head_raw.glb`).
  3. Run this script to cleanly remove the blurry body head above the neck plane,
     trim/align/scale the high-res close-up AI head to the body's `Head`/`Neck` bones,
     assign smooth `Head`/`Neck` skinning weights, clamp metallic for WebGPU, keep
     total triangle count within budget, and export a Draco+WebP rigged GLB.

Pure helper functions are importable without `bpy` so unit tests run under plain Python 3.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
from typing import Any

BLENDER_BIN = "/Applications/Blender.app/Contents/MacOS/Blender"


def _extract_cli_args(argv: list[str]) -> list[str]:
    if "--" in argv:
        return argv[argv.index("--") + 1 :]
    return argv


def parse_vec3(raw: str) -> tuple[float, float, float]:
    parts = [float(p.strip()) for p in raw.split(",")]
    if len(parts) != 3:
        raise ValueError(f"Esperado 3 valores separados por vírgula, recebido: {raw}")
    return (parts[0], parts[1], parts[2])


def compute_neck_blend_weights(
    z: float,
    neck_z: float,
    head_z: float,
    blend_margin: float = 0.035,
) -> tuple[float, float]:
    """Return normalized (head_weight, neck_weight) for a vertex at height `z`.

    - Above `head_z + blend_margin * 0.5`: 100% Head.
    - Below `neck_z - blend_margin * 0.5`: 100% Neck.
    - In between: smoothstep transition so head rotation never tears the neck seam.
    """
    z_lo = neck_z - blend_margin * 0.5
    z_hi = max(z_lo + 1e-4, head_z + blend_margin * 0.5)
    t = max(0.0, min(1.0, (z - z_lo) / (z_hi - z_lo)))
    head_w = t * t * (3.0 - 2.0 * t)
    neck_w = 1.0 - head_w
    return (head_w, neck_w)


def compute_head_alignment(
    body_head_bounds: dict[str, float],
    ai_head_bounds: dict[str, float],
    scale_multiplier: float = 1.0,
    offset: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> dict[str, Any]:
    """Compute uniform scale and world-space translation to align AI close-up head onto body head.

    Anchors the horizontal center (X) and front-depth center (Y) to the body head,
    and anchors the crown/top (Z) so hair/skull height matches the body's target height.
    """
    body_h = max(1e-4, body_head_bounds["z_max"] - body_head_bounds["z_min"])
    body_w = max(1e-4, body_head_bounds["x_max"] - body_head_bounds["x_min"])
    ai_h = max(1e-4, ai_head_bounds["z_max"] - ai_head_bounds["z_min"])
    ai_w = max(1e-4, ai_head_bounds["x_max"] - ai_head_bounds["x_min"])

    # Use height as primary scale reference, gently clamped against extreme width drift
    raw_scale = body_h / ai_h
    width_scale = body_w / ai_w
    blended_scale = 0.75 * raw_scale + 0.25 * width_scale
    final_scale = max(0.05, blended_scale * float(scale_multiplier))

    body_cx = 0.5 * (body_head_bounds["x_min"] + body_head_bounds["x_max"])
    body_cy = 0.5 * (body_head_bounds["y_min"] + body_head_bounds["y_max"])
    ai_cx = 0.5 * (ai_head_bounds["x_min"] + ai_head_bounds["x_max"])
    ai_cy = 0.5 * (ai_head_bounds["y_min"] + ai_head_bounds["y_max"])

    # Align crown Z to body head top so character height stays invariant
    tx = body_cx - ai_cx * final_scale + offset[0]
    ty = body_cy - ai_cy * final_scale + offset[1]
    tz = body_head_bounds["z_max"] - ai_head_bounds["z_max"] * final_scale + offset[2]

    return {
        "scale": final_scale,
        "translation": (tx, ty, tz),
        "body_head_height_m": round(body_h, 4),
        "ai_head_height_before_m": round(ai_h, 4),
    }


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Enxerta uma cabeça 3D gerada em close-up (GLB) sobre um corpo rigado (GLB) no Blender 5.3."
    )
    p.add_argument("--body-input", required=True, help="GLB rigado do corpo (ex.: previews/pipeline/generated/nelly_3d_colab_rigged.glb).")
    p.add_argument("--head-input", required=True, help="GLB da cabeça gerada em close-up (ex.: previews/pipeline/generated/nelly_head_raw.glb).")
    p.add_argument("--output", required=True, help="GLB final combinado e rigado.")
    p.add_argument("--report", default=None, help="Caminho opcional para relatório JSON.")
    p.add_argument("--head-rotate-y", type=float, default=0.0, help="Rotação horizontal da cabeça IA em graus (ex.: 180 se vier invertida).")
    p.add_argument("--head-scale", type=float, default=1.0, help="Multiplicador fino de escala da cabeça enxertada (padrão: 1.0).")
    p.add_argument("--head-offset", default="0.0,0.0,0.0", help="Deslocamento fino (dx,dy,dz) em metros no espaço do Blender (+X direita, -Y frente, +Z cima).")
    p.add_argument("--neck-cut-offset", type=float, default=0.012, help="Offset vertical em metros acima do osso Neck para cortar a cabeça antiga.")
    p.add_argument("--head-trim-ratio", type=float, default=0.14, help="Fração inferior do busto IA (0.0–0.4) a aparar abaixo da clavícula/pescoço.")
    p.add_argument("--head-max-tris", type=int, default=10000, help="Orçamento máximo de triângulos para a cabeça enxertada.")
    p.add_argument("--target-max-tris", type=int, default=28500, help="Orçamento total máximo de triângulos (corpo + cabeça).")
    p.add_argument("--max-metallic", type=float, default=0.48, help="Teto de metallic PBR para evitar artefatos escuros no WebGPU.")
    p.add_argument("--draco-level", type=int, default=6)
    p.add_argument("--no-draco", action="store_true")
    return p


def _decimate_obj(obj: Any, ratio: float) -> None:
    import bpy  # type: ignore[import-not-found]

    if ratio >= 0.98:
        return
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new(name="GraftDecimate", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = max(0.08, min(0.98, float(ratio)))
    mod.use_collapse_triangulate = True
    if len(obj.data.uv_layers) > 0:
        mod.delimit = {"UV"}
    bpy.ops.object.modifier_apply(modifier=mod.name)


def _cap_pbr_metallic(obj: Any, max_metallic: float) -> int:
    import numpy as np  # type: ignore[import-not-found]

    clamped = 0
    for mat in obj.data.materials:
        if not mat or not mat.node_tree:
            continue
        nodes = mat.node_tree.nodes
        bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf:
            continue
        m_sock = bsdf.inputs.get("Metallic")
        if m_sock and not m_sock.is_linked and m_sock.default_value > max_metallic:
            m_sock.default_value = max_metallic
            clamped += 1
        for n in nodes:
            if n.type == "TEX_IMAGE" and n.image:
                is_orm = any(
                    l.to_node.type == "SEPARATE_COLOR"
                    or (l.to_node == bsdf and l.to_socket.name in ("Metallic", "Roughness"))
                    for o in n.outputs
                    for l in o.links
                )
                if is_orm and n.image.size[0] > 1:
                    w, h = n.image.size[0], n.image.size[1]
                    arr = np.empty(w * h * 4, dtype=np.float32)
                    n.image.pixels.foreach_get(arr)
                    arr = arr.reshape((h, w, 4))
                    over = arr[..., 2] > max_metallic
                    if over.any():
                        arr[..., 2] = np.minimum(arr[..., 2], max_metallic)
                        arr[..., 1] = np.maximum(arr[..., 1], 0.36)
                        n.image.pixels.foreach_set(arr.ravel())
                        n.image.pack()
                        clamped += int(over.sum())
    return clamped


def _run_in_blender(args: argparse.Namespace) -> int:
    import bmesh  # type: ignore[import-not-found]
    import bpy  # type: ignore[import-not-found]
    from mathutils import Euler, Vector  # type: ignore[import-not-found]

    body_path = os.path.abspath(args.body_input)
    head_path = os.path.abspath(args.head_input)
    out_path = os.path.abspath(args.output)

    # 1. Clear scene safely (works in both --background and live Blender GUI/MCP)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.images):
        for item in list(coll):
            if item.users == 0:
                coll.remove(item)

    win = bpy.context.window_manager.windows[0] if bpy.context.window_manager.windows else None
    view_area = next((a for a in win.screen.areas if a.type == "VIEW_3D"), None) if win else None
    if win and view_area:
        with bpy.context.temp_override(window=win, area=view_area):
            bpy.ops.import_scene.gltf(filepath=body_path)
    else:
        bpy.ops.import_scene.gltf(filepath=body_path)
    arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    body_meshes = [
        o for o in bpy.data.objects
        if o.type == "MESH" and not o.name.startswith(("Base", "Icosphere"))
    ]
    if arm is None or not body_meshes:
        raise RuntimeError(f"Corpo rigado inválido: {body_path}")

    # Primary body mesh (largest mesh)
    body_meshes.sort(key=lambda o: len(o.data.vertices), reverse=True)
    body_obj = body_meshes[0]

    # Remove any old swapped canonical face meshes if present so we replace with AI close-up head
    for extra in list(body_meshes[1:]):
        if extra.name.startswith(("Canon_Face", "Canon_Eyes", "Canon_Irises")):
            bpy.data.objects.remove(extra, do_unlink=True)

    neck_bone = arm.data.bones.get("Neck")
    head_bone = arm.data.bones.get("Head")
    if head_bone is None:
        raise RuntimeError("Armature do corpo não possui osso 'Head'.")
    head_pos = (arm.matrix_world @ head_bone.head_local).copy()
    neck_pos = (arm.matrix_world @ neck_bone.head_local).copy() if neck_bone else (head_pos - Vector((0.0, 0.0, 0.07)))
    cut_z = neck_pos.z + float(args.neck_cut_offset)

    # Measure original body head bounds above neck cut plane
    mw_body = body_obj.matrix_world
    head_pts = [
        mw_body @ v.co
        for v in body_obj.data.vertices
        if (mw_body @ v.co).z >= cut_z and abs((mw_body @ v.co).x - head_pos.x) <= 0.24
    ]
    if len(head_pts) < 10:
        raise RuntimeError("Não foram encontrados vértices suficientes na cabeça do corpo.")

    body_head_bounds = {
        "x_min": min(p.x for p in head_pts),
        "x_max": max(p.x for p in head_pts),
        "y_min": min(p.y for p in head_pts),
        "y_max": max(p.y for p in head_pts),
        "z_min": cut_z,
        "z_max": max(p.z for p in head_pts),
    }

    # 2. Cut old blurry head from body cleanly via localized bisect_plane (preserves FrontSide normals!)
    mw_body_inv = mw_body.inverted()
    rot_inv = mw_body_inv.to_3x3()
    bm = bmesh.new()
    bm.from_mesh(body_obj.data)
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    local_verts = [
        v for v in bm.verts
        if (mw_body @ v.co).z >= cut_z - 0.06
        and abs((mw_body @ v.co).x - head_pos.x) <= 0.24
    ]
    local_vset = set(local_verts)
    local_edges = [e for e in bm.edges if e.verts[0] in local_vset or e.verts[1] in local_vset]
    local_faces = [f for f in bm.faces if any(v in local_vset for v in f.verts)]

    before_body_faces = len(bm.faces)
    if local_faces:
        plane_co_l = mw_body_inv @ Vector((head_pos.x, head_pos.y, cut_z))
        plane_no_l = (rot_inv @ Vector((0.0, 0.0, 1.0))).normalized()
        bmesh.ops.bisect_plane(
            bm,
            geom=local_verts + local_edges + local_faces,
            dist=1e-4,
            plane_co=plane_co_l,
            plane_no=plane_no_l,
            clear_outer=True,
            clear_inner=False,
        )
    loose_v = [v for v in bm.verts if not v.link_faces]
    if loose_v:
        bmesh.ops.delete(bm, geom=loose_v, context="VERTS")
    removed_body_head_faces = max(0, before_body_faces - len(bm.faces))
    bm.to_mesh(body_obj.data)
    bm.free()
    body_obj.data.update()

    # 3. Import high-res AI close-up head GLB
    before_objs = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=head_path)
    head_imported = [o for o in bpy.data.objects if o not in before_objs]
    head_meshes = [o for o in head_imported if o.type == "MESH"]
    if not head_meshes:
        raise RuntimeError(f"Nenhuma malha encontrada no GLB de cabeça: {head_path}")

    # Join multiple head submeshes if any and bake world transforms
    bpy.ops.object.select_all(action="DESELECT")
    for hm in head_meshes:
        hm.select_set(True)
    bpy.context.view_layer.objects.active = head_meshes[0]
    if len(head_meshes) > 1:
        bpy.ops.object.join()
    head_obj = bpy.context.active_object
    head_obj.name = "AI_Closeup_Head"
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Remove unused empties/armatures from head import
    for o in list(head_imported):
        if o != head_obj and o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)

    # Optional horizontal rotation (around Blender Z axis)
    if abs(float(args.head_rotate_y)) > 1e-4:
        rot_mat = Euler((0.0, 0.0, math.radians(float(args.head_rotate_y))), "XYZ").to_matrix().to_4x4()
        for v in head_obj.data.vertices:
            v.co = rot_mat @ v.co
        head_obj.data.update()

    # Trim lower bust excess below collarbone if requested
    trim_ratio = max(0.0, min(0.4, float(args.head_trim_ratio)))
    if trim_ratio > 1e-4:
        h_zs = [v.co.z for v in head_obj.data.vertices]
        hz_min, hz_max = min(h_zs), max(h_zs)
        trim_z = hz_min + (hz_max - hz_min) * trim_ratio
        bm_h = bmesh.new()
        bm_h.from_mesh(head_obj.data)
        bm_h.verts.ensure_lookup_table()
        bm_h.edges.ensure_lookup_table()
        bm_h.faces.ensure_lookup_table()
        bmesh.ops.bisect_plane(
            bm_h,
            geom=list(bm_h.verts) + list(bm_h.edges) + list(bm_h.faces),
            dist=1e-4,
            plane_co=Vector((0.0, 0.0, trim_z)),
            plane_no=Vector((0.0, 0.0, -1.0)),
            clear_outer=True,
            clear_inner=False,
        )
        loose_hv = [v for v in bm_h.verts if not v.link_faces]
        if loose_hv:
            bmesh.ops.delete(bm_h, geom=loose_hv, context="VERTS")
        bm_h.to_mesh(head_obj.data)
        bm_h.free()
        head_obj.data.update()

    # Weld UV-seam duplicate vertices & clear split normals so skin renders smoothly (no facet lines)
    bm_clean = bmesh.new()
    bm_clean.from_mesh(head_obj.data)
    bmesh.ops.remove_doubles(bm_clean, verts=list(bm_clean.verts), dist=0.001)
    bmesh.ops.recalc_face_normals(bm_clean, faces=list(bm_clean.faces))
    bm_clean.to_mesh(head_obj.data)
    bm_clean.free()
    head_obj.data.update()

    # Decimate head to stay within head_max_tris while keeping crisp facial detail
    head_obj.data.calc_loop_triangles()
    head_tris_before = len(head_obj.data.loop_triangles)
    if head_tris_before > int(args.head_max_tris):
        _decimate_obj(head_obj, float(args.head_max_tris) / float(head_tris_before))

    # Clear custom split normals & apply smooth shading on head
    bpy.ops.object.select_all(action="DESELECT")
    head_obj.select_set(True)
    bpy.context.view_layer.objects.active = head_obj
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass
    if len(head_obj.data.polygons) > 0:
        head_obj.data.polygons.foreach_set("use_smooth", [True] * len(head_obj.data.polygons))
        head_obj.data.update()

    # 4. Align and scale AI head onto body's Head/Neck anchor
    h_pts = [v.co for v in head_obj.data.vertices]
    ai_head_bounds = {
        "x_min": min(p.x for p in h_pts),
        "x_max": max(p.x for p in h_pts),
        "y_min": min(p.y for p in h_pts),
        "y_max": max(p.y for p in h_pts),
        "z_min": min(p.z for p in h_pts),
        "z_max": max(p.z for p in h_pts),
    }
    alignment = compute_head_alignment(
        body_head_bounds=body_head_bounds,
        ai_head_bounds=ai_head_bounds,
        scale_multiplier=float(args.head_scale),
        offset=parse_vec3(args.head_offset),
    )
    sc = alignment["scale"]
    tx, ty, tz = alignment["translation"]
    for v in head_obj.data.vertices:
        v.co = Vector((v.co.x * sc + tx, v.co.y * sc + ty, v.co.z * sc + tz))
    head_obj.data.update()

    # 5. Assign smooth Head + Neck vertex weights and parent to body Armature
    head_obj.vertex_groups.clear()
    vg_head = head_obj.vertex_groups.new(name="Head")
    vg_neck = head_obj.vertex_groups.new(name="Neck") if neck_bone else None
    for v in head_obj.data.vertices:
        hw, nw = compute_neck_blend_weights(v.co.z, neck_pos.z, head_pos.z)
        if vg_neck is None or nw < 1e-4:
            vg_head.add([v.index], 1.0, "REPLACE")
        elif hw < 1e-4:
            vg_neck.add([v.index], 1.0, "REPLACE")
        else:
            vg_head.add([v.index], hw, "REPLACE")
            vg_neck.add([v.index], nw, "REPLACE")

    mod = head_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm
    head_obj.parent = arm
    head_obj.parent_type = "OBJECT"

    # 6. Balance total triangle budget <= target_max_tris & clamp metallic for WebGPU
    other_tris = 0
    for o in bpy.data.objects:
        if o.type == "MESH" and o != body_obj:
            o.data.calc_loop_triangles()
            other_tris += len(o.data.loop_triangles)
    body_obj.data.calc_loop_triangles()
    body_tris = len(body_obj.data.loop_triangles)
    allowed_body = max(10000, int(args.target_max_tris) - other_tris)
    if body_tris > allowed_body:
        _decimate_obj(body_obj, float(allowed_body) / float(body_tris))

    clamped_metallic = _cap_pbr_metallic(head_obj, float(args.max_metallic)) + _cap_pbr_metallic(
        body_obj, float(args.max_metallic)
    )

    for o in bpy.data.objects:
        if o.type == "MESH" and len(o.vertex_groups) > 0:
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
            bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

    total_tris = 0
    z_all: list[float] = []
    for o in bpy.data.objects:
        if o.type == "MESH" and not o.name.startswith("Icosphere"):
            o.data.calc_loop_triangles()
            total_tris += len(o.data.loop_triangles)
            mw = o.matrix_world
            for v in o.data.vertices:
                z_all.append((mw @ v.co).z)

    head_obj.data.calc_loop_triangles()
    head_tris_after = len(head_obj.data.loop_triangles)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_skins=True,
        export_all_influences=False,
        export_def_bones=False,
        export_draco_mesh_compression_enable=not args.no_draco,
        export_draco_mesh_compression_level=int(args.draco_level),
        export_image_format="WEBP",
        export_image_quality=88,
    )

    report = {
        "body_input": body_path,
        "head_input": head_path,
        "output": out_path,
        "removed_body_head_faces": removed_body_head_faces,
        "head_tris_before": head_tris_before,
        "head_tris_after": head_tris_after,
        "total_tris": total_tris,
        "bone_count": len(arm.data.bones),
        "height_m": round(max(z_all) - min(z_all), 4) if z_all else 0.0,
        "min_z_m": round(min(z_all), 4) if z_all else 0.0,
        "clamped_metallic_items": clamped_metallic,
        "alignment": alignment,
        "after_bytes": os.path.getsize(out_path),
    }

    if args.report:
        rp = os.path.abspath(args.report)
        os.makedirs(os.path.dirname(rp), exist_ok=True)
        with open(rp, "w", encoding="utf-8") as f:
            json.dump(report, f, indent=2, ensure_ascii=False)

    print(f"GRAFT_HEAD_REPORT:{json.dumps(report, ensure_ascii=False)}", flush=True)
    return 0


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
