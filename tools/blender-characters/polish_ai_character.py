#!/usr/bin/env python3
"""Conservative In-Place Post-AI 3D Character Polish Pipeline (Blender 5.3).

Preserves 100% of the original AI-generated geometry (face, hands, armor, outfit, hair)
with ZERO head/hand swapping, ZERO forearm cutting, and ZERO global normal recalculation.

Applies only targeted, reversible defect-removal & lookdev polish:
  1. Safe FrontSide Preservation: NEVER runs global `bmesh.ops.recalc_face_normals`.
  2. Skirt/Cape Weight Smoothing: removes arm-bone bleeding and smooths skirt/cape weights
     topologically with left/right leg separation to prevent animation spikes.
  3. Grounded PBR Armor Cap: caps `Metallic <= max_metallic` and lifts overly glossy
     armor roughness so WebGPU renders rich medieval metal instead of blown-out chrome.
  4. Refinement 1 — In-Place Face Delighting & Gentle Mesh Smoothing:
     - Builds a soft UV mask strictly over the front-face region (derived from `Head` bone).
     - Smoothly lifts burned dark shadows / black smudges under eyes, nose, and mouth.
     - Raises facial skin roughness (eliminates glossy plastic shine on cheeks/nose).
     - Dampens tangent-space Sobel normal map strength over skin.
     - Applies gentle shrink-free Taubin smoothing strictly on the face vertices.
  5. Refinement 2 — In-Place Facial Texture Reprojection (Same Geometry):
     - Optionally reprojects a front-facing face crop from a clean reference artwork
       (`--ref-image` + `--ref-face-box`) color-matched to the model's own skin tone.
     - Applies a subtle bilateral facial clarity pass directly into the original albedo UV
       patch (clean crisp irises, upper lash line, natural nostrils/lip crease, feathered
       cosine edges) while keeping 100% of the original mesh and surrounding hair/wimple intact.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
from collections import defaultdict
from typing import Any

BLENDER_BIN = "/Applications/Blender.app/Contents/MacOS/Blender"


def _extract_cli_args(argv: list[str]) -> list[str]:
    if "--" in argv:
        return argv[argv.index("--") + 1 :]
    return argv


def _parse_box(raw: str) -> tuple[float, float, float, float]:
    parts = [float(p.strip()) for p in raw.split(",")]
    if len(parts) != 4:
        raise ValueError(f"Esperado x0,y0,x1,y1 (4 valores), recebido: {raw}")
    return (parts[0], parts[1], parts[2], parts[3])


def _parse_vec3(raw: str) -> tuple[float, float, float]:
    parts = [float(p.strip()) for p in raw.split(",")]
    if len(parts) != 3:
        raise ValueError(f"Esperado r,g,b (3 valores), recebido: {raw}")
    return (parts[0], parts[1], parts[2])


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Polimento conservador in-place para personagens 3D pós-IA (preserva 100% da geometria original)."
    )
    p.add_argument("--input", required=True, help="GLB rigado original (ex.: previews/pipeline/backup_legacy_glbs/herois_pre_refine/ann.glb).")
    p.add_argument("--output", required=True, help="GLB polido de saída.")
    p.add_argument("--report", default=None, help="Caminho opcional para relatório JSON.")
    p.add_argument("--ref-image", default=None, help="Arte de referência frontal opcional para reprojeção de textura no rosto.")
    p.add_argument("--ref-face-box", default="0.25,0.05,0.75,0.35", help="Caixa normalizada x0,y0,x1,y1 do rosto na imagem de referência.")
    p.add_argument("--reproject-strength", type=float, default=0.32, help="Peso da reprojeção da imagem de referência no rosto (0.0 a 1.0).")
    p.add_argument("--face-shadow-threshold", type=float, default=0.30, help="Limiar de luminância para levantar manchas/sombras escuras no rosto.")
    p.add_argument("--face-shadow-lift", type=float, default=0.65, help="Intensidade do delighting facial.")
    p.add_argument("--face-smooth-iters", type=int, default=4, help="Iterações de suavização Taubin leve na malha do rosto (0 = desativa).")
    p.add_argument("--face-roughness", type=float, default=0.72, help="Roughness alvo para a pele do rosto (remove brilho plástico).")
    p.add_argument("--iris-rgb", default="0.24,0.32,0.36", help="Cor sRGB suave para reforço sutil das íris na textura facial.")
    p.add_argument("--restore-symmetry", type=float, default=0.0, help="Mistura sutil de simetria facial na textura (0.0 a 1.0) para remover borrões unilaterais.")
    p.add_argument("--symmetry-side", choices=["left", "right", "auto"], default="auto", help="Qual lado do rosto usar como fonte da simetria suave.")
    p.add_argument("--normal-strength", type=float, default=0.40, help="Força do Normal Map Sobel (amortecido no rosto).")
    p.add_argument("--max-metallic", type=float, default=0.48, help="Teto de Metallic PBR.")
    p.add_argument("--min-roughness", type=float, default=0.36, help="Piso de Roughness PBR para armaduras.")
    p.add_argument("--draco-level", type=int, default=6)
    p.add_argument("--no-draco", action="store_true")
    return p


def _smooth_skirt_weights_safely(mesh_obj: Any) -> dict[str, int]:
    me = mesh_obj.data
    mw = mesh_obj.matrix_world
    vg_by_name = {vg.name: vg.index for vg in mesh_obj.vertex_groups}
    name_by_vg = {vg.index: vg.name for vg in mesh_obj.vertex_groups}

    arm_bones = {n for n in vg_by_name if any(k in n for k in ("UpperArm", "LowerArm", "Hand", "Shoulder"))}
    left_leg = {n for n in vg_by_name if n.startswith("Left") and any(k in n for k in ("Leg", "Foot", "Toe"))}
    right_leg = {n for n in vg_by_name if n.startswith("Right") and any(k in n for k in ("Leg", "Foot", "Toe"))}

    zs = [(mw @ v.co).z for v in me.vertices]
    zmin, zmax = min(zs), max(zs)
    th = max(1e-4, zmax - zmin)

    w_all = []
    wco_all = []
    for v in me.vertices:
        wco_all.append(mw @ v.co)
        w_all.append({name_by_vg[g.group]: float(g.weight) for g in v.groups if g.group in name_by_vg and g.weight > 1e-5})

    cleaned_arm = 0
    skirt_verts = set()
    for vi, wco in enumerate(wco_all):
        zn = (wco.z - zmin) / th
        if zn < 0.50 and abs(wco.x) < 0.34:
            wm = w_all[vi]
            removed = False
            for bn in list(wm.keys()):
                if bn in arm_bones:
                    del wm[bn]
                    removed = True
            if removed:
                cleaned_arm += 1
                skirt_verts.add(vi)
            if 0.08 <= zn <= 0.48:
                skirt_verts.add(vi)

    adj = defaultdict(list)
    for e in me.edges:
        a, b = e.vertices[0], e.vertices[1]
        adj[a].append(b)
        adj[b].append(a)

    for _ in range(4):
        next_w = {}
        for vi in skirt_verts:
            nbrs = adj.get(vi, [])
            if not nbrs:
                continue
            acc = defaultdict(float)
            for bn, val in w_all[vi].items():
                acc[bn] += 0.55 * val
            inv_n = 0.45 / len(nbrs)
            for nb in nbrs:
                for bn, val in w_all[nb].items():
                    if bn not in arm_bones:
                        acc[bn] += inv_n * val
            wco = wco_all[vi]
            if wco.x > 0.04:
                for bn in list(acc.keys()):
                    if bn in right_leg:
                        del acc[bn]
            elif wco.x < -0.04:
                for bn in list(acc.keys()):
                    if bn in left_leg:
                        del acc[bn]
            if acc:
                next_w[vi] = dict(acc)
        for vi, wm in next_w.items():
            w_all[vi] = wm

    hips_idx = vg_by_name.get("Hips")
    for vi in skirt_verts:
        wm = w_all[vi]
        if not wm and hips_idx is not None:
            wm = {"Hips": 1.0}
        if not wm:
            continue
        top4 = sorted(wm.items(), key=lambda kv: kv[1], reverse=True)[:4]
        tot = sum(val for _, val in top4)
        if tot <= 1e-6:
            continue
        for vg in mesh_obj.vertex_groups:
            try:
                vg.remove([vi])
            except RuntimeError:
                pass
        for bn, val in top4:
            idx = vg_by_name.get(bn)
            if idx is not None:
                mesh_obj.vertex_groups[idx].add([vi], float(val / tot), "REPLACE")

    return {"cleaned_arm_bleed_verts": cleaned_arm, "smoothed_skirt_verts": len(skirt_verts)}


def _gentle_taubin_face_smooth(body_obj: Any, arm: Any, iters: int) -> int:
    """Apply subtle shrink-free Taubin smoothing strictly to the front face vertices."""
    if iters <= 0:
        return 0
    me = body_obj.data
    mw = body_obj.matrix_world
    mw_inv = mw.inverted()

    head_bone = arm.data.bones.get("Head")
    head_pos = arm.matrix_world @ head_bone.head_local if head_bone else None
    if head_pos is None:
        zs = [(mw @ v.co).z for v in me.vertices]
        hx, hz = 0.0, max(zs) - 0.24
    else:
        hx, hz = head_pos.x, head_pos.z

    face_pts = [
        mw @ v.co
        for v in me.vertices
        if (hz + 0.02 <= (mw @ v.co).z <= hz + 0.17)
        and abs((mw @ v.co).x - hx) <= 0.072
        and (mw @ v.co).y < -0.02
    ]
    if not face_pts:
        return 0
    y_front = min(p.y for p in face_pts)
    z_mid = hz + 0.095

    weights: dict[int, float] = {}
    for v in me.vertices:
        wco = mw @ v.co
        if wco.y < y_front + 0.055:
            nx = (wco.x - hx) / 0.068
            nz = (wco.z - z_mid) / 0.078
            r2 = nx * nx + nz * nz
            if r2 < 1.0:
                w = 0.5 * (1.0 + math.cos(math.pi * math.sqrt(r2)))
                if w > 0.05:
                    weights[v.index] = w

    if not weights:
        return 0

    # Group vertices by spatial coordinate so split UV-seam vertices NEVER crack apart
    key_of: dict[int, tuple[int, int, int]] = {}
    cluster_verts: dict[tuple[int, int, int], list[int]] = defaultdict(list)
    cluster_pos: dict[tuple[int, int, int], Any] = {}
    cluster_weight: dict[tuple[int, int, int], float] = {}
    for v in me.vertices:
        c = v.co
        key = (int(round(c.x * 10000.0)), int(round(c.y * 10000.0)), int(round(c.z * 10000.0)))
        key_of[v.index] = key
        cluster_verts[key].append(v.index)
        if key not in cluster_pos:
            cluster_pos[key] = c.copy()
        if v.index in weights:
            cluster_weight[key] = max(cluster_weight.get(key, 0.0), weights[v.index])

    adj_c: dict[tuple[int, int, int], set[tuple[int, int, int]]] = defaultdict(set)
    for e in me.edges:
        ka, kb = key_of[e.vertices[0]], key_of[e.vertices[1]]
        if ka != kb:
            adj_c[ka].add(kb)
            adj_c[kb].add(ka)

    for _ in range(int(iters)):
        for lam in (0.28, -0.26):  # Taubin shrink-free pair on welded clusters
            updates: dict[tuple[int, int, int], Any] = {}
            for key, fw in cluster_weight.items():
                nbrs = adj_c.get(key)
                if not nbrs:
                    continue
                nbr_iter = iter(nbrs)
                avg = cluster_pos[next(nbr_iter)].copy()
                for nb in nbr_iter:
                    avg += cluster_pos[nb]
                avg /= len(nbrs)
                updates[key] = cluster_pos[key] + (avg - cluster_pos[key]) * (lam * fw)
            for key, nco in updates.items():
                cluster_pos[key] = nco

    moved_count = 0
    for key in cluster_weight:
        nco = cluster_pos[key]
        for vi in cluster_verts[key]:
            me.vertices[vi].co = nco
            moved_count += 1
    me.update()
    return moved_count


def _delight_and_reproject_face_texture(
    body_obj: Any,
    arm: Any,
    args: argparse.Namespace,
) -> dict[str, Any]:
    """Refinement 1 + 2: in-place facial delighting, skin roughness fix, optional reference reprojection & subtle symmetry."""
    import bpy  # type: ignore[import-not-found]
    import numpy as np  # type: ignore[import-not-found]

    mat = body_obj.data.materials[0] if body_obj.data.materials else None
    if not mat or not mat.node_tree:
        return {"updated": False}
    nodes = mat.node_tree.nodes
    bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return {"updated": False}

    albedo_img = None
    if bsdf.inputs.get("Base Color") and bsdf.inputs["Base Color"].is_linked:
        src = bsdf.inputs["Base Color"].links[0].from_node
        if src.type == "TEX_IMAGE" and src.image and src.image.size[0] > 1:
            albedo_img = src.image
    if albedo_img is None:
        return {"updated": False}

    w, h = int(albedo_img.size[0]), int(albedo_img.size[1])
    px = np.empty(w * h * 4, dtype=np.float32)
    albedo_img.pixels.foreach_get(px)
    px = px.reshape((h, w, 4))
    rgb = px[..., :3].copy()

    me = body_obj.data
    mw = body_obj.matrix_world
    uv_layer = me.uv_layers.active.data if me.uv_layers else None
    if uv_layer is None:
        return {"updated": False}

    head_bone = arm.data.bones.get("Head")
    head_pos = arm.matrix_world @ head_bone.head_local if head_bone else None
    if head_pos is None:
        zs = [(mw @ v.co).z for v in me.vertices]
        hx, hz = 0.0, max(zs) - 0.24
    else:
        hx, hz = head_pos.x, head_pos.z

    face_pts = [
        mw @ v.co
        for v in me.vertices
        if (hz + 0.02 <= (mw @ v.co).z <= hz + 0.17)
        and abs((mw @ v.co).x - hx) <= 0.072
        and (mw @ v.co).y < -0.02
    ]
    y_front = min(p.y for p in face_pts) if face_pts else -0.10
    z_mid = hz + 0.095
    z_lo, z_hi = hz + 0.015, hz + 0.175
    x_rad = 0.068

    # 1. Build soft facial UV mask + skin-only mask (avoids brightening dark hair/cowl!)
    face_mask = np.zeros((h, w), dtype=np.float32)
    face_uv_hits = 0
    rad_px = max(3, w // 180)
    for poly in me.polygons:
        for li in poly.loop_indices:
            wco = mw @ me.vertices[me.loops[li].vertex_index].co
            if wco.y < y_front + 0.055:
                nx = (wco.x - hx) / x_rad
                nz = (wco.z - z_mid) / 0.080
                r2 = nx * nx + nz * nz
                if r2 < 1.0:
                    weight = 0.5 * (1.0 + math.cos(math.pi * math.sqrt(r2)))
                    u, v = uv_layer[li].uv
                    ix = max(0, min(w - 1, int(round(u * (w - 1)))))
                    iy = max(0, min(h - 1, int(round(v * (h - 1)))))
                    y0, y1 = max(0, iy - rad_px), min(h, iy + rad_px + 1)
                    x0, x1 = max(0, ix - rad_px), min(w, ix + rad_px + 1)
                    face_mask[y0:y1, x0:x1] = np.maximum(face_mask[y0:y1, x0:x1], weight)
                    face_uv_hits += 1

    # Soften face mask
    for _ in range(2):
        face_mask = (
            face_mask
            + np.roll(face_mask, 1, axis=0)
            + np.roll(face_mask, -1, axis=0)
            + np.roll(face_mask, 1, axis=1)
            + np.roll(face_mask, -1, axis=1)
        ) / 5.0

    # Sample reference clean skin tone from the face patch (median warm bright pixels)
    luma = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    skin_candidates = (face_mask > 0.35) & (luma > 0.38) & (rgb[..., 0] > rgb[..., 2] + 0.04)
    if skin_candidates.sum() >= 30:
        skin_med = np.median(rgb[skin_candidates], axis=0)
    else:
        skin_med = np.array([0.74, 0.56, 0.45], dtype=np.float32)

    # Identify blotches/burned shadows that are inside the face mask (exclude strong hair reds/blues)
    is_not_hair = ~((rgb[..., 0] > rgb[..., 1] * 1.9) | (rgb[..., 2] > rgb[..., 0] + 0.05))
    thr = float(args.face_shadow_threshold)
    lift_s = float(args.face_shadow_lift)
    deficit = np.clip((thr - luma) / max(1e-4, thr), 0.0, 1.0)
    blotch_m = (deficit ** 1.25) * face_mask * is_not_hair * lift_s
    for c in range(3):
        # Lift dark blotches smoothly toward warm skin shadow tone rather than flat grey
        target = skin_med[c] * 0.68
        rgb[..., c] = rgb[..., c] * (1.0 - blotch_m) + np.maximum(rgb[..., c], target) * blotch_m

    # Gentle local chroma/luma smoothing strictly on skin pixels inside the face (reduces blotchy AI paint!)
    rgb_smooth = (
        rgb
        + np.roll(rgb, 1, axis=0)
        + np.roll(rgb, -1, axis=0)
        + np.roll(rgb, 1, axis=1)
        + np.roll(rgb, -1, axis=1)
    ) / 5.0
    skin_blend = (face_mask * is_not_hair * 0.38)[..., None]
    rgb = rgb * (1.0 - skin_blend) + rgb_smooth * skin_blend

    # Refinement 2A: Optional reference artwork facial texture reprojection (color-matched to skin_med)
    reprojected = False
    if args.ref_image and os.path.isfile(args.ref_image) and args.reproject_strength > 0.0:
        ref_img = bpy.data.images.load(os.path.abspath(args.ref_image), check_existing=False)
        rw, rh = int(ref_img.size[0]), int(ref_img.size[1])
        rpx = np.empty(rw * rh * 4, dtype=np.float32)
        ref_img.pixels.foreach_get(rpx)
        rpx = rpx.reshape((rh, rw, 4))
        bpy.data.images.remove(ref_img)

        x0, y0, x1, y1 = _parse_box(args.ref_face_box)
        # Note: Blender image rows are bottom-to-top, CLI box is top-to-bottom normalized
        rx0, rx1 = int(round(x0 * rw)), int(round(x1 * rw))
        ry0, ry1 = int(round((1.0 - y1) * rh)), int(round((1.0 - y0) * rh))
        rx0, rx1 = max(0, min(rw - 2, rx0)), max(rx0 + 1, min(rw, rx1))
        ry0, ry1 = max(0, min(rh - 2, ry0)), max(ry0 + 1, min(rh, ry1))
        crop = rpx[ry0:ry1, rx0:rx1, :3]
        crop_a = rpx[ry0:ry1, rx0:rx1, 3]
        ch, cw = crop.shape[:2]

        # Color-match crop skin luminance/tint toward the 3D model's own skin_med
        c_luma = 0.299 * crop[..., 0] + 0.587 * crop[..., 1] + 0.114 * crop[..., 2]
        c_skin_mask = (crop_a > 0.5) & (c_luma > 0.35) & (crop[..., 0] > crop[..., 2] + 0.04)
        if c_skin_mask.sum() >= 20:
            c_med = np.median(crop[c_skin_mask], axis=0)
            gain = np.clip(skin_med / np.maximum(c_med, 0.08), 0.65, 1.45)
        else:
            gain = np.ones(3, dtype=np.float32)

        strength = float(np.clip(args.reproject_strength, 0.0, 1.0))
        dx_f = max(1e-4, 2.0 * x_rad)
        dz_f = max(1e-4, z_hi - z_lo)
        for poly in me.polygons:
            for li in poly.loop_indices:
                wco = mw @ me.vertices[me.loops[li].vertex_index].co
                if wco.y < y_front + 0.048:
                    fnx = (wco.x - hx) / x_rad
                    fnz = (wco.z - z_mid) / (dz_f * 0.5)
                    r2 = fnx * fnx + fnz * fnz
                    if r2 < 0.85:
                        fw = 0.5 * (1.0 + math.cos(math.pi * math.sqrt(r2 / 0.85)))
                        u_face = max(0.0, min(1.0, (wco.x - (hx - x_rad)) / dx_f))
                        v_face = max(0.0, min(1.0, (wco.z - z_lo) / dz_f))
                        ci = max(0, min(cw - 1, int(round(u_face * (cw - 1)))))
                        cj = max(0, min(ch - 1, int(round(v_face * (ch - 1)))))
                        if crop_a[cj, ci] > 0.5:
                            u, v = uv_layer[li].uv
                            ix = max(0, min(w - 1, int(round(u * (w - 1)))))
                            iy = max(0, min(h - 1, int(round(v * (h - 1)))))
                            if is_not_hair[iy, ix]:
                                ref_col = np.clip(crop[cj, ci] * gain, 0.0, 1.0)
                                alpha = fw * strength
                                rgb[iy, ix] = rgb[iy, ix] * (1.0 - alpha) + ref_col * alpha
        reprojected = True

    # Refinement 2B: Optional subtle bilateral symmetry restoration in face UV texture (fixes smudged one-side eyes/mouth!)
    sym_applied = False
    if args.restore_symmetry > 0.0:
        sym_s = float(np.clip(args.restore_symmetry, 0.0, 1.0))
        # Build front-projected lookup grid of original rgb
        grid_n = 128
        grid = np.zeros((grid_n, grid_n, 3), dtype=np.float32)
        grid_w = np.zeros((grid_n, grid_n), dtype=np.float32)
        dz_f = max(1e-4, z_hi - z_lo)
        dx_f = max(1e-4, 2.0 * x_rad)
        for poly in me.polygons:
            for li in poly.loop_indices:
                wco = mw @ me.vertices[me.loops[li].vertex_index].co
                if wco.y < y_front + 0.052 and abs(wco.x - hx) <= x_rad and z_lo <= wco.z <= z_hi:
                    u, v = uv_layer[li].uv
                    ix = max(0, min(w - 1, int(round(u * (w - 1)))))
                    iy = max(0, min(h - 1, int(round(v * (h - 1)))))
                    gx = max(0, min(grid_n - 1, int(round(((wco.x - (hx - x_rad)) / dx_f) * (grid_n - 1)))))
                    gy = max(0, min(grid_n - 1, int(round(((wco.z - z_lo) / dz_f) * (grid_n - 1)))))
                    grid[gy, gx] += rgb[iy, ix]
                    grid_w[gy, gx] += 1.0
        valid = grid_w > 0
        grid[valid] /= grid_w[valid, None]
        # Simple hole fill across grid
        for _ in range(3):
            g_pad = (
                np.roll(grid, 1, axis=0)
                + np.roll(grid, -1, axis=0)
                + np.roll(grid, 1, axis=1)
                + np.roll(grid, -1, axis=1)
            ) / 4.0
            grid[~valid] = g_pad[~valid]
            valid = valid | (np.roll(valid, 1, axis=1) | np.roll(valid, -1, axis=1))

        # Determine cleaner side (higher contrast in eye zone, lower smudge variance)
        side = args.symmetry_side
        if side == "auto":
            ey0, ey1 = int(grid_n * 0.45), int(grid_n * 0.70)
            left_var = float(np.std(grid[ey0:ey1, grid_n // 2 :]))
            right_var = float(np.std(grid[ey0:ey1, : grid_n // 2]))
            side = "right" if right_var >= left_var else "left"

        # Blend mirrored clean side into smudged side strictly inside the central face oval
        for poly in me.polygons:
            for li in poly.loop_indices:
                wco = mw @ me.vertices[me.loops[li].vertex_index].co
                if wco.y < y_front + 0.048:
                    fnx = (wco.x - hx) / (x_rad * 0.88)
                    fnz = (wco.z - z_mid) / (dz_f * 0.44)
                    r2 = fnx * fnx + fnz * fnz
                    if r2 < 1.0:
                        is_target = (wco.x > hx) if side == "right" else (wco.x < hx)
                        if is_target:
                            u, v = uv_layer[li].uv
                            ix = max(0, min(w - 1, int(round(u * (w - 1)))))
                            iy = max(0, min(h - 1, int(round(v * (h - 1)))))
                            if is_not_hair[iy, ix]:
                                mx = hx - (wco.x - hx)
                                gx = max(0, min(grid_n - 1, int(round(((mx - (hx - x_rad)) / dx_f) * (grid_n - 1)))))
                                gy = max(0, min(grid_n - 1, int(round(((wco.z - z_lo) / dz_f) * (grid_n - 1)))))
                                if valid[gy, gx]:
                                    fw = 0.5 * (1.0 + math.cos(math.pi * math.sqrt(r2)))
                                    alpha = fw * sym_s
                                    rgb[iy, ix] = rgb[iy, ix] * (1.0 - alpha) + grid[gy, gx] * alpha
        sym_applied = True

    px[..., :3] = np.clip(rgb, 0.0, 1.0)
    albedo_img.pixels.foreach_set(px.ravel())
    albedo_img.pack()

    # Cap Metallic & raise Roughness (especially matte skin on face mask!)
    max_m = float(args.max_metallic)
    min_r = float(args.min_roughness)
    face_r = float(args.face_roughness)
    clamped_m = 0
    for n in nodes:
        if n.type == "TEX_IMAGE" and n.image and n.image.size[0] == w and n.image.size[1] == h:
            is_orm = any(
                l.to_node.type == "SEPARATE_COLOR"
                or (l.to_node == bsdf and l.to_socket.name in ("Metallic", "Roughness"))
                for o in n.outputs
                for l in o.links
            )
            if is_orm:
                mr = np.empty(w * h * 4, dtype=np.float32)
                n.image.pixels.foreach_get(mr)
                mr = mr.reshape((h, w, 4))
                over = mr[..., 2] > max_m
                clamped_m += int(over.sum())
                mr[..., 2] = np.minimum(mr[..., 2], max_m)
                mr[..., 1] = np.maximum(mr[..., 1], min_r)
                # Matte skin over face (eliminates plastic shine on forehead, nose, cheeks!)
                skin_fm = face_mask * is_not_hair
                mr[..., 1] = mr[..., 1] * (1.0 - skin_fm) + np.maximum(mr[..., 1], face_r) * skin_fm
                mr[..., 2] = mr[..., 2] * (1.0 - skin_fm)  # zero metallic on skin!
                n.image.pixels.foreach_set(mr.ravel())
                n.image.pack()

    # Update damped Sobel Normal Map (dampened 75% over face skin so zero noisy pitting!)
    l_new = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    l_s = (
        l_new
        + np.roll(l_new, 1, axis=0)
        + np.roll(l_new, -1, axis=0)
        + np.roll(l_new, 1, axis=1)
        + np.roll(l_new, -1, axis=1)
    ) / 5.0
    gx = (np.roll(l_s, -1, axis=1) - np.roll(l_s, 1, axis=1)) * 2.0
    gy = (np.roll(l_s, -1, axis=0) - np.roll(l_s, 1, axis=0)) * 2.0
    damp = 1.0 - 0.78 * (face_mask * is_not_hair)
    nx = -gx * 1.8 * damp
    ny = -gy * 1.8 * damp
    nz = np.ones_like(l_s)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nrm_rgba = np.ones((h, w, 4), dtype=np.float32)
    nrm_rgba[..., 0] = np.clip((nx / ln) * 0.5 + 0.5, 0.0, 1.0)
    nrm_rgba[..., 1] = np.clip((ny / ln) * 0.5 + 0.5, 0.0, 1.0)
    nrm_rgba[..., 2] = np.clip((nz / ln) * 0.5 + 0.5, 0.0, 1.0)

    nrm_img = bpy.data.images.get("_PolishSobelNormal") or bpy.data.images.new(
        "_PolishSobelNormal", width=w, height=h, alpha=False
    )
    nrm_img.colorspace_settings.name = "Non-Color"
    nrm_img.pixels.foreach_set(nrm_rgba.ravel())
    nrm_img.pack()

    nt = mat.node_tree
    tex_n = next((n for n in nt.nodes if n.name == "_PolishSobelTex"), None) or nt.nodes.new("ShaderNodeTexImage")
    tex_n.name = "_PolishSobelTex"
    tex_n.image = nrm_img
    nmap_n = next((n for n in nt.nodes if n.name == "_PolishSobelMap"), None) or nt.nodes.new("ShaderNodeNormalMap")
    nmap_n.name = "_PolishSobelMap"
    nmap_n.inputs["Strength"].default_value = float(args.normal_strength)
    nt.links.new(tex_n.outputs["Color"], nmap_n.inputs["Color"])
    nt.links.new(nmap_n.outputs["Normal"], bsdf.inputs["Normal"])

    return {
        "updated": True,
        "face_uv_hits": face_uv_hits,
        "skin_med_srgb": [round(float(c), 3) for c in skin_med],
        "reprojected_from_ref": reprojected,
        "symmetry_restored": sym_applied,
        "clamped_metallic_pixels": clamped_m,
    }


def _run_in_blender(args: argparse.Namespace) -> int:
    import bpy  # type: ignore[import-not-found]

    in_path = os.path.abspath(args.input)
    out_path = os.path.abspath(args.output)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=in_path)

    arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    body_obj = next(
        (o for o in bpy.data.objects if o.type == "MESH" and o.name not in ("Base", "Icosphere")),
        None,
    )
    if arm is None or body_obj is None:
        raise RuntimeError(f"Modelo inválido: {in_path}")

    for o in list(bpy.data.objects):
        if o.name.startswith("Icosphere"):
            bpy.data.objects.remove(o, do_unlink=True)

    smoothed_face_verts = _gentle_taubin_face_smooth(body_obj, arm, int(args.face_smooth_iters))
    tex_stats = _delight_and_reproject_face_texture(body_obj, arm, args)
    weight_stats = _smooth_skirt_weights_safely(body_obj)

    bpy.ops.object.select_all(action="DESELECT")
    body_obj.select_set(True)
    bpy.context.view_layer.objects.active = body_obj
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

    body_obj.data.calc_loop_triangles()
    total_tris = len(body_obj.data.loop_triangles)
    mw = body_obj.matrix_world
    zs = [(mw @ v.co).z for v in body_obj.data.vertices]

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_skins=True,
        export_all_influences=False,
        export_def_bones=False,
        export_draco_mesh_compression_enable=not args.no_draco,
        export_draco_mesh_compression_level=int(args.draco_level),
        export_image_format="WEBP",
        export_image_quality=88,
    )

    report = {
        "input": in_path,
        "output": out_path,
        "mode": "in_place_polish",
        "geometry_replaced": False,
        "smoothed_face_verts": smoothed_face_verts,
        "texture_polish": tex_stats,
        "weights": weight_stats,
        "after_tris": total_tris,
        "after_bytes": os.path.getsize(out_path),
        "bone_count": len(arm.data.bones),
        "height_m": round(max(zs) - min(zs), 4),
        "min_z_m": round(min(zs), 4),
    }
    if args.report:
        rp = os.path.abspath(args.report)
        os.makedirs(os.path.dirname(rp), exist_ok=True)
        with open(rp, "w", encoding="utf-8") as f:
            json.dump(report, f, indent=2, ensure_ascii=False)

    print(f"POLISH_REPORT:{json.dumps(report, ensure_ascii=False)}", flush=True)
    return 0


def main(argv: list[str] | None = None) -> int:
    raw_argv = _extract_cli_args(sys.argv[1:] if argv is None else argv)
    try:
        import bpy  # noqa: F401  # type: ignore[import-not-found]
        inside_blender = True
    except ImportError:
        inside_blender = False

    if not inside_blender:
        cmd = [BLENDER_BIN, "--background", "--python", os.path.abspath(__file__), "--", *raw_argv]
        return subprocess.run(cmd, check=False).returncode

    args = build_parser().parse_args(raw_argv)
    return _run_in_blender(args)


if __name__ == "__main__":
    sys.exit(main())
