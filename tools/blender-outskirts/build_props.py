"""Procedural Blender 5.3 headless builder for Zombicide outskirts props.

Assets generated (exact contract names):
  - outskirts_tree_dead_a.glb   (~1.9 x 1.9 x 3.2)
  - outskirts_tree_dead_b.glb   (~2.1 x 1.8 x 2.3)
  - outskirts_torch.glb         (~0.40 x 0.40 x 1.45)
  - outskirts_brazier.glb       (~0.75 x 0.75 x 1.05)
  - outskirts_grave_fence.glb   (~2.1 x 0.85 x 1.15)

Usage:
  /Applications/Blender.app/Contents/MacOS/Blender --background \
    --python tools/blender-outskirts/build_props.py -- --iter <k>
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
from typing import Sequence

import bpy
import bmesh
from mathutils import Matrix, Vector

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_REPO_ROOT = os.path.abspath(os.path.join(_THIS_DIR, "..", ".."))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import style_kit
from style_kit import (
    OUTSKIRTS_MAX_TRIS,
    apply_bevel,
    bake_and_attach_ao,
    build_shared_materials,
    export_glb,
    finalize_and_ground,
    generate_consistent_uvs,
    polish_mesh_normals,
    render_and_compare,
    reset_scene,
    save_blend,
    triangle_count,
)

# Headless sandbox fallback: Metal GPU is unavailable in sandboxed subprocesses,
# so switch the preview rig engine from EEVEE to Cycles CPU while preserving
# style_kit's exact lights, world, ground plane, and dual camera angles.
_orig_setup_preview_rig = style_kit._setup_preview_rig


def _cycles_safe_setup_preview_rig(asset: bpy.types.Object, size: int):
    center, dist, created = _orig_setup_preview_rig(asset, size)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    return center, dist, created


style_kit._setup_preview_rig = _cycles_safe_setup_preview_rig

REF_CROP = os.path.join(_REPO_ROOT, "references", "outskirts", "crop_props_trees.png")
PREVIEW_DIR = os.path.join(_THIS_DIR, "previews")
BLEND_DIR = os.path.join(_THIS_DIR, "blend")
GLB_DIR = os.path.join(_REPO_ROOT, "apps", "web", "public", "models", "outskirts")


def assign_material(obj: bpy.types.Object, mat: bpy.types.Material) -> None:
    if len(obj.data.materials) == 0:
        obj.data.materials.append(mat)
    else:
        obj.data.materials[0] = mat


def make_box(
    name: str,
    size: tuple[float, float, float],
    location: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    mat: bpy.types.Material | None = None,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat is not None:
        assign_material(obj, mat)
    return obj


def make_cylinder(
    name: str,
    radius1: float,
    radius2: float,
    depth: float,
    vertices: int = 8,
    location: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    mat: bpy.types.Material | None = None,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    if mat is not None:
        assign_material(obj, mat)
    return obj


def make_organic_tube(
    name: str,
    points: Sequence[tuple[float, float, float]],
    radii: Sequence[float],
    sides: int = 6,
    twist_rad: float = 0.0,
    cap_start: bool = True,
    cap_end: bool = True,
    mat: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Build a continuous curved, tapered, optionally twisted tube using bmesh."""
    assert len(points) == len(radii) and len(points) >= 2
    vecs = [Vector(p) for p in points]
    bm = bmesh.new()
    rings: list[list[bmesh.types.BMVert]] = []

    prev_up = Vector((0.0, 0.0, 1.0))
    for i, (pt, rad) in enumerate(zip(vecs, radii)):
        if i == 0:
            tangent = (vecs[1] - vecs[0]).normalized()
        elif i == len(vecs) - 1:
            tangent = (vecs[-1] - vecs[-2]).normalized()
        else:
            tangent = ((vecs[i + 1] - vecs[i]).normalized() + (vecs[i] - vecs[i - 1]).normalized())
            if tangent.length < 1e-5:
                tangent = (vecs[i + 1] - vecs[i - 1]).normalized()
            else:
                tangent.normalize()

        ref = prev_up
        if abs(tangent.dot(ref)) > 0.92:
            ref = Vector((1.0, 0.0, 0.0))
        binorm = tangent.cross(ref).normalized()
        norm = binorm.cross(tangent).normalized()
        prev_up = norm

        t_frac = i / max(1, len(vecs) - 1)
        ring: list[bmesh.types.BMVert] = []
        for s in range(sides):
            ang = (2.0 * math.pi * s / sides) + twist_rad * t_frac
            # Slight organic bark irregularity
            wobble = 1.0 + 0.08 * math.sin(ang * 2.0 + i * 1.3)
            r = max(0.006, rad * wobble)
            offset = (norm * math.cos(ang) + binorm * math.sin(ang)) * r
            ring.append(bm.verts.new(pt + offset))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(sides):
            sn = (s + 1) % sides
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap_start:
        bm.faces.new(list(reversed(rings[0])))
    if cap_end:
        if radii[-1] <= 0.022:
            tip = bm.verts.new(vecs[-1] + (vecs[-1] - vecs[-2]).normalized() * (radii[-1] * 1.4))
            for s in range(sides):
                sn = (s + 1) % sides
                bm.faces.new((rings[-1][s], rings[-1][sn], tip))
        else:
            bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat is not None:
        assign_material(obj, mat)
    return obj


def make_rock_cluster(
    name: str,
    location: tuple[float, float, float],
    scale: tuple[float, float, float],
    rotation: tuple[float, float, float],
    mat: bpy.types.Material,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    for idx, v in enumerate(obj.data.vertices):
        f = 0.85 + 0.28 * math.sin(idx * 2.1 + v.co.x * 3.0)
        v.co.x *= scale[0] * f
        v.co.y *= scale[1] * f
        v.co.z *= scale[2] * (0.55 if v.co.z < 0 else 1.0) * f
    obj.data.update()
    assign_material(obj, mat)
    return obj


def build_tree_dead_a(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Iteration 3: tall gnarled dead tree with roots + 3 levels of tapering branches (~1.9 x 1.9 x 3.2)."""
    parts: list[bpy.types.Object] = []
    bark = mats["bark_dead"]

    # Twisted S-curve main trunk
    trunk_pts = [
        (0.00, 0.00, 0.00),
        (0.06, -0.05, 0.48),
        (0.14, 0.04, 1.02),
        (0.04, 0.12, 1.56),
        (-0.08, 0.08, 2.08),
        (-0.14, 0.15, 2.58),
        (-0.06, 0.22, 3.12),
    ]
    trunk_rad = [0.24, 0.19, 0.155, 0.125, 0.095, 0.055, 0.018]
    parts.append(make_organic_tube("Trunk", trunk_pts, trunk_rad, sides=6, twist_rad=1.2, mat=bark))

    # 5 flared organic roots emerging seamlessly from lower trunk into Z=0
    root_specs = [
        [(0.05, 0.02, 0.42), (0.24, 0.12, 0.20), (0.48, 0.22, 0.05), (0.64, 0.30, 0.01)],
        [(-0.04, 0.05, 0.40), (-0.22, 0.22, 0.18), (-0.44, 0.40, 0.04), (-0.58, 0.50, 0.01)],
        [(-0.05, -0.04, 0.38), (-0.26, -0.16, 0.16), (-0.48, -0.28, 0.04), (-0.62, -0.34, 0.01)],
        [(0.04, -0.06, 0.42), (0.16, -0.28, 0.18), (0.30, -0.50, 0.04), (0.38, -0.64, 0.01)],
        [(0.08, -0.02, 0.34), (0.32, -0.14, 0.14), (0.52, -0.22, 0.03)],
    ]
    for i, pts in enumerate(root_specs):
        rads = [0.105, 0.072, 0.040, 0.016][: len(pts)]
        parts.append(make_organic_tube(f"Root_{i}", pts, rads, sides=4, mat=bark))

    # Level 1: 4 gnarled primary limbs
    primary_limbs = [
        ([(0.05, 0.10, 1.50), (0.32, 0.26, 1.92), (0.64, 0.42, 2.38), (0.90, 0.50, 2.78)], [0.092, 0.064, 0.038, 0.014]),
        ([(-0.04, 0.09, 1.82), (-0.36, 0.28, 2.22), (-0.68, 0.38, 2.66), (-0.90, 0.30, 3.04)], [0.084, 0.056, 0.034, 0.013]),
        ([(0.06, 0.08, 1.40), (0.16, -0.26, 1.78), (0.24, -0.58, 2.22), (0.20, -0.88, 2.66)], [0.086, 0.058, 0.034, 0.013]),
        ([(-0.06, 0.06, 1.98), (-0.34, -0.24, 2.38), (-0.64, -0.50, 2.78)], [0.068, 0.040, 0.014]),
    ]
    for i, (pts, rads) in enumerate(primary_limbs):
        parts.append(make_organic_tube(f"Limb1_{i}", pts, rads, sides=5, twist_rad=0.5, mat=bark))

    # Level 2: 9 secondary crooked forks
    secondary_limbs = [
        ([(0.32, 0.26, 1.92), (0.58, 0.12, 2.26), (0.86, -0.02, 2.52)], [0.046, 0.026, 0.011]),
        ([(0.64, 0.42, 2.38), (0.54, 0.72, 2.72), (0.48, 0.90, 2.98)], [0.036, 0.020, 0.010]),
        ([(-0.36, 0.28, 2.22), (-0.28, 0.60, 2.58), (-0.18, 0.84, 2.94)], [0.042, 0.024, 0.010]),
        ([(-0.68, 0.38, 2.66), (-0.88, 0.62, 2.90)], [0.030, 0.010]),
        ([(0.16, -0.26, 1.78), (0.48, -0.42, 2.08), (0.74, -0.58, 2.34)], [0.044, 0.024, 0.010]),
        ([(0.24, -0.58, 2.22), (-0.06, -0.78, 2.54), (-0.24, -0.92, 2.78)], [0.034, 0.018, 0.010]),
        ([(-0.34, -0.24, 2.38), (-0.62, -0.14, 2.68), (-0.84, -0.08, 2.90)], [0.034, 0.018, 0.010]),
        ([(-0.14, 0.15, 2.58), (0.14, 0.26, 2.92), (0.30, 0.34, 3.16)], [0.036, 0.020, 0.010]),
        ([(-0.14, 0.15, 2.58), (-0.34, 0.04, 2.90), (-0.48, -0.04, 3.14)], [0.032, 0.018, 0.010]),
    ]
    for i, (pts, rads) in enumerate(secondary_limbs):
        parts.append(make_organic_tube(f"Limb2_{i}", pts, rads, sides=4, mat=bark))

    # Level 3: 8 gnarled twigs calibrated for crisp isometric silhouette readability
    twigs = [
        ([(0.58, 0.12, 2.26), (0.78, 0.26, 2.50)], [0.026, 0.012]),
        ([(0.64, 0.42, 2.38), (0.90, 0.32, 2.60)], [0.026, 0.012]),
        ([(-0.28, 0.60, 2.58), (-0.52, 0.76, 2.84)], [0.025, 0.012]),
        ([(0.48, -0.42, 2.08), (0.60, -0.24, 2.38)], [0.025, 0.012]),
        ([(-0.06, -0.78, 2.54), (0.10, -0.95, 2.80)], [0.023, 0.012]),
        ([(-0.62, -0.14, 2.68), (-0.74, -0.36, 2.94)], [0.023, 0.012]),
        ([(0.14, 0.26, 2.92), (0.04, 0.50, 3.18)], [0.023, 0.012]),
        ([(-0.34, 0.04, 2.90), (-0.28, -0.20, 3.14)], [0.022, 0.012]),
    ]
    for i, (pts, rads) in enumerate(twigs):
        parts.append(make_organic_tube(f"Twig_{i}", pts, rads, sides=4, mat=bark))

    # Mossy stones & charred stub grounding the roots
    parts.append(make_rock_cluster("RootMossStone_A", (0.34, -0.18, 0.08), (0.20, 0.16, 0.11), (0.05, 0.10, 0.4), mats["stone_moss"]))
    parts.append(make_rock_cluster("RootMossStone_B", (-0.30, 0.24, 0.07), (0.17, 0.14, 0.09), (-0.08, 0.06, 1.3), mats["stone_moss"]))
    parts.append(make_organic_tube("CharredStub", [(0.14, 0.10, 0.55), (0.30, 0.22, 0.72)], [0.048, 0.022], sides=4, mat=mats["wood_charred"]))

    return finalize_and_ground(parts, "outskirts_tree_dead_a")


def build_tree_dead_b(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Iteration 3: leaning gnarled low dead tree with exposed roots & asymmetric 3-level branches (~2.1 x 1.8 x 2.3)."""
    parts: list[bpy.types.Object] = []
    bark = mats["bark_dead"]

    # Strongly leaning, bent trunk
    trunk_pts = [
        (-0.28, -0.10, 0.00),
        (-0.10, -0.04, 0.40),
        (0.16, 0.06, 0.84),
        (0.42, 0.14, 1.28),
        (0.66, 0.24, 1.72),
        (0.84, 0.34, 2.12),
    ]
    trunk_rad = [0.22, 0.175, 0.138, 0.105, 0.064, 0.020]
    parts.append(make_organic_tube("Trunk", trunk_pts, trunk_rad, sides=6, twist_rad=1.0, mat=bark))

    # Exposed gnarled roots anchoring the lean
    root_specs = [
        [(-0.24, -0.08, 0.36), (-0.54, -0.18, 0.22), (-0.82, -0.32, 0.06), (-1.02, -0.40, 0.01)],
        [(-0.22, -0.04, 0.34), (-0.44, 0.22, 0.18), (-0.66, 0.44, 0.05), (-0.80, 0.56, 0.01)],
        [(-0.18, -0.12, 0.32), (-0.08, -0.44, 0.16), (0.06, -0.70, 0.03)],
        [(-0.10, -0.04, 0.34), (0.24, 0.18, 0.14), (0.52, 0.30, 0.03)],
    ]
    for i, pts in enumerate(root_specs):
        rads = [0.098, 0.064, 0.036, 0.015][: len(pts)]
        parts.append(make_organic_tube(f"Root_{i}", pts, rads, sides=4, mat=bark))

    # Level 1: asymmetric crooked primary branches (calibrated to ~2.1 x 1.8 x 2.3)
    primary_limbs = [
        ([(0.18, 0.06, 0.88), (-0.12, 0.36, 1.24), (-0.44, 0.66, 1.62), (-0.68, 0.88, 1.98)], [0.082, 0.056, 0.034, 0.013]),
        ([(0.38, 0.12, 1.22), (0.56, -0.26, 1.54), (0.76, -0.64, 1.88), (0.92, -0.90, 2.16)], [0.078, 0.052, 0.032, 0.013]),
        ([(0.52, 0.18, 1.48), (0.84, 0.52, 1.80), (1.06, 0.80, 2.08)], [0.062, 0.038, 0.013]),
        ([(0.28, 0.10, 1.06), (0.04, -0.28, 1.42), (-0.22, -0.62, 1.78)], [0.058, 0.034, 0.013]),
    ]
    for i, (pts, rads) in enumerate(primary_limbs):
        parts.append(make_organic_tube(f"Limb1_{i}", pts, rads, sides=5, twist_rad=0.4, mat=bark))

    # Level 2: secondary forks
    secondary_limbs = [
        ([(-0.12, 0.30, 1.24), (-0.42, 0.16, 1.56), (-0.66, 0.04, 1.82)], [0.040, 0.022, 0.010]),
        ([(-0.44, 0.52, 1.62), (-0.30, 0.80, 1.92)], [0.028, 0.010]),
        ([(0.56, -0.22, 1.54), (0.86, -0.18, 1.84), (1.06, -0.14, 2.06)], [0.038, 0.022, 0.010]),
        ([(0.76, -0.56, 1.88), (0.58, -0.82, 2.12)], [0.026, 0.010]),
        ([(0.66, 0.24, 1.72), (0.50, 0.48, 2.02), (0.40, 0.64, 2.24)], [0.034, 0.020, 0.010]),
        ([(0.84, 0.48, 1.80), (1.04, 0.34, 2.04)], [0.028, 0.010]),
        ([(0.04, -0.28, 1.42), (-0.28, -0.34, 1.70)], [0.028, 0.010]),
    ]
    for i, (pts, rads) in enumerate(secondary_limbs):
        parts.append(make_organic_tube(f"Limb2_{i}", pts, rads, sides=4, mat=bark))

    # Level 3: gnarled twigs calibrated for crisp isometric silhouette readability
    twigs = [
        ([(-0.42, 0.16, 1.56), (-0.56, 0.38, 1.82)], [0.024, 0.012]),
        ([(0.86, -0.18, 1.84), (0.96, -0.40, 2.08)], [0.024, 0.012]),
        ([(0.50, 0.48, 2.02), (0.72, 0.62, 2.24)], [0.023, 0.012]),
        ([(0.66, 0.24, 1.72), (0.96, 0.14, 2.00)], [0.025, 0.012]),
        ([(-0.22, -0.58, 1.78), (-0.10, -0.80, 2.00)], [0.022, 0.012]),
        ([(0.16, 0.06, 0.84), (0.42, 0.28, 1.08)], [0.028, 0.012]),
    ]
    for i, (pts, rads) in enumerate(twigs):
        parts.append(make_organic_tube(f"Twig_{i}", pts, rads, sides=4, mat=bark))

    # Organic mossy stones & dark slate rock anchoring exposed roots
    parts.append(make_rock_cluster("BaseStone_A", (-0.48, 0.12, 0.13), (0.28, 0.22, 0.16), (0.1, -0.15, 0.5), mats["stone_moss"]))
    parts.append(make_rock_cluster("BaseStone_B", (-0.28, -0.34, 0.09), (0.21, 0.16, 0.11), (-0.08, 0.12, 1.7), mats["stone_moss"]))
    parts.append(make_rock_cluster("BaseStone_C", (0.12, 0.18, 0.07), (0.18, 0.14, 0.09), (0.04, -0.10, 2.4), mats["stone_dark"]))
    return finalize_and_ground(parts, "outskirts_tree_dead_b")


def make_iron_ring(
    name: str,
    radius: float,
    thickness: float,
    height: float,
    z: float,
    sides: int = 10,
    mat: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Create a hollow forged iron ring (low-poly rectangular cross-section)."""
    bm = bmesh.new()
    r_in = max(0.005, radius - thickness * 0.5)
    r_out = radius + thickness * 0.5
    z0 = z - height * 0.5
    z1 = z + height * 0.5

    rings = []
    for r, zv in ((r_in, z0), (r_out, z0), (r_out, z1), (r_in, z1)):
        ring = []
        for s in range(sides):
            ang = 2.0 * math.pi * s / sides
            ring.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, zv)))
        rings.append(ring)

    for s in range(sides):
        sn = (s + 1) % sides
        for k in range(4):
            kn = (k + 1) % 4
            bm.faces.new((rings[k][s], rings[k][sn], rings[kn][sn], rings[kn][s]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat is not None:
        assign_material(obj, mat)
    return obj


def build_torch(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Iteration 4: medieval standing torch with beveled stone pedestal, forged rings, open iron basket & layered ember flame (~0.40 x 0.40 x 1.45)."""
    parts: list[bpy.types.Object] = []
    stone_d = mats["stone_dark"]
    stone_m = mats["stone_mid"]
    iron = mats["iron_dark"]
    charred = mats["wood_charred"]
    ember = mats["ember"]

    # Stepped beveled stone pedestal
    base_plinth = make_box("PedestalBase", (0.39, 0.39, 0.14), location=(0.0, 0.0, 0.07), mat=stone_d)
    apply_bevel(base_plinth, width=0.022, segments=1)
    parts.append(base_plinth)

    mid_plinth = make_box("PedestalMid", (0.28, 0.28, 0.12), location=(0.0, 0.0, 0.19), mat=stone_m)
    apply_bevel(mid_plinth, width=0.018, segments=1)
    parts.append(mid_plinth)

    # Mossy stone accents tucked neatly within the ~0.40 pedestal footprint
    parts.append(make_rock_cluster("PedestalMoss_A", (0.14, -0.13, 0.05), (0.068, 0.060, 0.052), (0.1, -0.1, 0.6), mats["stone_moss"]))
    parts.append(make_rock_cluster("PedestalMoss_B", (-0.13, 0.14, 0.045), (0.062, 0.056, 0.046), (-0.1, 0.1, 1.9), mats["stone_moss"]))

    # Forged iron collar at base of shaft
    collar = make_cylinder("BaseCollar", 0.095, 0.068, 0.09, vertices=8, location=(0.0, 0.0, 0.29), mat=iron)
    parts.append(collar)

    # Tapered stone/wood-iron shaft (matching the solid standing torch in crop_props_trees.png)
    shaft = make_cylinder("Shaft", 0.056, 0.044, 0.86, vertices=8, location=(0.0, 0.0, 0.74), mat=mats["wood_dark"])
    parts.append(shaft)

    # 3 forged iron bands along the shaft
    for idx, (bz, br) in enumerate(((0.46, 0.058), (0.76, 0.053), (1.06, 0.049))):
        parts.append(make_iron_ring(f"ShaftBand_{idx}", radius=br, thickness=0.016, height=0.036, z=bz, sides=8, mat=iron))

    # Iron cup base under fire basket
    cup_base = make_cylinder("CupBase", 0.048, 0.105, 0.07, vertices=8, location=(0.0, 0.0, 1.15), mat=iron)
    parts.append(cup_base)

    # Open forged iron basket: lower ring, upper flared rim, 6 curved cage bars
    parts.append(make_iron_ring("BasketRimBot", radius=0.102, thickness=0.018, height=0.024, z=1.18, sides=8, mat=iron))
    parts.append(make_iron_ring("BasketRimTop", radius=0.165, thickness=0.020, height=0.028, z=1.34, sides=8, mat=iron))

    for i in range(6):
        ang = i * (2.0 * math.pi / 6.0)
        ca, sa = math.cos(ang), math.sin(ang)
        pts = [
            (ca * 0.052, sa * 0.052, 1.07),
            (ca * 0.106, sa * 0.106, 1.18),
            (ca * 0.155, sa * 0.155, 1.28),
            (ca * 0.172, sa * 0.172, 1.37),
        ]
        rads = [0.012, 0.013, 0.012, 0.009]
        parts.append(make_organic_tube(f"BasketBar_{i}", pts, rads, sides=4, mat=iron))

    # Charred fuel bed + charred wood chunks contrasting against bright ember core
    coal_bed = make_rock_cluster("FuelBed", (0.0, 0.0, 1.24), (0.120, 0.120, 0.075), (0.0, 0.0, 0.3), charred)
    coal_a = make_rock_cluster("FuelChunkA", (0.075, -0.055, 1.29), (0.052, 0.042, 0.040), (0.2, 0.1, 0.8), charred)
    coal_b = make_rock_cluster("FuelChunkB", (-0.070, 0.060, 1.29), (0.048, 0.044, 0.038), (-0.1, -0.2, 1.5), charred)
    parts.extend([coal_bed, coal_a, coal_b])

    # Sculpted layered ember / flame core protruding cleanly above the basket rim
    flame_main = make_organic_tube(
        "EmberFlameMain",
        [(0.0, 0.0, 1.25), (0.012, -0.008, 1.33), (-0.008, 0.010, 1.40), (0.004, 0.0, 1.47)],
        [0.088, 0.072, 0.042, 0.008],
        sides=6,
        twist_rad=0.9,
        mat=ember,
    )
    parts.append(flame_main)

    # Secondary ember tongues for rich fire silhouette
    flame_side_a = make_organic_tube(
        "EmberFlameSideA",
        [(0.042, 0.025, 1.27), (0.058, 0.032, 1.35), (0.036, 0.020, 1.42)],
        [0.038, 0.024, 0.007],
        sides=4,
        mat=ember,
    )
    flame_side_b = make_organic_tube(
        "EmberFlameSideB",
        [(-0.040, -0.028, 1.27), (-0.052, -0.035, 1.34), (-0.030, -0.018, 1.41)],
        [0.035, 0.022, 0.007],
        sides=4,
        mat=ember,
    )
    parts.extend([flame_side_a, flame_side_b])

    return finalize_and_ground(parts, "outskirts_torch")


def build_brazier(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Iteration 5: siege tripod brazier with curved forged legs, open iron basket, dark charcoal & ember core (~0.75 x 0.75 x 1.05)."""
    parts: list[bpy.types.Object] = []
    iron = mats["iron_dark"]
    charred = mats["wood_charred"]
    ember = mats["ember"]

    # 3 curved forged tripod legs with flared feet hugging up into the upper rim
    for i in range(3):
        ang = i * (2.0 * math.pi / 3.0) + math.radians(15.0)
        ca, sa = math.cos(ang), math.sin(ang)
        leg_pts = [
            (ca * 0.37, sa * 0.37, 0.015),
            (ca * 0.30, sa * 0.30, 0.14),
            (ca * 0.21, sa * 0.21, 0.42),
            (ca * 0.20, sa * 0.20, 0.66),
            (ca * 0.31, sa * 0.31, 0.84),
            (ca * 0.37, sa * 0.37, 0.98),
        ]
        leg_rads = [0.026, 0.024, 0.023, 0.022, 0.020, 0.016]
        parts.append(make_organic_tube(f"TripodLeg_{i}", leg_pts, leg_rads, sides=5, mat=iron))

    # Structural forged ring bracing the tripod at mid-height
    parts.append(make_iron_ring("MidBraceRing", radius=0.225, thickness=0.022, height=0.032, z=0.38, sides=9, mat=iron))

    # Lower fire-pan plate (ash pan)
    ash_pan = make_cylinder("AshPan", 0.16, 0.21, 0.06, vertices=9, location=(0.0, 0.0, 0.68), mat=iron)
    parts.append(ash_pan)

    # Open iron containment basket: lower, mid, and wide top rim
    parts.append(make_iron_ring("BowlRimBot", radius=0.215, thickness=0.022, height=0.028, z=0.71, sides=9, mat=iron))
    parts.append(make_iron_ring("BowlRimMid", radius=0.295, thickness=0.020, height=0.026, z=0.84, sides=9, mat=iron))
    parts.append(make_iron_ring("BowlRimTop", radius=0.355, thickness=0.024, height=0.032, z=0.96, sides=9, mat=iron))

    # 8 curved vertical basket cage bars
    for i in range(8):
        ang = i * (2.0 * math.pi / 8.0)
        ca, sa = math.cos(ang), math.sin(ang)
        pts = [
            (ca * 0.21, sa * 0.21, 0.70),
            (ca * 0.295, sa * 0.295, 0.84),
            (ca * 0.358, sa * 0.358, 0.98),
        ]
        parts.append(make_organic_tube(f"CageBar_{i}", pts, [0.012, 0.012, 0.010], sides=4, mat=iron))

    # Irregular dark charcoal layer (wood_charred) around the rim and base of the pit
    charcoal_specs = [
        ((0.00, 0.00, 0.77), (0.24, 0.24, 0.09), (0.0, 0.0, 0.2)),
        ((0.15, 0.09, 0.87), (0.11, 0.08, 0.07), (0.2, -0.3, 0.4)),
        ((-0.16, 0.08, 0.88), (0.10, 0.09, 0.07), (-0.1, 0.2, 1.1)),
        ((0.02, -0.17, 0.87), (0.12, 0.08, 0.07), (0.3, 0.1, 2.0)),
        ((-0.09, -0.13, 0.86), (0.09, 0.08, 0.06), (-0.2, -0.2, 0.8)),
        ((0.12, -0.11, 0.86), (0.09, 0.08, 0.06), (0.1, 0.3, 1.6)),
    ]
    for idx, (loc, scl, rot) in enumerate(charcoal_specs):
        parts.append(make_rock_cluster(f"Charcoal_{idx}", loc, scl, rot, charred))

    # Glowing ember core & lower side glow peeking through the open iron cage
    ember_specs = [
        ((0.00, 0.00, 0.88), (0.18, 0.17, 0.105), (0.0, 0.0, 0.5)),
        ((0.10, 0.06, 0.92), (0.080, 0.070, 0.058), (0.1, 0.2, 0.9)),
        ((-0.09, 0.07, 0.91), (0.075, 0.065, 0.058), (-0.2, 0.1, 1.4)),
        ((0.00, -0.10, 0.91), (0.085, 0.065, 0.058), (0.2, -0.1, 2.2)),
    ]
    for idx, (loc, scl, rot) in enumerate(ember_specs):
        parts.append(make_rock_cluster(f"Ember_{idx}", loc, scl, rot, ember))

    # Layered ember flame tongues for clear warm focal point in isometric view
    flame_tip = make_organic_tube(
        "EmberFlame",
        [(0.0, 0.0, 0.91), (0.016, -0.012, 0.99), (-0.010, 0.010, 1.07)],
        [0.095, 0.056, 0.012],
        sides=5,
        twist_rad=0.7,
        mat=ember,
    )
    flame_sub_a = make_organic_tube(
        "EmberFlameSubA",
        [(0.065, 0.040, 0.91), (0.085, 0.050, 0.99), (0.055, 0.035, 1.04)],
        [0.044, 0.026, 0.009],
        sides=4,
        mat=ember,
    )
    flame_sub_b = make_organic_tube(
        "EmberFlameSubB",
        [(-0.060, -0.045, 0.91), (-0.080, -0.055, 0.98), (-0.050, -0.032, 1.03)],
        [0.042, 0.024, 0.009],
        sides=4,
        mat=ember,
    )
    parts.extend([flame_tip, flame_sub_a, flame_sub_b])

    return finalize_and_ground(parts, "outskirts_brazier")


def make_tombstone_arched(
    name: str,
    width: float,
    thickness: float,
    height: float,
    location: tuple[float, float, float],
    rotation: tuple[float, float, float],
    mat: bpy.types.Material,
    chipped: bool = True,
) -> bpy.types.Object:
    """Create a weathered arched medieval tombstone with an optional chipped corner."""
    hw = width * 0.5
    ht = thickness * 0.5
    arch_z = height * 0.74

    profile = [
        (-hw, 0.0),
        (hw, 0.0),
        (hw * 0.96, arch_z),
        (hw * (0.55 if chipped else 0.72), height * (0.86 if chipped else 0.92)),
        (hw * (0.18 if chipped else 0.0), height * (0.93 if chipped else 1.0)),
        (-hw * 0.52, height * 0.94),
        (-hw * 0.94, arch_z * 1.02),
    ]
    bm = bmesh.new()
    front = [bm.verts.new((x, -ht, z)) for x, z in profile]
    back = [bm.verts.new((x, ht, z)) for x, z in profile]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(profile)
    for i in range(n):
        inext = (i + 1) % n
        bm.faces.new((front[i], back[i], back[inext], front[inext]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = rotation
    assign_material(obj, mat)
    apply_bevel(obj, width=0.015, segments=1)
    return obj


def build_grave_fence(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Iteration 6: crooked iron fence + weathered stone/wood posts + 2 eroded tilted tombstones (~2.1 x 0.85 x 1.15)."""
    parts: list[bpy.types.Object] = []
    stone_d = mats["stone_dark"]
    stone_m = mats["stone_mid"]
    wood_d = mats["wood_dark"]
    iron = mats["iron_dark"]

    # Left weathered stone pillar (calibrated for ~2.1 x 0.85 x 1.15 footprint)
    post_l = make_box("PostLeft", (0.19, 0.19, 0.98), location=(-0.91, 0.02, 0.49), rotation=(0.04, -0.06, 0.06), mat=stone_m)
    apply_bevel(post_l, width=0.020, segments=1)
    cap_l = make_cylinder("CapLeft", 0.13, 0.03, 0.13, vertices=4, location=(-0.94, 0.04, 1.03), rotation=(0.04, -0.06, math.radians(48)), mat=stone_d)
    parts.extend([post_l, cap_l])

    # Right weathered stone pillar (slightly shorter/chipped, leaning right)
    post_r = make_box("PostRight", (0.18, 0.18, 0.92), location=(0.91, -0.02, 0.46), rotation=(-0.05, 0.08, -0.08), mat=stone_d)
    apply_bevel(post_r, width=0.020, segments=1)
    cap_r = make_box("CapRight", (0.21, 0.21, 0.08), location=(0.94, -0.04, 0.94), rotation=(-0.05, 0.08, -0.08), mat=stone_m)
    apply_bevel(cap_r, width=0.014, segments=1)
    parts.extend([post_r, cap_r])

    # Center crooked timber support post (echoing rustic fence in crop_props_trees.png)
    post_c = make_organic_tube(
        "PostCenterWood",
        [(0.02, 0.01, 0.0), (0.04, -0.02, 0.48), (-0.01, 0.02, 1.00)],
        [0.082, 0.070, 0.056],
        sides=6,
        twist_rad=0.4,
        mat=wood_d,
    )
    parts.append(post_c)

    # Crooked sagging iron horizontal rails (split at center post with mismatched heights)
    rail_specs = [
        ("RailTopL", (0.90, 0.034, 0.044), (-0.46, 0.01, 0.78), (0.0, 0.06, 0.02)),
        ("RailBotL", (0.90, 0.034, 0.044), (-0.46, 0.01, 0.24), (0.0, 0.04, 0.02)),
        ("RailTopR", (0.88, 0.034, 0.044), (0.46, -0.01, 0.72), (0.0, -0.08, -0.02)),
        ("RailBotR", (0.88, 0.034, 0.044), (0.46, -0.01, 0.22), (0.0, -0.05, -0.02)),
    ]
    for name, size, loc, rot in rail_specs:
        parts.append(make_box(name, size, location=loc, rotation=rot, mat=iron))

    # 10 crooked / broken wrought-iron pickets with spear tips
    picket_specs = [
        (-0.74, 0.90, 0.03, -0.04, True),
        (-0.59, 0.93, -0.02, 0.05, True),
        (-0.44, 0.54, 0.08, 0.14, False),  # snapped picket
        (-0.29, 0.89, 0.04, -0.06, True),
        (-0.15, 0.87, -0.03, 0.03, True),
        (0.17, 0.88, 0.05, 0.08, True),
        (0.32, 0.86, -0.04, -0.09, True),
        (0.47, 0.46, -0.10, -0.16, False),  # broken low picket
        (0.62, 0.84, 0.06, 0.11, True),
        (0.76, 0.82, -0.03, 0.05, True),
    ]
    for idx, (px, ph, tx, ty, has_tip) in enumerate(picket_specs):
        bar = make_box(
            f"Picket_{idx}",
            (0.030, 0.030, ph),
            location=(px, 0.0, 0.12 + ph * 0.5),
            rotation=(tx, ty, 0.0),
            mat=iron,
        )
        parts.append(bar)
        if has_tip:
            tip_z = 0.12 + ph + 0.045
            tip_x = px + math.sin(ty) * (ph * 0.5)
            tip_y = -math.sin(tx) * (ph * 0.5)
            parts.append(
                make_cylinder(
                    f"Tip_{idx}",
                    0.030,
                    0.004,
                    0.11,
                    vertices=4,
                    location=(tip_x, tip_y, tip_z),
                    rotation=(tx, ty, math.radians(45)),
                    mat=iron,
                )
            )

    # Tombstone A: weathered arched stone tilted in front-left
    grave_a = make_tombstone_arched(
        "TombstoneA",
        width=0.38,
        thickness=0.11,
        height=0.78,
        location=(-0.48, -0.31, 0.0),
        rotation=(0.08, 0.14, 0.18),
        mat=stone_d,
        chipped=True,
    )
    parts.append(grave_a)

    # Tombstone B: tilted medieval stone cross behind-right (elevated slightly for clear iso silhouette)
    cross_v = make_box("CrossVert", (0.14, 0.10, 0.82), location=(0.50, 0.32, 0.39), rotation=(-0.08, -0.14, -0.26), mat=stone_m)
    apply_bevel(cross_v, width=0.015, segments=1)
    cross_h = make_box("CrossArm", (0.42, 0.10, 0.13), location=(0.46, 0.30, 0.60), rotation=(-0.08, -0.14, -0.26), mat=stone_m)
    apply_bevel(cross_h, width=0.015, segments=1)
    parts.extend([cross_v, cross_h])

    # Mossy stone rubble grounding posts and tombstones
    moss = mats["stone_moss"]
    parts.append(make_rock_cluster("FenceMoss_L", (-0.84, -0.13, 0.06), (0.14, 0.11, 0.08), (0.1, -0.1, 0.4), moss))
    parts.append(make_rock_cluster("FenceMoss_R", (0.82, 0.14, 0.06), (0.13, 0.10, 0.08), (-0.1, 0.1, 1.5), moss))
    parts.append(make_rock_cluster("GraveMoss_A", (-0.32, -0.27, 0.05), (0.12, 0.09, 0.07), (0.05, 0.08, 2.2), moss))
    parts.append(make_rock_cluster("GraveMoss_B", (0.37, 0.31, 0.05), (0.12, 0.10, 0.07), (-0.06, -0.09, 0.9), moss))

    return finalize_and_ground(parts, "outskirts_grave_fence")


ASSET_BUILDERS = [
    ("outskirts_tree_dead_a", build_tree_dead_a),
    ("outskirts_tree_dead_b", build_tree_dead_b),
    ("outskirts_torch", build_torch),
    ("outskirts_brazier", build_brazier),
    ("outskirts_grave_fence", build_grave_fence),
]


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Build outskirts props & torches")
    parser.add_argument("--iter", type=int, default=1, help="Iteration number (1..10+)")
    return parser.parse_args(argv)


def main() -> None:
    args = parse_args()
    iteration = args.iter
    summary: dict[str, dict] = {}

    for asset_id, builder in ASSET_BUILDERS:
        reset_scene()
        mats = build_shared_materials()
        asset = builder(mats)

        # Full polish pipeline: weld doubles, 30-deg auto-smooth + weighted normals, metric UV0 + AO UV1, 1024px Cycles AO bake
        polish_mesh_normals(asset, merge_dist=0.0005, auto_smooth_angle_deg=30.0)
        generate_consistent_uvs(asset, texel_scale=1.0, ao_uv_name="UVMap_AO", ao_margin=0.018)
        bake_and_attach_ao(
            asset,
            ao_output_png=os.path.join(PREVIEW_DIR, "ao", f"{asset_id}_ao.png"),
            resolution=1024,
            samples=24,
            distance=1.0,
            gamma=1.45,
            ao_uv_name="UVMap_AO",
            ao_strength=0.85,
        )

        tris = triangle_count(asset)
        max_tris = OUTSKIRTS_MAX_TRIS["prop"]
        assert tris <= max_tris, f"{asset_id} exceeded prop triangle budget: {tris} > {max_tris}"

        dims = tuple(round(d, 3) for d in asset.dimensions)
        bbox_z = [(asset.matrix_world @ Vector(c)).z for c in asset.bound_box]
        min_z = round(min(bbox_z), 4)
        assert abs(min_z) <= 1e-3, f"{asset_id} base not grounded at Z=0: min_z={min_z}"

        blend_path = os.path.join(BLEND_DIR, f"{asset_id}.blend")
        glb_path = os.path.join(GLB_DIR, f"{asset_id}.glb")
        save_blend(blend_path)
        export_glb(asset, glb_path)
        assert os.path.exists(glb_path) and os.path.getsize(glb_path) > 0, f"Missing or empty GLB: {glb_path}"

        metrics = render_and_compare(
            asset,
            asset_id,
            REF_CROP,
            iteration=iteration,
            preview_dir=PREVIEW_DIR,
            size=512,
        )
        assert metrics["iso_vs_ref"]["palette_status"] == "PASS", f"{asset_id} iso palette_status failed"
        assert metrics["r34_vs_ref"]["palette_status"] == "PASS", f"{asset_id} r34 palette_status failed"

        summary[asset_id] = {
            "triangles": tris,
            "max_tris": OUTSKIRTS_MAX_TRIS["prop"],
            "dimensions_xyz": dims,
            "min_z": min_z,
            "iso_palette": metrics["iso_vs_ref"]["palette_status"],
            "iso_luma_delta": metrics["iso_vs_ref"]["luma_delta"],
            "iso_sat_delta": metrics["iso_vs_ref"]["sat_delta"],
            "iso_rgb_dist": metrics["iso_vs_ref"]["rgb_distance"],
            "r34_palette": metrics["r34_vs_ref"]["palette_status"],
            "r34_luma_delta": metrics["r34_vs_ref"]["luma_delta"],
            "r34_rgb_dist": metrics["r34_vs_ref"]["rgb_distance"],
        }

    print("=== ITERATION SUMMARY ===")
    print(json.dumps({"iteration": iteration, "assets": summary}, indent=2))


if __name__ == "__main__":
    main()
