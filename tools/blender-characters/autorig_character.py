#!/usr/bin/env python3
"""Headless Blender 5.3 auto-rigger reusing canonical Zombicide armatures.

Transfers a project-canonical skeleton (e.g. from `previews/inimigos/abominacao.glb`
or `previews/herois/samson.glb`) onto any AI-generated static .glb mesh so it
immediately works with existing animations (`previews/animacoes/*.glb`), sockets,
and `audit_character.py` — without requiring Adobe Mixamo or external accounts.

Dual-mode: importable in plain `python3` (automatically delegates to Blender 5.3
headless when executed directly) or run inside Blender via `--background --python`.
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
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_ARCHETYPES_PATH = os.path.join(SCRIPT_DIR, "archetypes.json")
DEFAULT_MAX_INFLUENCES = 4


def _extract_cli_args(argv: list[str]) -> list[str]:
    if "--" in argv:
        return argv[argv.index("--") + 1 :]
    return argv


def compute_inverse_distance_weights(
    distances: list[tuple[str, float]],
    max_influences: int = DEFAULT_MAX_INFLUENCES,
) -> list[tuple[str, float]]:
    """Pure helper: return normalized top-K inverse-cubic bone weights."""
    if not distances:
        return []
    ordered = sorted(distances, key=lambda item: item[1])[: max(1, max_influences)]
    raw = [(name, 1.0 / (max(0.0, dist) ** 3 + 1e-5)) for name, dist in ordered]
    total = sum(w for _, w in raw)
    if total <= 0.0:
        return [(ordered[0][0], 1.0)]
    return [(name, w / total) for name, w in raw]


def compute_hand_fit_delta(
    template_hand_pos: tuple[float, float, float],
    mesh_hand_pos: tuple[float, float, float],
    max_shift: float = 0.22,
) -> tuple[float, float, float]:
    """Pure helper: compute clamped 3D translation delta from template hand bone to AI mesh hand."""
    dx = mesh_hand_pos[0] - template_hand_pos[0]
    dy = mesh_hand_pos[1] - template_hand_pos[1]
    dz = mesh_hand_pos[2] - template_hand_pos[2]
    dist = math.sqrt(dx * dx + dy * dy + dz * dz)
    if dist <= 1e-6 or max_shift <= 0.0:
        return (0.0, 0.0, 0.0)
    if dist > max_shift:
        scale = max_shift / dist
        return (dx * scale, dy * scale, dz * scale)
    return (dx, dy, dz)


def is_distal_arm_bone(bone_name: str) -> bool:
    """Pure helper: return True for forearm, hand, finger, or socket bones prone to skirt/cape bleed."""
    lower = bone_name.lower()
    return any(
        token in lower
        for token in ("lowerarm", "forearm", "hand", "finger", "thumb", "index", "middle", "ring", "pinky")
    )


def should_strip_arm_bleed(
    vertex_x: float,
    vertex_z: float,
    torso_half_width: float,
    z_min: float,
    total_h: float,
    dist_to_arm: float,
    dist_to_torso: float,
) -> bool:
    """Pure helper: detect cape/skirt/torso vertices that wrongly received distal arm/hand weights."""
    if total_h <= 1e-6 or torso_half_width <= 1e-6:
        return False
    z_rel = (vertex_z - z_min) / total_h
    if z_rel > 0.72:
        return False
    if abs(vertex_x) > torso_half_width:
        return False
    return dist_to_torso < (dist_to_arm * 0.85)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Aplica o esqueleto canônico do projeto em um .glb estático via Blender 5.3."
    )
    parser.add_argument("--input", required=True, help="Arquivo .glb estático de entrada.")
    parser.add_argument(
        "--template-rig",
        required=True,
        help="GLB canônico com o esqueleto alvo (ex.: previews/inimigos/abominacao.glb).",
    )
    parser.add_argument("--output", required=True, help="Arquivo .glb rigado de saída.")
    parser.add_argument(
        "--archetype",
        default=None,
        help="Arquétipo em archetypes.json para validar ossos e maxBoneInfluences.",
    )
    parser.add_argument(
        "--rotate-y",
        type=float,
        default=0.0,
        help="Rotação horizontal em graus no eixo Y do glTF (mapeado para Z no Blender).",
    )
    parser.add_argument(
        "--max-texture-size",
        type=int,
        default=2048,
        help="Dimensão máxima de textura em pixels (padrão: 2048 para preservar olhos/rosto).",
    )
    parser.add_argument(
        "--image-format",
        choices=["WEBP", "JPEG", "AUTO"],
        default="WEBP",
        help="Formato de textura no glTF exportado (padrão: WEBP).",
    )
    parser.add_argument(
        "--image-quality",
        type=int,
        default=85,
        help="Qualidade de compressão de imagem 0-100 (padrão: 85).",
    )
    parser.add_argument(
        "--draco-level",
        type=int,
        default=6,
        help="Nível de compressão Draco 0-10 (padrão: 6).",
    )
    parser.add_argument(
        "--no-draco",
        action="store_true",
        help="Desativa compressão de malha Draco na exportação.",
    )
    parser.add_argument(
        "--no-fit-armature",
        action="store_true",
        help="Desativa o encaixe automático dos ossos das mãos/sockets na geometria da malha da IA.",
    )
    parser.add_argument(
        "--no-clean-weight-bleeding",
        action="store_true",
        help="Desativa a limpeza de weight bleeding (braços/mãos puxando capa/saia/tronco).",
    )
    parser.add_argument(
        "--report",
        default=None,
        help="Caminho opcional para salvar o relatório JSON de auto-rig.",
    )
    return parser


def _load_archetype_constraints(archetype: str | None) -> tuple[list[str], int]:
    if not archetype or not os.path.isfile(DEFAULT_ARCHETYPES_PATH):
        return [], DEFAULT_MAX_INFLUENCES
    with open(DEFAULT_ARCHETYPES_PATH, "r", encoding="utf-8") as f:
        doc = json.load(f)
    spec = doc.get("archetypes", {}).get(archetype)
    if not spec:
        return [], DEFAULT_MAX_INFLUENCES
    return list(spec.get("canonicalBones", [])), int(
        spec.get("maxBoneInfluences", DEFAULT_MAX_INFLUENCES)
    )


def _run_in_blender(args: argparse.Namespace) -> int:
    import bmesh  # type: ignore[import-not-found]
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]
    from mathutils.geometry import intersect_point_line  # type: ignore[import-not-found]

    input_path = os.path.abspath(args.input)
    template_path = os.path.abspath(args.template_rig)
    output_path = os.path.abspath(args.output)

    if not os.path.isfile(input_path):
        print(f"ERRO: malha de entrada não encontrada: {input_path}", file=sys.stderr)
        return 2
    if not os.path.isfile(template_path):
        print(f"ERRO: template rig não encontrado: {template_path}", file=sys.stderr)
        return 2

    canonical_bones, max_influences = _load_archetype_constraints(args.archetype)

    bpy.ops.wm.read_factory_settings(use_empty=True)

    # 1. Import canonical template rig and measure target character height.
    bpy.ops.import_scene.gltf(filepath=template_path)
    armature = next((o for o in bpy.context.scene.objects if o.type == "ARMATURE"), None)
    if armature is None:
        print(f"ERRO: nenhum ARMATURE encontrado em {template_path}", file=sys.stderr)
        return 2

    def obj_world_z_bounds(objs: list[Any]) -> tuple[float, float]:
        depsgraph = bpy.context.evaluated_depsgraph_get()
        min_z = float("inf")
        max_z = float("-inf")
        for obj in objs:
            eval_obj = obj.evaluated_get(depsgraph)
            me = eval_obj.to_mesh()
            try:
                mw = obj.matrix_world
                for v in me.vertices:
                    wz = (mw @ v.co).z
                    if wz < min_z:
                        min_z = wz
                    if wz > max_z:
                        max_z = wz
            finally:
                eval_obj.to_mesh_clear()
        return min_z, max_z

    template_meshes = [
        o
        for o in bpy.context.scene.objects
        if o.type == "MESH" and o.name not in ("Base", "Icosphere", "Martelo")
    ]
    if template_meshes:
        tpl_min_z, tpl_max_z = obj_world_z_bounds(template_meshes)
        template_height = max(0.5, tpl_max_z - tpl_min_z)
    else:
        mw = armature.matrix_world
        zs = [(mw @ b.head_local).z for b in armature.data.bones] + [
            (mw @ b.tail_local).z for b in armature.data.bones
        ]
        template_height = max(0.5, max(zs) - min(zs))

    # Remove all non-armature template objects so only the canonical skeleton remains.
    to_remove = [o for o in list(bpy.context.scene.objects) if o != armature]
    for obj in to_remove:
        bpy.data.objects.remove(obj, do_unlink=True)
    armature.parent = None
    bpy.context.view_layer.update()

    bone_names = [b.name for b in armature.data.bones]
    missing_bones = [b for b in canonical_bones if b not in bone_names]

    # 2. Import target AI-generated static mesh.
    existing_objs = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=input_path)
    new_objs = [o for o in bpy.context.scene.objects if o not in existing_objs]
    mesh_objs = [o for o in new_objs if o.type == "MESH"]
    if not mesh_objs:
        print(f"ERRO: nenhuma malha encontrada em {input_path}", file=sys.stderr)
        return 2

    # Unparent meshes while keeping world transforms, then remove helper empties/armatures.
    bpy.context.view_layer.update()
    for m in mesh_objs:
        mw = m.matrix_world.copy()
        m.parent = None
        m.matrix_world = mw
    for o in new_objs:
        if o not in mesh_objs:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.context.view_layer.update()

    # Apply optional glTF Y rotation (mapped to Blender Z axis).
    if abs(args.rotate_y) > 1e-6:
        rad = math.radians(args.rotate_y)
        for m in mesh_objs:
            m.rotation_mode = "XYZ"
            m.rotation_euler.z += rad
    bpy.context.view_layer.update()

    # Compute bounds, uniformly scale to match template height, center X/Y, ground min_z = 0.
    def compute_mesh_bounds(objs: list[Any]) -> tuple[Vector, Vector]:
        min_v = Vector((float("inf"), float("inf"), float("inf")))
        max_v = Vector((float("-inf"), float("-inf"), float("-inf")))
        for obj in objs:
            mw = obj.matrix_world
            for v in obj.data.vertices:
                w = mw @ v.co
                min_v.x = min(min_v.x, w.x)
                min_v.y = min(min_v.y, w.y)
                min_v.z = min(min_v.z, w.z)
                max_v.x = max(max_v.x, w.x)
                max_v.y = max(max_v.y, w.y)
                max_v.z = max(max_v.z, w.z)
        return min_v, max_v

    min_v, max_v = compute_mesh_bounds(mesh_objs)
    cur_h = max(1e-5, max_v.z - min_v.z)
    scale_factor = template_height / cur_h
    for m in mesh_objs:
        m.location = m.location * scale_factor
        m.scale = m.scale * scale_factor
    bpy.context.view_layer.update()

    min_v, max_v = compute_mesh_bounds(mesh_objs)
    cx = (min_v.x + max_v.x) * 0.5
    cy = (min_v.y + max_v.y) * 0.5
    offset = Vector((-cx, -cy, -min_v.z))
    for m in mesh_objs:
        m.location = m.location + offset
    bpy.context.view_layer.update()

    # Apply transforms cleanly before skinning.
    bpy.ops.object.select_all(action="DESELECT")
    for m in mesh_objs:
        m.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Light bmesh cleanup + smooth shading.
    for m in mesh_objs:
        bm = bmesh.new()
        try:
            bm.from_mesh(m.data)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(m.data)
            m.data.update()
        finally:
            bm.free()
        if len(m.data.polygons) > 0:
            m.data.polygons.foreach_set("use_smooth", [True] * len(m.data.polygons))
            m.data.update()
        # Clear any stale vertex groups from previous exports.
        m.vertex_groups.clear()

    # 2B. Optional skeleton-to-mesh hand/socket fitting before Bone Heat.
    armature_fitted = False
    hand_fit_deltas: dict[str, list[float]] = {}
    min_fit, max_fit = compute_mesh_bounds(mesh_objs)
    mesh_h = max(1e-5, float(max_fit.z - min_fit.z))
    mesh_w = max(1e-5, float(max_fit.x - min_fit.x))
    has_hand_bones = all(armature.data.bones.get(n) is not None for n in ("LeftHand", "RightHand"))
    if (not args.no_fit_armature) and has_hand_bones and (mesh_w / mesh_h) >= 0.45:
        arm_mw_inv = armature.matrix_world.inverted()
        arm_band_verts: list[Vector] = []
        for m in mesh_objs:
            mw = m.matrix_world
            for v in m.data.vertices:
                wco = mw @ v.co
                z_rel = (wco.z - min_fit.z) / mesh_h
                if 0.32 <= z_rel <= 0.68:
                    arm_band_verts.append(wco)

        bpy.ops.object.select_all(action="DESELECT")
        armature.select_set(True)
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.mode_set(mode="EDIT")
        try:
            edit_bones = armature.data.edit_bones
            for side in ("Left", "Right"):
                hand_eb = edit_bones.get(f"{side}Hand")
                lower_eb = edit_bones.get(f"{side}LowerArm")
                if hand_eb is None:
                    continue
                tpl_world = armature.matrix_world @ hand_eb.head
                side_sign = 1.0 if tpl_world.x >= 0.0 else -1.0
                side_verts = [
                    v for v in arm_band_verts if (v.x * side_sign) >= (0.28 * mesh_w)
                ]
                if len(side_verts) < 12:
                    continue
                side_verts.sort(key=lambda v: v.x * side_sign, reverse=True)
                hand_sample = side_verts[: max(8, int(len(side_verts) * 0.15))]
                centroid = sum(hand_sample, Vector((0.0, 0.0, 0.0))) / float(len(hand_sample))
                delta_tuple = compute_hand_fit_delta(
                    (float(tpl_world.x), float(tpl_world.y), float(tpl_world.z)),
                    (float(centroid.x), float(centroid.y), float(centroid.z)),
                    max_shift=0.22,
                )
                delta_world = Vector(delta_tuple)
                if delta_world.length <= 0.005:
                    continue
                delta_local = arm_mw_inv.to_3x3() @ delta_world
                stack = [hand_eb]
                visited_eb: set[str] = set()
                while stack:
                    eb = stack.pop()
                    if eb.name in visited_eb:
                        continue
                    visited_eb.add(eb.name)
                    eb.head += delta_local
                    eb.tail += delta_local
                    for child in eb.children:
                        stack.append(child)
                if lower_eb is not None:
                    lower_eb.tail = hand_eb.head.copy()
                hand_fit_deltas[side] = [round(delta_tuple[0], 4), round(delta_tuple[1], 4), round(delta_tuple[2], 4)]
                armature_fitted = True
        finally:
            bpy.ops.object.mode_set(mode="OBJECT")
        bpy.context.view_layer.update()

    # Precompute world-space bone segments for fallback / gap-filling skinning.
    arm_mw = armature.matrix_world
    bone_segments: list[tuple[str, Vector, Vector]] = [
        (b.name, arm_mw @ b.head_local, arm_mw @ b.tail_local)
        for b in armature.data.bones
    ]

    def point_to_segment_dist(p: Vector, a: Vector, b: Vector) -> float:
        closest, factor = intersect_point_line(p, a, b)
        if factor < 0.0:
            return (p - a).length
        if factor > 1.0:
            return (p - b).length
        return (p - closest).length

    def assign_capsule_weights(obj: Any, vert_indices: list[int]) -> None:
        vg_map = {
            name: (obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name))
            for name, _, _ in bone_segments
        }
        mw = obj.matrix_world
        for v_idx in vert_indices:
            wco = mw @ obj.data.vertices[v_idx].co
            dists = [
                (name, point_to_segment_dist(wco, head, tail))
                for name, head, tail in bone_segments
            ]
            for name, weight in compute_inverse_distance_weights(dists, max_influences):
                vg_map[name].add([v_idx], weight, "REPLACE")

    def find_unweighted_vertices(obj: Any) -> list[int]:
        valid_groups = {
            vg.index for vg in obj.vertex_groups if vg.name in bone_names
        }
        unweighted: list[int] = []
        for v in obj.data.vertices:
            total_w = sum(g.weight for g in v.groups if g.group in valid_groups)
            if total_w <= 1e-4:
                unweighted.append(v.index)
        return unweighted

    # 3. Bind meshes to canonical armature via Bone Heat, with capsule-distance fallback.
    weight_method = "ARMATURE_AUTO"
    total_verts = sum(len(m.data.vertices) for m in mesh_objs)
    unweighted_before_fill = 0

    try:
        bpy.ops.object.select_all(action="DESELECT")
        for m in mesh_objs:
            m.select_set(True)
        armature.select_set(True)
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    except RuntimeError as exc:
        print(f"[autorig] ARMATURE_AUTO falhou ({exc}); usando fallback capsule-distance.", flush=True)
        weight_method = "CAPSULE_FALLBACK"
        bpy.ops.object.select_all(action="DESELECT")
        for m in mesh_objs:
            m.select_set(True)
        armature.select_set(True)
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.parent_set(type="ARMATURE_NAME")

    if weight_method == "ARMATURE_AUTO":
        unweighted_map = {m.name: find_unweighted_vertices(m) for m in mesh_objs}
        unweighted_before_fill = sum(len(v) for v in unweighted_map.values())
        if total_verts > 0 and (unweighted_before_fill / total_verts) > 0.05:
            print(
                f"[autorig] {unweighted_before_fill}/{total_verts} vértices sem peso após Bone Heat; "
                "aplicando solver capsule-distance completo.",
                flush=True,
            )
            weight_method = "CAPSULE_FALLBACK"
            for m in mesh_objs:
                m.vertex_groups.clear()
                assign_capsule_weights(m, [v.index for v in m.data.vertices])
        elif unweighted_before_fill > 0:
            print(
                f"[autorig] Preenchendo {unweighted_before_fill} vértice(s) residual(is) via capsule-distance.",
                flush=True,
            )
            weight_method = "ARMATURE_AUTO_FILLED"
            for m in mesh_objs:
                u_idx = unweighted_map[m.name]
                if u_idx:
                    assign_capsule_weights(m, u_idx)
    else:
        for m in mesh_objs:
            assign_capsule_weights(m, [v.index for v in m.data.vertices])

    # 3B. Clean weight bleeding (stop distal arm/hand bones from pulling capes, skirts, and torso).
    weight_bleed_cleaned_verts = 0
    if not args.no_clean_weight_bleeding:
        arm_segments = [s for s in bone_segments if is_distal_arm_bone(s[0])]
        torso_segments = [
            s
            for s in bone_segments
            if not is_distal_arm_bone(s[0])
            and not any(k in s[0].lower() for k in ("upperarm", "shoulder", "clavicle"))
        ]
        if arm_segments and torso_segments:
            torso_half_w = min(0.24 * mesh_w, 0.24)
            for m in mesh_objs:
                arm_vg_indices = {
                    vg.index for vg in m.vertex_groups if is_distal_arm_bone(vg.name)
                }
                if not arm_vg_indices:
                    continue
                vg_by_name = {vg.name: vg for vg in m.vertex_groups}
                mw = m.matrix_world
                for v in m.data.vertices:
                    has_arm_w = any(
                        g.group in arm_vg_indices and g.weight > 1e-4 for g in v.groups
                    )
                    if not has_arm_w:
                        continue
                    wco = mw @ v.co
                    dist_arm = min(
                        point_to_segment_dist(wco, h, t) for _, h, t in arm_segments
                    )
                    torso_dists = [
                        (name, point_to_segment_dist(wco, h, t)) for name, h, t in torso_segments
                    ]
                    dist_torso = min(d for _, d in torso_dists)
                    if not should_strip_arm_bleed(
                        wco.x, wco.z, torso_half_w, float(min_fit.z), mesh_h, dist_arm, dist_torso
                    ):
                        continue
                    for vg_idx in list(arm_vg_indices):
                        m.vertex_groups[vg_idx].remove([v.index])
                    rem_w = sum(
                        g.weight for g in v.groups if g.group not in arm_vg_indices and g.weight > 1e-4
                    )
                    if rem_w <= 1e-4:
                        for b_name, w_val in compute_inverse_distance_weights(
                            torso_dists, max_influences=2
                        ):
                            vg = vg_by_name.get(b_name) or m.vertex_groups.new(name=b_name)
                            vg_by_name[b_name] = vg
                            vg.add([v.index], w_val, "REPLACE")
                    weight_bleed_cleaned_verts += 1

    # 4. Enforce max bone influences and normalize all weights.
    for m in mesh_objs:
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.mode_set(mode="WEIGHT_PAINT")
        try:
            bpy.ops.object.vertex_group_limit_total(limit=max_influences)
            bpy.ops.object.vertex_group_normalize_all(lock_active=False)
        finally:
            bpy.ops.object.mode_set(mode="OBJECT")

    # Verify zero unweighted vertices and actual max influences.
    unweighted_after = sum(len(find_unweighted_vertices(m)) for m in mesh_objs)
    observed_max_inf = 0
    for m in mesh_objs:
        for v in m.data.vertices:
            cnt = sum(1 for g in v.groups if g.weight > 1e-4)
            if cnt > observed_max_inf:
                observed_max_inf = cnt

    # 5. Cap texture resolution while preserving aspect ratio.
    resized_textures = 0
    max_tex = int(args.max_texture_size)
    if max_tex > 0:
        for img in bpy.data.images:
            if img.name in ("Render Result", "Viewer Node"):
                continue
            w, h = img.size[0], img.size[1]
            if w <= 0 or h <= 0:
                continue
            if w > max_tex or h > max_tex:
                sc = float(max_tex) / float(max(w, h))
                img.scale(max(1, int(round(w * sc))), max(1, int(round(h * sc))))
                try:
                    img.pack()
                except RuntimeError:
                    pass
                resized_textures += 1

    # Count tris and final bounds.
    after_tris = 0
    for m in mesh_objs:
        m.data.calc_loop_triangles()
        after_tris += len(m.data.loop_triangles)
    final_min, final_max = compute_mesh_bounds(mesh_objs)
    height_m = round(float(final_max.z - final_min.z), 4)
    min_y_m = round(float(final_min.z), 4)

    # 6. Export rigged GLB with Draco + WebP.
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        export_yup=True,
        export_skins=True,
        export_all_influences=False,
        export_draco_mesh_compression_enable=not args.no_draco,
        export_draco_mesh_compression_level=int(args.draco_level),
        export_image_format=args.image_format,
        export_image_quality=int(args.image_quality),
    )

    after_bytes = os.path.getsize(output_path)
    report = {
        "input": input_path,
        "template_rig": template_path,
        "output": output_path,
        "archetype": args.archetype,
        "armature_name": armature.name,
        "bone_count": len(bone_names),
        "missing_canonical_bones": missing_bones,
        "vertex_count": total_verts,
        "unweighted_before_fill": unweighted_before_fill,
        "unweighted_after": unweighted_after,
        "weight_method": weight_method,
        "armature_fitted": armature_fitted,
        "hand_fit_deltas": hand_fit_deltas,
        "weight_bleed_cleaned_verts": weight_bleed_cleaned_verts,
        "max_influences_limit": max_influences,
        "max_influences_observed": observed_max_inf,
        "after_tris": after_tris,
        "after_bytes": after_bytes,
        "height_m": height_m,
        "min_y_m": min_y_m,
        "resized_textures": resized_textures,
        "draco": not args.no_draco,
        "image_format": args.image_format,
    }
    if args.report:
        report_path = os.path.abspath(args.report)
        os.makedirs(os.path.dirname(report_path), exist_ok=True)
        with open(report_path, "w", encoding="utf-8") as f:
            json.dump(report, f, indent=2, ensure_ascii=False)

    print(f"AUTORIG_REPORT:{json.dumps(report, ensure_ascii=False)}", flush=True)
    return 0


def main(argv: list[str] | None = None) -> int:
    raw_argv = _extract_cli_args(sys.argv[1:] if argv is None else argv)
    try:
        import bpy  # noqa: F401  # type: ignore[import-not-found]
        inside_blender = True
    except ImportError:
        inside_blender = False

    if not inside_blender:
        if not os.path.isfile(BLENDER_BIN):
            print(f"ERRO: Blender não encontrado em {BLENDER_BIN}", file=sys.stderr)
            return 2
        cmd = [
            BLENDER_BIN,
            "--background",
            "--python",
            os.path.abspath(__file__),
            "--",
            *raw_argv,
        ]
        completed = subprocess.run(cmd, check=False)
        return completed.returncode

    parser = build_parser()
    args = parser.parse_args(raw_argv)
    return _run_in_blender(args)


if __name__ == "__main__":
    sys.exit(main())
