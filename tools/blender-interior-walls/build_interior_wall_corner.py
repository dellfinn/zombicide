"""Procedural Blender 5.3 builder for Zombicide Interior Wall: Corner (L-junction with pillar & lantern).

Reference:
    references/interior-walls/interior_wall_corner.jpg

Contract:
    - Corner pillar centered strictly at (0, 0, 0), base grounded at Z = 0.
    - Pillar footprint: 0.28 x 0.28 m, height: 0.66 m.
    - Two 90-degree arms along +X and +Y: 0.42 m from center, thickness 0.22 m, cutaway height 0.62 m.
    - Triangle budget: <= 1600 triangles.
    - Materials: exclusively Mat_Outskirts_* from tools/blender-outskirts/style_kit.py.
    - Pipeline: join (preserve pivot at (0,0) & base at Z=0) -> polish_mesh_normals
      -> generate_consistent_uvs -> bake_and_attach_ao (1024px, 24 samples)
      -> save_blend -> export_glb -> render_preview (_34.png) + render_preview_iso (_iso.png).

Usage:
    /Applications/Blender.app/Contents/MacOS/Blender --background \
        --python tools/blender-interior-walls/build_interior_wall_corner.py
"""

from __future__ import annotations

import json
import math
import os
import sys
from typing import Sequence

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

ASSET_ID = "interior_wall_corner"
MAX_TRIS = 1600

BASE_DIR = os.path.join(REPO_ROOT, "tools", "blender-interior-walls")
BLEND_PATH = os.path.join(BASE_DIR, "blend", f"{ASSET_ID}.blend")
AO_PNG_PATH = os.path.join(BASE_DIR, "previews", "ao", f"{ASSET_ID}_ao.png")
PREVIEW_34_PATH = os.path.join(BASE_DIR, "previews", f"{ASSET_ID}_34.png")
PREVIEW_ISO_PATH = os.path.join(BASE_DIR, "previews", f"{ASSET_ID}_iso.png")
GLB_PATH = os.path.join(REPO_ROOT, "apps", "web", "public", "models", "interior-walls", f"{ASSET_ID}.glb")

# Modular dimensions (meters, Blender Z-up)
PILLAR_W = 0.28
PILLAR_H = 0.66
ARM_LEN = 0.42
ARM_THICK = 0.22
ARM_H = 0.62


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


def add_pyramid_frustum(
    name: str,
    bottom_w: float,
    top_w: float,
    height: float,
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
) -> bpy.types.Object:
    """Create a 4-sided tapered roof/cap frustum centered at loc (base at z - h/2)."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    hb = bottom_w * 0.5
    ht = top_w * 0.5
    hz = height * 0.5

    v0 = bm.verts.new((-hb, -hb, -hz))
    v1 = bm.verts.new((hb, -hb, -hz))
    v2 = bm.verts.new((hb, hb, -hz))
    v3 = bm.verts.new((-hb, hb, -hz))

    v4 = bm.verts.new((-ht, -ht, hz))
    v5 = bm.verts.new((ht, -ht, hz))
    v6 = bm.verts.new((ht, ht, hz))
    v7 = bm.verts.new((-ht, ht, hz))

    bm.faces.new((v3, v2, v1, v0))
    bm.faces.new((v4, v5, v6, v7))
    bm.faces.new((v0, v1, v5, v4))
    bm.faces.new((v1, v2, v6, v5))
    bm.faces.new((v2, v3, v7, v6))
    bm.faces.new((v3, v0, v4, v7))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.data.materials.append(mat)
    return obj


def _build_corner_pillar(mats: dict[str, bpy.types.Material]) -> list[bpy.types.Object]:
    """Build reinforced stone corner pillar centered at (0, 0), 0.28 x 0.28 x 0.66 m."""
    parts: list[bpy.types.Object] = []

    # 1) Grounded stone plinth (0.28 x 0.28 m, Z: 0.00 -> 0.08 m)
    parts.append(
        add_box(
            "Pillar_Plinth",
            (PILLAR_W, PILLAR_W, 0.08),
            (0.0, 0.0, 0.04),
            mats["stone_dark"],
            bevel=0.008,
        )
    )

    # 2) Sculpted coursed stone shaft (Z: 0.08 -> 0.595 m)
    shaft_courses = [
        (0.08, 0.172, 0.248, "stone_mid", 0.5),
        (0.252, 0.172, 0.244, "stone_dark", -0.4),
        (0.424, 0.171, 0.248, "stone_mid", 0.4),
    ]
    for idx, (z0, h, w, mkey, yaw_deg) in enumerate(shaft_courses):
        parts.append(
            add_box(
                f"Pillar_Shaft_{idx}",
                (w, w, h - 0.003),
                (0.0, 0.0, z0 + h * 0.5),
                mats[mkey],
                rot=(0.0, 0.0, math.radians(yaw_deg)),
                bevel=0.007,
            )
        )

    # 3) Stepped capstone cornice (0.28 x 0.28 m, Z: 0.595 -> 0.66 m)
    parts.append(
        add_box(
            "Pillar_Cap_Main",
            (PILLAR_W, PILLAR_W, 0.055),
            (0.0, 0.0, 0.6225),
            mats["stone_mid"],
            bevel=0.008,
        )
    )
    # Recessed decorative mortar/inset block on pillar crown top (exact height 0.66 m)
    parts.append(
        add_box(
            "Pillar_Cap_Inset",
            (0.16, 0.16, 0.016),
            (0.0, 0.0, 0.652),
            mats["stone_dark"],
        )
    )

    # 4) Two riveted iron bands cinching the pillar (lower wainscot level + upper bracket level)
    band_z_levels = [0.18, 0.44]
    band_w = 0.264
    band_h = 0.030
    for b_idx, bz in enumerate(band_z_levels):
        parts.append(
            add_box(
                f"Pillar_IronBand_{b_idx}",
                (band_w, band_w, band_h),
                (0.0, 0.0, bz),
                mats["iron_dark"],
            )
        )
        # Rivets on visible inner faces (+X and +Y) and outer corners
        rivet_positions = [
            (band_w * 0.5 + 0.004, 0.065, bz),
            (band_w * 0.5 + 0.004, -0.065, bz),
            (0.065, band_w * 0.5 + 0.004, bz),
            (-0.065, band_w * 0.5 + 0.004, bz),
        ]
        for r_idx, rloc in enumerate(rivet_positions):
            parts.append(
                add_box(
                    f"Pillar_Rivet_{b_idx}_{r_idx}",
                    (0.012, 0.012, 0.012),
                    rloc,
                    mats["iron_dark"],
                )
            )

    # Vertical iron spine straps connecting upper band on inner faces
    parts.append(
        add_box(
            "Pillar_IronSpine_X",
            (0.012, 0.028, 0.16),
            (band_w * 0.5 + 0.002, 0.0, 0.47),
            mats["iron_dark"],
        )
    )
    parts.append(
        add_box(
            "Pillar_IronSpine_Y",
            (0.028, 0.012, 0.16),
            (0.0, band_w * 0.5 + 0.002, 0.47),
            mats["iron_dark"],
        )
    )

    # 5) Curved wooden knee-braces / corbels supporting top beams on +X and +Y inner junctions
    parts.append(
        add_box(
            "Pillar_Brace_X_Low",
            (0.085, 0.036, 0.028),
            (0.155, 0.072, 0.525),
            mats["wood_dark"],
            rot=(0.0, math.radians(-52.0), 0.0),
        )
    )
    parts.append(
        add_box(
            "Pillar_Brace_X_High",
            (0.085, 0.036, 0.028),
            (0.195, 0.072, 0.562),
            mats["wood_dark"],
            rot=(0.0, math.radians(-26.0), 0.0),
        )
    )
    parts.append(
        add_box(
            "Pillar_Brace_Y_Low",
            (0.036, 0.085, 0.028),
            (0.072, 0.155, 0.525),
            mats["wood_dark"],
            rot=(math.radians(52.0), 0.0, 0.0),
        )
    )
    parts.append(
        add_box(
            "Pillar_Brace_Y_High",
            (0.036, 0.085, 0.028),
            (0.072, 0.195, 0.562),
            mats["wood_dark"],
            rot=(math.radians(26.0), 0.0, 0.0),
        )
    )

    return parts


def _build_arm(
    mats: dict[str, bpy.types.Material],
    axis: str,
) -> list[bpy.types.Object]:
    """Build one 90-degree arm along +X or +Y from pillar edge (0.12 m) to 0.42 m.

    Local arm coordinates (u along arm from 0.12..0.42, v across thickness -0.11..+0.11):
      - For axis == 'X': x = u, y = v  (inner face is +v = +Y, outer face is -v = -Y)
      - For axis == 'Y': x = v, y = u  (inner face is +v = +X, outer face is -v = -X)
    """
    parts: list[bpy.types.Object] = []
    u_start = 0.12
    u_end = ARM_LEN  # 0.42 m
    u_len = u_end - u_start  # 0.30 m
    u_mid = (u_start + u_end) * 0.5  # 0.27 m

    def map_loc(u: float, v: float, z: float) -> tuple[float, float, float]:
        return (u, v, z) if axis == "X" else (v, u, z)

    def map_size(su: float, sv: float, sz: float) -> tuple[float, float, float]:
        return (su, sv, sz) if axis == "X" else (sv, su, sz)

    def map_rot(ru: float, rv: float, rz: float) -> tuple[float, float, float]:
        return (ru, rv, rz) if axis == "X" else (rv, ru, -rz)

    # 1) Stone base plinth (Z: 0.00 -> 0.068 m, thickness 0.22 m)
    plinth_blocks = [
        (0.195, 0.148, 0.220, 0.068, "stone_moss" if axis == "X" else "stone_dark"),
        (0.345, 0.148, 0.218, 0.068, "stone_dark" if axis == "X" else "stone_moss"),
    ]
    for i, (u, su, sv, sz, mkey) in enumerate(plinth_blocks):
        parts.append(
            add_box(
                f"Arm{axis}_Plinth_{i}",
                map_size(su, sv, sz),
                map_loc(u, 0.0, sz * 0.5),
                mats[mkey],
                bevel=0.006,
            )
        )

    # 2) Lower half: Dark wood wainscoting (lambris) Z: 0.068 -> 0.255 m
    parts.append(
        add_box(
            f"Arm{axis}_Wainscot_Core",
            map_size(u_len, 0.194, 0.187),
            map_loc(u_mid, 0.0, 0.1615),
            mats["wood_charred"],
        )
    )
    parts.append(
        add_box(
            f"Arm{axis}_Wainscot_BotRail",
            map_size(u_len, ARM_THICK, 0.026),
            map_loc(u_mid, 0.0, 0.081),
            mats["wood_dark"],
        )
    )
    parts.append(
        add_box(
            f"Arm{axis}_Wainscot_TopRail",
            map_size(u_len, ARM_THICK + 0.006, 0.032),
            map_loc(u_mid, 0.0, 0.244),
            mats["wood_dark"],
        )
    )

    # Vertical wood wainscot planks on both inner (+v) and outer (-v) faces
    n_planks = 3
    plank_w = (u_len - 0.016) / n_planks
    for p_idx in range(n_planks):
        pu = u_start + 0.008 + (p_idx + 0.5) * plank_w
        for side_name, sv_sign in (("In", 1.0), ("Out", -1.0)):
            parts.append(
                add_box(
                    f"Arm{axis}_Plank_{side_name}_{p_idx}",
                    map_size(plank_w - 0.006, 0.014, 0.140),
                    map_loc(pu, sv_sign * 0.100, 0.161),
                    mats["wood_dark"],
                )
            )

    # Iron strapwork / brackets on wainscoting (inner face + outer accent)
    parts.append(
        add_box(
            f"Arm{axis}_Wainscot_IronBar_In",
            map_size(u_len - 0.01, 0.010, 0.018),
            map_loc(u_mid, 0.109, 0.162),
            mats["iron_dark"],
        )
    )
    parts.append(
        add_box(
            f"Arm{axis}_Wainscot_IronPost_In",
            map_size(0.020, 0.012, 0.155),
            map_loc(0.365, 0.109, 0.162),
            mats["iron_dark"],
        )
    )
    parts.append(
        add_box(
            f"Arm{axis}_Wainscot_IronBar_Out",
            map_size(u_len - 0.01, 0.010, 0.018),
            map_loc(u_mid, -0.109, 0.162),
            mats["iron_dark"],
        )
    )

    # 3) Upper half: Stone masonry (Z: 0.255 -> 0.570 m)
    parts.append(
        add_box(
            f"Arm{axis}_Masonry_Core",
            map_size(u_len - 0.004, 0.184, 0.315),
            map_loc(u_mid, 0.0, 0.4125),
            mats["stone_dark"],
        )
    )

    # Staggered protruding ashlar stone blocks (4 courses x 2 blocks)
    courses = [
        (0.260, 0.074, [(0.195, 0.138, 0.214, 0.003, "stone_mid"), (0.345, 0.140, 0.212, -0.003, "stone_dark")]),
        (0.338, 0.074, [(0.175, 0.100, 0.212, -0.003, "stone_dark"), (0.325, 0.178, 0.216, 0.003, "stone_mid")]),
        (0.416, 0.074, [(0.215, 0.175, 0.216, 0.002, "stone_moss"), (0.365, 0.104, 0.212, -0.002, "stone_mid")]),
        (0.494, 0.072, [(0.190, 0.130, 0.214, -0.002, "stone_mid"), (0.340, 0.148, 0.214, 0.002, "stone_dark")]),
    ]
    for c_idx, (z0, ch, blocks) in enumerate(courses):
        for b_idx, (bu, bw, bv, boff, mkey) in enumerate(blocks):
            parts.append(
                add_box(
                    f"Arm{axis}_Stone_{c_idx}_{b_idx}",
                    map_size(bw, bv, ch),
                    map_loc(bu, boff, z0 + ch * 0.5),
                    mats[mkey],
                    rot=map_rot(0.0, math.radians(0.6 if (c_idx + b_idx) % 2 == 0 else -0.6), 0.0),
                )
            )

    # 4) Cutaway top cap (Z: 0.568 -> 0.620 m):
    parts.append(
        add_box(
            f"Arm{axis}_TopBeam_Wood",
            map_size(u_len, 0.076, 0.052),
            map_loc(u_mid, 0.072, 0.594),
            mats["wood_dark"],
            bevel=0.005,
        )
    )
    parts.append(
        add_box(
            f"Arm{axis}_TopCore",
            map_size(u_len - 0.004, 0.068, 0.036),
            map_loc(u_mid, 0.0, 0.588),
            mats["stone_dark"],
        )
    )
    coping_blocks = [
        (0.195, 0.144, "stone_mid"),
        (0.346, 0.144, "stone_dark"),
    ]
    for k_idx, (cu, cw, mkey) in enumerate(coping_blocks):
        parts.append(
            add_box(
                f"Arm{axis}_TopCoping_{k_idx}",
                map_size(cw, 0.076, 0.052),
                map_loc(cu, -0.072, 0.594),
                mats[mkey],
            )
        )

    return parts


def _build_iron_bracket_and_lantern(mats: dict[str, bpy.types.Material]) -> list[bpy.types.Object]:
    """Build curved iron wall bracket attached to pillar inner face + medieval iron lantern."""
    parts: list[bpy.types.Object] = []

    mount_x, mount_y = 0.125, 0.125
    hang_x, hang_y, hang_z = 0.215, 0.215, 0.460
    diag_yaw = math.radians(45.0)

    parts.append(
        add_box(
            "Bracket_Plate",
            (0.016, 0.044, 0.088),
            (mount_x, mount_y, 0.445),
            mats["iron_dark"],
            rot=(0.0, 0.0, diag_yaw),
        )
    )

    arm_segs = [
        (0.150, 0.150, 0.468, 0.055, -24.0),
        (0.185, 0.185, 0.480, 0.055, 6.0),
        (0.212, 0.212, 0.470, 0.036, 38.0),
    ]
    for s_idx, (sx, sy, sz, slen, pitch_deg) in enumerate(arm_segs):
        parts.append(
            add_box(
                f"Bracket_Arch_{s_idx}",
                (slen, 0.014, 0.014),
                (sx, sy, sz),
                mats["iron_dark"],
                rot=(0.0, math.radians(pitch_deg), diag_yaw),
            )
        )

    parts.append(
        add_box(
            "Bracket_Scroll",
            (0.078, 0.012, 0.012),
            (0.158, 0.158, 0.440),
            mats["iron_dark"],
            rot=(0.0, math.radians(-38.0), diag_yaw),
        )
    )

    parts.append(
        add_box(
            "Lantern_Hook",
            (0.010, 0.010, 0.034),
            (hang_x, hang_y, hang_z - 0.014),
            mats["iron_dark"],
        )
    )

    parts.append(
        add_box(
            "Lantern_Finial",
            (0.016, 0.016, 0.016),
            (hang_x, hang_y, 0.436),
            mats["iron_dark"],
        )
    )
    parts.append(
        add_pyramid_frustum(
            "Lantern_Roof",
            bottom_w=0.088,
            top_w=0.022,
            height=0.036,
            loc=(hang_x, hang_y, 0.412),
            mat=mats["iron_dark"],
        )
    )

    parts.append(
        add_box(
            "Lantern_TopCollar",
            (0.076, 0.076, 0.012),
            (hang_x, hang_y, 0.390),
            mats["iron_dark"],
        )
    )
    parts.append(
        add_box(
            "Lantern_Base",
            (0.072, 0.072, 0.016),
            (hang_x, hang_y, 0.306),
            mats["iron_dark"],
        )
    )

    m_off = 0.030
    for m_idx, (dx, dy) in enumerate(((-m_off, -m_off), (m_off, -m_off), (m_off, m_off), (-m_off, m_off))):
        parts.append(
            add_box(
                f"Lantern_Mullion_{m_idx}",
                (0.009, 0.009, 0.078),
                (hang_x + dx, hang_y + dy, 0.348),
                mats["iron_dark"],
            )
        )

    parts.append(
        add_box(
            "Lantern_EmberCore",
            (0.034, 0.034, 0.048),
            (hang_x, hang_y, 0.346),
            mats["ember"],
        )
    )

    return parts


def join_and_ground_at_pillar_pivot(
    objects: Sequence[bpy.types.Object],
    name: str,
) -> bpy.types.Object:
    """Join parts into a single mesh, grounding base at Z = 0 while preserving XY pillar pivot at (0, 0)."""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()

    asset = bpy.context.view_layer.objects.active
    asset.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Shift ONLY Z so base sits strictly at Z = 0; DO NOT recenter XY!
    bbox_world = [asset.matrix_world @ Vector(corner) for corner in asset.bound_box]
    min_z = min(v.z for v in bbox_world)
    if abs(min_z) > 1e-6:
        offset = Vector((0.0, 0.0, -min_z))
        for v in asset.data.vertices:
            v.co += offset
        asset.data.update()

    asset.location = (0.0, 0.0, 0.0)
    return asset


def build_interior_wall_corner(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    parts: list[bpy.types.Object] = []
    parts.extend(_build_corner_pillar(mats))
    parts.extend(_build_arm(mats, "X"))
    parts.extend(_build_arm(mats, "Y"))
    parts.extend(_build_iron_bracket_and_lantern(mats))
    return join_and_ground_at_pillar_pivot(parts, ASSET_ID)


def main() -> None:
    sk.reset_scene()
    mats = sk.build_shared_materials()
    asset = build_interior_wall_corner(mats)

    # Required Blender pipeline
    sk.polish_mesh_normals(asset, merge_dist=0.0005, auto_smooth_angle_deg=30.0)

    # Validate geometry, pivot, materials, and triangle budget before expensive AO bake
    tris = sk.triangle_count(asset)
    assert tris <= MAX_TRIS, f"{ASSET_ID} exceeded triangle budget: {tris} > {MAX_TRIS}"

    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    min_x = min(v.x for v in bbox)
    max_x = max(v.x for v in bbox)
    min_y = min(v.y for v in bbox)
    max_y = max(v.y for v in bbox)
    min_z = min(v.z for v in bbox)
    max_z = max(v.z for v in bbox)

    assert abs(min_z) < 1e-4, f"Base not grounded at Z=0: min_z={min_z}"
    assert abs(min_x - (-PILLAR_W * 0.5)) < 0.02, f"Pillar pivot X drifted: min_x={min_x}"
    assert abs(min_y - (-PILLAR_W * 0.5)) < 0.02, f"Pillar pivot Y drifted: min_y={min_y}"
    assert abs(max_x - ARM_LEN) < 0.01, f"+X arm length mismatch: max_x={max_x}"
    assert abs(max_y - ARM_LEN) < 0.01, f"+Y arm length mismatch: max_y={max_y}"
    assert abs(max_z - PILLAR_H) < 0.01, f"Pillar height mismatch: max_z={max_z}"

    mat_names = [slot.material.name for slot in asset.material_slots if slot.material]
    for mn in mat_names:
        assert mn.startswith("Mat_Outskirts_"), f"Disallowed material name: {mn}"

    sk.generate_consistent_uvs(asset, texel_scale=1.0, ao_uv_name="UVMap_AO", ao_margin=0.018)
    uv_names = [uv.name for uv in asset.data.uv_layers]
    assert "UVMap" in uv_names and "UVMap_AO" in uv_names, f"Missing required UVs: {uv_names}"

    sk.bake_and_attach_ao(
        asset,
        ao_output_png=AO_PNG_PATH,
        resolution=1024,
        samples=24,
        distance=0.65,
        gamma=1.45,
        ao_uv_name="UVMap_AO",
        ao_strength=0.85,
    )

    # Save .blend and export .glb strictly in contract (+X/+Y) orientation with pillar at (0,0,0)
    sk.save_blend(BLEND_PATH)
    sk.export_glb(asset, GLB_PATH)

    # Rotate -90 deg around Z strictly for preview renders so style_kit's (+X,-Y) camera
    # frames the inner L-corner, lantern, iron bracket, and knee-braces matching reference.
    asset.rotation_euler.z = -math.pi * 0.5
    bpy.context.view_layer.update()
    try:
        sk.render_preview(asset, PREVIEW_34_PATH, size=512)
        sk.render_preview_iso(asset, PREVIEW_ISO_PATH, size=512)
    finally:
        asset.rotation_euler.z = 0.0
        bpy.context.view_layer.update()

    glb_size = os.path.getsize(GLB_PATH)
    assert glb_size > 10_000, f"GLB unexpectedly small: {glb_size} bytes"

    summary = {
        "asset_id": ASSET_ID,
        "tris": tris,
        "max_tris": MAX_TRIS,
        "bbox": {
            "min_x": round(min_x, 4),
            "max_x": round(max_x, 4),
            "min_y": round(min_y, 4),
            "max_y": round(max_y, 4),
            "min_z": round(min_z, 4),
            "max_z": round(max_z, 4),
        },
        "uv_layers": uv_names,
        "materials": mat_names,
        "glb_bytes": glb_size,
        "outputs": {
            "blend": BLEND_PATH,
            "ao_png": AO_PNG_PATH,
            "preview_34": PREVIEW_34_PATH,
            "preview_iso": PREVIEW_ISO_PATH,
            "glb": GLB_PATH,
        },
    }
    print("=== INTERIOR_WALL_CORNER_SUMMARY ===")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
