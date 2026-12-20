"""Procedural Blender 5.3 builder for Zombicide Interior Wall: Open Doorway Frame.

Builds the side masonry/timber wall wings and central stone threshold step ONLY,
leaving a clean 0.67 m open central bay so the interactive `DoorMarker3D`
(`porta-neutra/azul/verde-fechada.glb`, with its own stone arch and swinging
`Folha` leaf) fits without overlapping arches or a duplicate static wooden door.

Usage:
    /Applications/Blender.app/Contents/MacOS/Blender --background \
        --python tools/blender-interior-walls/build_interior_wall_doorway.py
"""

from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STYLE_KIT_DIR = os.path.join(REPO_ROOT, "tools", "blender-kit")
if STYLE_KIT_DIR not in sys.path:
    sys.path.insert(0, STYLE_KIT_DIR)

import style_kit as sk  # noqa: E402

# Headless sandbox fallback: Metal GPU is unavailable to EEVEE in sandboxed runs,
# so switch preview renders to Cycles CPU while keeping style_kit.py unmodified.
_orig_setup_preview_rig = sk._setup_preview_rig


def _cycles_cpu_setup_preview_rig(assets, size: int):
    center, radius, dist, created = _orig_setup_preview_rig(assets, size)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    return center, radius, dist, created


sk._setup_preview_rig = _cycles_cpu_setup_preview_rig

ASSET_ID = "interior_wall_doorway"
MAX_TRIS = 1200

WALL_LENGTH_X = 1.667
WALL_THICKNESS_Y = 0.22
THRESHOLD_Y = 0.28
WING_HEIGHT_Z = 0.62
OPENING_HALF_WIDTH_X = 0.335  # 0.67 m clear central opening for DoorMarker3D
THRESHOLD_TOP_Z = 0.046

BLEND_PATH = os.path.join(REPO_ROOT, "tools", "blender-interior-walls", "blend", f"{ASSET_ID}.blend")
AO_PATH = os.path.join(REPO_ROOT, "tools", "blender-interior-walls", "previews", "ao", f"{ASSET_ID}_ao.png")
PREVIEW_34_PATH = os.path.join(REPO_ROOT, "tools", "blender-interior-walls", "previews", f"{ASSET_ID}_34.png")
PREVIEW_ISO_PATH = os.path.join(REPO_ROOT, "tools", "blender-interior-walls", "previews", f"{ASSET_ID}_iso.png")
GLB_PATH = os.path.join(REPO_ROOT, "apps", "web", "public", "models", "interior-walls", f"{ASSET_ID}.glb")


def add_box(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    bevel: float = 0.0,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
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


def add_ring(
    name: str,
    loc: tuple[float, float, float],
    major_r: float,
    minor_r: float,
    mat: bpy.types.Material,
    major_seg: int = 8,
    minor_seg: int = 4,
    rot_x: float = math.pi * 0.5,
) -> bpy.types.Object:
    """Create a low-poly iron ring (torus) aligned in the XZ plane by default."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()

    ring_verts: list[list[bmesh.types.BMVert]] = []
    for i in range(major_seg):
        theta = 2.0 * math.pi * i / major_seg
        ct, st = math.cos(theta), math.sin(theta)
        loop: list[bmesh.types.BMVert] = []
        for j in range(minor_seg):
            phi = 2.0 * math.pi * j / minor_seg
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            x = r * ct
            y = r * st
            z = minor_r * sp
            loop.append(bm.verts.new((x, y, z)))
        ring_verts.append(loop)

    for i in range(major_seg):
        ni = (i + 1) % major_seg
        for j in range(minor_seg):
            nj = (j + 1) % minor_seg
            bm.faces.new((
                ring_verts[i][j],
                ring_verts[ni][j],
                ring_verts[ni][nj],
                ring_verts[i][nj],
            ))

    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0.0, 0.0, 0.0), matrix=Matrix.Rotation(rot_x, 3, "X"))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.data.materials.append(mat)
    return obj


def build_interior_wall_doorway(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    parts: list[bpy.types.Object] = []

    half_len = WALL_LENGTH_X * 0.5  # 0.8335 m
    wing_x_inner = OPENING_HALF_WIDTH_X
    wing_x_outer = half_len
    wing_w = wing_x_outer - wing_x_inner
    wing_cx = (wing_x_inner + wing_x_outer) * 0.5

    # ------------------------------------------------------------------
    # 1. BASE PLINTHS & CENTRAL STONE THRESHOLD STEP (Z=0..0.046, Y=0.28)
    # ------------------------------------------------------------------
    # Full-length low stone plinth under side wings (exact X = 1.667 m)
    parts.append(
        add_box(
            "Plinth_Full",
            (WALL_LENGTH_X, 0.25, 0.036),
            (0.0, 0.0, 0.018),
            mats["stone_dark"],
        )
    )
    # Raised stone threshold step across the central opening (Z = 0.046 m, Y = 0.28 m)
    parts.append(
        add_box(
            "Threshold_Step_Center",
            (OPENING_HALF_WIDTH_X * 2.0 + 0.02, THRESHOLD_Y, THRESHOLD_TOP_Z),
            (0.0, 0.0, THRESHOLD_TOP_Z * 0.5),
            mats["stone_mid"],
        )
    )
    # Subtle side flagstone blocks on threshold edges for masonry rhythm
    for side, sign in (("L", -1.0), ("R", 1.0)):
        parts.append(
            add_box(
                f"Threshold_Flag_{side}",
                (0.22, 0.27, 0.042),
                (sign * 0.21, 0.0, 0.021),
                mats["stone_dark"],
            )
        )

    # ------------------------------------------------------------------
    # 2. TWO SIDE WINGS (Stone Masonry Z=0.62m + Timber Framing + Iron Rings)
    #    Central bay (|x| < 0.335, z > 0.046) stays completely open for DoorMarker3D.
    # ------------------------------------------------------------------
    for side, sign in (("L", -1.0), ("R", 1.0)):
        # Main stone masonry core (3 courses for subtle stone color variation & stepping)
        course_specs = [
            (0.036, 0.184, 0.215, "stone_dark"),
            (0.22, 0.19, 0.205, "stone_mid"),
            (0.41, 0.15, 0.215, "stone_dark"),
        ]
        for ci, (z0, ch, dy, mkey) in enumerate(course_specs):
            parts.append(
                add_box(
                    f"Wing_{side}_Course_{ci}",
                    (wing_w, dy, ch),
                    (sign * wing_cx, 0.0, z0 + ch * 0.5),
                    mats[mkey],
                )
            )

        # Cutaway top coping stones (reaching exact Z = 0.62 m)
        coping_specs = [
            (wing_x_inner + 0.11, 0.21, 0.22, 0.06, "stone_mid"),
            (wing_x_inner + 0.36, 0.26, 0.215, 0.06, "stone_dark"),
        ]
        for ki, (cx, cw, dy, ch, mkey) in enumerate(coping_specs):
            parts.append(
                add_box(
                    f"Wing_{side}_Coping_{ki}",
                    (cw, dy, ch),
                    (sign * cx, 0.0, WING_HEIGHT_Z - ch * 0.5),
                    mats[mkey],
                )
            )

        # End quoin stones at outer edge (X = ±0.8335) for crisp modular junction
        for qi, (z0, qh, mkey) in enumerate(((0.08, 0.16, "stone_mid"), (0.32, 0.18, "stone_dark"))):
            parts.append(
                add_box(
                    f"Wing_{side}_Quoin_{qi}",
                    (0.11, 0.22, qh),
                    (sign * (wing_x_outer - 0.055), 0.0, z0 + qh * 0.5),
                    mats[mkey],
                )
            )

        # Dark oak timber framing (through-depth so it shows identically on both -Y and +Y faces)
        timber_y = 0.242
        parts.append(
            add_box(
                f"Timber_{side}_RailTop",
                (wing_w - 0.01, timber_y, 0.05),
                (sign * wing_cx, 0.0, 0.51),
                mats["wood_dark"],
            )
        )
        parts.append(
            add_box(
                f"Timber_{side}_RailBot",
                (wing_w - 0.01, timber_y, 0.05),
                (sign * wing_cx, 0.0, 0.15),
                mats["wood_dark"],
            )
        )
        # Inner vertical post (bordering the open doorway bay) & mid vertical post
        post_inner_x = wing_x_inner + 0.035
        post_mid_x = wing_x_inner + 0.255
        parts.append(
            add_box(
                f"Timber_{side}_PostInner",
                (0.052, timber_y + 0.008, 0.57),
                (sign * post_inner_x, 0.0, 0.04 + 0.285),
                mats["wood_dark"],
            )
        )
        parts.append(
            add_box(
                f"Timber_{side}_PostMid",
                (0.052, timber_y + 0.008, 0.56),
                (sign * post_mid_x, 0.0, 0.04 + 0.28),
                mats["wood_dark"],
            )
        )
        # Diagonal timber brace in outer bay
        brace_x0, brace_z0 = sign * (post_mid_x + 0.02), 0.17
        brace_x1, brace_z1 = sign * (wing_x_outer - 0.03), 0.49
        bx_mid = (brace_x0 + brace_x1) * 0.5
        bz_mid = (brace_z0 + brace_z1) * 0.5
        dx = brace_x1 - brace_x0
        dz = brace_z1 - brace_z0
        brace_len = math.hypot(dx, dz)
        brace_angle_y = -math.atan2(dz, dx)
        parts.append(
            add_box(
                f"Timber_{side}_BraceDiag",
                (brace_len, 0.236, 0.042),
                (bx_mid, 0.0, bz_mid),
                mats["wood_dark"],
                rot=(0.0, brace_angle_y, 0.0),
            )
        )

        # Iron mooring/torch rings on stone bay between inner and mid timber posts (both faces)
        ring_x = sign * ((post_inner_x + post_mid_x) * 0.5)
        ring_z = 0.34
        parts.append(
            add_box(
                f"IronPlate_{side}",
                (0.058, 0.246, 0.072),
                (ring_x, 0.0, ring_z + 0.012),
                mats["iron_dark"],
            )
        )
        for face_name, fsign in (("F", -1.0), ("B", 1.0)):
            parts.append(
                add_ring(
                    f"IronRing_{side}_{face_name}",
                    (ring_x, fsign * 0.132, ring_z - 0.014),
                    major_r=0.030,
                    minor_r=0.007,
                    mat=mats["iron_dark"],
                    major_seg=8,
                    minor_seg=4,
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
    asset = build_interior_wall_doorway(mats)

    # Mandatory Blender pipeline from Shared Contract
    sk.polish_mesh_normals(asset, merge_dist=0.0005, auto_smooth_angle_deg=30.0)
    uv0, uv1 = sk.generate_consistent_uvs(asset, texel_scale=1.0, ao_uv_name="UVMap_AO", ao_margin=0.018)
    sk.bake_and_attach_ao(
        asset,
        ao_output_png=AO_PATH,
        resolution=1024,
        samples=24,
        distance=0.85,
        gamma=1.40,
        ao_uv_name="UVMap_AO",
        ao_strength=0.85,
    )

    # Contract & regression validations
    tris = sk.triangle_count(asset)
    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    min_z = min(v.z for v in bbox)
    dims = get_dims(asset)
    mat_names = sorted({slot.material.name for slot in asset.material_slots if slot.material})

    # Verify the central doorway opening is completely free above the threshold step
    obstructing_verts = [
        v.co for v in asset.data.vertices
        if abs(v.co.x) < (OPENING_HALF_WIDTH_X - 0.01) and v.co.z > (THRESHOLD_TOP_Z + 0.01)
    ]

    print(f"[{ASSET_ID}] tris={tris} (budget<={MAX_TRIS}) dims_xyz={dims} min_z={min_z:.6f}")
    print(f"[{ASSET_ID}] uvs=({uv0}, {uv1}) materials={mat_names} obstructing_verts={len(obstructing_verts)}")

    assert tris <= MAX_TRIS, f"{ASSET_ID} exceeded triangle budget: {tris} > {MAX_TRIS}"
    assert abs(min_z) < 1e-4, f"{ASSET_ID} not grounded at Z=0: min_z={min_z}"
    assert all(m.startswith(("Mat_Outskirts_", "Mat_Shared_")) for m in mat_names), f"Invalid material names: {mat_names}"
    assert abs(dims[0] - WALL_LENGTH_X) < 0.01, f"Unexpected X length: {dims[0]}"
    assert dims[1] <= THRESHOLD_Y + 0.01, f"Unexpected Y thickness: {dims[1]}"
    assert abs(dims[2] - WING_HEIGHT_Z) < 0.015, f"Unexpected Z height: {dims[2]}"
    assert len(obstructing_verts) == 0, f"Central opening must be clear of static door/arch geometry, found {len(obstructing_verts)} verts"

    sk.save_blend(BLEND_PATH)
    sk.export_glb(asset, GLB_PATH)
    sk.render_preview(asset, PREVIEW_34_PATH, size=512)
    sk.render_preview_iso(asset, PREVIEW_ISO_PATH, size=512)

    glb_size = os.path.getsize(GLB_PATH)
    print(f"[{ASSET_ID}] GLB exported: {GLB_PATH} ({glb_size} bytes)")
    assert glb_size > 10_000, f"GLB unexpectedly small: {glb_size} bytes"


if __name__ == "__main__":
    main()
