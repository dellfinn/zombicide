"""Procedural Blender 5.3+ builder for Zombicide Interior Wall: Gothic Barred Window.

Matches visual reference: references/interior-walls/interior_wall_window.jpg
Modular contract:
  - Base at Z = 0, centered in XY (finalize_and_ground)
  - Length (X): 1.667 m
  - Thickness (Y): 0.22 m (plinth & sill up to 0.26 m)
  - Cutaway height (Z): 0.62 m (lintel beam over gothic arch + stepped worn ends)
  - Budget: <= 1600 triangles
  - Materials: exclusively Mat_Outskirts_* from tools/blender-outskirts/style_kit.py

Usage:
    /Applications/Blender.app/Contents/MacOS/Blender --background \
        --python tools/blender-interior-walls/build_interior_wall_window.py
"""

from __future__ import annotations

import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STYLE_KIT_DIR = os.path.join(REPO_ROOT, "tools", "blender-outskirts")
if STYLE_KIT_DIR not in sys.path:
    sys.path.insert(0, STYLE_KIT_DIR)

import style_kit as sk  # noqa: E402

# Headless macOS sandbox fallback: Metal GPU is unavailable to EEVEE in sandboxed runs,
# so switch preview renders to Cycles CPU while keeping style_kit.py untouched.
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

ASSET_ID = "interior_wall_window"
MAX_TRIS = 1600

PREVIEW_DIR = os.path.join(REPO_ROOT, "tools", "blender-interior-walls", "previews")
AO_PNG = os.path.join(PREVIEW_DIR, "ao", f"{ASSET_ID}_ao.png")
PREVIEW_34 = os.path.join(PREVIEW_DIR, f"{ASSET_ID}_34.png")
PREVIEW_ISO = os.path.join(PREVIEW_DIR, f"{ASSET_ID}_iso.png")
BLEND_PATH = os.path.join(REPO_ROOT, "tools", "blender-interior-walls", "blend", f"{ASSET_ID}.blend")
GLB_PATH = os.path.join(REPO_ROOT, "apps", "web", "public", "models", "interior-walls", f"{ASSET_ID}.glb")

# Modular dimensions (meters)
WALL_LEN = 1.667
HALF_LEN = WALL_LEN * 0.5  # 0.8335
WALL_THICK = 0.22
PLINTH_THICK = 0.26
PLINTH_H = 0.11
MAX_HEIGHT = 0.62

# Gothic window opening parameters
WIN_HALF_W = 0.255
WIN_SILL_Z = 0.205
WIN_SPRING_Z = 0.345
WIN_APEX_Z = 0.505


def _gothic_arch_params(half_w: float, spring_z: float, apex_z: float, x_center_mag: float = 0.085) -> tuple[float, float, float]:
    """Return (x_c, z_c, radius) for the right half of a pointed gothic arch.

    The circle centered at (-x_c, z_c) passes through (half_w, spring_z) and (0, apex_z).
    """
    xc = -abs(x_center_mag)
    dh = apex_z - spring_z
    rhs = (half_w - xc) ** 2 - xc ** 2
    zc = (apex_z + spring_z) * 0.5 - rhs / (2.0 * dh)
    r = math.hypot(0.0 - xc, apex_z - zc)
    return xc, zc, r


def gothic_arch_z(x: float, half_w: float = WIN_HALF_W, spring_z: float = WIN_SPRING_Z, apex_z: float = WIN_APEX_Z) -> float:
    """Evaluate Z height on the pointed gothic arch for |x| <= half_w."""
    ax = min(abs(x), half_w)
    xc, zc, r = _gothic_arch_params(half_w, spring_z, apex_z)
    dx = ax - xc
    rem = max(0.0, r * r - dx * dx)
    return zc + math.sqrt(rem)


def _new_mesh_obj(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def add_box(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    obj = _new_mesh_obj(name, bm, mat)
    obj.location = loc
    obj.rotation_euler = rot
    return obj


def add_extruded_yz_profile(
    name: str,
    x0: float,
    x1: float,
    profile_yz: list[tuple[float, float]],
    mat: bpy.types.Material,
) -> bpy.types.Object:
    """Extrude a closed 2D polygon in the YZ plane from x0 to x1."""
    bm = bmesh.new()
    v_start = [bm.verts.new((x0, y, z)) for (y, z) in profile_yz]
    v_end = [bm.verts.new((x1, y, z)) for (y, z) in profile_yz]
    n = len(profile_yz)
    bm.faces.new(list(reversed(v_start)))
    bm.faces.new(v_end)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v_start[i], v_start[j], v_end[j], v_end[i]))
    return _new_mesh_obj(name, bm, mat)


def add_extruded_xz_polygon(
    name: str,
    pts_xz: list[tuple[float, float]],
    y0: float,
    y1: float,
    mat: bpy.types.Material,
) -> bpy.types.Object:
    """Extrude a closed 2D polygon in the XZ plane along Y from y0 to y1."""
    bm = bmesh.new()
    v_front = [bm.verts.new((x, y0, z)) for (x, z) in pts_xz]
    v_back = [bm.verts.new((x, y1, z)) for (x, z) in pts_xz]
    n = len(pts_xz)
    bm.faces.new(v_front)
    bm.faces.new(list(reversed(v_back)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v_front[i], v_back[i], v_back[j], v_front[j]))
    return _new_mesh_obj(name, bm, mat)


def add_quad_tube_along_points(
    name: str,
    pts: list[Vector],
    half_w: float,
    half_d: float,
    mat: bpy.types.Material,
    rotate_45: bool = False,
) -> bpy.types.Object:
    """Sweep a 4-sided rectangular/diamond cross-section along 3D polyline pts."""
    bm = bmesh.new()
    rings: list[list[bmesh.types.BMVert]] = []
    n = len(pts)
    for i, p in enumerate(pts):
        if i == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            t1 = (pts[i] - pts[i - 1]).normalized()
            t2 = (pts[i + 1] - pts[i]).normalized()
            tangent = (t1 + t2)
            if tangent.length < 1e-6:
                tangent = t2
            else:
                tangent.normalize()
        # Local frame in XZ plane with Y as depth axis
        axis_y = Vector((0.0, 1.0, 0.0))
        normal_xz = axis_y.cross(tangent)
        if normal_xz.length < 1e-6:
            normal_xz = Vector((1.0, 0.0, 0.0))
        else:
            normal_xz.normalize()

        if rotate_45:
            offsets = [
                normal_xz * half_w,
                axis_y * half_d,
                -normal_xz * half_w,
                -axis_y * half_d,
            ]
        else:
            offsets = [
                normal_xz * half_w - axis_y * half_d,
                normal_xz * half_w + axis_y * half_d,
                -normal_xz * half_w + axis_y * half_d,
                -normal_xz * half_w - axis_y * half_d,
            ]
        rings.append([bm.verts.new(p + off) for off in offsets])

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(4):
            kn = (k + 1) % 4
            bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return _new_mesh_obj(name, bm, mat)


def build_plinth(mats: dict[str, bpy.types.Material]) -> list[bpy.types.Object]:
    """Molded stone plinth at base (Y = 0.26 m, Z = 0.00..0.11 m) in 3 architectural bays."""
    parts: list[bpy.types.Object] = []

    def plinth_profile(half_y_base: float, half_y_top: float) -> list[tuple[float, float]]:
        return [
            (-half_y_base, 0.000),
            (half_y_base, 0.000),
            (half_y_base, 0.062),
            (half_y_top + 0.008, 0.092),
            (half_y_top, 0.098),
            (half_y_top, PLINTH_H),
            (-half_y_top, PLINTH_H),
            (-half_y_top, 0.098),
            (-(half_y_top + 0.008), 0.092),
            (-half_y_base, 0.062),
        ]

    # Left & right outer bays reach full 0.26 m thickness; center bay slightly recessed for vertical shadow lines
    outer_prof = plinth_profile(PLINTH_THICK * 0.5, WALL_THICK * 0.5)
    center_prof = plinth_profile(PLINTH_THICK * 0.5 - 0.010, WALL_THICK * 0.5 - 0.004)

    parts.append(add_extruded_yz_profile("Plinth_L", -HALF_LEN, -0.295, outer_prof, mats["stone_dark"]))
    parts.append(add_extruded_yz_profile("Plinth_C", -0.295, 0.295, center_prof, mats["stone_mid"]))
    parts.append(add_extruded_yz_profile("Plinth_R", 0.295, HALF_LEN, outer_prof, mats["stone_dark"]))

    # Subtle base pilaster collars flanking the window bay (matches reference vertical step)
    for side, sx in (("L", -0.305), ("R", 0.305)):
        parts.append(
            add_box(
                f"Plinth_Pilaster_{side}",
                (0.055, PLINTH_THICK, PLINTH_H - 0.005),
                (sx, 0.0, (PLINTH_H - 0.005) * 0.5),
                mats["stone_mid"],
            )
        )

    return parts


def build_wall_masonry(mats: dict[str, bpy.types.Material]) -> list[bpy.types.Object]:
    """Stepped cutaway stone wall core with gothic window opening + relief ashlar & moss blocks."""
    parts: list[bpy.types.Object] = []
    hy = (WALL_THICK - 0.016) * 0.5  # core slightly inset (0.204 m) so relief stones sit cleanly within 0.22 m

    # 1. Under-sill masonry spandrel (Z = 0.11..0.205, X = -0.27..+0.27)
    parts.append(
        add_box(
            "Wall_UnderSill",
            (WIN_HALF_W * 2.0 + 0.04, WALL_THICK - 0.012, WIN_SILL_Z - PLINTH_H),
            (0.0, 0.0, (PLINTH_H + WIN_SILL_Z) * 0.5),
            mats["stone_dark"],
        )
    )

    # 2. Left wall core (X = -0.8335..-WIN_HALF_W, stepped weathered top ~0.55..0.585 m)
    left_poly = [
        (-HALF_LEN, PLINTH_H),
        (-WIN_HALF_W, PLINTH_H),
        (-WIN_HALF_W, 0.555),
        (-0.46, 0.555),
        (-0.46, 0.575),
        (-0.66, 0.575),
        (-0.66, 0.555),
        (-HALF_LEN, 0.555),
    ]
    parts.append(add_extruded_xz_polygon("Wall_Core_L", left_poly, -hy, hy, mats["stone_dark"]))

    # 3. Right wall core (stepped downward toward +X end like reference, keeping clean end cap)
    right_poly = [
        (WIN_HALF_W, PLINTH_H),
        (HALF_LEN, PLINTH_H),
        (HALF_LEN, 0.435),
        (0.68, 0.435),
        (0.68, 0.495),
        (0.51, 0.495),
        (0.51, 0.555),
        (WIN_HALF_W, 0.555),
    ]
    parts.append(add_extruded_xz_polygon("Wall_Core_R", right_poly, -hy, hy, mats["stone_dark"]))

    # 4. Arch spandrel Left & Right (fills space between gothic arch curve and lintel Z=0.555)
    n_arch = 5
    for side in (-1.0, 1.0):
        pts: list[tuple[float, float]] = []
        # Follow arch from spring up to apex
        for i in range(n_arch + 1):
            t = i / n_arch
            ax = WIN_HALF_W * (1.0 - t)
            az = gothic_arch_z(ax)
            pts.append((side * ax, az))
        # Close top along lintel underside
        pts.append((0.0, 0.555))
        pts.append((side * WIN_HALF_W, 0.555))
        if side < 0:
            pts.reverse()
        label = "L" if side < 0 else "R"
        parts.append(add_extruded_xz_polygon(f"Wall_Spandrel_{label}", pts, -hy, hy, mats["stone_dark"]))

    # 5. Relief ashlar stone courses & weathered crown stones (adds tactile block silhouettes)
    # Format: (x, y_off, z, sx, sy, sz, mat_key, rz_deg)
    relief_blocks = [
        # Left wing courses (including moss patches near lower-middle)
        (-0.755, 0.000, 0.160, 0.156, 0.220, 0.088, "stone_mid", 0.4),
        (-0.560, -0.004, 0.160, 0.210, 0.214, 0.086, "stone_moss", -0.3),
        (-0.375, 0.003, 0.160, 0.155, 0.216, 0.088, "stone_dark", 0.2),
        (-0.710, -0.004, 0.255, 0.240, 0.218, 0.088, "stone_dark", -0.4),
        (-0.470, 0.004, 0.255, 0.215, 0.218, 0.086, "stone_moss", 0.3),
        (-0.760, 0.003, 0.350, 0.146, 0.220, 0.088, "stone_mid", 0.5),
        (-0.565, -0.004, 0.350, 0.220, 0.214, 0.086, "stone_dark", -0.3),
        (-0.370, 0.004, 0.350, 0.155, 0.218, 0.086, "stone_mid", 0.2),
        (-0.700, -0.003, 0.445, 0.255, 0.218, 0.088, "stone_moss", -0.4),
        (-0.460, 0.004, 0.445, 0.205, 0.216, 0.086, "stone_mid", 0.4),
        # Left top stepped capstones (match weathered silhouette of reference)
        (-0.765, 0.000, 0.555, 0.135, 0.216, 0.080, "stone_mid", 0.8),
        (-0.605, 0.003, 0.578, 0.175, 0.214, 0.072, "stone_dark", -0.6),
        (-0.465, -0.003, 0.572, 0.115, 0.216, 0.068, "stone_mid", 0.5),
        # Right wing courses (with stepped ruin descent toward +X end)
        (0.375, -0.003, 0.160, 0.155, 0.216, 0.088, "stone_dark", -0.3),
        (0.565, 0.004, 0.160, 0.210, 0.216, 0.086, "stone_moss", 0.4),
        (0.755, 0.000, 0.160, 0.156, 0.220, 0.088, "stone_mid", -0.4),
        (0.470, 0.004, 0.255, 0.210, 0.218, 0.086, "stone_mid", 0.3),
        (0.710, -0.004, 0.255, 0.240, 0.218, 0.088, "stone_dark", -0.5),
        (0.375, -0.004, 0.350, 0.155, 0.216, 0.086, "stone_moss", 0.4),
        (0.570, 0.004, 0.350, 0.215, 0.216, 0.088, "stone_dark", -0.3),
        (0.760, 0.000, 0.350, 0.146, 0.220, 0.088, "stone_mid", 0.4),
        # Right stepped ruin top stones descending cleanly to +X edge
        (0.455, 0.003, 0.455, 0.165, 0.216, 0.088, "stone_mid", -0.5),
        (0.605, -0.003, 0.455, 0.140, 0.214, 0.082, "stone_dark", 0.6),
        (0.760, 0.000, 0.432, 0.145, 0.214, 0.072, "stone_mid", -0.4),
        (0.495, -0.002, 0.545, 0.125, 0.212, 0.068, "stone_dark", 0.8),
        # Center crest stones peeking between the twin wooden lintel beams (Z up to 0.62 m)
        (-0.24, 0.000, 0.588, 0.175, 0.135, 0.064, "stone_mid", 0.5),
        (-0.04, 0.002, 0.590, 0.195, 0.138, 0.060, "stone_dark", -0.4),
        (0.18, -0.002, 0.585, 0.185, 0.134, 0.058, "stone_mid", 0.6),
        # Under-sill mossy accent stone
        (-0.11, -0.003, 0.155, 0.195, 0.214, 0.075, "stone_moss", 0.2),
        (0.11, 0.003, 0.155, 0.195, 0.214, 0.075, "stone_mid", -0.2),
    ]
    for idx, (x, yo, z, sx, sy, sz, mkey, rz) in enumerate(relief_blocks):
        parts.append(
            add_box(
                f"Wall_Stone_{idx:02d}",
                (sx, sy, sz),
                (x, yo, z),
                mats[mkey],
                rot=(0.0, 0.0, math.radians(rz)),
            )
        )

    return parts


def build_window_frame(mats: dict[str, bpy.types.Material]) -> list[bpy.types.Object]:
    """Chamfered stone sill, recessed jamb pilasters with capitals, and gothic arch molding."""
    parts: list[bpy.types.Object] = []

    # 1. Chamfered projecting stone sill (Y = 0.26 m, Z = 0.185..0.222 m)
    sill_hy = PLINTH_THICK * 0.5
    sill_profile = [
        (-sill_hy + 0.012, 0.185),
        (sill_hy - 0.012, 0.185),
        (sill_hy, 0.200),
        (sill_hy, 0.216),
        (sill_hy - 0.008, 0.224),
        (-sill_hy + 0.008, 0.224),
        (-sill_hy, 0.216),
        (-sill_hy, 0.200),
    ]
    parts.append(add_extruded_yz_profile("Window_Sill", -0.305, 0.305, sill_profile, mats["stone_mid"]))

    # 2. Recessed jamb pilasters + impost capitals on both sides of opening
    jamb_h = WIN_SPRING_Z - 0.224
    for side, sign in (("L", -1.0), ("R", 1.0)):
        # Outer jamb rib (flush with wall face)
        parts.append(
            add_box(
                f"Window_JambOuter_{side}",
                (0.036, WALL_THICK + 0.014, jamb_h),
                (sign * (WIN_HALF_W + 0.008), 0.0, 0.224 + jamb_h * 0.5),
                mats["stone_mid"],
            )
        )
        # Inner recessed reveal molding
        parts.append(
            add_box(
                f"Window_JambInner_{side}",
                (0.024, WALL_THICK - 0.048, jamb_h),
                (sign * (WIN_HALF_W - 0.012), 0.0, 0.224 + jamb_h * 0.5),
                mats["stone_dark"],
            )
        )
        # Molded impost capital at arch springing line
        parts.append(
            add_box(
                f"Window_Capital_{side}",
                (0.056, WALL_THICK + 0.024, 0.024),
                (sign * (WIN_HALF_W + 0.006), 0.0, WIN_SPRING_Z - 0.004),
                mats["stone_mid"],
            )
        )

    # 3. Pointed Gothic Archivolt (outer molding + inner recessed step)
    n_seg = 6
    # Outer arch molding (proud of wall face)
    outer_inner_pts = []
    outer_outer_pts = []
    inner_inner_pts = []
    for i in range(n_seg * 2 + 1):
        # Parameter s from -1 (left spring) to +1 (right spring)
        s = -1.0 + 2.0 * (i / (n_seg * 2))
        ax = s * WIN_HALF_W
        az = gothic_arch_z(ax)
        # Compute outward radial direction from arch center
        xc, zc, _ = _gothic_arch_params(WIN_HALF_W, WIN_SPRING_Z, WIN_APEX_Z)
        cx = xc if s >= 0 else -xc
        rad_dir = Vector((ax - cx, 0.0, az - zc)).normalized()
        if abs(s) < 1e-6:
            rad_dir = Vector((0.0, 0.0, 1.0))

        p_base = Vector((ax, 0.0, az))
        outer_inner_pts.append(p_base)
        outer_outer_pts.append(p_base + rad_dir * 0.042)
        inner_inner_pts.append(p_base - rad_dir * 0.022)

    def build_arch_band(name: str, pts_in: list[Vector], pts_out: list[Vector], thick_y: float, mat: bpy.types.Material) -> bpy.types.Object:
        bm = bmesh.new()
        hy = thick_y * 0.5
        rings = []
        for p_in, p_out in zip(pts_in, pts_out):
            rings.append(
                [
                    bm.verts.new((p_in.x, -hy, p_in.z)),
                    bm.verts.new((p_out.x, -hy, p_out.z)),
                    bm.verts.new((p_out.x, hy, p_out.z)),
                    bm.verts.new((p_in.x, hy, p_in.z)),
                ]
            )
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for k in range(4):
                kn = (k + 1) % 4
                bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
        return _new_mesh_obj(name, bm, mat)

    parts.append(build_arch_band("Window_Arch_Outer", outer_inner_pts, outer_outer_pts, WALL_THICK + 0.018, mats["stone_mid"]))
    parts.append(build_arch_band("Window_Arch_Inner", inner_inner_pts, outer_inner_pts, WALL_THICK - 0.046, mats["stone_dark"]))

    return parts


def build_iron_grate(mats: dict[str, bpy.types.Material]) -> list[bpy.types.Object]:
    """Rusted iron grate: pointed vertical bars, horizontal crossbars & gothic top lancet arches."""
    parts: list[bpy.types.Object] = []
    iron = mats["iron_dark"]

    # 1. Five vertical iron bars with pointed spear tips below lower crossbar
    bar_xs = [-0.168, -0.084, 0.0, 0.084, 0.168]
    lower_cross_z = 0.252
    upper_cross_z = 0.352
    tip_z = 0.222  # pointed spike tips hovering just above sill (like reference)

    for idx, bx in enumerate(bar_xs):
        top_z = gothic_arch_z(bx) - 0.015
        # Main vertical bar (diamond 4-sided cross section)
        pts = [Vector((bx, 0.0, lower_cross_z)), Vector((bx, 0.0, top_z))]
        parts.append(add_quad_tube_along_points(f"Grate_Bar_{idx}", pts, 0.0085, 0.0085, iron, rotate_45=True))

        # Pointed bottom spike (4-sided pyramid pointing downward)
        bm = bmesh.new()
        r = 0.0095
        v0 = bm.verts.new((bx + r, 0.0, lower_cross_z))
        v1 = bm.verts.new((bx, r, lower_cross_z))
        v2 = bm.verts.new((bx - r, 0.0, lower_cross_z))
        v3 = bm.verts.new((bx, -r, lower_cross_z))
        vt = bm.verts.new((bx, 0.0, tip_z))
        bm.faces.new((v0, v1, vt))
        bm.faces.new((v1, v2, vt))
        bm.faces.new((v2, v3, vt))
        bm.faces.new((v3, v0, vt))
        bm.faces.new((v3, v2, v1, v0))
        parts.append(_new_mesh_obj(f"Grate_Spike_{idx}", bm, iron))

    # 2. Horizontal crossbars (lower & upper at impost level)
    for label, cz in (("Lower", lower_cross_z), ("Upper", upper_cross_z)):
        parts.append(add_box(f"Grate_Cross_{label}", (WIN_HALF_W * 2.0 - 0.02, 0.020, 0.016), (0.0, 0.0, cz), iron))

    # 3. Interlaced Gothic lancet arches in upper arch tympanum (matches reference iron tracery)
    def add_lancet_arch(name: str, x_left: float, x_right: float, base_z: float, peak_z: float, steps: int = 4) -> None:
        mid_x = (x_left + x_right) * 0.5
        half_span = (x_right - x_left) * 0.5
        pts = []
        # Left ascending curve
        for i in range(steps + 1):
            t = i / steps
            px = x_left + half_span * t
            # Pointed gothic arch curve via sin^0.85
            pz = base_z + (peak_z - base_z) * (math.sin(t * math.pi * 0.5) ** 0.85)
            # Clamp slightly inside main stone arch
            pz = min(pz, gothic_arch_z(px) - 0.018)
            pts.append(Vector((px, 0.0, pz)))
        # Right descending curve
        for i in range(1, steps + 1):
            t = i / steps
            px = mid_x + half_span * t
            pz = base_z + (peak_z - base_z) * (math.cos(t * math.pi * 0.5) ** 0.85)
            pz = min(pz, gothic_arch_z(px) - 0.018)
            pts.append(Vector((px, 0.0, pz)))
        parts.append(add_quad_tube_along_points(name, pts, 0.0065, 0.0075, iron, rotate_45=False))

    # Three intersecting gothic iron arches spanning across the upper bars
    add_lancet_arch("Grate_GothicArch_L", -0.225, 0.000, upper_cross_z, 0.455, steps=3)
    add_lancet_arch("Grate_GothicArch_C", -0.115, 0.115, upper_cross_z, 0.488, steps=3)
    add_lancet_arch("Grate_GothicArch_R", 0.000, 0.225, upper_cross_z, 0.455, steps=3)

    return parts


def build_wood_lintel(mats: dict[str, bpy.types.Material]) -> list[bpy.types.Object]:
    """Dark oak lintel beams above the gothic arch + two diagonal knee braces + iron bolts."""
    parts: list[bpy.types.Object] = []
    wood = mats["wood_dark"]
    iron = mats["iron_dark"]

    # Twin horizontal oak lintel beams framing front & back of wall crown (with stones visible between them)
    lintel_len = 0.86
    lintel_z = 0.578
    lintel_h = 0.056
    lintel_d = 0.056
    lintel_y = 0.088
    for side, y_sign in (("Front", -1.0), ("Back", 1.0)):
        parts.append(
            add_box(
                f"Wood_Lintel_{side}",
                (lintel_len, lintel_d, lintel_h),
                (0.0, y_sign * lintel_y, lintel_z),
                wood,
            )
        )
        # Iron bolt heads along the oak lintel (stays within 0.25 m total Y)
        for idx, bx in enumerate((-0.34, 0.0, 0.34)):
            parts.append(
                add_box(
                    f"Lintel_Bolt_{side}_{idx}",
                    (0.018, 0.010, 0.018),
                    (bx, y_sign * (lintel_y + lintel_d * 0.5 + 0.002), lintel_z),
                    iron,
                )
            )

    # Two diagonal oak knee braces (mãos-francesas) supporting the lintel flanks
    brace_len = 0.185
    brace_h = 0.044
    brace_d = WALL_THICK + 0.016  # proud on both faces so it reads clearly from any angle
    for side, x_sign in (("L", -1.0), ("R", 1.0)):
        # Angled ~43 deg from outer jamb spandrel up to lintel underside
        parts.append(
            add_box(
                f"Wood_Brace_{side}",
                (brace_len, brace_d, brace_h),
                (x_sign * 0.305, 0.0, 0.502),
                wood,
                rot=(0.0, x_sign * math.radians(-43.0), 0.0),
            )
        )

    return parts


def build_interior_wall_window(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    parts: list[bpy.types.Object] = []
    parts.extend(build_plinth(mats))
    parts.extend(build_wall_masonry(mats))
    parts.extend(build_window_frame(mats))
    parts.extend(build_iron_grate(mats))
    parts.extend(build_wood_lintel(mats))
    return sk.finalize_and_ground(parts, ASSET_ID)


def get_dims(asset: bpy.types.Object) -> tuple[float, float, float]:
    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    dx = max(v.x for v in bbox) - min(v.x for v in bbox)
    dy = max(v.y for v in bbox) - min(v.y for v in bbox)
    dz = max(v.z for v in bbox) - min(v.z for v in bbox)
    return (round(dx, 4), round(dy, 4), round(dz, 4))


def main() -> None:
    sk.reset_scene()
    mats = sk.build_shared_materials()
    asset = build_interior_wall_window(mats)

    # Verify exclusively Mat_Outskirts_* materials
    mat_names = [slot.material.name for slot in asset.material_slots if slot.material]
    for mn in mat_names:
        assert mn.startswith("Mat_Outskirts_"), f"Forbidden material name: {mn}"

    # Required pipeline: finalize_and_ground -> polish_mesh_normals -> generate_consistent_uvs -> bake_and_attach_ao
    print("[step 1/7] polish_mesh_normals...", flush=True)
    sk.polish_mesh_normals(asset, merge_dist=0.0005, auto_smooth_angle_deg=30.0)
    print("[step 2/7] generate_consistent_uvs...", flush=True)
    uv0, uv1 = sk.generate_consistent_uvs(asset, texel_scale=1.0, ao_uv_name="UVMap_AO", ao_margin=0.018)

    # Validate geometry & dimensions before expensive AO bake
    tris = sk.triangle_count(asset)
    dims = get_dims(asset)
    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    min_z = min(v.z for v in bbox)
    print(f"[check] tris={tris}/{MAX_TRIS}, dims={dims}, min_z={min_z:.6f}", flush=True)

    assert tris <= MAX_TRIS, f"{ASSET_ID} exceeded triangle budget: {tris} > {MAX_TRIS}"
    assert abs(min_z) < 1e-4, f"{ASSET_ID} base not grounded at Z=0: min_z={min_z}"
    assert abs(dims[0] - WALL_LEN) < 0.01, f"{ASSET_ID} X length out of spec: {dims[0]} != {WALL_LEN}"
    assert dims[1] <= PLINTH_THICK + 0.005, f"{ASSET_ID} Y thickness out of spec: {dims[1]} > {PLINTH_THICK}"
    assert abs(dims[2] - MAX_HEIGHT) < 0.025, f"{ASSET_ID} Z height out of spec: {dims[2]} vs {MAX_HEIGHT}"

    print("[step 3/7] bake_and_attach_ao (1024px, 24 samples)...", flush=True)
    sk.bake_and_attach_ao(
        asset,
        ao_output_png=AO_PNG,
        resolution=1024,
        samples=24,
        distance=0.55,
        gamma=1.45,
        ao_uv_name="UVMap_AO",
        ao_strength=0.85,
    )

    print("[step 4/7] save_blend...", flush=True)
    sk.save_blend(BLEND_PATH)
    print("[step 5/7] export_glb...", flush=True)
    sk.export_glb(asset, GLB_PATH)
    print("[step 6/7] render_preview (_34.png)...", flush=True)
    sk.render_preview(asset, PREVIEW_34, size=512)
    print("[step 7/7] render_preview_iso (_iso.png)...", flush=True)
    sk.render_preview_iso(asset, PREVIEW_ISO, size=512)

    glb_size = os.path.getsize(GLB_PATH)
    assert glb_size > 10_000, f"GLB too small: {glb_size} bytes"

    report = {
        "asset_id": ASSET_ID,
        "tris": tris,
        "max_tris": MAX_TRIS,
        "dims_xyz": dims,
        "min_z": round(min_z, 6),
        "uv_layers": [uv0, uv1],
        "materials": mat_names,
        "glb_path": GLB_PATH,
        "glb_bytes": glb_size,
        "blend_path": BLEND_PATH,
        "ao_png": AO_PNG,
        "preview_34": PREVIEW_34,
        "preview_iso": PREVIEW_ISO,
    }
    print("=== INTERIOR_WALL_WINDOW_REPORT ===")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
