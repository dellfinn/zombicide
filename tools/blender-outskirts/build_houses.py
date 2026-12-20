"""Procedural Blender 5.3 generator for Zombicide medieval outskirts ruined houses.

Generates 3 distinct dark-medieval ruined houses faithful to references/outskirts/crop_houses.png:
  - outskirts_house_ruin_a: 2-story half-timbered house with stone base, front porch & collapsed roof
  - outskirts_house_ruin_b: Narrower 2-story half-timbered house with triangular gable & roof hole
  - outskirts_house_ruin_c: Stone cottage/annex with half-collapsed roof, broken chimney & exposed beams

Usage:
  /Applications/Blender.app/Contents/MacOS/Blender --background \
    --python tools/blender-outskirts/build_houses.py -- --iter 4
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
from typing import Any

import bmesh
import bpy
from mathutils import Matrix, Vector

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_REPO_ROOT = os.path.abspath(os.path.join(_THIS_DIR, "..", ".."))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import style_kit
from style_kit import (
    OUTSKIRTS_MAX_TRIS,
    apply_bevel,
    bake_and_attach_ao,
    build_shared_materials,
    export_glb,
    finalize_and_ground,
    generate_consistent_uvs,
    polish_mesh_normals,
    render_and_compare,
    reset_scene,
    save_blend,
    triangle_count,
)

# In sandboxed macOS headless mode Metal GPU may be unavailable for EEVEE;
# wrap style_kit._setup_preview_rig at runtime (without modifying style_kit.py)
# to use fast CPU Cycles with identical camera, world, lights, and ground rig.
_orig_setup_preview_rig = style_kit._setup_preview_rig


def _cpu_safe_setup_preview_rig(asset: bpy.types.Object, size: int):
    center, dist, created = _orig_setup_preview_rig(asset, size)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.05
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 1
    scene.cycles.volume_bounces = 0
    scene.cycles.use_denoising = False
    return center, dist, created


style_kit._setup_preview_rig = _cpu_safe_setup_preview_rig

REF_CROP = os.path.join(_REPO_ROOT, "references", "outskirts", "crop_houses.png")
PREVIEW_DIR = os.path.join(_THIS_DIR, "previews")
BLEND_DIR = os.path.join(_THIS_DIR, "blend")
GLB_DIR = os.path.join(_REPO_ROOT, "apps", "web", "public", "models", "outskirts")


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Build outskirts ruined houses")
    parser.add_argument("--iter", type=int, default=4, help="Iteration number (1..10+)")
    parser.add_argument("--export", action="store_true", help="Also export GLB and BLEND")
    return parser.parse_args(argv)


def make_box(
    name: str,
    size: tuple[float, float, float],
    location: tuple[float, float, float],
    mat: bpy.types.Material,
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    bevel: float = 0.0,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    scale_mat = Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    bmesh.ops.transform(bm, matrix=scale_mat, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = location
    obj.rotation_euler = rotation
    obj.data.materials.append(mat)
    if bevel > 0.0:
        apply_bevel(obj, width=bevel, segments=2, angle_deg=30.0)
    return obj


def make_beam(
    name: str,
    p0: tuple[float, float, float],
    p1: tuple[float, float, float],
    thickness: float,
    depth: float,
    mat: bpy.types.Material,
) -> bpy.types.Object:
    v0 = Vector(p0)
    v1 = Vector(p1)
    diff = v1 - v0
    length = diff.length
    mid = (v0 + v1) * 0.5
    quat = diff.normalized().to_track_quat("X", "Z")
    return make_box(
        name,
        (length, depth, thickness),
        (mid.x, mid.y, mid.z),
        mat,
        rotation=tuple(quat.to_euler()),
        bevel=0.0,
    )


def make_gable_prism(
    name: str,
    width_x: float,
    depth_y: float,
    peak_z: float,
    base_z: float,
    mat: bpy.types.Material,
    ridge_along_x: bool = True,
    offset_x: float = 0.0,
    bevel: float = 0.0,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()

    hx = width_x * 0.5
    hy = depth_y * 0.5
    if ridge_along_x:
        v0 = bm.verts.new((-hx + offset_x, -hy, base_z))
        v1 = bm.verts.new((-hx + offset_x, hy, base_z))
        v2 = bm.verts.new((-hx + offset_x, 0.0, base_z + peak_z))
        v3 = bm.verts.new((hx + offset_x, -hy, base_z))
        v4 = bm.verts.new((hx + offset_x, hy, base_z))
        v5 = bm.verts.new((hx + offset_x, 0.0, base_z + peak_z))
    else:
        v0 = bm.verts.new((-hx + offset_x, -hy, base_z))
        v1 = bm.verts.new((hx + offset_x, -hy, base_z))
        v2 = bm.verts.new((offset_x, -hy, base_z + peak_z))
        v3 = bm.verts.new((-hx + offset_x, hy, base_z))
        v4 = bm.verts.new((hx + offset_x, hy, base_z))
        v5 = bm.verts.new((offset_x, hy, base_z + peak_z))

    bm.faces.new((v0, v1, v2))
    bm.faces.new((v4, v3, v5))
    bm.faces.new((v0, v3, v4, v1))
    bm.faces.new((v1, v4, v5, v2))
    bm.faces.new((v3, v0, v2, v5))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj.data.materials.append(mat)
    if bevel > 0.0:
        apply_bevel(obj, width=bevel, segments=2, angle_deg=30.0)
    return obj


def add_timber_framing(
    parts: list[bpy.types.Object],
    prefix: str,
    wx: float,
    dy: float,
    z0: float,
    z1: float,
    peak_z: float,
    mat: bpy.types.Material,
    ridge_along_x: bool = True,
    bays_x: int = 3,
    bays_y: int = 2,
    gable_truss: bool = True,
    front_braces: bool = True,
) -> None:
    t = 0.085
    d = 0.055
    hx = wx * 0.5
    hy = dy * 0.5
    h = z1 - z0
    zc = (z0 + z1) * 0.5

    d_post = d - 0.006
    d_brace = d - 0.012
    off_plate = d * 0.35
    off_post = d * 0.35 - 0.003
    off_brace = d * 0.35 - 0.006
    post_h = max(0.1, h - t * 1.95)

    for z_plate, tag in ((z0 + t * 0.5, "Sill"), (z1 - t * 0.5, "Top")):
        for sy, stag in ((-1.0, "S"), (1.0, "N")):
            parts.append(make_box(f"{prefix}_{tag}{stag}", (wx + d, d, t), (0.0, sy * (hy + off_plate), z_plate), mat))
        for sx, stag in ((-1.0, "W"), (1.0, "E")):
            parts.append(make_box(f"{prefix}_{tag}{stag}", (d, dy - d * 0.2, t), (sx * (hx + off_plate), 0.0, z_plate), mat))

    for i in range(bays_x + 1):
        px = -hx + (wx * i / bays_x)
        for sy, stag in ((-1.0, "S"), (1.0, "N")):
            parts.append(make_box(f"{prefix}_PostX{i}_{stag}", (t, d_post, post_h), (px, sy * (hy + off_post), zc), mat))

    for j in range(1, bays_y):
        py = -hy + (dy * j / bays_y)
        for sx, stag in ((-1.0, "W"), (1.0, "E")):
            parts.append(make_box(f"{prefix}_PostY{j}_{stag}", (d_post, t, post_h), (sx * (hx + off_post), py, zc), mat))

    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            parts.append(make_box(f"{prefix}_Corner_{sx}_{sy}", (t * 1.18, t * 1.18, h + 0.04), (sx * hx, sy * hy, zc), mat))

    if front_braces:
        bay_w = wx / bays_x
        for sy in (-1.0, 1.0):
            yy = sy * (hy + off_brace)
            parts.append(make_beam(f"{prefix}_BraceL_{sy}", (-hx + 0.04, yy, z0 + 0.06), (-hx + bay_w * 0.65, yy, z1 - 0.06), t * 0.8, d_brace, mat))
            parts.append(make_beam(f"{prefix}_BraceR_{sy}", (hx - 0.04, yy, z0 + 0.06), (hx - bay_w * 0.65, yy, z1 - 0.06), t * 0.8, d_brace, mat))
    else:
        bay_d = dy / bays_y
        for sx in (-1.0, 1.0):
            xx = sx * (hx + off_brace)
            parts.append(make_beam(f"{prefix}_SBrace1_{sx}", (xx, -hy + 0.04, z0 + 0.06), (xx, -hy + bay_d * 0.72, z1 - 0.06), t * 0.8, d_brace, mat))
            parts.append(make_beam(f"{prefix}_SBrace2_{sx}", (xx, hy - 0.04, z0 + 0.06), (xx, hy - bay_d * 0.72, z1 - 0.06), t * 0.8, d_brace, mat))

    if gable_truss:
        if ridge_along_x:
            for sx in (-1.0, 1.0):
                xx_king = sx * (hx + off_plate)
                xx_col = sx * (hx + off_post)
                xx_br = sx * (hx + off_brace)
                parts.append(make_box(f"{prefix}_GKing_{sx}", (d, t, peak_z), (xx_king, 0.0, z1 + peak_z * 0.5), mat))
                col_z = z1 + peak_z * 0.45
                parts.append(make_box(f"{prefix}_GCollar_{sx}", (d_post, dy * 0.55, t * 0.85), (xx_col, 0.0, col_z), mat))
                parts.append(make_beam(f"{prefix}_GV1_{sx}", (xx_br, 0.0, z1 + 0.05), (xx_br, -hy * 0.52, z1 + peak_z * 0.48), t * 0.8, d_brace, mat))
                parts.append(make_beam(f"{prefix}_GV2_{sx}", (xx_br, 0.0, z1 + 0.05), (xx_br, hy * 0.52, z1 + peak_z * 0.48), t * 0.8, d_brace, mat))
                parts.append(make_beam(f"{prefix}_GRake1_{sx}", (xx_king, -hy, z1), (xx_king, 0.0, z1 + peak_z), t, d * 1.25, mat))
                parts.append(make_beam(f"{prefix}_GRake2_{sx}", (xx_king, hy, z1), (xx_king, 0.0, z1 + peak_z), t, d * 1.25, mat))
        else:
            for sy in (-1.0, 1.0):
                yy_king = sy * (hy + off_plate)
                yy_col = sy * (hy + off_post)
                yy_br = sy * (hy + off_brace)
                parts.append(make_box(f"{prefix}_GKing_{sy}", (t, d, peak_z), (0.0, yy_king, z1 + peak_z * 0.5), mat))
                col_z = z1 + peak_z * 0.45
                parts.append(make_box(f"{prefix}_GCollar_{sy}", (wx * 0.55, d_post, t * 0.85), (0.0, yy_col, col_z), mat))
                parts.append(make_beam(f"{prefix}_GV1_{sy}", (0.0, yy_br, z1 + 0.05), (-hx * 0.52, yy_br, z1 + peak_z * 0.48), t * 0.85, d_brace, mat))
                parts.append(make_beam(f"{prefix}_GV2_{sy}", (0.0, yy_br, z1 + 0.05), (hx * 0.52, yy_br, z1 + peak_z * 0.48), t * 0.85, d_brace, mat))
                parts.append(make_beam(f"{prefix}_GRake1_{sy}", (-hx, yy_king, z1), (0.0, yy_king, z1 + peak_z), t, d * 1.25, mat))
                parts.append(make_beam(f"{prefix}_GRake2_{sy}", (hx, yy_king, z1), (0.0, yy_king, z1 + peak_z), t, d * 1.25, mat))


def make_roof_with_hole(
    prefix: str,
    width_x: float,
    depth_y: float,
    eave_z: float,
    peak_z: float,
    overhang_side: float,
    overhang_gable: float,
    thickness: float,
    mat_roof: bpy.types.Material,
    mat_rafter: bpy.types.Material,
    mat_dark: bpy.types.Material,
    ridge_along_x: bool = True,
    hole_side: float = -1.0,
    hole_u: tuple[float, float] = (-0.28, 0.28),
    hole_v: tuple[float, float] = (0.32, 0.82),
    offset_x: float = 0.0,
    shingle_rows: int = 6,
    add_finials: bool = False,
) -> list[bpy.types.Object]:
    """Create 2-slope roof with stepped slate shingle courses, jagged collapse opening,
    exposed rafters/battens, overhanging bargeboards, and irregular ridge capping."""
    parts: list[bpy.types.Object] = []

    if ridge_along_x:
        half_span = depth_y * 0.5
        slope_angle = math.atan2(peak_z, half_span)
        slope_len = math.hypot(half_span, peak_z) + overhang_side
        full_len = width_x + 2.0 * overhang_gable
        ridge_z = eave_z + peak_z

        def slope_point(u_along: float, v_frac: float, sign_side: float, normal_off: float = 0.0) -> Vector:
            s_dist = (1.0 - v_frac) * slope_len
            y = sign_side * (s_dist * math.cos(slope_angle))
            z = ridge_z - s_dist * math.sin(slope_angle)
            ny = sign_side * math.sin(slope_angle)
            nz = math.cos(slope_angle)
            return Vector((offset_x + u_along, y + ny * normal_off, z + nz * normal_off))

        def add_slope_panel(name: str, u0: float, u1: float, v0: float, v1: float, sign_side: float, mat: bpy.types.Material, thick: float, norm_off: float = 0.0, extra_tilt: float = 0.0):
            if u1 - u0 < 0.03 or v1 - v0 < 0.02:
                return
            um = (u0 + u1) * 0.5
            vm = (v0 + v1) * 0.5
            p = slope_point(um, vm, sign_side, norm_off)
            parts.append(
                make_box(
                    name,
                    (u1 - u0, (v1 - v0) * slope_len, thick),
                    (p.x, p.y, p.z),
                    mat,
                    rotation=(sign_side * -(slope_angle + extra_tilt), 0.0, 0.0),
                )
            )

        u_min, u_max = -full_len * 0.5, full_len * 0.5
        hu0 = hole_u[0] * full_len * 0.5
        hu1 = hole_u[1] * full_len * 0.5
        hv0, hv1 = hole_v

        for sign_side, tag in ((-1.0, "S"), (1.0, "N")):
            if sign_side == hole_side:
                add_slope_panel(f"{prefix}_Roof{tag}_L", u_min, hu0, 0.0, 1.0, sign_side, mat_roof, thickness, thickness * 0.45)
                add_slope_panel(f"{prefix}_Roof{tag}_R", hu1, u_max, 0.0, 1.0, sign_side, mat_roof, thickness, thickness * 0.45)
                add_slope_panel(f"{prefix}_Roof{tag}_Bot", hu0, hu1, 0.0, hv0, sign_side, mat_roof, thickness, thickness * 0.45)
                add_slope_panel(f"{prefix}_Roof{tag}_Top", hu0, hu1, hv1, 1.0, sign_side, mat_roof, thickness, thickness * 0.45)
                add_slope_panel(f"{prefix}_HoleVoid", hu0 - 0.08, hu1 + 0.08, max(0.05, hv0 - 0.06), min(0.98, hv1 + 0.06), sign_side, mat_dark, 0.04, -0.14)

                # Stepped slate shingle courses with jagged edges around the collapse hole
                for r in range(shingle_rows):
                    v0 = r / shingle_rows
                    v1 = (r + 1.04) / shingle_rows
                    vm = (v0 + v1) * 0.5
                    jag_l = ((r * 37) % 5 - 2) * 0.045
                    jag_r = ((r * 53) % 5 - 2) * 0.045
                    if vm >= hv0 and vm <= hv1:
                        add_slope_panel(f"{prefix}_Sh{tag}{r}L", u_min - 0.02, hu0 + jag_l, v0, min(1.0, v1), sign_side, mat_roof, 0.038, thickness + 0.018, extra_tilt=-0.075)
                        add_slope_panel(f"{prefix}_Sh{tag}{r}R", hu1 + jag_r, u_max + 0.02, v0, min(1.0, v1), sign_side, mat_roof, 0.038, thickness + 0.018, extra_tilt=-0.075)
                    else:
                        add_slope_panel(f"{prefix}_Sh{tag}{r}", u_min - 0.02, u_max + 0.02, v0, min(1.0, v1), sign_side, mat_roof, 0.038, thickness + 0.018, extra_tilt=-0.075)
                moss_mat = bpy.data.materials.get("Mat_Outskirts_StoneMoss", mat_roof)
                dark_mat = bpy.data.materials.get("Mat_Outskirts_StoneDark", mat_roof)
                add_slope_panel(f"{prefix}_PatchMoss1", u_min + 0.12, u_min + 0.56, 0.04, 0.24, sign_side, moss_mat, 0.028, thickness + 0.042, extra_tilt=-0.075)
                add_slope_panel(f"{prefix}_PatchDark1", hu1 + 0.06, min(u_max - 0.08, hu1 + 0.52), 0.42, 0.62, sign_side, dark_mat, 0.028, thickness + 0.042, extra_tilt=-0.075)

                # Exposed rafters + broken battens
                for r_idx, frac in enumerate((0.20, 0.52, 0.82)):
                    ru = hu0 + (hu1 - hu0) * frac
                    v_end = hv1 + 0.06 if r_idx != 1 else hv0 + (hv1 - hv0) * 0.58
                    p0 = slope_point(ru, hv0 - 0.05, sign_side, -0.02)
                    p1 = slope_point(ru, v_end, sign_side, -0.02)
                    parts.append(make_beam(f"{prefix}_Rafter_{r_idx}", tuple(p0), tuple(p1), 0.055, 0.055, mat_rafter))
                for b_idx, bv in enumerate((hv0 + 0.12, (hv0 + hv1) * 0.52, hv1 - 0.10)):
                    bu1 = hu1 + 0.06 if b_idx != 1 else hu0 + (hu1 - hu0) * 0.65
                    p0 = slope_point(hu0 - 0.06, bv, sign_side, 0.015)
                    p1 = slope_point(bu1, bv, sign_side, 0.015)
                    parts.append(make_beam(f"{prefix}_Batten_{b_idx}", tuple(p0), tuple(p1), 0.035, 0.04, mat_rafter))
            else:
                add_slope_panel(f"{prefix}_Roof{tag}_Full", u_min, u_max, 0.0, 1.0, sign_side, mat_roof, thickness, thickness * 0.45)
                for r in range(shingle_rows):
                    v0 = r / shingle_rows
                    v1 = min(1.0, (r + 1.04) / shingle_rows)
                    add_slope_panel(f"{prefix}_Sh{tag}{r}", u_min - 0.02, u_max + 0.02, v0, v1, sign_side, mat_roof, 0.036, thickness + 0.018, extra_tilt=-0.07)

            # Eave fascia board + protruding rafter tails under eave
            add_slope_panel(f"{prefix}_Fascia{tag}", u_min, u_max, 0.0, 0.06, sign_side, mat_rafter, 0.075, -0.02)

        # Irregular segmented ridge capping (slightly varied heights/gaps)
        segs = 5
        seg_w = full_len / segs
        for s in range(segs):
            sx0 = offset_x + u_min + (s + 0.5) * seg_w
            dz = ((s * 29) % 3 - 1) * 0.014
            rot_y = ((s * 17) % 3 - 1) * 0.03
            parts.append(make_box(f"{prefix}_RidgeCap_{s}", (seg_w * 0.94, 0.15, 0.10), (sx0, 0.0, ridge_z + 0.06 + dz), mat_roof, rotation=(0.0, rot_y, 0.0)))

        if add_finials:
            for sx in (-1.0, 1.0):
                parts.append(make_box(f"{prefix}_Finial_{sx}", (0.09, 0.09, 0.22), (offset_x + sx * (full_len * 0.47), 0.0, ridge_z + 0.17), mat_rafter))
    else:
        half_span = width_x * 0.5
        slope_angle = math.atan2(peak_z, half_span)
        slope_len = math.hypot(half_span, peak_z) + overhang_side
        full_len = depth_y + 2.0 * overhang_gable
        ridge_z = eave_z + peak_z

        def slope_point_y(u_along: float, v_frac: float, sign_side: float, normal_off: float = 0.0) -> Vector:
            s_dist = (1.0 - v_frac) * slope_len
            x = sign_side * (s_dist * math.cos(slope_angle))
            z = ridge_z - s_dist * math.sin(slope_angle)
            nx = sign_side * math.sin(slope_angle)
            nz = math.cos(slope_angle)
            return Vector((offset_x + x + nx * normal_off, u_along, z + nz * normal_off))

        def add_slope_panel_y(name: str, u0: float, u1: float, v0: float, v1: float, sign_side: float, mat: bpy.types.Material, thick: float, norm_off: float = 0.0, extra_tilt: float = 0.0):
            if u1 - u0 < 0.03 or v1 - v0 < 0.02:
                return
            um = (u0 + u1) * 0.5
            vm = (v0 + v1) * 0.5
            p = slope_point_y(um, vm, sign_side, norm_off)
            parts.append(
                make_box(
                    name,
                    ((v1 - v0) * slope_len, u1 - u0, thick),
                    (p.x, p.y, p.z),
                    mat,
                    rotation=(0.0, sign_side * (slope_angle + extra_tilt), 0.0),
                )
            )

        u_min, u_max = -full_len * 0.5, full_len * 0.5
        hu0 = hole_u[0] * full_len * 0.5
        hu1 = hole_u[1] * full_len * 0.5
        hv0, hv1 = hole_v

        for sign_side, tag in ((-1.0, "W"), (1.0, "E")):
            if sign_side == hole_side:
                add_slope_panel_y(f"{prefix}_Roof{tag}_L", u_min, hu0, 0.0, 1.0, sign_side, mat_roof, thickness, thickness * 0.45)
                add_slope_panel_y(f"{prefix}_Roof{tag}_R", hu1, u_max, 0.0, 1.0, sign_side, mat_roof, thickness, thickness * 0.45)
                add_slope_panel_y(f"{prefix}_Roof{tag}_Bot", hu0, hu1, 0.0, hv0, sign_side, mat_roof, thickness, thickness * 0.45)
                add_slope_panel_y(f"{prefix}_Roof{tag}_Top", hu0, hu1, hv1, 1.0, sign_side, mat_roof, thickness, thickness * 0.45)
                add_slope_panel_y(f"{prefix}_HoleVoid", hu0 - 0.08, hu1 + 0.08, max(0.05, hv0 - 0.06), min(0.98, hv1 + 0.06), sign_side, mat_dark, 0.04, -0.14)

                for r in range(shingle_rows):
                    v0 = r / shingle_rows
                    v1 = (r + 1.04) / shingle_rows
                    vm = (v0 + v1) * 0.5
                    jag_l = ((r * 41) % 5 - 2) * 0.045
                    jag_r = ((r * 59) % 5 - 2) * 0.045
                    if vm >= hv0 and vm <= hv1:
                        add_slope_panel_y(f"{prefix}_Sh{tag}{r}L", u_min - 0.02, hu0 + jag_l, v0, min(1.0, v1), sign_side, mat_roof, 0.038, thickness + 0.018, extra_tilt=-0.075)
                        add_slope_panel_y(f"{prefix}_Sh{tag}{r}R", hu1 + jag_r, u_max + 0.02, v0, min(1.0, v1), sign_side, mat_roof, 0.038, thickness + 0.018, extra_tilt=-0.075)
                    else:
                        add_slope_panel_y(f"{prefix}_Sh{tag}{r}", u_min - 0.02, u_max + 0.02, v0, min(1.0, v1), sign_side, mat_roof, 0.038, thickness + 0.018, extra_tilt=-0.075)
                moss_mat = bpy.data.materials.get("Mat_Outskirts_StoneMoss", mat_roof)
                dark_mat = bpy.data.materials.get("Mat_Outskirts_StoneDark", mat_roof)
                add_slope_panel_y(f"{prefix}_PatchMoss1", u_min + 0.14, u_min + 0.58, 0.05, 0.25, sign_side, moss_mat, 0.028, thickness + 0.042, extra_tilt=-0.075)
                add_slope_panel_y(f"{prefix}_PatchDark1", hu1 + 0.06, min(u_max - 0.08, hu1 + 0.50), 0.40, 0.60, sign_side, dark_mat, 0.028, thickness + 0.042, extra_tilt=-0.075)

                for r_idx, frac in enumerate((0.18, 0.50, 0.80)):
                    ru = hu0 + (hu1 - hu0) * frac
                    v_start = hv0 - 0.05 if r_idx != 1 else hv0 + (hv1 - hv0) * 0.35
                    p0 = slope_point_y(ru, v_start, sign_side, -0.02)
                    p1 = slope_point_y(ru, hv1 + 0.06, sign_side, -0.02)
                    parts.append(make_beam(f"{prefix}_Rafter_{r_idx}", tuple(p0), tuple(p1), 0.055, 0.055, mat_rafter))
                for b_idx, bv in enumerate((hv0 + 0.14, (hv0 + hv1) * 0.50, hv1 - 0.12)):
                    bu0 = hu0 - 0.06 if b_idx != 0 else hu0 + (hu1 - hu0) * 0.25
                    p0 = slope_point_y(bu0, bv, sign_side, 0.015)
                    p1 = slope_point_y(hu1 + 0.06, bv, sign_side, 0.015)
                    parts.append(make_beam(f"{prefix}_Batten_{b_idx}", tuple(p0), tuple(p1), 0.035, 0.04, mat_rafter))
            else:
                add_slope_panel_y(f"{prefix}_Roof{tag}_Full", u_min, u_max, 0.0, 1.0, sign_side, mat_roof, thickness, thickness * 0.45)
                for r in range(shingle_rows):
                    v0 = r / shingle_rows
                    v1 = min(1.0, (r + 1.04) / shingle_rows)
                    add_slope_panel_y(f"{prefix}_Sh{tag}{r}", u_min - 0.02, u_max + 0.02, v0, v1, sign_side, mat_roof, 0.036, thickness + 0.018, extra_tilt=-0.07)

            add_slope_panel_y(f"{prefix}_Fascia{tag}", u_min, u_max, 0.0, 0.06, sign_side, mat_rafter, 0.075, -0.02)

        segs = 5
        seg_w = full_len / segs
        for s in range(segs):
            sy0 = u_min + (s + 0.5) * seg_w
            dz = ((s * 31) % 3 - 1) * 0.015
            rot_x = ((s * 19) % 3 - 1) * 0.03
            parts.append(make_box(f"{prefix}_RidgeCap_{s}", (0.15, seg_w * 0.94, 0.10), (offset_x, sy0, ridge_z + 0.06 + dz), mat_roof, rotation=(rot_x, 0.0, 0.0)))

    return parts


def add_window(
    parts: list[bpy.types.Object],
    name: str,
    center: tuple[float, float, float],
    width: float,
    height: float,
    facing: str,
    mat_frame: bpy.types.Material,
    mat_void: bpy.types.Material,
    mat_sill: bpy.types.Material | None = None,
    mullion: bool = True,
) -> None:
    """Add a recessed dark medieval window with heavy timber frame, sill, and optional cross mullion."""
    cx, cy, cz = center
    ft = 0.055
    fd = 0.07
    sill_mat = mat_sill or mat_frame

    if facing in ("-Y", "+Y"):
        sy = -1.0 if facing == "-Y" else 1.0
        parts.append(make_box(f"{name}_Void", (width, 0.04, height), (cx, cy + sy * 0.015, cz), mat_void))
        for sx in (-1.0, 1.0):
            parts.append(make_box(f"{name}_Jamb_{sx}", (ft, fd, height + ft * 1.4), (cx + sx * (width * 0.5 + ft * 0.35), cy + sy * 0.035, cz), mat_frame))
        parts.append(make_box(f"{name}_Lintel", (width + ft * 2.4, fd * 1.15, ft * 1.1), (cx, cy + sy * 0.04, cz + height * 0.5 + ft * 0.45), mat_frame))
        parts.append(make_box(f"{name}_Sill", (width + ft * 2.6, fd * 1.45, ft * 1.05), (cx, cy + sy * 0.05, cz - height * 0.5 - ft * 0.4), sill_mat))
        if mullion:
            parts.append(make_box(f"{name}_MulV", (0.032, 0.04, height), (cx, cy + sy * 0.035, cz), mat_frame))
            parts.append(make_box(f"{name}_MulH", (width, 0.04, 0.032), (cx, cy + sy * 0.035, cz + height * 0.06), mat_frame))
    else:
        sx = -1.0 if facing == "-X" else 1.0
        parts.append(make_box(f"{name}_Void", (0.04, width, height), (cx + sx * 0.015, cy, cz), mat_void))
        for sy in (-1.0, 1.0):
            parts.append(make_box(f"{name}_Jamb_{sy}", (fd, ft, height + ft * 1.4), (cx + sx * 0.035, cy + sy * (width * 0.5 + ft * 0.35), cz), mat_frame))
        parts.append(make_box(f"{name}_Lintel", (fd * 1.15, width + ft * 2.4, ft * 1.1), (cx + sx * 0.04, cy, cz + height * 0.5 + ft * 0.45), mat_frame))
        parts.append(make_box(f"{name}_Sill", (fd * 1.45, width + ft * 2.6, ft * 1.05), (cx + sx * 0.05, cy, cz - height * 0.5 - ft * 0.4), sill_mat))
        if mullion:
            parts.append(make_box(f"{name}_MulV", (0.04, 0.032, height), (cx + sx * 0.035, cy, cz), mat_frame))


def add_door(
    parts: list[bpy.types.Object],
    name: str,
    center: tuple[float, float, float],
    width: float,
    height: float,
    facing: str,
    mat_frame: bpy.types.Material,
    mat_leaf: bpy.types.Material,
    mat_step: bpy.types.Material,
) -> None:
    """Add a recessed medieval timber door with heavy frame and stone threshold step."""
    cx, cy, cz = center
    ft = 0.07
    if facing in ("-Y", "+Y"):
        sy = -1.0 if facing == "-Y" else 1.0
        parts.append(make_box(f"{name}_Leaf", (width, 0.05, height), (cx, cy + sy * 0.02, cz), mat_leaf))
        for sx in (-1.0, 1.0):
            parts.append(make_box(f"{name}_Jamb_{sx}", (ft, 0.09, height + ft), (cx + sx * (width * 0.5 + ft * 0.4), cy + sy * 0.04, cz), mat_frame))
        parts.append(make_box(f"{name}_Lintel", (width + ft * 2.4, 0.11, ft * 1.2), (cx, cy + sy * 0.045, cz + height * 0.5 + ft * 0.45), mat_frame))
        parts.append(make_box(f"{name}_Step", (width + 0.24, 0.26, 0.10), (cx, cy + sy * 0.14, cz - height * 0.5 + 0.05), mat_step))
    else:
        sx = -1.0 if facing == "-X" else 1.0
        parts.append(make_box(f"{name}_Leaf", (0.05, width, height), (cx + sx * 0.02, cy, cz), mat_leaf))
        for sy in (-1.0, 1.0):
            parts.append(make_box(f"{name}_Jamb_{sy}", (0.09, ft, height + ft), (cx + sx * 0.04, cy + sy * (width * 0.5 + ft * 0.4), cz), mat_frame))
        parts.append(make_box(f"{name}_Lintel", (0.11, width + ft * 2.4, ft * 1.2), (cx + sx * 0.045, cy, cz + height * 0.5 + ft * 0.45), mat_frame))
        parts.append(make_box(f"{name}_Step", (0.26, width + 0.24, 0.10), (cx + sx * 0.14, cy, cz - height * 0.5 + 0.05), mat_step))


def add_corner_quoins(
    parts: list[bpy.types.Object],
    prefix: str,
    corners: list[tuple[float, float, float, float]],
    mats: dict[str, bpy.types.Material],
    courses: int = 4,
) -> None:
    """Add staggered stone corner quoins at (x, y, z0, z1) positions."""
    for ci, (cx, cy, z0, z1) in enumerate(corners):
        h = (z1 - z0) / courses
        for k in range(courses):
            zc = z0 + (k + 0.5) * h
            long_x = (k + ci) % 2 == 0
            sx = 0.24 if long_x else 0.16
            sy = 0.16 if long_x else 0.24
            mat = mats["stone_dark"] if k % 2 == 0 else mats["stone_mid"]
            parts.append(make_box(f"{prefix}_Quoin_{ci}_{k}", (sx, sy, h * 0.92), (cx, cy, zc), mat))


def add_rubble_and_moss(
    parts: list[bpy.types.Object],
    prefix: str,
    stones: list[tuple[tuple[float, float, float], tuple[float, float, float], tuple[float, float, float], str]],
    mats: dict[str, bpy.types.Material],
) -> None:
    """Add fallen rubble blocks and mossy base stones along the ground."""
    for idx, (size, loc, rot, mat_key) in enumerate(stones):
        parts.append(make_box(f"{prefix}_Rub_{idx}", size, loc, mats[mat_key], rotation=rot))


def add_eroded_chimney(
    parts: list[bpy.types.Object],
    prefix: str,
    base_pos: tuple[float, float, float],
    shaft_h: float,
    mats: dict[str, bpy.types.Material],
) -> None:
    """Build a weathered medieval stone chimney with stepped/broken top rim and dark flue."""
    bx, by, bz = base_pos
    parts.append(make_box(f"{prefix}_ChBase", (0.54, 0.56, 1.08), (bx, by, bz + 0.54), mats["stone_dark"], bevel=0.02))
    parts.append(make_box(f"{prefix}_ChShaft", (0.42, 0.44, shaft_h), (bx + 0.02, by, bz + 1.08 + shaft_h * 0.5), mats["stone_mid"], bevel=0.015))
    top_z = bz + 1.08 + shaft_h
    # Dark soot flue inside top
    parts.append(make_box(f"{prefix}_ChFlue", (0.24, 0.26, 0.14), (bx + 0.02, by, top_z - 0.02), mats["wood_charred"]))
    # Broken/stepped parapet stones around top (asymmetric erosion)
    parts.append(make_box(f"{prefix}_ChCap1", (0.46, 0.13, 0.16), (bx + 0.02, by + 0.17, top_z + 0.08), mats["stone_dark"], rotation=(0.04, -0.05, 0.0)))
    parts.append(make_box(f"{prefix}_ChCap2", (0.14, 0.44, 0.22), (bx - 0.14, by, top_z + 0.11), mats["stone_mid"], rotation=(-0.03, 0.06, 0.0)))
    parts.append(make_box(f"{prefix}_ChCap3", (0.22, 0.14, 0.10), (bx + 0.12, by - 0.16, top_z + 0.05), mats["stone_dark"], rotation=(0.06, 0.04, 0.08)))


def build_house_a(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """House A (~3.2 x 2.6 x 2.5): 2-story half-timbered house with stone base & open porch."""
    parts: list[bpy.types.Object] = []
    parts.append(make_box("A_Plinth", (3.12, 2.32, 0.16), (0.0, 0.0, 0.08), mats["stone_dark"], bevel=0.02))
    parts.append(make_box("A_StoneBase", (2.98, 2.18, 0.72), (0.0, 0.0, 0.50), mats["stone_dark"], bevel=0.025))
    parts.append(make_box("A_JettyBelt", (3.16, 2.38, 0.09), (0.0, 0.0, 0.88), mats["wood_dark"]))
    for ci, cx in enumerate((-1.25, -0.78, 0.52, 1.25)):
        parts.append(make_box(f"A_CorbelS_{ci}", (0.09, 0.14, 0.16), (cx, -1.14, 0.79), mats["wood_dark"]))
    for ci, cy in enumerate((-0.78, 0.0, 0.78)):
        parts.append(make_box(f"A_CorbelE_{ci}", (0.14, 0.09, 0.16), (1.53, cy, 0.79), mats["wood_dark"]))
    parts.append(make_box("A_UpperWall", (3.10, 2.32, 0.82), (0.0, 0.0, 1.32), mats["plaster_aged"], bevel=0.015))
    parts.append(make_gable_prism("A_GableW", 0.26, 2.32, 0.86, 1.73, mats["plaster_aged"], ridge_along_x=True, offset_x=-1.42))
    parts.append(make_gable_prism("A_GableE", 0.26, 2.32, 0.86, 1.73, mats["plaster_aged"], ridge_along_x=True, offset_x=1.42))
    add_timber_framing(parts, "A", 3.10, 2.32, 0.91, 1.73, 0.86, mats["wood_dark"], ridge_along_x=True, bays_x=3, bays_y=2, front_braces=True)
    parts.extend(
        make_roof_with_hole(
            "A", 3.10, 2.32, 1.73, 0.86, 0.26, 0.20, 0.08,
            mats["roof_slate"], mats["wood_dark"], mats["wood_charred"],
            ridge_along_x=True, hole_side=-1.0, hole_u=(-0.32, 0.26), hole_v=(0.35, 0.86),
            shingle_rows=6, add_finials=True,
        )
    )

    add_window(parts, "A_WinSL", (-0.98, -1.16, 1.34), 0.36, 0.42, "-Y", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"], mullion=True)
    add_window(parts, "A_WinSC", (0.0, -1.16, 1.36), 0.34, 0.38, "-Y", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"], mullion=True)
    add_window(parts, "A_WinSR", (0.98, -1.16, 1.34), 0.36, 0.42, "-Y", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"], mullion=True)
    add_window(parts, "A_WinE", (1.55, 0.0, 1.34), 0.38, 0.42, "+X", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"], mullion=True)
    add_window(parts, "A_WinG", (0.86, -1.09, 0.54), 0.34, 0.36, "-Y", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"], mullion=False)

    # Organic wear: diagonal wooden barricade plank on center upper window & ground window, crooked slat on roof hole
    parts.append(make_box("A_Board1", (0.46, 0.035, 0.075), (0.0, -1.21, 1.34), mats["wood_charred"], rotation=(0.0, math.radians(16.0), 0.0)))
    parts.append(make_box("A_Board2", (0.44, 0.035, 0.07), (0.86, -1.15, 0.52), mats["wood_dark"], rotation=(0.0, math.radians(-12.0), 0.0)))
    parts.append(make_beam("A_BrokenSlat", (-0.42, -0.45, 2.38), (0.12, -0.68, 2.16), 0.038, 0.045, mats["wood_charred"]))
    parts.append(make_box("A_SlipTile1", (0.28, 0.22, 0.035), (0.46, -0.86, 2.02), mats["roof_slate"], rotation=(math.radians(34.0), 0.08, 0.22)))
    parts.append(make_box("A_FallenTile", (0.24, 0.18, 0.03), (0.55, -1.36, 0.015), mats["roof_slate"], rotation=(0.0, 0.0, 0.45)))

    px = -0.25
    add_door(parts, "A_Door", (px, -1.09, 0.46), 0.48, 0.72, "-Y", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"])
    # Slightly weathered/tilted front porch posts
    parts.append(make_box("A_PorchPostL", (0.085, 0.085, 0.74), (px - 0.42, -1.56, 0.42), mats["wood_dark"], rotation=(0.02, -0.02, 0.0)))
    parts.append(make_box("A_PorchPostR", (0.085, 0.085, 0.74), (px + 0.42, -1.56, 0.42), mats["wood_dark"], rotation=(-0.03, 0.02, 0.0)))
    parts.append(make_box("A_PorchHeader", (0.98, 0.09, 0.085), (px, -1.56, 0.78), mats["wood_dark"], rotation=(0.0, 0.015, 0.0)))
    parts.append(make_box("A_PorchRoof", (1.12, 0.64, 0.065), (px, -1.36, 0.89), mats["roof_slate"], rotation=(math.radians(24.0), 0.015, 0.0)))
    parts.append(make_box("A_PorchSh1", (1.14, 0.24, 0.035), (px, -1.50, 0.85), mats["roof_slate"], rotation=(math.radians(21.0), 0.015, 0.0)))
    parts.append(make_box("A_PorchSh2", (1.14, 0.24, 0.035), (px, -1.28, 0.94), mats["roof_slate"], rotation=(math.radians(21.0), 0.015, 0.0)))
    parts.append(make_box("A_PorchDeck", (0.98, 0.52, 0.08), (px, -1.36, 0.04), mats["stone_dark"]))
    parts.append(make_box("A_PorchStep2", (0.76, 0.20, 0.06), (px, -1.70, 0.03), mats["wood_dark"], rotation=(0.0, 0.0, -0.04)))
    # Final polish: forged iron lantern bracket by porch & fallen charred beam near front rubble
    parts.append(make_box("A_IronBracket", (0.04, 0.16, 0.04), (px + 0.44, -1.62, 0.72), mats["iron_dark"]))
    parts.append(make_box("A_IronHook", (0.04, 0.04, 0.10), (px + 0.44, -1.68, 0.67), mats["iron_dark"]))
    parts.append(make_beam("A_FallenTimber", (-1.45, -1.32, 0.06), (-0.90, -1.48, 0.05), 0.065, 0.075, mats["wood_charred"]))

    add_corner_quoins(parts, "A", [(-1.49, -1.09, 0.16, 0.84), (1.49, -1.09, 0.16, 0.84), (1.49, 1.09, 0.16, 0.84)], mats, courses=4)
    add_rubble_and_moss(
        parts,
        "A",
        [
            ((0.42, 0.08, 0.16), (-1.05, -1.11, 0.34), (0.0, 0.0, 0.0), "stone_mid"),
            ((0.36, 0.08, 0.15), (0.45, -1.11, 0.26), (0.0, 0.0, 0.0), "stone_mid"),
            ((0.08, 0.44, 0.18), (1.51, -0.36, 0.38), (0.0, 0.0, 0.0), "stone_mid"),
            ((0.34, 0.26, 0.12), (-1.22, -1.28, 0.06), (0.04, -0.05, 0.28), "stone_moss"),
            ((0.26, 0.22, 0.14), (1.38, -1.26, 0.07), (-0.06, 0.08, -0.40), "stone_moss"),
            ((0.22, 0.18, 0.11), (1.68, -0.62, 0.055), (0.05, 0.10, 0.55), "stone_dark"),
            ((0.28, 0.24, 0.10), (1.64, 0.44, 0.05), (0.0, 0.04, -0.25), "stone_moss"),
            ((0.20, 0.18, 0.10), (-0.98, -1.36, 0.05), (0.08, 0.05, 0.72), "stone_mid"),
        ],
        mats,
    )

    return finalize_and_ground(parts, "outskirts_house_ruin_a")


def build_house_b(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """House B (~2.6 x 2.4 x 2.9): Narrower 2-story medieval house with prominent front gable."""
    parts: list[bpy.types.Object] = []
    parts.append(make_box("B_Plinth", (2.46, 2.60, 0.18), (0.0, 0.0, 0.09), mats["stone_dark"], bevel=0.02))
    parts.append(make_box("B_StoneBase", (2.34, 2.48, 0.78), (0.0, 0.0, 0.56), mats["stone_dark"], bevel=0.025))
    parts.append(make_box("B_JettyBelt", (2.50, 2.62, 0.09), (0.0, 0.0, 0.97), mats["wood_dark"]))
    for ci, cx in enumerate((-0.92, 0.12, 0.92)):
        parts.append(make_box(f"B_CorbelS_{ci}", (0.09, 0.14, 0.16), (cx, -1.26, 0.88), mats["wood_dark"]))
    for ci, cy in enumerate((-0.86, 0.0, 0.86)):
        parts.append(make_box(f"B_CorbelE_{ci}", (0.14, 0.09, 0.16), (1.20, cy, 0.88), mats["wood_dark"]))
    parts.append(make_box("B_UpperWall", (2.44, 2.56, 0.94), (0.0, 0.0, 1.47), mats["plaster_aged"], bevel=0.015))
    parts.append(make_gable_prism("B_GableS", 2.44, 0.26, 1.02, 1.94, mats["plaster_aged"], ridge_along_x=False))
    parts[-1].location.y = -1.15
    parts.append(make_gable_prism("B_GableN", 2.44, 0.26, 1.02, 1.94, mats["plaster_aged"], ridge_along_x=False))
    parts[-1].location.y = 1.15
    add_timber_framing(parts, "B", 2.44, 2.56, 1.00, 1.94, 1.02, mats["wood_dark"], ridge_along_x=False, bays_x=2, bays_y=3, front_braces=False)
    parts.extend(
        make_roof_with_hole(
            "B", 2.44, 2.56, 1.94, 1.02, 0.24, 0.20, 0.08,
            mats["roof_slate"], mats["wood_dark"], mats["wood_charred"],
            ridge_along_x=False, hole_side=1.0, hole_u=(-0.36, 0.24), hole_v=(0.28, 0.80),
            shingle_rows=6,
        )
    )

    add_window(parts, "B_WinSL", (-0.60, -1.28, 1.48), 0.40, 0.48, "-Y", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"], mullion=True)
    add_window(parts, "B_WinSR", (0.60, -1.28, 1.48), 0.40, 0.48, "-Y", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"], mullion=True)
    add_door(parts, "B_Door", (-0.28, -1.24, 0.50), 0.50, 0.74, "-Y", mats["stone_dark"], mats["wood_charred"], mats["stone_dark"])
    add_window(parts, "B_WinSG", (0.58, -1.24, 0.56), 0.36, 0.30, "-Y", mats["stone_dark"], mats["wood_charred"], mats["stone_dark"], mullion=False)
    add_window(parts, "B_WinE1", (1.22, -0.44, 1.48), 0.34, 0.40, "+X", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"], mullion=True)
    add_window(parts, "B_WinE2", (1.22, 0.44, 1.48), 0.34, 0.40, "+X", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"], mullion=True)
    # Final polish: small dark attic louver in triangular front gable & iron door hinge straps
    add_window(parts, "B_AtticVent", (0.0, -1.28, 2.26), 0.24, 0.28, "-Y", mats["wood_dark"], mats["wood_charred"], mats["wood_dark"], mullion=False)
    parts.append(make_box("B_DoorHinge1", (0.28, 0.03, 0.035), (-0.36, -1.28, 0.68), mats["iron_dark"]))
    parts.append(make_box("B_DoorHinge2", (0.28, 0.03, 0.035), (-0.36, -1.28, 0.34), mats["iron_dark"]))

    # Eroded stone chimney rising from -X back slope + snapped roof batten & crooked window board
    add_eroded_chimney(parts, "B", (-1.18, 0.52, 0.16), 1.82, mats)
    parts.append(make_beam("B_SnappedSlat", (0.48, -0.52, 2.66), (0.86, 0.08, 2.38), 0.04, 0.045, mats["wood_charred"]))
    parts.append(make_box("B_BoardG", (0.44, 0.035, 0.07), (0.58, -1.30, 0.56), mats["wood_dark"], rotation=(0.0, math.radians(14.0), 0.0)))
    parts.append(make_box("B_SlipTile", (0.22, 0.28, 0.035), (0.88, 0.36, 2.28), mats["roof_slate"], rotation=(0.12, math.radians(38.0), -0.18)))

    add_corner_quoins(parts, "B", [(-1.17, -1.24, 0.18, 0.92), (1.17, -1.24, 0.18, 0.92), (1.17, 1.24, 0.18, 0.92)], mats, courses=4)
    add_rubble_and_moss(
        parts,
        "B",
        [
            ((0.08, 0.46, 0.18), (1.19, -0.52, 0.42), (0.0, 0.0, 0.0), "stone_mid"),
            ((0.08, 0.42, 0.16), (1.19, 0.48, 0.62), (0.0, 0.0, 0.0), "stone_mid"),
            ((0.36, 0.24, 0.12), (-1.02, -1.42, 0.06), (0.05, -0.06, 0.35), "stone_moss"),
            ((0.28, 0.22, 0.13), (1.06, -1.40, 0.065), (-0.05, 0.07, -0.22), "stone_moss"),
            ((0.24, 0.20, 0.11), (1.36, -0.22, 0.055), (0.08, 0.04, 0.60), "stone_dark"),
            ((0.30, 0.24, 0.10), (1.34, 0.82, 0.05), (-0.04, 0.06, -0.48), "stone_moss"),
        ],
        mats,
    )

    return finalize_and_ground(parts, "outskirts_house_ruin_b")


def build_house_c(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """House C (~2.8 x 2.1 x 2.0): Stone ruined cottage with half-collapsed roof & chimney."""
    parts: list[bpy.types.Object] = []
    parts.append(make_box("C_Plinth", (2.82, 2.12, 0.18), (0.0, 0.0, 0.09), mats["stone_dark"], bevel=0.02))
    parts.append(make_box("C_StoneIntact", (1.38, 2.00, 1.02), (-0.66, 0.0, 0.68), mats["stone_dark"], bevel=0.025))
    parts.append(make_box("C_FloorRuin", (1.32, 1.88, 0.12), (0.68, 0.0, 0.22), mats["stone_dark"]))
    parts.append(make_box("C_WallS1", (0.74, 0.22, 1.00), (0.38, -0.89, 0.68), mats["stone_dark"], bevel=0.02))
    parts.append(make_box("C_WallS2", (0.64, 0.22, 0.70), (1.03, -0.89, 0.53), mats["stone_mid"], bevel=0.02))
    parts.append(make_box("C_WallN1", (0.80, 0.22, 1.02), (0.42, 0.89, 0.69), mats["stone_dark"], bevel=0.02))
    parts.append(make_box("C_WallN2", (0.60, 0.22, 0.80), (1.06, 0.89, 0.58), mats["stone_mid"], bevel=0.02))
    parts.append(make_box("C_WallE_Low", (0.24, 2.00, 0.70), (1.23, 0.0, 0.53), mats["stone_dark"], bevel=0.02))
    parts.append(make_box("C_WallE_Mid", (0.24, 1.10, 0.34), (1.23, 0.20, 1.03), mats["stone_mid"], bevel=0.02))

    parts.append(make_gable_prism("C_GableIntact", 1.38, 2.00, 0.78, 1.19, mats["plaster_aged"], ridge_along_x=True, offset_x=-0.66))
    parts.append(make_box("C_GableTieE", (0.09, 2.04, 0.09), (0.04, 0.0, 1.22), mats["wood_dark"]))
    parts.append(make_box("C_GableKingE", (0.08, 0.08, 0.74), (0.04, 0.0, 1.59), mats["wood_dark"]))
    parts.append(make_box("C_MasonryRelief1", (0.46, 0.08, 0.18), (-0.42, -1.01, 0.36), mats["stone_mid"]))
    parts.append(make_box("C_MasonryRelief2", (0.08, 0.48, 0.18), (1.36, -0.35, 0.42), mats["stone_mid"]))
    parts.extend(
        make_roof_with_hole(
            "C", 1.38, 2.00, 1.19, 0.78, 0.22, 0.16, 0.08,
            mats["roof_slate"], mats["wood_dark"], mats["wood_charred"],
            ridge_along_x=True, hole_side=-1.0, hole_u=(0.25, 0.92), hole_v=(0.22, 0.72),
            offset_x=-0.66, shingle_rows=5,
        )
    )

    add_door(parts, "C_Door", (-0.84, -1.00, 0.52), 0.46, 0.74, "-Y", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"])
    add_window(parts, "C_WinS", (-0.18, -1.00, 0.68), 0.34, 0.36, "-Y", mats["wood_dark"], mats["wood_charred"], mats["stone_dark"], mullion=False)

    # Organic wear: sagging/snapped ridge & fallen rafters leaning inside open ruin
    parts.append(make_beam("C_RidgeBroken", (-0.02, 0.0, 1.94), (0.94, 0.04, 1.82), 0.075, 0.075, mats["wood_charred"]))
    parts.append(make_beam("C_RafterS1", (0.22, 0.0, 1.90), (0.24, -0.96, 1.18), 0.06, 0.06, mats["wood_dark"]))
    parts.append(make_beam("C_RafterN1", (0.22, 0.0, 1.90), (0.20, 0.96, 1.20), 0.06, 0.06, mats["wood_dark"]))
    parts.append(make_beam("C_RafterS2", (0.62, 0.02, 1.86), (0.72, -0.70, 1.28), 0.055, 0.055, mats["wood_charred"]))
    parts.append(make_beam("C_RafterN2", (0.62, 0.02, 1.86), (0.58, 0.84, 1.22), 0.055, 0.055, mats["wood_dark"]))
    parts.append(make_beam("C_FallenBeam1", (0.14, -0.58, 0.28), (1.04, 0.42, 0.88), 0.07, 0.07, mats["wood_charred"]))
    parts.append(make_box("C_TieBeam1", (0.09, 1.96, 0.09), (0.34, 0.0, 1.20), mats["wood_dark"], rotation=(0.0, 0.0, 0.03)))
    parts.append(make_beam("C_TieBeamBroken", (0.78, -0.88, 1.18), (0.86, 0.35, 0.68), 0.08, 0.08, mats["wood_charred"]))
    parts.append(make_box("C_BoardWin", (0.42, 0.035, 0.065), (-0.18, -1.06, 0.68), mats["wood_dark"], rotation=(0.0, math.radians(-18.0), 0.0)))
    # Final polish: fallen slate roof debris inside ruined floor & protruding charred stub on east wall
    parts.append(make_box("C_FallenSlate1", (0.30, 0.22, 0.03), (0.64, -0.42, 0.30), mats["roof_slate"], rotation=(0.08, -0.12, 0.55)))
    parts.append(make_box("C_FallenSlate2", (0.26, 0.20, 0.03), (0.94, -0.10, 0.30), mats["roof_slate"], rotation=(-0.06, 0.14, -0.40)))
    parts.append(make_box("C_WallStub", (0.36, 0.08, 0.08), (1.14, 0.52, 1.12), mats["wood_charred"], rotation=(0.0, 0.12, -0.08)))

    # Eroded broken chimney on -X gable
    add_eroded_chimney(parts, "C", (-1.42, 0.18, 0.08), 0.92, mats)

    add_corner_quoins(parts, "C", [(-1.35, -1.00, 0.18, 1.14), (1.31, -0.96, 0.18, 0.86), (1.31, 0.96, 0.18, 0.96)], mats, courses=4)
    add_rubble_and_moss(
        parts,
        "C",
        [
            ((0.34, 0.26, 0.22), (0.52, -0.22, 0.36), (0.14, -0.10, 0.45), "stone_mid"),
            ((0.28, 0.24, 0.18), (0.86, 0.24, 0.34), (-0.12, 0.16, -0.35), "stone_dark"),
            ((0.26, 0.20, 0.16), (0.42, 0.42, 0.32), (0.08, 0.18, 0.80), "stone_moss"),
            ((0.36, 0.26, 0.14), (1.46, -0.68, 0.07), (0.05, -0.08, 0.30), "stone_moss"),
            ((0.26, 0.22, 0.12), (1.50, 0.18, 0.06), (-0.06, 0.10, -0.55), "stone_dark"),
            ((0.32, 0.24, 0.11), (-1.28, -1.16, 0.055), (0.04, 0.04, 0.20), "stone_moss"),
            ((0.24, 0.20, 0.12), (0.58, -1.18, 0.06), (-0.05, -0.08, 0.65), "stone_mid"),
        ],
        mats,
    )
    return finalize_and_ground(parts, "outskirts_house_ruin_c")


def optimize_and_validate_asset(
    asset: bpy.types.Object, asset_id: str, max_tris: int
) -> tuple[int, float, tuple[float, float], str]:
    """Weld doubles, auto-smooth 30 deg + weighted normals, metric UV + AO bake, and assert budgets."""
    polish_mesh_normals(asset, merge_dist=0.0005, auto_smooth_angle_deg=30.0)
    generate_consistent_uvs(asset, texel_scale=1.0, ao_uv_name="UVMap_AO", ao_margin=0.018)
    ao_png = bake_and_attach_ao(
        asset,
        ao_output_png=os.path.join(PREVIEW_DIR, "ao", f"{asset_id}_ao.png"),
        resolution=1024,
        samples=24,
        distance=1.15,
        gamma=1.45,
        ao_uv_name="UVMap_AO",
        ao_strength=0.85,
    )

    tris = triangle_count(asset)
    assert tris <= max_tris, f"{asset_id} exceeds triangle budget: {tris} > {max_tris}"

    corners = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    min_z = min(v.z for v in corners)
    cx = 0.5 * (min(v.x for v in corners) + max(v.x for v in corners))
    cy = 0.5 * (min(v.y for v in corners) + max(v.y for v in corners))
    assert abs(min_z) < 1e-3, f"{asset_id} is not grounded at Z=0 (min_z={min_z})"
    assert abs(cx) < 1e-2 and abs(cy) < 1e-2, f"{asset_id} is not XY-centered ({cx}, {cy})"
    return tris, round(min_z, 5), (round(cx, 5), round(cy, 5)), ao_png


def main() -> None:
    args = parse_args()
    builders = [
        ("outskirts_house_ruin_a", build_house_a),
        ("outskirts_house_ruin_b", build_house_b),
        ("outskirts_house_ruin_c", build_house_c),
    ]

    summary: dict[str, Any] = {"iteration": args.iter, "assets": {}}

    for asset_id, builder in builders:
        reset_scene()
        mats = build_shared_materials()
        asset = builder(mats)
        max_tris = OUTSKIRTS_MAX_TRIS["house"]
        tris, min_z, center_xy, ao_png = optimize_and_validate_asset(asset, asset_id, max_tris)
        dims = tuple(round(d, 3) for d in asset.dimensions)

        metrics = render_and_compare(
            asset=asset,
            asset_id=asset_id,
            ref_crop_path=REF_CROP,
            iteration=args.iter,
            preview_dir=PREVIEW_DIR,
            size=512,
        )

        if args.export or args.iter >= 10:
            save_blend(os.path.join(BLEND_DIR, f"{asset_id}.blend"))
            export_glb(asset, os.path.join(GLB_DIR, f"{asset_id}.glb"))

        iso = metrics["iso_vs_ref"]
        r34 = metrics["r34_vs_ref"]
        summary["assets"][asset_id] = {
            "tris": tris,
            "budget_ok": tris <= max_tris,
            "min_z": min_z,
            "center_xy": center_xy,
            "dims": dims,
            "iso_luma_delta": iso["luma_delta"],
            "iso_sat_delta": iso["sat_delta"],
            "iso_rgb_dist": iso["rgb_distance"],
            "iso_status": iso["palette_status"],
            "r34_luma_delta": r34["luma_delta"],
            "r34_sat_delta": r34["sat_delta"],
            "r34_rgb_dist": r34["rgb_distance"],
            "r34_status": r34["palette_status"],
        }

    print("ITERATION_SUMMARY_JSON:" + json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
