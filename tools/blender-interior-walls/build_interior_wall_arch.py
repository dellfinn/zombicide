"""Procedural Blender 5.3+ builder for Zombicide Interior Wall: Open Gothic Arch.

Reference: references/interior-walls/interior_wall_arch.jpg
Contract:
  - Length (X): 1.667 m (1 modular cell = 5.0 / 3)
  - Thickness (Y): 0.22 m (pilasters up to 0.26 m)
  - Cutaway height (Z): 0.62 m at ends, gothic ogival arch rising to 0.82 m
  - Clear arch opening: width >= 0.72 m, height >= 0.68 m
  - Triangle budget: <= 1600 tris
  - Base grounded at Z = 0, centered in XY
  - Exclusive Mat_Outskirts_* materials from tools/blender-outskirts/style_kit.py
  - Pipeline: finalize_and_ground -> polish_mesh_normals -> generate_consistent_uvs
              -> bake_and_attach_ao (1024px, 24 samples) -> save_blend -> export_glb
              -> render_preview (_34.png) + render_preview_iso (_iso.png)

Usage:
    /Applications/Blender.app/Contents/MacOS/Blender --background \
        --python tools/blender-interior-walls/build_interior_wall_arch.py
"""

from __future__ import annotations

import json
import math
import os
import sys
from typing import Any

import bmesh
import bpy
from mathutils import Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STYLE_KIT_DIR = os.path.join(REPO_ROOT, "tools", "blender-outskirts")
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
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    return center, dist, created


sk._setup_preview_rig = _cycles_cpu_setup_preview_rig

ASSET_ID = "interior_wall_arch"
MAX_TRIS = 1600

WALL_LENGTH = 1.667
HALF_LEN = WALL_LENGTH * 0.5  # 0.8335 m
WALL_THICK = 0.22
PILASTER_THICK = 0.26
SIDE_HEIGHT = 0.62
CROWN_HEIGHT = 0.82

# Gothic ogival arch opening parameters
ARCH_HALF_SPAN = 0.375  # clear width = 0.750 m (>= 0.72 m)
ARCH_SPRING_Z = 0.260   # pilaster capital / springing line
ARCH_APEX_Z = 0.685     # clear opening height = 0.685 m (>= 0.68 m)

TOOLS_DIR = os.path.join(REPO_ROOT, "tools", "blender-interior-walls")
BLEND_PATH = os.path.join(TOOLS_DIR, "blend", f"{ASSET_ID}.blend")
PREVIEW_DIR = os.path.join(TOOLS_DIR, "previews")
AO_PATH = os.path.join(PREVIEW_DIR, "ao", f"{ASSET_ID}_ao.png")
PREVIEW_34_PATH = os.path.join(PREVIEW_DIR, f"{ASSET_ID}_34.png")
PREVIEW_ISO_PATH = os.path.join(PREVIEW_DIR, f"{ASSET_ID}_iso.png")
GLB_PATH = os.path.join(
    REPO_ROOT, "apps", "web", "public", "models", "interior-walls", f"{ASSET_ID}.glb"
)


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
) -> bpy.types.Object:
    """Create a low-poly angular chipped rubble stone (12 tris)."""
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
    bpy.context.view_layer.update()
    # Keep every rubble stone strictly at or above Z = 0 so finalize_and_ground
    # never lifts the wall plinth above the floor plane.
    min_world_z = min((obj.matrix_world @ v.co).z for v in obj.data.vertices)
    if min_world_z < 0.0:
        obj.location.z -= min_world_z
    obj.data.materials.append(mat)
    return obj


def add_quad_extrusion(
    name: str,
    pts_xz: list[tuple[float, float]],
    depth_y: float,
    mat: bpy.types.Material,
    y_offset: float = 0.0,
    bevel: float = 0.0,
) -> bpy.types.Object:
    """Extrude a 4-point convex polygon in the XZ plane along Y."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    hy = depth_y * 0.5
    front = [bm.verts.new((x, y_offset - hy, z)) for (x, z) in pts_xz]
    back = [bm.verts.new((x, y_offset + hy, z)) for (x, z) in pts_xz]
    n = len(pts_xz)
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], back[i], back[j], front[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if bevel > 0.0:
        sk.apply_bevel(obj, width=bevel, segments=1)
    return obj


def add_cylinder(
    name: str,
    radius1: float,
    radius2: float,
    depth: float,
    vertices: int,
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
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


def compute_ogival_arc() -> tuple[float, float, float]:
    """Return (center_offset_c, inner_radius_r, max_angle_rad) for a two-centered pointed arch.

    Right half-arch circle is centered at (-c, ARCH_SPRING_Z) with radius R = ARCH_HALF_SPAN + c.
    It starts at (+ARCH_HALF_SPAN, ARCH_SPRING_Z) (theta = 0) and reaches (0, ARCH_APEX_Z)
    at theta = max_angle.
    """
    w = ARCH_HALF_SPAN
    h = ARCH_APEX_Z - ARCH_SPRING_Z
    c = (h * h - w * w) / (2.0 * w)
    r_in = w + c
    max_angle = math.atan2(h, c)
    return c, r_in, max_angle


def build_interior_wall_arch(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    parts: list[bpy.types.Object] = []

    # ------------------------------------------------------------------
    # 1. Left & right masonry wing walls (flush at X = +-0.8335, Z = 0.62)
    # ------------------------------------------------------------------
    # Pilasters occupy X in [0.375, 0.505] on each side.
    # Side wings run from X = 0.500 to X = 0.8335 (length = 0.3335 m).
    wing_x_in = 0.495
    wing_x_out = HALF_LEN  # 0.8335
    wing_w = wing_x_out - wing_x_in
    wing_cx = (wing_x_in + wing_x_out) * 0.5

    for side, sign in (("L", -1.0), ("R", 1.0)):
        # Solid structural wing core up to Z = 0.56 (capped by stepped courses reaching 0.62)
        parts.append(
            add_box(
                f"Wing_Core_{side}",
                (wing_w, WALL_THICK - 0.012, 0.56),
                (sign * wing_cx, 0.0, 0.28),
                mats["stone_dark"],
            )
        )

        # Grounded mossy plinth along wing base
        parts.append(
            add_box(
                f"Wing_Base_{side}",
                (wing_w, WALL_THICK + 0.008, 0.09),
                (sign * wing_cx, 0.0, 0.045),
                mats["stone_moss"],
            )
        )

        # Articulated masonry courses on the side wing (alternating relief + exact 0.62m end height)
        courses = [
            # (z0, h, x_local_frac_start, x_local_frac_end, thick, y_off, mat)
            (0.09, 0.11, 0.00, 0.52, WALL_THICK + 0.004, -0.004, "stone_mid"),
            (0.09, 0.11, 0.52, 1.00, WALL_THICK, 0.002, "stone_dark"),
            (0.20, 0.11, 0.00, 0.42, WALL_THICK, 0.004, "stone_dark"),
            (0.20, 0.11, 0.42, 1.00, WALL_THICK + 0.006, -0.003, "stone_mid"),
            (0.31, 0.11, 0.00, 0.58, WALL_THICK + 0.005, -0.004, "stone_moss" if side == "L" else "stone_mid"),
            (0.31, 0.11, 0.58, 1.00, WALL_THICK, 0.003, "stone_dark"),
            (0.42, 0.10, 0.00, 0.46, WALL_THICK, -0.003, "stone_dark"),
            (0.42, 0.10, 0.46, 1.00, WALL_THICK + 0.004, 0.002, "stone_mid"),
            # Top course reaching exact Z = 0.62 m at outer edge for seamless modular join
            (0.52, 0.10, 0.00, 0.50, WALL_THICK + 0.002, 0.002, "stone_mid"),
            (0.52, 0.10, 0.50, 1.00, WALL_THICK, 0.0, "stone_dark"),
        ]
        for idx, (z0, h, f0, f1, th, yo, mkey) in enumerate(courses):
            xa = wing_x_in + f0 * wing_w
            xb = wing_x_in + f1 * wing_w
            bw = (xb - xa) - (0.004 if f1 < 1.0 else 0.0)
            bcx = (xa + xb) * 0.5
            parts.append(
                add_box(
                    f"Wing_Block_{side}_{idx}",
                    (bw, th, h - 0.004),
                    (sign * bcx, yo, z0 + h * 0.5),
                    mats[mkey],
                )
            )

    # ------------------------------------------------------------------
    # 2. Robust lateral pilasters with stepped base & gothic capital
    # ------------------------------------------------------------------
    pil_x_in = ARCH_HALF_SPAN  # 0.375 m -> clear width = 0.750 m
    pil_w = 0.125              # pilaster spans [0.375, 0.500]
    pil_cx = pil_x_in + pil_w * 0.5  # 0.4375

    for side, sign in (("L", -1.0), ("R", 1.0)):
        # Lower base plinth (mossy dark stone, full pilaster thickness 0.26 m)
        parts.append(
            add_box(
                f"Pilaster_Plinth_{side}",
                (pil_w + 0.014, PILASTER_THICK, 0.055),
                (sign * (pil_cx + 0.007), 0.0, 0.0275),
                mats["stone_moss"],
            )
        )
        # Upper stepped base molding
        parts.append(
            add_box(
                f"Pilaster_BaseMold_{side}",
                (pil_w + 0.006, PILASTER_THICK - 0.016, 0.035),
                (sign * (pil_cx + 0.003), 0.0, 0.0725),
                mats["stone_dark"],
            )
        )
        # Main vertical pilaster shaft (recessed inner jamb + bold outer rib)
        parts.append(
            add_box(
                f"Pilaster_ShaftMain_{side}",
                (pil_w, PILASTER_THICK - 0.024, 0.155),
                (sign * pil_cx, 0.0, 0.090 + 0.0775),
                mats["stone_mid"],
            )
        )
        # Engaged colonnette / gothic rib on front & back of pilaster
        parts.append(
            add_box(
                f"Pilaster_Rib_{side}",
                (0.052, PILASTER_THICK - 0.006, 0.155),
                (sign * (pil_x_in + 0.045), 0.0, 0.090 + 0.0775),
                mats["stone_dark"],
            )
        )
        # Lower capital collar (necking)
        parts.append(
            add_box(
                f"Pilaster_CapNeck_{side}",
                (pil_w + 0.010, PILASTER_THICK - 0.008, 0.022),
                (sign * (pil_cx + 0.003), 0.0, 0.245 + 0.011),
                mats["stone_dark"],
            )
        )
        # Upper capital abacus (impost block at springing line Z = 0.267..0.295)
        # Keep inner edge >= 0.365 so clear opening stays >= 0.730 m
        parts.append(
            add_box(
                f"Pilaster_CapAbacus_{side}",
                (pil_w + 0.022, PILASTER_THICK, 0.028),
                (sign * (pil_cx + 0.004), 0.0, 0.267 + 0.014),
                mats["stone_mid"],
            )
        )

    # ------------------------------------------------------------------
    # 3. Pointed Gothic Ogival Arch: inner ring + sculpted voussoirs + keystone
    # ------------------------------------------------------------------
    c, r_in, max_angle = compute_ogival_arc()
    n_seg = 6  # 6 voussoirs per side + central keystone
    # Stop just before apex to leave clean wedge seat for the central keystone
    angle_end_voussoir = max_angle * 0.90

    for side, sign in (("L", -1.0), ("R", 1.0)):
        # For right half (sign=+1), circle center is at x = -c.
        # For left half (sign=-1), circle center is at x = +c.
        cx_arc = -sign * c

        for i in range(n_seg):
            a0 = angle_end_voussoir * (i / n_seg)
            a1 = angle_end_voussoir * ((i + 1) / n_seg)
            # Subtle mortar gap
            gap = 0.008
            t0 = a0 + (gap if i > 0 else 0.0)
            t1 = a1 - gap

            # Outer sculpted voussoir (alternating radial height & subtle depth for hand-cut look)
            r_mid = r_in + 0.036
            r_out = r_in + (0.095 if i % 2 == 0 else 0.086)
            depth_v = PILASTER_THICK - (0.008 if i % 2 == 0 else 0.020)
            mkey = "stone_mid" if i % 2 == 0 else "stone_dark"

            def pt_on_arc(radius: float, theta: float) -> tuple[float, float]:
                x = cx_arc + sign * radius * math.cos(theta)
                z = ARCH_SPRING_Z + radius * math.sin(theta)
                return (x, z)

            # Outer arch voussoir
            pts_v = [
                pt_on_arc(r_mid, t0),
                pt_on_arc(r_mid, t1),
                pt_on_arc(r_out, t1),
                pt_on_arc(r_out, t0),
            ]
            parts.append(
                add_quad_extrusion(
                    f"Arch_Voussoir_{side}_{i}",
                    pts_v,
                    depth_y=depth_v,
                    mat=mats[mkey],
                )
            )

            # Recessed inner gothic molding / intrados ring (slightly narrower in Y)
            pts_in = [
                pt_on_arc(r_in, a0),
                pt_on_arc(r_in, a1),
                pt_on_arc(r_mid + 0.004, a1),
                pt_on_arc(r_mid + 0.004, a0),
            ]
            parts.append(
                add_quad_extrusion(
                    f"Arch_Intrados_{side}_{i}",
                    pts_in,
                    depth_y=WALL_THICK - 0.014,
                    mat=mats["stone_dark"],
                )
            )

    # Prominent tapered central gothic keystone at the pointed apex (X = 0)
    # Bottom tip sits cleanly at Z = ARCH_APEX_Z (0.685 m), top rises to 0.785 m
    keystone_pts = [
        (-0.036, ARCH_APEX_Z + 0.004),
        (0.036, ARCH_APEX_Z + 0.004),
        (0.056, ARCH_APEX_Z + 0.100),
        (-0.056, ARCH_APEX_Z + 0.100),
    ]
    parts.append(
        add_quad_extrusion(
            "Arch_Keystone",
            keystone_pts,
            depth_y=PILASTER_THICK,
            mat=mats["stone_mid"],
            bevel=0.008,
        )
    )

    # ------------------------------------------------------------------
    # 4. Stepped ruined masonry spandrels & crest over the arch (Z up to 0.82 m)
    # ------------------------------------------------------------------
    # Build solid stepped masonry climbing from the side wings (Z = 0.62) over the
    # arch haunches up to the central ruined crest at Z = 0.82 m, leaving the
    # pointed opening completely open.
    for side, sign in (("L", -1.0), ("R", 1.0)):
        # Lower spandrel backing directly above pilaster capital (X = 0.39..0.51, Z = 0.295..0.52)
        parts.append(
            add_box(
                f"Spandrel_Low_{side}",
                (0.115, WALL_THICK, 0.225),
                (sign * 0.455, 0.0, 0.295 + 0.1125),
                mats["stone_dark"],
            )
        )
        # Mid spandrel block (X = 0.34..0.51, Z = 0.52..0.63)
        parts.append(
            add_box(
                f"Spandrel_Mid_{side}",
                (0.165, WALL_THICK + 0.004, 0.110),
                (sign * 0.425, 0.002 * sign, 0.52 + 0.055),
                mats["stone_mid"],
            )
        )
        # Stepped haunch blocks climbing along the arch extrados
        haunch_steps = [
            # (cx, z0, w, h, d, y_off, rot_y_deg, mat)
            (0.375, 0.630, 0.130, 0.068, WALL_THICK - 0.004, -0.003, -2.0, "stone_dark"),
            (0.265, 0.680, 0.140, 0.072, WALL_THICK + 0.002, 0.003, -4.0, "stone_mid"),
            (0.155, 0.725, 0.135, 0.070, WALL_THICK - 0.002, -0.002, -3.0, "stone_dark"),
        ]
        for j, (cx, z0, bw, bh, bd, yo, ry, mkey) in enumerate(haunch_steps):
            parts.append(
                add_box(
                    f"Arch_Step_{side}_{j}",
                    (bw, bd, bh),
                    (sign * cx, yo, z0 + bh * 0.5),
                    mats[mkey],
                    rot=(0.0, math.radians(ry * sign), 0.0),
                )
            )

    # Central stepped crown capstones reaching exact Z = 0.82 m
    crown_blocks = [
        ("Arch_Crown_L", (0.110, WALL_THICK - 0.006, 0.052), (-0.095, 0.002, 0.785), (0.0, math.radians(2.0), 0.0), "stone_mid"),
        ("Arch_Crown_C", (0.120, WALL_THICK + 0.004, 0.056), (0.000, -0.002, 0.792), (0.0, 0.0, 0.0), "stone_dark"),
        ("Arch_Crown_R", (0.105, WALL_THICK - 0.008, 0.048), (0.095, 0.002, 0.782), (0.0, math.radians(-2.5), 0.0), "stone_mid"),
    ]
    for cname, csz, cloc, crot, mkey in crown_blocks:
        parts.append(add_box(cname, csz, cloc, mats[mkey], rot=crot))

    # ------------------------------------------------------------------
    # 5. Discreet base rubble / loose stones along lateral bases only
    #    (strictly outside X in [-0.375, +0.375], balanced in Y so wall stays centered)
    # ------------------------------------------------------------------
    rubble_specs = [
        # Front-left cluster (-Y, near left wing & pilaster base)
        ((0.095, 0.070, 0.055), (-0.64, -0.145, 0.026), (8, -12, 22), 11, "stone_mid"),
        ((0.075, 0.060, 0.042), (-0.54, -0.155, 0.020), (-6, 10, -28), 12, "stone_dark"),
        ((0.065, 0.052, 0.036), (-0.74, -0.138, 0.017), (10, 6, 38), 13, "stone_moss"),
        # Front-right cluster (-Y, near right wing base)
        ((0.090, 0.068, 0.052), (0.62, -0.148, 0.025), (-8, 12, -24), 14, "stone_dark"),
        ((0.070, 0.055, 0.038), (0.73, -0.140, 0.018), (12, -8, 34), 15, "stone_mid"),
        # Subtle back-side stones (+Y) to balance bounding box symmetry around Y = 0
        ((0.080, 0.062, 0.044), (-0.62, 0.148, 0.021), (-7, 9, 18), 16, "stone_moss"),
        ((0.085, 0.065, 0.048), (0.65, 0.152, 0.023), (9, -11, -30), 17, "stone_dark"),
    ]
    for idx, (sz, loc, rdeg, seed, mkey) in enumerate(rubble_specs):
        rot = tuple(math.radians(a) for a in rdeg)
        parts.append(add_chipped_stone(f"Base_Rubble_{idx}", sz, loc, mats[mkey], rot=rot, seed=seed, chip=0.14))

    # ------------------------------------------------------------------
    # 6. Wrought-iron torch sconce (left of arch, front -Y face) + emissive flame
    # ------------------------------------------------------------------
    tx = -0.545
    ty = -WALL_THICK * 0.5 - 0.006  # -0.116 (flush on front wall face)
    tz = 0.375

    # Forged iron wall backplate
    parts.append(
        add_box(
            "Torch_Backplate",
            (0.032, 0.012, 0.105),
            (tx, ty - 0.004, tz),
            mats["iron_dark"],
        )
    )
    # Upper & lower iron bracket arms projecting out from wall
    parts.append(
        add_box(
            "Torch_Arm_Top",
            (0.014, 0.042, 0.012),
            (tx, ty - 0.025, tz + 0.026),
            mats["iron_dark"],
        )
    )
    parts.append(
        add_box(
            "Torch_Arm_Bot",
            (0.014, 0.030, 0.012),
            (tx, ty - 0.018, tz - 0.028),
            mats["iron_dark"],
        )
    )
    # Iron ring collar gripping the torch shaft
    parts.append(
        add_cylinder(
            "Torch_Collar",
            radius1=0.016,
            radius2=0.018,
            depth=0.016,
            vertices=6,
            loc=(tx, ty - 0.044, tz + 0.022),
            mat=mats["iron_dark"],
            rot=(math.radians(16.0), 0.0, 0.0),
        )
    )
    # Angled torch handle (charred wood)
    parts.append(
        add_cylinder(
            "Torch_Handle",
            radius1=0.009,
            radius2=0.015,
            depth=0.115,
            vertices=6,
            loc=(tx, ty - 0.040, tz + 0.010),
            mat=mats["wood_charred"],
            rot=(math.radians(16.0), 0.0, 0.0),
        )
    )
    # Wrought-iron brazier basket / cup at torch head
    parts.append(
        add_cylinder(
            "Torch_Cup",
            radius1=0.016,
            radius2=0.025,
            depth=0.030,
            vertices=6,
            loc=(tx, ty - 0.056, tz + 0.068),
            mat=mats["iron_dark"],
            rot=(math.radians(16.0), 0.0, 0.0),
        )
    )
    # Glowing ember / flame core (Mat_Outskirts_Ember)
    parts.append(
        add_cylinder(
            "Torch_Flame_Base",
            radius1=0.020,
            radius2=0.014,
            depth=0.026,
            vertices=6,
            loc=(tx, ty - 0.060, tz + 0.088),
            mat=mats["ember"],
            rot=(math.radians(6.0), 0.0, 0.0),
        )
    )
    parts.append(
        add_cylinder(
            "Torch_Flame_Tip",
            radius1=0.014,
            radius2=0.002,
            depth=0.044,
            vertices=6,
            loc=(tx, ty - 0.062, tz + 0.120),
            mat=mats["ember"],
            rot=(math.radians(4.0), 0.0, 0.0),
        )
    )

    # Finalize and ground (centers XY and grounds min_z to 0.0)
    asset = sk.finalize_and_ground(parts, ASSET_ID)
    return asset


def get_dims(asset: bpy.types.Object) -> tuple[float, float, float]:
    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    dx = max(v.x for v in bbox) - min(v.x for v in bbox)
    dy = max(v.y for v in bbox) - min(v.y for v in bbox)
    dz = max(v.z for v in bbox) - min(v.z for v in bbox)
    return (round(dx, 4), round(dy, 4), round(dz, 4))


def main() -> None:
    sk.reset_scene()
    mats = sk.build_shared_materials()
    asset = build_interior_wall_arch(mats)

    # Mandatory Blender pipeline
    sk.polish_mesh_normals(asset, merge_dist=0.0005, auto_smooth_angle_deg=30.0)
    sk.generate_consistent_uvs(
        asset, texel_scale=1.0, ao_uv_name="UVMap_AO", ao_margin=0.018
    )
    sk.bake_and_attach_ao(
        asset,
        ao_output_png=AO_PATH,
        resolution=1024,
        samples=24,
        distance=1.15,
        gamma=1.45,
        ao_uv_name="UVMap_AO",
        ao_strength=0.85,
    )

    tris = sk.triangle_count(asset)
    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    min_z = min(v.z for v in bbox)
    dims = get_dims(asset)
    mat_names = [slot.material.name for slot in asset.material_slots if slot.material]
    uv_names = [layer.name for layer in asset.data.uv_layers]

    assert tris <= MAX_TRIS, f"{ASSET_ID} exceeded triangle budget: {tris} > {MAX_TRIS}"
    assert abs(min_z) < 1e-4, f"{ASSET_ID} base not grounded at Z=0: min_z={min_z}"
    assert "UVMap" in uv_names and "UVMap_AO" in uv_names, f"Missing UV maps: {uv_names}"
    assert all(m.startswith("Mat_Outskirts_") for m in mat_names), (
        f"Non-standard material detected: {mat_names}"
    )

    sk.save_blend(BLEND_PATH)
    sk.export_glb(asset, GLB_PATH)
    sk.render_preview(asset, PREVIEW_34_PATH, size=512)
    sk.render_preview_iso(asset, PREVIEW_ISO_PATH, size=512)

    glb_size = os.path.getsize(GLB_PATH) if os.path.exists(GLB_PATH) else 0
    assert glb_size > 10 * 1024, f"GLB file too small ({glb_size} bytes): {GLB_PATH}"

    report: dict[str, Any] = {
        "asset_id": ASSET_ID,
        "tris": tris,
        "max_tris": MAX_TRIS,
        "dims_xyz_m": dims,
        "min_z": round(min_z, 6),
        "uv_layers": uv_names,
        "materials": mat_names,
        "glb_bytes": glb_size,
        "outputs": {
            "blend": BLEND_PATH,
            "ao": AO_PATH,
            "preview_34": PREVIEW_34_PATH,
            "preview_iso": PREVIEW_ISO_PATH,
            "glb": GLB_PATH,
        },
    }
    print("=== INTERIOR_WALL_ARCH_SUMMARY ===")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
