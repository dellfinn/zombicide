"""Procedural Blender builder for Zombicide Outskirts: Walls, Arches, Pillar & Rubble.

Usage:
    /Applications/Blender.app/Contents/MacOS/Blender --background \
        --python tools/blender-outskirts/build_walls.py -- --iter 7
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
from mathutils import Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STYLE_KIT_DIR = os.path.dirname(os.path.abspath(__file__))
if STYLE_KIT_DIR not in sys.path:
    sys.path.insert(0, STYLE_KIT_DIR)

import style_kit as sk  # noqa: E402

# Headless sandbox fallback: Metal GPU is unavailable to EEVEE in sandboxed runs,
# so switch preview renders to Cycles CPU while keeping style_kit.py unmodified.
_orig_setup_preview_rig = sk._setup_preview_rig


def _cycles_cpu_setup_preview_rig(asset: bpy.types.Object, size: int):
    center, dist, created = _orig_setup_preview_rig(asset, size)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    return center, dist, created


sk._setup_preview_rig = _cycles_cpu_setup_preview_rig

REF_CROP = os.path.join(REPO_ROOT, "references", "outskirts", "crop_walls_arches.png")
PREVIEW_DIR = os.path.join(REPO_ROOT, "tools", "blender-outskirts", "previews")
BLEND_DIR = os.path.join(REPO_ROOT, "tools", "blender-outskirts", "blend")
GLB_DIR = os.path.join(REPO_ROOT, "apps", "web", "public", "models", "outskirts")


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--iter", type=int, default=7, help="Iteration number (1..10+)")
    return parser.parse_args(argv)


def add_box(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    bevel: float = 0.0,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel > 0.0:
        sk.apply_bevel(obj, width=bevel, segments=1)
    return obj


def add_chipped_stone(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    seed: int = 1,
    chip: float = 0.14,
    bevel: float = 0.016,
) -> bpy.types.Object:
    """Create an angular, chipped stone block with deterministic vertex perturbation."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for idx, v in enumerate(bm.verts):
        h1 = math.sin((seed * 31.7 + idx * 17.3) * 1.618)
        h2 = math.cos((seed * 19.1 + idx * 29.7) * 1.414)
        h3 = math.sin((seed * 43.3 + idx * 11.9) * 2.236)
        v.co.x = v.co.x * sx * (1.0 + chip * h1)
        v.co.y = v.co.y * sy * (1.0 + chip * h2)
        v.co.z = v.co.z * sz * (1.0 + chip * 0.7 * h3)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    if bevel > 0.0:
        sk.apply_bevel(obj, width=bevel, segments=1)
    return obj


def add_voussoir(
    name: str,
    inner_r: float,
    outer_r: float,
    angle_start: float,
    angle_end: float,
    depth: float,
    center_z: float,
    mat: bpy.types.Material,
    y_offset: float = 0.0,
    bevel: float = 0.016,
) -> bpy.types.Object:
    """Create a wedge-shaped radial arch stone (voussoir) in the XZ plane."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    hy = depth * 0.5
    p_in_0 = (inner_r * math.cos(angle_start), y_offset - hy, center_z + inner_r * math.sin(angle_start))
    p_in_1 = (inner_r * math.cos(angle_end), y_offset - hy, center_z + inner_r * math.sin(angle_end))
    p_out_1 = (outer_r * math.cos(angle_end), y_offset - hy, center_z + outer_r * math.sin(angle_end))
    p_out_0 = (outer_r * math.cos(angle_start), y_offset - hy, center_z + outer_r * math.sin(angle_start))

    p_in_0_b = (p_in_0[0], y_offset + hy, p_in_0[2])
    p_in_1_b = (p_in_1[0], y_offset + hy, p_in_1[2])
    p_out_1_b = (p_out_1[0], y_offset + hy, p_out_1[2])
    p_out_0_b = (p_out_0[0], y_offset + hy, p_out_0[2])

    verts = [bm.verts.new(p) for p in (p_in_0, p_in_1, p_out_1, p_out_0, p_in_0_b, p_in_1_b, p_out_1_b, p_out_0_b)]
    bm.faces.new((verts[0], verts[1], verts[2], verts[3]))
    bm.faces.new((verts[7], verts[6], verts[5], verts[4]))
    bm.faces.new((verts[0], verts[4], verts[5], verts[1]))
    bm.faces.new((verts[3], verts[2], verts[6], verts[7]))
    bm.faces.new((verts[0], verts[3], verts[7], verts[4]))
    bm.faces.new((verts[1], verts[5], verts[6], verts[2]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if bevel > 0.0:
        sk.apply_bevel(obj, width=bevel, segments=1)
    return obj


def build_wall_broken(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Iter 7: Stepped broken wall with moss at base/crevices & foot rubble (~3.45 x 0.90 x 1.45)."""
    parts: list[bpy.types.Object] = []

    c0_specs = [
        (-1.35, -0.02, 0.70, 0.68, 0.36, (0.0, 0.5, 0.8), "stone_moss"),
        (-0.63, 0.025, 0.72, 0.64, 0.37, (0.0, -0.4, -0.6), "stone_dark"),
        (0.09, -0.02, 0.68, 0.67, 0.35, (0.3, 0.2, 0.5), "stone_moss"),
        (0.79, 0.02, 0.68, 0.63, 0.36, (-0.3, -0.5, -0.8), "stone_mid"),
        (1.42, -0.015, 0.56, 0.60, 0.33, (0.5, 1.2, 1.4), "stone_dark"),
    ]
    for i, (x, yo, w, d, h, rdeg, m) in enumerate(c0_specs):
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_box(f"Wall_C0_{i}", (w - 0.02, d, h), (x, yo, h * 0.5), mats[m], rot=rot, bevel=0.026))

    c1_specs = [
        (-1.42, 0.03, 0.56, 0.64, 0.36, (0.4, -0.6, -1.0), "stone_mid"),
        (-0.78, -0.03, 0.68, 0.58, 0.35, (-0.3, 0.4, 0.7), "stone_dark"),
        (-0.08, 0.035, 0.68, 0.63, 0.37, (0.2, -0.5, -0.5), "stone_mid"),
        (0.62, -0.025, 0.68, 0.59, 0.36, (-0.4, 0.6, 0.9), "stone_dark"),
        (1.20, 0.02, 0.48, 0.56, 0.31, (0.8, 2.2, -1.6), "stone_mid"),
    ]
    for i, (x, yo, w, d, h, rdeg, m) in enumerate(c1_specs):
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_box(f"Wall_C1_{i}", (w - 0.02, d, h), (x, yo, 0.35 + h * 0.5), mats[m], rot=rot, bevel=0.026))

    c2_specs = [
        (-1.28, -0.025, 0.66, 0.61, 0.36, (0.0, 0.6, 1.1), "stone_dark"),
        (-0.56, 0.03, 0.70, 0.57, 0.35, (0.5, -0.4, -0.8), "stone_mid"),
        (0.14, -0.03, 0.64, 0.60, 0.36, (-0.6, 0.8, 1.2), "stone_dark"),
        (0.75, 0.02, 0.52, 0.54, 0.30, (1.0, 2.6, -1.8), "stone_mid"),
    ]
    for i, (x, yo, w, d, h, rdeg, m) in enumerate(c2_specs):
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_box(f"Wall_C2_{i}", (w - 0.02, d, h), (x, yo, 0.70 + h * 0.5), mats[m], rot=rot, bevel=0.026))

    c3_specs = [
        (-1.34, 0.02, 0.54, 0.58, 0.38, (-0.5, -1.0, 1.4), "stone_mid"),
        (-0.60, -0.025, 0.58, 0.55, 0.34, (0.6, 1.4, -1.2), "stone_dark"),
        (0.15, 0.02, 0.42, 0.52, 0.27, (-1.0, 2.5, 2.0), "stone_mid"),
    ]
    for i, (x, yo, w, d, h, rdeg, m) in enumerate(c3_specs):
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_box(f"Wall_C3_{i}", (w - 0.02, d, h), (x, yo, 1.05 + h * 0.5), mats[m], rot=rot, bevel=0.026))

    parts.append(
        add_box(
            "Wall_Quoin_L",
            (0.32, 0.72, 0.66),
            (-1.60, -0.02, 0.33),
            mats["stone_dark"],
            rot=(0.0, math.radians(-0.8), math.radians(1.0)),
            bevel=0.022,
        )
    )

    # Foot rubble & mossy fallen stones grounding the broken wall
    wall_debris = [
        ((0.36, 0.28, 0.18), (1.36, -0.36, 0.09), (8, -14, 24), 21, "stone_dark"),
        ((0.28, 0.22, 0.15), (0.98, -0.44, 0.07), (-10, 12, -32), 22, "stone_mid"),
        ((0.32, 0.26, 0.16), (1.58, 0.12, 0.08), (12, 8, 42), 23, "stone_moss"),
        ((0.26, 0.20, 0.13), (-0.42, -0.42, 0.06), (-6, -10, 18), 24, "stone_moss"),
        ((0.24, 0.20, 0.12), (0.35, 0.42, 0.06), (14, -8, -40), 25, "stone_dark"),
        ((0.22, 0.18, 0.11), (-1.12, -0.44, 0.05), (-8, 15, 28), 26, "stone_mid"),
    ]
    for i, (sz, loc, rdeg, seed, mkey) in enumerate(wall_debris):
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_chipped_stone(f"Wall_Debris_{i}", sz, loc, mats[mkey], rot=rot, seed=seed, chip=0.16, bevel=0.012))

    return sk.finalize_and_ground(parts, "outskirts_wall_broken")


def build_arch_ruin(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Iter 7: Romanesque ruined arch with moss on base/crevices & foot rubble + leaning timber."""
    parts: list[bpy.types.Object] = []

    pier_courses = [
        (0.00, 0.34, 0.92, 0.80, -0.02, "stone_moss"),
        (0.34, 0.34, 0.84, 0.72, 0.025, "stone_mid"),
        (0.68, 0.34, 0.87, 0.76, -0.02, "stone_dark"),
        (1.02, 0.16, 0.94, 0.82, 0.015, "stone_mid"),
    ]
    for side, sx in (("L", -1.125), ("R", 1.125)):
        sign = -1.0 if side == "L" else 1.0
        for i, (z0, h, w, d, yo, mkey) in enumerate(pier_courses):
            if i == 0:
                mat_key = "stone_moss" if side == "L" else "stone_dark"
            else:
                mat_key = mkey if (side == "L" or i % 2 == 0) else ("stone_dark" if mkey == "stone_mid" else "stone_mid")
            rot = (0.0, math.radians(0.4 * sign * (i % 2 - 0.5)), math.radians(0.7 * sign))
            parts.append(
                add_box(
                    f"Arch_Pier_{side}_{i}",
                    (w, d, h),
                    (sx, yo * sign, z0 + h * 0.5),
                    mats[mat_key],
                    rot=rot,
                    bevel=0.018,
                )
            )

    n_voussoirs = 9
    center_z = 1.18
    inner_r = 0.70
    for i in range(n_voussoirs):
        a0 = math.pi * (i / n_voussoirs)
        a1 = math.pi * ((i + 1) / n_voussoirs)
        is_keystone = i == n_voussoirs // 2
        outer_r = 1.16 if is_keystone else (1.09 if i % 2 == 0 else 1.03)
        depth = 0.82 if is_keystone else (0.78 if i % 2 == 0 else 0.72)
        y_off = -0.025 if is_keystone else (0.02 if i % 2 == 0 else -0.015)
        mat = mats["stone_mid"] if (i % 2 == 0 or is_keystone) else mats["stone_dark"]
        gap = 0.014
        parts.append(
            add_voussoir(
                f"Arch_Voussoir_{i}",
                inner_r=inner_r,
                outer_r=outer_r,
                angle_start=a0 + gap,
                angle_end=a1 - gap,
                depth=depth,
                center_z=center_z,
                mat=mat,
                y_offset=y_off,
                bevel=0.016,
            )
        )

    spandrel_blocks = [
        ("Arch_Sp_L1", (0.58, 0.74, 0.42), (-1.24, 0.025, 1.39), (0.0, -0.6, 0.8), "stone_dark"),
        ("Arch_Sp_L2", (0.52, 0.68, 0.36), (-1.18, -0.025, 1.78), (0.4, 0.8, -1.0), "stone_mid"),
        ("Arch_Sp_L3", (0.58, 0.70, 0.30), (-0.86, 0.02, 2.11), (-0.6, 1.4, 1.2), "stone_dark"),
        ("Arch_Crown_L", (0.54, 0.66, 0.24), (-0.42, -0.02, 2.27), (0.8, -1.6, -1.5), "stone_mid"),
        ("Arch_Sp_R1", (0.58, 0.74, 0.42), (1.24, -0.02, 1.39), (0.0, 0.7, -0.9), "stone_mid"),
        ("Arch_Sp_R2", (0.46, 0.68, 0.32), (1.16, 0.025, 1.76), (-0.5, 1.8, 1.4), "stone_dark"),
        ("Arch_Crown_R", (0.46, 0.64, 0.24), (0.68, -0.02, 2.12), (0.9, 2.2, -1.2), "stone_mid"),
        ("Arch_Stub_R", (0.36, 0.62, 0.44), (1.62, 0.0, 0.22), (0.0, 1.0, -1.2), "stone_moss"),
    ]
    for name, sz, loc, rdeg, mkey in spandrel_blocks:
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_box(name, sz, loc, mats[mkey], rot=rot, bevel=0.018))

    # Foot rubble & leaning broken charred plank matching crop_walls_arches.png
    arch_debris = [
        ((0.34, 0.28, 0.18), (0.86, -0.48, 0.09), (10, -12, 28), 31, "stone_moss"),
        ((0.28, 0.24, 0.15), (1.38, -0.44, 0.07), (-8, 14, -22), 32, "stone_dark"),
        ((0.30, 0.22, 0.16), (-1.42, -0.45, 0.08), (12, 8, 35), 33, "stone_mid"),
        ((0.24, 0.20, 0.13), (-0.82, 0.46, 0.06), (-10, -12, -18), 34, "stone_moss"),
        ((0.26, 0.20, 0.14), (1.44, 0.38, 0.07), (8, -15, 45), 35, "stone_dark"),
    ]
    for i, (sz, loc, rdeg, seed, mkey) in enumerate(arch_debris):
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_chipped_stone(f"Arch_Debris_{i}", sz, loc, mats[mkey], rot=rot, seed=seed, chip=0.16, bevel=0.012))

    parts.append(
        add_box(
            "Arch_Timber_Lean",
            (0.11, 0.13, 0.88),
            (0.92, -0.52, 0.38),
            mats["wood_charred"],
            rot=(math.radians(24), math.radians(-18), math.radians(15)),
            bevel=0.01,
        )
    )

    return sk.finalize_and_ground(parts, "outskirts_arch_ruin")


def build_pillar(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Iter 7: Eroded stone pillar with mossy base, buttress, chipped crown & fallen stones."""
    parts: list[bpy.types.Object] = []

    parts.append(add_box("Pillar_Plinth0", (0.82, 0.82, 0.22), (0.0, 0.0, 0.11), mats["stone_moss"], rot=(0.0, 0.0, math.radians(0.8)), bevel=0.022))
    parts.append(add_box("Pillar_Plinth1", (0.72, 0.72, 0.18), (0.01, -0.01, 0.31), mats["stone_dark"], rot=(0.0, 0.0, math.radians(-0.6)), bevel=0.02))

    # Buttress moved to +X face so it reads clearly in GameTable3D isometric (+X, -Y) camera
    parts.append(add_box("Pillar_Buttress_Low", (0.28, 0.44, 0.56), (0.31, -0.02, 0.50), mats["stone_dark"], rot=(0.0, math.radians(5.0), 0.0), bevel=0.02))
    parts.append(add_box("Pillar_Buttress_Top", (0.22, 0.38, 0.36), (0.28, 0.01, 0.90), mats["stone_mid"], rot=(0.0, math.radians(12.0), math.radians(-1.0)), bevel=0.018))
    parts.append(add_box("Pillar_Moss_Crevice", (0.26, 0.40, 0.14), (0.32, -0.02, 0.26), mats["stone_moss"], rot=(0.0, math.radians(3.0), 0.0), bevel=0.014))

    shaft_courses = [
        (0.40, 0.29, 0.60, 0.62, 0.015, 0.015, (0.4, -0.5, 1.0), "stone_dark"),
        (0.69, 0.29, 0.63, 0.58, -0.015, -0.015, (-0.3, 0.6, -1.2), "stone_mid"),
        (0.98, 0.29, 0.58, 0.61, 0.02, 0.01, (0.5, -0.4, 0.8), "stone_dark"),
        (1.27, 0.29, 0.61, 0.57, -0.01, -0.02, (-0.6, 0.8, -1.4), "stone_mid"),
    ]
    for i, (z0, h, w, d, xo, yo, rdeg, m) in enumerate(shaft_courses):
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_box(f"Pillar_Shaft_{i}", (w, d, h - 0.015), (xo, yo, z0 + h * 0.5), mats[m], rot=rot, bevel=0.02))

    parts.append(add_box("Pillar_Collar_A", (0.70, 0.40, 0.14), (0.0, 0.14, 1.62), mats["stone_dark"], rot=(math.radians(1.0), 0.0, math.radians(0.8)), bevel=0.018))
    parts.append(add_box("Pillar_Collar_B", (0.46, 0.34, 0.13), (-0.10, -0.17, 1.61), mats["stone_mid"], rot=(math.radians(-1.2), math.radians(1.5), 0.0), bevel=0.018))

    parts.append(add_box("Pillar_Cap_High", (0.38, 0.42, 0.24), (-0.12, 0.10, 1.79), mats["stone_mid"], rot=(math.radians(2.0), math.radians(-2.5), math.radians(3.0)), bevel=0.018))
    parts.append(add_box("Pillar_Cap_Mid", (0.32, 0.36, 0.16), (0.16, 0.08, 1.75), mats["stone_dark"], rot=(math.radians(-3.0), math.radians(3.5), math.radians(-2.0)), bevel=0.018))
    parts.append(add_box("Pillar_Cap_Chip", (0.28, 0.26, 0.11), (-0.08, -0.14, 1.72), mats["stone_dark"], rot=(math.radians(4.0), math.radians(5.0), math.radians(-6.0)), bevel=0.015))

    # Fallen chips & mossy stones around plinth
    pillar_debris = [
        ((0.26, 0.20, 0.14), (0.46, -0.34, 0.07), (10, -14, 24), 41, "stone_mid"),
        ((0.22, 0.18, 0.11), (0.36, 0.42, 0.05), (-8, 12, -30), 42, "stone_moss"),
        ((0.24, 0.18, 0.12), (-0.42, -0.38, 0.06), (12, 8, 42), 43, "stone_dark"),
        ((0.19, 0.16, 0.10), (0.12, -0.48, 0.05), (-10, -10, 15), 44, "stone_moss"),
    ]
    for i, (sz, loc, rdeg, seed, mkey) in enumerate(pillar_debris):
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_chipped_stone(f"Pillar_Debris_{i}", sz, loc, mats[mkey], rot=rot, seed=seed, chip=0.16, bevel=0.012))

    return sk.finalize_and_ground(parts, "outskirts_pillar")


def build_rubble(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Iter 7: Organic pile of angular fallen stones, mossy edges & charred beams (~1.95 x 1.50 x 0.62)."""
    parts: list[bpy.types.Object] = []

    stones = [
        ((0.68, 0.56, 0.24), (-0.18, 0.06, 0.11), (4, -6, 18), 1, "stone_dark"),
        ((0.62, 0.52, 0.22), (0.34, -0.10, 0.10), (-5, 8, -24), 2, "stone_mid"),
        ((0.54, 0.46, 0.20), (-0.58, -0.22, 0.09), (6, 10, 35), 3, "stone_moss"),
        ((0.50, 0.42, 0.19), (0.58, 0.26, 0.08), (-8, -5, 52), 4, "stone_dark"),
        ((0.46, 0.44, 0.18), (-0.36, 0.44, 0.08), (7, -9, -15), 5, "stone_moss"),
        ((0.44, 0.38, 0.17), (0.04, -0.46, 0.08), (-6, 7, 28), 6, "stone_dark"),
        ((0.52, 0.38, 0.28), (-0.12, 0.04, 0.29), (14, -18, 22), 7, "stone_mid"),
        ((0.44, 0.34, 0.25), (0.24, 0.12, 0.25), (-12, 16, -38), 8, "stone_dark"),
        ((0.38, 0.30, 0.22), (-0.34, -0.08, 0.23), (18, 12, 48), 9, "stone_mid"),
        ((0.34, 0.28, 0.20), (0.02, -0.18, 0.21), (-16, -10, 12), 10, "stone_dark"),
        ((0.32, 0.26, 0.20), (-0.06, 0.08, 0.43), (20, -12, -30), 11, "stone_mid"),
        ((0.30, 0.24, 0.14), (-0.80, 0.12, 0.06), (8, -12, 40), 12, "stone_moss"),
        ((0.28, 0.22, 0.13), (0.82, -0.18, 0.06), (-10, 14, -22), 13, "stone_dark"),
        ((0.26, 0.22, 0.12), (0.44, -0.52, 0.05), (12, 8, 65), 14, "stone_moss"),
        ((0.24, 0.20, 0.12), (-0.64, 0.42, 0.05), (-14, -8, -45), 15, "stone_dark"),
        ((0.22, 0.18, 0.11), (0.18, 0.56, 0.05), (9, 11, 15), 16, "stone_mid"),
        ((0.24, 0.20, 0.12), (-0.28, -0.56, 0.05), (-8, -15, 32), 17, "stone_dark"),
        ((0.22, 0.18, 0.11), (0.62, -0.38, 0.05), (10, -10, -18), 18, "stone_moss"),
        ((0.20, 0.16, 0.10), (-0.72, -0.44, 0.05), (-12, 14, 50), 19, "stone_mid"),
    ]
    # Harmonized bevel pass & crown stone height calibration in rubble
    # (Rubble_Stone_10 lowered to z=0.37 so total rubble height hits ~0.60m)
    stones[10] = ((0.32, 0.26, 0.18), (-0.06, 0.08, 0.37), (16, -10, -30), 11, "stone_mid")
    for i, (sz, loc, rdeg, seed, mkey) in enumerate(stones):
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_chipped_stone(f"Rubble_Stone_{i}", sz, loc, mats[mkey], rot=rot, seed=seed, chip=0.16, bevel=0.016))

    # Charred broken beams calibrated so total height stays ~0.60m
    beams = [
        ("Rubble_Beam_A", (1.20, 0.13, 0.11), (0.14, -0.06, 0.27), (5, -12, 34), "wood_charred"),
        ("Rubble_Beam_B", (0.88, 0.11, 0.09), (-0.26, 0.18, 0.24), (-6, 11, -42), "wood_charred"),
        ("Rubble_Plank_C", (0.76, 0.15, 0.05), (0.32, 0.22, 0.18), (10, -8, 68), "wood_dark"),
    ]
    for name, sz, loc, rdeg, mkey in beams:
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_box(name, sz, loc, mats[mkey], rot=rot, bevel=0.012))

    return sk.finalize_and_ground(parts, "outskirts_rubble")


BUILDERS = [
    ("outskirts_wall_broken", build_wall_broken),
    ("outskirts_arch_ruin", build_arch_ruin),
    ("outskirts_pillar", build_pillar),
    ("outskirts_rubble", build_rubble),
]


def get_dims(asset: bpy.types.Object) -> tuple[float, float, float]:
    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    dx = max(v.x for v in bbox) - min(v.x for v in bbox)
    dy = max(v.y for v in bbox) - min(v.y for v in bbox)
    dz = max(v.z for v in bbox) - min(v.z for v in bbox)
    return (round(dx, 3), round(dy, 3), round(dz, 3))


def main() -> None:
    args = parse_args()
    iteration = args.iter
    max_tris = sk.OUTSKIRTS_MAX_TRIS["wall"]
    summary: dict[str, Any] = {"iteration": iteration, "max_tris_budget": max_tris, "assets": {}}

    for asset_id, builder in BUILDERS:
        sk.reset_scene()
        mats = sk.build_shared_materials()
        asset = builder(mats)
        sk.polish_mesh_normals(asset, merge_dist=0.0005, auto_smooth_angle_deg=30.0)
        sk.generate_consistent_uvs(asset, texel_scale=1.0, ao_uv_name="UVMap_AO", ao_margin=0.018)
        sk.bake_and_attach_ao(
            asset,
            ao_output_png=os.path.join(PREVIEW_DIR, "ao", f"{asset_id}_ao.png"),
            resolution=1024,
            samples=24,
            distance=1.15,
            gamma=1.45,
            ao_uv_name="UVMap_AO",
            ao_strength=0.85,
        )
        tris = sk.triangle_count(asset)
        assert tris <= max_tris, f"{asset_id} exceeded triangle budget: {tris} > {max_tris}"
        bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
        min_z = min(v.z for v in bbox)
        assert abs(min_z) < 1e-4, f"{asset_id} base not grounded at Z=0: min_z={min_z}"
        dims = get_dims(asset)

        blend_path = os.path.join(BLEND_DIR, f"{asset_id}.blend")
        glb_path = os.path.join(GLB_DIR, f"{asset_id}.glb")
        sk.save_blend(blend_path)
        sk.export_glb(asset, glb_path)

        metrics = sk.render_and_compare(
            asset,
            asset_id,
            REF_CROP,
            iteration=iteration,
            preview_dir=PREVIEW_DIR,
            size=512,
        )
        assert metrics["iso_vs_ref"]["palette_status"] == "PASS", f"{asset_id} iso palette failed"
        assert metrics["r34_vs_ref"]["palette_status"] == "PASS", f"{asset_id} r34 palette failed"
        summary["assets"][asset_id] = {
            "tris": tris,
            "dims_xyz": dims,
            "iso_vs_ref": {
                "luma_delta": metrics["iso_vs_ref"]["luma_delta"],
                "sat_delta": metrics["iso_vs_ref"]["sat_delta"],
                "rgb_distance": metrics["iso_vs_ref"]["rgb_distance"],
                "palette_status": metrics["iso_vs_ref"]["palette_status"],
            },
            "r34_vs_ref": {
                "luma_delta": metrics["r34_vs_ref"]["luma_delta"],
                "sat_delta": metrics["r34_vs_ref"]["sat_delta"],
                "rgb_distance": metrics["r34_vs_ref"]["rgb_distance"],
                "palette_status": metrics["r34_vs_ref"]["palette_status"],
            },
        }
        print(
            f"[{asset_id}] iter={iteration:02d} tris={tris} dims={dims} "
            f"iso={metrics['iso_vs_ref']['palette_status']} "
            f"(dL={metrics['iso_vs_ref']['luma_delta']}, dS={metrics['iso_vs_ref']['sat_delta']}, rgb={metrics['iso_vs_ref']['rgb_distance']})"
        )

    print("=== ITERATION_SUMMARY_JSON ===")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
