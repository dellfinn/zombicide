"""Shared Blender 5.x style kit for all Zombicide medieval 3D assets.

Generalized from tools/blender-outskirts/style_kit.py so outskirts, objectives,
vaults, interior walls, and props share:
  - Scale contract (TILE_SIZE = 5.0)
  - Dark medieval desaturated palette + arcane objective accents
  - Procedural weathered PBR materials
  - Bevel, weighted normals, dual-UV (metric + packed AO), Cycles AO bake
  - glTF (.glb) export with clean baseColorFactor preservation (single or multi-part)
  - Standardized 3/4 + Isometric previews and side-by-side reference comparisons
"""

from __future__ import annotations

import math
import os
import shutil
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

MAX_TRIS_BY_CATEGORY = {
    "house": 2500,
    "wall": 1500,
    "prop": 1200,
    "vault": 1800,
    "objective": 1600,
    "beacon": 1800,
}

# Backward-compatible alias for tools/blender-outskirts
OUTSKIRTS_MAX_TRIS = {
    "house": MAX_TRIS_BY_CATEGORY["house"],
    "wall": MAX_TRIS_BY_CATEGORY["wall"],
    "prop": MAX_TRIS_BY_CATEGORY["prop"],
}

# Shared dark medieval desaturated palette + arcane objective accents
PALETTE = {
    # Core dark medieval stone, wood, iron & embers
    "stone_dark": "#272b30",
    "stone_mid": "#3c4147",
    "stone_moss": "#2c382d",
    "plaster_aged": "#4a4640",
    "wood_dark": "#2d2016",
    "wood_warm": "#5a3922",
    "wood_charred": "#1a1613",
    "roof_slate": "#252931",
    "iron_dark": "#24262a",
    "iron_forged": "#343840",
    "bark_dead": "#251f1b",
    "ember_core": "#ff842e",
    "ember_dim": "#b84718",
    "fog_bg": "#11161c",
    # Objectives, Vaults & Special Relics
    "crimson_seal": "#c9382e",
    "crimson_glow": "#ff5a45",
    "sapphire_key": "#2c6ec9",
    "sapphire_glow": "#58b8ff",
    "emerald_crown": "#288a4e",
    "emerald_glow": "#56e88a",
    "gold_sanctuary": "#e8b44c",
    "gold_trim": "#c9963b",
    "violet_stone": "#2b2236",
    "violet_vault": "#a855f7",
    "violet_glow": "#c084fc",
    "leather_grimoire": "#36241d",
    "parchment_aged": "#a99272",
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
            "Mat_Shared_StoneDark", PALETTE["stone_dark"], roughness=0.92, noise_scale=7.5, bump_strength=0.28
        ),
        "stone_mid": get_or_create_material(
            "Mat_Shared_StoneMid", PALETTE["stone_mid"], roughness=0.88, noise_scale=6.5, bump_strength=0.25
        ),
        "stone_moss": get_or_create_material(
            "Mat_Shared_StoneMoss", PALETTE["stone_moss"], roughness=0.95, noise_scale=9.0, bump_strength=0.30
        ),
        "plaster_aged": get_or_create_material(
            "Mat_Shared_PlasterAged", PALETTE["plaster_aged"], roughness=0.91, noise_scale=5.0, bump_strength=0.14
        ),
        "wood_dark": get_or_create_material(
            "Mat_Shared_WoodDark", PALETTE["wood_dark"], roughness=0.86, noise_scale=12.0, bump_strength=0.20
        ),
        "wood_warm": get_or_create_material(
            "Mat_Shared_WoodWarm", PALETTE["wood_warm"], roughness=0.82, noise_scale=11.0, bump_strength=0.22
        ),
        "wood_charred": get_or_create_material(
            "Mat_Shared_WoodCharred", PALETTE["wood_charred"], roughness=0.94, noise_scale=14.0, bump_strength=0.24
        ),
        "roof_slate": get_or_create_material(
            "Mat_Shared_RoofSlate", PALETTE["roof_slate"], roughness=0.80, noise_scale=10.0, bump_strength=0.22
        ),
        "iron_dark": get_or_create_material(
            "Mat_Shared_IronDark", PALETTE["iron_dark"], roughness=0.50, metallic=0.84, noise_scale=16.0, bump_strength=0.10
        ),
        "iron_forged": get_or_create_material(
            "Mat_Shared_IronForged", PALETTE["iron_forged"], roughness=0.44, metallic=0.88, noise_scale=14.0, bump_strength=0.12
        ),
        "bark_dead": get_or_create_material(
            "Mat_Shared_BarkDead", PALETTE["bark_dead"], roughness=0.96, noise_scale=11.0, bump_strength=0.34
        ),
        "ember": get_or_create_material(
            "Mat_Shared_Ember",
            PALETTE["ember_dim"],
            roughness=0.4,
            emission_hex=PALETTE["ember_core"],
            emission_strength=5.0,
            bump_strength=0.0,
        ),
        "gold_trim": get_or_create_material(
            "Mat_Shared_GoldTrim", PALETTE["gold_trim"], roughness=0.36, metallic=0.88, noise_scale=14.0, bump_strength=0.08
        ),
        "violet_stone": get_or_create_material(
            "Mat_Shared_VioletStone", PALETTE["violet_stone"], roughness=0.82, noise_scale=8.5, bump_strength=0.24
        ),
        "violet_rune": get_or_create_material(
            "Mat_Shared_VioletRune",
            PALETTE["violet_vault"],
            roughness=0.35,
            emission_hex=PALETTE["violet_glow"],
            emission_strength=4.2,
            bump_strength=0.0,
        ),
        "crimson_rune": get_or_create_material(
            "Mat_Shared_CrimsonRune",
            PALETTE["crimson_seal"],
            roughness=0.35,
            emission_hex=PALETTE["crimson_glow"],
            emission_strength=4.5,
            bump_strength=0.0,
        ),
        "leather_grimoire": get_or_create_material(
            "Mat_Shared_LeatherGrimoire", PALETTE["leather_grimoire"], roughness=0.78, noise_scale=16.0, bump_strength=0.18
        ),
        "parchment_aged": get_or_create_material(
            "Mat_Shared_ParchmentAged", PALETTE["parchment_aged"], roughness=0.88, noise_scale=18.0, bump_strength=0.10
        ),
    }


def apply_bevel(
    obj: bpy.types.Object,
    width: float = 0.032,
    segments: int = 2,
    angle_deg: float = 30.0,
) -> None:
    mod = obj.modifiers.new(name="StyleBevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle_deg)
    mod.use_clamp_overlap = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def polish_mesh_normals(
    asset: bpy.types.Object,
    merge_dist: float = 0.0005,
    auto_smooth_angle_deg: float = 30.0,
) -> None:
    """Merge doubles, recalculate outward normals, set 30-deg auto-smooth & weighted normals."""
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(asset.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge_dist)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    angle_rad = math.radians(auto_smooth_angle_deg)
    for face in bm.faces:
        face.smooth = True
    for edge in bm.edges:
        if len(edge.link_faces) == 2:
            edge.smooth = edge.calc_face_angle(0.0) <= angle_rad
        else:
            edge.smooth = False

    bm.to_mesh(asset.data)
    bm.free()
    asset.data.update()

    bpy.ops.object.select_all(action="DESELECT")
    asset.select_set(True)
    bpy.context.view_layer.objects.active = asset
    wn = asset.modifiers.new(name="StyleWeightedNormal", type="WEIGHTED_NORMAL")
    wn.keep_sharp = True
    wn.weight = 50
    bpy.ops.object.modifier_apply(modifier=wn.name)


def generate_consistent_uvs(
    asset: bpy.types.Object,
    texel_scale: float = 1.0,
    ao_uv_name: str = "UVMap_AO",
    ao_margin: float = 0.018,
) -> tuple[str, str]:
    """Create metric world-space UVMap (uv0, uniform texel density) and packed UVMap_AO (uv1)."""
    import bmesh

    mesh = asset.data
    while len(mesh.uv_layers) > 0:
        mesh.uv_layers.remove(mesh.uv_layers[0])

    uv_metric = mesh.uv_layers.new(name="UVMap")
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()

    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if ax >= ay and ax >= az:
                u, v = co.y * texel_scale, co.z * texel_scale
            elif ay >= ax and ay >= az:
                u, v = co.x * texel_scale, co.z * texel_scale
            else:
                u, v = co.x * texel_scale, co.y * texel_scale
            loop[uv_layer].uv = (u, v)

    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

    uv_ao = mesh.uv_layers.new(name=ao_uv_name)
    mesh.uv_layers.active = uv_ao
    uv_ao.active = True

    bpy.ops.object.select_all(action="DESELECT")
    asset.select_set(True)
    bpy.context.view_layer.objects.active = asset
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(66.0),
        island_margin=ao_margin,
        correct_aspect=True,
        scale_to_bounds=True,
    )
    bpy.ops.object.mode_set(mode="OBJECT")

    mesh.uv_layers.active = uv_metric
    uv_metric.active = True
    uv_metric.active_render = True
    return uv_metric.name, uv_ao.name


def _get_or_create_gltf_output_group() -> bpy.types.NodeTree:
    group_name = "glTF Material Output"
    ng = bpy.data.node_groups.get(group_name)
    if ng is not None:
        return ng
    ng = bpy.data.node_groups.new(group_name, "ShaderNodeTree")
    ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    ng.nodes.new("NodeGroupInput")
    return ng


def bake_and_attach_ao(
    asset: bpy.types.Object,
    ao_output_png: str,
    resolution: int = 1024,
    samples: int = 24,
    distance: float = 1.15,
    gamma: float = 1.45,
    ao_uv_name: str = "UVMap_AO",
    ao_strength: float = 0.85,
) -> str:
    """Bake Cycles Ambient Occlusion onto UVMap_AO and wire it for both preview & glTF export."""
    os.makedirs(os.path.dirname(ao_output_png), exist_ok=True)
    scene = bpy.context.scene
    mesh = asset.data

    ao_uv = mesh.uv_layers.get(ao_uv_name)
    if ao_uv is None:
        _, ao_uv_name = generate_consistent_uvs(asset, ao_uv_name=ao_uv_name)
        ao_uv = mesh.uv_layers[ao_uv_name]

    img_name = f"{asset.name}_AO"
    if img_name in bpy.data.images:
        bpy.data.images.remove(bpy.data.images[img_name])
    ao_img = bpy.data.images.new(name=img_name, width=resolution, height=resolution, alpha=False)
    ao_img.colorspace_settings.name = "Non-Color"
    ao_img.filepath_raw = ao_output_png
    ao_img.file_format = "PNG"

    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    radius = max((v.length for v in bbox), default=2.0)
    bpy.ops.mesh.primitive_plane_add(size=max(10.0, radius * 4.5), location=(0.0, 0.0, -0.002))
    ground = bpy.context.active_object
    ground.name = "_AOBakeGround"

    bake_mat = bpy.data.materials.new(name="_TmpAOBakeMat")
    bake_mat.use_nodes = True
    bnt = bake_mat.node_tree
    bnt.nodes.clear()
    out_node = bnt.nodes.new("ShaderNodeOutputMaterial")
    emit_node = bnt.nodes.new("ShaderNodeEmission")
    gamma_node = bnt.nodes.new("ShaderNodeGamma")
    gamma_node.inputs["Gamma"].default_value = gamma
    ao_node = bnt.nodes.new("ShaderNodeAmbientOcclusion")
    ao_node.samples = 16
    ao_node.only_local = False
    ao_node.inputs["Distance"].default_value = distance
    bnt.links.new(ao_node.outputs["AO"], gamma_node.inputs["Color"])
    bnt.links.new(gamma_node.outputs["Color"], emit_node.inputs["Color"])
    bnt.links.new(emit_node.outputs["Emission"], out_node.inputs["Surface"])

    tex_target = bnt.nodes.new("ShaderNodeTexImage")
    tex_target.image = ao_img
    bnt.nodes.active = tex_target

    orig_mats = [slot.material for slot in asset.material_slots]
    orig_poly_mats = [p.material_index for p in mesh.polygons]
    orig_engine = scene.render.engine
    orig_device = scene.cycles.device
    orig_samples = scene.cycles.samples

    try:
        asset.data.materials.clear()
        asset.data.materials.append(bake_mat)
        for p in mesh.polygons:
            p.material_index = 0

        mesh.uv_layers.active = ao_uv
        ao_uv.active = True

        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = samples
        scene.cycles.use_adaptive_sampling = False
        scene.cycles.use_denoising = False

        bpy.ops.object.select_all(action="DESELECT")
        asset.select_set(True)
        bpy.context.view_layer.objects.active = asset
        bpy.ops.object.bake(type="EMIT", margin=4, use_clear=True)
        ao_img.save()
        ao_img.pack()
    finally:
        bpy.data.objects.remove(ground, do_unlink=True)
        asset.data.materials.clear()
        for m in orig_mats:
            asset.data.materials.append(m)
        for p, idx in zip(mesh.polygons, orig_poly_mats):
            p.material_index = idx
        bpy.data.materials.remove(bake_mat, do_unlink=True)
        scene.render.engine = orig_engine
        scene.cycles.device = orig_device
        scene.cycles.samples = orig_samples
        if "UVMap" in mesh.uv_layers:
            mesh.uv_layers.active = mesh.uv_layers["UVMap"]
            mesh.uv_layers["UVMap"].active = True
            mesh.uv_layers["UVMap"].active_render = True

    gltf_group = _get_or_create_gltf_output_group()
    seen_mats: set[str] = set()
    for slot in asset.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes or mat.name in seen_mats:
            continue
        seen_mats.add(mat.name)
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        if bsdf is None:
            continue
        em_sock = bsdf.inputs.get("Emission Strength")
        if em_sock is not None and em_sock.default_value > 0.0:
            continue

        uv_node = nt.nodes.new("ShaderNodeUVMap")
        uv_node.uv_map = ao_uv_name
        ao_tex = nt.nodes.new("ShaderNodeTexImage")
        ao_tex.name = "Shared_AO_Tex"
        ao_tex.image = ao_img
        nt.links.new(uv_node.outputs["UV"], ao_tex.inputs["Vector"])

        gltf_out = nt.nodes.new("ShaderNodeGroup")
        gltf_out.node_tree = gltf_group
        gltf_out.name = "glTF Material Output"
        nt.links.new(ao_tex.outputs["Color"], gltf_out.inputs["Occlusion"])

        if bsdf.inputs["Base Color"].is_linked:
            src_sock = bsdf.inputs["Base Color"].links[0].from_socket
            nt.links.remove(bsdf.inputs["Base Color"].links[0])
            ao_mul = nt.nodes.new("ShaderNodeMix")
            ao_mul.name = "Shared_AO_PreviewMul"
            ao_mul.data_type = "RGBA"
            ao_mul.blend_type = "MULTIPLY"
            ao_mul.inputs["Factor"].default_value = ao_strength
            rgba_in = [s for s in ao_mul.inputs if s.type == "RGBA"]
            rgba_out = [s for s in ao_mul.outputs if s.type == "RGBA"]
            nt.links.new(src_sock, rgba_in[0])
            nt.links.new(ao_tex.outputs["Color"], rgba_in[1])
            nt.links.new(rgba_out[0], bsdf.inputs["Base Color"])

    return ao_output_png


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


def total_triangle_count(objects: Sequence[bpy.types.Object]) -> int:
    return sum(triangle_count(o) for o in objects if o.type == "MESH")


def export_glb_objects(
    objects: Sequence[bpy.types.Object],
    output_path: str,
    *,
    draco: bool = True,
    draco_level: int = 6,
    image_format: str = "WEBP",
    image_quality: int = 85,
) -> None:
    """Export one or more Blender objects (e.g., hinged trapdoor parts) to a compressed GLB (Draco + WebP)."""
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]

    removed_links: list[tuple[bpy.types.NodeTree, bpy.types.NodeSocket, bpy.types.NodeSocket]] = []
    seen_mats: set[str] = set()
    for obj in objects:
        if obj.type != "MESH":
            continue
        for slot in obj.material_slots:
            mat = slot.material
            if not mat or not mat.use_nodes or mat.name in seen_mats:
                continue
            seen_mats.add(mat.name)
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
            export_draco_mesh_compression_enable=draco,
            export_draco_mesh_compression_level=int(draco_level),
            export_image_format=image_format,
            export_image_quality=int(image_quality),
        )
    finally:
        for nt, from_sock, to_sock in removed_links:
            nt.links.new(from_sock, to_sock)


def export_glb(
    asset: bpy.types.Object,
    output_path: str,
    *,
    draco: bool = True,
    draco_level: int = 6,
    image_format: str = "WEBP",
    image_quality: int = 85,
) -> None:
    export_glb_objects(
        [asset],
        output_path,
        draco=draco,
        draco_level=draco_level,
        image_format=image_format,
        image_quality=image_quality,
    )


def save_blend(blend_path: str) -> None:
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)


def _compute_group_bounds(assets: Sequence[bpy.types.Object]) -> tuple[Vector, float]:
    corners: list[Vector] = []
    for obj in assets:
        if obj.type == "MESH":
            corners.extend(obj.matrix_world @ Vector(c) for c in obj.bound_box)
    if not corners:
        return Vector((0.0, 0.0, 0.0)), 1.0
    min_v = Vector((min(v.x for v in corners), min(v.y for v in corners), min(v.z for v in corners)))
    max_v = Vector((max(v.x for v in corners), max(v.y for v in corners), max(v.z for v in corners)))
    center = (min_v + max_v) * 0.5
    radius = max((v - center).length for v in corners)
    return center, max(0.35, radius)


def _setup_preview_rig(
    assets: Sequence[bpy.types.Object],
    size: int,
) -> tuple[Vector, float, float, list[bpy.types.Object]]:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.get("SharedPreviewWorld") or bpy.data.worlds.new("SharedPreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = hex_to_rgba(PALETTE["fog_bg"])
        bg.inputs[1].default_value = 0.55

    center, radius = _compute_group_bounds(assets)
    dist = max(2.2, radius * 2.75)

    created: list[bpy.types.Object] = []

    bpy.ops.mesh.primitive_plane_add(size=max(8.0, radius * 6.0), location=(0.0, 0.0, -0.005))
    ground = bpy.context.active_object
    ground.name = "_PreviewGround"
    ground_mat = get_or_create_material(
        "_PreviewGroundMat", "#181d23", roughness=0.88, noise_scale=3.5, bump_strength=0.15
    )
    ground.data.materials.append(ground_mat)
    created.append(ground)

    key_data = bpy.data.lights.new("_PreviewKeyLight", type="SUN")
    key_data.energy = 2.4
    key_data.color = hex_to_rgba("#b8cae0")[:3]
    key = bpy.data.objects.new("_PreviewKeyLight", key_data)
    scene.collection.objects.link(key)
    key.rotation_euler = (math.radians(48), math.radians(15), math.radians(-35))
    created.append(key)

    rim_data = bpy.data.lights.new("_PreviewRimLight", type="POINT")
    rim_data.energy = 65.0 * max(1.0, radius)
    rim_data.color = hex_to_rgba("#ff9545")[:3]
    rim = bpy.data.objects.new("_PreviewRimLight", rim_data)
    scene.collection.objects.link(rim)
    rim.location = center + Vector((dist * 0.45, -dist * 0.55, max(0.7, radius * 0.45)))
    created.append(rim)

    return center, radius, dist, created


def _cleanup_rig(objs: list[bpy.types.Object]) -> None:
    for obj in objs:
        bpy.data.objects.remove(obj, do_unlink=True)


def render_preview(
    asset: bpy.types.Object | Sequence[bpy.types.Object],
    output_png: str,
    size: int = 512,
) -> None:
    """Render standardized 3/4 dark medieval twilight close-up preview."""
    assets = [asset] if isinstance(asset, bpy.types.Object) else list(asset)
    os.makedirs(os.path.dirname(output_png), exist_ok=True)
    scene = bpy.context.scene
    center, _radius, dist, rig = _setup_preview_rig(assets, size)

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


def render_preview_iso(
    asset: bpy.types.Object | Sequence[bpy.types.Object],
    output_png: str,
    size: int = 512,
) -> None:
    """Render orthographic isometric preview matching GameTable3D's exact camera angle."""
    assets = [asset] if isinstance(asset, bpy.types.Object) else list(asset)
    os.makedirs(os.path.dirname(output_png), exist_ok=True)
    scene = bpy.context.scene
    center, radius, dist, rig = _setup_preview_rig(assets, size)

    cam_data = bpy.data.cameras.new("_PreviewCamIso")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = max(1.6, radius * 2.55)
    cam = bpy.data.objects.new("_PreviewCamIso", cam_data)
    scene.collection.objects.link(cam)
    cam.location = center + Vector((dist * 0.70, -dist * 0.70, dist * 1.12))
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    rig.append(cam)

    scene.render.filepath = output_png
    bpy.ops.render.render(write_still=True)
    _cleanup_rig(rig)


def render_and_compare(
    asset: bpy.types.Object | Sequence[bpy.types.Object],
    asset_id: str,
    ref_crop_path: str,
    iteration: int,
    preview_dir: str,
    size: int = 512,
) -> dict[str, Any]:
    """Render 3/4 + Isometric previews and generate side-by-side comparison PNG + metrics JSON."""
    assets = [asset] if isinstance(asset, bpy.types.Object) else list(asset)
    os.makedirs(preview_dir, exist_ok=True)
    p34 = os.path.join(preview_dir, f"{asset_id}_34.png")
    piso = os.path.join(preview_dir, f"{asset_id}_iso.png")
    iter_compare = os.path.join(preview_dir, f"{asset_id}_iter_{iteration:02d}_compare.png")
    latest_compare = os.path.join(preview_dir, f"{asset_id}_compare.png")

    render_preview(assets, p34, size=size)
    render_preview_iso(assets, piso, size=size)

    tris = total_triangle_count(assets)
    label = f"{asset_id} | iter {iteration:02d} | {tris} tris"
    metrics = build_asset_comparison(ref_crop_path, p34, piso, iter_compare, label=label)
    shutil.copyfile(iter_compare, latest_compare)
    return metrics
