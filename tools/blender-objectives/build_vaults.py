"""Build procedural 3D Vault trapdoors (Yellow & Violet) in Blender 5.x.

Imports exclusively from tools/blender-kit/style_kit.py so palette, scale
(TILE_SIZE = 5.0), bevels, weighted normals, dual UVs, Cycles AO bake,
multi-object GLB export (preserving hinged Alcapao_E & Alcapao_D), and
side-by-side reference comparisons stay 100% unified across the project.

Usage:
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  /Applications/Blender.app/Contents/MacOS/Blender --background \
    --python tools/blender-objectives/build_vaults.py
"""

from __future__ import annotations

import math
import os
import shutil
import subprocess
import sys
from typing import Sequence

import bmesh
import bpy
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))


def _resolve_repo_path(*parts: str) -> str:
    candidate = os.path.join(REPO_ROOT, *parts)
    if os.path.exists(candidate):
        return candidate
    # Fallback when running inside .worktrees/<name> before untracked shared files are merged
    parent_root = os.path.abspath(os.path.join(REPO_ROOT, "..", ".."))
    fallback = os.path.join(parent_root, *parts)
    if os.path.exists(fallback):
        return fallback
    return candidate


KIT_DIR = _resolve_repo_path("tools", "blender-kit")
if KIT_DIR not in sys.path:
    sys.path.insert(0, KIT_DIR)

import style_kit  # noqa: E402
from style_kit import (  # noqa: E402
    MAX_TRIS_BY_CATEGORY,
    PALETTE,
    apply_bevel,
    bake_and_attach_ao,
    build_shared_materials,
    export_glb_objects,
    generate_consistent_uvs,
    hex_to_rgba,
    polish_mesh_normals,
    render_and_compare,
    reset_scene,
    save_blend,
    total_triangle_count,
)

# Headless sandbox fallback: use Cycles CPU with balanced fill light when Metal GPU is unavailable for EEVEE
_orig_setup_preview_rig = style_kit._setup_preview_rig


def _headless_safe_preview_rig(assets, size):
    center, radius, dist, created = _orig_setup_preview_rig(assets, size)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = False

    # Cycles physical light falloff is darker than EEVEE on metals; add a soft overhead fill for clear inspection
    if scene.world and scene.world.use_nodes:
        bg = scene.world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs[1].default_value = 1.15

    fill_data = bpy.data.lights.new("_PreviewCyclesFill", type="AREA")
    fill_data.energy = 85.0
    fill_data.size = 2.6
    fill_data.color = hex_to_rgba("#d8e2f0")[:3]
    fill = bpy.data.objects.new("_PreviewCyclesFill", fill_data)
    scene.collection.objects.link(fill)
    fill.location = center + Vector((-dist * 0.45, dist * 0.55, dist * 0.95))
    fill.rotation_euler = (center - fill.location).to_track_quat("-Z", "Y").to_euler()
    created.append(fill)

    return center, radius, dist, created


style_kit._setup_preview_rig = _headless_safe_preview_rig

# Output directories (strictly within Agent 2 exclusive file ownership)
BLEND_DIR = os.path.join(SCRIPT_DIR, "blend")
PREVIEW_DIR = os.path.join(SCRIPT_DIR, "previews")
PECAS_DIR = os.path.join(REPO_ROOT, "previews", "pecas")
REF_VAULTS_IMG = _resolve_repo_path("references", "objectives", "ref-objectives-vaults.jpg")

MAX_VAULT_TRIS = MAX_TRIS_BY_CATEGORY["vault"]  # 1800
ITERATION = 2

# Shared Vault dimensions (~1.06m x 1.06m x 0.105m, grounded at Z = 0)
OUTER_SIZE = 1.06
FRAME_WIDTH = 0.132
INNER_HALF = OUTER_SIZE * 0.5 - FRAME_WIDTH  # 0.398m
HINGE_X = INNER_HALF - 0.004  # 0.394m (pivot X for Alcapao_E / Alcapao_D)
HINGE_Z = 0.086  # Pivot Z height for hinged leaves
CENTER_GAP = 0.003  # Tight half-gap between left & right leaves at X = 0
LEAF_WIDTH = HINGE_X - CENTER_GAP  # ~0.391m
LEAF_HALF_Y = INNER_HALF - 0.005  # ~0.393m


# ---------------------------------------------------------------------------
# Low-level BMesh procedural builders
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
    rot_z: float = 0.0,
) -> None:
    """Add an axis-aligned (or Z-rotated) rectangular prism with optional top taper."""
    hx, hy = sx * 0.5, sy * 0.5
    htx, hty = hx * taper_top, hy * taper_top
    local_pts = [
        Vector((-hx, -hy, z0)),
        Vector((hx, -hy, z0)),
        Vector((hx, hy, z0)),
        Vector((-hx, hy, z0)),
        Vector((-htx, -hty, z1)),
        Vector((htx, -hty, z1)),
        Vector((htx, hty, z1)),
        Vector((-htx, hty, z1)),
    ]
    rot_m = Matrix.Rotation(rot_z, 3, "Z") if rot_z != 0.0 else None
    center = Vector((cx, cy, 0.0))
    verts = []
    for p in local_pts:
        q = (rot_m @ Vector((p.x, p.y, 0.0))) if rot_m else Vector((p.x, p.y, 0.0))
        verts.append(bm.verts.new(Vector((q.x + center.x, q.y + center.y, p.z))))

    face_indices = [
        (0, 3, 2, 1),  # bottom
        (4, 5, 6, 7),  # top
        (0, 1, 5, 4),  # front (-Y)
        (1, 2, 6, 5),  # right (+X)
        (2, 3, 7, 6),  # back (+Y)
        (3, 0, 4, 7),  # left (-X)
    ]
    for fi in face_indices:
        f = bm.faces.new([verts[i] for i in fi])
        f.material_index = mat_idx


def _add_prism(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    z0: float,
    z1: float,
    radius: float,
    sides: int,
    mat_idx: int,
    taper_top: float = 1.0,
    rot_z: float = 0.0,
) -> None:
    """Add a vertical N-sided prism (used for rivets, bosses, gems)."""
    bot_verts = []
    top_verts = []
    for i in range(sides):
        ang = rot_z + (2.0 * math.pi * i) / sides
        ca, sa = math.cos(ang), math.sin(ang)
        bot_verts.append(bm.verts.new((cx + radius * ca, cy + radius * sa, z0)))
        top_verts.append(
            bm.verts.new((cx + radius * taper_top * ca, cy + radius * taper_top * sa, z1))
        )

    f_bot = bm.faces.new(list(reversed(bot_verts)))
    f_bot.material_index = mat_idx
    f_top = bm.faces.new(top_verts)
    f_top.material_index = mat_idx
    for i in range(sides):
        ni = (i + 1) % sides
        f = bm.faces.new([bot_verts[i], bot_verts[ni], top_verts[ni], top_verts[i]])
        f.material_index = mat_idx


def _add_cylinder_y(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    cz: float,
    radius: float,
    length: float,
    sides: int,
    mat_idx: int,
) -> None:
    """Add a cylinder aligned along the Y axis (for hinge barrels)."""
    hy = length * 0.5
    v_neg = []
    v_pos = []
    for i in range(sides):
        ang = (2.0 * math.pi * i) / sides
        dx = radius * math.cos(ang)
        dz = radius * math.sin(ang)
        v_neg.append(bm.verts.new((cx + dx, cy - hy, cz + dz)))
        v_pos.append(bm.verts.new((cx + dx, cy + hy, cz + dz)))

    f_neg = bm.faces.new(v_neg)
    f_neg.material_index = mat_idx
    f_pos = bm.faces.new(list(reversed(v_pos)))
    f_pos.material_index = mat_idx
    for i in range(sides):
        ni = (i + 1) % sides
        f = bm.faces.new([v_neg[ni], v_neg[i], v_pos[i], v_pos[ni]])
        f.material_index = mat_idx


def _add_torus(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    cz: float,
    major_r: float,
    minor_r: float,
    seg_major: int,
    seg_minor: int,
    mat_idx: int,
    tilt_y_rad: float = 0.0,
) -> None:
    """Add a low-poly ring/torus (for the yellow vault's iron pull ring)."""
    rot = Matrix.Rotation(tilt_y_rad, 3, "Y") if tilt_y_rad != 0.0 else None
    center = Vector((cx, cy, cz))
    rings: list[list[bmesh.types.BMVert]] = []
    for i in range(seg_major):
        theta = (2.0 * math.pi * i) / seg_major
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(seg_minor):
            phi = (2.0 * math.pi * j) / seg_minor
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            p = Vector((r * ct, r * st, minor_r * sp))
            if rot is not None:
                p = rot @ p
            ring.append(bm.verts.new(center + p))
        rings.append(ring)

    for i in range(seg_major):
        ni = (i + 1) % seg_major
        for j in range(seg_minor):
            nj = (j + 1) % seg_minor
            f = bm.faces.new([rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]])
            f.material_index = mat_idx


def _add_half_diamond(
    bm: bmesh.types.BMesh,
    seam_x: float,
    cy: float,
    z0: float,
    z1: float,
    rx: float,
    ry: float,
    side: str,
    mat_idx: int,
    taper_top: float = 0.84,
) -> None:
    """Add left ('left', extends -X from seam_x) or right ('right', extends +X) half of a diamond."""
    sign = -1.0 if side == "left" else 1.0
    b0 = bm.verts.new((seam_x, cy - ry, z0))
    b1 = bm.verts.new((seam_x + sign * rx, cy, z0))
    b2 = bm.verts.new((seam_x, cy + ry, z0))

    ty = ry * taper_top
    tx = rx * taper_top
    t0 = bm.verts.new((seam_x, cy - ty, z1))
    t1 = bm.verts.new((seam_x + sign * tx, cy, z1))
    t2 = bm.verts.new((seam_x, cy + ty, z1))

    if side == "left":
        bot_order = [b0, b1, b2]
        top_order = [t2, t1, t0]
        sides_quads = [
            (b0, t0, t1, b1),
            (b1, t1, t2, b2),
            (b2, t2, t0, b0),
        ]
    else:
        bot_order = [b2, b1, b0]
        top_order = [t0, t1, t2]
        sides_quads = [
            (b0, b1, t1, t0),
            (b1, b2, t2, t1),
            (b2, b0, t0, t2),
        ]

    for face_verts in [bot_order, top_order, *sides_quads]:
        f = bm.faces.new(face_verts)
        f.material_index = mat_idx


def _add_corner_spandrel(
    bm: bmesh.types.BMesh,
    x_corner: float,
    y_corner: float,
    dx: float,
    dy: float,
    z0: float,
    z1: float,
    mat_idx: int,
) -> None:
    """Add a triangular gothic corner filigree plate anchored at (x_corner, y_corner)."""
    p0 = (x_corner, y_corner)
    p1 = (x_corner + dx, y_corner)
    p2 = (x_corner, y_corner + dy)
    cross = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0])
    pts = [p0, p1, p2] if cross > 0 else [p0, p2, p1]

    b = [bm.verts.new((p[0], p[1], z0)) for p in pts]
    t = [bm.verts.new((p[0], p[1], z1)) for p in pts]

    f_bot = bm.faces.new(list(reversed(b)))
    f_bot.material_index = mat_idx
    f_top = bm.faces.new(t)
    f_top.material_index = mat_idx
    for i in range(3):
        ni = (i + 1) % 3
        f = bm.faces.new([b[i], b[ni], t[ni], t[i]])
        f.material_index = mat_idx


def _create_mesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    materials: Sequence[bpy.types.Material],
    location: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    for mat in materials:
        obj.data.materials.append(mat)
    return obj


def _clone_materials_for_object(
    prefix: str, base_mats: Sequence[bpy.types.Material]
) -> list[bpy.types.Material]:
    """Clone shared materials per object so each object gets its own dedicated AO map."""
    cloned = []
    for idx, mat in enumerate(base_mats):
        dup = mat.copy()
        dup.name = f"{prefix}_{idx:02d}_{mat.name}"
        cloned.append(dup)
    return cloned


# ---------------------------------------------------------------------------
# Stone Frame Builder (Moldura_Cripta) — tight masonry + corner iron caps
# ---------------------------------------------------------------------------


def _build_stone_frame(
    prefix: str,
    stone_primary: bpy.types.Material,
    stone_secondary: bpy.types.Material,
    stone_recess: bpy.types.Material,
    corner_metal: bpy.types.Material,
    rivet_metal: bpy.types.Material,
    height_jitter: Sequence[float],
) -> bpy.types.Object:
    """Build Moldura_Cripta grounded at Z = 0 with tight chamfered stone blocks & corner brackets."""
    bm = bmesh.new()
    # Material indices: 0=primary stone, 1=secondary stone, 2=recess/pit, 3=corner metal, 4=rivet
    half = OUTER_SIZE * 0.5  # 0.53
    fw = FRAME_WIDTH  # 0.132
    center_ring = half - fw * 0.5  # 0.464
    gap = 0.005

    # 1. Dark recessed crypt base floor & inner rebate (Z = 0.0 .. 0.048)
    _add_box(bm, 0.0, 0.0, 0.0, 0.048, OUTER_SIZE - 0.06, OUTER_SIZE - 0.06, mat_idx=2)

    # 2. 4 Corner stone blocks
    corner_s = fw + 0.012
    corner_pos = half - corner_s * 0.5
    corners = [
        (-corner_pos, -corner_pos, 0),
        (corner_pos, -corner_pos, 1),
        (corner_pos, corner_pos, 0),
        (-corner_pos, corner_pos, 1),
    ]
    for idx, (cx, cy, m_idx) in enumerate(corners):
        h = 0.104 + height_jitter[idx % len(height_jitter)]
        _add_box(bm, cx, cy, 0.0, h, corner_s, corner_s, mat_idx=m_idx, taper_top=0.94)

        # Iron corner cap & square rivet on top
        sx_sign = -1.0 if cx < 0 else 1.0
        sy_sign = -1.0 if cy < 0 else 1.0
        bx = cx + sx_sign * (corner_s * 0.14)
        by = cy + sy_sign * (corner_s * 0.14)
        _add_box(bm, bx, by, 0.014, h + 0.008, 0.082, 0.082, mat_idx=3, taper_top=0.94)
        _add_prism(
            bm,
            bx + sx_sign * 0.006,
            by + sy_sign * 0.006,
            h + 0.006,
            h + 0.017,
            0.014,
            4,
            mat_idx=4,
            taper_top=0.55,
            rot_z=math.pi * 0.25,
        )

    # 3. 2 chunky intermediate stone blocks on each of the 4 sides (12 stones total)
    side_span = OUTER_SIZE - 2.0 * corner_s - 3.0 * gap
    seg_weights = (0.52, 0.48)
    seg_lengths = [side_span * w for w in seg_weights]

    def _seg_centers(lengths: Sequence[float]) -> list[tuple[float, float]]:
        out = []
        cursor = -side_span * 0.5 - gap
        for i, length in enumerate(lengths):
            c = cursor + gap * (i + 1) + sum(lengths[:i]) + length * 0.5
            out.append((c, length))
        return out

    block_idx = 4
    for y_sign in (-1.0, 1.0):
        for i, (cx, length) in enumerate(_seg_centers(seg_lengths)):
            h = 0.100 + height_jitter[block_idx % len(height_jitter)]
            m_idx = (block_idx + i) % 2
            _add_box(
                bm,
                cx,
                y_sign * center_ring,
                0.0,
                h,
                length,
                fw,
                mat_idx=m_idx,
                taper_top=0.94,
            )
            block_idx += 1

    for x_sign in (-1.0, 1.0):
        for i, (cy, length) in enumerate(_seg_centers(seg_lengths)):
            h = 0.100 + height_jitter[block_idx % len(height_jitter)]
            m_idx = (block_idx + i + 1) % 2
            _add_box(
                bm,
                x_sign * center_ring,
                cy,
                0.0,
                h,
                fw,
                length,
                mat_idx=m_idx,
                taper_top=0.94,
            )
            block_idx += 1

    mats = _clone_materials_for_object(
        f"{prefix}_Frame",
        [stone_primary, stone_secondary, stone_recess, corner_metal, rivet_metal],
    )
    return _create_mesh_object("Moldura_Cripta", bm, mats, location=(0.0, 0.0, 0.0))


# ---------------------------------------------------------------------------
# Yellow Vault Leaves (Alcapao_E & Alcapao_D)
# ---------------------------------------------------------------------------


def _build_yellow_leaf(
    name: str,
    side: str,
    wood_warm: bpy.types.Material,
    wood_dark: bpy.types.Material,
    iron_forged: bpy.types.Material,
    iron_dark: bpy.types.Material,
) -> bpy.types.Object:
    """Build one hinged wooden-and-iron leaf for the Yellow Vault.

    Pivot is at the outer hinge edge:
      - Alcapao_E: location = (-HINGE_X, 0, HINGE_Z), local X in [0, +LEAF_WIDTH]
      - Alcapao_D: location = (+HINGE_X, 0, HINGE_Z), local X in [-LEAF_WIDTH, 0]
    """
    bm = bmesh.new()
    # Material indices: 0=wood_warm, 1=wood_dark, 2=iron_forged, 3=iron_dark
    is_left = side == "left"
    sign = 1.0 if is_left else -1.0
    x_mid = sign * (LEAF_WIDTH * 0.5)
    x_seam = sign * LEAF_WIDTH
    span_y = LEAF_HALF_Y * 2.0

    # 1. Dark structural backing plate underneath
    _add_box(bm, x_mid, 0.0, -0.028, -0.012, LEAF_WIDTH - 0.006, span_y - 0.006, mat_idx=1)

    # 2. 3 vertical wooden planks per leaf (6 planks total across the trapdoor, meeting cleanly at center seam)
    plank_gap = 0.006
    inner_border = 0.026
    usable_x = LEAF_WIDTH - inner_border - 0.002
    plank_w = (usable_x - 2.0 * plank_gap) / 3.0
    plank_len = span_y - 2.0 * inner_border
    plank_heights = (0.011, 0.013, 0.010) if is_left else (0.010, 0.013, 0.011)

    for i in range(3):
        offset_from_hinge = inner_border + plank_w * 0.5 + i * (plank_w + plank_gap)
        px = sign * offset_from_hinge
        _add_box(
            bm,
            px,
            0.0,
            -0.014,
            plank_heights[i],
            plank_w,
            plank_len,
            mat_idx=0,
            taper_top=0.96,
        )

    # 3. Forged iron perimeter trim on the 3 outer edges (NO thick center vertical bar — clean wood seam!)
    bar_w = 0.030
    for y_s in (-1.0, 1.0):
        _add_box(
            bm,
            x_mid,
            y_s * (LEAF_HALF_Y - bar_w * 0.5),
            -0.010,
            0.020,
            LEAF_WIDTH,
            bar_w,
            mat_idx=2,
            taper_top=0.92,
        )
    _add_box(
        bm,
        sign * (bar_w * 0.5),
        0.0,
        -0.010,
        0.020,
        bar_w,
        span_y - bar_w * 1.5,
        mat_idx=2,
        taper_top=0.92,
    )

    # 4. 2 thick horizontal forged iron cross-straps per leaf (matching reference)
    strap_ys = (-0.195, 0.195)
    strap_w = 0.058
    for sy in strap_ys:
        _add_box(
            bm,
            x_mid,
            sy,
            0.009,
            0.026,
            LEAF_WIDTH - 0.002,
            strap_w,
            mat_idx=2,
            taper_top=0.90,
        )
        # 3 prominent square medieval iron rivets per strap
        for frac in (0.18, 0.50, 0.82):
            rx = sign * (LEAF_WIDTH * frac)
            _add_prism(
                bm, rx, sy, 0.024, 0.035, 0.012, 4, mat_idx=3, taper_top=0.55, rot_z=math.pi * 0.25
            )

        # Hinge barrel right on x_local = 0.0
        _add_cylinder_y(bm, 0.0, sy, 0.009, radius=0.016, length=0.072, sides=6, mat_idx=3)

    # Corner rivets on top/bottom perimeter rails
    for y_s in (-1.0, 1.0):
        ry = y_s * (LEAF_HALF_Y - bar_w * 0.5)
        for frac in (0.20, 0.72):
            _add_prism(
                bm,
                sign * (LEAF_WIDTH * frac),
                ry,
                0.019,
                0.028,
                0.010,
                4,
                mat_idx=3,
                taper_top=0.55,
                rot_z=math.pi * 0.25,
            )

    # 5. Central iron pull-ring & escutcheon plate (mounted cleanly on Alcapao_D near the center seam)
    if not is_left:
        plate_x = x_seam + 0.058  # sits visually centered over the middle planks
        _add_box(bm, plate_x, 0.0, 0.009, 0.028, 0.105, 0.132, mat_idx=2, taper_top=0.88)
        # 4 corner bolts on escutcheon
        for bx_off in (-0.032, 0.032):
            for by_off in (-0.044, 0.044):
                _add_prism(
                    bm,
                    plate_x + bx_off,
                    by_off,
                    0.026,
                    0.035,
                    0.009,
                    4,
                    mat_idx=3,
                    taper_top=0.55,
                    rot_z=math.pi * 0.25,
                )
        # Central staple holding the ring
        _add_box(bm, plate_x - 0.006, 0.0, 0.026, 0.052, 0.038, 0.044, mat_idx=3, taper_top=0.82)
        # Heavy forged iron pull ring resting slightly tilted over the center
        _add_torus(
            bm,
            cx=plate_x - 0.056,
            cy=0.0,
            cz=0.040,
            major_r=0.064,
            minor_r=0.017,
            seg_major=12,
            seg_minor=5,
            mat_idx=2,
            tilt_y_rad=math.radians(12.0),
        )

    mats = _clone_materials_for_object(
        f"VaultY_{'L' if is_left else 'R'}",
        [wood_warm, wood_dark, iron_forged, iron_dark],
    )
    pivot = (-HINGE_X, 0.0, HINGE_Z) if is_left else (HINGE_X, 0.0, HINGE_Z)
    return _create_mesh_object(name, bm, mats, location=pivot)


# ---------------------------------------------------------------------------
# Violet Vault Leaves (Alcapao_E & Alcapao_D)
# ---------------------------------------------------------------------------


def _build_violet_leaf(
    name: str,
    side: str,
    violet_stone: bpy.types.Material,
    iron_forged: bpy.types.Material,
    iron_dark: bpy.types.Material,
    violet_rune: bpy.types.Material,
) -> bpy.types.Object:
    """Build one hinged gothic-ornamented leaf for the Violet Vault.

    Reproduces ref-objectives-vaults.jpg (right): dark violet stone recessed
    coffers framed by forged iron gothic ribs, sleek corner filigree spandrels,
    and a tiered central arcane diamond medallion with a subtle emissive violet gem.
    """
    bm = bmesh.new()
    # Material indices: 0=violet_stone, 1=iron_forged (primary gothic iron), 2=iron_dark, 3=violet_rune
    is_left = side == "left"
    sign = 1.0 if is_left else -1.0
    x_mid = sign * (LEAF_WIDTH * 0.5)
    x_seam = sign * LEAF_WIDTH
    span_y = LEAF_HALF_Y * 2.0

    # 1. Recessed violet stone door panel (clean slab)
    _add_box(bm, x_mid, 0.0, -0.028, 0.010, LEAF_WIDTH - 0.004, span_y - 0.004, mat_idx=0)

    # 2 raised violet-stone gothic coffers per leaf (leaves rich violet stone tone visible)
    coffer_w = LEAF_WIDTH - 0.078
    coffer_h = LEAF_HALF_Y - 0.068
    for y_s in (-1.0, 1.0):
        _add_box(
            bm,
            x_mid,
            y_s * (LEAF_HALF_Y * 0.51),
            0.008,
            0.016,
            coffer_w,
            coffer_h,
            mat_idx=0,
            taper_top=0.93,
        )

    # 2. Gothic iron perimeter frame on outer 3 edges
    bar_w = 0.030
    for y_s in (-1.0, 1.0):
        _add_box(
            bm,
            x_mid,
            y_s * (LEAF_HALF_Y - bar_w * 0.5),
            -0.010,
            0.024,
            LEAF_WIDTH,
            bar_w,
            mat_idx=1,
            taper_top=0.90,
        )
    _add_box(
        bm,
        sign * (bar_w * 0.5),
        0.0,
        -0.010,
        0.024,
        bar_w,
        span_y - bar_w * 1.4,
        mat_idx=1,
        taper_top=0.90,
    )

    # 3. Gothic cross-ribs converging toward the central diamond
    # Horizontal central rib (along X at Y = 0)
    _add_box(bm, x_mid, 0.0, 0.010, 0.028, LEAF_WIDTH - 0.002, 0.044, mat_idx=1, taper_top=0.86)
    # Raised inner ridge on horizontal rib
    _add_box(bm, x_mid, 0.0, 0.026, 0.034, LEAF_WIDTH - 0.024, 0.016, mat_idx=2, taper_top=0.80)

    # Vertical seam-side gothic rib (forms the vertical bar of the cross when both leaves meet)
    _add_box(
        bm,
        x_seam - sign * 0.014,
        0.0,
        0.010,
        0.028,
        0.028,
        span_y - bar_w * 1.5,
        mat_idx=1,
        taper_top=0.86,
    )

    # 4. Refined gothic corner spandrels + fleur-de-lis tips at top/bottom of cross
    for y_s in (-1.0, 1.0):
        yc_outer = y_s * (LEAF_HALF_Y - bar_w)
        # Sleek outer corner gothic spandrel
        _add_corner_spandrel(
            bm,
            x_corner=sign * bar_w,
            y_corner=yc_outer,
            dx=sign * 0.088,
            dy=-y_s * 0.088,
            z0=0.010,
            z1=0.025,
            mat_idx=1,
        )
        # Subtle gothic stud on outer corner spandrel
        _add_prism(
            bm,
            cx=sign * (bar_w + 0.026),
            cy=y_s * (LEAF_HALF_Y - bar_w - 0.026),
            z0=0.023,
            z1=0.031,
            radius=0.011,
            sides=4,
            mat_idx=2,
            taper_top=0.55,
        )
        # Seam-side gothic fleur-de-lis flare near top/bottom of vertical cross arm
        _add_corner_spandrel(
            bm,
            x_corner=x_seam - sign * 0.024,
            y_corner=yc_outer,
            dx=-sign * 0.068,
            dy=-y_s * 0.072,
            z0=0.010,
            z1=0.026,
            mat_idx=1,
        )
        # Subtle violet arcane pip near vertical cross tip (matching purple accent glow in ref)
        _add_prism(
            bm,
            cx=x_seam - sign * 0.018,
            cy=y_s * (LEAF_HALF_Y - bar_w - 0.022),
            z0=0.025,
            z1=0.031,
            radius=0.010,
            sides=4,
            mat_idx=3,
            taper_top=0.55,
        )

    # Hinge barrels at x_local = 0
    for sy in (-0.21, 0.21):
        _add_cylinder_y(bm, 0.0, sy, 0.009, radius=0.015, length=0.068, sides=6, mat_idx=2)

    # Small gothic studs along perimeter rails
    for y_s in (-1.0, 1.0):
        ry = y_s * (LEAF_HALF_Y - bar_w * 0.5)
        _add_prism(
            bm, sign * (LEAF_WIDTH * 0.45), ry, 0.023, 0.031, 0.010, 4, mat_idx=2, taper_top=0.55
        )

    # 5. Arcane Central Diamond Medallion (split cleanly at x_seam across Alcapao_E & Alcapao_D)
    half_side = "left" if is_left else "right"
    # Outer gothic iron diamond frame
    _add_half_diamond(
        bm,
        seam_x=x_seam,
        cy=0.0,
        z0=0.014,
        z1=0.036,
        rx=0.165,
        ry=0.175,
        side=half_side,
        mat_idx=1,
        taper_top=0.84,
    )
    # Recessed violet-stone inner diamond bed
    _add_half_diamond(
        bm,
        seam_x=x_seam,
        cy=0.0,
        z0=0.034,
        z1=0.044,
        rx=0.112,
        ry=0.120,
        side=half_side,
        mat_idx=0,
        taper_top=0.84,
    )
    # Inner dark iron bezel ring
    _add_half_diamond(
        bm,
        seam_x=x_seam,
        cy=0.0,
        z0=0.042,
        z1=0.050,
        rx=0.066,
        ry=0.072,
        side=half_side,
        mat_idx=2,
        taper_top=0.80,
    )
    # Subtle faceted arcane violet gem core
    _add_half_diamond(
        bm,
        seam_x=x_seam,
        cy=0.0,
        z0=0.048,
        z1=0.060,
        rx=0.034,
        ry=0.038,
        side=half_side,
        mat_idx=3,
        taper_top=0.45,
    )

    mats = _clone_materials_for_object(
        f"VaultV_{'L' if is_left else 'R'}",
        [violet_stone, iron_forged, iron_dark, violet_rune],
    )
    # Keep violet gem glow subtle (avoid clipping to white)
    rune_bsdf = mats[3].node_tree.nodes.get("Principled BSDF")
    if rune_bsdf and "Emission Strength" in rune_bsdf.inputs:
        rune_bsdf.inputs["Emission Strength"].default_value = 2.4

    pivot = (-HINGE_X, 0.0, HINGE_Z) if is_left else (HINGE_X, 0.0, HINGE_Z)
    return _create_mesh_object(name, bm, mats, location=pivot)


# ---------------------------------------------------------------------------
# Reference cropping & full pipeline per Vault
# ---------------------------------------------------------------------------


def _ensure_ref_crops() -> tuple[str, str]:
    """Crop left (Yellow) and right (Violet) halves of ref-objectives-vaults.jpg for comparison."""
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    yellow_crop = os.path.join(PREVIEW_DIR, "vault_yellow_ref_crop.png")
    violet_crop = os.path.join(PREVIEW_DIR, "vault_violet_ref_crop.png")

    ffmpeg = None
    for cand in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", shutil.which("ffmpeg")):
        if cand and os.path.isfile(cand):
            ffmpeg = cand
            break
    if ffmpeg is None or not os.path.isfile(REF_VAULTS_IMG):
        return REF_VAULTS_IMG, REF_VAULTS_IMG

    subprocess.check_call(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-i",
            REF_VAULTS_IMG,
            "-vf",
            "crop=560:560:55:115",
            "-frames:v",
            "1",
            yellow_crop,
        ]
    )
    subprocess.check_call(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-i",
            REF_VAULTS_IMG,
            "-vf",
            "crop=560:560:725:115",
            "-frames:v",
            "1",
            violet_crop,
        ]
    )
    return yellow_crop, violet_crop


def _finish_vault_objects(
    objects: Sequence[bpy.types.Object],
    asset_id: str,
    bevel_widths: Sequence[float],
) -> None:
    """Apply bevel, weighted normals, dual UVs, and per-object Cycles AO bake while preserving pivots."""
    for obj, b_width in zip(objects, bevel_widths):
        # Apply scale/rotation only (NEVER location, so hinge pivots stay intact!)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

        if b_width > 0.0:
            apply_bevel(obj, width=b_width, segments=1, angle_deg=82.0)
        polish_mesh_normals(obj, merge_dist=0.0004, auto_smooth_angle_deg=32.0)
        generate_consistent_uvs(obj, texel_scale=1.6, ao_uv_name="UVMap_AO", ao_margin=0.02)
        print(f"  [{asset_id}] {obj.name}: {total_triangle_count([obj])} tris")

    # Bake Cycles AO per object (all 3 objects stay in scene so frame/leaf crevices occlude naturally)
    for obj in objects:
        ao_png = os.path.join(PREVIEW_DIR, f"{asset_id}_{obj.name}_ao.png")
        bake_and_attach_ao(
            obj,
            ao_output_png=ao_png,
            resolution=512,
            samples=24,
            distance=0.55,
            gamma=1.30,
            ao_uv_name="UVMap_AO",
            ao_strength=0.75,
        )


def build_yellow_vault(ref_crop: str) -> dict:
    reset_scene()
    mats = build_shared_materials()

    frame = _build_stone_frame(
        prefix="VaultY",
        stone_primary=mats["stone_mid"],
        stone_secondary=mats["stone_dark"],
        stone_recess=mats["stone_dark"],
        corner_metal=mats["iron_forged"],
        rivet_metal=mats["iron_dark"],
        height_jitter=(0.003, -0.002, 0.004, -0.001, 0.002, -0.003, 0.001, -0.002),
    )
    leaf_left = _build_yellow_leaf(
        name="Alcapao_E",
        side="left",
        wood_warm=mats["wood_warm"],
        wood_dark=mats["wood_dark"],
        iron_forged=mats["iron_forged"],
        iron_dark=mats["iron_dark"],
    )
    leaf_right = _build_yellow_leaf(
        name="Alcapao_D",
        side="right",
        wood_warm=mats["wood_warm"],
        wood_dark=mats["wood_dark"],
        iron_forged=mats["iron_forged"],
        iron_dark=mats["iron_dark"],
    )

    objs = [frame, leaf_left, leaf_right]
    _finish_vault_objects(objs, "vault_yellow", bevel_widths=(0.004, 0.0, 0.0))

    tris = total_triangle_count(objs)
    if tris > MAX_VAULT_TRIS:
        raise RuntimeError(f"vault_yellow exceeded triangle budget: {tris} > {MAX_VAULT_TRIS}")

    blend_path = os.path.join(BLEND_DIR, "vault_yellow.blend")
    glb_path = os.path.join(PECAS_DIR, "cripta-amarela-fechada.glb")
    save_blend(blend_path)
    export_glb_objects(objs, glb_path)
    metrics = render_and_compare(objs, "vault_yellow", ref_crop, ITERATION, PREVIEW_DIR, size=512)
    print(f"[vault_yellow] OK — {tris} tris (max {MAX_VAULT_TRIS}) -> {glb_path}")
    return {"tris": tris, "glb": glb_path, "blend": blend_path, "metrics": metrics}


def build_violet_vault(ref_crop: str) -> dict:
    reset_scene()
    mats = build_shared_materials()

    frame = _build_stone_frame(
        prefix="VaultV",
        stone_primary=mats["violet_stone"],
        stone_secondary=mats["violet_stone"],
        stone_recess=mats["stone_dark"],
        corner_metal=mats["iron_forged"],
        rivet_metal=mats["iron_dark"],
        height_jitter=(0.002, -0.001, 0.002, 0.0, 0.001, -0.002, 0.001, -0.001),
    )
    leaf_left = _build_violet_leaf(
        name="Alcapao_E",
        side="left",
        violet_stone=mats["violet_stone"],
        iron_forged=mats["iron_forged"],
        iron_dark=mats["iron_dark"],
        violet_rune=mats["violet_rune"],
    )
    leaf_right = _build_violet_leaf(
        name="Alcapao_D",
        side="right",
        violet_stone=mats["violet_stone"],
        iron_forged=mats["iron_forged"],
        iron_dark=mats["iron_dark"],
        violet_rune=mats["violet_rune"],
    )

    objs = [frame, leaf_left, leaf_right]
    _finish_vault_objects(objs, "vault_violet", bevel_widths=(0.004, 0.0, 0.0))

    tris = total_triangle_count(objs)
    if tris > MAX_VAULT_TRIS:
        raise RuntimeError(f"vault_violet exceeded triangle budget: {tris} > {MAX_VAULT_TRIS}")

    blend_path = os.path.join(BLEND_DIR, "vault_violet.blend")
    glb_path = os.path.join(PECAS_DIR, "cripta-violeta-fechada.glb")
    save_blend(blend_path)
    export_glb_objects(objs, glb_path)
    metrics = render_and_compare(objs, "vault_violet", ref_crop, ITERATION, PREVIEW_DIR, size=512)
    print(f"[vault_violet] OK — {tris} tris (max {MAX_VAULT_TRIS}) -> {glb_path}")
    return {"tris": tris, "glb": glb_path, "blend": blend_path, "metrics": metrics}


def main() -> None:
    print(f"Using shared kit from: {KIT_DIR} (PALETTE keys: {len(PALETTE)})")
    yellow_crop, violet_crop = _ensure_ref_crops()
    y_res = build_yellow_vault(yellow_crop)
    v_res = build_violet_vault(violet_crop)
    print(
        f"DONE: vault_yellow={y_res['tris']} tris, vault_violet={v_res['tris']} tris "
        f"(limit={MAX_VAULT_TRIS})"
    )


if __name__ == "__main__":
    main()
