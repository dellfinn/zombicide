"""Procedural Blender 5.x headless builder for Zombicide special objective relics.

Assets generated (Agent 3 exclusive scope):
  - previews/pecas/objetivo-livro-negro.glb  (~0.62 x 0.48 x 0.16m grimoire, <= 1600 tris)
  - previews/pecas/farol-vigilia.glb         (~0.58 dia x 0.68m brazier, <= 1800 tris)

Usage:
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  /Applications/Blender.app/Contents/MacOS/Blender --background \
    --python tools/blender-objectives/build_special_objectives.py [-- --iter 2]
"""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
from typing import Sequence

import bmesh
import bpy
from mathutils import Euler, Vector

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_REPO_ROOT = os.path.abspath(os.path.join(_THIS_DIR, "..", ".."))


def _resolve_shared_path(rel_path: str) -> str:
    """Resolve a shared repo path from this tree, falling back to main worktree if untracked."""
    local_candidate = os.path.join(_REPO_ROOT, rel_path)
    if os.path.exists(local_candidate):
        return local_candidate
    parent_root = os.path.abspath(os.path.join(_REPO_ROOT, "..", ".."))
    parent_candidate = os.path.join(parent_root, rel_path)
    if os.path.exists(parent_candidate):
        return parent_candidate
    raise FileNotFoundError(f"Could not locate shared path '{rel_path}' in {_REPO_ROOT} or {parent_root}")


KIT_DIR = _resolve_shared_path(os.path.join("tools", "blender-kit"))
if KIT_DIR not in sys.path:
    sys.path.insert(0, KIT_DIR)

import style_kit
from style_kit import (
    MAX_TRIS_BY_CATEGORY,
    PALETTE,
    apply_bevel,
    bake_and_attach_ao,
    build_shared_materials,
    export_glb,
    finalize_and_ground,
    generate_consistent_uvs,
    get_or_create_material,
    hex_to_rgba,
    polish_mesh_normals,
    render_and_compare,
    reset_scene,
    save_blend,
    triangle_count,
)

# Headless macOS sandbox fallback: Metal GPU is unavailable in sandboxed subprocesses,
# so switch preview rendering from EEVEE to Cycles CPU with balanced specular fill so
# metallic forged iron bevels read clearly in inspection renders (materials in GLB unchanged).
_orig_setup_preview_rig = style_kit._setup_preview_rig


def _cycles_safe_setup_preview_rig(assets, size: int):
    center, radius, dist, created = _orig_setup_preview_rig(assets, size)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2

    # Soft cool sky fill + warm ground bounce for readable Cycles metal reflections in preview
    if scene.world and scene.world.use_nodes:
        bg = scene.world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs[0].default_value = hex_to_rgba("#1e2530")
            bg.inputs[1].default_value = 1.15

    fill_data = bpy.data.lights.new("_PreviewFillArea", type="AREA")
    fill_data.energy = 18.0
    fill_data.size = 1.6
    fill_data.color = hex_to_rgba("#c8d8ee")[:3]
    fill = bpy.data.objects.new("_PreviewFillArea", fill_data)
    scene.collection.objects.link(fill)
    fill.location = center + Vector((-dist * 0.55, -dist * 0.50, dist * 0.85))
    fill.rotation_euler = (center - fill.location).to_track_quat("-Z", "Y").to_euler()
    created.append(fill)

    warm_data = bpy.data.lights.new("_PreviewWarmArea", type="AREA")
    warm_data.energy = 14.0
    warm_data.size = 1.2
    warm_data.color = hex_to_rgba("#ffb36b")[:3]
    warm = bpy.data.objects.new("_PreviewWarmArea", warm_data)
    scene.collection.objects.link(warm)
    warm.location = center + Vector((dist * 0.65, -dist * 0.30, dist * 0.35))
    warm.rotation_euler = (center - warm.location).to_track_quat("-Z", "Y").to_euler()
    created.append(warm)

    return center, radius, dist, created


style_kit._setup_preview_rig = _cycles_safe_setup_preview_rig

REF_SHEET = _resolve_shared_path(
    os.path.join("references", "objectives", "ref-objectives-black-book-beacon.jpg")
)
PREVIEW_DIR = os.path.join(_THIS_DIR, "previews")
BLEND_DIR = os.path.join(_THIS_DIR, "blend")
GLB_DIR = os.path.join(_REPO_ROOT, "previews", "pecas")


def _find_ffmpeg() -> str:
    for candidate in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", shutil.which("ffmpeg")):
        if candidate and os.path.isfile(candidate):
            return candidate
    raise RuntimeError("ffmpeg not found in PATH or /opt/homebrew/bin/ffmpeg")


def _prepare_ref_crops() -> tuple[str, str]:
    """Crop left (Black Book) and right (Watch Beacon) halves from reference sheet for comparison."""
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    ffmpeg = _find_ffmpeg()
    book_crop = os.path.join(PREVIEW_DIR, "objective_black_book_ref_crop.png")
    beacon_crop = os.path.join(PREVIEW_DIR, "objective_beacon_ref_crop.png")

    subprocess.check_call(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-i",
            REF_SHEET,
            "-vf",
            "crop=iw*0.42:ih*0.74:iw*0.04:ih*0.18,scale=512:512:force_original_aspect_ratio=decrease,"
            "pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#0e1217",
            "-frames:v",
            "1",
            book_crop,
        ]
    )
    subprocess.check_call(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-i",
            REF_SHEET,
            "-vf",
            "crop=iw*0.42:ih*0.74:iw*0.54:ih*0.18,scale=512:512:force_original_aspect_ratio=decrease,"
            "pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#0e1217",
            "-frames:v",
            "1",
            beacon_crop,
        ]
    )
    return book_crop, beacon_crop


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


def make_prism(
    name: str,
    radius1: float,
    radius2: float,
    depth: float,
    vertices: int = 6,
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


def make_extruded_poly(
    name: str,
    pts_2d: Sequence[tuple[float, float]],
    thickness: float,
    z_center: float,
    mat: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Create a beveled-ready flat gothic iron plate from a 2D XY polygon."""
    bm = bmesh.new()
    z0 = z_center - thickness * 0.5
    z1 = z_center + thickness * 0.5
    bot = [bm.verts.new((x, y, z0)) for x, y in pts_2d]
    top = [bm.verts.new((x, y, z1)) for x, y in pts_2d]
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)
    n = len(pts_2d)
    for i in range(n):
        inext = (i + 1) % n
        bm.faces.new((bot[i], bot[inext], top[inext], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat is not None:
        assign_material(obj, mat)
    return obj


def make_tube(
    name: str,
    points: Sequence[tuple[float, float, float]],
    radii: Sequence[float],
    sides: int = 6,
    cap_start: bool = True,
    cap_end: bool = True,
    mat: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Build a clean curved tube along a polyline using bmesh."""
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
            tangent = (vecs[i + 1] - vecs[i]).normalized() + (vecs[i] - vecs[i - 1]).normalized()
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

        ring: list[bmesh.types.BMVert] = []
        for s in range(sides):
            ang = 2.0 * math.pi * s / sides
            offset = (norm * math.cos(ang) + binorm * math.sin(ang)) * rad
            ring.append(bm.verts.new(pt + offset))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(sides):
            sn = (s + 1) % sides
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap_start:
        bm.faces.new(list(reversed(rings[0])))
    if cap_end:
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


def make_rect_ring(
    name: str,
    radius_bottom: float,
    radius_top: float,
    thickness: float,
    height: float,
    z_center: float,
    sides: int = 16,
    mat: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Create a hollow forged iron band with rectangular cross-section."""
    bm = bmesh.new()
    z0 = z_center - height * 0.5
    z1 = z_center + height * 0.5
    profile = (
        (radius_bottom - thickness * 0.5, z0),
        (radius_bottom + thickness * 0.5, z0),
        (radius_top + thickness * 0.5, z1),
        (radius_top - thickness * 0.5, z1),
    )

    rings: list[list[bmesh.types.BMVert]] = []
    for r, zv in profile:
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


def make_torus_ring(
    name: str,
    major_radius: float,
    minor_radius: float,
    major_segs: int = 12,
    minor_segs: int = 6,
    location: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    mat: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Low-poly forged hanging ring built with bmesh."""
    bm = bmesh.new()
    rings: list[list[bmesh.types.BMVert]] = []
    for i in range(major_segs):
        theta = 2.0 * math.pi * i / major_segs
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(minor_segs):
            phi = 2.0 * math.pi * j / minor_segs
            r = major_radius + minor_radius * math.cos(phi)
            x = r * ct
            y = minor_radius * math.sin(phi)
            z = r * st
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)

    for i in range(major_segs):
        inext = (i + 1) % major_segs
        for j in range(minor_segs):
            jnext = (j + 1) % minor_segs
            bm.faces.new((rings[i][j], rings[inext][j], rings[inext][jnext], rings[i][jnext]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = rotation
    if mat is not None:
        assign_material(obj, mat)
    return obj


def make_ember_nugget(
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
        f = 0.86 + 0.24 * math.sin(idx * 2.3 + v.co.x * 3.1)
        v.co.x *= scale[0] * f
        v.co.y *= scale[1] * f
        v.co.z *= scale[2] * f
    obj.data.update()
    assign_material(obj, mat)
    return obj


def build_black_book(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Build Quest 2 'The Black Book' grimoire (~0.62 x 0.48 x 0.16m) with dramatic tilt.

    Refined against ref-objectives-black-book-beacon.jpg (left):
      - Thick dark leather covers (0.62m x 0.46m x 0.16m) with crisp beveled edges
      - Ribbed spine on -X with 2 gothic pointed forged-iron hinge straps
      - Recessed 4-layer aged parchment page block
      - 4 beveled forged-iron L-corner protectors with rivets
      - 2 heavy forged-iron fore-edge clasps with pointed gothic tabs & glowing crimson runes
      - Draped crimson swallowtail bookmark ribbon tucked cleanly at the -Y lower page edge
    """
    parts: list[bpy.types.Object] = []
    leather = mats["leather_grimoire"]
    parchment = mats["parchment_aged"]
    iron = mats["iron_forged"]
    crimson_rune = mats["crimson_rune"]
    crimson_ribbon = get_or_create_material(
        "Mat_BlackBook_CrimsonRibbon",
        PALETTE["crimson_seal"],
        roughness=0.70,
        metallic=0.0,
        noise_scale=14.0,
        bump_strength=0.10,
    )

    book_len = 0.62
    book_wid = 0.46
    cover_t = 0.025
    page_h = 0.110  # total book thickness = 0.160m

    # 1. Thick leather covers with clean bevels
    top_cover = make_box(
        "CoverTop",
        (book_wid, book_len, cover_t),
        location=(0.0, 0.0, page_h * 0.5 + cover_t * 0.5),
        mat=leather,
    )
    apply_bevel(top_cover, width=0.008, segments=1)
    parts.append(top_cover)

    bot_cover = make_box(
        "CoverBot",
        (book_wid, book_len, cover_t),
        location=(0.0, 0.0, -(page_h * 0.5 + cover_t * 0.5)),
        mat=leather,
    )
    apply_bevel(bot_cover, width=0.008, segments=1)
    parts.append(bot_cover)

    # 2. Rounded heavy leather spine along -X edge
    spine = make_prism(
        "Spine",
        radius1=0.083,
        radius2=0.083,
        depth=book_len + 0.006,
        vertices=8,
        location=(-book_wid * 0.5 + 0.014, 0.0, 0.0),
        rotation=(math.radians(90.0), 0.0, 0.0),
        mat=leather,
    )
    spine.scale = (0.58, 1.0, 1.0)
    bpy.context.view_layer.objects.active = spine
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    parts.append(spine)

    # 3. Three raised leather spine ribs
    for idx, ry in enumerate((-0.245, 0.0, 0.245)):
        rib = make_prism(
            f"SpineRib_{idx}",
            radius1=0.091,
            radius2=0.091,
            depth=0.024,
            vertices=8,
            location=(-book_wid * 0.5 + 0.012, ry, 0.0),
            rotation=(math.radians(90.0), 0.0, 0.0),
            mat=leather,
        )
        rib.scale = (0.60, 1.0, 1.0)
        bpy.context.view_layer.objects.active = rib
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        parts.append(rib)

    # 4. Recessed aged parchment page block (4 stacked slabs for crisp layered page lines)
    page_w = book_wid - 0.052
    page_l = book_len - 0.048
    page_x = 0.012
    layer_h = page_h / 4.0
    for idx in range(4):
        pz = -page_h * 0.5 + (idx + 0.5) * layer_h
        inset = -0.004 if (idx % 2 == 1) else 0.0
        pg = make_box(
            f"Pages_{idx}",
            (page_w + inset, page_l + inset, layer_h + 0.001),
            location=(page_x, 0.0, pz),
            mat=parchment,
        )
        parts.append(pg)

    # 5. Gothic beveled forged-iron L-corner protectors (top cover + front bottom corners)
    top_z = page_h * 0.5 + cover_t + 0.004
    bot_z = -(page_h * 0.5 + cover_t + 0.004)
    arm_l = 0.105
    arm_w = 0.034
    plate_t = 0.011

    for c_idx, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        cx = sx * (book_wid * 0.5 + 0.002)
        cy = sy * (book_len * 0.5 + 0.002)
        # Concave gothic L-plate polygon with mitered inner corner
        pts = [
            (cx, cy),
            (cx - sx * arm_l, cy),
            (cx - sx * (arm_l - 0.014), cy - sy * arm_w),
            (cx - sx * arm_w, cy - sy * arm_w),
            (cx - sx * arm_w, cy - sy * (arm_l - 0.014)),
            (cx, cy - sy * arm_l),
        ]
        if sx * sy < 0:
            pts.reverse()
        plate = make_extruded_poly(f"CornerTop_{c_idx}", pts, plate_t, top_z, mat=iron)
        apply_bevel(plate, width=0.003, segments=1)
        parts.append(plate)

        # Two crisp corner rivets per bracket
        for r_i, (rx, ry) in enumerate((
            (cx - sx * 0.022, cy - sy * 0.022),
            (cx - sx * 0.072, cy - sy * 0.017),
        )):
            riv = make_prism(
                f"CornerRivet_{c_idx}_{r_i}",
                radius1=0.0075,
                radius2=0.0035,
                depth=0.008,
                vertices=4,
                location=(rx, ry, top_z + plate_t * 0.5 + 0.003),
                rotation=(0.0, 0.0, math.radians(45.0)),
                mat=iron,
            )
            parts.append(riv)

        # Front bottom corner plates visible in isometric silhouette
        if sx > 0:
            b_pts = [
                (cx, cy),
                (cx - sx * (arm_l * 0.85), cy),
                (cx - sx * (arm_l * 0.72), cy - sy * (arm_w * 0.85)),
                (cx - sx * (arm_w * 0.85), cy - sy * (arm_w * 0.85)),
                (cx - sx * (arm_w * 0.85), cy - sy * (arm_l * 0.72)),
                (cx, cy - sy * (arm_l * 0.85)),
            ]
            if sx * sy < 0:
                b_pts.reverse()
            bplate = make_extruded_poly(f"CornerBot_{c_idx}", b_pts, plate_t, bot_z, mat=iron)
            parts.append(bplate)

    # 6. Two gothic pointed forged-iron spine-hinge straps wrapping from spine onto top cover
    for idx, sy_pos in enumerate((-0.145, 0.145)):
        x0 = -book_wid * 0.5 - 0.002
        x_tip = x0 + 0.135
        x_sh = x0 + 0.105
        hw = 0.029
        strap_pts = [
            (x0, sy_pos - hw),
            (x_sh, sy_pos - hw),
            (x_tip, sy_pos),
            (x_sh, sy_pos + hw),
            (x0, sy_pos + hw),
        ]
        strap_top = make_extruded_poly(f"SpineStrapTop_{idx}", strap_pts, 0.013, top_z + 0.001, mat=iron)
        apply_bevel(strap_top, width=0.003, segments=1)

        strap_wrap = make_prism(
            f"SpineStrapWrap_{idx}",
            radius1=0.096,
            radius2=0.096,
            depth=hw * 2.0,
            vertices=8,
            location=(-book_wid * 0.5 + 0.010, sy_pos, 0.0),
            rotation=(math.radians(90.0), 0.0, 0.0),
            mat=iron,
        )
        strap_wrap.scale = (0.62, 1.0, 1.0)
        bpy.context.view_layer.objects.active = strap_wrap
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

        riv = make_prism(
            f"SpineStrapRivet_{idx}",
            radius1=0.0085,
            radius2=0.004,
            depth=0.009,
            vertices=4,
            location=(x_sh - 0.015, sy_pos, top_z + 0.010),
            rotation=(0.0, 0.0, math.radians(45.0)),
            mat=iron,
        )
        parts.extend([strap_top, strap_wrap, riv])

    # 7. Two heavy forged-iron fore-edge clasps (+X) with gothic pointed tabs & glowing crimson glyphs
    for idx, cy_pos in enumerate((-0.140, 0.140)):
        x_edge = book_wid * 0.5 + 0.004
        x_sh = x_edge - 0.100
        x_tip = x_edge - 0.132
        hw = 0.036
        clasp_pts = [
            (x_tip, cy_pos),
            (x_sh, cy_pos - hw),
            (x_edge, cy_pos - hw),
            (x_edge, cy_pos + hw),
            (x_sh, cy_pos + hw),
        ]
        clasp_top = make_extruded_poly(f"ClaspTop_{idx}", clasp_pts, 0.016, top_z + 0.003, mat=iron)
        apply_bevel(clasp_top, width=0.0035, segments=1)

        clasp_side = make_box(
            f"ClaspSide_{idx}",
            (0.024, 0.068, page_h + cover_t * 2.0 + 0.018),
            location=(book_wid * 0.5 + 0.008, cy_pos, 0.0),
            mat=iron,
        )
        apply_bevel(clasp_side, width=0.003, segments=1)

        clasp_bot = make_box(
            f"ClaspBot_{idx}",
            (0.085, 0.068, 0.015),
            location=(book_wid * 0.5 - 0.034, cy_pos, bot_z - 0.002),
            mat=iron,
        )
        clasp_buckle = make_box(
            f"ClaspBuckle_{idx}",
            (0.028, 0.048, 0.078),
            location=(book_wid * 0.5 + 0.016, cy_pos, 0.0),
            mat=iron,
        )
        apply_bevel(clasp_buckle, width=0.003, segments=1)
        parts.extend([clasp_top, clasp_side, clasp_bot, clasp_buckle])

        # Crimson emissive glyphs on top plate and side buckle (crisp angular runes)
        gz = top_z + 0.012
        gx = x_edge - 0.056
        g_t1 = make_box(
            f"ClaspGlyphTopA_{idx}",
            (0.046, 0.010, 0.005),
            location=(gx, cy_pos - 0.009, gz),
            rotation=(0.0, 0.0, math.radians(16.0 if idx == 0 else -16.0)),
            mat=crimson_rune,
        )
        g_t2 = make_box(
            f"ClaspGlyphTopB_{idx}",
            (0.028, 0.009, 0.005),
            location=(gx + 0.006, cy_pos + 0.011, gz),
            rotation=(0.0, 0.0, math.radians(-38.0 if idx == 0 else 38.0)),
            mat=crimson_rune,
        )
        g_s1 = make_box(
            f"ClaspGlyphSideA_{idx}",
            (0.005, 0.010, 0.040),
            location=(book_wid * 0.5 + 0.030, cy_pos, 0.003),
            rotation=(math.radians(10.0 if idx == 0 else -10.0), 0.0, 0.0),
            mat=crimson_rune,
        )
        g_s2 = make_box(
            f"ClaspGlyphSideB_{idx}",
            (0.005, 0.024, 0.009),
            location=(book_wid * 0.5 + 0.030, cy_pos, -0.006),
            rotation=(math.radians(-24.0 if idx == 0 else 24.0), 0.0, 0.0),
            mat=crimson_rune,
        )
        parts.extend([g_t1, g_t2, g_s1, g_s2])

    # 8. Crimson bookmark ribbon draped cleanly from bottom page edge (-Y, near spine side)
    bm = bmesh.new()
    rib_w = 0.040
    rib_t = 0.005
    rib_x = -0.115
    rib_pts = [
        (rib_x, -page_l * 0.5 + 0.02, -0.012),
        (rib_x, -book_len * 0.5 + 0.005, -0.020),
        (rib_x, -book_len * 0.5 - 0.020, -0.045),
        (rib_x, -book_len * 0.5 - 0.032, -0.088),
    ]
    rib_rings = []
    for x, y, z in rib_pts:
        v0 = bm.verts.new((x - rib_w * 0.5, y, z + rib_t * 0.5))
        v1 = bm.verts.new((x + rib_w * 0.5, y, z + rib_t * 0.5))
        v2 = bm.verts.new((x + rib_w * 0.5, y, z - rib_t * 0.5))
        v3 = bm.verts.new((x - rib_w * 0.5, y, z - rib_t * 0.5))
        rib_rings.append((v0, v1, v2, v3))
    for i in range(len(rib_rings) - 1):
        a, b = rib_rings[i], rib_rings[i + 1]
        for k in range(4):
            kn = (k + 1) % 4
            bm.faces.new((a[k], a[kn], b[kn], b[k]))
    bm.faces.new(list(reversed(rib_rings[0])))
    bm.faces.new(rib_rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    rib_mesh = bpy.data.meshes.new("BookmarkRibbon")
    bm.to_mesh(rib_mesh)
    bm.free()
    rib_obj = bpy.data.objects.new("BookmarkRibbon", rib_mesh)
    bpy.context.collection.objects.link(rib_obj)
    assign_material(rib_obj, crimson_ribbon)
    parts.append(rib_obj)

    # Join and apply subtle dramatic floating tilt matching ref-objectives-black-book-beacon.jpg (left)
    asset = finalize_and_ground(parts, "objetivo-livro-negro")
    tilt_mat = Euler((math.radians(-8.0), math.radians(12.0), math.radians(-4.0)), "XYZ").to_matrix().to_4x4()
    asset.data.transform(tilt_mat)
    asset.data.update()

    return finalize_and_ground([asset], "objetivo-livro-negro")


def build_beacon(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Build medieval Watch Beacon brazier (~0.58m dia x 0.68m height).

    Refined against ref-objectives-black-book-beacon.jpg (right):
      - Sturdy circular forged-iron basket with 8 broad spear-pointed crown staves
      - 2 thick horizontal forged-iron bands with prominent rivets
      - 4 flared scroll-curved legs grounded firmly at Z = 0
      - 2 hefty hanging side rings with lugs in clear isometric profile
      - Stacked charred firewood logs & nestled glowing ember bed (no static flame mesh)
    """
    parts: list[bpy.types.Object] = []
    iron = mats["iron_forged"]
    iron_dark = mats["iron_dark"]
    charred = mats["wood_charred"]
    ember = mats["ember"]

    r_bot = 0.212
    r_top = 0.254
    z_basket_bot = 0.205
    z_band_bot = 0.265
    z_band_top = 0.505
    z_crown_shoulder = 0.560
    z_crown_tip = 0.680

    # 1. Two hefty forged horizontal iron bands (lower & upper)
    parts.append(
        make_rect_ring(
            "BandLower",
            radius_bottom=r_bot + 0.006,
            radius_top=r_bot + 0.014,
            thickness=0.026,
            height=0.064,
            z_center=z_band_bot,
            sides=16,
            mat=iron,
        )
    )
    parts.append(
        make_rect_ring(
            "BandUpper",
            radius_bottom=r_top - 0.008,
            radius_top=r_top + 0.004,
            thickness=0.026,
            height=0.068,
            z_center=z_band_top,
            sides=16,
            mat=iron,
        )
    )

    # 2. Inner forged iron firepan holding logs & embers
    pan = make_prism(
        "FirePan",
        radius1=r_bot - 0.020,
        radius2=r_bot + 0.008,
        depth=0.056,
        vertices=12,
        location=(0.0, 0.0, z_basket_bot + 0.016),
        mat=iron_dark,
    )
    parts.append(pan)

    # 3. 8 broad vertical pointed crown staves (4 extend into flared curved feet at Z=0)
    for i in range(8):
        ang = i * (2.0 * math.pi / 8.0)
        ca, sa = math.cos(ang), math.sin(ang)
        is_leg = (i % 2 == 0)

        bm = bmesh.new()
        half_w = 0.028 if is_leg else 0.025
        half_t = 0.016

        if is_leg:
            stations = [
                (0.286, 0.000, half_w * 1.28, half_t * 1.15),
                (0.278, 0.024, half_w * 1.18, half_t * 1.10),
                (0.252, 0.088, half_w * 1.06, half_t * 1.04),
                (0.228, 0.165, half_w * 1.00, half_t * 1.00),
                (r_bot + 0.014, z_band_bot, half_w, half_t),
                (r_top + 0.006, z_band_top, half_w, half_t),
                (r_top + 0.014, z_crown_shoulder, half_w * 0.96, half_t * 0.88),
            ]
        else:
            stations = [
                (r_bot + 0.010, z_basket_bot - 0.008, half_w * 0.95, half_t * 0.95),
                (r_bot + 0.014, z_band_bot, half_w, half_t),
                (r_top + 0.006, z_band_top, half_w, half_t),
                (r_top + 0.014, z_crown_shoulder, half_w * 0.96, half_t * 0.88),
            ]

        radial = Vector((ca, sa, 0.0))
        tangent = Vector((-sa, ca, 0.0))

        rings: list[list[bmesh.types.BMVert]] = []
        for rad_r, zv, hw, ht in stations:
            c = radial * rad_r + Vector((0.0, 0.0, zv))
            v0 = bm.verts.new(c - radial * ht - tangent * hw)
            v1 = bm.verts.new(c + radial * ht - tangent * hw)
            v2 = bm.verts.new(c + radial * ht + tangent * hw)
            v3 = bm.verts.new(c - radial * ht + tangent * hw)
            rings.append([v0, v1, v2, v3])

        for s_idx in range(len(rings) - 1):
            a, b = rings[s_idx], rings[s_idx + 1]
            for k in range(4):
                kn = (k + 1) % 4
                bm.faces.new((a[k], a[kn], b[kn], b[k]))

        bm.faces.new(list(reversed(rings[0])))

        # Broad gothic spear-point crown tip
        tip_pos = radial * (r_top + 0.024) + Vector((0.0, 0.0, z_crown_tip))
        tip_v = bm.verts.new(tip_pos)
        top_ring = rings[-1]
        for k in range(4):
            kn = (k + 1) % 4
            bm.faces.new((top_ring[k], top_ring[kn], tip_v))

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        stave_mesh = bpy.data.meshes.new(f"CrownStave_{i}")
        bm.to_mesh(stave_mesh)
        bm.free()
        stave_obj = bpy.data.objects.new(f"CrownStave_{i}", stave_mesh)
        bpy.context.collection.objects.link(stave_obj)
        assign_material(stave_obj, iron)
        parts.append(stave_obj)

        # Prominent forged rivets at both band crossings
        for r_idx, (rz, rr) in enumerate(((z_band_bot, r_bot + 0.034), (z_band_top, r_top + 0.025))):
            riv = make_prism(
                f"BandRivet_{i}_{r_idx}",
                radius1=0.0115,
                radius2=0.0055,
                depth=0.012,
                vertices=4,
                location=(ca * rr, sa * rr, rz),
                rotation=(0.0, math.radians(90.0), ang),
                mat=iron,
            )
            parts.append(riv)

    # 4. Two hefty hanging side rings on opposite sides (45 deg & 225 deg)
    for idx, ang_deg in enumerate((45.0, 225.0)):
        ang = math.radians(ang_deg)
        ca, sa = math.cos(ang), math.sin(ang)
        lug_r = r_top + 0.030
        lug_z = z_band_top - 0.020

        lug = make_box(
            f"RingLug_{idx}",
            (0.042, 0.042, 0.048),
            location=(ca * lug_r, sa * lug_r, lug_z),
            rotation=(0.0, 0.0, ang),
            mat=iron,
        )
        parts.append(lug)

        ring_r = r_top + 0.052
        ring_z = lug_z - 0.072
        ring = make_torus_ring(
            f"HangingRing_{idx}",
            major_radius=0.076,
            minor_radius=0.017,
            major_segs=12,
            minor_segs=6,
            location=(ca * ring_r, sa * ring_r, ring_z),
            rotation=(0.0, math.radians(10.0), ang + math.radians(90.0)),
            mat=iron,
        )
        parts.append(ring)

    # 5. Substantial charred firewood logs (wood_charred) criss-crossed cleanly inside the basket
    log_specs = [
        ((-0.16, -0.09, 0.27), (0.15, 0.11, 0.40), 0.044, 0.036),
        ((0.16, -0.10, 0.27), (-0.14, 0.12, 0.41), 0.042, 0.034),
        ((-0.07, -0.16, 0.29), (0.09, 0.15, 0.45), 0.038, 0.030),
        ((-0.15, 0.07, 0.30), (0.14, -0.06, 0.46), 0.036, 0.028),
        ((0.03, -0.12, 0.33), (-0.05, 0.12, 0.48), 0.034, 0.028),
        ((-0.09, 0.02, 0.34), (0.09, 0.08, 0.47), 0.032, 0.026),
    ]
    for idx, (p0, p1, r0, r1) in enumerate(log_specs):
        parts.append(make_tube(f"CharredLog_{idx}", [p0, p1], [r0, r1], sides=6, mat=charred))

    # 6. Focused glowing ember bed nestled under & between charred logs (strong dark/ember contrast)
    ember_specs = [
        ((0.00, 0.00, 0.270), (0.145, 0.145, 0.042), (0.0, 0.0, 0.3)),
        ((0.07, 0.04, 0.315), (0.048, 0.042, 0.030), (0.2, -0.1, 0.8)),
        ((-0.07, -0.04, 0.310), (0.046, 0.040, 0.030), (-0.1, 0.2, 1.5)),
        ((-0.02, 0.07, 0.308), (0.042, 0.038, 0.028), (0.1, 0.2, 2.1)),
        ((0.04, -0.07, 0.308), (0.044, 0.038, 0.028), (-0.2, -0.1, 0.5)),
    ]
    for idx, (loc, scl, rot) in enumerate(ember_specs):
        parts.append(make_ember_nugget(f"Ember_{idx}", loc, scl, rot, ember))

    return finalize_and_ground(parts, "farol-vigilia")


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Build Black Book & Watch Beacon GLB assets")
    parser.add_argument("--iter", type=int, default=2, help="Iteration number for preview comparison")
    return parser.parse_args(argv)


def main() -> None:
    args = parse_args()
    iteration = args.iter
    book_crop, beacon_crop = _prepare_ref_crops()

    specs = [
        {
            "asset_id": "objective_black_book",
            "category": "objective",
            "builder": build_black_book,
            "blend_path": os.path.join(BLEND_DIR, "objective_black_book.blend"),
            "glb_path": os.path.join(GLB_DIR, "objetivo-livro-negro.glb"),
            "ref_crop": book_crop,
        },
        {
            "asset_id": "objective_beacon",
            "category": "beacon",
            "builder": build_beacon,
            "blend_path": os.path.join(BLEND_DIR, "objective_beacon.blend"),
            "glb_path": os.path.join(GLB_DIR, "farol-vigilia.glb"),
            "ref_crop": beacon_crop,
        },
    ]

    summary: dict[str, dict] = {}
    for spec in specs:
        asset_id = spec["asset_id"]
        max_tris = MAX_TRIS_BY_CATEGORY[spec["category"]]

        reset_scene()
        mats = build_shared_materials()
        asset = spec["builder"](mats)

        polish_mesh_normals(asset, merge_dist=0.0004, auto_smooth_angle_deg=30.0)
        generate_consistent_uvs(asset, texel_scale=1.5, ao_uv_name="UVMap_AO", ao_margin=0.020)
        bake_and_attach_ao(
            asset,
            ao_output_png=os.path.join(PREVIEW_DIR, f"{asset_id}_ao.png"),
            resolution=1024,
            samples=24,
            distance=0.45,
            gamma=1.45,
            ao_uv_name="UVMap_AO",
            ao_strength=0.85,
        )

        tris = triangle_count(asset)
        assert tris <= max_tris, f"{asset_id} exceeded triangle budget: {tris} > {max_tris}"

        dims = tuple(round(d, 3) for d in asset.dimensions)
        bbox_z = [(asset.matrix_world @ Vector(c)).z for c in asset.bound_box]
        min_z = round(min(bbox_z), 4)
        assert abs(min_z) <= 1e-3, f"{asset_id} base not grounded at Z=0: min_z={min_z}"

        save_blend(spec["blend_path"])
        export_glb(asset, spec["glb_path"])
        assert os.path.exists(spec["glb_path"]) and os.path.getsize(spec["glb_path"]) > 0, (
            f"Missing or empty GLB: {spec['glb_path']}"
        )

        metrics = render_and_compare(
            asset,
            asset_id,
            spec["ref_crop"],
            iteration=iteration,
            preview_dir=PREVIEW_DIR,
            size=512,
        )

        summary[asset_id] = {
            "glb_path": os.path.relpath(spec["glb_path"], _REPO_ROOT),
            "glb_bytes": os.path.getsize(spec["glb_path"]),
            "triangles": tris,
            "max_tris": max_tris,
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

    print("=== SPECIAL OBJECTIVES SUMMARY ===")
    print(json.dumps({"iteration": iteration, "assets": summary}, indent=2))


if __name__ == "__main__":
    main()
