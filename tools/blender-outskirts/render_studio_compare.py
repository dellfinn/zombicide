"""Render high-contrast neutral studio previews (3/4 and Isometric) for Before vs After comparison.

Uses a light slate studio backdrop (#cfd7e0) and bright 3-point lighting so bevel highlights,
weighted normals, and baked Ambient Occlusion crevices are clearly visible on dark medieval assets.

Usage:
  /Applications/Blender.app/Contents/MacOS/Blender --background \
    --python tools/blender-outskirts/render_studio_compare.py -- \
    --before-dir /tmp/outskirts_before_blends \
    --after-dir tools/blender-outskirts/blend \
    --out-before tools/blender-outskirts/previews/before_studio \
    --out-after tools/blender-outskirts/previews/after_studio \
    --assets outskirts_house_ruin_a outskirts_house_ruin_b outskirts_house_ruin_c
"""

from __future__ import annotations

import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

from style_kit import hex_to_rgba


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Render high-contrast studio previews")
    parser.add_argument("--before-dir", required=True)
    parser.add_argument("--after-dir", required=True)
    parser.add_argument("--out-before", required=True)
    parser.add_argument("--out-after", required=True)
    parser.add_argument("--assets", nargs="+", required=True)
    parser.add_argument("--size", type=int, default=640)
    return parser.parse_args(argv)


def _setup_studio_rig(asset: bpy.types.Object, size: int) -> tuple[Vector, float, list[bpy.types.Object]]:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 1
    scene.cycles.volume_bounces = 0
    scene.cycles.use_denoising = False

    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.exposure = 0.45

    # Light neutral studio background for crisp silhouette & material contrast against dark houses
    world = bpy.data.worlds.get("_StudioCompareWorld") or bpy.data.worlds.new("_StudioCompareWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = hex_to_rgba("#d2dae3")
        bg.inputs[1].default_value = 1.15

    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    center = sum(bbox, Vector((0, 0, 0))) / 8.0
    radius = max((v - center).length for v in bbox)
    dist = max(2.2, radius * 2.6)

    created: list[bpy.types.Object] = []

    # Bright matte studio floor for clean contact shadows
    import bmesh
    gmesh = bpy.data.meshes.new("_StudioGroundMesh")
    gbm = bmesh.new()
    hs = max(10.0, radius * 6.5) * 0.5
    v0 = gbm.verts.new((-hs, -hs, -0.004))
    v1 = gbm.verts.new((hs, -hs, -0.004))
    v2 = gbm.verts.new((hs, hs, -0.004))
    v3 = gbm.verts.new((-hs, hs, -0.004))
    gbm.faces.new((v0, v1, v2, v3))
    gbm.to_mesh(gmesh)
    gbm.free()
    ground = bpy.data.objects.new("_StudioGround", gmesh)
    scene.collection.objects.link(ground)
    gmat = bpy.data.materials.new(name="_StudioGroundMat")
    gmat.use_nodes = True
    bsdf = gmat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_to_rgba("#c4cdd7")
        bsdf.inputs["Roughness"].default_value = 0.92
    ground.data.materials.append(gmat)
    created.append(ground)

    # Key light (soft warm-neutral daylight sun at 3/4 angle to pop bevels)
    key_data = bpy.data.lights.new("_StudioKey", type="SUN")
    key_data.energy = 3.2
    key_data.angle = math.radians(6.0)
    key_data.color = hex_to_rgba("#fff6ea")[:3]
    key = bpy.data.objects.new("_StudioKey", key_data)
    scene.collection.objects.link(key)
    key.rotation_euler = (math.radians(46), math.radians(12), math.radians(-38))
    created.append(key)

    # Cool fill area light from opposite side so shadow side stays readable
    fill_data = bpy.data.lights.new("_StudioFill", type="AREA")
    fill_data.energy = 260.0 * max(1.0, radius)
    fill_data.size = radius * 2.5
    fill_data.color = hex_to_rgba("#d6e6ff")[:3]
    fill = bpy.data.objects.new("_StudioFill", fill_data)
    scene.collection.objects.link(fill)
    fill.location = center + Vector((-dist * 0.95, -dist * 0.45, dist * 0.65))
    fill.rotation_euler = (center - fill.location).to_track_quat("-Z", "Y").to_euler()
    created.append(fill)

    # Rim light from rear-right to outline roof shingles, gables, and beveled edges
    rim_data = bpy.data.lights.new("_StudioRim", type="AREA")
    rim_data.energy = 200.0 * max(1.0, radius)
    rim_data.size = radius * 2.0
    rim_data.color = hex_to_rgba("#ffe4c4")[:3]
    rim = bpy.data.objects.new("_StudioRim", rim_data)
    scene.collection.objects.link(rim)
    rim.location = center + Vector((dist * 0.55, dist * 0.95, dist * 0.85))
    rim.rotation_euler = (center - rim.location).to_track_quat("-Z", "Y").to_euler()
    created.append(rim)

    return center, dist, created


def render_blend_studio(blend_path: str, asset_id: str, out_dir: str, size: int) -> None:
    os.makedirs(out_dir, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=blend_path)
    scene = bpy.context.scene

    # Remove any existing lights/cameras/preview planes in the blend
    for obj in list(bpy.data.objects):
        if obj.type in ("LIGHT", "CAMERA") or obj.name.startswith("_"):
            bpy.data.objects.remove(obj, do_unlink=True)

    asset = bpy.data.objects.get(asset_id)
    if asset is None:
        meshes = [o for o in bpy.data.objects if o.type == "MESH"]
        if not meshes:
            raise RuntimeError(f"No mesh object found in {blend_path}")
        asset = meshes[0]

    center, dist, rig = _setup_studio_rig(asset, size)

    # 1) 3/4 close-up
    cam34_data = bpy.data.cameras.new("_StudioCam34")
    cam34_data.lens = 45
    cam34 = bpy.data.objects.new("_StudioCam34", cam34_data)
    scene.collection.objects.link(cam34)
    cam34.location = center + Vector((dist * 0.72, -dist * 0.72, dist * 0.52))
    cam34.rotation_euler = (center - cam34.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam34
    scene.render.filepath = os.path.join(out_dir, f"{asset_id}_34.png")
    bpy.ops.render.render(write_still=True)

    # 2) Orthographic Isometric (matching GameTable3D angle)
    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    radius = max((v - center).length for v in bbox)
    cam_iso_data = bpy.data.cameras.new("_StudioCamIso")
    cam_iso_data.type = "ORTHO"
    cam_iso_data.ortho_scale = max(2.2, radius * 2.45)
    cam_iso = bpy.data.objects.new("_StudioCamIso", cam_iso_data)
    scene.collection.objects.link(cam_iso)
    cam_iso.location = center + Vector((dist * 0.70, -dist * 0.70, dist * 1.12))
    cam_iso.rotation_euler = (center - cam_iso.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_iso
    scene.render.filepath = os.path.join(out_dir, f"{asset_id}_iso.png")
    bpy.ops.render.render(write_still=True)


def main() -> None:
    args = parse_args()
    for asset_id in args.assets:
        before_blend = os.path.join(args.before_dir, f"{asset_id}.blend")
        after_blend = os.path.join(args.after_dir, f"{asset_id}.blend")
        render_blend_studio(before_blend, asset_id, args.out_before, args.size)
        render_blend_studio(after_blend, asset_id, args.out_after, args.size)
        print(f"STUDIO_RENDER_DONE:{asset_id}")


if __name__ == "__main__":
    main()
