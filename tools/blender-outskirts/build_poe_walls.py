"""Procedural Blender 5.3 builder for the 5 Path of Exile / Outskirts Wall assets.

Built directly from the 5 concept references in references/outskirts/walls/:
  1. outskirts_wall_barricade     - Breached fortification wall with timber barricade & stakes
  2. outskirts_wall_portcullis    - Ruined gothic archway with broken rusted iron portcullis
  3. outskirts_wall_ossuary       - Cemetery & ossuary wall with gothic pillars, iron spears & skull niche
  4. outskirts_wall_watchtower    - Fortified buttressed watchtower wall with brazier, chains & notice
  5. outskirts_wall_cottage_ruin  - Ruined half-timbered medieval cottage wall with boarded gothic window

Usage:
    /Applications/Blender.app/Contents/MacOS/Blender --background \
        --python tools/blender-outskirts/build_poe_walls.py -- --iter 1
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

# Headless Cycles CPU fallback for consistent AO baking and preview rendering
_orig_setup_preview_rig = sk._setup_preview_rig


def _cycles_cpu_setup_preview_rig(asset: bpy.types.Object, size: int):
    center, dist, created = _orig_setup_preview_rig(asset, size)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    return center, dist, created


sk._setup_preview_rig = _cycles_cpu_setup_preview_rig

REF_DIR = os.path.join(REPO_ROOT, "references", "outskirts", "walls")
REF_FALLBACK = os.path.join(REPO_ROOT, "references", "outskirts", "crop_walls_arches.png")
PREVIEW_DIR = os.path.join(REPO_ROOT, "tools", "blender-outskirts", "previews")
BLEND_DIR = os.path.join(REPO_ROOT, "tools", "blender-outskirts", "blend")
GLB_DIR = os.path.join(REPO_ROOT, "apps", "web", "public", "models", "outskirts")

POE_WALL_MAX_TRIS = 2600


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--iter", type=int, default=1, help="Iteration number")
    parser.add_argument(
        "--only",
        type=str,
        default="",
        help="Optional comma-separated subset of asset IDs to build",
    )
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


def add_cylinder(
    name: str,
    radius: float,
    depth: float,
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    vertices: int = 6,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=depth,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_cone(
    name: str,
    radius1: float,
    radius2: float,
    depth: float,
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    vertices: int = 5,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_chipped_stone(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    seed: int = 1,
    chip: float = 0.14,
    bevel: float = 0.0,
) -> bpy.types.Object:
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


def add_pointed_voussoir(
    name: str,
    center_x: float,
    center_z: float,
    inner_r: float,
    outer_r: float,
    a0: float,
    a1: float,
    depth: float,
    mat: bpy.types.Material,
    y_offset: float = 0.0,
    bevel: float = 0.012,
) -> bpy.types.Object:
    """Wedge-shaped gothic arch voussoir centered at (center_x, center_z)."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    hy = depth * 0.5
    pts_f = [
        (center_x + inner_r * math.cos(a0), y_offset - hy, center_z + inner_r * math.sin(a0)),
        (center_x + inner_r * math.cos(a1), y_offset - hy, center_z + inner_r * math.sin(a1)),
        (center_x + outer_r * math.cos(a1), y_offset - hy, center_z + outer_r * math.sin(a1)),
        (center_x + outer_r * math.cos(a0), y_offset - hy, center_z + outer_r * math.sin(a0)),
    ]
    pts_b = [(p[0], y_offset + hy, p[2]) for p in pts_f]
    verts = [bm.verts.new(p) for p in (*pts_f, *pts_b)]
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


# =============================================================================
# 1. BREACHED FORTIFICATION WALL WITH TIMBER BARRICADE & DEFENSIVE STAKES
# =============================================================================
def build_wall_barricade(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    parts: list[bpy.types.Object] = []

    # Left and right crenellated stone bastion flanks
    for side, sx in (("L", -1.32), ("R", 1.32)):
        sign = -1.0 if side == "L" else 1.0
        # Stepped ashlar courses with jagged inner breach edge
        courses = [
            (0.00, 0.36, 1.02, 0.84, "stone_moss"),
            (0.36, 0.36, 0.96, 0.80, "stone_dark"),
            (0.72, 0.36, 0.90, 0.78, "stone_mid"),
            (1.08, 0.34, 0.84, 0.76, "stone_dark"),
        ]
        for i, (z0, h, w, d, mkey) in enumerate(courses):
            # Shift slightly outward on upper courses to create stepped breach profile
            cx = sx + sign * (i * 0.045)
            yo = 0.015 if i % 2 == 0 else -0.015
            rot = (0.0, math.radians(0.4 * sign), math.radians(0.6 * (1 if i % 2 == 0 else -1)))
            parts.append(
                add_box(
                    f"Bar_Wall_{side}_{i}",
                    (w, d, h - 0.012),
                    (cx, yo, z0 + h * 0.5),
                    mats[mkey],
                    rot=rot,
                    bevel=0.018,
                )
            )
            # Corner quoin accent block
            parts.append(
                add_box(
                    f"Bar_Quoin_{side}_{i}",
                    (0.24, d + 0.04, h - 0.02),
                    (sx + sign * 0.44, 0.0, z0 + h * 0.5),
                    mats["stone_mid" if i % 2 == 0 else "stone_dark"],
                    bevel=0.014,
                )
            )

        # Parapet ledge + 3 crenellation merlons (front & back)
        parapet_x = sx + sign * 0.14
        parts.append(
            add_box(
                f"Bar_Parapet_{side}",
                (0.92, 0.88, 0.12),
                (parapet_x, 0.0, 1.48),
                mats["stone_mid"],
                bevel=0.014,
            )
        )
        for mi, mx_off in enumerate((-0.28, 0.04, 0.32)):
            for fy, y_off in (("F", -0.32), ("B", 0.32)):
                if mi == 0 and side == "R" and fy == "F":
                    continue  # chipped missing merlon near breach
                parts.append(
                    add_box(
                        f"Bar_Merlon_{side}_{fy}_{mi}",
                        (0.22, 0.22, 0.24),
                        (parapet_x + mx_off * (-sign), y_off, 1.65),
                        mats["stone_dark" if (mi + (0 if fy == "F" else 1)) % 2 == 0 else "stone_mid"],
                        rot=(0.0, math.radians(1.5 * (mi - 1)), math.radians(1.2)),
                        bevel=0.014,
                    )
                )

    # Central improvised timber barricade filling the breach
    plank_specs = [
        (-0.72, 1.52, 0.14, 0.08, 3.0, "wood_dark"),
        (-0.56, 1.66, 0.13, 0.08, -2.5, "wood_charred"),
        (-0.40, 1.44, 0.15, 0.08, 1.8, "wood_dark"),
        (-0.24, 1.72, 0.14, 0.08, -1.2, "wood_dark"),
        (-0.08, 1.38, 0.14, 0.08, 4.0, "wood_charred"),
        (0.08, 1.56, 0.15, 0.08, -3.2, "wood_dark"),
        (0.24, 1.68, 0.13, 0.08, 2.2, "wood_dark"),
        (0.40, 1.46, 0.14, 0.08, -1.8, "wood_charred"),
        (0.56, 1.62, 0.14, 0.08, 3.5, "wood_dark"),
        (0.72, 1.42, 0.13, 0.08, -4.0, "wood_dark"),
    ]
    for i, (px, ph, pw, pd, tilt, mkey) in enumerate(plank_specs):
        parts.append(
            add_box(
                f"Bar_Plank_{i}",
                (pw, pd, ph),
                (px, (i % 3 - 1) * 0.03, ph * 0.5),
                mats[mkey],
                rot=(math.radians((i % 2 - 0.5) * 3.0), math.radians(tilt), 0.0),
            )
        )
        # Sharpened tip on taller barricade poles
        if i % 2 == 1:
            parts.append(
                add_cone(
                    f"Bar_PlankTip_{i}",
                    pw * 0.45,
                    0.01,
                    0.22,
                    (px, (i % 3 - 1) * 0.03, ph + 0.10),
                    mats[mkey],
                    rot=(0.0, math.radians(tilt), 0.0),
                    vertices=4,
                )
            )

    # Diagonal & horizontal cross-braces + iron straps
    braces = [
        ("Bar_Cross_A", (1.62, 0.08, 0.13), (0.0, -0.09, 0.46), (0.0, math.radians(7.5), 0.0), "wood_dark"),
        ("Bar_Cross_B", (1.58, 0.08, 0.13), (0.0, -0.10, 0.94), (0.0, math.radians(-11.0), 0.0), "wood_charred"),
        ("Bar_Cross_C", (1.36, 0.07, 0.11), (-0.06, -0.11, 0.70), (0.0, math.radians(24.0), 0.0), "wood_dark"),
        ("Bar_Cross_Back", (1.64, 0.10, 0.12), (0.0, 0.12, 1.12), (0.0, math.radians(-3.0), 0.0), "wood_charred"),
        ("Bar_Strap_A", (1.50, 0.10, 0.05), (0.0, -0.09, 1.18), (0.0, math.radians(-5.0), 0.0), "iron_dark"),
    ]
    for name, sz, loc, rot, mkey in braces:
        parts.append(add_box(name, sz, loc, mats[mkey], rot=rot))

    # Defensive sharpened wooden stakes (cheval-de-frise) along front face
    parts.append(
        add_box(
            "Bar_StakeBeam_L",
            (1.18, 0.09, 0.09),
            (-0.78, -0.62, 0.24),
            mats["wood_charred"],
            rot=(0.0, math.radians(4.0), math.radians(-8.0)),
        )
    )
    parts.append(
        add_box(
            "Bar_StakeBeam_R",
            (1.18, 0.09, 0.09),
            (0.80, -0.60, 0.24),
            mats["wood_charred"],
            rot=(0.0, math.radians(-3.0), math.radians(7.0)),
        )
    )
    stake_xs = [-1.22, -0.96, -0.70, -0.44, 0.44, 0.70, 0.96, 1.22]
    for i, sx in enumerate(stake_xs):
        parts.append(
            add_cone(
                f"Bar_Stake_{i}",
                0.045,
                0.008,
                0.78,
                (sx, -0.64, 0.30),
                mats["wood_dark" if i % 2 == 0 else "wood_charred"],
                rot=(math.radians(-42.0), math.radians((i % 3 - 1) * 6.0), 0.0),
                vertices=5,
            )
        )

    # Fallen breach rubble at the base
    debris = [
        ((0.32, 0.24, 0.16), (-0.42, -0.42, 0.08), (10, -14, 24), 101, "stone_dark"),
        ((0.28, 0.22, 0.14), (0.14, -0.46, 0.07), (-8, 12, -32), 102, "stone_mid"),
        ((0.30, 0.24, 0.15), (0.56, -0.38, 0.08), (12, 8, 40), 103, "stone_moss"),
        ((0.24, 0.20, 0.12), (-0.12, -0.58, 0.06), (-12, -10, 18), 104, "stone_dark"),
        ((0.26, 0.20, 0.13), (0.86, 0.48, 0.07), (8, -12, -26), 105, "stone_moss"),
    ]
    for i, (sz, loc, rdeg, seed, mkey) in enumerate(debris):
        parts.append(
            add_chipped_stone(
                f"Bar_Debris_{i}",
                sz,
                loc,
                mats[mkey],
                rot=tuple(math.radians(a) for a in rdeg),
                seed=seed,
            )
        )

    return sk.finalize_and_ground(parts, "outskirts_wall_barricade")


# =============================================================================
# 2. RUINED GOTHIC ARCHWAY WITH BROKEN RUSTED IRON PORTCULLIS
# =============================================================================
def build_wall_portcullis(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    parts: list[bpy.types.Object] = []

    # Stepped ruined wing walls on left & right of gothic archway
    wing_blocks = [
        # Left wing
        ("Port_WL_0", (0.72, 0.66, 0.36), (-1.42, 0.00, 0.18), "stone_moss"),
        ("Port_WL_1", (0.68, 0.64, 0.36), (-1.38, 0.02, 0.54), "stone_dark"),
        ("Port_WL_2", (0.62, 0.62, 0.35), (-1.32, -0.02, 0.90), "stone_mid"),
        ("Port_WL_3", (0.54, 0.60, 0.34), (-1.22, 0.01, 1.24), "stone_dark"),
        ("Port_WL_4", (0.44, 0.56, 0.30), (-1.08, -0.01, 1.56), "stone_mid"),
        # Right wing
        ("Port_WR_0", (0.72, 0.66, 0.36), (1.42, 0.01, 0.18), "stone_dark"),
        ("Port_WR_1", (0.66, 0.64, 0.36), (1.36, -0.02, 0.54), "stone_mid"),
        ("Port_WR_2", (0.58, 0.62, 0.35), (1.28, 0.02, 0.90), "stone_dark"),
        ("Port_WR_3", (0.48, 0.58, 0.32), (1.16, -0.01, 1.24), "stone_mid"),
        ("Port_WR_4", (0.36, 0.54, 0.26), (1.02, 0.01, 1.52), "stone_dark"),
    ]
    for name, sz, loc, mkey in wing_blocks:
        parts.append(add_box(name, sz, loc, mats[mkey], bevel=0.016))

    # Molded gothic jamb piers flanking the opening
    for side, sx in (("L", -0.84), ("R", 0.84)):
        parts.append(add_box(f"Port_Plinth_{side}", (0.44, 0.78, 0.22), (sx, 0.0, 0.11), mats["stone_moss"], bevel=0.014))
        parts.append(add_box(f"Port_Jamb_{side}", (0.36, 0.72, 1.02), (sx, 0.0, 0.72), mats["stone_dark"], bevel=0.014))
        parts.append(add_box(f"Port_Capital_{side}", (0.44, 0.80, 0.14), (sx, 0.0, 1.28), mats["stone_mid"], bevel=0.012))

    # Pointed Gothic arch voussoirs (two-centered pointed arch)
    # Left curve centered at x=+0.26, right curve centered at x=-0.26
    z_spring = 1.32
    inner_r = 0.94
    outer_r = 1.22
    n_side = 5
    a_apex = math.acos(0.26 / inner_r)  # ~1.29 rad
    for i in range(n_side):
        t0 = i / n_side
        t1 = (i + 1) / n_side
        # Right half (centered at -0.26, angle 0 -> a_apex)
        a0 = t0 * a_apex + 0.015
        a1 = t1 * a_apex - 0.015
        parts.append(
            add_pointed_voussoir(
                f"Port_VousR_{i}",
                center_x=-0.26,
                center_z=z_spring,
                inner_r=inner_r,
                outer_r=outer_r + (0.04 if i % 2 == 0 else 0.0),
                a0=a0,
                a1=a1,
                depth=0.76,
                mat=mats["stone_mid" if i % 2 == 0 else "stone_dark"],
                bevel=0.012,
            )
        )
        # Left half (centered at +0.26, angle pi - a_apex -> pi)
        b0 = math.pi - t1 * a_apex + 0.015
        b1 = math.pi - t0 * a_apex - 0.015
        parts.append(
            add_pointed_voussoir(
                f"Port_VousL_{i}",
                center_x=0.26,
                center_z=z_spring,
                inner_r=inner_r,
                outer_r=outer_r + (0.04 if i % 2 == 0 else 0.0),
                a0=b0,
                a1=b1,
                depth=0.76,
                mat=mats["stone_dark" if i % 2 == 0 else "stone_mid"],
                bevel=0.012,
            )
        )

    # Keystone & stepped ruined gable blocks crowning the pointed arch
    crown_blocks = [
        ("Port_Keystone", (0.24, 0.84, 0.34), (0.0, -0.02, 2.34), (0.0, 0.0, 0.0), "stone_mid"),
        ("Port_Crown_L1", (0.48, 0.66, 0.28), (-0.72, 0.01, 1.98), (0.0, 0.04, 0.0), "stone_dark"),
        ("Port_Crown_R1", (0.48, 0.66, 0.28), (0.72, -0.01, 1.96), (0.0, -0.04, 0.0), "stone_mid"),
        ("Port_Crown_L2", (0.46, 0.64, 0.26), (-0.36, 0.02, 2.36), (0.0, -0.03, 0.0), "stone_mid"),
        ("Port_Crown_R2", (0.44, 0.64, 0.26), (0.36, -0.02, 2.32), (0.0, 0.05, 0.0), "stone_dark"),
        ("Port_Crown_Top", (0.42, 0.60, 0.24), (0.04, 0.01, 2.60), (0.0, -0.04, 0.03), "stone_dark"),
    ]
    for name, sz, loc, rot, mkey in crown_blocks:
        parts.append(add_box(name, sz, loc, mats[mkey], rot=rot, bevel=0.015))

    # Broken & bent wrought-iron portcullis gate inside the gothic arch
    bar_xs = [-0.52, -0.35, -0.18, 0.0, 0.18, 0.35, 0.52]
    for i, bx in enumerate(bar_xs):
        # Compute arch ceiling height at bx
        dx_c = abs(bx) + 0.26
        arch_z = z_spring + math.sqrt(max(0.05, inner_r * inner_r - dx_c * dx_c)) - 0.04
        if i in (2, 3, 4):
            # Central breached hole: upper stub bent inward & lower stub bent outward
            top_len = max(0.35, arch_z - 1.18)
            parts.append(
                add_cylinder(
                    f"Port_BarTop_{i}",
                    0.022,
                    top_len,
                    (bx, -0.03 * (i - 3), arch_z - top_len * 0.5),
                    mats["iron_dark"],
                    rot=(math.radians(14.0 if i == 3 else -10.0), math.radians((i - 3) * 8.0), 0.0),
                    vertices=5,
                )
            )
            bot_len = 0.52 if i != 3 else 0.36
            parts.append(
                add_cylinder(
                    f"Port_BarBot_{i}",
                    0.022,
                    bot_len,
                    (bx, 0.04, 0.12 + bot_len * 0.5),
                    mats["iron_dark"],
                    rot=(math.radians(-16.0), math.radians((i - 3) * 11.0), 0.0),
                    vertices=5,
                )
            )
        else:
            full_len = arch_z - 0.14
            parts.append(
                add_cylinder(
                    f"Port_BarFull_{i}",
                    0.022,
                    full_len,
                    (bx, 0.0, 0.14 + full_len * 0.5),
                    mats["iron_dark"],
                    vertices=5,
                )
            )
        # Bottom portcullis iron spike
        parts.append(
            add_cone(
                f"Port_Spike_{i}",
                0.028,
                0.004,
                0.15,
                (bx, 0.0, 0.08),
                mats["iron_dark"],
                rot=(math.pi, 0.0, 0.0),
                vertices=4,
            )
        )

    # Horizontal portcullis crossbars (split around the central breach)
    for zi, hz in enumerate((0.36, 0.72, 1.08, 1.44)):
        if zi in (1, 2):
            parts.append(add_box(f"Port_CrossL_{zi}", (0.42, 0.04, 0.04), (-0.44, 0.0, hz), mats["iron_dark"], rot=(0.0, math.radians(-8), 0.0)))
            parts.append(add_box(f"Port_CrossR_{zi}", (0.42, 0.04, 0.04), (0.44, 0.0, hz), mats["iron_dark"], rot=(0.0, math.radians(10), 0.0)))
        else:
            span = 1.24 if zi == 0 else 1.02
            parts.append(add_box(f"Port_CrossFull_{zi}", (span, 0.04, 0.04), (0.0, 0.0, hz), mats["iron_dark"]))

    # Rubble & cobblestones grounding the arch
    debris = [
        ((0.34, 0.26, 0.17), (-1.28, -0.46, 0.08), (8, -12, 22), 201, "stone_dark"),
        ((0.28, 0.22, 0.15), (-0.96, -0.52, 0.07), (-10, 14, -28), 202, "stone_moss"),
        ((0.32, 0.24, 0.16), (1.18, -0.46, 0.08), (12, 10, 35), 203, "stone_mid"),
        ((0.26, 0.20, 0.14), (1.48, -0.32, 0.07), (-8, -14, -20), 204, "stone_dark"),
        ((0.24, 0.20, 0.11), (0.12, -0.38, 0.05), (6, 8, 42), 205, "stone_moss"),
    ]
    for i, (sz, loc, rdeg, seed, mkey) in enumerate(debris):
        parts.append(
            add_chipped_stone(
                f"Port_Debris_{i}",
                sz,
                loc,
                mats[mkey],
                rot=tuple(math.radians(a) for a in rdeg),
                seed=seed,
            )
        )

    return sk.finalize_and_ground(parts, "outskirts_wall_portcullis")


# =============================================================================
# 3. CEMETERY & OSSUARY PERIMETER WALL WITH GOTHIC PILLARS & IRON SPEARS
# =============================================================================
def build_wall_ossuary(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    parts: list[bpy.types.Object] = []

    # Twin eroded Gothic stone pillars at left & right ends
    for side, sx in (("L", -1.48), ("R", 1.48)):
        parts.append(add_box(f"Oss_Plinth_{side}", (0.64, 0.64, 0.24), (sx, 0.0, 0.12), mats["stone_moss"], bevel=0.016))
        parts.append(add_box(f"Oss_Shaft_{side}", (0.48, 0.48, 1.12), (sx, 0.0, 0.80), mats["stone_dark"], bevel=0.016))
        # Gothic recessed face trim
        parts.append(add_box(f"Oss_TrimF_{side}", (0.34, 0.54, 0.78), (sx, 0.0, 0.82), mats["stone_mid"], bevel=0.010))
        parts.append(add_box(f"Oss_Cornice_{side}", (0.62, 0.62, 0.14), (sx, 0.0, 1.42), mats["stone_mid"], bevel=0.014))
        # Gothic spire finial cap
        parts.append(
            add_cone(
                f"Oss_Finial_{side}",
                0.28,
                0.04,
                0.44,
                (sx, 0.0, 1.70),
                mats["stone_dark"],
                rot=(0.0, 0.0, math.radians(45.0)),
                vertices=4,
            )
        )
        # Small corner gablettes on finial
        for gx, gy in ((-0.16, 0.0), (0.16, 0.0), (0.0, -0.16), (0.0, 0.16)):
            parts.append(
                add_cone(
                    f"Oss_Gable_{side}_{gx:.1f}_{gy:.1f}",
                    0.09,
                    0.01,
                    0.18,
                    (sx + gx, gy, 1.56),
                    mats["stone_mid"],
                    vertices=4,
                )
            )

    # Low weathered stone wall connecting the two pillars
    low_wall_blocks = [
        (-0.92, 0.22, 0.64, 0.42, 0.44, "stone_moss"),
        (-0.92, 0.56, 0.64, 0.40, 0.24, "stone_dark"),
        (0.92, 0.22, 0.64, 0.42, 0.44, "stone_dark"),
        (0.92, 0.56, 0.64, 0.40, 0.24, "stone_mid"),
        (-0.46, 0.22, 0.36, 0.42, 0.44, "stone_dark"),
        (-0.46, 0.56, 0.36, 0.40, 0.24, "stone_mid"),
        (0.46, 0.22, 0.36, 0.42, 0.44, "stone_moss"),
        (0.46, 0.56, 0.36, 0.40, 0.24, "stone_dark"),
    ]
    for i, (bx, bz, bw, bd, bh, mkey) in enumerate(low_wall_blocks):
        parts.append(add_box(f"Oss_Wall_{i}", (bw, bd, bh), (bx, 0.0, bz), mats[mkey], bevel=0.012))

    # Coping cap stones along low wall
    parts.append(add_box("Oss_Cap_L", (0.94, 0.48, 0.09), (-0.78, 0.0, 0.72), mats["stone_mid"], bevel=0.012))
    parts.append(add_box("Oss_Cap_R", (0.94, 0.48, 0.09), (0.78, 0.0, 0.72), mats["stone_mid"], bevel=0.012))

    # Central Gothic ossuary niche + carved skull relief
    parts.append(add_box("Oss_NicheBase", (0.62, 0.52, 0.86), (0.0, 0.0, 0.43), mats["stone_dark"], bevel=0.014))
    parts.append(add_box("Oss_NicheArchL", (0.14, 0.58, 0.58), (-0.25, -0.02, 0.66), mats["stone_mid"], bevel=0.010))
    parts.append(add_box("Oss_NicheArchR", (0.14, 0.58, 0.58), (0.25, -0.02, 0.66), mats["stone_mid"], bevel=0.010))
    parts.append(
        add_cone(
            "Oss_NicheGable",
            0.38,
            0.08,
            0.30,
            (0.0, -0.02, 1.06),
            mats["stone_mid"],
            rot=(0.0, 0.0, math.radians(45.0)),
            vertices=4,
        )
    )
    # Stylized carved stone skull inside niche
    parts.append(add_chipped_stone("Oss_SkullCranium", (0.18, 0.16, 0.19), (0.0, -0.26, 0.72), mats["plaster_aged"], seed=303, chip=0.10))
    parts.append(add_box("Oss_SkullJaw", (0.11, 0.11, 0.09), (0.0, -0.25, 0.60), mats["plaster_aged"], bevel=0.010))

    # Wrought-iron spear fence on both sides of the central niche
    for side, x_start, x_end in (("L", -1.16, -0.36), ("R", 0.36, 1.16)):
        mid_x = (x_start + x_end) * 0.5
        span = abs(x_end - x_start) + 0.08
        parts.append(add_box(f"Oss_RailLow_{side}", (span, 0.04, 0.04), (mid_x, 0.0, 0.86), mats["iron_dark"]))
        parts.append(add_box(f"Oss_RailTop_{side}", (span, 0.04, 0.04), (mid_x, 0.0, 1.38), mats["iron_dark"]))
        n_bars = 5
        for bi in range(n_bars):
            bx = x_start + (x_end - x_start) * (bi / (n_bars - 1))
            is_broken = (side == "L" and bi == 2) or (side == "R" and bi == 1)
            bar_h = 0.44 if is_broken else 0.78
            tilt = math.radians(14.0 if side == "L" else -16.0) if is_broken else 0.0
            parts.append(
                add_cylinder(
                    f"Oss_Bar_{side}_{bi}",
                    0.018,
                    bar_h,
                    (bx, 0.0, 0.75 + bar_h * 0.5),
                    mats["iron_dark"],
                    rot=(0.0, tilt, 0.0),
                    vertices=5,
                )
            )
            if not is_broken:
                parts.append(
                    add_cone(
                        f"Oss_Spear_{side}_{bi}",
                        0.034,
                        0.004,
                        0.16,
                        (bx, 0.0, 0.75 + bar_h + 0.08),
                        mats["iron_dark"],
                        vertices=4,
                    )
                )

    # Cobblestone & fallen moss stones at base
    debris = [
        ((0.28, 0.22, 0.12), (-0.72, -0.36, 0.06), (6, -8, 18), 311, "stone_dark"),
        ((0.24, 0.20, 0.11), (0.88, -0.34, 0.05), (-8, 10, -24), 312, "stone_moss"),
        ((0.22, 0.18, 0.10), (-0.18, -0.44, 0.05), (4, 6, 32), 313, "stone_mid"),
        ((0.26, 0.20, 0.11), (0.34, 0.36, 0.05), (-6, -8, -14), 314, "stone_dark"),
    ]
    for i, (sz, loc, rdeg, seed, mkey) in enumerate(debris):
        parts.append(
            add_chipped_stone(
                f"Oss_Debris_{i}",
                sz,
                loc,
                mats[mkey],
                rot=tuple(math.radians(a) for a in rdeg),
                seed=seed,
            )
        )

    return sk.finalize_and_ground(parts, "outskirts_wall_ossuary")


# =============================================================================
# 4. FORTIFIED WATCHTOWER WALL WITH GLOWING IRON BRAZIER, CHAINS & NOTICE
# =============================================================================
def build_wall_watchtower(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    parts: list[bpy.types.Object] = []

    # Tall thick fortification core wall in layered ashlar courses
    wall_courses = [
        (0.00, 0.44, 3.20, 0.82, "stone_moss"),
        (0.44, 0.46, 3.16, 0.78, "stone_dark"),
        (0.90, 0.46, 3.16, 0.76, "stone_mid"),
        (1.36, 0.46, 3.14, 0.76, "stone_dark"),
        (1.82, 0.26, 3.26, 0.88, "stone_mid"),  # corbelled parapet cornice
    ]
    for i, (z0, h, w, d, mkey) in enumerate(wall_courses):
        parts.append(add_box(f"Watch_Core_{i}", (w, d, h - 0.012), (0.0, 0.0, z0 + h * 0.5), mats[mkey], bevel=0.018))

    # Front & back crenelated battlements along the parapet top
    for fy, y_off in (("F", -0.34), ("B", 0.34)):
        for mi, mx in enumerate((-1.32, -0.78, -0.24, 0.30, 0.84, 1.34)):
            if fy == "F" and mi == 3:
                mh = 0.20  # eroded lower merlon for ruined authenticity
            else:
                mh = 0.36
            parts.append(
                add_box(
                    f"Watch_Merlon_{fy}_{mi}",
                    (0.32, 0.22, mh),
                    (mx, y_off, 2.08 + mh * 0.5),
                    mats["stone_dark" if (mi + (0 if fy == "F" else 1)) % 2 == 0 else "stone_mid"],
                    rot=(0.0, math.radians((mi % 3 - 1) * 1.2), 0.0),
                    bevel=0.014,
                )
            )

    # Two heavy sloped stone buttresses framing the central wall bay
    for side, sx in (("L", -0.96), ("R", 0.96)):
        parts.append(add_box(f"Watch_ButBase_{side}", (0.48, 0.54, 0.58), (sx, -0.52, 0.29), mats["stone_moss"], bevel=0.016))
        parts.append(add_box(f"Watch_ButMid_{side}", (0.44, 0.42, 0.68), (sx, -0.48, 0.92), mats["stone_dark"], bevel=0.016))
        parts.append(
            add_box(
                f"Watch_ButCap_{side}",
                (0.42, 0.36, 0.42),
                (sx, -0.44, 1.42),
                mats["stone_mid"],
                rot=(math.radians(-24.0), 0.0, 0.0),
                bevel=0.014,
            )
        )

    # Wall-mounted wrought-iron sconce brazier with glowing embers (left of center bay)
    bx, by, bz = -0.38, -0.56, 1.06
    parts.append(add_box("Watch_BrazPlate", (0.14, 0.06, 0.36), (bx, -0.40, bz - 0.08), mats["iron_dark"]))
    parts.append(add_box("Watch_BrazArm", (0.06, 0.26, 0.06), (bx, -0.50, bz - 0.12), mats["iron_dark"]))
    parts.append(add_box("Watch_BrazBrace", (0.05, 0.28, 0.05), (bx, -0.48, bz - 0.22), mats["iron_dark"], rot=(math.radians(38.0), 0.0, 0.0)))
    parts.append(add_cylinder("Watch_BrazBowl", 0.14, 0.08, (bx, by, bz - 0.06), mats["iron_dark"], vertices=6))
    parts.append(add_cylinder("Watch_BrazRingTop", 0.17, 0.03, (bx, by, bz + 0.16), mats["iron_dark"], vertices=6))
    for i in range(6):
        ang = (2.0 * math.pi * i) / 6.0
        parts.append(
            add_box(
                f"Watch_BrazRib_{i}",
                (0.025, 0.025, 0.24),
                (bx + 0.15 * math.cos(ang), by + 0.15 * math.sin(ang), bz + 0.06),
                mats["iron_dark"],
            )
        )
    # Glowing ember core inside iron basket
    parts.append(add_chipped_stone("Watch_Embers", (0.20, 0.20, 0.14), (bx, by, bz + 0.04), mats["ember"], seed=404, chip=0.16))

    # Hanging wrought-iron chains draped across the upper wall bay
    chain_pts = [
        (-0.14, -0.44, 1.72),
        (0.06, -0.46, 1.50),
        (0.30, -0.46, 1.38),
        (0.56, -0.46, 1.44),
        (0.80, -0.46, 1.56),
        (1.06, -0.46, 1.32),
        (1.30, -0.44, 1.48),
    ]
    for i in range(len(chain_pts) - 1):
        p0 = Vector(chain_pts[i])
        p1 = Vector(chain_pts[i + 1])
        mid = (p0 + p1) * 0.5
        diff = p1 - p0
        seg_len = diff.length
        rot_y = -math.atan2(diff.z, diff.x)
        parts.append(
            add_box(
                f"Watch_Chain_{i}",
                (seg_len + 0.02, 0.04, 0.05),
                (mid.x, mid.y, mid.z),
                mats["iron_dark"],
                rot=(0.0, rot_y, 0.0),
            )
        )

    # Tattered parchment plague notice nailed to the right side of the bay
    parts.append(
        add_box(
            "Watch_Parchment",
            (0.36, 0.02, 0.48),
            (0.32, -0.41, 0.88),
            mats["plaster_aged"],
            rot=(math.radians(2.0), math.radians(-4.5), 0.0),
        )
    )
    parts.append(add_box("Watch_Nail_L", (0.03, 0.04, 0.03), (0.18, -0.42, 1.08), mats["iron_dark"]))
    parts.append(add_box("Watch_Nail_R", (0.03, 0.04, 0.03), (0.44, -0.42, 1.06), mats["iron_dark"]))

    # Ground rubble stones
    debris = [
        ((0.30, 0.24, 0.14), (-0.42, -0.66, 0.07), (8, -10, 22), 411, "stone_dark"),
        ((0.26, 0.20, 0.12), (0.58, -0.62, 0.06), (-6, 12, -28), 412, "stone_moss"),
        ((0.24, 0.20, 0.11), (1.42, -0.54, 0.05), (10, 8, 36), 413, "stone_mid"),
        ((0.28, 0.22, 0.13), (-1.40, -0.58, 0.06), (-8, -12, -16), 414, "stone_dark"),
    ]
    for i, (sz, loc, rdeg, seed, mkey) in enumerate(debris):
        parts.append(
            add_chipped_stone(
                f"Watch_Debris_{i}",
                sz,
                loc,
                mats[mkey],
                rot=tuple(math.radians(a) for a in rdeg),
                seed=seed,
            )
        )

    return sk.finalize_and_ground(parts, "outskirts_wall_watchtower")


# =============================================================================
# 5. RUINED HALF-TIMBERED COTTAGE WALL WITH CHARRED RAFTERS & BOARDED WINDOW
# =============================================================================
def build_wall_cottage_ruin(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    parts: list[bpy.types.Object] = []

    # Lower crumbling dark stone cottage wall (split around the gothic window opening at x=+0.48)
    lower_blocks = [
        # Full bottom foundation course
        ("Cot_Base_L", (1.68, 0.62, 0.36), (-0.78, 0.0, 0.18), "stone_moss"),
        ("Cot_Base_R", (1.76, 0.62, 0.36), (0.86, 0.0, 0.18), "stone_dark"),
        # Left solid stone section (stepped jagged ruin on far left)
        ("Cot_Left_1", (1.62, 0.58, 0.36), (-0.74, 0.01, 0.54), "stone_dark"),
        ("Cot_Left_2", (1.52, 0.56, 0.36), (-0.66, -0.01, 0.90), "stone_mid"),
        ("Cot_Left_3", (1.38, 0.56, 0.30), (-0.56, 0.01, 1.22), "stone_dark"),
        # Right stone section beside window (window occupies x=0.22..0.74, z=0.42..1.18)
        ("Cot_WinSill", (0.58, 0.64, 0.10), (0.48, -0.02, 0.41), "stone_mid"),
        ("Cot_WinLintel", (0.64, 0.62, 0.18), (0.48, 0.0, 1.26), "stone_dark"),
        ("Cot_Right_1", (0.82, 0.58, 0.36), (1.22, -0.01, 0.54), "stone_mid"),
        ("Cot_Right_2", (0.82, 0.56, 0.36), (1.22, 0.01, 0.90), "stone_dark"),
        ("Cot_Right_3", (0.82, 0.56, 0.30), (1.22, -0.01, 1.22), "stone_mid"),
    ]
    for name, sz, loc, mkey in lower_blocks:
        parts.append(add_box(name, sz, loc, mats[mkey], bevel=0.016))

    # Pointed Gothic window stone surround + crudely nailed dark wooden boards
    parts.append(add_box("Cot_WinJambL", (0.10, 0.66, 0.72), (0.20, -0.02, 0.80), mats["stone_mid"], bevel=0.010))
    parts.append(add_box("Cot_WinJambR", (0.10, 0.66, 0.72), (0.76, -0.02, 0.80), mats["stone_mid"], bevel=0.010))
    parts.append(add_box("Cot_WinMullion", (0.05, 0.12, 0.68), (0.48, 0.02, 0.80), mats["stone_dark"]))
    # 3 crooked planks boarding up the gothic window
    win_boards = [
        ("Cot_Board_0", (0.68, 0.05, 0.11), (0.48, -0.35, 0.60), (0.0, math.radians(-5.5), 0.0), "wood_dark"),
        ("Cot_Board_1", (0.72, 0.05, 0.11), (0.48, -0.36, 0.82), (0.0, math.radians(4.0), 0.0), "wood_charred"),
        ("Cot_Board_2", (0.62, 0.05, 0.10), (0.48, -0.35, 1.02), (0.0, math.radians(-7.0), 0.0), "wood_dark"),
    ]
    for name, sz, loc, rot, mkey in win_boards:
        parts.append(add_box(name, sz, loc, mats[mkey], rot=rot))

    # Upper half-timbered medieval section (wood framing + aged flaking plaster infill)
    parts.append(add_box("Cot_SillBeam", (2.88, 0.62, 0.12), (0.18, 0.0, 1.42), mats["wood_dark"], bevel=0.010))
    parts.append(add_box("Cot_TopBeam", (2.82, 0.60, 0.12), (0.20, 0.0, 2.08), mats["wood_charred"], bevel=0.010))

    # Aged plaster panels (with a partially collapsed gap on the left for ruin depth)
    plaster_panels = [
        ("Cot_Plaster_0", (0.62, 0.44, 0.56), (-0.72, 0.0, 1.75), "plaster_aged"),
        ("Cot_Plaster_1", (0.68, 0.44, 0.56), (-0.02, 0.0, 1.75), "plaster_aged"),
        ("Cot_Plaster_2", (0.68, 0.44, 0.56), (0.68, 0.0, 1.75), "plaster_aged"),
        ("Cot_Plaster_3", (0.58, 0.44, 0.56), (1.30, 0.0, 1.75), "plaster_aged"),
    ]
    for name, sz, loc, mkey in plaster_panels:
        parts.append(add_box(name, sz, loc, mats[mkey]))

    # Vertical timber studs & diagonal braces on front/back faces
    for si, sx in enumerate((-1.06, -0.38, 0.32, 1.02, 1.56)):
        parts.append(add_box(f"Cot_Stud_{si}", (0.11, 0.58, 0.64), (sx, 0.0, 1.75), mats["wood_dark"]))
    diag_specs = [
        ("Cot_Diag_0", (0.09, 0.56, 0.78), (-0.72, 0.0, 1.75), (0.0, math.radians(38.0), 0.0)),
        ("Cot_Diag_1", (0.09, 0.56, 0.78), (0.68, 0.0, 1.75), (0.0, math.radians(-38.0), 0.0)),
        ("Cot_Diag_2", (0.09, 0.56, 0.74), (1.30, 0.0, 1.75), (0.0, math.radians(32.0), 0.0)),
    ]
    for name, sz, loc, rot in diag_specs:
        parts.append(add_box(name, sz, loc, mats["wood_charred"], rot=rot))

    # Exposed charred broken roof rafters jutting above the top beam
    rafter_xs = [-0.88, -0.44, 0.06, 0.52, 0.96, 1.38]
    for i, rx in enumerate(rafter_xs):
        r_len = 0.72 if i % 2 == 0 else 0.56
        parts.append(
            add_box(
                f"Cot_Rafter_{i}",
                (0.09, r_len, 0.09),
                (rx, -0.06, 2.26),
                mats["wood_charred"],
                rot=(math.radians(34.0 + (i % 3) * 4.0), math.radians((i % 2 - 0.5) * 4.0), 0.0),
            )
        )
    # Broken roof lath cross-slats
    parts.append(add_box("Cot_Lath_L", (0.86, 0.08, 0.04), (-0.64, -0.14, 2.34), mats["wood_dark"], rot=(math.radians(35.0), math.radians(-4.0), 0.0)))
    parts.append(add_box("Cot_Lath_R", (0.98, 0.08, 0.04), (0.76, -0.12, 2.32), mats["wood_charred"], rot=(math.radians(36.0), math.radians(3.0), 0.0)))

    # Fallen stones, broken slate & leaning charred planks at the base
    debris = [
        ((0.32, 0.24, 0.16), (-1.42, -0.38, 0.08), (10, -14, 26), 501, "stone_dark"),
        ((0.28, 0.22, 0.14), (-0.92, -0.46, 0.07), (-8, 12, -32), 502, "stone_moss"),
        ((0.30, 0.24, 0.15), (0.82, -0.44, 0.08), (12, 8, 40), 503, "stone_mid"),
        ((0.24, 0.20, 0.12), (1.36, -0.40, 0.06), (-10, -10, 18), 504, "stone_dark"),
        ((0.26, 0.20, 0.06), (0.16, -0.52, 0.03), (6, -8, 48), 505, "roof_slate"),
    ]
    for i, (sz, loc, rdeg, seed, mkey) in enumerate(debris):
        parts.append(
            add_chipped_stone(
                f"Cot_Debris_{i}",
                sz,
                loc,
                mats[mkey],
                rot=tuple(math.radians(a) for a in rdeg),
                seed=seed,
            )
        )
    parts.append(
        add_box(
            "Cot_FallenPlank_L",
            (0.08, 0.06, 0.68),
            (-1.12, -0.46, 0.28),
            mats["wood_charred"],
            rot=(math.radians(26.0), math.radians(-14.0), math.radians(12.0)),
        )
    )
    parts.append(
        add_box(
            "Cot_FallenPlank_R",
            (0.56, 0.08, 0.05),
            (0.32, -0.48, 0.04),
            mats["wood_dark"],
            rot=(0.0, math.radians(6.0), math.radians(-22.0)),
        )
    )

    return sk.finalize_and_ground(parts, "outskirts_wall_cottage_ruin")


BUILDERS = [
    ("outskirts_wall_barricade", build_wall_barricade),
    ("outskirts_wall_portcullis", build_wall_portcullis),
    ("outskirts_wall_ossuary", build_wall_ossuary),
    ("outskirts_wall_watchtower", build_wall_watchtower),
    ("outskirts_wall_cottage_ruin", build_wall_cottage_ruin),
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
    only_set = {s.strip() for s in args.only.split(",") if s.strip()}
    summary: dict[str, Any] = {
        "iteration": iteration,
        "max_tris_budget": POE_WALL_MAX_TRIS,
        "assets": {},
    }

    for asset_id, builder in BUILDERS:
        if only_set and asset_id not in only_set:
            continue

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
        assert tris <= POE_WALL_MAX_TRIS, f"{asset_id} exceeded triangle budget: {tris} > {POE_WALL_MAX_TRIS}"
        bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
        min_z = min(v.z for v in bbox)
        assert abs(min_z) < 1e-4, f"{asset_id} base not grounded at Z=0: min_z={min_z}"
        dims = get_dims(asset)

        blend_path = os.path.join(BLEND_DIR, f"{asset_id}.blend")
        glb_path = os.path.join(GLB_DIR, f"{asset_id}.glb")
        sk.save_blend(blend_path)
        sk.export_glb(asset, glb_path)

        ref_path = os.path.join(REF_DIR, f"{asset_id}.jpg")
        if not os.path.exists(ref_path):
            ref_path = REF_FALLBACK

        p34 = os.path.join(PREVIEW_DIR, f"{asset_id}_34.png")
        piso = os.path.join(PREVIEW_DIR, f"{asset_id}_iso.png")
        try:
            metrics = sk.render_and_compare(
                asset,
                asset_id,
                ref_path,
                iteration=iteration,
                preview_dir=PREVIEW_DIR,
                size=512,
            )
            summary["assets"][asset_id] = {
                "tris": tris,
                "dims_xyz": dims,
                "reference": os.path.relpath(ref_path, REPO_ROOT),
                "glb": os.path.relpath(glb_path, REPO_ROOT),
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
                f"iso={metrics['iso_vs_ref']['palette_status']}",
                flush=True,
            )
        except RuntimeError as exc:
            if not os.path.exists(p34):
                sk.render_preview(asset, p34, size=512)
            if not os.path.exists(piso):
                sk.render_preview_iso(asset, piso, size=512)
            summary["assets"][asset_id] = {
                "tris": tris,
                "dims_xyz": dims,
                "reference": os.path.relpath(ref_path, REPO_ROOT),
                "glb": os.path.relpath(glb_path, REPO_ROOT),
                "compare_note": str(exc),
            }
            print(f"[{asset_id}] iter={iteration:02d} tris={tris} dims={dims} previews_only ({exc})", flush=True)

    print("=== ITERATION_SUMMARY_JSON ===")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
