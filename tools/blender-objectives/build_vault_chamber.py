"""Build procedural 3D Monumental Iron-Hatch Vault Chamber in Blender 5.x (Iter 4 — Full PBR Bake + 4-Lantern Lightmap).

Single shared GLB (`previews/pecas/camara-cripta.glb`) reused for both Yellow
and Violet Vault Chambers in `VaultChamber3D.tsx`.

Key PBR & lighting upgrades in Iteration 4:
  1. Neutral cool dungeon-stone base albedo (block-by-block variation, mortar &
     cracks) so Yellow vs. Violet tinting comes naturally from the 4 lanterns.
  2. Procedural wood-grain (stretched Wave + Noise), weathered stone (Voronoi +
     Noise), and forged iron (Pointiness edge-wear + hammered bump) shaders
     baked into real 1024px image maps packed inside the GLB:
       - Base Color (Albedo)
       - Normal Map (Tangent Space)
       - Roughness Map
       - Ambient Occlusion (glTF Material Output -> Occlusion)
  3. Dedicated 4-lantern directional Lightmap baked in Cycles (white point
     lights inside the 4 corner lanterns, zero ambient) packed as `emissiveMap`
     so Three.js tints the entire chamber's lantern illumination in amber or
     violet at runtime with ZERO extra PointLights.
  4. Crafted geometry: individual plank boards with seams on hatches & upright
     flap, stepped brick relief, and subtle beveled edges.

Isometric orientation contract (camera at +X, -Y, +Z looking at origin):
  - Back-Left  (-X): Stone brick wall with leaning wooden ladder + 3 iron straps
  - Back-Right (+Y): Stone brick wall with upright plank flap, hanging heavy
                     chains, and outer hinged grate door behind it
  - Front-Left (-Y): Timber beam with 2 heavy chain anchors + monumental open
                     double-grate hatch resting gently sloped onto the ground
  - Front-Right(+X): Clean timber beam with 3 riveted iron straps (open view in)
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
    apply_bevel,
    bake_and_attach_ao,
    finalize_and_ground,
    generate_consistent_uvs,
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
_PREVIEW_GLOW_ENERGY = 220.0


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
            bg.inputs[0].default_value = hex_to_rgba("#101620")
            bg.inputs[1].default_value = 0.65

    # 4 subtle corner lantern lights in preview matching actual lantern positions
    for idx, (lx, ly, lz) in enumerate(_lantern_world_positions()):
        l_data = bpy.data.lights.new(f"_PreviewLantern_{idx}", type="POINT")
        l_data.energy = _PREVIEW_GLOW_ENERGY * 0.38
        l_data.shadow_soft_size = 0.22
        l_data.color = hex_to_rgba(_PREVIEW_GLOW_HEX)[:3]
        l_obj = bpy.data.objects.new(f"_PreviewLantern_{idx}", l_data)
        scene.collection.objects.link(l_obj)
        l_obj.location = Vector((lx, ly, lz))
        created.append(l_obj)

    # Cool moonlit top-front fill so open iron hatches & grates read clearly
    sky_data = bpy.data.lights.new("_ChamberMoonFill", type="AREA")
    sky_data.energy = 230.0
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

ITERATION = 4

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
WALL_TOP_Z = 0.62  # Top of brick walls (4-5 visible brick courses)
BEAM_TOP_Z = 0.82  # Top of heavy timber rim


def _lantern_world_positions() -> list[tuple[float, float, float]]:
    beam_c = HALF_OUT - BEAM_W * 0.5
    base_z = BEAM_TOP_Z + 0.04
    post_top = base_z + 0.80
    arm_z = post_top - 0.09
    arm_len = 0.38
    glass_mid_z = arm_z - 0.32
    pts = []
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            dir_in = Vector((-sx, -sy, 0.0)).normalized()
            tip = Vector((sx * beam_c, sy * beam_c, glass_mid_z)) + dir_in * (arm_len - 0.03)
            pts.append((tip.x, tip.y, tip.z))
    return pts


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
    collar_w = 0.24
    _add_box(
        bm,
        cx,
        beam_y,
        BEAM_TOP_Z - 0.03,
        BEAM_TOP_Z + 0.10,
        collar_w,
        BEAM_W + 0.08,
        mat_drum,
        taper_top=0.88,
    )
    arc_steps = 7
    for side_off in (-0.08, 0.08):
        for i in range(arc_steps):
            t = i / (arc_steps - 1)
            ang = math.pi * (0.06 + 0.88 * t)
            ly = beam_y + dir_sign_y * math.cos(ang) * (BEAM_W * 0.5 + 0.075)
            lz = BEAM_TOP_Z - 0.04 + math.sin(ang) * 0.18
            tangent_pitch = -(ang - math.pi * 0.5) * dir_sign_y
            twist = math.pi * 0.5 if (i % 2 == 1) else 0.0
            m = (
                Matrix.Translation((cx + side_off, ly, lz))
                @ Matrix.Rotation(math.pi * 0.5, 4, "Z")
                @ Matrix.Rotation(tangent_pitch, 4, "Y")
                @ Matrix.Rotation(twist, 4, "X")
            )
            _add_chain_link(bm, m, length=0.13, width=0.09, thickness=0.030, mat_idx=mat_idx)

    if include_wall_drop:
        drop_y = beam_y - dir_sign_y * (BEAM_W * 0.5 + 0.048)
        for j in range(5):
            lz = WALL_TOP_Z - 0.03 - j * 0.102
            if lz < FLOOR_Z + 0.06:
                break
            twist = math.pi * 0.5 if (j % 2 == 1) else 0.0
            m = (
                Matrix.Translation((cx, drop_y, lz))
                @ Matrix.Rotation(math.pi * 0.5, 4, "Y")
                @ Matrix.Rotation(twist, 4, "X")
            )
            _add_chain_link(bm, m, length=0.13, width=0.088, thickness=0.028, mat_idx=mat_idx)


# ---------------------------------------------------------------------------
# Sub-component builders
# ---------------------------------------------------------------------------


def _build_floor_and_walls(bm: bmesh.types.BMesh, m: dict[str, int]) -> None:
    """Build flagstone floor with mortar gaps, inner plinth, and stepped coursed stone-brick walls."""
    _add_box(bm, 0.0, 0.0, 0.0, 0.028, OUTER_W - 0.04, OUTER_D - 0.04, m["stone_dark"])

    rows = 5
    row_h = INNER_D / rows
    gap = 0.032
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
            jitter_z = ((r * 7 + c * 13) % 5 - 2) * 0.0035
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
                taper_top=0.93,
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
            taper_top=0.88,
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
            taper_top=0.88,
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
    b_gap = 0.020

    for row in range(courses):
        z0 = brick_z0 + row * course_h
        z1 = z0 + course_h - 0.016
        stagger = 0.5 if (row % 2 == 1) else 0.0

        for sy in (-1.0, 1.0):
            for col in range(bricks_per_row + 1):
                x_left = -HALF_IN + (col - stagger) * brick_len
                x_right = x_left + brick_len
                cl = max(-HALF_IN, x_left)
                cr = min(HALF_IN, x_right)
                if cr - cl < 0.08:
                    continue
                bx = (cl + cr) * 0.5
                bl = (cr - cl) - b_gap
                relief = ((row * 11 + col * 5) % 3 - 1) * 0.008
                by = sy * (HALF_IN + 0.008 - relief)
                mat_idx = m["stone_mid"] if (row + col) % 2 == 0 else m["stone_floor_alt"]
                _add_box(bm, bx, by, z0, z1, bl, 0.058, mat_idx, taper_top=0.94)

        for sx in (-1.0, 1.0):
            for col in range(bricks_per_row + 1):
                y_left = -HALF_IN + (col - stagger) * brick_len
                y_right = y_left + brick_len
                cl = max(-HALF_IN, y_left)
                cr = min(HALF_IN, y_right)
                if cr - cl < 0.08:
                    continue
                by = (cl + cr) * 0.5
                bl = (cr - cl) - b_gap
                relief = ((row * 7 + col * 9) % 3 - 1) * 0.008
                bx = sx * (HALF_IN + 0.008 - relief)
                mat_idx = m["stone_mid"] if (row + col + 1) % 2 == 0 else m["stone_floor_alt"]
                _add_box(bm, bx, by, z0, z1, 0.058, bl, mat_idx, taper_top=0.94)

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
    """Build heavy medieval timber top frame with paired plank seams, corner blocks & riveted straps."""
    beam_c = HALF_OUT - BEAM_W * 0.5
    corner_s = BEAM_W + 0.05
    span = OUTER_W - 2.0 * corner_s + 0.04

    # Twin timber planks per beam with subtle longitudinal groove between them
    sub_w = (BEAM_W - 0.016) * 0.5
    for sy in (-1.0, 1.0):
        for off in (-sub_w * 0.5 - 0.006, sub_w * 0.5 + 0.006):
            _add_box(
                bm,
                0.0,
                sy * beam_c + off,
                WALL_TOP_Z - 0.01,
                BEAM_TOP_Z,
                span,
                sub_w,
                m["wood_warm"],
                taper_top=0.96,
            )
    for sx in (-1.0, 1.0):
        for off in (-sub_w * 0.5 - 0.006, sub_w * 0.5 + 0.006):
            _add_box(
                bm,
                sx * beam_c + off,
                0.0,
                WALL_TOP_Z - 0.01,
                BEAM_TOP_Z,
                sub_w,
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

    # Riveted iron U-straps on Back-Left (-X) and Front-Right (+X) beams (3 per side)
    for sx in (-1.0, 1.0):
        for sy_pos in (-0.70, 0.0, 0.70):
            _add_box(
                bm,
                sx * beam_c,
                sy_pos,
                WALL_TOP_Z - 0.02,
                BEAM_TOP_Z + 0.024,
                BEAM_W + 0.038,
                0.16,
                m["iron_forged"],
                taper_top=0.97,
            )
            for rx_off in (-0.095, 0.095):
                _add_prism(
                    bm,
                    sx * beam_c + rx_off,
                    sy_pos,
                    BEAM_TOP_Z + 0.020,
                    BEAM_TOP_Z + 0.040,
                    0.022,
                    0.013,
                    4,
                    m["iron_rivet"],
                    rot_z=math.pi * 0.25,
                )

    for sy in (-1.0, 1.0):
        _add_box(
            bm,
            0.0,
            sy * beam_c,
            WALL_TOP_Z - 0.02,
            BEAM_TOP_Z + 0.024,
            0.16,
            BEAM_W + 0.038,
            m["iron_forged"],
            taper_top=0.97,
        )


def _build_corner_lanterns(bm: bmesh.types.BMesh, m: dict[str, int]) -> None:
    """Build 4 wrought-iron corner posts with inward-pointing brackets and trellised hanging lanterns."""
    beam_c = HALF_OUT - BEAM_W * 0.5
    base_z = BEAM_TOP_Z + 0.04

    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            px = sx * beam_c
            py = sy * beam_c

            _add_box(bm, px, py, base_z, base_z + 0.06, 0.26, 0.26, m["iron_forged"], taper_top=0.86)
            _add_box(
                bm, px, py, base_z + 0.06, base_z + 0.16, 0.18, 0.18, m["iron_dark"], taper_top=0.72
            )

            post_top = base_z + 0.80
            _add_prism(bm, px, py, base_z + 0.15, post_top, 0.046, 0.036, 6, m["iron_forged"])
            _add_prism(bm, px, py, post_top - 0.035, post_top + 0.02, 0.062, 0.054, 6, m["iron_dark"])
            _add_prism(bm, px, py, post_top + 0.02, post_top + 0.13, 0.038, 0.006, 4, m["iron_forged"])

            dir_in = Vector((-sx, -sy, 0.0)).normalized()
            arm_len = 0.38
            arm_z = post_top - 0.09
            ang_z = math.atan2(dir_in.y, dir_in.x)
            arm_mid = Vector((px, py, arm_z)) + dir_in * (arm_len * 0.5)
            arm_xform = Matrix.Translation(arm_mid) @ Matrix.Rotation(ang_z, 4, "Z")
            _add_local_box(bm, arm_xform, 0.0, 0.0, 0.0, arm_len, 0.036, 0.040, m["iron_forged"])

            brace_mid = Vector((px, py, arm_z - 0.105)) + dir_in * (arm_len * 0.38)
            brace_xform = (
                Matrix.Translation(brace_mid)
                @ Matrix.Rotation(ang_z, 4, "Z")
                @ Matrix.Rotation(math.radians(-38.0), 4, "Y")
            )
            _add_local_box(bm, brace_xform, 0.0, 0.0, 0.0, 0.28, 0.026, 0.028, m["iron_dark"])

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
            # Corner iron cage bars + mid-height trellis ring around lantern glass
            for c_ang in (0.0, math.pi * 0.5, math.pi, math.pi * 1.5):
                ca, sa = math.cos(c_ang), math.sin(c_ang)
                bar_r = 0.116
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
                glass_bot + 0.11,
                glass_bot + 0.135,
                0.108,
                0.114,
                4,
                m["iron_dark"],
                rot_z=math.pi * 0.25,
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
    """Build wooden ladder leaning against Back-Left (-X) inner brick wall."""
    ladder_y = -0.48
    ladder_w = 0.46
    rail_len = 0.90
    tilt_rad = math.radians(17.5)

    base_x = -HALF_IN + 0.27
    base_z = FLOOR_Z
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
    """Build a heavy individual-plank trapdoor leaf with iron frame, rivets & two grate windows."""
    cx = width * 0.5
    ht = thickness * 0.5

    # Dark cavity backing behind grate windows and plank seams
    _add_local_box(bm, xform, cx, 0.0, -ht * 0.48, width - 0.08, length - 0.08, thickness * 0.34, m["iron_dark"])

    win_y = 0.46
    win_w = 0.38
    win_l = 0.40
    side_w = (width - win_w) * 0.5

    # Individual wooden planks (2 strips on each side of the grate windows + center/end boards)
    plank_gap = 0.012
    for strip_x0 in (0.04, width - side_w):
        sub_pw = (side_w - 0.04 - plank_gap) * 0.5
        for pi in range(2):
            px = strip_x0 + sub_pw * 0.5 + pi * (sub_pw + plank_gap)
            pz_var = 0.003 if pi % 2 == 0 else -0.002
            _add_local_box(
                bm,
                xform,
                px,
                0.0,
                pz_var,
                sub_pw,
                length - 0.06,
                thickness * 0.78,
                m["wood_hatch"],
            )

    mid_len = (win_y - win_l * 0.5) * 2.0
    _add_local_box(bm, xform, cx, 0.0, 0.002, win_w + 0.02, mid_len - 0.01, thickness * 0.78, m["wood_hatch"])
    end_len = (length * 0.5) - (win_y + win_l * 0.5)
    for sy in (-1.0, 1.0):
        _add_local_box(
            bm,
            xform,
            cx,
            sy * (length * 0.5 - end_len * 0.5 - 0.02),
            -0.002,
            win_w + 0.02,
            end_len - 0.01,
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
            _add_local_box(bm, xform, cx + bi * 0.10, wy, ht * 0.16, 0.026, win_l, 0.030, m["iron_rivet"])
            _add_local_box(bm, xform, cx, wy + bi * 0.10, ht * 0.20, win_w, 0.026, 0.030, m["iron_rivet"])

    if with_pull_ring:
        hx = width - 0.22
        _add_local_box(bm, xform, hx, 0.0, ht + 0.040, 0.09, 0.16, 0.045, m["iron_dark"])
        _add_local_box(bm, xform, hx + 0.07, -0.095, ht + 0.052, 0.15, 0.034, 0.034, m["iron_rivet"])
        _add_local_box(bm, xform, hx + 0.07, 0.095, ht + 0.052, 0.15, 0.034, 0.034, m["iron_rivet"])
        _add_local_box(bm, xform, hx + 0.135, 0.0, ht + 0.052, 0.036, 0.225, 0.036, m["iron_rivet"])


def _build_open_hatches_and_chains(bm: bmesh.types.BMesh, m: dict[str, int]) -> None:
    beam_c = HALF_OUT - BEAM_W * 0.5

    # 1. FRONT-LEFT (-Y) monumental hatch flung open outward toward -Y
    front_hinge = Vector((0.0, -HALF_OUT - 0.02, BEAM_TOP_Z - 0.14))
    front_xform = (
        Matrix.Translation(front_hinge)
        @ Matrix.Rotation(-math.pi * 0.5, 4, "Z")
        @ Matrix.Rotation(math.radians(18.0), 4, "Y")
    )
    _build_hatch_door_leaf(
        bm, xform=front_xform, width=1.28, length=2.14, thickness=0.11, m=m, with_pull_ring=True
    )

    # 2. BACK-RIGHT (+Y) upright plank-and-iron flap (6 individual vertical planks with seams)
    flap_y = HALF_OUT - 0.04
    flap_h = 0.78
    flap_len = 2.08
    num_planks = 6
    p_gap = 0.012
    pw = (flap_len - (num_planks - 1) * p_gap) / num_planks
    for pi in range(num_planks):
        px = -flap_len * 0.5 + pw * 0.5 + pi * (pw + p_gap)
        py_var = 0.004 if pi % 2 == 0 else -0.003
        _add_box(bm, px, flap_y + py_var, BEAM_TOP_Z - 0.02, BEAM_TOP_Z + flap_h, pw, 0.105, m["wood_warm"])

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
        _add_box(bm, fx, flap_y, BEAM_TOP_Z - 0.02, BEAM_TOP_Z + flap_h, 0.09, 0.145, m["iron_forged"])

    # 3. BACK-RIGHT (+Y) outer grate hatch resting gently behind the upright flap
    back_hinge = Vector((0.0, HALF_OUT + 0.04, BEAM_TOP_Z - 0.18))
    back_xform = (
        Matrix.Translation(back_hinge)
        @ Matrix.Rotation(math.pi * 0.5, 4, "Z")
        @ Matrix.Rotation(math.radians(16.0), 4, "Y")
    )
    _build_hatch_door_leaf(
        bm, xform=back_xform, width=1.22, length=2.08, thickness=0.11, m=m, with_pull_ring=True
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
# Rich Procedural Shaders for PBR Baking (Wood Grain, Dungeon Stone, Forged Iron)
# ---------------------------------------------------------------------------


def _make_stone_shader(name: str, hex_a: str, hex_b: str, roughness: float = 0.90) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = 0.02

    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 9.0
    noise.inputs["Detail"].default_value = 10.0
    noise.inputs["Roughness"].default_value = 0.72
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 6.5
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])

    # Combine noise + voronoi cracks for color & bump
    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    rgba_in = [s for s in mix_col.inputs if s.type == "RGBA"]
    rgba_out = [s for s in mix_col.outputs if s.type == "RGBA"]
    rgba_in[0].default_value = hex_to_rgba(hex_a)
    rgba_in[1].default_value = hex_to_rgba(hex_b)
    nt.links.new(noise.outputs["Fac"], mix_col.inputs[0])

    # Darken crevices via Voronoi distance-to-edge
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.02
    ramp.color_ramp.elements[0].color = (0.38, 0.38, 0.38, 1.0)
    ramp.color_ramp.elements[1].position = 0.14
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])

    mul = nt.nodes.new("ShaderNodeMix")
    mul.data_type = "RGBA"
    mul.blend_type = "MULTIPLY"
    mul.inputs["Factor"].default_value = 0.65
    m_in = [s for s in mul.inputs if s.type == "RGBA"]
    m_out = [s for s in mul.outputs if s.type == "RGBA"]
    nt.links.new(rgba_out[0], m_in[0])
    nt.links.new(ramp.outputs["Color"], m_in[1])
    nt.links.new(m_out[0], bsdf.inputs["Base Color"])

    # Roughness variation (0.78..0.96)
    r_map = nt.nodes.new("ShaderNodeMapRange")
    r_map.inputs["To Min"].default_value = max(0.65, roughness - 0.12)
    r_map.inputs["To Max"].default_value = min(0.98, roughness + 0.07)
    nt.links.new(noise.outputs["Fac"], r_map.inputs["Value"])
    nt.links.new(r_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.42
    bump.inputs["Distance"].default_value = 0.025
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _make_wood_shader(name: str, hex_dark: str, hex_light: str, roughness: float = 0.82) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = 0.0

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1.6, 7.5, 4.5)
    nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])

    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "DIAGONAL"
    wave.wave_profile = "SIN"
    wave.inputs["Scale"].default_value = 3.2
    wave.inputs["Distortion"].default_value = 7.5
    wave.inputs["Detail"].default_value = 6.0
    wave.inputs["Detail Scale"].default_value = 2.0
    nt.links.new(mapping.outputs["Vector"], wave.inputs["Vector"])

    fine = nt.nodes.new("ShaderNodeTexNoise")
    fine.inputs["Scale"].default_value = 22.0
    fine.inputs["Detail"].default_value = 8.0
    nt.links.new(mapping.outputs["Vector"], fine.inputs["Vector"])

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    rgba_in = [s for s in mix_col.inputs if s.type == "RGBA"]
    rgba_out = [s for s in mix_col.outputs if s.type == "RGBA"]
    rgba_in[0].default_value = hex_to_rgba(hex_dark)
    rgba_in[1].default_value = hex_to_rgba(hex_light)
    nt.links.new(wave.outputs["Fac"], mix_col.inputs[0])
    nt.links.new(rgba_out[0], bsdf.inputs["Base Color"])

    r_map = nt.nodes.new("ShaderNodeMapRange")
    r_map.inputs["To Min"].default_value = max(0.62, roughness - 0.14)
    r_map.inputs["To Max"].default_value = min(0.95, roughness + 0.10)
    nt.links.new(wave.outputs["Fac"], r_map.inputs["Value"])
    nt.links.new(r_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.36
    bump.inputs["Distance"].default_value = 0.02
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _make_iron_shader(
    name: str, hex_base: str, hex_edge: str, roughness: float = 0.44, metallic: float = 0.84
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = metallic

    tc = nt.nodes.new("ShaderNodeTexCoord")
    geom = nt.nodes.new("ShaderNodeNewGeometry")

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 18.0
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Roughness"].default_value = 0.65
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])

    # Pointiness edge-wear highlight on forged iron edges & rivets
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.48
    ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp.color_ramp.elements[1].position = 0.58
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(geom.outputs["Pointiness"], ramp.inputs["Fac"])

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    rgba_in = [s for s in mix_col.inputs if s.type == "RGBA"]
    rgba_out = [s for s in mix_col.outputs if s.type == "RGBA"]
    rgba_in[0].default_value = hex_to_rgba(hex_base)
    rgba_in[1].default_value = hex_to_rgba(hex_edge)
    nt.links.new(ramp.outputs["Color"], mix_col.inputs[0])
    nt.links.new(rgba_out[0], bsdf.inputs["Base Color"])

    r_map = nt.nodes.new("ShaderNodeMapRange")
    r_map.inputs["To Min"].default_value = max(0.24, roughness - 0.14)
    r_map.inputs["To Max"].default_value = min(0.72, roughness + 0.14)
    nt.links.new(noise.outputs["Fac"], r_map.inputs["Value"])
    nt.links.new(r_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.22
    bump.inputs["Distance"].default_value = 0.012
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _make_lantern_glass_shader(name: str, base_hex: str, emission_hex: str, strength: float) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = hex_to_rgba(base_hex)
    bsdf.inputs["Roughness"].default_value = 0.22
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Emission Color"].default_value = hex_to_rgba(emission_hex)
    bsdf.inputs["Emission Strength"].default_value = strength
    return mat


# ---------------------------------------------------------------------------
# Full Cycles PBR + 4-Lantern Lightmap Baking & GLB Export
# ---------------------------------------------------------------------------


def _new_bake_image(name: str, path: str, res: int, colorspace: str = "sRGB") -> bpy.types.Image:
    if name in bpy.data.images:
        bpy.data.images.remove(bpy.data.images[name])
    img = bpy.data.images.new(name=name, width=res, height=res, alpha=False)
    img.colorspace_settings.name = colorspace
    img.filepath_raw = path
    img.file_format = "PNG"
    return img


def _set_active_bake_target(asset: bpy.types.Object, img: bpy.types.Image) -> list[tuple[bpy.types.NodeTree, bpy.types.Node]]:
    created = []
    seen = set()
    for slot in asset.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes or mat.name in seen:
            continue
        seen.add(mat.name)
        nt = mat.node_tree
        node = nt.nodes.new("ShaderNodeTexImage")
        node.name = "_TmpBakeTarget"
        node.image = img
        nt.nodes.active = node
        created.append((nt, node))
    return created


def _remove_nodes(nodes_list: list[tuple[bpy.types.NodeTree, bpy.types.Node]]) -> None:
    for nt, node in nodes_list:
        nt.nodes.remove(node)


def _bake_pbr_maps(
    asset: bpy.types.Object,
    uv_name: str = "UVMap_AO",
    resolution: int = 1024,
) -> dict[str, bpy.types.Image]:
    """Bake Albedo, Tangent Normal, Roughness, and 4-Lantern Directional Lightmap in Cycles."""
    scene = bpy.context.scene
    mesh = asset.data
    uv_layer = mesh.uv_layers[uv_name]
    mesh.uv_layers.active = uv_layer
    uv_layer.active = True

    orig_engine = scene.render.engine
    orig_device = scene.cycles.device
    orig_samples = scene.cycles.samples

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False

    bpy.ops.object.select_all(action="DESELECT")
    asset.select_set(True)
    bpy.context.view_layer.objects.active = asset

    albedo_img = _new_bake_image("Vault_Albedo", os.path.join(PREVIEW_DIR, "vault_chamber_albedo.png"), resolution, "sRGB")
    normal_img = _new_bake_image("Vault_Normal", os.path.join(PREVIEW_DIR, "vault_chamber_normal.png"), resolution, "Non-Color")
    rough_img = _new_bake_image("Vault_Roughness", os.path.join(PREVIEW_DIR, "vault_chamber_roughness.png"), resolution, "Non-Color")
    lmap_img = _new_bake_image("Vault_Lightmap", os.path.join(PREVIEW_DIR, "vault_chamber_lightmap.png"), resolution, "sRGB")

    try:
        # 1. Albedo (Diffuse Color only)
        scene.cycles.samples = 4
        scene.render.bake.use_pass_direct = False
        scene.render.bake.use_pass_indirect = False
        scene.render.bake.use_pass_color = True
        targets = _set_active_bake_target(asset, albedo_img)
        bpy.ops.object.bake(type="DIFFUSE", margin=4, use_clear=True)
        albedo_img.save()
        albedo_img.pack()
        _remove_nodes(targets)

        # 2. Normal Map (Tangent Space)
        scene.cycles.samples = 4
        targets = _set_active_bake_target(asset, normal_img)
        bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT", margin=4, use_clear=True)
        normal_img.save()
        normal_img.pack()
        _remove_nodes(targets)

        # 3. Roughness Map
        scene.cycles.samples = 4
        targets = _set_active_bake_target(asset, rough_img)
        bpy.ops.object.bake(type="ROUGHNESS", margin=4, use_clear=True)
        rough_img.save()
        rough_img.pack()
        _remove_nodes(targets)

        # 4. 4-Lantern Directional Lightmap (white point lights inside the 4 lanterns, zero world light)
        orig_mats = [slot.material for slot in asset.material_slots]
        orig_poly_mats = [p.material_index for p in mesh.polygons]
        lmap_mat = bpy.data.materials.new("_TmpLightmapClay")
        lmap_mat.use_nodes = True
        lnt = lmap_mat.node_tree
        l_bsdf = lnt.nodes["Principled BSDF"]
        l_bsdf.inputs["Base Color"].default_value = (0.85, 0.85, 0.85, 1.0)
        l_bsdf.inputs["Roughness"].default_value = 0.92
        l_bsdf.inputs["Metallic"].default_value = 0.0
        l_tex = lnt.nodes.new("ShaderNodeTexImage")
        l_tex.image = lmap_img
        lnt.nodes.active = l_tex

        # Dark world so ONLY the 4 corner lanterns contribute to the lightmap
        lmap_world = bpy.data.worlds.new("_TmpLightmapWorld")
        lmap_world.use_nodes = True
        lmap_world.node_tree.nodes["Background"].inputs[0].default_value = (0.0, 0.0, 0.0, 1.0)
        lmap_world.node_tree.nodes["Background"].inputs[1].default_value = 0.0
        orig_world = scene.world
        scene.world = lmap_world

        l_objs = []
        for idx, (lx, ly, lz) in enumerate(_lantern_world_positions()):
            ld = bpy.data.lights.new(f"_BakeLantern_{idx}", type="POINT")
            ld.energy = 32.0
            ld.shadow_soft_size = 0.24
            ld.color = (1.0, 1.0, 1.0)
            lo = bpy.data.objects.new(f"_BakeLantern_{idx}", ld)
            scene.collection.objects.link(lo)
            lo.location = Vector((lx, ly, lz - 0.05))
            l_objs.append(lo)

        try:
            asset.data.materials.clear()
            asset.data.materials.append(lmap_mat)
            for p in mesh.polygons:
                p.material_index = 0
            scene.cycles.samples = 24
            scene.render.bake.use_pass_direct = True
            scene.render.bake.use_pass_indirect = True
            scene.render.bake.use_pass_color = False
            bpy.ops.object.bake(type="DIFFUSE", margin=6, use_clear=True)
            lmap_img.save()
            lmap_img.pack()
        finally:
            for lo in l_objs:
                bpy.data.objects.remove(lo, do_unlink=True)
            scene.world = orig_world
            bpy.data.worlds.remove(lmap_world, do_unlink=True)
            asset.data.materials.clear()
            for m in orig_mats:
                asset.data.materials.append(m)
            for p, idx in zip(mesh.polygons, orig_poly_mats):
                p.material_index = idx
            bpy.data.materials.remove(lmap_mat, do_unlink=True)
    finally:
        scene.render.engine = orig_engine
        scene.cycles.device = orig_device
        scene.cycles.samples = orig_samples

    return {
        "albedo": albedo_img,
        "normal": normal_img,
        "roughness": rough_img,
        "lightmap": lmap_img,
    }


def _wire_baked_pbr_materials(
    asset: bpy.types.Object,
    baked: dict[str, bpy.types.Image],
    ao_img: bpy.types.Image,
    uv_name: str = "UVMap_AO",
) -> None:
    """Rewire all structural materials to use the baked Image Textures so glTF exports 100% PBR."""
    gltf_group = style_kit._get_or_create_gltf_output_group()
    seen = set()
    for slot in asset.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes or mat.name in seen:
            continue
        seen.add(mat.name)
        if mat.name.startswith("Mat_Vault_LanternGlass"):
            continue

        is_iron = "Iron" in mat.name or "Accent" in mat.name
        is_accent = "Accent" in mat.name
        metallic_val = 0.84 if is_iron else 0.02

        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Metallic"].default_value = metallic_val
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

        uv_node = nt.nodes.new("ShaderNodeUVMap")
        uv_node.uv_map = uv_name

        # Albedo (for AccentTrim, keep clean base color tintable at runtime, modulated by AO/Normal/Roughness)
        if is_accent:
            bsdf.inputs["Base Color"].default_value = hex_to_rgba("#c29238")
        else:
            tex_albedo = nt.nodes.new("ShaderNodeTexImage")
            tex_albedo.image = baked["albedo"]
            nt.links.new(uv_node.outputs["UV"], tex_albedo.inputs["Vector"])
            nt.links.new(tex_albedo.outputs["Color"], bsdf.inputs["Base Color"])

        # Normal Map
        tex_norm = nt.nodes.new("ShaderNodeTexImage")
        tex_norm.image = baked["normal"]
        norm_map = nt.nodes.new("ShaderNodeNormalMap")
        norm_map.inputs["Strength"].default_value = 1.0
        nt.links.new(uv_node.outputs["UV"], tex_norm.inputs["Vector"])
        nt.links.new(tex_norm.outputs["Color"], norm_map.inputs["Color"])
        nt.links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])

        # Roughness Map
        tex_rough = nt.nodes.new("ShaderNodeTexImage")
        tex_rough.image = baked["roughness"]
        nt.links.new(uv_node.outputs["UV"], tex_rough.inputs["Vector"])
        nt.links.new(tex_rough.outputs["Color"], bsdf.inputs["Roughness"])

        # AO -> glTF Occlusion
        tex_ao = nt.nodes.new("ShaderNodeTexImage")
        tex_ao.image = ao_img
        gltf_out = nt.nodes.new("ShaderNodeGroup")
        gltf_out.node_tree = gltf_group
        gltf_out.name = "glTF Material Output"
        nt.links.new(uv_node.outputs["UV"], tex_ao.inputs["Vector"])
        nt.links.new(tex_ao.outputs["Color"], gltf_out.inputs["Occlusion"])

        # 4-Lantern Directional Lightmap -> Emission Color (tinted in runtime by VaultChamber3D!)
        tex_lmap = nt.nodes.new("ShaderNodeTexImage")
        tex_lmap.image = baked["lightmap"]
        nt.links.new(uv_node.outputs["UV"], tex_lmap.inputs["Vector"])
        nt.links.new(tex_lmap.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.0  # Preview uses real lights; Three.js enables emissive tint!


def _export_glb_with_pbr(asset: bpy.types.Object, output_path: str) -> None:
    """Export GLB keeping all Image Texture links (Albedo, Normal, Roughness, AO, Lightmap) intact."""
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    # Temporarily enable Emission Strength = 1.0 so glTF exporter includes the lightmap as emissiveTexture!
    toggled = []
    seen = set()
    for slot in asset.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes or mat.name in seen:
            continue
        seen.add(mat.name)
        if mat.name.startswith("Mat_Vault_LanternGlass"):
            continue
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf and bsdf.inputs["Emission Color"].is_linked:
            bsdf.inputs["Emission Strength"].default_value = 1.0
            toggled.append(bsdf)

    # Ensure UVMap_AO is the active UV so all baked PBR maps sample uv0 cleanly in glTF
    mesh = asset.data
    if "UVMap_AO" in mesh.uv_layers:
        mesh.uv_layers.active = mesh.uv_layers["UVMap_AO"]
        mesh.uv_layers["UVMap_AO"].active = True
        mesh.uv_layers["UVMap_AO"].active_render = True

    bpy.ops.object.select_all(action="DESELECT")
    asset.select_set(True)
    bpy.context.view_layer.objects.active = asset
    try:
        bpy.ops.export_scene.gltf(
            filepath=output_path,
            use_selection=True,
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_materials="EXPORT",
            export_image_format="WEBP",
            export_image_quality=82,
        )
    finally:
        for bsdf in toggled:
            bsdf.inputs["Emission Strength"].default_value = 0.0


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
    if not bsdf.inputs["Base Color"].is_linked:
        bsdf.inputs["Base Color"].default_value = hex_to_rgba(base_hex)
    if emission_hex is not None and "Emission Color" in bsdf.inputs and not bsdf.inputs["Emission Color"].is_linked:
        bsdf.inputs["Emission Color"].default_value = hex_to_rgba(emission_hex)
    if emission_strength is not None and "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = emission_strength


def build_vault_chamber() -> dict:
    global _PREVIEW_GLOW_HEX, _PREVIEW_GLOW_ENERGY
    _clear_scene_preserve_ui()

    # Neutral cool medieval dungeon stone + rich weathered oak + forged iron with edge wear
    mat_stone_mid = _make_stone_shader("Mat_Vault_StoneMid", "#555a63", "#727782", roughness=0.88)
    mat_stone_dark = _make_stone_shader("Mat_Vault_StoneDark", "#2d3138", "#41464f", roughness=0.92)
    mat_stone_floor_alt = _make_stone_shader("Mat_Vault_StoneAlt", "#4a4e57", "#646974", roughness=0.90)
    mat_wood_warm = _make_wood_shader("Mat_Vault_WoodWarm", "#382414", "#66452a", roughness=0.80)
    mat_wood_dark = _make_wood_shader("Mat_Vault_WoodDark", "#26180d", "#452d1b", roughness=0.85)
    mat_wood_hatch = _make_wood_shader("Mat_Vault_WoodHatch", "#32251a", "#594432", roughness=0.84)
    mat_iron_forged = _make_iron_shader("Mat_Vault_IronForged", "#3e444f", "#7a8394", roughness=0.44, metallic=0.84)
    mat_iron_dark = _make_iron_shader("Mat_Vault_IronDark", "#252930", "#49505c", roughness=0.50, metallic=0.82)
    mat_iron_rivet = _make_iron_shader("Mat_Vault_IronRivet", "#5e6778", "#9aa4b5", roughness=0.34, metallic=0.88)
    mat_accent_trim = _make_iron_shader("Mat_Vault_AccentTrim", "#a67b2d", "#deb359", roughness=0.38, metallic=0.82)
    mat_lantern_glass = _make_lantern_glass_shader("Mat_Vault_LanternGlass", "#ffaa22", "#ff9418", 4.5)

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
        apply_bevel(asset, width=0.011, segments=1, angle_deg=36.0)
        polish_mesh_normals(asset, merge_dist=0.0005, auto_smooth_angle_deg=34.0)
        generate_consistent_uvs(asset, texel_scale=1.2, ao_uv_name="UVMap_AO", ao_margin=0.012)

    # Bake full PBR textures (Albedo, Normal, Roughness, 4-Lantern Lightmap) + AO
    baked = _bake_pbr_maps(asset, uv_name="UVMap_AO", resolution=1024)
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
    ao_img = bpy.data.images.get(f"{asset.name}_AO")
    _wire_baked_pbr_materials(asset, baked, ao_img, uv_name="UVMap_AO")

    tris = total_triangle_count([asset])
    blend_path = os.path.join(BLEND_DIR, "vault_chamber.blend")
    glb_path = os.path.join(PECAS_DIR, "camara-cripta.glb")
    save_blend(blend_path)
    _export_glb_with_pbr(asset, glb_path)

    _PREVIEW_GLOW_HEX = "#ffaa30"
    _PREVIEW_GLOW_ENERGY = 220.0
    metrics_yellow = render_and_compare(
        asset,
        asset_id="vault_chamber",
        ref_crop_path=REF_YELLOW_CROP,
        iteration=ITERATION,
        preview_dir=PREVIEW_DIR,
        size=512,
    )

    _set_bsdf_colors(mat_accent_trim, "#634385")
    _set_bsdf_colors(mat_lantern_glass, "#df80ff", emission_hex="#be47ff", emission_strength=4.6)
    _PREVIEW_GLOW_HEX = "#be4aff"
    _PREVIEW_GLOW_ENERGY = 250.0
    metrics_violet = render_and_compare(
        asset,
        asset_id="vault_chamber_violet",
        ref_crop_path=REF_VIOLET_CROP,
        iteration=ITERATION,
        preview_dir=PREVIEW_DIR,
        size=512,
    )

    _set_bsdf_colors(mat_accent_trim, "#c29238")
    _set_bsdf_colors(mat_lantern_glass, "#ffaa22", emission_hex="#ff9418", emission_strength=4.5)

    print(f"[vault_chamber] iter {ITERATION:02d} PBR OK — {tris} tris -> {glb_path}")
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
