"""Shared Blender 5.3 style kit for Zombicide 3D characters, zombies, and creatures.

Mirrors tools/blender-outskirts/style_kit.py so all character/zombie creation and
QA scripts share:
  - Unified dark medieval color palette (survivors, undead, abominations, blood/grime).
  - PBR weathering/dirt/blood shader helpers + Cycles AO bake.
  - Standardized multi-angle studio + game isometric camera rigs.
  - Skeleton, socket, weight-influence, and per-frame animation artifact telemetry.
"""

from __future__ import annotations

import json
import math
import os
import sys
from typing import Any, Sequence

import bpy
from mathutils import Vector

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

ARCHETYPES_PATH = os.path.join(_THIS_DIR, "archetypes.json")

# Shared dark medieval desaturated palette grounded in Zombicide: Black Plague
CHARACTER_PALETTE: dict[str, str] = {
    # Skin & undead flesh
    "skin_warm": "#b58561",
    "skin_weathered": "#946a4d",
    "flesh_undead_pale": "#8b8373",
    "flesh_undead_bruised": "#5d534a",
    "flesh_abomination": "#9f8772",
    # Hair & beard
    "hair_grey_white": "#c7c3ba",
    "hair_dark": "#231e1b",
    # Leather, cloth & armor
    "leather_dark": "#2d231d",
    "leather_worn": "#4a382c",
    "cloth_slate_blue": "#3f4558",
    "cloth_tattered_olive": "#4c5043",
    "cloth_dark_cloak": "#23252a",
    "iron_forged": "#3a3e44",
    "steel_worn": "#616770",
    "bone_aged": "#afa592",
    # Weathering, grime & blood
    "mud_grime": "#2f261e",
    "blood_dried": "#4d1212",
    "blood_fresh": "#8f1515",
    # Studio backdrop (neutral dark slate for foreground masking)
    "studio_bg": "#151a22",
    "studio_floor": "#1d232d",
}


def load_archetypes() -> dict[str, Any]:
    with open(ARCHETYPES_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hex_color: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    h = hex_color.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def create_weathered_pbr_material(
    name: str,
    base_hex: str,
    roughness: float = 0.78,
    metallic: float = 0.0,
    dirt_hex: str = CHARACTER_PALETTE["mud_grime"],
    dirt_amount: float = 0.25,
    blood_amount: float = 0.0,
    noise_scale: float = 9.0,
    bump_strength: float = 0.16,
) -> bpy.types.Material:
    """Build a dark-medieval PBR material with procedural grime, blood splatter, and micro-bump."""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF") or nt.nodes.new("ShaderNodeBsdfPrincipled")

    base_rgba = hex_to_rgba(base_hex)
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = noise_scale
    noise.inputs["Detail"].default_value = 7.0
    noise.inputs["Roughness"].default_value = 0.68
    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])

    # Mix grime/dirt into base albedo
    mix_dirt = nt.nodes.new("ShaderNodeMix")
    mix_dirt.data_type = "RGBA"
    mix_dirt.blend_type = "MIX"
    dirt_inputs = [s for s in mix_dirt.inputs if s.type == "RGBA"]
    dirt_out = [s for s in mix_dirt.outputs if s.type == "RGBA"][0]
    dirt_inputs[0].default_value = base_rgba
    dirt_inputs[1].default_value = hex_to_rgba(dirt_hex)

    dirt_ramp = nt.nodes.new("ShaderNodeValToRGB")
    dirt_ramp.color_ramp.elements[0].position = max(0.05, 0.75 - dirt_amount)
    dirt_ramp.color_ramp.elements[1].position = 0.92
    nt.links.new(noise.outputs["Fac"], dirt_ramp.inputs["Fac"])
    nt.links.new(dirt_ramp.outputs["Color"], mix_dirt.inputs[0])

    current_color_sock = dirt_out

    # Optional dried/fresh blood splatter layer
    if blood_amount > 0.0:
        blood_noise = nt.nodes.new("ShaderNodeTexNoise")
        blood_noise.inputs["Scale"].default_value = noise_scale * 1.4
        blood_noise.inputs["Detail"].default_value = 8.0
        nt.links.new(tex_coord.outputs["Object"], blood_noise.inputs["Vector"])

        blood_ramp = nt.nodes.new("ShaderNodeValToRGB")
        blood_ramp.color_ramp.elements[0].position = max(0.15, 0.85 - blood_amount)
        blood_ramp.color_ramp.elements[1].position = 0.95
        nt.links.new(blood_noise.outputs["Fac"], blood_ramp.inputs["Fac"])

        mix_blood = nt.nodes.new("ShaderNodeMix")
        mix_blood.data_type = "RGBA"
        mix_blood.blend_type = "MIX"
        blood_inputs = [s for s in mix_blood.inputs if s.type == "RGBA"]
        blood_out = [s for s in mix_blood.outputs if s.type == "RGBA"][0]
        nt.links.new(current_color_sock, blood_inputs[0])
        blood_inputs[1].default_value = hex_to_rgba(CHARACTER_PALETTE["blood_dried"])
        nt.links.new(blood_ramp.outputs["Color"], mix_blood.inputs[0])
        current_color_sock = blood_out

    nt.links.new(current_color_sock, bsdf.inputs["Base Color"])

    if bump_strength > 0.0:
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.02
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def import_character_glb(
    glb_path: str,
    hide_node_names: Sequence[str] = ("Base", "Icosphere"),
) -> tuple[list[bpy.types.Object], bpy.types.Object | None]:
    """Import a character GLB, hiding base, loose props, and glTF bone-shape Icospheres."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    imported = [o for o in bpy.data.objects if o not in before]

    hide_lower = {n.strip().lower() for n in hide_node_names} | {"icosphere"}
    armature: bpy.types.Object | None = None
    meshes: list[bpy.types.Object] = []

    for obj in imported:
        lower_name = obj.name.strip().lower()
        if lower_name in hide_lower or lower_name.startswith("icosphere"):
            obj.hide_viewport = True
            obj.hide_render = True
            continue
        if obj.type == "ARMATURE" and armature is None:
            armature = obj
        elif obj.type == "MESH":
            meshes.append(obj)

    return meshes, armature


def compute_visible_bounds(meshes: Sequence[bpy.types.Object]) -> tuple[Vector, Vector, Vector, float]:
    """Return (min_v, max_v, center, radius) in evaluated world space."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    xs: list[float] = []
    ys: list[float] = []
    zs: list[float] = []

    for obj in meshes:
        if obj.hide_render or obj.hide_viewport:
            continue
        eval_obj = obj.evaluated_get(depsgraph)
        for corner in eval_obj.bound_box:
            w = eval_obj.matrix_world @ Vector(corner)
            xs.append(w.x)
            ys.append(w.y)
            zs.append(w.z)

    if not xs:
        zero = Vector((0.0, 0.0, 0.0))
        return zero, Vector((1.0, 1.0, 1.0)), Vector((0.5, 0.5, 0.5)), 1.0

    min_v = Vector((min(xs), min(ys), min(zs)))
    max_v = Vector((max(xs), max(ys), max(zs)))
    center = (min_v + max_v) * 0.5
    radius = max(0.35, (max_v - min_v).length * 0.5)
    return min_v, max_v, center, radius


def collect_mesh_and_rig_telemetry(
    meshes: Sequence[bpy.types.Object],
    armature: bpy.types.Object | None,
) -> dict[str, Any]:
    """Inspect triangle count, UV maps, bone names, and max skin weights per vertex."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total_tris = 0
    uv_layers_found: set[str] = set()
    max_influences = 0
    material_names: set[str] = set()

    for obj in meshes:
        if obj.hide_render or obj.hide_viewport:
            continue
        eval_obj = obj.evaluated_get(depsgraph)
        me = eval_obj.to_mesh()
        me.calc_loop_triangles()
        total_tris += len(me.loop_triangles)
        for uv in me.uv_layers:
            uv_layers_found.add(uv.name)
        for slot in obj.material_slots:
            if slot.material:
                material_names.add(slot.material.name)
        eval_obj.to_mesh_clear()

        for v in obj.data.vertices:
            active_groups = sum(1 for g in v.groups if g.weight > 0.001)
            if active_groups > max_influences:
                max_influences = active_groups

    bones = [b.name for b in armature.data.bones] if armature else []
    min_v, max_v, _, _ = compute_visible_bounds(meshes)
    size = max_v - min_v

    return {
        "meshCount": sum(1 for m in meshes if not m.hide_render),
        "triangleCount": total_tris,
        "materialCount": len(material_names),
        "uvLayers": sorted(uv_layers_found),
        "boneCount": len(bones),
        "bones": bones,
        "maxBoneInfluences": max_influences,
        "boundsMeters": {
            "width": round(size.x, 3),
            "depth": round(size.y, 3),
            "height": round(size.z, 3),
            "minZ": round(min_v.z, 4),
        },
    }


def setup_character_studio_rig(
    center: Vector,
    radius: float,
    size: int = 512,
    exposure: float = 0.15,
) -> list[bpy.types.Object]:
    """Configure fast EEVEE studio lighting + neutral dark slate backdrop for character QA."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.exposure = exposure

    world = bpy.data.worlds.get("_CharStudioWorld") or bpy.data.worlds.new("_CharStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = hex_to_rgba(CHARACTER_PALETTE["studio_bg"])
        bg.inputs[1].default_value = 0.85

    dist = max(1.8, radius * 3.1)
    created: list[bpy.types.Object] = []

    # Subtle matte ground catcher
    bpy.ops.mesh.primitive_plane_add(size=max(6.0, radius * 6.0), location=(center.x, center.y, -0.003))
    ground = bpy.context.active_object
    ground.name = "_CharStudioGround"
    gmat = bpy.data.materials.new(name="_CharStudioGroundMat")
    gmat.use_nodes = True
    gbsdf = gmat.node_tree.nodes.get("Principled BSDF")
    if gbsdf:
        gbsdf.inputs["Base Color"].default_value = hex_to_rgba(CHARACTER_PALETTE["studio_floor"])
        gbsdf.inputs["Roughness"].default_value = 0.92
    ground.data.materials.append(gmat)
    created.append(ground)

    # Key light (warm neutral 3/4)
    key_data = bpy.data.lights.new("_CharKey", type="SUN")
    key_data.energy = 2.8
    key_data.color = hex_to_rgba("#fff2df")[:3]
    key = bpy.data.objects.new("_CharKey", key_data)
    scene.collection.objects.link(key)
    key.rotation_euler = (math.radians(48), math.radians(10), math.radians(-35))
    created.append(key)

    # Cool fill light
    fill_data = bpy.data.lights.new("_CharFill", type="AREA")
    fill_data.energy = 110.0 * max(1.0, radius)
    fill_data.size = radius * 2.5
    fill_data.color = hex_to_rgba("#bfd6f5")[:3]
    fill = bpy.data.objects.new("_CharFill", fill_data)
    scene.collection.objects.link(fill)
    fill.location = center + Vector((-dist * 0.9, -dist * 0.5, dist * 0.5))
    fill.rotation_euler = (center - fill.location).to_track_quat("-Z", "Y").to_euler()
    created.append(fill)

    # Warm rim light
    rim_data = bpy.data.lights.new("_CharRim", type="AREA")
    rim_data.energy = 95.0 * max(1.0, radius)
    rim_data.size = radius * 2.0
    rim_data.color = hex_to_rgba("#ffc896")[:3]
    rim = bpy.data.objects.new("_CharRim", rim_data)
    scene.collection.objects.link(rim)
    rim.location = center + Vector((dist * 0.6, dist * 0.95, dist * 0.65))
    rim.rotation_euler = (center - rim.location).to_track_quat("-Z", "Y").to_euler()
    created.append(rim)

    return created


def render_camera_view(
    center: Vector,
    radius: float,
    view: str,
    output_png: str,
    ortho: bool = False,
) -> None:
    """Render standardized view ('front', 'back', 'side', '34', 'iso') of a +Z-up Blender character.

    Note: GLTF +Z forward imports into Blender as -Y facing camera.
    """
    os.makedirs(os.path.dirname(os.path.abspath(output_png)), exist_ok=True)
    scene = bpy.context.scene
    dist = max(1.35, radius * 2.45)

    offsets = {
        "front": Vector((0.0, -dist, radius * 0.06)),
        "back": Vector((0.0, dist, radius * 0.06)),
        "side": Vector((dist, 0.0, radius * 0.06)),
        "34": Vector((dist * 0.65, -dist * 0.80, radius * 0.24)),
        "iso": Vector((dist * 0.72, -dist * 0.72, dist * 0.92)),
    }
    offset = offsets.get(view, offsets["34"])

    cam_data = bpy.data.cameras.new(f"_CharCam_{view}")
    if ortho or view == "iso":
        cam_data.type = "ORTHO"
        cam_data.ortho_scale = max(1.15, radius * 2.15)
    else:
        cam_data.type = "PERSP"
        cam_data.lens = 55.0

    cam = bpy.data.objects.new(f"_CharCam_{view}", cam_data)
    scene.collection.objects.link(cam)
    cam.location = center + offset
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    scene.render.filepath = output_png
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)
