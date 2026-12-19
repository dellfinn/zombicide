"""Shared Blender 5.3 style kit for Zombicide medieval outskirts assets.

All parallel Blender workers MUST import this module so scale, materials,
color palette, bevel style, glTF export flags, procedural surface detail,
and dual-angle preview + reference comparison stay 100% visually consistent
across independently generated models.
"""

from __future__ import annotations

import math
import os
import sys
from typing import Any, Sequence

import bpy
from mathutils import Vector

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

from compare_visual import build_asset_comparison

# Scale contract aligned with Three.js DEFAULT_TILE_SIZE = 5.0
TILE_SIZE = 5.0
OUTSKIRTS_MAX_TRIS = {
    "house": 2500,
    "wall": 1500,
    "prop": 1200,
}

# Shared dark medieval desaturated palette grounded in references/outskirts/target_reference.jpeg
PALETTE = {
    "stone_dark": "#272b30",
    "stone_mid": "#3c4147",
    "stone_moss": "#2c382d",
    "plaster_aged": "#4a4640",
    "wood_dark": "#2d2016",
    "wood_charred": "#1a1613",
    "roof_slate": "#252931",
    "iron_dark": "#24262a",
    "bark_dead": "#251f1b",
    "ember_core": "#ff842e",
    "ember_dim": "#b84718",
    "fog_bg": "#11161c",
}


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hex_color: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    h = hex_color.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def _darken_hex(hex_color: str, factor: float = 0.65) -> tuple[float, float, float, float]:
    r, g, b, a = hex_to_rgba(hex_color)
    return (r * factor, g * factor, b * factor, a)


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def get_or_create_material(
    name: str,
    color_hex: str,
    roughness: float = 0.85,
    metallic: float = 0.0,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
    noise_scale: float = 8.0,
    bump_strength: float = 0.18,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")

    base_rgba = hex_to_rgba(color_hex)
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic

    # Procedural weathering & micro-bump for realistic preview inspection
    if emission_hex is None and bump_strength > 0.0:
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = noise_scale
        noise.inputs["Detail"].default_value = 6.0
        noise.inputs["Roughness"].default_value = 0.65
        nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])

        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MIX"
        rgba_in = [s for s in mix.inputs if s.type == "RGBA"]
        rgba_out = [s for s in mix.outputs if s.type == "RGBA"]
        rgba_in[0].default_value = _darken_hex(color_hex, 0.70)
        rgba_in[1].default_value = base_rgba
        nt.links.new(noise.outputs["Fac"], mix.inputs[0])
        nt.links.new(rgba_out[0], bsdf.inputs["Base Color"])

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.03
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    if emission_hex and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = hex_to_rgba(emission_hex)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def build_shared_materials() -> dict[str, bpy.types.Material]:
    return {
        "stone_dark": get_or_create_material(
            "Mat_Outskirts_StoneDark", PALETTE["stone_dark"], roughness=0.92, noise_scale=7.5, bump_strength=0.28
        ),
        "stone_mid": get_or_create_material(
            "Mat_Outskirts_StoneMid", PALETTE["stone_mid"], roughness=0.88, noise_scale=6.5, bump_strength=0.25
        ),
        "stone_moss": get_or_create_material(
            "Mat_Outskirts_StoneMoss", PALETTE["stone_moss"], roughness=0.95, noise_scale=9.0, bump_strength=0.30
        ),
        "plaster_aged": get_or_create_material(
            "Mat_Outskirts_PlasterAged", PALETTE["plaster_aged"], roughness=0.91, noise_scale=5.0, bump_strength=0.14
        ),
        "wood_dark": get_or_create_material(
            "Mat_Outskirts_WoodDark", PALETTE["wood_dark"], roughness=0.86, noise_scale=12.0, bump_strength=0.20
        ),
        "wood_charred": get_or_create_material(
            "Mat_Outskirts_WoodCharred", PALETTE["wood_charred"], roughness=0.94, noise_scale=14.0, bump_strength=0.24
        ),
        "roof_slate": get_or_create_material(
            "Mat_Outskirts_RoofSlate", PALETTE["roof_slate"], roughness=0.80, noise_scale=10.0, bump_strength=0.22
        ),
        "iron_dark": get_or_create_material(
            "Mat_Outskirts_IronDark", PALETTE["iron_dark"], roughness=0.50, metallic=0.84, noise_scale=16.0, bump_strength=0.10
        ),
        "bark_dead": get_or_create_material(
            "Mat_Outskirts_BarkDead", PALETTE["bark_dead"], roughness=0.96, noise_scale=11.0, bump_strength=0.34
        ),
        "ember": get_or_create_material(
            "Mat_Outskirts_Ember",
            PALETTE["ember_dim"],
            roughness=0.4,
            emission_hex=PALETTE["ember_core"],
            emission_strength=5.0,
            bump_strength=0.0,
        ),
    }


def apply_bevel(obj: bpy.types.Object, width: float = 0.032, segments: int = 1) -> None:
    mod = obj.modifiers.new(name="StyleBevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(35.0)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def finalize_and_ground(objects: Sequence[bpy.types.Object], name: str) -> bpy.types.Object:
    """Join parts into a single asset centered in XY with its base at Z = 0."""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    asset = bpy.context.view_layer.objects.active
    asset.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    bbox_world = [asset.matrix_world @ Vector(corner) for corner in asset.bound_box]
    min_x = min(v.x for v in bbox_world)
    max_x = max(v.x for v in bbox_world)
    min_y = min(v.y for v in bbox_world)
    max_y = max(v.y for v in bbox_world)
    min_z = min(v.z for v in bbox_world)
    offset = Vector((-(min_x + max_x) * 0.5, -(min_y + max_y) * 0.5, -min_z))
    for v in asset.data.vertices:
        v.co += offset
    asset.data.update()
    asset.location = (0.0, 0.0, 0.0)
    return asset


def triangle_count(obj: bpy.types.Object) -> int:
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(depsgraph)
    mesh = eval_obj.to_mesh()
    mesh.calc_loop_triangles()
    count = len(mesh.loop_triangles)
    eval_obj.to_mesh_clear()
    return count


def export_glb(asset: bpy.types.Object, output_path: str) -> None:
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    asset.select_set(True)
    bpy.context.view_layer.objects.active = asset

    # Temporarily unlink procedural Base Color nodes so Blender glTF exporter writes
    # the exact Principled BSDF baseColorFactor instead of falling back to white [1,1,1,1].
    removed_links: list[tuple[bpy.types.NodeTree, bpy.types.NodeSocket, bpy.types.NodeSocket]] = []
    for slot in asset.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes:
            continue
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        if bsdf and bsdf.inputs["Base Color"].is_linked:
            for link in list(bsdf.inputs["Base Color"].links):
                removed_links.append((nt, link.from_socket, link.to_socket))
                nt.links.remove(link)

    try:
        bpy.ops.export_scene.gltf(
            filepath=output_path,
            use_selection=True,
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_materials="EXPORT",
        )
    finally:
        for nt, from_sock, to_sock in removed_links:
            nt.links.new(from_sock, to_sock)


def save_blend(blend_path: str) -> None:
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)


def _setup_preview_rig(asset: bpy.types.Object, size: int) -> tuple[Vector, float, list[bpy.types.Object]]:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.get("OutskirtsPreviewWorld") or bpy.data.worlds.new("OutskirtsPreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = hex_to_rgba(PALETTE["fog_bg"])
        bg.inputs[1].default_value = 0.55

    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    center = sum(bbox, Vector((0, 0, 0))) / 8.0
    radius = max((v - center).length for v in bbox)
    dist = max(2.2, radius * 2.75)

    created: list[bpy.types.Object] = []

    # Subtle dark cobblestone-like ground catcher so shadows match the reference mood
    bpy.ops.mesh.primitive_plane_add(size=max(8.0, radius * 6.0), location=(0.0, 0.0, -0.005))
    ground = bpy.context.active_object
    ground.name = "_PreviewGround"
    ground_mat = get_or_create_material("_PreviewGroundMat", "#181d23", roughness=0.88, noise_scale=3.5, bump_strength=0.15)
    ground.data.materials.append(ground_mat)
    created.append(ground)

    # Cool moonlight key
    key_data = bpy.data.lights.new("_PreviewKeyLight", type="SUN")
    key_data.energy = 2.4
    key_data.color = hex_to_rgba("#b8cae0")[:3]
    key = bpy.data.objects.new("_PreviewKeyLight", key_data)
    scene.collection.objects.link(key)
    key.rotation_euler = (math.radians(48), math.radians(15), math.radians(-35))
    created.append(key)

    # Warm torchlight rim (matches reference amber torches near ruins)
    rim_data = bpy.data.lights.new("_PreviewRimLight", type="POINT")
    rim_data.energy = 65.0 * max(1.0, radius)
    rim_data.color = hex_to_rgba("#ff9545")[:3]
    rim = bpy.data.objects.new("_PreviewRimLight", rim_data)
    scene.collection.objects.link(rim)
    rim.location = center + Vector((dist * 0.45, -dist * 0.55, max(0.7, radius * 0.45)))
    created.append(rim)

    return center, dist, created


def _cleanup_rig(objs: list[bpy.types.Object]) -> None:
    for obj in objs:
        bpy.data.objects.remove(obj, do_unlink=True)


def render_preview(asset: bpy.types.Object, output_png: str, size: int = 512) -> None:
    """Render standardized 3/4 dark medieval twilight close-up preview."""
    os.makedirs(os.path.dirname(output_png), exist_ok=True)
    scene = bpy.context.scene
    center, dist, rig = _setup_preview_rig(asset, size)

    cam_data = bpy.data.cameras.new("_PreviewCam34")
    cam_data.lens = 45
    cam = bpy.data.objects.new("_PreviewCam34", cam_data)
    scene.collection.objects.link(cam)
    cam.location = center + Vector((dist * 0.72, -dist * 0.72, dist * 0.54))
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    rig.append(cam)

    scene.render.filepath = output_png
    bpy.ops.render.render(write_still=True)
    _cleanup_rig(rig)


def render_preview_iso(asset: bpy.types.Object, output_png: str, size: int = 512) -> None:
    """Render orthographic isometric preview matching GameTable3D's exact camera angle."""
    os.makedirs(os.path.dirname(output_png), exist_ok=True)
    scene = bpy.context.scene
    center, dist, rig = _setup_preview_rig(asset, size)

    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    radius = max((v - center).length for v in bbox)

    cam_data = bpy.data.cameras.new("_PreviewCamIso")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = max(2.2, radius * 2.55)
    cam = bpy.data.objects.new("_PreviewCamIso", cam_data)
    scene.collection.objects.link(cam)
    # 45 deg azimuth, ~48 deg elevation — matches GameTable3D isometric view
    cam.location = center + Vector((dist * 0.70, -dist * 0.70, dist * 1.12))
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    rig.append(cam)

    scene.render.filepath = output_png
    bpy.ops.render.render(write_still=True)
    _cleanup_rig(rig)


def render_and_compare(
    asset: bpy.types.Object,
    asset_id: str,
    ref_crop_path: str,
    iteration: int,
    preview_dir: str,
    size: int = 512,
) -> dict[str, Any]:
    """Render 3/4 + Isometric previews and generate side-by-side comparison PNG + metrics JSON."""
    os.makedirs(preview_dir, exist_ok=True)
    p34 = os.path.join(preview_dir, f"{asset_id}_34.png")
    piso = os.path.join(preview_dir, f"{asset_id}_iso.png")
    iter_compare = os.path.join(preview_dir, f"{asset_id}_iter_{iteration:02d}_compare.png")
    latest_compare = os.path.join(preview_dir, f"{asset_id}_compare.png")

    render_preview(asset, p34, size=size)
    render_preview_iso(asset, piso, size=size)

    tris = triangle_count(asset)
    label = f"{asset_id} | iter {iteration:02d} | {tris} tris"
    metrics = build_asset_comparison(ref_crop_path, p34, piso, iter_compare, label=label)
    # Keep a latest symlink/copy for quick inspection
    import shutil

    shutil.copyfile(iter_compare, latest_compare)
    return metrics
