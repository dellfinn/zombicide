#!/usr/bin/env python3
"""Headless Blender 5.3 post-processor for AI-generated 3D equipment GLBs.

Reads `tools/image-generation/manifest.json` and raw Hunyuan3D-2.1 GLBs from
`previews/pipeline/generated/equipment_raw/<id>_raw.glb`, normalizes canonical
axes, real-world scale in meters (`target_length_m`), grip/origin contracts,
cleans geometry (`bmesh`), applies smooth shading, generates Sobel normal maps
(strength 0.55), compresses textures to WebP and meshes with Draco level 6,
and exports WebGPU-ready standard PBR glTF 2.0 files (< 300 KB) to
`previews/pipeline/generated/equipment_ready/<id>.glb`.

Special case:
- `tocha.glb`: preserves two separate nodes — `Cabo` (PBR mesh) and `Chama`
  (compact stylized flame at the top with strong `emissiveFactor`).

Can be invoked directly with `python3` (delegates to Blender 5.3 headless) or
inside Blender via `--background --python`. Pure helper functions are
importable without `bpy` for unit testing.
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
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
DEFAULT_MANIFEST_PATH = os.path.join(REPO_ROOT, "tools", "image-generation", "manifest.json")
DEFAULT_RAW_DIR = os.path.join(REPO_ROOT, "previews", "pipeline", "generated", "equipment_raw")
DEFAULT_OUT_DIR = os.path.join(REPO_ROOT, "previews", "pipeline", "generated", "equipment_ready")

MAX_GLB_BYTES = 300 * 1024
IDEAL_MAX_GLB_BYTES = 260 * 1024
DEFAULT_NORMAL_STRENGTH = 0.55
DEFAULT_NORMAL_SMOOTH = 1
DEFAULT_DRACO_LEVEL = 6
DEFAULT_WEBP_QUALITY = 82

# Per-item canonical alignment rules (Blender Z-up Euler XYZ degrees applied
# before scaling/pivoting), grip/origin strategy, and triangle budget.
#
# Coordinate mapping between Blender and glTF (export_yup=True):
#   glTF +X = Blender +X
#   glTF +Y = Blender +Z
#   glTF +Z = Blender -Y
#
# In the raw Hunyuan3D-2.1 GLBs:
# - Melee, bows, shields, armors, scrolls, torch, bile, ammo, supplies already
#   have their vertical axis along glTF +Y (Blender +Z) and front along glTF +Z.
# - `besta`, `besta-de-repeticao`, `besta-orc` point along glTF +Z with top in
#   glTF +Y -> rotating Blender Z by 180 deg then X by +90 deg maps firing axis
#   to glTF +Y and top rail to glTF +Z.
# - `besta-de-mao` points along glTF -X with top in glTF +Y -> rotating Blender
#   Z by -90 deg then X by +90 deg maps firing axis to glTF +Y and top to +Z.
EQUIPMENT_SPECS: dict[str, dict[str, Any]] = {
    # Melee (+Y long axis, origin at grip center)
    "adaga": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.22, "scale_axis": "y", "max_tris": 3800, "tex_size": 512},
    "espada-curta": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.16, "scale_axis": "y", "max_tris": 4200, "tex_size": 512},
    "espada": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.15, "scale_axis": "y", "max_tris": 4500, "tex_size": 512},
    "espada-longa": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.19, "scale_axis": "y", "max_tris": 5000, "tex_size": 512},
    "machado": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.25, "scale_axis": "y", "max_tris": 4500, "tex_size": 512},
    "machado-duplo": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.30, "scale_axis": "y", "max_tris": 5000, "tex_size": 512},
    "martelo": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.28, "scale_axis": "y", "max_tris": 4800, "tex_size": 512},
    # Bows (±Y limbs, string on -X, origin at wooden riser grip center)
    "arco-curto": {"rot_b_deg": (0, 0, 0), "pivot": "bow_riser", "grip_frac": 0.50, "scale_axis": "y", "max_tris": 4200, "tex_size": 512},
    "arco-longo": {"rot_b_deg": (0, 0, 0), "pivot": "bow_riser", "grip_frac": 0.50, "scale_axis": "y", "max_tris": 4500, "tex_size": 512},
    # Crossbows (+Y firing axis, +Z top rail, origin at rear grip)
    "besta": {"rot_b_deg": (90, 0, 180), "rot_order": "ZYX", "pivot": "grip_y", "grip_frac": 0.22, "scale_axis": "y", "max_tris": 5200, "tex_size": 512},
    "besta-de-mao": {"rot_b_deg": (90, 0, -90), "rot_order": "ZYX", "pivot": "grip_y", "grip_frac": 0.22, "scale_axis": "y", "max_tris": 4800, "tex_size": 512},
    "besta-de-repeticao": {"rot_b_deg": (90, 0, 180), "rot_order": "ZYX", "pivot": "grip_y", "grip_frac": 0.24, "scale_axis": "y", "max_tris": 5500, "tex_size": 512},
    "besta-orc": {"rot_b_deg": (90, 0, 180), "rot_order": "ZYX", "pivot": "grip_y", "grip_frac": 0.22, "scale_axis": "y", "max_tris": 6000, "tex_size": 512},
    # Shield (front +Z, top +Y, origin at rear handle)
    "escudo": {"rot_b_deg": (0, 0, 0), "pivot": "shield_rear", "grip_frac": 0.50, "scale_axis": "max_xy", "max_tris": 5200, "tex_size": 512},
    # Armors (centered torso, front +Z, top +Y)
    "armadura-de-couro": {"rot_b_deg": (0, 0, 0), "pivot": "center", "scale_axis": "max", "max_tris": 5500, "tex_size": 512},
    "cota-de-malha": {"rot_b_deg": (0, 0, 0), "pivot": "center", "scale_axis": "max", "max_tris": 5500, "tex_size": 512},
    "armadura-de-placas": {"rot_b_deg": (0, 0, 0), "pivot": "center", "scale_axis": "max", "max_tris": 6000, "tex_size": 512},
    # Magic (grimoires & scrolls)
    "grimorio": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.30, "scale_axis": "y", "max_tris": 4500, "tex_size": 512},
    "grimorio-azul": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.30, "scale_axis": "y", "max_tris": 4500, "tex_size": 512},
    "pergaminho": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.40, "scale_axis": "y", "max_tris": 3800, "tex_size": 512},
    "pergaminho-feitico": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.40, "scale_axis": "y", "max_tris": 4200, "tex_size": 512},
    "pergaminho-encantamento": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.40, "scale_axis": "y", "max_tris": 4200, "tex_size": 512},
    # Utility (torch with Cabo + Chama, dragon bile)
    "tocha": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.25, "scale_axis": "y", "max_tris": 4000, "tex_size": 512, "torch_flame": True},
    "bilis-de-dragao": {"rot_b_deg": (0, 0, 0), "pivot": "grip_y", "grip_frac": 0.42, "scale_axis": "y", "max_tris": 4200, "tex_size": 512},
    # Ammo (tail at origin, tip +Y)
    "flecha": {"rot_b_deg": (0, 0, 0), "pivot": "tail_y", "scale_axis": "y", "max_tris": 2800, "tex_size": 512},
    "virote": {"rot_b_deg": (0, 0, 0), "pivot": "tail_y", "scale_axis": "y", "max_tris": 2800, "tex_size": 512},
    # Supplies (centered, front +Z, top +Y)
    "agua": {"rot_b_deg": (0, 0, 0), "pivot": "center", "scale_axis": "max", "max_tris": 4000, "tex_size": 512},
    "macas": {"rot_b_deg": (0, 0, 0), "pivot": "center", "scale_axis": "max", "max_tris": 4200, "tex_size": 512},
    "carne-seca": {"rot_b_deg": (0, 0, 0), "pivot": "center", "scale_axis": "max", "max_tris": 4200, "tex_size": 512},
    "pao": {"rot_b_deg": (0, 0, 0), "pivot": "center", "scale_axis": "max", "max_tris": 3600, "tex_size": 512},
    "suprimentos": {"rot_b_deg": (0, 0, 0), "pivot": "center", "scale_axis": "max", "max_tris": 5200, "tex_size": 512},
}


def load_equipment_manifest(manifest_path: str = DEFAULT_MANIFEST_PATH) -> list[dict[str, Any]]:
    """Pure helper: load the 31 equipment entries from tools/image-generation/manifest.json."""
    with open(manifest_path, "r", encoding="utf-8") as f:
        doc = json.load(f)
    items = [a for a in doc.get("assets", []) if a.get("category") == "equipamentos"]
    if not items:
        raise ValueError(f"Nenhum equipamento encontrado em {manifest_path}")
    return items


def resolve_equipment_spec(item: dict[str, Any]) -> dict[str, Any]:
    """Pure helper: merge manifest metadata with canonical alignment/optimization rules."""
    item_id = str(item["id"])
    if item_id not in EQUIPMENT_SPECS:
        raise ValueError(f"Equipamento sem especificação canônica: {item_id}")
    spec = dict(EQUIPMENT_SPECS[item_id])
    spec["id"] = item_id
    spec["name"] = item.get("name", item_id)
    spec["subcategory"] = item.get("subcategory", "unknown")
    spec["target_length_m"] = float(item["target_length_m"])
    if spec["target_length_m"] <= 0:
        raise ValueError(f"target_length_m inválido para {item_id}: {spec['target_length_m']}")
    spec.setdefault("rot_order", "XYZ")
    spec.setdefault("grip_frac", 0.5)
    spec.setdefault("torch_flame", False)
    return spec


def compute_scale_factor(
    size_x: float, size_y_gltf: float, size_z_gltf: float, target_length_m: float, scale_axis: str
) -> float:
    """Pure helper: compute uniform scale factor in meters from glTF-axis dimensions."""
    if scale_axis == "y":
        denom = size_y_gltf
    elif scale_axis == "max_xy":
        denom = max(size_x, size_y_gltf)
    elif scale_axis == "max":
        denom = max(size_x, size_y_gltf, size_z_gltf)
    else:
        raise ValueError(f"scale_axis desconhecido: {scale_axis}")
    if denom <= 1e-6:
        raise ValueError(f"Dimensão degenerada ({denom}) para escala.")
    return float(target_length_m) / float(denom)


def select_small_island_faces(island_face_counts: list[int], min_ratio: float) -> list[int]:
    """Pure helper: return indices of disconnected islands smaller than min_ratio of total faces."""
    if min_ratio <= 0.0 or len(island_face_counts) <= 1:
        return []
    total = sum(island_face_counts)
    if total <= 0:
        return []
    largest_idx = max(range(len(island_face_counts)), key=lambda i: island_face_counts[i])
    return [
        i
        for i, count in enumerate(island_face_counts)
        if i != largest_idx and (count / total) < min_ratio
    ]


def compute_pivot_offset_blender(
    vertices_b: list[tuple[float, float, float]],
    pivot_mode: str,
    grip_frac: float = 0.25,
) -> tuple[float, float, float]:
    """Pure helper: compute translation in Blender Z-up space so the target pivot moves to (0,0,0).

    Blender Z == glTF +Y, Blender -Y == glTF +Z, Blender +X == glTF +X.
    """
    if not vertices_b:
        raise ValueError("Lista de vértices vazia.")
    xs = [v[0] for v in vertices_b]
    ys = [v[1] for v in vertices_b]
    zs = [v[2] for v in vertices_b]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5
    cz = (min_z + max_z) * 0.5
    span_z = max(1e-6, max_z - min_z)

    if pivot_mode == "center":
        return (-cx, -cy, -cz)

    if pivot_mode == "shield_rear":
        # Rear face in Blender is +Y (glTF -Z). Keep origin ~1cm inside rear handle so minZ_gltf <= 0.01.
        rear_y = max_y - min(0.01, (max_y - min_y) * 0.12)
        return (-cx, -rear_y, -cz)

    if pivot_mode == "tail_y":
        # Origin at tail (min_z in Blender == min_y in glTF), centered on tail shaft X/Y.
        band = span_z * 0.12
        slice_v = [v for v in vertices_b if v[2] <= min_z + band]
        if slice_v:
            tx = sum(v[0] for v in slice_v) / len(slice_v)
            ty = sum(v[1] for v in slice_v) / len(slice_v)
        else:
            tx, ty = cx, cy
        return (-tx, -ty, -min_z)

    if pivot_mode == "bow_riser":
        # Origin at wooden riser grip (middle Y, +X half where the wood sits; string stays on -X).
        target_z = min_z + span_z * grip_frac
        band = span_z * 0.06
        mid_x = (min_x + max_x) * 0.5
        riser_v = [v for v in vertices_b if abs(v[2] - target_z) <= band and v[0] >= mid_x]
        if riser_v:
            rx = sum(v[0] for v in riser_v) / len(riser_v)
            ry = sum(v[1] for v in riser_v) / len(riser_v)
        else:
            rx, ry = max_x - (max_x - min_x) * 0.12, cy
        return (-rx, -ry, -target_z)

    if pivot_mode == "grip_y":
        # Origin at handle center along Z (glTF Y), centering X/Y on the handle slice only.
        target_z = min_z + span_z * grip_frac
        band = span_z * 0.06
        grip_v = [v for v in vertices_b if abs(v[2] - target_z) <= band]
        if grip_v:
            gx = (min(v[0] for v in grip_v) + max(v[0] for v in grip_v)) * 0.5
            gy = (min(v[1] for v in grip_v) + max(v[1] for v in grip_v)) * 0.5
        else:
            gx, gy = cx, cy
        return (-gx, -gy, -target_z)

    raise ValueError(f"pivot_mode desconhecido: {pivot_mode}")


def smooth_luma_grid(luma: Any, passes: int = 1) -> Any:
    """Pure helper: 3x3 box-blur pass to suppress painterly noise before Sobel normal extraction."""
    import numpy as np  # type: ignore[import-not-found]

    out = np.asarray(luma, dtype=np.float32)
    for _ in range(max(0, int(passes))):
        out = (
            out
            + np.roll(out, 1, axis=0)
            + np.roll(out, -1, axis=0)
            + np.roll(out, 1, axis=1)
            + np.roll(out, -1, axis=1)
            + np.roll(np.roll(out, 1, axis=0), 1, axis=1)
            + np.roll(np.roll(out, 1, axis=0), -1, axis=1)
            + np.roll(np.roll(out, -1, axis=0), 1, axis=1)
            + np.roll(np.roll(out, -1, axis=0), -1, axis=1)
        ) / 9.0
    return out


def _extract_cli_args(argv: list[str]) -> list[str]:
    if "--" in argv:
        return argv[argv.index("--") + 1 :]
    return argv


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Normaliza e otimiza equipamentos 3D PBR crus no Blender 5.3 para WebGPU / 120 FPS."
    )
    parser.add_argument("--manifest", default=DEFAULT_MANIFEST_PATH, help="Caminho para manifest.json.")
    parser.add_argument("--raw-dir", default=DEFAULT_RAW_DIR, help="Diretório com *_raw.glb.")
    parser.add_argument("--out-dir", default=DEFAULT_OUT_DIR, help="Diretório de staging de saída.")
    parser.add_argument("--id", action="append", default=None, help="Processar apenas ID(s) específico(s).")
    parser.add_argument("--normal-strength", type=float, default=DEFAULT_NORMAL_STRENGTH)
    parser.add_argument("--normal-smooth", type=int, default=DEFAULT_NORMAL_SMOOTH)
    parser.add_argument("--draco-level", type=int, default=DEFAULT_DRACO_LEVEL)
    parser.add_argument("--webp-quality", type=int, default=DEFAULT_WEBP_QUALITY)
    parser.add_argument("--report", default=None, help="Caminho opcional para relatório JSON consolidado.")
    return parser


def _create_torch_flame(top_center_b: tuple[float, float, float], head_radius: float) -> Any:
    """Create a compact stylized emissive flame mesh named `Chama` at the torch tip."""
    import bmesh  # type: ignore[import-not-found]
    import bpy  # type: ignore[import-not-found]
    from mathutils import Matrix  # type: ignore[import-not-found]

    flame_h = max(0.11, head_radius * 2.6)
    flame_r = max(0.035, head_radius * 0.82)

    mesh = bpy.data.meshes.new("Chama")
    bm = bmesh.new()
    try:
        # Build teardrop flame profile with subtle organic twist
        rings = 7
        segs = 10
        ring_verts: list[list[Any]] = []
        for r_idx in range(rings):
            t = r_idx / float(rings - 1)  # 0 at base, 1 at tip
            z = t * flame_h
            # Teardrop radius curve: swells at t=0.28, tapers to sharp tip at t=1.0
            if t < 0.99:
                rad = flame_r * math.sin(math.pi * (t ** 0.72)) * (1.0 - 0.15 * t)
                rad = max(0.004, rad)
            else:
                rad = 0.001
            wobble_x = math.sin(t * math.pi * 1.5) * flame_r * 0.18
            wobble_y = math.cos(t * math.pi * 1.2) * flame_r * 0.10
            row: list[Any] = []
            for s in range(segs):
                ang = (2.0 * math.pi * s) / segs + t * 0.55
                lobe = 1.0 + 0.12 * math.sin(3.0 * ang + t * 4.0)
                vx = wobble_x + math.cos(ang) * rad * lobe
                vy = wobble_y + math.sin(ang) * rad * lobe
                row.append(bm.verts.new((vx, vy, z)))
            ring_verts.append(row)

        for r_idx in range(rings - 1):
            for s in range(segs):
                sn = (s + 1) % segs
                bm.faces.new(
                    (
                        ring_verts[r_idx][s],
                        ring_verts[r_idx][sn],
                        ring_verts[r_idx + 1][sn],
                        ring_verts[r_idx + 1][s],
                    )
                )
        # Cap bottom and top
        bm.faces.new(list(reversed(ring_verts[0])))
        bm.faces.new(ring_verts[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.transform(
            bm,
            matrix=Matrix.Translation((top_center_b[0], top_center_b[1], top_center_b[2] - flame_h * 0.12)),
            verts=bm.verts,
        )
        bm.to_mesh(mesh)
    finally:
        bm.free()

    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()

    obj = bpy.data.objects.new("Chama", mesh)
    bpy.context.scene.collection.objects.link(obj)

    mat = bpy.data.materials.new(name="Mat_ChamaEmissive")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = (1.0, 0.52, 0.08, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.25
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (1.0, 0.48, 0.06, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 2.5
    obj.data.materials.append(mat)
    return obj


def _process_single_equipment(
    spec: dict[str, Any],
    raw_path: str,
    out_path: str,
    normal_strength: float,
    normal_smooth: int,
    draco_level: int,
    webp_quality: int,
) -> dict[str, Any]:
    import bmesh  # type: ignore[import-not-found]
    import bpy  # type: ignore[import-not-found]
    import numpy as np  # type: ignore[import-not-found]
    from mathutils import Euler, Vector  # type: ignore[import-not-found]

    item_id = spec["id"]
    before_bytes = os.path.getsize(raw_path)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=raw_path)

    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError(f"{item_id}: nenhuma malha encontrada em {raw_path}")

    # Join multiple meshes into one clean object so canonical transform + naming is deterministic.
    bpy.ops.object.select_all(action="DESELECT")
    for o in mesh_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]
    if len(mesh_objs) > 1:
        bpy.ops.object.join()
    main_obj = bpy.context.view_layer.objects.active
    main_obj.parent = None

    # Remove empty/helper objects left by importer.
    for o in list(bpy.context.scene.objects):
        if o != main_obj:
            bpy.data.objects.remove(o, do_unlink=True)

    # Apply any existing transform from raw import so vertices are in world space.
    bpy.ops.object.select_all(action="DESELECT")
    main_obj.select_set(True)
    bpy.context.view_layer.objects.active = main_obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # 1) Canonical rotation in Blender Z-up space.
    rx, ry, rz = spec["rot_b_deg"]
    if abs(rx) > 1e-6 or abs(ry) > 1e-6 or abs(rz) > 1e-6:
        main_obj.rotation_mode = spec.get("rot_order", "XYZ")
        main_obj.rotation_euler = Euler(
            (math.radians(rx), math.radians(ry), math.radians(rz)),
            spec.get("rot_order", "XYZ"),
        )
        bpy.context.view_layer.update()
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    # 2) Clean mesh (bmesh remove doubles, drop tiny floating AI islands, recalc normals).
    bm = bmesh.new()
    removed_islands = 0
    try:
        bm.from_mesh(main_obj.data)
        before_tris = sum(max(1, len(f.verts) - 2) for f in bm.faces)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002)
        if len(bm.faces) > 0:
            bm.faces.ensure_lookup_table()
            visited: set[int] = set()
            islands: list[list[Any]] = []
            for face in bm.faces:
                if face.index in visited:
                    continue
                comp: list[Any] = []
                stack = [face]
                visited.add(face.index)
                while stack:
                    cur = stack.pop()
                    comp.append(cur)
                    for edge in cur.edges:
                        for adj in edge.link_faces:
                            if adj.index not in visited:
                                visited.add(adj.index)
                                stack.append(adj)
                islands.append(comp)
            drop_indices = select_small_island_faces([len(c) for c in islands], 0.002)
            if drop_indices:
                removed_islands = len(drop_indices)
                drop_faces = [f for idx in drop_indices for f in islands[idx]]
                bmesh.ops.delete(bm, geom=drop_faces, context="FACES")
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(main_obj.data)
        main_obj.data.update()
    finally:
        bm.free()

    # 3) Scale to real-world target_length_m.
    verts_b = [(v.co.x, v.co.y, v.co.z) for v in main_obj.data.vertices]
    size_x = max(v[0] for v in verts_b) - min(v[0] for v in verts_b)
    size_y_gltf = max(v[2] for v in verts_b) - min(v[2] for v in verts_b)  # Blender Z == glTF Y
    size_z_gltf = max(v[1] for v in verts_b) - min(v[1] for v in verts_b)  # Blender Y == glTF -Z

    # For torch, reserve ~15% of target_length_m for the added Chama node so total height matches target.
    effective_target_m = spec["target_length_m"] * (0.86 if spec["torch_flame"] else 1.0)
    scale_factor = compute_scale_factor(
        size_x, size_y_gltf, size_z_gltf, effective_target_m, spec["scale_axis"]
    )
    main_obj.scale = (scale_factor, scale_factor, scale_factor)
    bpy.context.view_layer.update()
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # 4) Pivot alignment in Blender Z-up space.
    verts_b = [(v.co.x, v.co.y, v.co.z) for v in main_obj.data.vertices]
    dx, dy, dz = compute_pivot_offset_blender(
        verts_b, spec["pivot"], grip_frac=float(spec.get("grip_frac", 0.5))
    )
    main_obj.location = Vector((dx, dy, dz))
    bpy.context.view_layer.update()
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    # 5) Decimate to WebGPU 120 FPS triangle budget.
    max_tris = int(spec["max_tris"])
    main_obj.data.calc_loop_triangles()
    cur_tris = len(main_obj.data.loop_triangles)
    if cur_tris > max_tris:
        ratio = max(0.03, min(1.0, float(max_tris) / float(cur_tris)))
        mod = main_obj.modifiers.new(name="WebDecimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    # Smooth shading.
    if len(main_obj.data.polygons) > 0:
        main_obj.data.polygons.foreach_set("use_smooth", [True] * len(main_obj.data.polygons))
        main_obj.data.update()

    # Name main node cleanly (mandatory `Cabo` for torch).
    main_obj.name = "Cabo" if spec["torch_flame"] else item_id
    main_obj.data.name = f"{main_obj.name}_Mesh"

    # Special case: `tocha.glb` adds separate `Chama` node with emissive material.
    if spec["torch_flame"]:
        verts_after = [(v.co.x, v.co.y, v.co.z) for v in main_obj.data.vertices]
        max_z = max(v[2] for v in verts_after)
        min_z = min(v[2] for v in verts_after)
        top_slice = [v for v in verts_after if v[2] >= max_z - (max_z - min_z) * 0.14]
        if top_slice:
            tx = (min(v[0] for v in top_slice) + max(v[0] for v in top_slice)) * 0.5
            ty = (min(v[1] for v in top_slice) + max(v[1] for v in top_slice)) * 0.5
            head_r = max(
                (max(v[0] for v in top_slice) - min(v[0] for v in top_slice)) * 0.5,
                (max(v[1] for v in top_slice) - min(v[1] for v in top_slice)) * 0.5,
            )
        else:
            tx, ty, head_r = 0.0, 0.0, 0.04
        _create_torch_flame((tx, ty, max_z), head_r)

    # 6) Resize embedded textures to budget and generate Sobel normal map (0.55).
    def _resize_all_images(limit_px: int) -> None:
        for img in bpy.data.images:
            if img.name in ("Render Result", "Viewer Node"):
                continue
            w, h = img.size[0], img.size[1]
            if w > limit_px or h > limit_px:
                sc = float(limit_px) / float(max(w, h))
                img.scale(max(1, int(round(w * sc))), max(1, int(round(h * sc))))
                try:
                    img.pack()
                except RuntimeError:
                    pass

    tex_limit = int(spec["tex_size"])
    _resize_all_images(tex_limit)

    def _find_base_color_image(sock: Any, hops: int = 2) -> Any:
        if sock is None or not sock.is_linked or hops < 0:
            return None
        from_node = sock.links[0].from_node
        if from_node.type == "TEX_IMAGE" and from_node.image is not None:
            return from_node.image
        if from_node.type in ("MIX", "MIX_RGB", "HUE_SAT", "BRIGHTCONTRAST"):
            for inp in from_node.inputs:
                if inp.is_linked and inp.type == "RGBA":
                    found = _find_base_color_image(inp, hops - 1)
                    if found is not None:
                        return found
        return None

    generated_normals = 0
    if normal_strength > 0.0:
        for mat in bpy.data.materials:
            if not (mat.use_nodes and mat.node_tree):
                continue
            nodes = mat.node_tree.nodes
            links = mat.node_tree.links
            bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf is None:
                continue
            normal_input = bsdf.inputs.get("Normal")
            base_input = bsdf.inputs.get("Base Color")
            if normal_input is None or base_input is None or normal_input.is_linked:
                continue
            src_img = _find_base_color_image(base_input)
            if src_img is None or src_img.name in ("Render Result", "Viewer Node"):
                continue
            w, h = int(src_img.size[0]), int(src_img.size[1])
            if w <= 1 or h <= 1:
                continue

            px = np.array(src_img.pixels[:], dtype=np.float32).reshape((h, w, 4))
            rgb = px[..., :3]
            luma = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
            if normal_smooth > 0:
                luma = smooth_luma_grid(luma, passes=normal_smooth)

            gx = (np.roll(luma, -1, axis=1) - np.roll(luma, 1, axis=1)) * 2.5
            gy = (np.roll(luma, -1, axis=0) - np.roll(luma, 1, axis=0)) * 2.5
            nx = -gx * 2.2
            ny = -gy * 2.2
            nz = np.ones_like(luma)
            length = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6

            norm_rgba = np.ones((h, w, 4), dtype=np.float32)
            norm_rgba[..., 0] = np.clip((nx / length) * 0.5 + 0.5, 0.0, 1.0)
            norm_rgba[..., 1] = np.clip((ny / length) * 0.5 + 0.5, 0.0, 1.0)
            norm_rgba[..., 2] = np.clip((nz / length) * 0.5 + 0.5, 0.0, 1.0)

            nrm_img = bpy.data.images.new(f"_SobelNorm_{generated_normals}", width=w, height=h, alpha=False)
            nrm_img.colorspace_settings.name = "Non-Color"
            nrm_img.pixels.foreach_set(norm_rgba.ravel())
            nrm_img.pack()

            tex_node = nodes.new(type="ShaderNodeTexImage")
            tex_node.name = f"_SobelNormTex_{generated_normals}"
            tex_node.image = nrm_img
            nrm_node = nodes.new(type="ShaderNodeNormalMap")
            nrm_node.name = f"_SobelNormMap_{generated_normals}"
            nrm_node.inputs["Strength"].default_value = float(normal_strength)

            links.new(tex_node.outputs["Color"], nrm_node.inputs["Color"])
            links.new(nrm_node.outputs["Normal"], normal_input)
            generated_normals += 1

    # 7) Export GLB with Draco level 6 + WebP, with adaptive size guard (< 300 KB).
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    used_quality = int(webp_quality)
    used_tex_limit = tex_limit

    for attempt_q, attempt_tex in [
        (webp_quality, tex_limit),
        (72, tex_limit),
        (65, min(tex_limit, 384)),
    ]:
        if attempt_tex < used_tex_limit:
            _resize_all_images(attempt_tex)
            used_tex_limit = attempt_tex
        used_quality = attempt_q
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=int(draco_level),
            export_image_format="WEBP",
            export_image_quality=int(attempt_q),
        )
        if os.path.getsize(out_path) <= IDEAL_MAX_GLB_BYTES:
            break

    after_bytes = os.path.getsize(out_path)

    # Compute final glTF bounds (+X, +Y=Blender Z, +Z=-Blender Y).
    all_meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    after_tris = 0
    g_min = [float("inf"), float("inf"), float("inf")]
    g_max = [float("-inf"), float("-inf"), float("-inf")]
    for obj in all_meshes:
        obj.data.calc_loop_triangles()
        after_tris += len(obj.data.loop_triangles)
        for v in obj.data.vertices:
            wco = obj.matrix_world @ v.co
            gx, gy, gz = wco.x, wco.z, -wco.y
            g_min[0] = min(g_min[0], gx)
            g_min[1] = min(g_min[1], gy)
            g_min[2] = min(g_min[2], gz)
            g_max[0] = max(g_max[0], gx)
            g_max[1] = max(g_max[1], gy)
            g_max[2] = max(g_max[2], gz)

    return {
        "id": item_id,
        "name": spec["name"],
        "subcategory": spec["subcategory"],
        "target_length_m": spec["target_length_m"],
        "before_tris": before_tris,
        "after_tris": after_tris,
        "before_kb": round(before_bytes / 1024.0, 1),
        "after_kb": round(after_bytes / 1024.0, 1),
        "after_bytes": after_bytes,
        "under_300kb": after_bytes < MAX_GLB_BYTES,
        "removed_islands": removed_islands,
        "generated_normals": generated_normals,
        "webp_quality": used_quality,
        "tex_limit": used_tex_limit,
        "nodes": [o.name for o in all_meshes],
        "bounds_gltf": {
            "min": [round(x, 4) for x in g_min],
            "max": [round(x, 4) for x in g_max],
            "size": [round(g_max[i] - g_min[i], 4) for i in range(3)],
        },
    }


def _run_in_blender(args: argparse.Namespace) -> int:
    manifest_items = load_equipment_manifest(args.manifest)
    selected_ids = set(args.id) if args.id else None
    os.makedirs(args.out_dir, exist_ok=True)

    results: list[dict[str, Any]] = []
    for item in manifest_items:
        item_id = item["id"]
        if selected_ids and item_id not in selected_ids:
            continue
        spec = resolve_equipment_spec(item)
        raw_path = os.path.join(args.raw_dir, f"{item_id}_raw.glb")
        if not os.path.isfile(raw_path):
            print(f"ERRO: arquivo cru ausente: {raw_path}", file=sys.stderr)
            return 2
        out_path = os.path.join(args.out_dir, f"{item_id}.glb")
        res = _process_single_equipment(
            spec=spec,
            raw_path=raw_path,
            out_path=out_path,
            normal_strength=float(args.normal_strength),
            normal_smooth=int(args.normal_smooth),
            draco_level=int(args.draco_level),
            webp_quality=int(args.webp_quality),
        )
        results.append(res)
        sz = res["bounds_gltf"]["size"]
        print(
            f"[OK] {item_id:24s} | {res['after_kb']:6.1f} KB | tris={res['after_tris']:5d} | "
            f"size=({sz[0]:.3f}, {sz[1]:.3f}, {sz[2]:.3f})m | nodes={res['nodes']}",
            flush=True,
        )

    summary = {
        "count": len(results),
        "all_under_300kb": all(r["under_300kb"] for r in results),
        "max_kb": max((r["after_kb"] for r in results), default=0.0),
        "avg_kb": round(sum(r["after_kb"] for r in results) / max(1, len(results)), 1),
        "items": results,
    }
    report_path = args.report or os.path.join(args.out_dir, "normalization_report.json")
    os.makedirs(os.path.dirname(os.path.abspath(report_path)), exist_ok=True)
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2, ensure_ascii=False)
    print(
        f"NORMALIZE_SUMMARY: count={summary['count']} all_under_300kb={summary['all_under_300kb']} "
        f"avg_kb={summary['avg_kb']} max_kb={summary['max_kb']} report={report_path}",
        flush=True,
    )
    return 0 if summary["all_under_300kb"] else 1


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
        return subprocess.run(cmd, check=False).returncode

    parser = build_parser()
    args = parser.parse_args(raw_argv)
    return _run_in_blender(args)


if __name__ == "__main__":
    sys.exit(main())
