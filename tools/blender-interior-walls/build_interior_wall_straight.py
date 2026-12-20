"""Procedural Blender 5.3 builder for the modular interior straight wall asset.

Built faithfully from references/interior-walls/interior_wall_straight.jpg
following the Shared Contract:
  - Length (X): 1.667 m (1 board cell = 5.0 / 3)
  - Thickness (Y): 0.22 m wall body, 0.26 m chamfered plinth
  - Cutaway height (Z): 0.62 m
  - Budget: <= 1600 triangles
  - Materials: Mat_Outskirts_* from tools/blender-outskirts/style_kit.py

Usage:
    /Applications/Blender.app/Contents/MacOS/Blender --background \
        --python tools/blender-interior-walls/build_interior_wall_straight.py
"""

from __future__ import annotations

import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
STYLE_KIT_DIR = os.path.join(REPO_ROOT, "tools", "blender-outskirts")
if STYLE_KIT_DIR not in sys.path:
    sys.path.insert(0, STYLE_KIT_DIR)

import style_kit as sk  # noqa: E402

# Use headless Cycles CPU for preview renders so --background mode works reliably on macOS
_orig_setup_preview_rig = sk._setup_preview_rig


def _cycles_cpu_setup_preview_rig(asset: bpy.types.Object, size: int):
    center, dist, created = _orig_setup_preview_rig(asset, size)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    return center, dist, created


sk._setup_preview_rig = _cycles_cpu_setup_preview_rig

ASSET_ID = "interior_wall_straight"
MAX_TRIS = 1600

BLEND_PATH = os.path.join(SCRIPT_DIR, "blend", f"{ASSET_ID}.blend")
PREVIEW_DIR = os.path.join(SCRIPT_DIR, "previews")
AO_PNG_PATH = os.path.join(PREVIEW_DIR, "ao", f"{ASSET_ID}_ao.png")
PREVIEW_34_PATH = os.path.join(PREVIEW_DIR, f"{ASSET_ID}_34.png")
PREVIEW_ISO_PATH = os.path.join(PREVIEW_DIR, f"{ASSET_ID}_iso.png")
GLB_PATH = os.path.join(
    REPO_ROOT, "apps", "web", "public", "models", "interior-walls", f"{ASSET_ID}.glb"
)

# Shared Contract dimensions (meters)
WALL_LEN = 1.667
WALL_THICK = 0.22
PLINTH_THICK = 0.26
PLINTH_H = 0.11
WALL_H = 0.62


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


def add_chamfered_block(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    chamfer_y: float = 0.02,
    chamfer_z: float = 0.025,
    chamfer_x: float = 0.004,
) -> bpy.types.Object:
    """Create a low-poly stone block with a clean beveled top shoulder (20 tris)."""
    sx, sy, sz = size
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    z_mid = hz - chamfer_z
    hy_top = max(0.005, hy - chamfer_y)
    hx_top = max(0.005, hx - chamfer_x)

    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()

    # Bottom ring (z = -hz)
    b0 = bm.verts.new((-hx, -hy, -hz))
    b1 = bm.verts.new((hx, -hy, -hz))
    b2 = bm.verts.new((hx, hy, -hz))
    b3 = bm.verts.new((-hx, hy, -hz))

    # Shoulder ring (z = z_mid)
    m0 = bm.verts.new((-hx, -hy, z_mid))
    m1 = bm.verts.new((hx, -hy, z_mid))
    m2 = bm.verts.new((hx, hy, z_mid))
    m3 = bm.verts.new((-hx, hy, z_mid))

    # Top chamfered ring (z = +hz)
    t0 = bm.verts.new((-hx_top, -hy_top, hz))
    t1 = bm.verts.new((hx_top, -hy_top, hz))
    t2 = bm.verts.new((hx_top, hy_top, hz))
    t3 = bm.verts.new((-hx_top, hy_top, hz))

    # Faces
    bm.faces.new((b3, b2, b1, b0))  # bottom
    bm.faces.new((b0, b1, m1, m0))  # front lower
    bm.faces.new((b1, b2, m2, m1))  # right lower
    bm.faces.new((b2, b3, m3, m2))  # back lower
    bm.faces.new((b3, b0, m0, m3))  # left lower

    bm.faces.new((m0, m1, t1, t0))  # front chamfer
    bm.faces.new((m1, m2, t2, t1))  # right chamfer
    bm.faces.new((m2, m3, t3, t2))  # back chamfer
    bm.faces.new((m3, m0, t0, t3))  # left chamfer
    bm.faces.new((t0, t1, t2, t3))  # top

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.data.materials.append(mat)
    return obj


def add_cylinder(
    name: str,
    radius1: float,
    radius2: float,
    depth: float,
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    vertices: int = 6,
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


def add_rivet(
    name: str,
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    face_sign: float,
    radius: float = 0.008,
    height: float = 0.007,
) -> bpy.types.Object:
    """Low-poly 4-sided pyramid iron rivet stud (6 tris)."""
    rot_x = math.radians(90.0) if face_sign < 0 else math.radians(-90.0)
    bpy.ops.mesh.primitive_cone_add(
        vertices=4,
        radius1=radius,
        radius2=0.002,
        depth=height,
        location=loc,
        rotation=(rot_x, 0.0, math.radians(45.0)),
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def build_interior_wall_straight(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    parts: list[bpy.types.Object] = []

    half_x = WALL_LEN * 0.5  # 0.8335 m
    post_xs = (-0.495, 0.495)
    post_w = 0.115

    # -------------------------------------------------------------------------
    # 1. CHAMFERED STONE PLINTH / RODAPE (Z = 0.00..0.11 m, Y = 0.26 m)
    # Segmented blocks with crisp vertical mortar joints and pedestal bases
    # aligned under the two vertical timber posts.
    # -------------------------------------------------------------------------
    plinth_segments = [
        # (x_start, x_end, y_thick, mat_key)
        (-half_x, -0.575, 0.256, "stone_dark"),
        (-0.571, -0.419, PLINTH_THICK, "stone_mid"),   # Left post plinth pedestal
        (-0.415, -0.145, 0.254, "stone_dark"),
        (-0.141, 0.141, 0.256, "stone_moss"),          # Subtle moss at center base
        (0.145, 0.415, 0.254, "stone_mid"),
        (0.419, 0.571, PLINTH_THICK, "stone_dark"),    # Right post plinth pedestal
        (0.575, half_x, 0.256, "stone_moss"),
    ]
    for i, (x0, x1, yt, mkey) in enumerate(plinth_segments):
        seg_w = x1 - x0
        cx = (x0 + x1) * 0.5
        parts.append(
            add_chamfered_block(
                f"Plinth_{i}",
                (seg_w, yt, PLINTH_H),
                (cx, 0.0, PLINTH_H * 0.5),
                mats[mkey],
                chamfer_y=0.022,
                chamfer_z=0.028,
                chamfer_x=0.003,
            )
        )

    # -------------------------------------------------------------------------
    # 2. MAIN DARK STONE MASONRY CORE (X = 1.667 m, Y = 0.22 m, Z = 0.10..0.56 m)
    # -------------------------------------------------------------------------
    core_z0 = 0.10
    core_z1 = 0.562
    core_h = core_z1 - core_z0
    parts.append(
        add_box(
            "Wall_Core",
            (WALL_LEN, WALL_THICK, core_h),
            (0.0, 0.0, core_z0 + core_h * 0.5),
            mats["stone_dark"],
        )
    )

    # -------------------------------------------------------------------------
    # 3. ASHLAR STONE RELIEF BLOCKS (front & back faces + mossy base accents)
    # Gives strong silhouette & AO crevices matching reference brickwork/ashlar.
    # -------------------------------------------------------------------------
    # (cx, cz, width, height, depth_protrusion, mat_key, both_sides)
    ashlar_blocks = [
        # Row 0 (lower masonry, subtle moss accents near plinth)
        (-0.71, 0.165, 0.21, 0.088, 0.011, "stone_moss", True),
        (-0.31, 0.165, 0.22, 0.088, 0.010, "stone_dark", True),
        (-0.06, 0.165, 0.24, 0.088, 0.012, "stone_mid", True),
        (0.24, 0.165, 0.26, 0.088, 0.011, "stone_moss", True),
        (0.71, 0.165, 0.21, 0.088, 0.010, "stone_dark", True),
        # Row 1
        (-0.72, 0.265, 0.20, 0.086, 0.012, "stone_mid", True),
        (-0.26, 0.265, 0.25, 0.086, 0.011, "stone_mid", True),
        (0.02, 0.265, 0.22, 0.086, 0.010, "stone_dark", True),
        (0.30, 0.265, 0.23, 0.086, 0.012, "stone_dark", True),
        (0.70, 0.265, 0.22, 0.086, 0.011, "stone_mid", True),
        # Row 2
        (-0.70, 0.365, 0.22, 0.086, 0.010, "stone_dark", True),
        (-0.32, 0.365, 0.20, 0.086, 0.012, "stone_dark", True),
        (-0.08, 0.365, 0.22, 0.086, 0.011, "stone_mid", True),
        (0.22, 0.365, 0.24, 0.086, 0.012, "stone_mid", True),
        (0.72, 0.365, 0.19, 0.086, 0.011, "stone_dark", True),
        # Row 3 (upper course below corbels)
        (-0.71, 0.465, 0.21, 0.082, 0.011, "stone_mid", True),
        (-0.24, 0.465, 0.24, 0.082, 0.010, "stone_mid", True),
        (0.06, 0.465, 0.23, 0.082, 0.011, "stone_dark", True),
        (0.31, 0.465, 0.20, 0.082, 0.010, "stone_mid", True),
        (0.71, 0.465, 0.21, 0.082, 0.012, "stone_mid", True),
    ]
    for i, (cx, cz, bw, bh, prot, mkey, both_sides) in enumerate(ashlar_blocks):
        if both_sides:
            # Single through-block protruding slightly on both front and back faces
            parts.append(
                add_box(
                    f"Ashlar_{i}",
                    (bw, WALL_THICK + prot * 2.0, bh),
                    (cx, 0.0, cz),
                    mats[mkey],
                )
            )
        else:
            parts.append(
                add_box(
                    f"AshlarF_{i}",
                    (bw, prot * 2.0, bh),
                    (cx, -(WALL_THICK * 0.5), cz),
                    mats[mkey],
                )
            )

    # Subtle stone dentil / corbel frieze directly beneath the top coping
    corbel_xs = (-0.75, -0.64, -0.35, -0.23, -0.11, 0.01, 0.13, 0.25, 0.36, 0.64, 0.75)
    for i, cx in enumerate(corbel_xs):
        parts.append(
            add_box(
                f"Corbel_{i}",
                (0.055, WALL_THICK + 0.018, 0.036),
                (cx, 0.0, 0.542),
                mats["stone_dark" if i % 2 == 0 else "stone_mid"],
            )
        )

    # -------------------------------------------------------------------------
    # 4. CLEAN CUTAWAY TOP COPING (Z = 0.56..0.62 m)
    # Dark leveled central strip + segmented chamfered stone border blocks
    # -------------------------------------------------------------------------
    # Leveled dark central cutaway strip for isometric readability
    parts.append(
        add_box(
            "Top_Cutaway_Strip",
            (WALL_LEN - 0.008, 0.136, 0.054),
            (0.0, 0.0, WALL_H - 0.029),
            mats["stone_dark"],
        )
    )

    # Front & back chamfered coping border stones (segmented between posts)
    coping_spans = [
        (-half_x, -0.556, "stone_mid"),
        (-0.434, -0.150, "stone_mid"),
        (-0.146, 0.146, "stone_dark"),
        (0.150, 0.434, "stone_mid"),
        (0.556, half_x, "stone_dark"),
    ]
    coping_h = 0.060
    coping_z = WALL_H - coping_h * 0.5  # top exactly at WALL_H = 0.62 m
    for fy_label, y_center in (("F", -0.092), ("B", 0.092)):
        for i, (x0, x1, mkey) in enumerate(coping_spans):
            parts.append(
                add_chamfered_block(
                    f"Coping_{fy_label}_{i}",
                    (x1 - x0, 0.064, coping_h),
                    ((x0 + x1) * 0.5, y_center, coping_z),
                    mats[mkey],
                    chamfer_y=0.008,
                    chamfer_z=0.010,
                    chamfer_x=0.003,
                )
            )

    # -------------------------------------------------------------------------
    # 5. TWO VERTICAL DARK OAK TIMBER BEAMS + DIAGONAL KNEE BRACES + IRON STRAPS
    # -------------------------------------------------------------------------
    post_z0 = PLINTH_H - 0.006
    post_z1 = WALL_H
    post_h = post_z1 - post_z0
    post_y = WALL_THICK + 0.028  # 0.248 m (proud of masonry, inside 0.26 m plinth)

    for side_idx, px in enumerate(post_xs):
        tag = "L" if side_idx == 0 else "R"

        # Vertical oak beam
        parts.append(
            add_box(
                f"Timber_Post_{tag}",
                (post_w, post_y, post_h),
                (px, 0.0, post_z0 + post_h * 0.5),
                mats["wood_dark"],
                bevel=0.006,
            )
        )

        # Diagonal knee braces (maos-francesas) flanking each post near top
        for b_dir in (-1.0, 1.0):
            b_tag = "Out" if (b_dir * px > 0) else "In"
            bx = px + b_dir * 0.115
            bz = 0.495
            rot_y = math.radians(40.0 * b_dir)
            parts.append(
                add_box(
                    f"Timber_Brace_{tag}_{b_tag}",
                    (0.044, WALL_THICK + 0.016, 0.155),
                    (bx, 0.0, bz),
                    mats["wood_dark"],
                    rot=(0.0, rot_y, 0.0),
                )
            )

        # Two horizontal riveted wrought-iron straps wrapping each post
        strap_zs = (0.205, 0.445)
        for s_idx, sz in enumerate(strap_zs):
            parts.append(
                add_box(
                    f"Iron_Strap_{tag}_{s_idx}",
                    (post_w + 0.068, post_y + 0.012, 0.036),
                    (px, 0.0, sz),
                    mats["iron_dark"],
                )
            )
            # Rivet studs on front (-Y) and back (+Y) faces of each iron strap
            strap_hy = (post_y + 0.012) * 0.5
            for r_off in (-0.068, 0.0, 0.068):
                for face_sign in (-1.0, 1.0):
                    parts.append(
                        add_rivet(
                            f"Iron_Rivet_{tag}_{s_idx}_{r_off:+.2f}_{int(face_sign)}",
                            (px + r_off, face_sign * (strap_hy + 0.002), sz),
                            mats["iron_dark"],
                            face_sign=face_sign,
                            radius=0.007,
                            height=0.006,
                        )
                    )

    # -------------------------------------------------------------------------
    # 6. CENTRAL WROUGHT-IRON TORCH SCONCE (UNLIT, FRONT -Y FACE, X = 0)
    # Compact projection keeps total wall depth close to 0.26 m.
    # -------------------------------------------------------------------------
    tx = 0.0
    front_y = -WALL_THICK * 0.5  # -0.11 m
    sconce_y = front_y - 0.028   # -0.138 m (frontmost edge ~ -0.158 m)

    # Iron wall backplate
    parts.append(
        add_box(
            "Torch_Backplate",
            (0.036, 0.010, 0.135),
            (tx, front_y - 0.004, 0.305),
            mats["iron_dark"],
        )
    )
    # Upper & lower mounting arms
    parts.append(
        add_box(
            "Torch_Arm_Upper",
            (0.018, 0.032, 0.014),
            (tx, front_y - 0.018, 0.345),
            mats["iron_dark"],
        )
    )
    parts.append(
        add_box(
            "Torch_Arm_Lower",
            (0.016, 0.028, 0.014),
            (tx, front_y - 0.016, 0.268),
            mats["iron_dark"],
            rot=(math.radians(22.0), 0.0, 0.0),
        )
    )
    # Tapered vertical iron torch shaft
    parts.append(
        add_cylinder(
            "Torch_Shaft",
            radius1=0.006,
            radius2=0.013,
            depth=0.145,
            loc=(tx, sconce_y, 0.295),
            mat=mats["iron_dark"],
            vertices=6,
        )
    )
    # Wrought-iron cresset basket (unlit): base cup, mid/top rings & 4 vertical cage bars
    parts.append(
        add_cylinder(
            "Torch_Basket_Base",
            radius1=0.014,
            radius2=0.022,
            depth=0.022,
            loc=(tx, sconce_y, 0.376),
            mat=mats["iron_dark"],
            vertices=6,
        )
    )
    parts.append(
        add_cylinder(
            "Torch_Basket_RingMid",
            radius1=0.024,
            radius2=0.024,
            depth=0.009,
            loc=(tx, sconce_y, 0.402),
            mat=mats["iron_dark"],
            vertices=6,
        )
    )
    parts.append(
        add_cylinder(
            "Torch_Basket_RingTop",
            radius1=0.027,
            radius2=0.027,
            depth=0.009,
            loc=(tx, sconce_y, 0.428),
            mat=mats["iron_dark"],
            vertices=6,
        )
    )
    for k in range(4):
        ang = math.radians(45.0 + k * 90.0)
        rx = tx + 0.023 * math.cos(ang)
        ry = sconce_y + 0.023 * math.sin(ang)
        parts.append(
            add_box(
                f"Torch_Basket_Bar_{k}",
                (0.006, 0.006, 0.068),
                (rx, ry, 0.408),
                mats["iron_dark"],
                rot=(0.0, 0.0, ang),
            )
        )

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

    asset = build_interior_wall_straight(mats)
    sk.polish_mesh_normals(asset, merge_dist=0.0005, auto_smooth_angle_deg=30.0)
    sk.generate_consistent_uvs(asset, texel_scale=1.0, ao_uv_name="UVMap_AO", ao_margin=0.018)
    sk.bake_and_attach_ao(
        asset,
        ao_output_png=AO_PNG_PATH,
        resolution=1024,
        samples=24,
        distance=1.15,
        gamma=1.45,
        ao_uv_name="UVMap_AO",
        ao_strength=0.85,
    )

    tris = sk.triangle_count(asset)
    dims = get_dims(asset)
    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    min_z = min(v.z for v in bbox)

    assert tris <= MAX_TRIS, f"{ASSET_ID} exceeded triangle budget: {tris} > {MAX_TRIS}"
    assert abs(min_z) < 1e-4, f"{ASSET_ID} base not grounded at Z=0: min_z={min_z}"

    uv_names = [uv.name for uv in asset.data.uv_layers]
    assert "UVMap" in uv_names and "UVMap_AO" in uv_names, f"Missing UV maps: {uv_names}"

    sk.save_blend(BLEND_PATH)
    sk.export_glb(asset, GLB_PATH)
    sk.render_preview(asset, PREVIEW_34_PATH, size=512)
    sk.render_preview_iso(asset, PREVIEW_ISO_PATH, size=512)

    glb_size = os.path.getsize(GLB_PATH)
    report = {
        "asset_id": ASSET_ID,
        "tris": tris,
        "max_tris": MAX_TRIS,
        "dims_xyz": dims,
        "min_z": round(min_z, 6),
        "uv_layers": uv_names,
        "materials": [slot.material.name for slot in asset.material_slots if slot.material],
        "glb_path": os.path.relpath(GLB_PATH, REPO_ROOT),
        "glb_bytes": glb_size,
    }
    print("=== INTERIOR_WALL_STRAIGHT_SUMMARY ===")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
