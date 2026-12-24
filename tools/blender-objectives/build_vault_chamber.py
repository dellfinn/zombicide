"""Build procedural 3D Monumental Iron-Hatch Vault Chamber in Blender 5.x.

Single shared GLB (`previews/pecas/camara-cripta.glb`) reused for both Yellow
and Violet Vault Chambers in `VaultChamber3D.tsx`. The runtime swaps lantern
glass emission (`Mat_Vault_LanternGlass`) and corner metal accent tint
(`Mat_Vault_AccentTrim`) plus radial floor glow so only one GLB is loaded and
zero extra PointLights are added.

Isometric orientation contract (camera at +X, -Y, +Z looking at origin):
  - Back-Left  (-X): Stone brick wall with leaning wooden ladder + 2 iron straps
  - Back-Right (+Y): Stone brick wall with upright wooden/iron flap, hanging
                     heavy chains, and outer hinged grate door behind it
  - Front-Left (-Y): Timber beam with 2 heavy chain anchors + monumental open
                     double-grate hatch resting gently sloped onto the ground
  - Front-Right(+X): Clean timber beam with 2 riveted iron straps (open view in)

Usage:
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  /Applications/Blender.app/Contents/MacOS/Blender --background \
    --python tools/blender-objectives/build_vault_chamber.py
"""

from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
KIT_DIR = os.path.join(REPO_ROOT, "tools", "blender-kit")
if KIT_DIR not in sys.path:
    sys.path.insert(0, KIT_DIR)

import style_kit  # noqa: E402
from style_kit import (  # noqa: E402
    bake_and_attach_ao,
    build_shared_materials,
    export_glb,
    finalize_and_ground,
    generate_consistent_uvs,
    get_or_create_material,
    hex_to_rgba,
    polish_mesh_normals,
    render_and_compare,
    save_blend,
    total_triangle_count,
)

# ---------------------------------------------------------------------------
# Preview rig tuned for Cycles CPU & isometric comparison matching reference
# ---------------------------------------------------------------------------
_orig_setup_preview_rig = style_kit._setup_preview_rig


_PREVIEW_GLOW_HEX = "#ffae38"
_PREVIEW_GLOW_ENERGY = 210.0


def _chamber_preview_rig(assets, size):
    center, radius, dist, created = _orig_setup_preview_rig(assets, size)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = False

    if scene.world and scene.world.use_nodes:
        bg = scene.world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs[0].default_value = hex_to_rgba("#121822")
            bg.inputs[1].default_value = 0.76

    # Interior lantern bounce (swapped between amber & violet for dual verification)
    fill_data = bpy.data.lights.new("_ChamberLanternGlow", type="POINT")
    fill_data.energy = _PREVIEW_GLOW_ENERGY
    fill_data.shadow_soft_size = 0.75
    fill_data.color = hex_to_rgba(_PREVIEW_GLOW_HEX)[:3]
    fill = bpy.data.objects.new("_ChamberLanternGlow", fill_data)
    scene.collection.objects.link(fill)
    fill.location = center + Vector((0.0, 0.0, 0.82))
    created.append(fill)

    # Cool moonlit top-front fill so the open iron hatch & grates read clearly
    sky_data = bpy.data.lights.new("_ChamberMoonFill", type="AREA")
    sky_data.energy = 240.0
    sky_data.size = 5.4
    sky_data.color = hex_to_rgba("#b8d0ee")[:3]
    sky = bpy.data.objects.new("_ChamberMoonFill", sky_data)
    scene.collection.objects.link(sky)
    sky.location = center + Vector((dist * 0.45, -dist * 0.65, dist * 1.15))
    sky.rotation_euler = (center - sky.location).to_track_quat("-Z", "Y").to_euler()
    created.append(sky)

    return center, radius, dist, created


style_kit._setup_preview_rig = _chamber_preview_rig

# Output paths
BLEND_DIR = os.path.join(SCRIPT_DIR, "blend")
PREVIEW_DIR = os.path.join(SCRIPT_DIR, "previews")
PECAS_DIR = os.path.join(REPO_ROOT, "previews", "pecas")
REF_YELLOW_CROP = os.path.join(PREVIEW_DIR, "ref_vault_chamber_yellow_crop.png")
REF_VIOLET_CROP = os.path.join(PREVIEW_DIR, "ref_vault_chamber_violet_crop.png")

ITERATION = 3

# ---------------------------------------------------------------------------
# Proportions (world meters, aligned with VaultChamber3D bounds = 3.10m)
# ---------------------------------------------------------------------------
OUTER_W = 3.10  # Outer timber frame width (X)
OUTER_D = 3.10  # Outer timber frame depth (Y)
BEAM_W = 0.34  # Timber beam thickness in XY
INNER_W = OUTER_W - 2.0 * BEAM_W  # 2.42m open interior X
INNER_D = OUTER_D - 2.0 * BEAM_W  # 2.42m open interior Y
HALF_OUT = OUTER_W * 0.5  # 1.55m
HALF_IN = INNER_W * 0.5  # 1.21m

FLOOR_Z = 0.05  # Top of flagstone floor
WALL_TOP_Z = 0.62  # Top of brick walls (4-5 visible brick courses, authentic pit depth)
BEAM_TOP_Z = 0.82  # Top of heavy timber rim


# ---------------------------------------------------------------------------
# Low-level BMesh builders
# ---------------------------------------------------------------------------


def _add_box(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    z0: float,
    z1: float,
    sx: float,
    sy: float,
    mat_idx: int,
    taper_top: float = 1.0,
    rot_euler: tuple[float, float, float] | None = None,
    pivot: Vector | None = None,
) -> None:
    hx, hy = sx * 0.5, sy * 0.5
    htx, hty = hx * taper_top, hy * taper_top
    pts = [
        Vector((-hx, -hy, z0)),
        Vector((hx, -hy, z0)),
        Vector((hx, hy, z0)),
        Vector((-hx, hy, z0)),
        Vector((-htx, -hty, z1)),
        Vector((htx, -hty, z1)),
        Vector((htx, hty, z1)),
        Vector((-htx, hty, z1)),
    ]
    rot_m = Euler(rot_euler, "XYZ").to_matrix() if rot_euler is not None else None
    center = Vector((cx, cy, 0.0))
    verts = []
    for p in pts:
        w = Vector((p.x + center.x, p.y + center.y, p.z))
        if rot_m is not None:
            origin = pivot if pivot is not None else Vector((cx, cy, (z0 + z1) * 0.5))
            w = origin + (rot_m @ (w - origin))
        verts.append(bm.verts.new(w))

    for fi in (
        (0, 3, 2, 1),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (1, 2, 6, 5),
        (2, 3, 7, 6),
        (3, 0, 4, 7),
    ):
        f = bm.faces.new([verts[i] for i in fi])
        f.material_index = mat_idx


def _add_local_box(
    bm: bmesh.types.BMesh,
    xform: Matrix,
    cx: float,
    cy: float,
    cz: float,
    sx: float,
    sy: float,
    sz: float,
    mat_idx: int,
    taper_z: float = 1.0,
) -> None:
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    htx, hty = hx * taper_z, hy * taper_z
    pts = [
        Vector((cx - hx, cy - hy, cz - hz)),
        Vector((cx + hx, cy - hy, cz - hz)),
        Vector((cx + hx, cy + hy, cz - hz)),
        Vector((cx - hx, cy + hy, cz - hz)),
        Vector((cx - htx, cy - hty, cz + hz)),
        Vector((cx + htx, cy - hty, cz + hz)),
        Vector((cx + htx, cy + hty, cz + hz)),
        Vector((cx - htx, cy + hty, cz + hz)),
    ]
    verts = [bm.verts.new(xform @ p) for p in pts]
    for fi in (
        (0, 3, 2, 1),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (1, 2, 6, 5),
        (2, 3, 7, 6),
        (3, 0, 4, 7),
    ):
        f = bm.faces.new([verts[i] for i in fi])
        f.material_index = mat_idx


def _add_prism(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    z0: float,
    z1: float,
    radius_bot: float,
    radius_top: float,
    sides: int,
    mat_idx: int,
    rot_z: float = 0.0,
) -> None:
    bot = []
    top = []
    for i in range(sides):
        ang = rot_z + (2.0 * math.pi * i) / sides
        ca, sa = math.cos(ang), math.sin(ang)
        bot.append(bm.verts.new((cx + radius_bot * ca, cy + radius_bot * sa, z0)))
        top.append(bm.verts.new((cx + radius_top * ca, cy + radius_top * sa, z1)))
    f_b = bm.faces.new(list(reversed(bot)))
    f_b.material_index = mat_idx
    f_t = bm.faces.new(top)
    f_t.material_index = mat_idx
    for i in range(sides):
        ni = (i + 1) % sides
        f = bm.faces.new([bot[i], bot[ni], top[ni], top[i]])
        f.material_index = mat_idx


def _add_chain_link(
    bm: bmesh.types.BMesh,
    xform: Matrix,
    length: float,
    width: float,
    thickness: float,
    mat_idx: int,
) -> None:
    hl = length * 0.5
    hw = width * 0.5
    t = thickness
    _add_local_box(bm, xform, 0.0, -hw + t * 0.5, 0.0, length, t, t, mat_idx)
    _add_local_box(bm, xform, 0.0, hw - t * 0.5, 0.0, length, t, t, mat_idx)
    _add_local_box(bm, xform, -hl + t * 0.5, 0.0, 0.0, t, width - t * 1.4, t, mat_idx)
    _add_local_box(bm, xform, hl - t * 0.5, 0.0, 0.0, t, width - t * 1.4, t, mat_idx)


def _add_beam_chain_arc_y(
    bm: bmesh.types.BMesh,
    cx: float,
    beam_y: float,
    dir_sign_y: float,
    mat_idx: int,
    mat_drum: int,
    include_wall_drop: bool = False,
) -> None:
    """Add a chunky drum collar + heavy iron chain arching over a Y-beam (Front-Left -Y or Back-Right +Y)."""
    collar_w = 0.22
    _add_box(
        bm,
        cx,
        beam_y,
        BEAM_TOP_Z - 0.03,
        BEAM_TOP_Z + 0.095,
        collar_w,
        BEAM_W + 0.08,
        mat_drum,
        taper_top=0.88,
    )
    arc_steps = 7
    for side_off in (-0.075, 0.075):
        for i in range(arc_steps):
            t = i / (arc_steps - 1)
            ang = math.pi * (0.06 + 0.88 * t)
            ly = beam_y + dir_sign_y * math.cos(ang) * (BEAM_W * 0.5 + 0.07)
            lz = BEAM_TOP_Z - 0.04 + math.sin(ang) * 0.175
            tangent_pitch = -(ang - math.pi * 0.5) * dir_sign_y
            twist = math.pi * 0.5 if (i % 2 == 1) else 0.0
            m = (
                Matrix.Translation((cx + side_off, ly, lz))
                @ Matrix.Rotation(math.pi * 0.5, 4, "Z")
                @ Matrix.Rotation(tangent_pitch, 4, "Y")
                @ Matrix.Rotation(twist, 4, "X")
            )
            _add_chain_link(bm, m, length=0.125, width=0.086, thickness=0.028, mat_idx=mat_idx)

    if include_wall_drop:
        drop_y = beam_y - dir_sign_y * (BEAM_W * 0.5 + 0.045)
        for j in range(5):
            lz = WALL_TOP_Z - 0.03 - j * 0.098
            if lz < FLOOR_Z + 0.06:
                break
            twist = math.pi * 0.5 if (j % 2 == 1) else 0.0
            m = (
                Matrix.Translation((cx, drop_y, lz))
                @ Matrix.Rotation(math.pi * 0.5, 4, "Y")
                @ Matrix.Rotation(twist, 4, "X")
            )
            _add_chain_link(bm, m, length=0.125, width=0.084, thickness=0.026, mat_idx=mat_idx)


# ---------------------------------------------------------------------------
# Sub-component builders
# ---------------------------------------------------------------------------


def _build_floor_and_walls(bm: bmesh.types.BMesh, m: dict[str, int]) -> None:
    """Build flagstone floor, inner plinth, and 4 coursed stone-brick walls."""
    _add_box(bm, 0.0, 0.0, 0.0, 0.028, OUTER_W - 0.04, OUTER_D - 0.04, m["stone_dark"])

    rows = 5
    row_h = INNER_D / rows
    gap = 0.028
    tile_patterns = (
        (0.24, 0.18, 0.22, 0.20, 0.16),
        (0.17, 0.23, 0.19, 0.24, 0.17),
        (0.22, 0.20, 0.23, 0.16, 0.19),
        (0.19, 0.24, 0.17, 0.21, 0.19),
        (0.23, 0.17, 0.21, 0.22, 0.17),
    )
    for r in range(rows):
        cy = -HALF_IN + (r + 0.5) * row_h
        weights = tile_patterns[r]
        cursor = -HALF_IN
        for c, w_frac in enumerate(weights):
            tw = INNER_W * w_frac
            cx = cursor + tw * 0.5
            cursor += tw
            jitter_z = ((r * 7 + c * 13) % 5 - 2) * 0.0025
            mat_key = "stone_mid" if (r + c) % 3 != 0 else "stone_floor_alt"
            _add_box(
                bm,
                cx,
                cy,
                0.024,
                FLOOR_Z + jitter_z,
                tw - gap,
                row_h - gap,
                m[mat_key],
                taper_top=0.95,
            )

    plinth_h = 0.075
    plinth_w = 0.08
    for sy in (-1.0, 1.0):
        _add_box(
            bm,
            0.0,
            sy * (HALF_IN - plinth_w * 0.5),
            FLOOR_Z - 0.01,
            FLOOR_Z + plinth_h,
            INNER_W,
            plinth_w,
            m["stone_dark"],
            taper_top=0.90,
        )
    for sx in (-1.0, 1.0):
        _add_box(
            bm,
            sx * (HALF_IN - plinth_w * 0.5),
            0.0,
            FLOOR_Z - 0.01,
            FLOOR_Z + plinth_h,
            plinth_w,
            INNER_D - plinth_w * 2.0,
            m["stone_dark"],
            taper_top=0.90,
        )

    core_t = BEAM_W - 0.05
    wall_c = HALF_IN + core_t * 0.5 + 0.02
    for sy in (-1.0, 1.0):
        _add_box(bm, 0.0, sy * wall_c, 0.0, WALL_TOP_Z, OUTER_W - 0.04, core_t, m["stone_dark"])
    for sx in (-1.0, 1.0):
        _add_box(
            bm,
            sx * wall_c,
            0.0,
            0.0,
            WALL_TOP_Z,
            core_t,
            OUTER_D - 2.0 * core_t - 0.02,
            m["stone_dark"],
        )

    courses = 4
    brick_z0 = FLOOR_Z + plinth_h - 0.01
    course_h = (WALL_TOP_Z - brick_z0) / courses
    bricks_per_row = 7
    brick_len = INNER_W / bricks_per_row
    brick_d = 0.055
    b_gap = 0.018

    for row in range(courses):
        z0 = brick_z0 + row * course_h
        z1 = z0 + course_h - 0.015
        stagger = 0.5 if (row % 2 == 1) else 0.0

        for sy in (-1.0, 1.0):
            by = sy * (HALF_IN + 0.008)
            for col in range(bricks_per_row + 1):
                x_left = -HALF_IN + (col - stagger) * brick_len
                x_right = x_left + brick_len
                cl = max(-HALF_IN, x_left)
                cr = min(HALF_IN, x_right)
                if cr - cl < 0.08:
                    continue
                bx = (cl + cr) * 0.5
                bl = (cr - cl) - b_gap
                mat_idx = m["stone_mid"] if (row + col) % 2 == 0 else m["stone_floor_alt"]
                _add_box(bm, bx, by, z0, z1, bl, brick_d, mat_idx, taper_top=0.96)

        for sx in (-1.0, 1.0):
            bx = sx * (HALF_IN + 0.008)
            for col in range(bricks_per_row + 1):
                y_left = -HALF_IN + (col - stagger) * brick_len
                y_right = y_left + brick_len
                cl = max(-HALF_IN, y_left)
                cr = min(HALF_IN, y_right)
                if cr - cl < 0.08:
                    continue
                by = (cl + cr) * 0.5
                bl = (cr - cl) - b_gap
                mat_idx = m["stone_mid"] if (row + col + 1) % 2 == 0 else m["stone_floor_alt"]
                _add_box(bm, bx, by, z0, z1, brick_d, bl, mat_idx, taper_top=0.96)

    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            _add_box(
                bm,
                sx * (HALF_IN - 0.02),
                sy * (HALF_IN - 0.02),
                FLOOR_Z,
                WALL_TOP_Z,
                0.12,
                0.12,
                m["stone_dark"],
            )


def _build_timber_frame_and_straps(bm: bmesh.types.BMesh, m: dict[str, int]) -> None:
    """Build heavy medieval timber top frame, corner metal plinths, and riveted iron straps."""
    beam_c = HALF_OUT - BEAM_W * 0.5
    corner_s = BEAM_W + 0.05

    span = OUTER_W - 2.0 * corner_s + 0.04
    # Front-Left (-Y) & Back-Right (+Y) timber beams
    for sy in (-1.0, 1.0):
        _add_box(
            bm,
            0.0,
            sy * beam_c,
            WALL_TOP_Z - 0.01,
            BEAM_TOP_Z,
            span,
            BEAM_W,
            m["wood_warm"],
            taper_top=0.96,
        )
    # Back-Left (-X) & Front-Right (+X) timber beams
    for sx in (-1.0, 1.0):
        _add_box(
            bm,
            sx * beam_c,
            0.0,
            WALL_TOP_Z - 0.01,
            BEAM_TOP_Z,
            BEAM_W,
            span,
            m["wood_warm"],
            taper_top=0.96,
        )

    # 4 corner metal-clad blocks (Mat_Vault_AccentTrim)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            cx = sx * beam_c
            cy = sy * beam_c
            _add_box(
                bm,
                cx,
                cy,
                WALL_TOP_Z - 0.04,
                BEAM_TOP_Z + 0.04,
                corner_s,
                corner_s,
                m["accent_trim"],
                taper_top=0.95,
            )
            for rz in (WALL_TOP_Z + 0.04, BEAM_TOP_Z - 0.04):
                _add_box(
                    bm,
                    cx + sx * (corner_s * 0.50),
                    cy + sy * 0.09,
                    rz - 0.015,
                    rz + 0.015,
                    0.024,
                    0.030,
                    m["iron_dark"],
                )
                _add_box(
                    bm,
                    cx + sx * 0.09,
                    cy + sy * (corner_s * 0.50),
                    rz - 0.015,
                    rz + 0.015,
                    0.030,
                    0.024,
                    m["iron_dark"],
                )

    # Riveted iron U-straps on Back-Left (-X) and Front-Right (+X) beams (3 straps per side like ref)
    for sx in (-1.0, 1.0):
        for sy_pos in (-0.70, 0.0, 0.70):
            _add_box(
                bm,
                sx * beam_c,
                sy_pos,
                WALL_TOP_Z - 0.02,
                BEAM_TOP_Z + 0.022,
                BEAM_W + 0.036,
                0.16,
                m["iron_forged"],
                taper_top=0.97,
            )
            for rx_off in (-0.095, 0.095):
                _add_prism(
                    bm,
                    sx * beam_c + rx_off,
                    sy_pos,
                    BEAM_TOP_Z + 0.018,
                    BEAM_TOP_Z + 0.036,
                    0.020,
                    0.012,
                    4,
                    m["iron_rivet"],
                    rot_z=math.pi * 0.25,
                )

    # Center strap on Back-Right (+Y) & Front-Left (-Y) beams between chain drums
    for sy in (-1.0, 1.0):
        _add_box(
            bm,
            0.0,
            sy * beam_c,
            WALL_TOP_Z - 0.02,
            BEAM_TOP_Z + 0.022,
            0.16,
            BEAM_W + 0.036,
            m["iron_forged"],
            taper_top=0.97,
        )


def _build_corner_lanterns(bm: bmesh.types.BMesh, m: dict[str, int]) -> None:
    """Build 4 wrought-iron corner posts with inward-pointing brackets and glowing hanging lanterns."""
    beam_c = HALF_OUT - BEAM_W * 0.5
    base_z = BEAM_TOP_Z + 0.04

    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            px = sx * beam_c
            py = sy * beam_c

            # Stepped iron pedestal base
            _add_box(bm, px, py, base_z, base_z + 0.06, 0.26, 0.26, m["iron_forged"], taper_top=0.86)
            _add_box(
                bm, px, py, base_z + 0.06, base_z + 0.16, 0.18, 0.18, m["iron_dark"], taper_top=0.72
            )

            # Vertical wrought-iron post + finial
            post_top = base_z + 0.80
            _add_prism(bm, px, py, base_z + 0.15, post_top, 0.046, 0.036, 6, m["iron_forged"])
            _add_prism(bm, px, py, post_top - 0.035, post_top + 0.02, 0.062, 0.054, 6, m["iron_dark"])
            _add_prism(bm, px, py, post_top + 0.02, post_top + 0.12, 0.038, 0.006, 4, m["iron_forged"])

            # Bracket arm pointing diagonally inward
            dir_in = Vector((-sx, -sy, 0.0)).normalized()
            arm_len = 0.38
            arm_z = post_top - 0.09
            ang_z = math.atan2(dir_in.y, dir_in.x)
            arm_mid = Vector((px, py, arm_z)) + dir_in * (arm_len * 0.5)
            arm_xform = Matrix.Translation(arm_mid) @ Matrix.Rotation(ang_z, 4, "Z")
            _add_local_box(bm, arm_xform, 0.0, 0.0, 0.0, arm_len, 0.036, 0.040, m["iron_forged"])

            # Diagonal support brace
            brace_mid = Vector((px, py, arm_z - 0.105)) + dir_in * (arm_len * 0.38)
            brace_xform = (
                Matrix.Translation(brace_mid)
                @ Matrix.Rotation(ang_z, 4, "Z")
                @ Matrix.Rotation(math.radians(-38.0), 4, "Y")
            )
            _add_local_box(bm, brace_xform, 0.0, 0.0, 0.0, 0.28, 0.026, 0.028, m["iron_dark"])

            # Hanging medieval lantern (larger & crisper silhouette)
            tip = Vector((px, py, arm_z)) + dir_in * (arm_len - 0.03)
            lx, ly = tip.x, tip.y
            _add_prism(bm, lx, ly, arm_z - 0.075, arm_z - 0.01, 0.016, 0.016, 4, m["iron_dark"])
            cap_bot = arm_z - 0.195
            _add_prism(
                bm, lx, ly, cap_bot, arm_z - 0.07, 0.175, 0.026, 4, m["iron_forged"], rot_z=math.pi * 0.25
            )
            glass_bot = cap_bot - 0.25
            _add_prism(
                bm,
                lx,
                ly,
                glass_bot,
                cap_bot + 0.005,
                0.082,
                0.122,
                4,
                m["lantern_glass"],
                rot_z=math.pi * 0.25,
            )
            for c_ang in (0.0, math.pi * 0.5, math.pi, math.pi * 1.5):
                ca, sa = math.cos(c_ang), math.sin(c_ang)
                bar_r = 0.115
                _add_prism(
                    bm,
                    lx + bar_r * ca,
                    ly + bar_r * sa,
                    glass_bot - 0.01,
                    cap_bot + 0.005,
                    0.015,
                    0.017,
                    4,
                    m["iron_dark"],
                )
            _add_prism(
                bm,
                lx,
                ly,
                glass_bot - 0.055,
                glass_bot + 0.005,
                0.055,
                0.102,
                4,
                m["iron_forged"],
                rot_z=math.pi * 0.25,
            )


def _build_wooden_ladder(bm: bmesh.types.BMesh, m: dict[str, int]) -> None:
    """Build wooden ladder leaning against Back-Left (-X) inner brick wall (visible in ref!)."""
    ladder_y = -0.48
    ladder_w = 0.46
    rail_len = 0.90
    tilt_rad = math.radians(17.5)  # leans cleanly against the -X timber beam

    base_x = -HALF_IN + 0.27
    base_z = FLOOR_Z
    # Local Y = ladder width, Local Z = ladder length, tilted toward -X around Y axis
    xform = Matrix.Translation((base_x, ladder_y, base_z)) @ Matrix.Rotation(-tilt_rad, 4, "Y")

    for ry in (-ladder_w * 0.5, ladder_w * 0.5):
        _add_local_box(bm, xform, 0.0, ry, rail_len * 0.5, 0.068, 0.058, rail_len, m["wood_warm"])

    for i in range(6):
        rz = 0.11 + i * 0.136
        _add_local_box(bm, xform, 0.0, 0.0, rz, 0.044, ladder_w - 0.04, 0.044, m["wood_dark"])


def _build_hatch_door_leaf(
    bm: bmesh.types.BMesh,
    xform: Matrix,
    width: float,
    length: float,
    thickness: float,
    m: dict[str, int],
    with_pull_ring: bool = True,
) -> None:
    """Build a heavy plank-and-iron trapdoor leaf with two recessed iron-grate windows.

    Local coordinates:
      X in [0, width] (0 = hinge edge, width = outer free edge)
      Y in [-length/2, +length/2]
      Z in [-thickness/2, +thickness/2] (+Z = top face)
    """
    cx = width * 0.5
    ht = thickness * 0.5

    # Dark cavity plate behind the two grate windows
    _add_local_box(bm, xform, cx, 0.0, -ht * 0.45, width - 0.08, length - 0.08, thickness * 0.35, m["iron_dark"])

    win_y = 0.46
    win_w = 0.38
    win_l = 0.40
    side_w = (width - win_w) * 0.5
    _add_local_box(
        bm, xform, side_w * 0.5 + 0.02, 0.0, 0.0, side_w - 0.02, length - 0.06, thickness * 0.78, m["wood_hatch"]
    )
    _add_local_box(
        bm,
        xform,
        width - side_w * 0.5 - 0.02,
        0.0,
        0.0,
        side_w - 0.02,
        length - 0.06,
        thickness * 0.78,
        m["wood_hatch"],
    )
    mid_len = (win_y - win_l * 0.5) * 2.0
    _add_local_box(bm, xform, cx, 0.0, 0.0, win_w + 0.04, mid_len, thickness * 0.78, m["wood_hatch"])
    end_len = (length * 0.5) - (win_y + win_l * 0.5)
    for sy in (-1.0, 1.0):
        _add_local_box(
            bm,
            xform,
            cx,
            sy * (length * 0.5 - end_len * 0.5 - 0.02),
            0.0,
            win_w + 0.04,
            end_len,
            thickness * 0.78,
            m["wood_hatch"],
        )

    # Forged-iron perimeter frame + center cross-strap
    rail = 0.11
    frame_z = ht * 0.38
    frame_h = thickness * 0.94
    _add_local_box(bm, xform, rail * 0.5, 0.0, frame_z, rail, length, frame_h, m["iron_forged"])
    _add_local_box(bm, xform, width - rail * 0.5, 0.0, frame_z, rail, length, frame_h, m["iron_forged"])
    for sy in (-1.0, 0.0, 1.0):
        ry = sy * (length * 0.5 - rail * 0.5)
        strap_w = rail * (1.28 if sy == 0.0 else 1.0)
        _add_local_box(bm, xform, cx, ry, frame_z + 0.009, width, strap_w, frame_h, m["iron_forged"])

    # Bright forged rivets all around the perimeter frame
    for ry in (-0.92, -0.60, -0.28, 0.0, 0.28, 0.60, 0.92):
        for rx in (rail * 0.5, width - rail * 0.5):
            _add_local_box(bm, xform, rx, ry, ht + 0.032, 0.036, 0.036, 0.026, m["iron_rivet"])
    for rx in (0.34, 0.64, 0.94):
        for ry in (-length * 0.5 + rail * 0.5, 0.0, length * 0.5 - rail * 0.5):
            _add_local_box(bm, xform, rx, ry, ht + 0.034, 0.034, 0.034, 0.026, m["iron_rivet"])

    # Two recessed iron-grate windows (3x3 lattice bars)
    for sy in (-1.0, 1.0):
        wy = sy * win_y
        bezel = 0.044
        _add_local_box(
            bm, xform, cx - win_w * 0.5, wy, ht * 0.30, bezel, win_l + bezel, thickness * 0.78, m["iron_forged"]
        )
        _add_local_box(
            bm, xform, cx + win_w * 0.5, wy, ht * 0.30, bezel, win_l + bezel, thickness * 0.78, m["iron_forged"]
        )
        _add_local_box(
            bm, xform, cx, wy - win_l * 0.5, ht * 0.30, win_w + bezel, bezel, thickness * 0.78, m["iron_forged"]
        )
        _add_local_box(
            bm, xform, cx, wy + win_l * 0.5, ht * 0.30, win_w + bezel, bezel, thickness * 0.78, m["iron_forged"]
        )
        for bi in (-1, 0, 1):
            _add_local_box(bm, xform, cx + bi * 0.12, wy, ht * 0.16, 0.028, win_l, 0.030, m["iron_rivet"])
            _add_local_box(bm, xform, cx, wy + bi * 0.12, ht * 0.20, win_w, 0.028, 0.030, m["iron_rivet"])

    # Prominent curved-style iron pull handle on center cross-strap
    if with_pull_ring:
        hx = width - 0.22
        _add_local_box(bm, xform, hx, 0.0, ht + 0.040, 0.09, 0.16, 0.045, m["iron_dark"])
        _add_local_box(bm, xform, hx + 0.07, -0.095, ht + 0.052, 0.15, 0.034, 0.034, m["iron_rivet"])
        _add_local_box(bm, xform, hx + 0.07, 0.095, ht + 0.052, 0.15, 0.034, 0.034, m["iron_rivet"])
        _add_local_box(bm, xform, hx + 0.135, 0.0, ht + 0.052, 0.036, 0.225, 0.036, m["iron_rivet"])


def _build_open_hatches_and_chains(bm: bmesh.types.BMesh, m: dict[str, int]) -> None:
    """Build flung-open double hatches matching the exact reference silhouette:
      - Front-Left (-Y): monumental double-grate hatch resting gently sloped onto ground
      - Back-Right (+Y): upright reinforced wooden flap + outer grate leaf behind it
      - Heavy iron chain drums & links on both -Y and +Y beams
    """
    beam_c = HALF_OUT - BEAM_W * 0.5

    # 1. FRONT-LEFT (-Y) monumental hatch flung open outward toward -Y, resting gently (~18 deg)
    front_hinge = Vector((0.0, -HALF_OUT - 0.02, BEAM_TOP_Z - 0.14))
    # Rotate around Z by -90 deg so local +X goes toward -Y (outward), then pitch down 18 deg
    front_xform = (
        Matrix.Translation(front_hinge)
        @ Matrix.Rotation(-math.pi * 0.5, 4, "Z")
        @ Matrix.Rotation(math.radians(18.0), 4, "Y")
    )
    _build_hatch_door_leaf(
        bm,
        xform=front_xform,
        width=1.28,
        length=2.14,
        thickness=0.11,
        m=m,
        with_pull_ring=True,
    )

    # 2. BACK-RIGHT (+Y) upright reinforced wooden-and-iron flap standing on the +Y timber beam
    flap_y = HALF_OUT - 0.04
    flap_h = 0.78
    flap_len = 2.08
    _add_box(bm, 0.0, flap_y, BEAM_TOP_Z - 0.02, BEAM_TOP_Z + flap_h, flap_len, 0.11, m["wood_warm"])
    _add_box(
        bm,
        0.0,
        flap_y,
        BEAM_TOP_Z + flap_h - 0.06,
        BEAM_TOP_Z + flap_h + 0.025,
        flap_len + 0.04,
        0.14,
        m["iron_forged"],
    )
    for fx in (-flap_len * 0.5 + 0.05, -0.58, 0.0, 0.58, flap_len * 0.5 - 0.05):
        _add_box(
            bm,
            fx,
            flap_y,
            BEAM_TOP_Z - 0.02,
            BEAM_TOP_Z + flap_h,
            0.09,
            0.145,
            m["iron_forged"],
        )

    # 3. BACK-RIGHT (+Y) outer grate hatch resting gently behind the upright flap (+Y outward)
    back_hinge = Vector((0.0, HALF_OUT + 0.04, BEAM_TOP_Z - 0.18))
    back_xform = (
        Matrix.Translation(back_hinge)
        @ Matrix.Rotation(math.pi * 0.5, 4, "Z")
        @ Matrix.Rotation(math.radians(16.0), 4, "Y")
    )
    _build_hatch_door_leaf(
        bm,
        xform=back_xform,
        width=1.22,
        length=2.08,
        thickness=0.11,
        m=m,
        with_pull_ring=True,
    )

    # 4. Heavy iron chains wrapped over Front-Left (-Y) and Back-Right (+Y) beams
    for cx in (-0.64, 0.64):
        _add_beam_chain_arc_y(
            bm, cx, -beam_c, dir_sign_y=-1.0, mat_idx=m["iron_rivet"], mat_drum=m["iron_forged"], include_wall_drop=False
        )
        _add_beam_chain_arc_y(
            bm, cx, beam_c, dir_sign_y=1.0, mat_idx=m["iron_rivet"], mat_drum=m["iron_forged"], include_wall_drop=True
        )


# ---------------------------------------------------------------------------
# Full build pipeline
# ---------------------------------------------------------------------------


def _clear_scene_preserve_ui() -> None:
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)
    for light in list(bpy.data.lights):
        if light.users == 0:
            bpy.data.lights.remove(light)
    for cam in list(bpy.data.cameras):
        if cam.users == 0:
            bpy.data.cameras.remove(cam)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def _get_view3d_override(asset: bpy.types.Object) -> dict:
    override: dict = {
        "active_object": asset,
        "object": asset,
        "selected_objects": [asset],
        "selected_editable_objects": [asset],
    }
    wm = bpy.context.window_manager
    if wm and wm.windows:
        win = wm.windows[0]
        override["window"] = win
        override["screen"] = win.screen
        for area in win.screen.areas:
            if area.type == "VIEW_3D":
                override["area"] = area
                for region in area.regions:
                    if region.type == "WINDOW":
                        override["region"] = region
                        break
                break
    return override


def _set_bsdf_colors(
    mat: bpy.types.Material,
    base_hex: str,
    emission_hex: str | None = None,
    emission_strength: float | None = None,
) -> None:
    if not mat.use_nodes:
        return
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        return
    bsdf.inputs["Base Color"].default_value = hex_to_rgba(base_hex)
    for n in mat.node_tree.nodes:
        if n.type == "MIX" and n.data_type == "RGBA":
            if not n.inputs[6].is_linked:
                n.inputs[6].default_value = hex_to_rgba(base_hex)
    if emission_hex is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = hex_to_rgba(emission_hex)
    if emission_strength is not None and "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = emission_strength


def build_vault_chamber() -> dict:
    global _PREVIEW_GLOW_HEX, _PREVIEW_GLOW_ENERGY
    _clear_scene_preserve_ui()
    shared = build_shared_materials()

    # Palette tuned directly to match ref_vault_chamber_yellow_crop.png (weathered oak & forged iron)
    mat_stone_mid = get_or_create_material(
        "Mat_Vault_StoneMid", "#574e42", roughness=0.90, noise_scale=7.0, bump_strength=0.26
    )
    mat_stone_dark = shared["stone_dark"]
    mat_stone_floor_alt = get_or_create_material(
        "Mat_Vault_StoneAlt", "#484037", roughness=0.92, noise_scale=7.5, bump_strength=0.26
    )
    mat_wood_warm = get_or_create_material(
        "Mat_Vault_WoodWarm", "#4b311d", roughness=0.82, noise_scale=12.0, bump_strength=0.22
    )
    mat_wood_dark = get_or_create_material(
        "Mat_Vault_WoodDark", "#332114", roughness=0.86, noise_scale=13.0, bump_strength=0.24
    )
    mat_wood_hatch = get_or_create_material(
        "Mat_Vault_WoodHatch", "#47382b", roughness=0.85, noise_scale=11.0, bump_strength=0.24
    )
    mat_iron_forged = get_or_create_material(
        "Mat_Vault_IronForged", "#4e5560", roughness=0.44, metallic=0.82, noise_scale=14.0, bump_strength=0.12
    )
    mat_iron_dark = shared["iron_dark"]
    mat_iron_rivet = get_or_create_material(
        "Mat_Vault_IronRivet", "#6d7584", roughness=0.38, metallic=0.86, noise_scale=16.0, bump_strength=0.10
    )
    # Runtime-recolorable corner metal plates & lantern glass (default: Yellow/Amber Vault)
    mat_accent_trim = get_or_create_material(
        "Mat_Vault_AccentTrim", "#b58734", roughness=0.40, metallic=0.80, noise_scale=14.0, bump_strength=0.12
    )
    mat_lantern_glass = get_or_create_material(
        "Mat_Vault_LanternGlass",
        "#ffaa22",
        roughness=0.26,
        metallic=0.0,
        emission_hex="#ff9418",
        emission_strength=4.2,
        bump_strength=0.0,
    )

    materials = [
        mat_stone_mid,
        mat_stone_dark,
        mat_stone_floor_alt,
        mat_wood_warm,
        mat_wood_dark,
        mat_wood_hatch,
        mat_iron_forged,
        mat_iron_dark,
        mat_iron_rivet,
        mat_accent_trim,
        mat_lantern_glass,
    ]
    mat_map = {
        "stone_mid": 0,
        "stone_dark": 1,
        "stone_floor_alt": 2,
        "wood_warm": 3,
        "wood_dark": 4,
        "wood_hatch": 5,
        "iron_forged": 6,
        "iron_dark": 7,
        "iron_rivet": 8,
        "accent_trim": 9,
        "lantern_glass": 10,
    }

    bm = bmesh.new()
    _build_floor_and_walls(bm, mat_map)
    _build_timber_frame_and_straps(bm, mat_map)
    _build_corner_lanterns(bm, mat_map)
    _build_wooden_ladder(bm, mat_map)
    _build_open_hatches_and_chains(bm, mat_map)

    mesh = bpy.data.meshes.new("Camara_Cripta")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("Camara_Cripta", mesh)
    bpy.context.scene.collection.objects.link(obj)
    for mat in materials:
        obj.data.materials.append(mat)

    with bpy.context.temp_override(**_get_view3d_override(obj)):
        asset = finalize_and_ground([obj], "Camara_Cripta")
        polish_mesh_normals(asset, merge_dist=0.0005, auto_smooth_angle_deg=32.0)
        generate_consistent_uvs(asset, texel_scale=1.2, ao_uv_name="UVMap_AO", ao_margin=0.018)

    ao_png = os.path.join(PREVIEW_DIR, "vault_chamber_ao.png")
    bake_and_attach_ao(
        asset,
        ao_output_png=ao_png,
        resolution=1024,
        samples=24,
        distance=0.95,
        gamma=1.35,
        ao_uv_name="UVMap_AO",
        ao_strength=0.78,
    )

    tris = total_triangle_count([asset])
    blend_path = os.path.join(BLEND_DIR, "vault_chamber.blend")
    glb_path = os.path.join(PECAS_DIR, "camara-cripta.glb")
    save_blend(blend_path)
    export_glb(asset, glb_path)

    _PREVIEW_GLOW_HEX = "#ffae38"
    _PREVIEW_GLOW_ENERGY = 210.0
    metrics_yellow = render_and_compare(
        asset,
        asset_id="vault_chamber",
        ref_crop_path=REF_YELLOW_CROP,
        iteration=ITERATION,
        preview_dir=PREVIEW_DIR,
        size=512,
    )

    # Verify that swapping ONLY the 2 runtime materials + light tint reproduces the Violet Vault
    _set_bsdf_colors(mat_accent_trim, "#5e3d7a")
    _set_bsdf_colors(mat_lantern_glass, "#cf62ff", emission_hex="#b942ff", emission_strength=4.4)
    _PREVIEW_GLOW_HEX = "#b64eff"
    _PREVIEW_GLOW_ENERGY = 240.0
    metrics_violet = render_and_compare(
        asset,
        asset_id="vault_chamber_violet",
        ref_crop_path=REF_VIOLET_CROP,
        iteration=ITERATION,
        preview_dir=PREVIEW_DIR,
        size=512,
    )

    # Restore default Amber/Yellow materials in live Blender scene
    _set_bsdf_colors(mat_accent_trim, "#b58734")
    _set_bsdf_colors(mat_lantern_glass, "#ffaa22", emission_hex="#ff9418", emission_strength=4.2)

    print(f"[vault_chamber] iter {ITERATION:02d} OK — {tris} tris -> {glb_path}")
    print(f"[vault_chamber] yellow metrics: {metrics_yellow}")
    print(f"[vault_chamber] violet metrics: {metrics_violet}")
    return {
        "tris": tris,
        "glb": glb_path,
        "blend": blend_path,
        "metrics_yellow": metrics_yellow,
        "metrics_violet": metrics_violet,
    }


if __name__ == "__main__":
    build_vault_chamber()
