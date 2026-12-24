#!/usr/bin/env python3
"""Canonical Anatomical Head & Hands Swap for AI-Generated Zombicide Heroes (Blender 5.3) — v4.

Combines the stylized body/outfit/hair/armor of a Hunyuan3D-2.1 hero with:
  - Clean anatomical face (forehead, eyelids, nose, cheeks, lips, chin) with unified
    512x512 painted skin + soft lips + natural sculpted eyebrows (bilaterally centered on
    the Head bone, zero stray temple strips, linear-accurate skin color).
  - Real 3D eyeballs (shaded sclera with upper-lid shadow + radial iris texture + limbal ring
    + catchlight — eliminates wide-eyed/staring look).
  - Clean 15-bone rigged anatomical 5-finger hands (excluding donor wrist cuffs/rings),
    joined to the AI forearm via localized `bmesh.ops.bisect_plane` (razor-flat cut, zero
    sawtooth jagging), smooth forearm-to-wrist tapering, and a slim internal wrist collar.
  - Automatic body triangle budget balancing so final GLB stays <= 30,000 tris (WebGPU 120 FPS).
  - ZERO global `bmesh.ops.recalc_face_normals` on non-manifold AI bodies (prevents FrontSide holes).
"""

from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
from collections import defaultdict
from typing import Any

BLENDER_BIN = "/Applications/Blender.app/Contents/MacOS/Blender"


def _extract_cli_args(argv: list[str]) -> list[str]:
    if "--" in argv:
        return argv[argv.index("--") + 1 :]
    return argv


def _parse_vec3(raw: str) -> tuple[float, float, float]:
    parts = [float(p.strip()) for p in raw.split(",")]
    if len(parts) != 3:
        raise ValueError(f"Esperado 3 valores separados por vírgula, recebido: {raw}")
    return (parts[0], parts[1], parts[2])


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Enxerta rosto anatômico (com olhos 3D) e mãos anatômicas de 15 ossos em herói gerado por IA."
    )
    p.add_argument("--body-input", required=True, help="GLB rigado do corpo gerado por IA.")
    p.add_argument("--donor-glb", required=True, help="GLB canônico doador (ex.: previews/pipeline/backup_legacy_glbs/herois/ann.glb).")
    p.add_argument("--output", required=True, help="GLB final de saída.")
    p.add_argument("--report", default=None, help="Caminho opcional para relatório JSON.")
    p.add_argument("--no-swap-face", action="store_true", help="Desativa substituição facial.")
    p.add_argument("--no-swap-hands", action="store_true", help="Desativa substituição de mãos.")
    p.add_argument("--hand-style", choices=["bare", "gauntlet"], default="bare", help="Estilo de material das mãos enxertadas.")
    p.add_argument("--skin-rgb", default=None, help="Cor RGB sRGB opcional da pele (ex.: 0.78,0.58,0.47). Auto-amostrada se omitida.")
    p.add_argument("--iris-rgb", default="0.26,0.16,0.09", help="Cor RGB sRGB da íris dos olhos 3D.")
    p.add_argument("--lip-rgb", default=None, help="Cor RGB sRGB opcional dos lábios.")
    p.add_argument("--brow-rgb", default="0.18,0.11,0.07", help="Cor RGB sRGB das sobrancelhas.")
    p.add_argument("--face-scale", default="1.10,1.02,1.02", help="Escala (sx,sy,sz) aplicada ao rosto anatômico.")
    p.add_argument("--face-offset", default="0.0,0.0,0.0", help="Deslocamento fino (dx,dy,dz) em metros do rosto anatômico.")
    p.add_argument("--hand-scale", type=float, default=0.96, help="Escala uniforme aplicada às mãos anatômicas.")
    p.add_argument("--wrist-overlap", type=float, default=0.018, help="Sobreposição em metros para encaixar o punho da mão dentro da manga/braçadeira.")
    p.add_argument("--target-max-tris", type=int, default=28500, help="Orçamento total de triângulos (corpo + rosto + mãos).")
    p.add_argument("--max-metallic", type=float, default=0.48, help="Teto de metallic no PBR.")
    p.add_argument("--draco-level", type=int, default=6)
    p.add_argument("--no-draco", action="store_true")
    return p


def _srgb_to_linear_ch(c: float) -> float:
    c = max(0.0, min(1.0, float(c)))
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _linear_to_srgb_ch(c: float) -> float:
    c = max(0.0, min(1.0, float(c)))
    return 12.92 * c if c <= 0.0031308 else 1.055 * (c ** (1.0 / 2.4)) - 0.055


def _srgb_to_linear_rgb(rgb: tuple[float, float, float]) -> tuple[float, float, float]:
    return tuple(_srgb_to_linear_ch(c) for c in rgb)  # type: ignore[return-value]


def _sample_ai_skin_srgb(body_obj: Any) -> tuple[float, float, float]:
    """Sample clean warm skin sRGB from AI body face/neck/forearms."""
    import numpy as np  # type: ignore[import-not-found]

    mat = body_obj.data.materials[0] if body_obj.data.materials else None
    albedo_img = None
    if mat and mat.node_tree:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf and bsdf.inputs.get("Base Color") and bsdf.inputs["Base Color"].is_linked:
            src = bsdf.inputs["Base Color"].links[0].from_node
            if src.type == "TEX_IMAGE" and src.image:
                albedo_img = src.image
    if albedo_img is None or albedo_img.size[0] <= 1:
        return (0.78, 0.58, 0.47)

    w, h = albedo_img.size[0], albedo_img.size[1]
    px = np.empty(w * h * 4, dtype=np.float32)
    albedo_img.pixels.foreach_get(px)
    px = px.reshape((h, w, 4))

    me = body_obj.data
    uv_layer = me.uv_layers.active.data if me.uv_layers else None
    if uv_layer is None:
        return (0.78, 0.58, 0.47)

    mw = body_obj.matrix_world
    zs = [(mw @ v.co).z for v in me.vertices]
    zmin, zmax = min(zs), max(zs)
    th = max(1e-4, zmax - zmin)

    samples = []
    for poly in me.polygons:
        for li in poly.loop_indices:
            wco = mw @ me.vertices[me.loops[li].vertex_index].co
            zn = (wco.z - zmin) / th
            if zn >= 0.82 and wco.y < -0.02 and abs(wco.x) < 0.10:
                u, v = uv_layer[li].uv
                ix = max(0, min(w - 1, int(round(u * (w - 1)))))
                iy = max(0, min(h - 1, int(round(v * (h - 1)))))
                r, g, b = float(px[iy, ix, 0]), float(px[iy, ix, 1]), float(px[iy, ix, 2])
                luma = 0.299 * r + 0.587 * g + 0.114 * b
                if 0.35 <= luma <= 0.86 and r > b + 0.04 and r >= g - 0.01:
                    samples.append((r, g, b))

    if len(samples) < 20:
        return (0.78, 0.58, 0.47)

    arr = np.array(samples, dtype=np.float32)
    p65 = np.percentile(arr, 65, axis=0)
    return (
        float(np.clip(p65[0], 0.66, 0.84)),
        float(np.clip(p65[1], 0.48, 0.68)),
        float(np.clip(p65[2], 0.38, 0.58)),
    )


def _make_pbr_mat(
    name: str,
    rgba_srgb: tuple[float, float, float, float],
    roughness: float,
    metallic: float = 0.0,
) -> Any:
    import bpy  # type: ignore[import-not-found]

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        lin = _srgb_to_linear_rgb(rgba_srgb[:3])
        bsdf.inputs["Base Color"].default_value = (lin[0], lin[1], lin[2], rgba_srgb[3])
        bsdf.inputs["Roughness"].default_value = float(roughness)
        bsdf.inputs["Metallic"].default_value = float(metallic)
    return mat


def _make_sclera_material(name: str) -> Any:
    """Create a realistic off-white sclera with soft upper-eyelid cast shadow (eliminates wide-eyed stare)."""
    import bpy  # type: ignore[import-not-found]
    import numpy as np  # type: ignore[import-not-found]

    size = 64
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    u = xx / (size - 1)
    v = yy / (size - 1)

    lid_shadow = np.clip((v - 0.46) / 0.54, 0.0, 1.0) ** 1.15 * 0.50
    corner_ao = np.clip((np.abs(u - 0.5) - 0.22) / 0.28, 0.0, 1.0) * 0.22
    shade = np.clip(1.0 - lid_shadow - corner_ao, 0.36, 1.0)

    out = np.ones((size, size, 4), dtype=np.float32)
    out[..., 0] = 0.90 * shade
    out[..., 1] = 0.87 * shade
    out[..., 2] = 0.84 * shade

    img = bpy.data.images.new(f"_{name}_Tex", width=size, height=size, alpha=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(out.ravel())
    img.pack()

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    bsdf.inputs["Roughness"].default_value = 0.10
    bsdf.inputs["Metallic"].default_value = 0.0
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])
    return mat


def _make_iris_material(name: str, iris_srgb: tuple[float, float, float]) -> Any:
    """Create a realistic radial iris + dark limbal ring + pupil + upper-lid shadow + catchlight."""
    import bpy  # type: ignore[import-not-found]
    import numpy as np  # type: ignore[import-not-found]

    size = 128
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    nx = (xx / (size - 1) - 0.5) * 2.0
    ny = (yy / (size - 1) - 0.5) * 2.0
    r = np.sqrt(nx * nx + ny * ny)
    ang = np.arctan2(ny, nx)
    fibers = 0.09 * np.sin(ang * 22.0) + 0.05 * np.cos(ang * 38.0 + r * 6.0)
    upper_lid_ao = np.clip((ny - 0.18) / 0.82, 0.0, 1.0) * 0.42

    ir = np.array(iris_srgb, dtype=np.float32)
    out = np.ones((size, size, 4), dtype=np.float32)

    for c in range(3):
        col = np.full_like(r, ir[c])
        inner = np.exp(-((r - 0.48) / 0.14) ** 2) * 0.15
        col = np.clip(col * (1.0 + fibers) + inner * ir[c], 0.0, 1.0)
        limbal = np.clip((r - 0.72) / 0.25, 0.0, 1.0)
        col = col * (1.0 - 0.78 * limbal)
        col = col * (1.0 - upper_lid_ao)
        pupil = np.clip((0.38 - r) / 0.05, 0.0, 1.0)
        col = col * (1.0 - pupil) + 0.025 * pupil
        hl = np.exp(-(((nx + 0.25) ** 2 + (ny - 0.22) ** 2) / 0.013))
        col = np.clip(col + hl * 0.86, 0.0, 1.0)
        out[..., c] = col

    img = bpy.data.images.new(f"_{name}_Tex", width=size, height=size, alpha=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(out.ravel())
    img.pack()

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    bsdf.inputs["Roughness"].default_value = 0.08
    bsdf.inputs["Metallic"].default_value = 0.0
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])
    return mat


def _make_unified_face_material(
    name: str,
    skin_srgb: tuple[float, float, float],
    lip_srgb: tuple[float, float, float],
    brow_srgb: tuple[float, float, float],
    eye_uv_y: float,
    lip_uv_y: float,
    brow_uv_y: float,
) -> Any:
    """Create a 512x512 sRGB face texture with warm painterly cheeks, natural lips, lashes, and brows."""
    import bpy  # type: ignore[import-not-found]
    import numpy as np  # type: ignore[import-not-found]

    size = 512
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    u = xx / (size - 1)  # 0=right, 0.5=center, 1=left
    v = yy / (size - 1)  # 0=bottom(chin), 1=top(forehead)

    base = np.array(skin_srgb, dtype=np.float32)
    lip = np.array(lip_srgb, dtype=np.float32)
    brow = np.array(brow_srgb, dtype=np.float32)

    img_arr = np.ones((size, size, 4), dtype=np.float32)
    img_arr[..., 0] = base[0]
    img_arr[..., 1] = base[1]
    img_arr[..., 2] = base[2]

    # 1. Painterly warm rosy cheeks, nose tip & subtle forehead warmth
    cheek_l = np.exp(-(((u - 0.28) / 0.14) ** 2 + ((v - (eye_uv_y - 0.13)) / 0.095) ** 2))
    cheek_r = np.exp(-(((u - 0.72) / 0.14) ** 2 + ((v - (eye_uv_y - 0.13)) / 0.095) ** 2))
    nose_tip = np.exp(-(((u - 0.50) / 0.055) ** 2 + ((v - (lip_uv_y + 0.115)) / 0.045) ** 2)) * 0.35
    blush = np.clip(cheek_l + cheek_r + nose_tip, 0.0, 1.0) * 0.22
    blush_col = np.array([min(1.0, base[0] * 1.04), base[1] * 0.80, base[2] * 0.74], dtype=np.float32)
    for c in range(3):
        img_arr[..., c] = img_arr[..., c] * (1.0 - blush) + blush_col[c] * blush

    # 2. Painterly sculptural shading: temples/jawline AO, eye-socket depth, nose sides & under-nose
    edge_ao = np.clip(((u - 0.50) / 0.45) ** 2, 0.0, 1.0) * 0.26
    top_ao = np.clip((v - 0.80) / 0.20, 0.0, 1.0) * 0.20
    chin_ao = np.clip((0.15 - v) / 0.15, 0.0, 1.0) * 0.18
    under_nose = np.exp(-(((u - 0.50) / 0.058) ** 2 + ((v - (lip_uv_y + 0.088)) / 0.025) ** 2)) * 0.22
    nose_side_l = np.exp(-(((u - 0.432) / 0.026) ** 2 + ((v - (eye_uv_y - 0.07)) / 0.078) ** 2)) * 0.15
    nose_side_r = np.exp(-(((u - 0.568) / 0.026) ** 2 + ((v - (eye_uv_y - 0.07)) / 0.078) ** 2)) * 0.15
    total_ao = np.clip(edge_ao + top_ao + chin_ao + under_nose + nose_side_l + nose_side_r, 0.0, 0.48)
    for c in range(3):
        img_arr[..., c] = np.clip(img_arr[..., c] * (1.0 - total_ao), 0.0, 1.0)

    # 3. Crisp natural upper-eyelash / eyelid crease & warm eye-socket shadow
    for eu in (0.355, 0.645):
        lash = np.exp(-(((u - eu) / 0.076) ** 2 + ((v - (eye_uv_y + 0.017)) / 0.014) ** 2)) * 0.58
        lid_ao = np.exp(-(((u - eu) / 0.095) ** 2 + ((v - (eye_uv_y + 0.044)) / 0.028) ** 2)) * 0.24
        under_eye = np.exp(-(((u - eu) / 0.075) ** 2 + ((v - (eye_uv_y - 0.036)) / 0.018) ** 2)) * 0.12
        for c in range(3):
            img_arr[..., c] = np.clip(img_arr[..., c] * (1.0 - lid_ao - under_eye) * (1.0 - lash) + brow[c] * lash * 0.35, 0.0, 1.0)

    # 4. Soft, natural, feathered lips with warm rose tone & mouth crease
    du_lip = (u - 0.50) / 0.125
    cupid = 0.008 * np.exp(-((u - 0.50) / 0.03) ** 2)
    dv_lip = (v - (lip_uv_y - cupid)) / 0.040
    lip_mask = np.clip(1.0 - (du_lip ** 2 + dv_lip ** 2), 0.0, 1.0) ** 0.60
    mouth_line = np.exp(-((du_lip / 0.90) ** 4 + ((v - lip_uv_y) / 0.0065) ** 2)) * 0.46
    for c in range(3):
        img_arr[..., c] = img_arr[..., c] * (1.0 - lip_mask * 0.82) + lip[c] * (lip_mask * 0.82)
        img_arr[..., c] *= 1.0 - mouth_line

    # 5. Clean arched eyebrows painted smoothly on brow ridge
    for sign in (-1.0, 1.0):
        bu0 = 0.50 + sign * 0.155
        du = (u - bu0) * sign
        arch_v = brow_uv_y + 0.015 * np.exp(-((du - 0.025) / 0.075) ** 2) - 0.016 * np.clip(du - 0.04, 0.0, 0.15)
        thickness = 0.0145 * (1.0 - 0.45 * np.clip((du + 0.08) / 0.20, 0.0, 1.0))
        bw_x = np.clip(1.0 - ((du / 0.098) ** 4), 0.0, 1.0)
        bw_y = np.exp(-(((v - arch_v) / np.maximum(0.004, thickness)) ** 2))
        brow_m = np.clip(bw_x * bw_y, 0.0, 1.0) * 0.92
        for c in range(3):
            img_arr[..., c] = img_arr[..., c] * (1.0 - brow_m) + brow[c] * brow_m

    img = bpy.data.images.new(f"_{name}_Tex", width=size, height=size, alpha=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(img_arr.ravel())
    img.pack()

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    bsdf.inputs["Roughness"].default_value = 0.66
    bsdf.inputs["Metallic"].default_value = 0.0
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])
    return mat


def _assign_planar_front_uv(mesh_obj: Any, x0: float, x1: float, z0: float, z1: float) -> None:
    me = mesh_obj.data
    uv_layer = me.uv_layers.active.data if me.uv_layers else me.uv_layers.new(name="UVMap").data
    dx = max(1e-5, x1 - x0)
    dz = max(1e-5, z1 - z0)
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            u = max(0.0, min(1.0, (co.x - x0) / dx))
            v = max(0.0, min(1.0, (co.z - z0) / dz))
            uv_layer[li].uv = (u, v)


def _assign_bilateral_eye_uv(mesh_obj: Any, scale: float = 2.02) -> None:
    from mathutils import Vector  # type: ignore[import-not-found]

    me = mesh_obj.data
    uv_layer = me.uv_layers.active.data if me.uv_layers else me.uv_layers.new(name="UVMap").data
    for sign in (-1.0, 1.0):
        verts_s = [v.co for v in me.vertices if (v.co.x * sign) >= 0.0]
        if not verts_s:
            continue
        xs = [v.x for v in verts_s]
        zs = [v.z for v in verts_s]
        cx = (min(xs) + max(xs)) * 0.5
        cz = (min(zs) + max(zs)) * 0.5
        rad = max(1e-4, max(max(xs) - min(xs), max(zs) - min(zs)) * 0.5)
        for poly in me.polygons:
            pc = sum((me.vertices[vi].co for vi in poly.vertices), Vector()) / len(poly.vertices)
            if (pc.x * sign) >= 0.0:
                for li in poly.loop_indices:
                    vco = me.vertices[me.loops[li].vertex_index].co
                    u = 0.5 + (vco.x - cx) / (rad * scale)
                    v = 0.5 + (vco.z - cz) / (rad * scale)
                    uv_layer[li].uv = (max(0.0, min(1.0, u)), max(0.0, min(1.0, v)))


def _extract_donor_face_parts(donor_mesh: Any) -> dict[str, Any]:
    """Extract unified clean front-face (face+lip merged) + 3D eyeballs + irises."""
    import bmesh  # type: ignore[import-not-found]
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]

    me = donor_mesh.data
    mw = donor_mesh.matrix_world

    eye_pts = [
        mw @ me.vertices[vi].co
        for p in me.polygons
        if me.materials[p.material_index].name.startswith(("eye", "iris"))
        for vi in p.vertices
    ]
    lip_pts = [
        mw @ me.vertices[vi].co
        for p in me.polygons
        if me.materials[p.material_index].name.startswith("lip")
        for vi in p.vertices
    ]
    if not eye_pts or not lip_pts:
        raise RuntimeError("Modelo doador não contém materiais de olho/lábio (eye/iris/lip).")

    eye_z = sum(v.z for v in eye_pts) / len(eye_pts)
    lip_z = sum(v.z for v in lip_pts) / len(lip_pts)
    eye_y = min(v.y for v in eye_pts)

    z_min_face = lip_z - 0.068
    z_max_face = eye_z + 0.095
    x_max_face = 0.078
    y_max_face = eye_y + 0.090

    def copy_polys(name: str, predicate) -> Any:
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.verts.ensure_lookup_table()
        bm.faces.ensure_lookup_table()
        for v in bm.verts:
            v.co = mw @ v.co
        drop = []
        for f in bm.faces:
            mname = me.materials[f.material_index].name if f.material_index < len(me.materials) else ""
            fc = f.calc_center_median()
            if not predicate(f, mname, fc):
                drop.append(f)
        if drop:
            bmesh.ops.delete(bm, geom=drop, context="FACES")
        loose_v = [v for v in bm.verts if not v.link_faces]
        if loose_v:
            bmesh.ops.delete(bm, geom=loose_v, context="VERTS")
        new_me = bpy.data.meshes.new(f"{name}_Mesh")
        bm.to_mesh(new_me)
        bm.free()
        if len(new_me.polygons) > 0:
            new_me.polygons.foreach_set("use_smooth", [True] * len(new_me.polygons))
            new_me.update()
        obj = bpy.data.objects.new(name, new_me)
        bpy.context.scene.collection.objects.link(obj)
        return obj

    def is_unified_face(f, mname, fc):
        if mname.startswith("lip"):
            return True
        if mname.startswith("face"):
            return (
                z_min_face <= fc.z <= z_max_face
                and abs(fc.x) <= x_max_face
                and fc.y <= y_max_face
            )
        return False

    return {
        "face": copy_polys("Canon_Face", is_unified_face),
        "eye": copy_polys("Canon_Eyes", lambda f, m, fc: m.startswith("eye")),
        "iris": copy_polys("Canon_Irises", lambda f, m, fc: m.startswith("iris")),
        "donor_eye_center": Vector((0.0, eye_y, eye_z)),
        "donor_eye_z": eye_z,
        "donor_lip_z": lip_z,
        "donor_face_bounds": (x_max_face, z_min_face, z_max_face),
    }


def _extract_donor_hand(donor_mesh: Any, side: str) -> Any:
    """Extract ONLY the clean 5-finger hand + smooth wrist (strictly excluding chunky donor cuffs/bracelets!)."""
    import bpy  # type: ignore[import-not-found]

    me = donor_mesh.data
    mw = donor_mesh.matrix_world
    hand_vgs = {vg.index: vg.name for vg in donor_mesh.vertex_groups if vg.name.startswith(f"{side}Hand")}
    arm_vg = {vg.index: vg.name for vg in donor_mesh.vertex_groups if vg.name == f"{side}LowerArm"}
    keep_vgs = {**hand_vgs, **arm_vg}

    mat_counts: dict[int, int] = defaultdict(int)
    for p in me.polygons:
        hw_avg = sum(
            sum(g.weight for g in me.vertices[vi].groups if g.group in hand_vgs)
            for vi in p.vertices
        ) / max(1, len(p.vertices))
        if hw_avg >= 0.75:
            mat_counts[p.material_index] += 1
    primary_hand_mat = max(mat_counts, key=mat_counts.get) if mat_counts else None

    hand_polys = []
    for p in me.polygons:
        if primary_hand_mat is not None and p.material_index != primary_hand_mat:
            continue
        hw_min = min(
            sum(g.weight for g in me.vertices[vi].groups if g.group in hand_vgs)
            for vi in p.vertices
        )
        if hw_min >= 0.45:
            hand_polys.append(p)

    old_to_new: dict[int, int] = {}
    new_verts = []
    new_faces = []
    for p in hand_polys:
        f_idxs = []
        for vi in p.vertices:
            if vi not in old_to_new:
                old_to_new[vi] = len(new_verts)
                new_verts.append(mw @ me.vertices[vi].co)
            f_idxs.append(old_to_new[vi])
        new_faces.append(tuple(f_idxs))

    new_me = bpy.data.meshes.new(f"Canon_{side}Hand_Mesh")
    new_me.from_pydata([tuple(v) for v in new_verts], [], new_faces)
    new_me.polygons.foreach_set("use_smooth", [True] * len(new_me.polygons))
    new_me.update()

    obj = bpy.data.objects.new(f"Canon_{side}Hand", new_me)
    bpy.context.scene.collection.objects.link(obj)

    vg_map = {}
    for orig_vi, new_vi in old_to_new.items():
        v = me.vertices[orig_vi]
        ws = [(keep_vgs[g.group], float(g.weight)) for g in v.groups if g.group in keep_vgs and g.weight > 1e-4]
        if not ws:
            ws = [(f"{side}Hand", 1.0)]
        tot = sum(w for _, w in ws)
        for bname, w in ws:
            if bname not in vg_map:
                vg_map[bname] = obj.vertex_groups.new(name=bname)
            vg_map[bname].add([new_vi], w / tot, "REPLACE")

    return obj


def _decimate_obj(obj: Any, ratio: float) -> None:
    import bpy  # type: ignore[import-not-found]

    if ratio >= 0.98:
        return
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new(name="BudgetDecimate", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = max(0.25, min(0.98, float(ratio)))
    mod.use_collapse_triangulate = True
    if len(obj.data.uv_layers) > 0:
        mod.delimit = {"UV"}
    bpy.ops.object.modifier_apply(modifier=mod.name)


def _smooth_skirt_weights_safely(mesh_obj: Any) -> dict[str, int]:
    me = mesh_obj.data
    mw = mesh_obj.matrix_world
    vg_by_name = {vg.name: vg.index for vg in mesh_obj.vertex_groups}
    name_by_vg = {vg.index: vg.name for vg in mesh_obj.vertex_groups}

    arm_bones = {n for n in vg_by_name if any(k in n for k in ("UpperArm", "LowerArm", "Hand", "Shoulder"))}
    left_leg = {n for n in vg_by_name if n.startswith("Left") and any(k in n for k in ("Leg", "Foot", "Toe"))}
    right_leg = {n for n in vg_by_name if n.startswith("Right") and any(k in n for k in ("Leg", "Foot", "Toe"))}

    zs = [(mw @ v.co).z for v in me.vertices]
    zmin, zmax = min(zs), max(zs)
    th = max(1e-4, zmax - zmin)

    w_all = []
    wco_all = []
    for v in me.vertices:
        wco_all.append(mw @ v.co)
        w_all.append({name_by_vg[g.group]: float(g.weight) for g in v.groups if g.group in name_by_vg and g.weight > 1e-5})

    cleaned_arm = 0
    skirt_verts = set()
    for vi, wco in enumerate(wco_all):
        zn = (wco.z - zmin) / th
        if zn < 0.50 and abs(wco.x) < 0.34:
            wm = w_all[vi]
            removed = False
            for bn in list(wm.keys()):
                if bn in arm_bones:
                    del wm[bn]
                    removed = True
            if removed:
                cleaned_arm += 1
                skirt_verts.add(vi)
            if 0.08 <= zn <= 0.48:
                skirt_verts.add(vi)

    adj = defaultdict(list)
    for e in me.edges:
        a, b = e.vertices[0], e.vertices[1]
        adj[a].append(b)
        adj[b].append(a)

    for _ in range(4):
        next_w = {}
        for vi in skirt_verts:
            nbrs = adj.get(vi, [])
            if not nbrs:
                continue
            acc = defaultdict(float)
            for bn, val in w_all[vi].items():
                acc[bn] += 0.55 * val
            inv_n = 0.45 / len(nbrs)
            for nb in nbrs:
                for bn, val in w_all[nb].items():
                    if bn not in arm_bones:
                        acc[bn] += inv_n * val
            wco = wco_all[vi]
            if wco.x > 0.04:
                for bn in list(acc.keys()):
                    if bn in right_leg:
                        del acc[bn]
            elif wco.x < -0.04:
                for bn in list(acc.keys()):
                    if bn in left_leg:
                        del acc[bn]
            if acc:
                next_w[vi] = dict(acc)
        for vi, wm in next_w.items():
            w_all[vi] = wm

    hips_idx = vg_by_name.get("Hips")
    for vi in skirt_verts:
        wm = w_all[vi]
        if not wm and hips_idx is not None:
            wm = {"Hips": 1.0}
        if not wm:
            continue
        top4 = sorted(wm.items(), key=lambda kv: kv[1], reverse=True)[:4]
        tot = sum(val for _, val in top4)
        if tot <= 1e-6:
            continue
        for vg in mesh_obj.vertex_groups:
            try:
                vg.remove([vi])
            except RuntimeError:
                pass
        for bn, val in top4:
            idx = vg_by_name.get(bn)
            if idx is not None:
                mesh_obj.vertex_groups[idx].add([vi], float(val / tot), "REPLACE")

    return {"cleaned_arm_bleed_verts": cleaned_arm, "smoothed_skirt_verts": len(skirt_verts)}


def _cap_body_pbr_metallic(body_obj: Any, max_metallic: float) -> dict[str, Any]:
    import numpy as np  # type: ignore[import-not-found]

    clamped = 0
    for mat in body_obj.data.materials:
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
    return {"clamped_metallic_items": clamped, "max_metallic": max_metallic}


def _run_in_blender(args: argparse.Namespace) -> int:
    import bmesh  # type: ignore[import-not-found]
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]

    body_path = os.path.abspath(args.body_input)
    donor_path = os.path.abspath(args.donor_glb)
    out_path = os.path.abspath(args.output)

    # 1. Load donor & extract clean face + eyes + hands
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=donor_path)
    donor_arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    donor_mesh = next(
        (o for o in bpy.data.objects if o.type == "MESH" and o.name not in ("Base", "Icosphere")),
        None,
    )
    if donor_arm is None or donor_mesh is None:
        raise RuntimeError(f"Doador inválido: {donor_path}")

    donor_wrists = {}
    donor_hand_bones: dict[str, dict[str, tuple[Any, Any, float]]] = {"Left": {}, "Right": {}}
    bpy.context.view_layer.objects.active = donor_arm
    donor_arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for side in ("Left", "Right"):
        eb_h = donor_arm.data.edit_bones.get(f"{side}Hand")
        if eb_h:
            donor_wrists[side] = (donor_arm.matrix_world @ eb_h.head).copy()
        for eb in donor_arm.data.edit_bones:
            if eb.name.startswith(f"{side}Hand"):
                donor_hand_bones[side][eb.name] = (
                    (donor_arm.matrix_world @ eb.head).copy(),
                    (donor_arm.matrix_world @ eb.tail).copy(),
                    float(eb.roll),
                )
    bpy.ops.object.mode_set(mode="OBJECT")

    face_parts = _extract_donor_face_parts(donor_mesh) if not args.no_swap_face else None
    donor_hands = (
        {side: _extract_donor_hand(donor_mesh, side) for side in ("Left", "Right")}
        if not args.no_swap_hands
        else None
    )

    keep_objs = set()
    if face_parts:
        for k in ("face", "eye", "iris"):
            keep_objs.add(face_parts[k])
    if donor_hands:
        keep_objs.update(donor_hands.values())
    for o in list(bpy.data.objects):
        if o not in keep_objs:
            bpy.data.objects.remove(o, do_unlink=True)

    # 2. Import AI body + canonical rig
    before_objs = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=body_path)
    new_objs = [o for o in bpy.data.objects if o not in before_objs]
    arm = next((o for o in new_objs if o.type == "ARMATURE"), None)
    body_obj = next((o for o in new_objs if o.type == "MESH" and o.name not in ("Base", "Icosphere")), None)
    if arm is None or body_obj is None:
        raise RuntimeError(f"Corpo inválido: {body_path}")

    for o in list(new_objs):
        if o.name.startswith("Icosphere"):
            bpy.data.objects.remove(o, do_unlink=True)

    skin_rgb = _parse_vec3(args.skin_rgb) if args.skin_rgb else _sample_ai_skin_srgb(body_obj)
    iris_rgb = _parse_vec3(args.iris_rgb)
    brow_rgb = _parse_vec3(args.brow_rgb)
    lip_rgb = (
        _parse_vec3(args.lip_rgb)
        if args.lip_rgb
        else (
            min(1.0, skin_rgb[0] * 0.90),
            max(0.0, skin_rgb[1] * 0.63),
            max(0.0, skin_rgb[2] * 0.60),
        )
    )

    report: dict[str, Any] = {
        "body_input": body_path,
        "donor_glb": donor_path,
        "skin_rgb_srgb": [round(c, 3) for c in skin_rgb],
        "iris_rgb_srgb": [round(c, 3) for c in iris_rgb],
    }

    # 3. FACE SWAP (bilaterally centered on Head bone + wide AI recess so zero cheek sliver peeks out!)
    if face_parts is not None:
        mw_body = body_obj.matrix_world
        me_body = body_obj.data
        head_bone = arm.data.bones.get("Head")
        head_pos = (arm.matrix_world @ head_bone.head_local) if head_bone else Vector((0.0, 0.0, 1.51))
        head_base_z = head_pos.z

        ai_face_pts = [
            mw_body @ v.co
            for v in me_body.vertices
            if (head_base_z + 0.02 <= (mw_body @ v.co).z <= head_base_z + 0.16)
            and abs((mw_body @ v.co).x - head_pos.x) <= 0.070
            and (mw_body @ v.co).y < -0.02
        ]
        ai_front_y = min(v.y for v in ai_face_pts) if ai_face_pts else -0.105
        # Strictly center on Head bone X for bilateral symmetry!
        ai_center_x = head_pos.x
        ai_eye_z = head_base_z + 0.095

        donor_eye_c: Vector = face_parts["donor_eye_center"]
        f_scale = _parse_vec3(args.face_scale)
        f_off = _parse_vec3(args.face_offset)

        target_eye_c = Vector((
            ai_center_x + f_off[0],
            ai_front_y + 0.015 + f_off[1],
            ai_eye_z + f_off[2],
        ))

        x_lim, z_lo, z_hi = face_parts["donor_face_bounds"]
        dz = max(1e-4, z_hi - z_lo)
        eye_uv_y = (face_parts["donor_eye_z"] - z_lo) / dz
        lip_uv_y = (face_parts["donor_lip_z"] - z_lo) / dz
        brow_uv_y = (face_parts["donor_eye_z"] + 0.024 - z_lo) / dz

        face_mat = _make_unified_face_material(
            "Canon_Face_Mat", skin_rgb, lip_rgb, brow_rgb, eye_uv_y, lip_uv_y, brow_uv_y
        )
        eye_mat = _make_sclera_material("Canon_Eye_Sclera")
        iris_mat = _make_iris_material("Canon_Eye_Iris", iris_rgb)
        mat_map = {"face": face_mat, "eye": eye_mat, "iris": iris_mat}

        _decimate_obj(face_parts["face"], 0.52)

        swapped_face_tris = 0
        for key in ("face", "eye", "iris"):
            obj = face_parts[key]
            me = obj.data
            if len(me.vertices) == 0:
                bpy.data.objects.remove(obj, do_unlink=True)
                continue

            if key == "face":
                _assign_planar_front_uv(obj, -x_lim, x_lim, z_lo, z_hi)
            elif key == "eye":
                _assign_bilateral_eye_uv(obj, scale=2.05)
            elif key == "iris":
                _assign_bilateral_eye_uv(obj, scale=1.95)

            for v in me.vertices:
                orig_z = v.co.z
                rel = v.co - donor_eye_c
                rel.x *= f_scale[0]
                rel.y *= f_scale[1]
                rel.z *= f_scale[2]
                if key == "face":
                    vn = (orig_z - z_lo) / dz
                    if vn > 0.78:
                        t_top = min(1.0, (vn - 0.78) / 0.22)
                        rel.y += 0.018 * (t_top * t_top)
                v.co = target_eye_c + rel
            me.update()

            me.materials.clear()
            me.materials.append(mat_map[key])

            obj.vertex_groups.clear()
            vg = obj.vertex_groups.new(name="Head")
            vg.add(list(range(len(me.vertices))), 1.0, "REPLACE")
            mod = obj.modifiers.new(name="Armature", type="ARMATURE")
            mod.object = arm
            obj.parent = arm
            obj.parent_type = "OBJECT"
            me.calc_loop_triangles()
            swapped_face_tris += len(me.loop_triangles)

        # Wide smooth AI face recess so zero old cheek/nose peeks out beside canonical face
        face_obj = face_parts["face"]
        f_xs = [v.co.x for v in face_obj.data.vertices]
        f_zs = [v.co.z for v in face_obj.data.vertices]
        f_ymin = min(v.co.y for v in face_obj.data.vertices)
        fx_mid = (min(f_xs) + max(f_xs)) * 0.5
        fz_mid = (min(f_zs) + max(f_zs)) * 0.5
        fx_rad = max(1e-4, (max(f_xs) - min(f_xs)) * 0.68)
        fz_rad = max(1e-4, (max(f_zs) - min(f_zs)) * 0.60)

        mw_inv = mw_body.inverted()
        recessed_verts = 0
        for v in me_body.vertices:
            wco = mw_body @ v.co
            if wco.y < f_ymin + 0.068:
                nx = (wco.x - fx_mid) / fx_rad
                nz = (wco.z - fz_mid) / fz_rad
                r2 = nx * nx + nz * nz
                if r2 < 1.0:
                    push = 0.044 * (0.5 * (1.0 + math.cos(math.pi * math.sqrt(r2))))
                    wco.y += push
                    v.co = mw_inv @ wco
                    recessed_verts += 1
        me_body.update()

        report["face_swap"] = {
            "swapped_face_tris": swapped_face_tris,
            "recessed_ai_face_verts": recessed_verts,
            "target_eye_center": [round(c, 4) for c in target_eye_c],
        }

    # 4. HAND SWAP (True narrowest-wrist detection + bisect_plane cut + tapered forearm + slim internal collar!)
    if donor_hands is not None:
        mw_body = body_obj.matrix_world
        mw_body_inv = mw_body.inverted()
        me_body = body_obj.data
        hand_swap_stats = {}

        wrist_targets = {}
        arm_dirs = {}
        cut_origins = {}
        for side in ("Left", "Right"):
            b_lo = arm.data.bones.get(f"{side}LowerArm")
            b_ha = arm.data.bones.get(f"{side}Hand")
            if b_lo is None or b_ha is None:
                continue
            p_elbow = arm.matrix_world @ b_lo.head_local
            p_wrist_bone = arm.matrix_world @ b_ha.head_local
            forearm_vec = p_wrist_bone - p_elbow
            forearm_len = forearm_vec.length
            if forearm_len < 0.05:
                continue
            arm_dir = forearm_vec / forearm_len
            arm_dirs[side] = arm_dir

            # Collect forearm + hand vertices along the arm cylinder to locate the TRUE narrowest wrist
            arm_pts = []
            for v in me_body.vertices:
                wco = mw_body @ v.co
                rel = wco - p_elbow
                s = rel.dot(arm_dir)
                if 0.45 * forearm_len <= s <= forearm_len + 0.14:
                    rad = (rel - arm_dir * s).length
                    if rad < 0.13:
                        arm_pts.append((s, wco))

            s_lo = (0.60 if args.hand_style == "bare" else 0.72) * forearm_len
            s_hi = (0.94 if args.hand_style == "bare" else 0.98) * forearm_len
            best_r = 1e9
            best_c = p_wrist_bone.copy()
            steps = 16
            for i in range(steps + 1):
                s_cur = s_lo + (s_hi - s_lo) * (i / steps)
                sl = [p for s, p in arm_pts if abs(s - s_cur) <= 0.014]
                if len(sl) < 10:
                    continue
                c_cur = sum(sl, Vector()) / len(sl)
                r_cur = sum(((p - c_cur) - arm_dir * (p - c_cur).dot(arm_dir)).length for p in sl) / len(sl)
                if r_cur < best_r:
                    best_r = r_cur
                    best_c = c_cur

            wrist_c = best_c
            cut_origins[side] = wrist_c
            wrist_targets[side] = wrist_c - arm_dir * min(0.014, float(args.wrist_overlap))

        if args.hand_style == "bare":
            # Auto-sample forearm skin right above the wrist cut so bare hand matches forearm seamlessly
            hand_rgb = skin_rgb
            try:
                import numpy as np  # type: ignore[import-not-found]
                mat0 = body_obj.data.materials[0] if body_obj.data.materials else None
                a_img = None
                if mat0 and mat0.node_tree:
                    bsdf0 = next((n for n in mat0.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                    if bsdf0 and bsdf0.inputs.get("Base Color") and bsdf0.inputs["Base Color"].is_linked:
                        src0 = bsdf0.inputs["Base Color"].links[0].from_node
                        if src0.type == "TEX_IMAGE" and src0.image and src0.image.size[0] > 1:
                            a_img = src0.image
                uv_l = me_body.uv_layers.active.data if me_body.uv_layers else None
                if a_img is not None and uv_l is not None and cut_origins:
                    w, h = a_img.size[0], a_img.size[1]
                    px = np.empty(w * h * 4, dtype=np.float32)
                    a_img.pixels.foreach_get(px)
                    px = px.reshape((h, w, 4))
                    fsamples = []
                    for poly in me_body.polygons:
                        for li in poly.loop_indices:
                            wco = mw_body @ me_body.vertices[me_body.loops[li].vertex_index].co
                            for side, co in cut_origins.items():
                                ad = arm_dirs[side]
                                along = (wco - co).dot(ad)
                                if -0.07 <= along <= -0.005:
                                    rad = ((wco - co) - ad * along).length
                                    if rad < 0.07:
                                        u, vv = uv_l[li].uv
                                        ix = max(0, min(w - 1, int(round(u * (w - 1)))))
                                        iy = max(0, min(h - 1, int(round(vv * (h - 1)))))
                                        r, g, b = float(px[iy, ix, 0]), float(px[iy, ix, 1]), float(px[iy, ix, 2])
                                        if r > b + 0.03 and 0.40 <= (0.299 * r + 0.587 * g + 0.114 * b) <= 0.90:
                                            fsamples.append((r, g, b))
                    if len(fsamples) >= 20:
                        med = np.median(np.array(fsamples, dtype=np.float32), axis=0)
                        hand_rgb = (float(med[0]), float(med[1]), float(med[2]))
            except Exception:
                hand_rgb = skin_rgb
            hand_mat = _make_pbr_mat("Canon_Hand_Skin", (*hand_rgb, 1.0), roughness=0.62, metallic=0.0)
        else:
            hand_mat = _make_pbr_mat("Canon_Hand_Gauntlet", (0.24, 0.25, 0.27, 1.0), roughness=0.40, metallic=0.46)

        # Razor-flat localized bisect_plane cut on AI forearm (ZERO sawtooth triangles!)
        bm = bmesh.new()
        bm.from_mesh(me_body)
        bm.verts.ensure_lookup_table()
        bm.edges.ensure_lookup_table()
        bm.faces.ensure_lookup_table()

        rot_inv = mw_body_inv.to_3x3()
        removed_total = 0
        for side in ("Left", "Right"):
            if side not in cut_origins:
                continue
            ad = arm_dirs[side]
            co = cut_origins[side]
            local_verts = [
                v for v in bm.verts
                if (mw_body @ v.co - co).dot(ad) > -0.055
                and ((mw_body @ v.co - co) - ad * (mw_body @ v.co - co).dot(ad)).length < 0.13
            ]
            local_vset = set(local_verts)
            local_edges = [e for e in bm.edges if e.verts[0] in local_vset or e.verts[1] in local_vset]
            local_faces = [f for f in bm.faces if any(v in local_vset for v in f.verts)]
            if local_faces:
                plane_co_l = mw_body_inv @ co
                plane_no_l = (rot_inv @ ad).normalized()
                before_f = len(bm.faces)
                bmesh.ops.bisect_plane(
                    bm,
                    geom=local_verts + local_edges + local_faces,
                    dist=1e-4,
                    plane_co=plane_co_l,
                    plane_no=plane_no_l,
                    clear_outer=True,
                    clear_inner=False,
                )
                removed_total += max(0, before_f - len(bm.faces))

        loose_v = [v for v in bm.verts if not v.link_faces]
        if loose_v:
            bmesh.ops.delete(bm, geom=loose_v, context="VERTS")
        bm.to_mesh(me_body)
        bm.free()
        me_body.update()

        # Place donor hands, measure exact donor wrist ring, taper AI forearm rim to hug it, and add slim internal collar
        bpy.context.view_layer.objects.active = arm
        arm.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        mw_arm_inv = arm.matrix_world.inverted()

        placed_wrist_info = {}
        for side in ("Left", "Right"):
            h_obj = donor_hands[side]
            if side not in wrist_targets or side not in donor_wrists:
                bpy.data.objects.remove(h_obj, do_unlink=True)
                continue

            bpy.ops.object.mode_set(mode="OBJECT")
            _decimate_obj(h_obj, 0.55)
            bpy.context.view_layer.objects.active = arm
            arm.select_set(True)
            bpy.ops.object.mode_set(mode="EDIT")

            d_wrist = donor_wrists[side]
            t_wrist = wrist_targets[side]
            hs = float(args.hand_scale)
            for v in h_obj.data.vertices:
                v.co = t_wrist + (v.co - d_wrist) * hs
            h_obj.data.update()

            # Measure actual placed donor hand wrist ring center & radius!
            ad = arm_dirs[side]
            h_verts_sorted = sorted([v.co.copy() for v in h_obj.data.vertices], key=lambda p: (p - t_wrist).dot(ad))
            ring_pts = h_verts_sorted[: max(10, len(h_verts_sorted) // 8)]
            ring_c = sum(ring_pts, Vector()) / len(ring_pts)
            ring_r = sum(((p - ring_c) - ad * (p - ring_c).dot(ad)).length for p in ring_pts) / len(ring_pts)
            placed_wrist_info[side] = (ring_c, max(0.018, ring_r))

            h_obj.data.materials.clear()
            h_obj.data.materials.append(hand_mat)

            eb_hand = arm.data.edit_bones.get(f"{side}Hand")
            if eb_hand is not None:
                d_bones = donor_hand_bones.get(side, {})
                for eb in arm.data.edit_bones:
                    if eb.name in d_bones:
                        d_head_w, d_tail_w, d_roll = d_bones[eb.name]
                        new_head_w = t_wrist + (d_head_w - d_wrist) * hs
                        new_tail_w = t_wrist + (d_tail_w - d_wrist) * hs
                        eb.head = mw_arm_inv @ new_head_w
                        eb.tail = mw_arm_inv @ new_tail_w
                        eb.roll = d_roll
                eb_lo = arm.data.edit_bones.get(f"{side}LowerArm")
                if eb_lo is not None:
                    eb_lo.tail = eb_hand.head.copy()

            mod = h_obj.modifiers.new(name="Armature", type="ARMATURE")
            mod.object = arm
            h_obj.parent = arm
            h_obj.parent_type = "OBJECT"
            h_obj.data.calc_loop_triangles()
            hand_swap_stats[side] = {
                "tris": len(h_obj.data.loop_triangles),
                "wrist_target": [round(c, 4) for c in t_wrist],
                "donor_wrist_radius_m": round(ring_r, 4),
            }

        bpy.ops.object.mode_set(mode="OBJECT")

        # Smoothly taper the last 2.8 cm of the cut AI forearm toward the placed donor wrist ring!
        for side, (ring_c, ring_r) in placed_wrist_info.items():
            ad = arm_dirs[side]
            co = cut_origins[side]
            target_r = ring_r * (1.03 if args.hand_style == "bare" else 1.22)
            taper_len = 0.030
            for v in me_body.vertices:
                wco = mw_body @ v.co
                along = (wco - co).dot(ad)
                if -taper_len <= along <= 0.006:
                    radial_v = (wco - ring_c) - ad * (wco - ring_c).dot(ad)
                    cur_r = radial_v.length
                    if cur_r < 0.095 and cur_r > target_r:
                        t = max(0.0, min(1.0, (along + taper_len) / taper_len))
                        blend = t * t * (3.0 - 2.0 * t)
                        new_r = cur_r * (1.0 - blend) + target_r * blend
                        new_wco = ring_c + ad * (wco - ring_c).dot(ad) + radial_v * (new_r / cur_r)
                        v.co = mw_body_inv @ new_wco
        me_body.update()

        # Add a slim internal collar strictly aligned with ring_c & ring_r (zero bulge, zero dark gap!)
        for side, (ring_c, ring_r) in placed_wrist_info.items():
            ad = arm_dirs[side]
            p_start = ring_c - ad * 0.018
            p_end = ring_c + ad * 0.012
            mid = (p_start + p_end) * 0.5
            length = (p_end - p_start).length
            r_start = ring_r * 0.98
            r_end = ring_r * 0.94
            bpy.ops.mesh.primitive_cone_add(
                vertices=16, radius1=r_start, radius2=r_end, depth=length, location=mid
            )
            cuff = bpy.context.active_object
            cuff.name = f"Canon_{side}WristBridge"
            cuff.rotation_euler = ad.to_track_quat("Z", "Y").to_euler()
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
            cuff.data.polygons.foreach_set("use_smooth", [True] * len(cuff.data.polygons))
            cuff.data.update()
            cuff.data.materials.clear()
            cuff.data.materials.append(hand_mat)
            vg_lo = cuff.vertex_groups.new(name=f"{side}LowerArm")
            vg_ha = cuff.vertex_groups.new(name=f"{side}Hand")
            for v in cuff.data.vertices:
                t = max(0.0, min(1.0, ((cuff.matrix_world @ v.co) - p_start).dot(ad) / max(1e-4, length)))
                vg_lo.add([v.index], 1.0 - t, "REPLACE")
                vg_ha.add([v.index], t, "REPLACE")
            mod_c = cuff.modifiers.new(name="Armature", type="ARMATURE")
            mod_c.object = arm
            cuff.parent = arm
            cuff.parent_type = "OBJECT"

        report["hand_swap"] = {
            "style": args.hand_style,
            "removed_ai_hand_faces": removed_total,
            "sides": hand_swap_stats,
        }

    # 5. Balance total triangle budget <= target_max_tris (decimating ONLY AI body if needed)
    other_tris = 0
    for o in bpy.data.objects:
        if o.type == "MESH" and o != body_obj:
            o.data.calc_loop_triangles()
            other_tris += len(o.data.loop_triangles)
    body_obj.data.calc_loop_triangles()
    body_tris = len(body_obj.data.loop_triangles)
    allowed_body = max(12000, int(args.target_max_tris) - other_tris)
    if body_tris > allowed_body:
        _decimate_obj(body_obj, float(allowed_body) / float(body_tris))

    # 6. Safe topological skirt/cape weight smoothing + metallic cap
    report["weights"] = _smooth_skirt_weights_safely(body_obj)
    report["pbr_cap"] = _cap_body_pbr_metallic(body_obj, float(args.max_metallic))

    for o in bpy.data.objects:
        if o.type == "MESH" and len(o.vertex_groups) > 0:
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
            bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

    total_tris = 0
    z_all = []
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.data.calc_loop_triangles()
            total_tris += len(o.data.loop_triangles)
            mw = o.matrix_world
            for v in o.data.vertices:
                z_all.append((mw @ v.co).z)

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

    report["output"] = out_path
    report["after_bytes"] = os.path.getsize(out_path)
    report["after_tris"] = total_tris
    report["bone_count"] = len(arm.data.bones)
    report["height_m"] = round(max(z_all) - min(z_all), 4) if z_all else 0.0
    report["min_z_m"] = round(min(z_all), 4) if z_all else 0.0

    if args.report:
        rp = os.path.abspath(args.report)
        os.makedirs(os.path.dirname(rp), exist_ok=True)
        with open(rp, "w", encoding="utf-8") as f:
            json.dump(report, f, indent=2, ensure_ascii=False)

    print(f"SWAP_REPORT:{json.dumps(report, ensure_ascii=False)}", flush=True)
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
