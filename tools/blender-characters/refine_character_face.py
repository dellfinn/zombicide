#!/usr/bin/env python3
"""Iterative Blender 5.3 face & PBR detail refiner for AI-generated characters.

Demonstrates how far eye, brow, mouth, tooth, and micro-surface detail can be
pushed 100% locally in Blender 5.3 (free) on top of an AI-generated rigged .glb.

Supports composable stages for visual iteration:
  - sculpt : Local face subdivision, carved eye sockets, brow ridge, nose, mouth cavity + socket AO
  - eyes   : Sculpted 3D undead eyeballs with emissive molten-amber iris + dark eyelid/socket rims
  - mouth  : Dark wet oral cavity, recessed gums, snarling tongue, and upper/lower jagged 3D teeth
  - pbr    : 2048x2048 tangent-space Sobel normal map + blood/cloth/skin roughness map refinement

All added 3D facial meshes are 100% skinned to the canonical `Head` bone so
existing animations keep eyes, rims, gums, and teeth rigidly locked to the skull.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
from typing import Any

BLENDER_BIN = "/Applications/Blender.app/Contents/MacOS/Blender"
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))

# Calibrated millimeter-accurate landmarks after iter_04 close-up inspection
DEFAULT_LANDMARKS = {
    "eye_r": [-0.075, -0.292, 2.196],
    "eye_l": [0.028, -0.292, 2.197],
    "nose": [-0.030, -0.305, 2.156],
    "mouth": [-0.018, -0.290, 2.096],
}


def delight_face_albedo_rgb(
    rgb: Any,
    mask: Any,
    shadow_threshold: float = 0.22,
    lift_strength: float = 0.48,
) -> Any:
    """Pure helper: smoothly lift overly dark AI-baked shadows in the facial UV mask without washing highlights."""
    import numpy as np  # type: ignore[import-not-found]

    out = np.asarray(rgb, dtype=np.float32).copy()
    m = np.clip(np.asarray(mask, dtype=np.float32), 0.0, 1.0)
    if m.ndim == 2:
        m = m[..., None]
    luma = 0.299 * out[..., 0:1] + 0.587 * out[..., 1:2] + 0.114 * out[..., 2:3]
    deficit = np.clip((shadow_threshold - luma) / max(1e-4, shadow_threshold), 0.0, 1.0)
    lift = (deficit ** 1.35) * lift_strength * shadow_threshold * m
    return np.clip(out + lift, 0.0, 1.0)


def _run_hero_delight_and_pbr(
    body_obj: Any,
    normal_strength: float = 0.42,
    shadow_threshold: float = 0.22,
    shadow_lift: float = 0.48,
) -> dict[str, Any]:
    """Lift baked AI shadows on the hero face UV region and build smoothed Sobel normal + selective PBR."""
    import bpy  # type: ignore[import-not-found]
    import numpy as np  # type: ignore[import-not-found]

    albedo_img = None
    mat = body_obj.data.materials[0] if body_obj.data.materials else None
    bsdf = None
    if mat and mat.use_nodes and mat.node_tree:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf and bsdf.inputs.get("Base Color") and bsdf.inputs["Base Color"].is_linked:
            from_n = bsdf.inputs["Base Color"].links[0].from_node
            if from_n.type == "TEX_IMAGE" and from_n.image is not None:
                albedo_img = from_n.image

    if albedo_img is None:
        return {"delighted": False, "normal_map_updated": False}

    w, h = int(albedo_img.size[0]), int(albedo_img.size[1])
    if w <= 1 or h <= 1:
        return {"delighted": False, "normal_map_updated": False}

    # Build a soft UV mask covering the front-head/face region (top 24% height, front -Y side)
    me = body_obj.data
    mw = body_obj.matrix_world
    zs = [(mw @ v.co).z for v in me.vertices]
    ys = [(mw @ v.co).y for v in me.vertices]
    z_min, z_max = min(zs), max(zs)
    y_mid = (min(ys) + max(ys)) * 0.5
    total_h = max(1e-4, z_max - z_min)
    face_z_floor = z_min + 0.76 * total_h

    face_mask = np.zeros((h, w), dtype=np.float32)
    uv_layer = me.uv_layers.active.data if me.uv_layers else None
    face_uv_hits = 0
    if uv_layer is not None:
        rad_px = max(4, w // 128)
        for poly in me.polygons:
            for li in poly.loop_indices:
                wco = mw @ me.vertices[me.loops[li].vertex_index].co
                if wco.z >= face_z_floor and wco.y <= y_mid + 0.02:
                    u, v = uv_layer[li].uv
                    px_x = int(round(max(0.0, min(1.0, u)) * (w - 1)))
                    px_y = int(round(max(0.0, min(1.0, v)) * (h - 1)))
                    y0, y1 = max(0, px_y - rad_px), min(h, px_y + rad_px + 1)
                    x0, x1 = max(0, px_x - rad_px), min(w, px_x + rad_px + 1)
                    face_mask[y0:y1, x0:x1] = 1.0
                    face_uv_hits += 1

    px = np.array(albedo_img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    rgb = px[..., :3]
    delighted = False
    if face_uv_hits > 0:
        px[..., :3] = delight_face_albedo_rgb(
            rgb, face_mask, shadow_threshold=shadow_threshold, lift_strength=shadow_lift
        )
        albedo_img.pixels.foreach_set(px.ravel())
        albedo_img.pack()
        delighted = True

    # Smoothed Sobel normal map with damped strength over facial skin to prevent brushstroke noise
    normal_updated = False
    if bsdf is not None and mat is not None and mat.node_tree is not None:
        rgb_new = px[..., :3]
        luma = 0.299 * rgb_new[..., 0] + 0.587 * rgb_new[..., 1] + 0.114 * rgb_new[..., 2]
        luma_s = (
            luma
            + np.roll(luma, 1, axis=0)
            + np.roll(luma, -1, axis=0)
            + np.roll(luma, 1, axis=1)
            + np.roll(luma, -1, axis=1)
        ) / 5.0
        gx = (np.roll(luma_s, -1, axis=1) - np.roll(luma_s, 1, axis=1)) * 2.2
        gy = (np.roll(luma_s, -1, axis=0) - np.roll(luma_s, 1, axis=0)) * 2.2
        damp = 1.0 - 0.65 * face_mask
        nx = -gx * 2.0 * damp
        ny = -gy * 2.0 * damp
        nz = np.ones_like(luma_s)
        length = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
        norm_rgba = np.ones((h, w, 4), dtype=np.float32)
        norm_rgba[..., 0] = np.clip((nx / length) * 0.5 + 0.5, 0.0, 1.0)
        norm_rgba[..., 1] = np.clip((ny / length) * 0.5 + 0.5, 0.0, 1.0)
        norm_rgba[..., 2] = np.clip((nz / length) * 0.5 + 0.5, 0.0, 1.0)

        nrm_img = bpy.data.images.get("_HeroSobelNormal") or bpy.data.images.new(
            "_HeroSobelNormal", width=w, height=h, alpha=False
        )
        nrm_img.colorspace_settings.name = "Non-Color"
        nrm_img.pixels.foreach_set(norm_rgba.ravel())
        nrm_img.pack()

        nt = mat.node_tree
        tex_n = next((n for n in nt.nodes if n.name == "_HeroSobelNormTex"), None)
        if tex_n is None:
            tex_n = nt.nodes.new("ShaderNodeTexImage")
            tex_n.name = "_HeroSobelNormTex"
        tex_n.image = nrm_img
        nmap_n = next((n for n in nt.nodes if n.name == "_HeroSobelNormMap"), None)
        if nmap_n is None:
            nmap_n = nt.nodes.new("ShaderNodeNormalMap")
            nmap_n.name = "_HeroSobelNormMap"
        nmap_n.inputs["Strength"].default_value = float(normal_strength)
        nt.links.new(tex_n.outputs["Color"], nmap_n.inputs["Color"])
        nt.links.new(nmap_n.outputs["Normal"], bsdf.inputs["Normal"])
        normal_updated = True

    return {
        "delighted": delighted,
        "face_uv_hits": face_uv_hits,
        "normal_map_updated": normal_updated,
        "normal_strength": float(normal_strength),
    }


def _extract_cli_args(argv: list[str]) -> list[str]:
    if "--" in argv:
        return argv[argv.index("--") + 1 :]
    return argv


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Refina olhos, boca, dentes, delighting facial e PBR de um personagem .glb no Blender 5.3."
    )
    parser.add_argument("--input", required=True, help="GLB rigado de entrada.")
    parser.add_argument("--output", required=True, help="GLB refinado de saída.")
    parser.add_argument(
        "--mode",
        choices=["abomination", "hero"],
        default="abomination",
        help="Preset de refino: 'abomination' (olhos emissivos + dentes 3D) ou 'hero' (delighting facial + PBR seletivo).",
    )
    parser.add_argument(
        "--stages",
        default="sculpt,eyes,mouth,pbr",
        help="Lista separada por vírgula: sculpt,eyes,mouth,pbr (no modo hero: delight,pbr).",
    )
    parser.add_argument(
        "--shadow-threshold",
        type=float,
        default=0.22,
        help="Limiar de luminância para levantar sombras assadas no rosto (modo hero, padrão: 0.22).",
    )
    parser.add_argument(
        "--shadow-lift",
        type=float,
        default=0.48,
        help="Intensidade do delighting nas órbitas/queixo (modo hero, padrão: 0.48).",
    )
    parser.add_argument("--render-sheet", default=None, help="PNG 3-ângulos do rosto para inspeção.")
    parser.add_argument("--render-size", type=int, default=512, help="Tamanho de cada painel.")
    parser.add_argument("--eye-radius", type=float, default=0.0165, help="Raio do globo ocular (m).")
    parser.add_argument("--eye-y-offset", type=float, default=0.010, help="Recuo Y do olho dentro da órbita (m).")
    parser.add_argument("--eye-emission", type=float, default=2.6, help="Intensidade emissiva âmbar dos olhos.")
    parser.add_argument("--mouth-width", type=float, default=0.092, help="Largura da arcada dentária (m).")
    parser.add_argument("--mouth-height", type=float, default=0.062, help="Abertura vertical entre arcadas (m).")
    parser.add_argument("--tooth-scale", type=float, default=1.28, help="Escala multiplicadora dos dentes.")
    parser.add_argument("--normal-strength", type=float, default=0.65, help="Força do normal map Sobel.")
    parser.add_argument("--socket-carve-depth", type=float, default=0.010, help="Profundidade das órbitas (m).")
    parser.add_argument("--mouth-carve-depth", type=float, default=0.020, help="Profundidade da cavidade bucal (m).")
    parser.add_argument("--no-draco", action="store_true", help="Desativa compressão Draco.")
    parser.add_argument("--report", default=None, help="Caminho opcional do relatório JSON.")
    return parser


def _create_eye_texture(size: int = 256) -> Any:
    """Create a realistic glowing pale-gold undead eye texture with dark bruised edge."""
    import bpy  # type: ignore[import-not-found]
    import numpy as np  # type: ignore[import-not-found]

    img = bpy.data.images.new("_AbomEyeTex", width=size, height=size, alpha=False)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    nx = (xx / (size - 1) - 0.5) * 2.0
    ny = (yy / (size - 1) - 0.5) * 2.0
    r = np.sqrt(nx * nx + ny * ny)
    # Note: image pixels are stored in linear/sRGB; use high-value pale gold center -> amber -> dark brown edge
    t = np.clip(r / 0.85, 0.0, 1.0)
    out = np.ones((size, size, 4), dtype=np.float32)
    out[..., 0] = np.clip(1.0 - (t ** 2.2) * 0.82, 0.0, 1.0)
    out[..., 1] = np.clip(0.92 - (t ** 1.4) * 0.86, 0.0, 1.0)
    out[..., 2] = np.clip(0.62 - (t ** 0.9) * 0.60, 0.0, 1.0)
    img.pixels.foreach_set(out.ravel())
    img.pack()
    return img


def _make_emissive_eye_material(emission_strength: float) -> Any:
    import bpy  # type: ignore[import-not-found]

    mat = bpy.data.materials.new("Abom_Eye_Glow")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = _create_eye_texture(256)

    bsdf.inputs["Roughness"].default_value = 0.10
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Emission Strength"].default_value = float(emission_strength)

    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def _make_simple_pbr_mat(
    name: str,
    rgba: tuple[float, float, float, float],
    roughness: float,
    metallic: float = 0.0,
) -> Any:
    import bpy  # type: ignore[import-not-found]

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def _make_tooth_material() -> Any:
    """Create procedural tooth material image (bloody root -> aged yellow ivory tip)."""
    import bpy  # type: ignore[import-not-found]
    import numpy as np  # type: ignore[import-not-found]

    size = 128
    img = bpy.data.images.new("_AbomToothTex", width=size, height=size, alpha=False)
    yy, _ = np.mgrid[0:size, 0:size].astype(np.float32)
    t = yy / (size - 1)  # 0=root (bloody gum line), 1=sharp ivory tip

    out = np.ones((size, size, 4), dtype=np.float32)
    # Blend from dark dried crimson blood -> stained brown -> aged ivory bone
    r = np.where(t < 0.35, 0.28 + (t / 0.35) * 0.40, 0.68 + ((t - 0.35) / 0.65) * 0.24)
    g = np.where(t < 0.35, 0.04 + (t / 0.35) * 0.48, 0.52 + ((t - 0.35) / 0.65) * 0.32)
    b = np.where(t < 0.35, 0.03 + (t / 0.35) * 0.30, 0.33 + ((t - 0.35) / 0.65) * 0.32)
    out[..., 0] = np.clip(r, 0.0, 1.0)
    out[..., 1] = np.clip(g, 0.0, 1.0)
    out[..., 2] = np.clip(b, 0.0, 1.0)
    img.pixels.foreach_set(out.ravel())
    img.pack()

    mat = bpy.data.materials.new("Abom_Teeth_Bone")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    bsdf.inputs["Roughness"].default_value = 0.28
    bsdf.inputs["Metallic"].default_value = 0.0
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])
    return mat


def _bind_object_to_head_bone(obj: Any, armature: Any, head_bone_name: str = "Head") -> None:
    """Rigidly bind 100% of mesh vertices to the canonical Head bone."""
    import bpy  # type: ignore[import-not-found]

    obj.vertex_groups.clear()
    vg = obj.vertex_groups.new(name=head_bone_name)
    if len(obj.data.vertices) > 0:
        vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    mod = obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = armature
    mw = obj.matrix_world.copy()
    obj.parent = armature
    obj.parent_type = "OBJECT"
    obj.matrix_world = mw


def _apply_smooth_and_uv(obj: Any, mode: str = "planar_front") -> None:
    import bpy  # type: ignore[import-not-found]

    me = obj.data
    if len(me.polygons) > 0:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.update()
    if mode == "planar_front" and not me.uv_layers:
        uv_layer = me.uv_layers.new(name="UVMap").data
        xs = [v.co.x for v in me.vertices]
        zs = [v.co.z for v in me.vertices]
        x0, x1 = min(xs), max(xs)
        z0, z1 = min(zs), max(zs)
        dx = max(1e-5, x1 - x0)
        dz = max(1e-5, z1 - z0)
        for poly in me.polygons:
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                uv_layer[li].uv = ((co.x - x0) / dx, (co.z - z0) / dz)


def _raycast_face_surface(deps: Any, target_obj: Any, x: float, z: float) -> float | None:
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]

    ok, loc, _, _, hit_obj, _ = bpy.context.scene.ray_cast(
        deps, Vector((x, -1.0, z)), Vector((0.0, 1.0, 0.0))
    )
    if ok and hit_obj == target_obj:
        return float(loc.y)
    return None


def _run_sculpt_stage(
    mesh_obj: Any,
    eye_r: Any,
    eye_l: Any,
    nose: Any,
    mouth: Any,
    socket_depth: float,
    mouth_depth: float,
) -> dict[str, Any]:
    """Locally subdivide the face and carve sockets, brow ridge, nose, and mouth cavity."""
    import bmesh  # type: ignore[import-not-found]
    import numpy as np  # type: ignore[import-not-found]
    import bpy  # type: ignore[import-not-found]

    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    mw = mesh_obj.matrix_world
    mw_inv = mw.inverted()

    # Subdivide edges strictly inside the front face patch for 4x local mesh density.
    face_edges = []
    for e in bm.edges:
        w0 = mw @ e.verts[0].co
        w1 = mw @ e.verts[1].co
        mid = (w0 + w1) * 0.5
        if 2.02 <= mid.z <= 2.31 and mid.y < -0.225 and -0.14 <= mid.x <= 0.10:
            face_edges.append(e)

    before_verts = len(bm.verts)
    if face_edges:
        bmesh.ops.subdivide_edges(bm, edges=face_edges, cuts=1, use_grid_fill=True)
    bm.verts.ensure_lookup_table()
    after_verts = len(bm.verts)

    # Sculpt smooth cosine-falloff facial features.
    sculpted_count = 0
    for v in bm.verts:
        w = mw @ v.co
        if not (2.01 <= w.z <= 2.33 and w.y < -0.22 and -0.15 <= w.x <= 0.12):
            continue
        dy = 0.0

        # 1. Recessed orbital eye sockets (both eyes)
        for ec in (eye_r, eye_l):
            dx = (w.x - ec.x) / 0.028
            dz = (w.z - ec.z) / 0.023
            r2 = dx * dx + dz * dz
            if r2 < 1.0:
                dy += socket_depth * (0.5 * (1.0 + math.cos(math.pi * math.sqrt(r2))))
            # Subtle angry supraorbital brow ridge overhang right above each eye
            bdx = (w.x - ec.x) / 0.036
            bdz = (w.z - (ec.z + 0.026)) / 0.014
            br2 = bdx * bdx + bdz * bdz
            if br2 < 1.0:
                dy -= 0.012 * (0.5 * (1.0 + math.cos(math.pi * math.sqrt(br2))))

        # 2. Cheekbone pop below eye sockets
        for ec in (eye_r, eye_l):
            cdx = (w.x - (ec.x + (0.012 if ec.x > -0.02 else -0.012))) / 0.032
            cdz = (w.z - (ec.z - 0.036)) / 0.020
            cr2 = cdx * cdx + cdz * cdz
            if cr2 < 1.0:
                dy -= 0.008 * (0.5 * (1.0 + math.cos(math.pi * math.sqrt(cr2))))

        # 3. Crisp undead nasal cavity indentation
        ndx = (w.x - nose.x) / 0.018
        ndz = (w.z - nose.z) / 0.020
        nr2 = ndx * ndx + ndz * ndz
        if nr2 < 1.0:
            dy += 0.016 * (0.5 * (1.0 + math.cos(math.pi * math.sqrt(nr2))))

        # 4. Deepened open roaring mouth cavity
        mdx = (w.x - mouth.x) / 0.068
        mdz = (w.z - mouth.z) / 0.048
        mr2 = mdx * mdx + mdz * mdz
        if mr2 < 1.0:
            dy += mouth_depth * (0.5 * (1.0 + math.cos(math.pi * math.sqrt(mr2))))

        if abs(dy) > 1e-6:
            w.y += dy  # +Y is inward (deeper into head)
            v.co = mw_inv @ w
            sculpted_count += 1

    # Do NOT call recalc_face_normals on partial/non-manifold AI meshes (flips thin jaw faces).
    bm.to_mesh(mesh_obj.data)
    bm.free()
    mesh_obj.data.polygons.foreach_set("use_smooth", [True] * len(mesh_obj.data.polygons))
    mesh_obj.data.update()

    return {
        "face_edges_subdivided": len(face_edges),
        "verts_before": before_verts,
        "verts_after": after_verts,
        "verts_sculpted": sculpted_count,
    }


def _build_eyes(
    armature: Any,
    eye_r: Any,
    eye_l: Any,
    eye_radius: float,
    eye_y_offset: float,
    emission_strength: float,
) -> list[Any]:
    """Build deep-set glowing undead eyeballs nestled tightly inside the carved sockets."""
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]

    eye_mat = _make_emissive_eye_material(emission_strength)

    created = []
    for side, ec, yaw_deg in (("R", eye_r, -12.0), ("L", eye_l, 12.0)):
        pos = Vector((ec.x, ec.y + eye_y_offset, ec.z))

        # Sculpted glowing undead eye filling the orbital socket cleanly (fierce angled shape)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=eye_radius, location=pos)
        ball = bpy.context.active_object
        ball.name = f"Abom_Eye_{side}"
        ball.scale = (1.16, 0.72, 0.62)
        bpy.ops.object.transform_apply(scale=True)

        # Planar front UV facing -Y centered on the sphere's actual vertex centroid!
        me = ball.data
        uv_layer = me.uv_layers.active.data if me.uv_layers else me.uv_layers.new(name="UVMap").data
        xs = [v.co.x for v in me.vertices]
        zs = [v.co.z for v in me.vertices]
        cx = (min(xs) + max(xs)) * 0.5
        cz = (min(zs) + max(zs)) * 0.5
        half_x = max(1e-5, (max(xs) - min(xs)) * 0.5)
        half_z = max(1e-5, (max(zs) - min(zs)) * 0.5)
        for poly in me.polygons:
            for li in poly.loop_indices:
                vco = me.vertices[me.loops[li].vertex_index].co
                u = 0.5 + ((vco.x - cx) / (half_x * 2.05))
                v = 0.5 + ((vco.z - cz) / (half_z * 2.05))
                uv_layer[li].uv = (max(0.0, min(1.0, u)), max(0.0, min(1.0, v)))

        # Slight angry downward-inward slant (matching fierce monster brow)
        ball.rotation_euler = (math.radians(-6.0), math.radians(-10.0 if side == "R" else 10.0), math.radians(yaw_deg))
        ball.data.materials.append(eye_mat)
        _apply_smooth_and_uv(ball, mode="none")
        _bind_object_to_head_bone(ball, armature, "Head")
        created.append(ball)

    return created


def _build_mouth_and_teeth(
    armature: Any,
    mouth: Any,
    mouth_width: float,
    mouth_height: float,
    tooth_scale: float,
) -> list[Any]:
    """Build dark wet oral cavity, recessed gums, snarling tongue, and jagged 3D teeth."""
    import bmesh  # type: ignore[import-not-found]
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]

    gum_mat = _make_simple_pbr_mat("Abom_Mouth_Gums", (0.14, 0.015, 0.015, 1.0), roughness=0.22)
    cavity_mat = _make_simple_pbr_mat("Abom_Mouth_Cavity", (0.025, 0.004, 0.005, 1.0), roughness=0.40)
    tooth_mat = _make_tooth_material()

    created = []

    # 1. Deeply recessed pitch-dark throat backing sitting INSIDE the open skull/jaw (never protruding!)
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=16,
        ring_count=12,
        radius=1.0,
        location=(mouth.x, mouth.y + 0.048, mouth.z - 0.004),
    )
    cav = bpy.context.active_object
    cav.name = "Abom_MouthCavity"
    cav.scale = (mouth_width * 0.50, 0.022, mouth_height * 0.58)
    bpy.ops.object.transform_apply(scale=True)
    cav.data.materials.append(cavity_mat)
    _apply_smooth_and_uv(cav, mode="planar_front")
    _bind_object_to_head_bone(cav, armature, "Head")
    created.append(cav)

    # 2. Recessed upper & lower dark crimson gum bands + jagged bone-ivory teeth seated INSIDE jaw opening
    bm_teeth = bmesh.new()
    uv_layer = bm_teeth.loops.layers.uv.new("UVMap")

    def add_tooth(pos: Vector, rad: float, height: float, tilt_x: float, tilt_y: float, point_down: bool) -> None:
        ret = bmesh.ops.create_cone(
            bm_teeth,
            cap_ends=True,
            cap_tris=False,
            segments=7,
            radius1=rad,
            radius2=rad * 0.14,
            depth=height,
        )
        verts = ret["verts"]
        for v in verts:
            local_z = v.co.z / max(1e-5, height)
            v.co.y -= 0.002 * (local_z + 0.5)
            x, y, z = v.co.x, v.co.y, v.co.z
            if point_down:
                y, z = -y, -z
            cz, sz = math.cos(tilt_x), math.sin(tilt_x)
            y2 = y * cz - z * sz
            z2 = y * sz + z * cz
            cy, sy = math.cos(tilt_y), math.sin(tilt_y)
            x3 = x * cy + z2 * sy
            z3 = -x * sy + z2 * cy
            v.co = pos + Vector((x3, y2, z3))

        for f in bm_teeth.faces:
            if all(v in verts for v in f.verts):
                for loop in f.loops:
                    co = loop.vert.co
                    if point_down:
                        t_val = (pos.z + height * 0.5 - co.z) / max(1e-5, height)
                    else:
                        t_val = (co.z - (pos.z - height * 0.5)) / max(1e-5, height)
                    loop[uv_layer].uv = (0.5, max(0.0, min(1.0, t_val)))

    # Upper arch tucked cleanly under upper lip (visible sharp bone fangs!)
    n_upper = 9
    for i in range(n_upper):
        u = (i / (n_upper - 1)) * 2.0 - 1.0
        x = mouth.x + u * (mouth_width * 0.41)
        y = mouth.y + 0.008 + (u * u) * 0.022
        z_base = mouth.z + mouth_height * 0.36 - (u * u) * 0.007
        is_canine = i in (1, 7)
        t_h = (0.025 if is_canine else (0.017 if abs(u) < 0.5 else 0.014)) * tooth_scale
        t_r = (0.0056 if is_canine else 0.0044) * tooth_scale
        yaw_tilt = u * 0.18 + (0.05 if i % 2 == 0 else -0.05)
        pitch_tilt = -0.10 if is_canine else -0.04
        add_tooth(Vector((x, y, z_base)), t_r, t_h, pitch_tilt, yaw_tilt, point_down=True)

    # Lower arch emerging clearly from inside the lower bloody jaw
    n_lower = 9
    for i in range(n_lower):
        u = (i / (n_lower - 1)) * 2.0 - 1.0
        x = mouth.x + u * (mouth_width * 0.38)
        y = mouth.y + 0.012 + (u * u) * 0.020
        z_base = mouth.z - mouth_height * 0.40 + (u * u) * 0.006
        is_fang = i in (1, 7)
        t_h = (0.021 if is_fang else (0.014 if i % 2 == 0 else 0.011)) * tooth_scale
        t_r = (0.0050 if is_fang else 0.0040) * tooth_scale
        yaw_tilt = -u * 0.16 + (-0.05 if i % 2 == 0 else 0.05)
        pitch_tilt = 0.12 if is_fang else 0.06
        add_tooth(Vector((x, y, z_base)), t_r, t_h, pitch_tilt, yaw_tilt, point_down=False)

    teeth_me = bpy.data.meshes.new("Abom_TeethMesh")
    bm_teeth.to_mesh(teeth_me)
    bm_teeth.free()
    teeth_obj = bpy.data.objects.new("Abom_Teeth", teeth_me)
    bpy.context.scene.collection.objects.link(teeth_obj)
    teeth_obj.data.materials.append(tooth_mat)
    _apply_smooth_and_uv(teeth_obj, mode="none")
    _bind_object_to_head_bone(teeth_obj, armature, "Head")
    created.append(teeth_obj)

    return created


def _run_pbr_stage(normal_strength: float) -> dict[str, Any]:
    """Build a 2048x2048 Sobel tangent-space Normal Map + refine blood/cloth/skin roughness."""
    import bpy  # type: ignore[import-not-found]
    import numpy as np  # type: ignore[import-not-found]

    img = bpy.data.images.get("Image_0")
    mat = bpy.data.materials.get("PBR_Material")
    if img is None or mat is None or not mat.use_nodes:
        return {"normal_map_created": False, "roughness_refined": False}

    w, h = img.size[0], img.size[1]
    px = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    rgb = px[..., :3]
    luma = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]

    # Fast vectorized Sobel height -> tangent-space normal map
    gx = (
        np.roll(luma, -1, axis=1) - np.roll(luma, 1, axis=1)
    ) * 2.5
    gy = (
        np.roll(luma, -1, axis=0) - np.roll(luma, 1, axis=0)
    ) * 2.5

    nx = -gx * 2.2
    ny = -gy * 2.2
    nz = np.ones_like(luma)
    length = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    norm_rgba = np.ones((h, w, 4), dtype=np.float32)
    norm_rgba[..., 0] = np.clip((nx / length) * 0.5 + 0.5, 0.0, 1.0)
    norm_rgba[..., 1] = np.clip((ny / length) * 0.5 + 0.5, 0.0, 1.0)
    norm_rgba[..., 2] = np.clip((nz / length) * 0.5 + 0.5, 0.0, 1.0)

    nrm_img = bpy.data.images.get("_AbomSobelNormal")
    if nrm_img is None:
        nrm_img = bpy.data.images.new("_AbomSobelNormal", width=w, height=h, alpha=False)
    nrm_img.colorspace_settings.name = "Non-Color"
    nrm_img.pixels.foreach_set(norm_rgba.ravel())
    nrm_img.pack()

    # Wire Normal Map node into Principled BSDF
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is not None:
        tex_n = next((n for n in nt.nodes if n.name == "_SobelNormalTex"), None)
        if tex_n is None:
            tex_n = nt.nodes.new("ShaderNodeTexImage")
            tex_n.name = "_SobelNormalTex"
        tex_n.image = nrm_img
        nmap_n = next((n for n in nt.nodes if n.name == "_SobelNormalMap"), None)
        if nmap_n is None:
            nmap_n = nt.nodes.new("ShaderNodeNormalMap")
            nmap_n.name = "_SobelNormalMap"
        nmap_n.inputs["Strength"].default_value = float(normal_strength)
        nt.links.new(tex_n.outputs["Color"], nmap_n.inputs["Color"])
        nt.links.new(nmap_n.outputs["Normal"], bsdf.inputs["Normal"])

    # Refine roughness map (Image_1 Green channel in glTF MR texture)
    mr_img = bpy.data.images.get("Image_1")
    roughness_refined = False
    if mr_img is not None and mr_img.size[0] == w and mr_img.size[1] == h:
        mr = np.array(mr_img.pixels[:], dtype=np.float32).reshape((h, w, 4))
        # Wet fresh crimson blood -> glossy wet (roughness ~0.20)
        is_blood = (rgb[..., 0] > 0.16) & (rgb[..., 0] > rgb[..., 1] * 1.95) & (rgb[..., 0] > rgb[..., 2] * 1.95)
        # Dark charcoal hood / olive cloth -> matte fabric (roughness ~0.90)
        is_dark_cloth = (luma < 0.16) & (~is_blood)
        # Organic skin/bone base
        rough = np.full_like(luma, 0.56)
        rough[is_dark_cloth] = 0.90
        rough[is_blood] = 0.20
        mr[..., 1] = rough  # G = Roughness
        mr[..., 2] = 0.0    # B = Metallic (organic creature)
        mr_img.pixels.foreach_set(mr.ravel())
        mr_img.pack()
        roughness_refined = True

    return {
        "normal_map_created": True,
        "normal_map_size": [w, h],
        "normal_strength": float(normal_strength),
        "roughness_refined": roughness_refined,
    }


def _render_face_3view(output_png: str, size: int = 512) -> None:
    """Render Front | 3/4 Left | 3/4 Right tight face close-ups and stitch into one PNG."""
    import tempfile
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]

    sys.path.insert(0, SCRIPT_DIR)
    from character_style_kit import setup_character_studio_rig  # type: ignore[import-not-found]

    target = Vector((-0.022, -0.275, 2.180))
    setup_character_studio_rig(target, 0.58, size=size, exposure=0.45)

    # Add a soft close frontal fill so carved eye sockets & 3D teeth read crisply
    eye_fill_data = bpy.data.lights.new("_FaceFill", type="AREA")
    eye_fill_data.energy = 28.0
    eye_fill_data.size = 0.8
    eye_fill = bpy.data.objects.new("_FaceFill", eye_fill_data)
    bpy.context.scene.collection.objects.link(eye_fill)
    eye_fill.location = target + Vector((0.0, -0.95, 0.10))
    eye_fill.rotation_euler = (target - eye_fill.location).to_track_quat("-Z", "Y").to_euler()

    angles = [
        ("front", Vector((0.0, -0.98, 0.04))),
        ("left34", Vector((-0.46, -0.86, 0.05))),
        ("right34", Vector((0.46, -0.86, 0.05))),
    ]
    tmp_files = []
    with tempfile.TemporaryDirectory() as tmpdir:
        for name, off in angles:
            cam_d = bpy.data.cameras.new(f"_FCam_{name}")
            cam_d.type = "PERSP"
            cam_d.lens = 85.0
            cam = bpy.data.objects.new(f"_FCam_{name}", cam_d)
            bpy.context.scene.collection.objects.link(cam)
            cam.location = target + off
            cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
            bpy.context.scene.camera = cam
            fp = os.path.join(tmpdir, f"{name}.png")
            bpy.context.scene.render.filepath = fp
            bpy.ops.render.render(write_still=True)
            bpy.data.objects.remove(cam, do_unlink=True)
            tmp_files.append((name, fp))

        # Stitch via Blender image API or external Pillow call
        stitch_code = (
            "from PIL import Image, ImageDraw\n"
            f"files = {tmp_files!r}\n"
            f"sz = {size}\n"
            "sheet = Image.new('RGB', (sz * len(files), sz + 32), (21, 26, 34))\n"
            "draw = ImageDraw.Draw(sheet)\n"
            "for i, (lbl, p) in enumerate(files):\n"
            "    sheet.paste(Image.open(p).convert('RGB'), (i * sz, 32))\n"
            "    draw.text((i * sz + 12, 8), lbl, fill=(235, 240, 248))\n"
            f"sheet.save({os.path.abspath(output_png)!r})\n"
        )
        os.makedirs(os.path.dirname(os.path.abspath(output_png)), exist_ok=True)
        subprocess.check_call(["uv", "run", "--with", "pillow", "python3", "-c", stitch_code])


def _run_in_blender(args: argparse.Namespace) -> int:
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]

    stages = {s.strip().lower() for s in args.stages.split(",") if s.strip()}
    input_path = os.path.abspath(args.input)
    output_path = os.path.abspath(args.output)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=input_path)

    armature = next((o for o in bpy.context.scene.objects if o.type == "ARMATURE"), None)
    body_obj = next(
        (o for o in bpy.context.scene.objects if o.type == "MESH" and o.name != "Icosphere"),
        None,
    )
    if armature is None or body_obj is None:
        print("ERRO: modelo de entrada precisa ter ARMATURE e malha do personagem.", file=sys.stderr)
        return 2

    # Remove stray Icosphere helper created by some glTF exporters
    ico = bpy.data.objects.get("Icosphere")
    if ico is not None:
        bpy.data.objects.remove(ico, do_unlink=True)

    stats: dict[str, Any] = {"mode": args.mode, "stages": sorted(stages)}

    if args.mode == "hero":
        stats["hero_refine"] = _run_hero_delight_and_pbr(
            body_obj,
            normal_strength=args.normal_strength,
            shadow_threshold=args.shadow_threshold,
            shadow_lift=args.shadow_lift,
        )
    else:
        # Probe exact front surface Y coordinates via raycast before carving.
        deps = bpy.context.evaluated_depsgraph_get()
        eye_r = Vector(DEFAULT_LANDMARKS["eye_r"])
        eye_l = Vector(DEFAULT_LANDMARKS["eye_l"])
        nose = Vector(DEFAULT_LANDMARKS["nose"])
        mouth = Vector(DEFAULT_LANDMARKS["mouth"])

        for label, pt in (("eye_r", eye_r), ("eye_l", eye_l), ("nose", nose), ("mouth", mouth)):
            hy = _raycast_face_surface(deps, body_obj, pt.x, pt.z)
            if hy is not None:
                pt.y = hy
            print(f"[refine] Landmark {label}: {[round(c, 4) for c in pt]}", flush=True)

        if "sculpt" in stages:
            stats["sculpt"] = _run_sculpt_stage(
                body_obj,
                eye_r,
                eye_l,
                nose,
                mouth,
                socket_depth=args.socket_carve_depth,
                mouth_depth=args.mouth_carve_depth,
            )

        if "eyes" in stages:
            eye_objs = _build_eyes(
                armature,
                eye_r,
                eye_l,
                eye_radius=args.eye_radius,
                eye_y_offset=args.eye_y_offset,
                emission_strength=args.eye_emission,
            )
            stats["eyes"] = {"objects_added": [o.name for o in eye_objs]}

        if "mouth" in stages:
            mouth_objs = _build_mouth_and_teeth(
                armature,
                mouth,
                mouth_width=args.mouth_width,
                mouth_height=args.mouth_height,
                tooth_scale=args.tooth_scale,
            )
            stats["mouth"] = {"objects_added": [o.name for o in mouth_objs]}

        if "pbr" in stages:
            stats["pbr"] = _run_pbr_stage(normal_strength=args.normal_strength)

    # Count final triangles and export rigged GLB.
    total_tris = 0
    meshes_all = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for m in meshes_all:
        m.data.calc_loop_triangles()
        total_tris += len(m.data.loop_triangles)

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        export_yup=True,
        export_skins=True,
        export_all_influences=False,
        export_draco_mesh_compression_enable=not args.no_draco,
        export_draco_mesh_compression_level=6,
        export_image_format="WEBP",
        export_image_quality=88,
    )

    stats["output"] = output_path
    stats["after_tris"] = total_tris
    stats["after_bytes"] = os.path.getsize(output_path)
    stats["mesh_count"] = len(meshes_all)
    stats["material_count"] = len(bpy.data.materials)

    if args.report:
        rp = os.path.abspath(args.report)
        os.makedirs(os.path.dirname(rp), exist_ok=True)
        with open(rp, "w", encoding="utf-8") as f:
            json.dump(stats, f, indent=2, ensure_ascii=False)

    if args.render_sheet:
        _render_face_3view(args.render_sheet, size=args.render_size)

    print(f"REFINE_REPORT:{json.dumps(stats, ensure_ascii=False)}", flush=True)
    return 0


def main(argv: list[str] | None = None) -> int:
    raw_argv = _extract_cli_args(sys.argv[1:] if argv is None else argv)
    try:
        import bpy  # noqa: F401  # type: ignore[import-not-found]
        inside_blender = True
    except ImportError:
        inside_blender = False

    if not inside_blender:
        cmd = [
            BLENDER_BIN,
            "--background",
            "--python",
            os.path.abspath(__file__),
            "--",
            *raw_argv,
        ]
        return subprocess.run(cmd, check=False).returncode

    args = build_parser().parse_args(raw_argv)
    return _run_in_blender(args)


if __name__ == "__main__":
    sys.exit(main())
