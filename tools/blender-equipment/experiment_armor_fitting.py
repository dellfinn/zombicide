#!/usr/bin/env python3
"""Isolated Blender 5.3 experiment comparing Option 1 (Modular Rigid Bone-Parented)
vs Option 2 (Auto-Fit Skinned Envelope + Shrinkwrap + Solidify + Weight Transfer)
across all 6 Vigília de Cinzas (Zombicide: Black Plague) heroes.

Outputs strictly under previews/pipeline/armor_experiment/.
Never modifies active game GLBs or apps/web code.

Run with:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python \
    /Volumes/SSD/Projects/zombicide/tools/blender-equipment/experiment_armor_fitting.py
"""

from __future__ import annotations

import json
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

REPO_ROOT = Path("/Volumes/SSD/Projects/zombicide")
HEROES_DIR = REPO_ROOT / "previews" / "herois"
ANIMS_DIR = REPO_ROOT / "previews" / "animacoes"
OUT_DIR = REPO_ROOT / "previews" / "pipeline" / "armor_experiment"
RENDERS_DIR = OUT_DIR / "renders"
GLBS_DIR = OUT_DIR / "skinned_glbs"

HEROES = ["ann", "baldric", "clovis", "nelly", "samson", "silas"]
HERO_DISPLAY = {
    "ann": "Ann",
    "baldric": "Baldric",
    "clovis": "Clovis",
    "nelly": "Nelly",
    "samson": "Samson",
    "silas": "Silas",
}
ARCHETYPE_HEROES = ["samson", "nelly", "baldric"]
ARMOR_TYPES = ["couro", "malha", "placas"]

KEY_BONES = [
    "Hips",
    "Spine",
    "Chest",
    "Neck",
    "Head",
    "LeftShoulder",
    "LeftUpperArm",
    "LeftLowerArm",
    "LeftHand",
    "RightShoulder",
    "RightUpperArm",
    "RightLowerArm",
    "RightHand",
]

RENDER_W = 640
RENDER_H = 760


# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ensure_dirs() -> None:
    RENDERS_DIR.mkdir(parents=True, exist_ok=True)
    GLBS_DIR.mkdir(parents=True, exist_ok=True)


def select_only(objs: list[bpy.types.Object], active: bpy.types.Object | None = None) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    if active is not None:
        bpy.context.view_layer.objects.active = active
    elif objs:
        bpy.context.view_layer.objects.active = objs[0]


def apply_modifier(obj: bpy.types.Object, mod_name: str) -> None:
    select_only([obj], active=obj)
    bpy.ops.object.modifier_apply(modifier=mod_name)


def remove_objects(objs: list[bpy.types.Object]) -> None:
    for o in objs:
        if o and o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)


def hex_to_rgba(hex_str: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    # Convert sRGB to linear
    def to_lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (to_lin(r), to_lin(g), to_lin(b), alpha)


def count_tris(objs: list[bpy.types.Object]) -> int:
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in objs:
        if obj.type != "MESH":
            continue
        ev = obj.evaluated_get(depsgraph)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        total += len(me.loop_triangles)
        ev.to_mesh_clear()
    return total


def robust_percentile(vals: list[float], pct: float) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    idx = max(0, min(len(s) - 1, int(round((pct / 100.0) * (len(s) - 1)))))
    return s[idx]


def set_smooth_shading(mesh: bpy.types.Mesh) -> None:
    vals = [True] * len(mesh.polygons)
    if vals:
        mesh.polygons.foreach_set("use_smooth", vals)
    mesh.update()


# ---------------------------------------------------------------------------
# Hero Import & Anatomy Measurement
# ---------------------------------------------------------------------------


def import_hero(hero_id: str) -> tuple[bpy.types.Object, bpy.types.Object, list[bpy.types.Object]]:
    """Returns (armature, main_hero_mesh, helper_meshes_hidden)."""
    clear_scene()
    glb_path = HEROES_DIR / f"{hero_id}.glb"
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    bpy.context.view_layer.update()

    arms = [o for o in bpy.data.objects if o.type == "ARMATURE"]
    if not arms:
        raise RuntimeError(f"No armature found in {glb_path}")
    arm = arms[0]

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No mesh found in {glb_path}")

    hero_mesh = max(meshes, key=lambda o: len(o.data.vertices))
    helpers: list[bpy.types.Object] = []
    for m in meshes:
        if m != hero_mesh and len(m.data.vertices) < 500:
            m.hide_render = True
            m.hide_viewport = True
            helpers.append(m)

    # Ensure hero mesh uses smooth shading and nice visibility
    arm.hide_viewport = False
    hero_mesh.hide_viewport = False
    hero_mesh.hide_render = False
    return arm, hero_mesh, helpers


def get_bone_world(arm: bpy.types.Object, bone_name: str) -> tuple[Vector, Vector]:
    pb = arm.pose.bones[bone_name]
    return (arm.matrix_world @ pb.head, arm.matrix_world @ pb.tail)


def measure_segment_radius(
    verts: list[Vector],
    p0: Vector,
    p1: Vector,
    t_min: float,
    t_max: float,
    max_search_r: float,
    pct: float = 90.0,
) -> float:
    axis = p1 - p0
    length = axis.length
    if length < 1e-4:
        return 0.06
    u = axis / length
    radii: list[float] = []
    for v in verts:
        d = v - p0
        t = d.dot(u) / length
        if t < t_min or t > t_max:
            continue
        perp = d - u * (t * length)
        r = perp.length
        if r <= max_search_r:
            radii.append(r)
    if len(radii) < 12:
        return max_search_r * 0.55
    return robust_percentile(radii, pct)


def smooth_1d(values: list[float], passes: int = 2) -> list[float]:
    arr = list(values)
    n = len(arr)
    for _ in range(passes):
        nxt = list(arr)
        for i in range(n):
            lo = max(0, i - 1)
            hi = min(n - 1, i + 1)
            w_sum = 0.0
            acc = 0.0
            for j in range(lo, hi + 1):
                w = 2.0 if j == i else 1.0
                acc += arr[j] * w
                w_sum += w
            nxt[i] = acc / w_sum
        arr = nxt
    return arr


def measure_hero_anatomy(hero_mesh: bpy.types.Object, arm: bpy.types.Object) -> dict:
    """Measure robust torso cross-sections & limb radii in Blender world space.
    Verified coordinate system: +Z up, -Y forward, +X hero left.
    """
    depsgraph = bpy.context.evaluated_depsgraph_get()
    ev = hero_mesh.evaluated_get(depsgraph)
    me = ev.to_mesh()
    verts = [ev.matrix_world @ v.co for v in me.vertices]
    ev.to_mesh_clear()

    z_min = min(v.z for v in verts)
    z_max = max(v.z for v in verts)
    height = z_max - z_min

    bones: dict[str, tuple[Vector, Vector]] = {}
    for bn in KEY_BONES:
        if bn in arm.pose.bones:
            bones[bn] = get_bone_world(arm, bn)

    hips_z = bones["Hips"][0].z
    spine_z = bones["Spine"][0].z
    chest_z = bones["Chest"][0].z
    neck_z = bones["Neck"][0].z
    l_ua_head, l_ua_tail = bones["LeftUpperArm"]
    r_ua_head, r_ua_tail = bones["RightUpperArm"]
    l_la_head, l_la_tail = bones["LeftLowerArm"]
    r_la_head, r_la_tail = bones["RightLowerArm"]
    l_hand_head, _ = bones["LeftHand"]
    r_hand_head, _ = bones["RightHand"]

    shoulder_half_x = 0.5 * (abs(l_ua_head.x) + abs(r_ua_head.x))
    # For Baldric/robes/wide shoulders, keep torso slices safely inside arm centers
    torso_x_limit = shoulder_half_x * 0.90

    z_bot = hips_z - 0.14 * (neck_z - hips_z)
    z_top = neck_z + 0.01 * height
    n_slices = 18
    raw_slices = []
    for i in range(n_slices):
        t = i / (n_slices - 1)
        z = z_bot + t * (z_top - z_bot)
        band = [v for v in verts if abs(v.z - z) <= 0.028 and abs(v.x) <= torso_x_limit]
        if len(band) < 16:
            band = [v for v in verts if abs(v.z - z) <= 0.055 and abs(v.x) <= torso_x_limit]
        if len(band) < 8:
            # Fallback narrow cylinder
            raw_slices.append(
                {
                    "z": z,
                    "cx": 0.0,
                    "cy": 0.0,
                    "rx": shoulder_half_x * 0.72,
                    "ry_front": shoulder_half_x * 0.52,
                    "ry_back": shoulder_half_x * 0.50,
                }
            )
            continue
        x_lo = robust_percentile([v.x for v in band], 4)
        x_hi = robust_percentile([v.x for v in band], 96)
        # Forward is -Y, back is +Y
        y_front = robust_percentile([v.y for v in band], 1.5)
        y_back = robust_percentile([v.y for v in band], 98.5)
        cx = 0.5 * (x_lo + x_hi)
        cy = 0.5 * (y_front + y_back)
        rx = max(0.08, 0.5 * (x_hi - x_lo))
        ry_front = max(0.06, cy - y_front)
        ry_back = max(0.06, y_back - cy)
        # Clamp sudden beard/cloak outliers slightly relative to shoulder width
        ry_front = min(ry_front, shoulder_half_x * 0.94)
        ry_back = min(ry_back, shoulder_half_x * 0.92)
        raw_slices.append(
            {"z": z, "cx": cx, "cy": cy, "rx": rx, "ry_front": ry_front, "ry_back": ry_back}
        )

    # Smooth cross-sections for clean medieval armor silhouette
    cxs = smooth_1d([s["cx"] for s in raw_slices], 2)
    cys = smooth_1d([s["cy"] for s in raw_slices], 2)
    rxs = smooth_1d([s["rx"] for s in raw_slices], 2)
    ryfs = smooth_1d([s["ry_front"] for s in raw_slices], 2)
    rybs = smooth_1d([s["ry_back"] for s in raw_slices], 2)
    slices = [
        {
            "z": raw_slices[i]["z"],
            "cx": cxs[i],
            "cy": cys[i],
            "rx": rxs[i],
            "ry_front": ryfs[i],
            "ry_back": rybs[i],
        }
        for i in range(n_slices)
    ]

    # Measure arm radii (tighter forearm percentile so bracers hug wrist/forearm instead of looking like buckets)
    max_arm_search = max(0.10, shoulder_half_x * 0.55)
    l_ua_r = measure_segment_radius(verts, l_ua_head, l_ua_tail, 0.14, 0.80, max_arm_search, 86)
    r_ua_r = measure_segment_radius(verts, r_ua_head, r_ua_tail, 0.14, 0.80, max_arm_search, 86)
    l_la_r = measure_segment_radius(verts, l_la_head, l_hand_head, 0.22, 0.80, max_arm_search * 0.72, 74)
    r_la_r = measure_segment_radius(verts, r_la_head, r_hand_head, 0.22, 0.80, max_arm_search * 0.72, 74)

    # Clamp extreme puffy sleeves (like Baldric robe sleeves) slightly for visual cleanliness
    ua_cap = shoulder_half_x * 0.39
    la_cap = min(0.062 * (height / 1.85), shoulder_half_x * 0.28)
    l_ua_r = max(0.044, min(l_ua_r, ua_cap))
    r_ua_r = max(0.044, min(r_ua_r, ua_cap))
    l_la_r = max(0.032, min(l_la_r, la_cap))
    r_la_r = max(0.032, min(r_la_r, la_cap))

    return {
        "z_min": z_min,
        "z_max": z_max,
        "height": height,
        "hips_z": hips_z,
        "spine_z": spine_z,
        "chest_z": chest_z,
        "neck_z": neck_z,
        "shoulder_half_x": shoulder_half_x,
        "torso_x_limit": torso_x_limit,
        "slices": slices,
        "bones": bones,
        "radii": {
            "LeftUpperArm": l_ua_r,
            "RightUpperArm": r_ua_r,
            "LeftLowerArm": l_la_r,
            "RightLowerArm": r_la_r,
        },
    }


def sample_slice(slices: list[dict], z: float) -> dict:
    if z <= slices[0]["z"]:
        return dict(slices[0])
    if z >= slices[-1]["z"]:
        return dict(slices[-1])
    for i in range(len(slices) - 1):
        a, b = slices[i], slices[i + 1]
        if a["z"] <= z <= b["z"]:
            t = (z - a["z"]) / max(1e-6, b["z"] - a["z"])
            return {
                k: a[k] + t * (b[k] - a[k])
                for k in ("z", "cx", "cy", "rx", "ry_front", "ry_back")
            }
    return dict(slices[-1])


def torso_point(s: dict, theta: float, pad_x: float = 0.0, pad_front: float = 0.0, pad_back: float = 0.0, ridge: float = 0.0) -> Vector:
    """theta=0 -> +X (left), pi/2 -> +Y (back), pi -> -X (right), 3pi/2 -> -Y (front)."""
    cos_t = math.cos(theta)
    sin_t = math.sin(theta)
    rx = s["rx"] + pad_x
    if sin_t < 0:
        # Front (-Y)
        ry = s["ry_front"] + pad_front
        front_factor = (-sin_t) ** 4
        ry += ridge * front_factor
    else:
        ry = s["ry_back"] + pad_back
    return Vector((s["cx"] + rx * cos_t, s["cy"] + ry * sin_t, s["z"]))


# ---------------------------------------------------------------------------
# PBR Procedural Materials
# ---------------------------------------------------------------------------


def make_pbr_plate_materials() -> dict[str, bpy.types.Material]:
    mats: dict[str, bpy.types.Material] = {}

    # 1. Forged medieval steel with brushed contrast (not blown-out chrome)
    m = bpy.data.materials.new("Mat_Steel_Plate")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.88
    bsdf.inputs["Roughness"].default_value = 0.34
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 18.0
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Roughness"].default_value = 0.6
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = hex_to_rgba("#3e4852")
    ramp.color_ramp.elements[1].position = 0.80
    ramp.color_ramp.elements[1].color = hex_to_rgba("#8e9ba8")
    rough_ramp = nt.nodes.new("ShaderNodeMapRange")
    rough_ramp.inputs["From Min"].default_value = 0.2
    rough_ramp.inputs["From Max"].default_value = 0.8
    rough_ramp.inputs["To Min"].default_value = 0.28
    rough_ramp.inputs["To Max"].default_value = 0.48
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(noise.outputs["Fac"], rough_ramp.inputs["Value"])
    nt.links.new(rough_ramp.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mats["primary"] = m

    # 2. Ornate brass/gold trim
    m_gold = bpy.data.materials.new("Mat_Gold_Trim")
    m_gold.use_nodes = True
    nt = m_gold.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_rgba("#c89b3c")
    bsdf.inputs["Metallic"].default_value = 0.88
    bsdf.inputs["Roughness"].default_value = 0.30
    mats["trim"] = m_gold

    # 3. Dark gunmetal steel (under-lames, straps, gorget)
    m_dark = bpy.data.materials.new("Mat_Dark_Steel")
    m_dark.use_nodes = True
    nt = m_dark.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_rgba("#272e36")
    bsdf.inputs["Metallic"].default_value = 0.82
    bsdf.inputs["Roughness"].default_value = 0.42
    mats["accent"] = m_dark

    return mats


def make_pbr_chainmail_materials() -> dict[str, bpy.types.Material]:
    mats: dict[str, bpy.types.Material] = {}

    # 1. Procedural ring-mail using Voronoi + subtle Noise
    m = bpy.data.materials.new("Mat_Chainmail")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.86
    bsdf.inputs["Roughness"].default_value = 0.36
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 95.0
    vor.inputs["Randomness"].default_value = 0.15
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = hex_to_rgba("#a0aab4")
    ramp.color_ramp.elements[1].position = 0.34
    ramp.color_ramp.elements[1].color = hex_to_rgba("#2b3138")
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.72
    bump.inputs["Distance"].default_value = 0.008
    bump.invert = True
    nt.links.new(tex_coord.outputs["Object"], vor.inputs["Vector"])
    nt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(vor.outputs["Distance"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mats["primary"] = m

    # 2. Bronze/iron shoulder caps & belt buckles
    m_bronze = bpy.data.materials.new("Mat_Bronze_Pauldron")
    m_bronze.use_nodes = True
    bsdf = m_bronze.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_rgba("#8c5e3f")
    bsdf.inputs["Metallic"].default_value = 0.72
    bsdf.inputs["Roughness"].default_value = 0.38
    mats["trim"] = m_bronze

    # 3. Dark leather waist belt & bindings
    m_belt = bpy.data.materials.new("Mat_Chainmail_Belt")
    m_belt.use_nodes = True
    bsdf = m_belt.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_rgba("#402514")
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.70
    mats["accent"] = m_belt

    return mats


def make_pbr_leather_materials() -> dict[str, bpy.types.Material]:
    mats: dict[str, bpy.types.Material] = {}

    # 1. Diamond-quilted dark brown leather gambeson (rotated around Y so diamonds appear on chest X-Z plane!)
    m = bpy.data.materials.new("Mat_Leather_Quilted")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.66
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value = (0.0, math.pi * 0.25, 0.0)
    wave1 = nt.nodes.new("ShaderNodeTexWave")
    wave1.wave_type = "BANDS"
    wave1.bands_direction = "X"
    wave1.inputs["Scale"].default_value = 9.0
    wave1.inputs["Distortion"].default_value = 0.4
    wave2 = nt.nodes.new("ShaderNodeTexWave")
    wave2.wave_type = "BANDS"
    wave2.bands_direction = "Z"
    wave2.inputs["Scale"].default_value = 9.0
    wave2.inputs["Distortion"].default_value = 0.4
    mix = nt.nodes.new("ShaderNodeMath")
    mix.operation = "MULTIPLY"
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.06
    ramp.color_ramp.elements[0].color = hex_to_rgba("#2b180c")
    ramp.color_ramp.elements[1].position = 0.55
    ramp.color_ramp.elements[1].color = hex_to_rgba("#7c4d2d")
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.62
    bump.inputs["Distance"].default_value = 0.012
    nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], wave1.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], wave2.inputs["Vector"])
    nt.links.new(wave1.outputs["Fac"], mix.inputs[0])
    nt.links.new(wave2.outputs["Fac"], mix.inputs[1])
    nt.links.new(mix.outputs["Value"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(mix.outputs["Value"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mats["primary"] = m

    # 2. Warm tan/grey leather trim & cuff bands
    m_trim = bpy.data.materials.new("Mat_Leather_Trim")
    m_trim.use_nodes = True
    bsdf = m_trim.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_rgba("#a89479")
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.72
    mats["trim"] = m_trim

    # 3. Dark black straps + steel look accents
    m_strap = bpy.data.materials.new("Mat_Leather_Strap")
    m_strap.use_nodes = True
    bsdf = m_strap.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_rgba("#1e1c1a")
    bsdf.inputs["Metallic"].default_value = 0.20
    bsdf.inputs["Roughness"].default_value = 0.48
    mats["accent"] = m_strap

    return mats


def get_materials(armor_type: str) -> dict[str, bpy.types.Material]:
    if armor_type == "placas":
        return make_pbr_plate_materials()
    if armor_type == "malha":
        return make_pbr_chainmail_materials()
    if armor_type == "couro":
        return make_pbr_leather_materials()
    raise ValueError(f"Unknown armor type: {armor_type}")


def attach_material_slots(obj: bpy.types.Object, mats: dict[str, bpy.types.Material]) -> None:
    obj.data.materials.clear()
    obj.data.materials.append(mats["primary"])  # idx 0
    obj.data.materials.append(mats["trim"])     # idx 1
    obj.data.materials.append(mats["accent"])   # idx 2


# ---------------------------------------------------------------------------
# Geometry Helpers (bmesh)
# ---------------------------------------------------------------------------


def finalize_bmesh(name: str, bm: bmesh.types.BMesh, mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    set_smooth_shading(mesh)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    attach_material_slots(obj, mats)
    return obj


def add_lofted_ring_shell(
    bm: bmesh.types.BMesh,
    rings: list[list[Vector]],
    mat_indices: list[int],
    closed_u: bool = True,
) -> list[bmesh.types.BMFace]:
    vert_rings = [[bm.verts.new(p) for p in ring] for ring in rings]
    created: list[bmesh.types.BMFace] = []
    n_u = len(rings[0])
    for r in range(len(rings) - 1):
        mat_idx = mat_indices[min(r, len(mat_indices) - 1)]
        limit = n_u if closed_u else n_u - 1
        for u in range(limit):
            un = (u + 1) % n_u
            try:
                f = bm.faces.new(
                    (vert_rings[r][u], vert_rings[r][un], vert_rings[r + 1][un], vert_rings[r + 1][u])
                )
                f.material_index = mat_idx
                created.append(f)
            except ValueError:
                pass
    return created


def add_thick_band_along_segment(
    bm: bmesh.types.BMesh,
    p0: Vector,
    p1: Vector,
    r0: float,
    r1: float,
    n_seg: int,
    mat_idx: int,
    arc_start: float = 0.0,
    arc_end: float = math.tau,
    closed_u: bool = True,
    n_rings: int = 3,
    normal_hint: Vector | None = None,
) -> None:
    axis = p1 - p0
    length = axis.length
    if length < 1e-4:
        return
    z_dir = axis / length
    ref = normal_hint if normal_hint is not None else Vector((0.0, 0.0, 1.0))
    if abs(z_dir.dot(ref)) > 0.92:
        ref = Vector((0.0, -1.0, 0.0))
    x_dir = ref.cross(z_dir).normalized()
    y_dir = z_dir.cross(x_dir).normalized()

    rings: list[list[Vector]] = []
    for ri in range(n_rings):
        t = ri / max(1, n_rings - 1)
        center = p0.lerp(p1, t)
        rad = r0 + t * (r1 - r0)
        pts: list[Vector] = []
        count = n_seg if closed_u else n_seg + 1
        for ui in range(count):
            u = ui / max(1, n_seg)
            ang = arc_start + u * (arc_end - arc_start)
            pts.append(center + (x_dir * math.cos(ang) + y_dir * math.sin(ang)) * rad)
        rings.append(pts)
    add_lofted_ring_shell(bm, rings, [mat_idx] * (n_rings - 1), closed_u=closed_u)


def add_rivet(bm: bmesh.types.BMesh, pos: Vector, radius: float, mat_idx: int = 1) -> None:
    mat = Matrix.Translation(pos)
    ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=radius, matrix=mat)
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def add_box_oriented(
    bm: bmesh.types.BMesh,
    center: Vector,
    size_xyz: tuple[float, float, float],
    normal_front: Vector,
    mat_idx: int,
) -> None:
    up = Vector((0.0, 0.0, 1.0))
    fwd = normal_front.normalized()
    right = up.cross(fwd).normalized()
    up_o = fwd.cross(right).normalized()
    rot = Matrix((right, fwd, up_o)).transposed().to_4x4()
    scale = Matrix.Diagonal((size_xyz[0], size_xyz[1], size_xyz[2], 1.0))
    mat = Matrix.Translation(center) @ rot @ scale
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def solidify_and_smooth(obj: bpy.types.Object, thickness: float = 0.008) -> None:
    sol = obj.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = thickness
    sol.offset = 1.0
    sol.use_rim = True
    apply_modifier(obj, sol.name)


# ---------------------------------------------------------------------------
# Option 1 — Modular Rigid Bone-Parented Plate Armor
# ---------------------------------------------------------------------------


def bone_parent_exact(piece: bpy.types.Object, arm: bpy.types.Object, bone_name: str) -> float:
    """Parent piece rigidly to bone tail, preserving exact pre-parent world transform."""
    bpy.context.view_layer.update()
    pre_world = piece.matrix_world.copy()
    pb = arm.pose.bones[bone_name]
    pmat = arm.matrix_world @ pb.matrix @ Matrix.Translation((0.0, pb.length, 0.0))
    piece.parent = arm
    piece.parent_type = "BONE"
    piece.parent_bone = bone_name
    piece.matrix_parent_inverse = pmat.inverted()
    piece.matrix_basis = pre_world
    bpy.context.view_layer.update()
    delta = (piece.matrix_world.translation - pre_world.translation).length
    if delta > 1e-3:
        print(f"  [WARN] bone_parent_exact deviation on {piece.name} -> {bone_name}: {delta:.5f}m")
    return delta


def build_option1_modular_plate(
    arm: bpy.types.Object,
    anatomy: dict,
) -> list[bpy.types.Object]:
    """Build 5 crisp rigid bone-parented plate armor pieces:
    - Mod_Cuirass (Chest)
    - Mod_Pauldron_L / Mod_Pauldron_R (LeftUpperArm / RightUpperArm)
    - Mod_Bracer_L / Mod_Bracer_R (LeftLowerArm / RightLowerArm)
    """
    mats = get_materials("placas")
    slices = anatomy["slices"]
    bones = anatomy["bones"]
    radii = anatomy["radii"]
    h_scale = anatomy["height"] / 1.85
    sh_x = anatomy["shoulder_half_x"]

    pieces: list[bpy.types.Object] = []

    # 1. Mod_Cuirass (Spine..Neck)
    bm = bmesh.new()
    z_lo = anatomy["spine_z"] - 0.05 * (anatomy["chest_z"] - anatomy["spine_z"])
    z_hi = anatomy["neck_z"] - 0.015 * h_scale
    n_rings = 14
    n_seg = 32
    rings: list[list[Vector]] = []
    ring_mats: list[int] = []
    for ri in range(n_rings):
        t = ri / (n_rings - 1)
        z = z_lo + t * (z_hi - z_lo)
        s = sample_slice(slices, z)
        # Flared fauld bottom, sculpted chest ridge mid-high, raised collar top
        flare = 0.022 * h_scale * max(0.0, 1.0 - t * 4.5)
        pad_x = (0.026 * h_scale) + flare
        pad_f = (0.036 * h_scale) + flare
        pad_b = (0.024 * h_scale) + flare
        ridge = (0.026 * h_scale) * math.sin(max(0.0, min(1.0, (t - 0.15) / 0.72)) * math.pi)
        # Slight waist taper around t=0.22
        waist_pinch = -0.008 * h_scale * math.exp(-((t - 0.20) / 0.10) ** 2)
        if ri == n_rings - 1:
            # High gorget neck taper
            s["rx"] *= 0.66
            s["ry_front"] *= 0.76
            s["ry_back"] *= 0.74
        elif ri == n_rings - 2:
            s["rx"] *= 0.86
            s["ry_front"] *= 0.90
            s["ry_back"] *= 0.88
        pts = [
            torso_point(
                s,
                (ui / n_seg) * math.tau,
                pad_x=pad_x + waist_pinch,
                pad_front=pad_f + waist_pinch,
                pad_back=pad_b + waist_pinch,
                ridge=ridge,
            )
            for ui in range(n_seg)
        ]
        rings.append(pts)
        # Material stripes: gold waist trim, gunmetal fauld, steel cuirass, gold collar
        if ri == 0 or ri == 3 or ri == n_rings - 2:
            ring_mats.append(1)  # gold trim
        elif ri in (1, 2):
            ring_mats.append(2)  # dark steel fauld
        elif ri == n_rings - 3:
            ring_mats.append(2)  # dark gorget
        else:
            ring_mats.append(0)  # polished steel
    add_lofted_ring_shell(bm, rings, ring_mats, closed_u=True)

    # Front chest crest medallion + vertical gold spine trim
    mid_s = sample_slice(slices, z_lo + 0.68 * (z_hi - z_lo))
    med_pos = torso_point(mid_s, 1.5 * math.pi, pad_front=0.056 * h_scale)
    add_rivet(bm, med_pos, 0.024 * h_scale, mat_idx=1)
    for rt in (0.38, 0.50, 0.62, 0.78):
        rs = sample_slice(slices, z_lo + rt * (z_hi - z_lo))
        add_box_oriented(
            bm,
            torso_point(rs, 1.5 * math.pi, pad_front=0.048 * h_scale),
            (0.014 * h_scale, 0.010 * h_scale, 0.042 * h_scale),
            Vector((0.0, -1.0, 0.0)),
            mat_idx=1,
        )
    # Waist buckle front
    ws = sample_slice(slices, z_lo + 0.22 * (z_hi - z_lo))
    add_box_oriented(
        bm,
        torso_point(ws, 1.5 * math.pi, pad_front=0.036 * h_scale),
        (0.058 * h_scale, 0.018 * h_scale, 0.042 * h_scale),
        Vector((0.0, -1.0, 0.0)),
        mat_idx=1,
    )

    cuirass = finalize_bmesh("Mod_Cuirass", bm, mats)
    solidify_and_smooth(cuirass, thickness=0.009 * h_scale)
    bone_parent_exact(cuirass, arm, "Chest")
    pieces.append(cuirass)

    # 2. Mod_Pauldron_L & Mod_Pauldron_R (snug symmetrical dome caps wrapping shoulder joint)
    for side, tag, ua_bone in [(1.0, "L", "LeftUpperArm"), (-1.0, "R", "RightUpperArm")]:
        bm = bmesh.new()
        p0, p1 = bones[ua_bone]
        arm_dir = (p1 - p0).normalized()
        arm_len = (p1 - p0).length
        base_r = radii[ua_bone] + 0.016 * h_scale
        # Symmetrical outward + upward shoulder direction
        out_dir = Vector((side * 0.90, -0.15, 0.40)).normalized()
        for k in range(3):
            t0 = -0.04 + k * 0.13
            t1 = t0 + 0.16
            sp0 = p0 + arm_dir * (t0 * arm_len) + Vector((0.0, 0.0, 0.014 * h_scale * (1.0 - 0.35 * k)))
            sp1 = p0 + arm_dir * (t1 * arm_len) + Vector((0.0, 0.0, 0.005 * h_scale * (1.0 - 0.35 * k)))
            r_top = base_r * (1.16 - 0.06 * k)
            r_bot = base_r * (1.08 - 0.06 * k)
            mat_i = 0 if k % 2 == 0 else 2
            add_thick_band_along_segment(
                bm,
                sp0,
                sp1,
                r_top,
                r_bot,
                n_seg=16,
                mat_idx=mat_i,
                arc_start=-math.pi * 0.62,
                arc_end=math.pi * 0.62,
                closed_u=False,
                n_rings=3,
                normal_hint=out_dir,
            )
            if k in (0, 2):
                add_thick_band_along_segment(
                    bm,
                    sp1 - arm_dir * (0.014 * h_scale),
                    sp1 + arm_dir * (0.006 * h_scale),
                    r_bot * 1.04,
                    r_bot * 1.04,
                    n_seg=16,
                    mat_idx=1,
                    arc_start=-math.pi * 0.62,
                    arc_end=math.pi * 0.62,
                    closed_u=False,
                    n_rings=2,
                    normal_hint=out_dir,
                )
            riv_pos = sp0.lerp(sp1, 0.5) + out_dir * (0.5 * (r_top + r_bot) + 0.005 * h_scale)
            add_rivet(bm, riv_pos, 0.007 * h_scale, mat_idx=1)

        pauldron = finalize_bmesh(f"Mod_Pauldron_{tag}", bm, mats)
        solidify_and_smooth(pauldron, thickness=0.007 * h_scale)
        bone_parent_exact(pauldron, arm, ua_bone)
        pieces.append(pauldron)

    # 3. Mod_Bracer_L & Mod_Bracer_R (sleek fitted vambraces)
    for side, tag, la_bone, hand_bone in [
        (1.0, "L", "LeftLowerArm", "LeftHand"),
        (-1.0, "R", "RightLowerArm", "RightHand"),
    ]:
        bm = bmesh.new()
        p0, _ = bones[la_bone]
        p1, _ = bones[hand_bone]
        arm_len = (p1 - p0).length
        axis = (p1 - p0).normalized()
        bp0 = p0 + axis * (0.24 * arm_len)
        bp1 = p0 + axis * (0.82 * arm_len)
        r_hi = radii[la_bone] * 1.06 + 0.006 * h_scale
        r_lo = max(0.026 * h_scale, radii[la_bone] * 0.86 + 0.005 * h_scale)
        add_thick_band_along_segment(
            bm, bp0, bp1, r_hi, r_lo, n_seg=20, mat_idx=0, closed_u=True, n_rings=5
        )
        # Gold cuff trims
        add_thick_band_along_segment(
            bm, bp0, bp0 + axis * (0.016 * h_scale), r_hi + 0.004 * h_scale, r_hi + 0.003 * h_scale,
            n_seg=20, mat_idx=1, closed_u=True, n_rings=2,
        )
        add_thick_band_along_segment(
            bm, bp1 - axis * (0.016 * h_scale), bp1, r_lo + 0.003 * h_scale, r_lo + 0.004 * h_scale,
            n_seg=20, mat_idx=1, closed_u=True, n_rings=2,
        )
        bracer = finalize_bmesh(f"Mod_Bracer_{tag}", bm, mats)
        solidify_and_smooth(bracer, thickness=0.005 * h_scale)
        bone_parent_exact(bracer, arm, la_bone)
        pieces.append(bracer)

    return pieces


# ---------------------------------------------------------------------------
# Option 2 — Auto-Fit Skinned Armor (Envelope + Shrinkwrap + Solidify + Weight Transfer)
# ---------------------------------------------------------------------------


def build_option2_skinned_armor(
    arm: bpy.types.Object,
    hero_mesh: bpy.types.Object,
    anatomy: dict,
    armor_type: str = "placas",
) -> bpy.types.Object:
    mats = get_materials(armor_type)
    slices = anatomy["slices"]
    bones = anatomy["bones"]
    radii = anatomy["radii"]
    h_scale = anatomy["height"] / 1.85

    bm = bmesh.new()

    if armor_type == "placas":
        z_lo = anatomy["hips_z"] - 0.03 * h_scale
        z_hi = anatomy["neck_z"] - 0.01 * h_scale
        n_rings = 24
        n_seg = 40
        pad_base = 0.022 * h_scale
    elif armor_type == "malha":
        z_lo = anatomy["hips_z"] - 0.16 * h_scale  # longer hauberk skirt
        z_hi = anatomy["neck_z"] - 0.01 * h_scale
        n_rings = 28
        n_seg = 40
        pad_base = 0.018 * h_scale
    else:  # couro
        z_lo = anatomy["hips_z"] - 0.08 * h_scale
        z_hi = anatomy["neck_z"] - 0.015 * h_scale
        n_rings = 24
        n_seg = 36
        pad_base = 0.018 * h_scale

    # 1. Dense torso envelope shell
    rings: list[list[Vector]] = []
    ring_mats: list[int] = []
    for ri in range(n_rings):
        t = ri / (n_rings - 1)
        z = z_lo + t * (z_hi - z_lo)
        s = sample_slice(slices, z)
        flare = 0.0
        ridge = 0.0
        if armor_type == "placas":
            flare = 0.024 * h_scale * max(0.0, 1.0 - t * 4.2)
            ridge = 0.022 * h_scale * math.sin(max(0.0, min(1.0, (t - 0.25) / 0.65)) * math.pi)
            if ri in (0, 5, n_rings - 2):
                ring_mats.append(1)  # gold trim
            elif ri in (1, 2, 3, 4, n_rings - 3):
                ring_mats.append(2)  # dark steel fauld/gorget
            else:
                ring_mats.append(0)
        elif armor_type == "malha":
            flare = 0.032 * h_scale * max(0.0, 1.0 - t * 3.0)
            if ri in (0, 1):
                ring_mats.append(1)  # bronze hem trim
            elif ri in (8, 9, 11, 12):
                ring_mats.append(2)  # dual leather waist belt
            elif ri in (n_rings - 2, n_rings - 1):
                ring_mats.append(1)  # bronze collar/gorget
            else:
                ring_mats.append(0)
        else:  # couro
            flare = 0.014 * h_scale * max(0.0, 1.0 - t * 3.5)
            if ri in (0, n_rings - 2, n_rings - 1):
                ring_mats.append(1)  # tan leather trim
            elif ri in (7, 8, 17, 18):
                ring_mats.append(2)  # dark chest/waist straps
            else:
                ring_mats.append(0)

        if ri == n_rings - 1:
            s["rx"] *= 0.72
            s["ry_front"] *= 0.80
            s["ry_back"] *= 0.78

        pts = [
            torso_point(
                s,
                (ui / n_seg) * math.tau,
                pad_x=pad_base + flare,
                pad_front=pad_base + flare,
                pad_back=pad_base + flare,
                ridge=ridge,
            )
            for ui in range(n_seg)
        ]
        rings.append(pts)
    add_lofted_ring_shell(bm, rings, ring_mats, closed_u=True)

    # 2. Snug upper-arm shoulder caps extending 0..30% down upper arms (avoids sliding onto bare biceps)
    for side, ua_bone in [(1.0, "LeftUpperArm"), (-1.0, "RightUpperArm")]:
        p0, p1 = bones[ua_bone]
        axis = (p1 - p0).normalized()
        arm_len = (p1 - p0).length
        sp0 = p0 - axis * (0.06 * arm_len)
        sp1 = p0 + axis * (0.28 * arm_len)
        r_top = radii[ua_bone] + (0.030 if armor_type == "placas" else 0.022) * h_scale
        r_bot = radii[ua_bone] + (0.020 if armor_type == "placas" else 0.016) * h_scale
        cap_mat = 1 if armor_type == "malha" else 0
        add_thick_band_along_segment(
            bm, sp0, sp1, r_top, r_bot, n_seg=20, mat_idx=cap_mat, closed_u=True, n_rings=5
        )
        # Sleeve cuff trim
        add_thick_band_along_segment(
            bm,
            sp1 - axis * (0.020 * h_scale),
            sp1,
            r_bot + 0.005 * h_scale,
            r_bot + 0.005 * h_scale,
            n_seg=20,
            mat_idx=1 if armor_type != "malha" else 2,
            closed_u=True,
            n_rings=2,
        )

    # Style-specific sculptural front accents
    if armor_type == "placas":
        mid_s = sample_slice(slices, z_lo + 0.72 * (z_hi - z_lo))
        add_rivet(bm, torso_point(mid_s, 1.5 * math.pi, pad_front=0.052 * h_scale), 0.024 * h_scale, mat_idx=1)
    elif armor_type == "malha":
        bs = sample_slice(slices, z_lo + 0.36 * (z_hi - z_lo))
        add_box_oriented(
            bm,
            torso_point(bs, 1.5 * math.pi, pad_front=0.030 * h_scale),
            (0.056 * h_scale, 0.018 * h_scale, 0.052 * h_scale),
            Vector((0.0, -1.0, 0.0)),
            mat_idx=1,
        )
    else:  # couro — 4 buckled front straps
        for bt in (0.18, 0.36, 0.56, 0.76):
            bs = sample_slice(slices, z_lo + bt * (z_hi - z_lo))
            add_box_oriented(
                bm,
                torso_point(bs, 1.5 * math.pi, pad_front=0.026 * h_scale),
                (0.145 * h_scale, 0.012 * h_scale, 0.022 * h_scale),
                Vector((0.0, -1.0, 0.0)),
                mat_idx=2,
            )
            add_box_oriented(
                bm,
                torso_point(bs, 1.5 * math.pi, pad_front=0.032 * h_scale),
                (0.030 * h_scale, 0.010 * h_scale, 0.028 * h_scale),
                Vector((0.0, -1.0, 0.0)),
                mat_idx=1,
            )

    armor_obj = finalize_bmesh(f"Skinned_{armor_type}", bm, mats)

    # 3. Outside Shrinkwrap -> Smooth -> Safety Outside Shrinkwrap -> Solidify
    sw1 = armor_obj.modifiers.new("Shrinkwrap1", "SHRINKWRAP")
    sw1.target = hero_mesh
    sw1.wrap_method = "NEAREST_SURFACEPOINT"
    sw1.wrap_mode = "OUTSIDE_SURFACE"
    sw1.offset = 0.018 * h_scale
    apply_modifier(armor_obj, sw1.name)

    sm = armor_obj.modifiers.new("SmoothEnvelope", "SMOOTH")
    sm.factor = 0.5
    sm.iterations = 5
    apply_modifier(armor_obj, sm.name)

    sw2 = armor_obj.modifiers.new("Shrinkwrap2", "SHRINKWRAP")
    sw2.target = hero_mesh
    sw2.wrap_method = "NEAREST_SURFACEPOINT"
    sw2.wrap_mode = "OUTSIDE_SURFACE"
    sw2.offset = 0.015 * h_scale
    apply_modifier(armor_obj, sw2.name)

    solidify_and_smooth(armor_obj, thickness=0.010 * h_scale)

    # 4. Automated Skin Weight Transfer from hero_mesh
    dt = armor_obj.modifiers.new("DataTransferWeights", "DATA_TRANSFER")
    dt.object = hero_mesh
    dt.use_vert_data = True
    dt.data_types_verts = {"VGROUP_WEIGHTS"}
    dt.vert_mapping = "POLYINTERP_NEAREST"
    select_only([armor_obj], active=armor_obj)
    bpy.ops.object.datalayout_transfer(modifier=dt.name)
    apply_modifier(armor_obj, dt.name)

    # Limit to 4 bone influences & normalize
    bpy.ops.object.mode_set(mode="OBJECT")
    select_only([armor_obj], active=armor_obj)
    if armor_obj.vertex_groups:
        bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

    # Parent to armature + Armature modifier
    armor_obj.parent = arm
    armor_obj.matrix_parent_inverse = arm.matrix_world.inverted()
    am = armor_obj.modifiers.new("Armature", "ARMATURE")
    am.object = arm

    return armor_obj


def export_skinned_glb(arm: bpy.types.Object, armor_obj: bpy.types.Object, out_path: Path) -> int:
    select_only([arm, armor_obj], active=armor_obj)
    try:
        bpy.ops.export_scene.gltf(
            filepath=str(out_path),
            use_selection=True,
            export_format="GLB",
            export_skins=True,
            export_animations=False,
            export_yup=True,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
        )
    except TypeError:
        bpy.ops.export_scene.gltf(
            filepath=str(out_path),
            use_selection=True,
            export_format="GLB",
            export_skins=True,
            export_animations=False,
            export_yup=True,
        )
    return out_path.stat().st_size if out_path.exists() else 0


# ---------------------------------------------------------------------------
# Combat Pose Transfer
# ---------------------------------------------------------------------------


def reset_pose(arm: bpy.types.Object) -> None:
    for pb in arm.pose.bones:
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()


def apply_combat_pose(arm: bpy.types.Object, hero_id: str) -> dict:
    """Import previews/animacoes/<hero>.glb (57 EMPTY nodes + 48-slot actions) and apply
    the peak-swing combat pose to `arm` using world-space direction swing (immune to axis roll)."""
    anim_path = ANIMS_DIR / f"{hero_id}.glb"
    before_objs = set(bpy.data.objects)
    before_actions = set(bpy.data.actions)

    bpy.ops.import_scene.gltf(filepath=str(anim_path))
    bpy.context.view_layer.update()

    new_objs = [o for o in bpy.data.objects if o not in before_objs]
    new_actions = [a for a in bpy.data.actions if a not in before_actions]
    empty_by_base: dict[str, bpy.types.Object] = {}
    for o in new_objs:
        if o.type == "EMPTY":
            base = o.name.split(".")[0]
            empty_by_base[base] = o

    if not empty_by_base or not new_actions:
        remove_objects(new_objs)
        return {"action": None, "frame": 0, "arm_delta_deg": 0.0}

    chosen = None
    for preferred in ("atacar_heavy_2h", "atacar_sword_1h", "atacar_axe", "atacar"):
        chosen = next((a for a in new_actions if a.name == preferred), None)
        if chosen:
            break
    if chosen is None:
        chosen = next((a for a in new_actions if a.name.startswith("atacar")), new_actions[0])

    # Bind each EMPTY to its matching action slot in Blender 5.3
    for bn, eobj in empty_by_base.items():
        if eobj.animation_data is None:
            eobj.animation_data_create()
        eobj.animation_data.action = chosen
        if hasattr(chosen, "slots") and len(chosen.slots) > 0:
            slot = next((s for s in chosen.slots if s.name_display == bn), None)
            if slot is not None:
                eobj.animation_data.action_slot = slot

    # Find peak arm-lift frame across the clip
    rest_ru_dir = (arm.pose.bones["RightUpperArm"].tail - arm.pose.bones["RightUpperArm"].head).normalized()
    f0, f1 = int(round(chosen.frame_range[0])), int(round(chosen.frame_range[1]))
    best_frame = f0
    best_angle = -1.0
    for f in range(f0, f1 + 1, max(1, (f1 - f0) // 12)):
        bpy.context.scene.frame_set(f)
        bpy.context.view_layer.update()
        e_ru = empty_by_base.get("RightUpperArm")
        e_rl = empty_by_base.get("RightLowerArm")
        if e_ru and e_rl:
            adir = (e_rl.matrix_world.translation - e_ru.matrix_world.translation).normalized()
            ang = math.degrees(math.acos(max(-1.0, min(1.0, rest_ru_dir.dot(adir)))))
            if ang > best_angle:
                best_angle = ang
                best_frame = f

    bpy.context.scene.frame_set(best_frame)
    bpy.context.view_layer.update()

    # Apply top-down world-space direction swing onto arm pose bones
    chain = [
        ("Spine", "Chest"),
        ("Chest", "Neck"),
        ("Neck", "Head"),
        ("LeftUpperArm", "LeftLowerArm"),
        ("LeftLowerArm", "LeftHand"),
        ("RightUpperArm", "RightLowerArm"),
        ("RightLowerArm", "RightHand"),
        ("LeftUpperLeg", "LeftLowerLeg"),
        ("RightUpperLeg", "RightLowerLeg"),
    ]
    for parent_bn, child_bn in chain:
        e_p = empty_by_base.get(parent_bn)
        e_c = empty_by_base.get(child_bn)
        pb = arm.pose.bones.get(parent_bn)
        if not e_p or not e_c or not pb:
            continue
        target_vec = e_c.matrix_world.translation - e_p.matrix_world.translation
        if target_vec.length < 1e-4:
            continue
        target_dir = (arm.matrix_world.to_3x3().inverted() @ target_vec).normalized()
        curr_dir = (pb.tail - pb.head).normalized()
        q_world_delta = curr_dir.rotation_difference(target_dir)
        # Convert world/armature delta into pose bone local matrix
        head_pos = pb.head.copy()
        new_rot = q_world_delta.to_matrix() @ pb.matrix.to_3x3()
        new_mat = new_rot.to_4x4()
        new_mat.translation = head_pos
        pb.matrix = new_mat
        bpy.context.view_layer.update()

    after_dir = (arm.pose.bones["RightUpperArm"].tail - arm.pose.bones["RightUpperArm"].head).normalized()
    arm_delta_deg = round(math.degrees(math.acos(max(-1.0, min(1.0, rest_ru_dir.dot(after_dir))))), 1)
    info = {"action": chosen.name, "frame": best_frame, "arm_delta_deg": arm_delta_deg}

    remove_objects(new_objs)
    for a in new_actions:
        if a.users == 0:
            bpy.data.actions.remove(a)
    bpy.context.view_layer.update()
    return info


# ---------------------------------------------------------------------------
# Quantitative Clipping Metric
# ---------------------------------------------------------------------------


def measure_clipping(
    hero_mesh: bpy.types.Object,
    armor_objs: list[bpy.types.Object],
    arm: bpy.types.Object,
    anatomy: dict,
) -> dict:
    """Measure % of covered torso hero vertices poking outside the armor surface."""
    depsgraph = bpy.context.evaluated_depsgraph_get()

    # Build combined BVH of armor in world space
    all_verts: list[Vector] = []
    all_polys: list[tuple[int, int, int]] = []
    for obj in armor_objs:
        ev = obj.evaluated_get(depsgraph)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        offset = len(all_verts)
        mw = ev.matrix_world
        all_verts.extend(mw @ v.co for v in me.vertices)
        for tri in me.loop_triangles:
            all_polys.append((offset + tri.vertices[0], offset + tri.vertices[1], offset + tri.vertices[2]))
        ev.to_mesh_clear()

    if not all_polys:
        return {"covered_pct": 0.0, "clip_pct": 0.0, "sampled": 0, "covered": 0, "clipping": 0}

    bvh = BVHTree.FromPolygons(all_verts, all_polys)

    # Current-pose spine segment axis
    spine_h = arm.matrix_world @ arm.pose.bones["Spine"].head
    chest_t = arm.matrix_world @ arm.pose.bones["Chest"].tail
    seg = chest_t - spine_h
    seg_len = max(1e-4, seg.length)
    seg_dir = seg / seg_len
    sh_x_lim = anatomy["shoulder_half_x"] * 0.85

    # Sample front & lateral torso vertices only (exclude distant capes/weapons behind back)
    ev_hero = hero_mesh.evaluated_get(depsgraph)
    h_me = ev_hero.to_mesh()
    h_mw = ev_hero.matrix_world
    sampled = 0
    covered = 0
    clipping = 0
    step = max(1, len(h_me.vertices) // 6000)
    for idx in range(0, len(h_me.vertices), step):
        v = h_mw @ h_me.vertices[idx].co
        d = v - spine_h
        proj = d.dot(seg_dir)
        t = proj / seg_len
        if t < 0.0 or t > 0.92:
            continue
        axis_pt = spine_h + seg_dir * proj
        radial = v - axis_pt
        r_dist = radial.length
        if r_dist < 0.03 or r_dist > sh_x_lim * 0.98:
            continue
        sampled += 1
        ray_dir = radial / r_dist
        hit_loc, _hit_norm, _hit_idx, hit_dist = bvh.ray_cast(axis_pt, ray_dir, r_dist + 0.14)
        if hit_loc is not None:
            covered += 1
            if hit_dist < r_dist - 0.004:
                clipping += 1
    ev_hero.to_mesh_clear()

    return {
        "sampled": sampled,
        "covered": covered,
        "clipping": clipping,
        "covered_pct": round(100.0 * covered / max(1, sampled), 1),
        "clip_pct": round(100.0 * clipping / max(1, covered), 1),
    }


# ---------------------------------------------------------------------------
# Studio Lighting & EEVEE Rendering
# ---------------------------------------------------------------------------


def setup_studio(anatomy: dict) -> tuple[bpy.types.Object, bpy.types.Object]:
    scene = bpy.context.scene
    # Detect EEVEE identifier for Blender 5.x
    engines = [e.identifier for e in scene.render.bl_rna.properties["engine"].enum_items]
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 24
    scene.render.resolution_x = RENDER_W
    scene.render.resolution_y = RENDER_H
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False

    # Dark studio background (#141820)
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_rgba("#141820")
        bg.inputs["Strength"].default_value = 1.0

    # Color management
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"
    scene.view_settings.exposure = 0.05

    h = anatomy["height"]
    h_scale = h / 1.85
    z_mid = anatomy["z_min"] + h * 0.56

    # Subtle floor shadow plane
    bpy.ops.mesh.primitive_plane_add(size=8.0, location=(0.0, 0.0, anatomy["z_min"]))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    fm = bpy.data.materials.new("FloorMat")
    fm.use_nodes = True
    fbsdf = fm.node_tree.nodes.get("Principled BSDF")
    fbsdf.inputs["Base Color"].default_value = hex_to_rgba("#1b212b")
    fbsdf.inputs["Roughness"].default_value = 0.85
    floor.data.materials.append(fm)

    # 3-point lighting oriented toward front (-Y)
    def add_area(name: str, loc: tuple[float, float, float], target: Vector, energy: float, color: str, size: float) -> bpy.types.Object:
        ldata = bpy.data.lights.new(name, type="AREA")
        ldata.energy = energy
        ldata.color = hex_to_rgba(color)[:3]
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        bpy.context.collection.objects.link(lobj)
        lobj.location = loc
        direction = target - lobj.location
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lobj

    target = Vector((0.0, 0.0, z_mid))
    add_area("KeyLight", (-1.8 * h_scale, -2.2 * h_scale, z_mid + 1.5 * h_scale), target, 170.0 * h_scale * h_scale, "#fff0dc", 2.2)
    add_area("FillLight", (2.2 * h_scale, -1.8 * h_scale, z_mid + 0.6 * h_scale), target, 85.0 * h_scale * h_scale, "#d4e6ff", 2.6)
    add_area("RimLight", (1.2 * h_scale, 2.4 * h_scale, z_mid + 1.3 * h_scale), target, 165.0 * h_scale * h_scale, "#9fc4ff", 1.8)

    # Camera at negative Y (hero faces -Y -> 3/4 front view!)
    cdata = bpy.data.cameras.new("StudioCam")
    cdata.lens = 52.0
    cam = bpy.data.objects.new("StudioCam", cdata)
    bpy.context.collection.objects.link(cam)
    cam.location = (-0.78 * h_scale, -2.35 * h_scale, z_mid + 0.08 * h_scale)
    look_target = Vector((0.0, 0.0, z_mid + 0.04 * h_scale))
    cam.rotation_euler = (look_target - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    return cam, floor


def render_to(out_path: Path) -> None:
    bpy.context.scene.render.filepath = str(out_path)
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
# Main Experiment Loop
# ---------------------------------------------------------------------------


def run_experiment() -> dict:
    ensure_dirs()
    results: dict = {"heroes": {}, "archetypes": {}}

    for hero_id in HEROES:
        print(f"\n=== [{hero_id.upper()}] ===")
        arm, hero_mesh, _helpers = import_hero(hero_id)
        anatomy = measure_hero_anatomy(hero_mesh, arm)
        setup_studio(anatomy)
        print(
            f"  height={anatomy['height']:.2f}m hips={anatomy['hips_z']:.2f} "
            f"spine={anatomy['spine_z']:.2f} chest={anatomy['chest_z']:.2f} neck={anatomy['neck_z']:.2f} "
            f"sh_x={anatomy['shoulder_half_x']:.2f} radii={ {k: round(v,3) for k,v in anatomy['radii'].items()} }"
        )

        h_res: dict = {
            "height_m": round(anatomy["height"], 3),
            "hero_tris": count_tris([hero_mesh]),
            "opt1": {},
            "opt2": {},
        }

        # 1. Render Original (Rest)
        render_to(RENDERS_DIR / f"{hero_id}_orig_rest.png")

        # 2. Build & Render Option 1 (Modular Rigid Plate)
        opt1_pieces = build_option1_modular_plate(arm, anatomy)
        h_res["opt1"]["tris"] = count_tris(opt1_pieces)
        h_res["opt1"]["pieces"] = len(opt1_pieces)
        h_res["opt1"]["rest_clip"] = measure_clipping(hero_mesh, opt1_pieces, arm, anatomy)
        render_to(RENDERS_DIR / f"{hero_id}_opt1_rest.png")

        # Combat pose on Option 1
        pose_info = apply_combat_pose(arm, hero_id)
        h_res["combat_pose"] = pose_info
        h_res["opt1"]["combat_clip"] = measure_clipping(hero_mesh, opt1_pieces, arm, anatomy)
        render_to(RENDERS_DIR / f"{hero_id}_opt1_combat.png")

        # Reset pose & remove Option 1
        reset_pose(arm)
        remove_objects(opt1_pieces)

        # 3. Build & Render Option 2 (Auto-Fit Skinned Plate)
        opt2_plate = build_option2_skinned_armor(arm, hero_mesh, anatomy, armor_type="placas")
        h_res["opt2"]["tris"] = count_tris([opt2_plate])
        h_res["opt2"]["rest_clip"] = measure_clipping(hero_mesh, [opt2_plate], arm, anatomy)
        glb_size = export_skinned_glb(arm, opt2_plate, GLBS_DIR / f"{hero_id}_placas.glb")
        h_res["opt2"]["glb_kb"] = round(glb_size / 1024.0, 1)
        render_to(RENDERS_DIR / f"{hero_id}_opt2_rest.png")

        # Combat pose on Option 2
        pose_info_2 = apply_combat_pose(arm, hero_id)
        h_res["opt2"]["combat_clip"] = measure_clipping(hero_mesh, [opt2_plate], arm, anatomy)
        render_to(RENDERS_DIR / f"{hero_id}_opt2_combat.png")

        print(
            f"  OPT1: tris={h_res['opt1']['tris']} rest_clip={h_res['opt1']['rest_clip']['clip_pct']}% "
            f"combat_clip={h_res['opt1']['combat_clip']['clip_pct']}% (cov {h_res['opt1']['rest_clip']['covered_pct']}%)"
        )
        print(
            f"  OPT2: tris={h_res['opt2']['tris']} glb={h_res['opt2']['glb_kb']}KB "
            f"rest_clip={h_res['opt2']['rest_clip']['clip_pct']}% "
            f"combat_clip={h_res['opt2']['combat_clip']['clip_pct']}% (cov {h_res['opt2']['rest_clip']['covered_pct']}%) "
            f"pose={pose_info_2['action']}@{pose_info_2['frame']} ({pose_info_2['arm_delta_deg']}°)"
        )

        # 4. Bonus: 3 armor types on archetypes (couro, malha; placas already rendered!)
        if hero_id in ARCHETYPE_HEROES:
            reset_pose(arm)
            remove_objects([opt2_plate])
            arch_entry: dict = {"placas": {"glb_kb": h_res["opt2"]["glb_kb"], "tris": h_res["opt2"]["tris"]}}
            shutil.copy2(
                RENDERS_DIR / f"{hero_id}_opt2_rest.png",
                RENDERS_DIR / f"{hero_id}_arch_placas.png",
            )
            for atype in ("couro", "malha"):
                aobj = build_option2_skinned_armor(arm, hero_mesh, anatomy, armor_type=atype)
                a_tris = count_tris([aobj])
                a_clip = measure_clipping(hero_mesh, [aobj], arm, anatomy)
                render_to(RENDERS_DIR / f"{hero_id}_arch_{atype}.png")
                arch_entry[atype] = {"tris": a_tris, "rest_clip": a_clip}
                print(f"  ARCH {atype}: tris={a_tris} clip={a_clip['clip_pct']}%")
                remove_objects([aobj])
            results["archetypes"][hero_id] = arch_entry

        results["heroes"][hero_id] = h_res

    results_path = OUT_DIR / "results.json"
    results_path.write_text(json.dumps(results, indent=2, ensure_ascii=False))
    print(f"\nSaved metrics to {results_path}")
    return results


# ---------------------------------------------------------------------------
# Contact Sheet Assembly (PIL)
# ---------------------------------------------------------------------------

SHEET_BUILDER_CODE = r"""
import json, pathlib
from PIL import Image, ImageDraw, ImageFont

OUT = pathlib.Path("/Volumes/SSD/Projects/zombicide/previews/pipeline/armor_experiment")
RENDERS = OUT / "renders"
RESULTS = json.loads((OUT / "results.json").read_text())

HEROES = ["ann", "baldric", "clovis", "nelly", "samson", "silas"]
HERO_DISPLAY = {"ann":"Ann","baldric":"Baldric","clovis":"Clovis","nelly":"Nelly","samson":"Samson","silas":"Silas"}

def load_font(size):
    for p in ("/System/Library/Fonts/Helvetica.ttc", "/System/Library/Fonts/SFNSDisplay.ttf", "/Library/Fonts/Arial.ttf"):
        if pathlib.Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()

F_TITLE = load_font(34)
F_SUB = load_font(20)
F_HEAD = load_font(22)
F_CELL = load_font(18)

def make_sheet(title, subtitle, col_headers, rows, out_name, cell_w=420, cell_h=498):
    pad = 16
    banner_h = 92
    col_h = 44
    n_cols = len(col_headers)
    n_rows = len(rows)
    w = pad + n_cols * (cell_w + pad)
    h = banner_h + col_h + pad + n_rows * (cell_h + pad)
    canvas = Image.new("RGB", (w, h), (15, 19, 27))
    draw = ImageDraw.Draw(canvas)

    draw.text((pad, 16), title, fill=(242, 238, 228), font=F_TITLE)
    draw.text((pad, 56), subtitle, fill=(164, 178, 198), font=F_SUB)

    for ci, ch in enumerate(col_headers):
        cx = pad + ci * (cell_w + pad)
        draw.rectangle([cx, banner_h, cx + cell_w, banner_h + col_h - 6], fill=(28, 35, 48))
        draw.text((cx + 12, banner_h + 7), ch, fill=(228, 200, 128), font=F_HEAD)

    for ri, row in enumerate(rows):
        ry = banner_h + col_h + pad + ri * (cell_h + pad)
        for ci, (img_path, label, metric) in enumerate(row):
            cx = pad + ci * (cell_w + pad)
            im = Image.open(img_path).convert("RGB").resize((cell_w, cell_h), Image.Resampling.LANCZOS)
            canvas.paste(im, (cx, ry))
            # Top & bottom translucent-like dark strips
            draw.rectangle([cx, ry, cx + cell_w, ry + 34], fill=(10, 13, 19))
            draw.text((cx + 10, ry + 6), label, fill=(245, 243, 236), font=F_CELL)
            if metric:
                draw.rectangle([cx, ry + cell_h - 32, cx + cell_w, ry + cell_h], fill=(10, 13, 19))
                draw.text((cx + 10, ry + cell_h - 26), metric, fill=(162, 214, 185), font=F_CELL)
            draw.rectangle([cx, ry, cx + cell_w, ry + cell_h], outline=(48, 59, 78), width=2)

    canvas.save(OUT / out_name, optimize=True)
    print("Wrote", OUT / out_name)

# Sheet 1: Rest 6x3
rows1 = []
for h in HEROES:
    hr = RESULTS["heroes"][h]
    hm = hr["height_m"]
    rows1.append([
        (RENDERS / f"{h}_orig_rest.png", f"{HERO_DISPLAY[h]} ({hm:.2f}m) — Original", f"{hr['hero_tris']:,} tris"),
        (RENDERS / f"{h}_opt1_rest.png", f"{HERO_DISPLAY[h]} — Opção 1 (Modular Rígida)", f"{hr['opt1']['tris']:,} tris | clip {hr['opt1']['rest_clip']['clip_pct']}% | cov {hr['opt1']['rest_clip']['covered_pct']}%"),
        (RENDERS / f"{h}_opt2_rest.png", f"{HERO_DISPLAY[h]} — Opção 2 (Auto-Fit Skinned)", f"{hr['opt2']['tris']:,} tris | {hr['opt2']['glb_kb']} KB | clip {hr['opt2']['rest_clip']['clip_pct']}%"),
    ])
make_sheet(
    "Vigília de Cinzas — Experimento de Armaduras (Pose de Repouso)",
    "6 Heróis reais (Hunyuan3D-2.1) · Original vs Opção 1 (Peças Rígidas nos Ossos) vs Opção 2 (Shrinkwrap + Weight Transfer)",
    ["Original (Sem Armadura)", "Opção 1: Modular Rígida (5 peças)", "Opção 2: Auto-Fit Skinned (GLB)"],
    rows1,
    "armor_sheet_1_rest_6heroes.png",
)

# Sheet 2: Combat 6x2
rows2 = []
for h in HEROES:
    hr = RESULTS["heroes"][h]
    cp = hr["combat_pose"]
    rows2.append([
        (RENDERS / f"{h}_opt1_combat.png", f"{HERO_DISPLAY[h]} — Opção 1 (Combate: {cp['action']})", f"braço Δ{cp['arm_delta_deg']}° | clip {hr['opt1']['combat_clip']['clip_pct']}% | cov {hr['opt1']['combat_clip']['covered_pct']}%"),
        (RENDERS / f"{h}_opt2_combat.png", f"{HERO_DISPLAY[h]} — Opção 2 (Combate: {cp['action']})", f"braço Δ{cp['arm_delta_deg']}° | clip {hr['opt2']['combat_clip']['clip_pct']}% | cov {hr['opt2']['combat_clip']['covered_pct']}%"),
    ])
make_sheet(
    "Vigília de Cinzas — Experimento de Armaduras (Pose de Combate)",
    "Mesmo frame de animação real (previews/animacoes/*.glb) · Comparação de deformação e clipping em movimento",
    ["Opção 1: Modular Rígida (Combate)", "Opção 2: Auto-Fit Skinned (Combate)"],
    rows2,
    "armor_sheet_2_combat_6heroes.png",
    cell_w=520,
    cell_h=618,
)

# Sheet 3: 3 Armor types x 3 Archetype heroes
rows3 = []
for h in ["samson", "nelly", "baldric"]:
    hr = RESULTS["heroes"][h]
    ar = RESULTS["archetypes"][h]
    rows3.append([
        (RENDERS / f"{h}_arch_couro.png", f"{HERO_DISPLAY[h]} ({hr['height_m']:.2f}m) — Armadura de Couro", f"{ar['couro']['tris']:,} tris | clip {ar['couro']['rest_clip']['clip_pct']}%"),
        (RENDERS / f"{h}_arch_malha.png", f"{HERO_DISPLAY[h]} ({hr['height_m']:.2f}m) — Cota de Malha", f"{ar['malha']['tris']:,} tris | clip {ar['malha']['rest_clip']['clip_pct']}%"),
        (RENDERS / f"{h}_arch_placas.png", f"{HERO_DISPLAY[h]} ({hr['height_m']:.2f}m) — Armadura de Placas", f"{ar['placas']['tris']:,} tris | {ar['placas']['glb_kb']} KB"),
    ])
make_sheet(
    "Vigília de Cinzas — 3 Arquétipos de Armadura (Opção 2: Auto-Fit Skinned)",
    "Samson (anão 1,37m) · Nelly (esguia 1,75m) · Baldric (mago de barba/manto 1,82m)",
    ["Armadura de Couro", "Cota de Malha", "Armadura de Placas"],
    rows3,
    "armor_sheet_3_types_archetypes.png",
)
"""


def build_contact_sheets() -> None:
    helper = OUT_DIR / "_build_sheets.py"
    helper.write_text(SHEET_BUILDER_CODE)
    try:
        import PIL  # noqa: F401
        subprocess.check_call([sys.executable, str(helper)])
    except Exception:
        uv_bin = shutil.which("uv") or "/Users/kaiquefarias/.local/bin/uv"
        subprocess.check_call([uv_bin, "run", "--with", "pillow", "python", str(helper)])


if __name__ == "__main__":
    run_experiment()
    build_contact_sheets()
    print("\nALL DONE!")
