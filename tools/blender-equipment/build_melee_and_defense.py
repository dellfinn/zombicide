#!/usr/bin/env python3
"""Procedural 3D generator for Black Plague Melee Weapons, Shield & Armors (Task 01).

Generates 10 independent, web-optimized (< 300 KB), PBR-textured glTF 2.0 (.glb)
equipment assets in `previews/equipamentos/`:
  - espada-longa.glb
  - espada.glb
  - espada-curta.glb
  - adaga.glb
  - machado.glb
  - martelo.glb
  - escudo.glb
  - armadura-de-couro.glb
  - cota-de-malha.glb
  - armadura-de-placas.glb

Coordinate contract (glTF 2.0 Y-up, meters):
  - Melee weapons: origin (0, 0, 0) at grip center, blade/head pointing +Y,
    primary cutting/striking edge facing +Z.
  - Shield: origin (0, 0, 0) at rear inner handle, front face facing +Z.
  - Armors: origin (0, 0, 0) centered on torso for 3D sheet/inventory display,
    front facing +Z.

Usage:
  Blender CLI (uses bpy + tools/blender-kit/style_kit.py):
      blender --background --python tools/blender-equipment/build_melee_and_defense.py
  Standalone Python 3 (identical geometry + embedded PBR textures):
      python3 tools/blender-equipment/build_melee_and_defense.py
"""

from __future__ import annotations

import io
import json
import math
import os
import struct
import sys
from dataclasses import dataclass
from typing import Callable, Sequence

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
KIT_DIR = os.path.join(REPO_ROOT, "tools", "blender-kit")
OUTPUT_DIR = os.path.join(REPO_ROOT, "previews", "equipamentos")

HAS_BPY = False
try:
    import bpy  # type: ignore
    import bmesh  # type: ignore

    HAS_BPY = True
    if KIT_DIR not in sys.path:
        sys.path.insert(0, KIT_DIR)
    from style_kit import reset_scene, polish_mesh_normals  # type: ignore
except ImportError:
    bpy = None
    bmesh = None


# ---------------------------------------------------------------------------
# Core Mesh Primitives & Loft Utilities (glTF Y-up, meters)
# ---------------------------------------------------------------------------

@dataclass
class MeshPart:
    name: str
    positions: list[tuple[float, float, float]]
    uvs: list[tuple[float, float]]
    triangles: list[tuple[int, int, int]]
    material: str
    smooth_angle_deg: float = 38.0


def _v_add(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _v_sub(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _v_cross(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def _v_norm(v: tuple[float, float, float]) -> tuple[float, float, float]:
    l = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
    if l < 1e-12:
        return (0.0, 1.0, 0.0)
    return (v[0] / l, v[1] / l, v[2] / l)


def _ellipse_ring(rx: float, rz: float, n: int = 12, z_off: float = 0.0) -> list[tuple[float, float]]:
    pts = []
    for i in range(n):
        ang = 2.0 * math.pi * i / n
        pts.append((rx * math.cos(ang), rz * math.sin(ang) + z_off))
    return pts


def make_loft_y(
    name: str,
    material: str,
    sections: Sequence[tuple[float, Sequence[tuple[float, float]]]],
    cap_bottom: bool = True,
    cap_top: bool = True,
    smooth_angle_deg: float = 38.0,
    uv_v_scale: float = 1.0,
) -> MeshPart:
    """Loft a closed cross-section along +Y. Each section is (y, [(x, z), ...])."""
    n_rings = len(sections)
    ring_len = len(sections[0][1])
    positions: list[tuple[float, float, float]] = []
    uvs: list[tuple[float, float]] = []
    triangles: list[tuple[int, int, int]] = []

    y_min = sections[0][0]
    y_max = sections[-1][0]
    y_span = max(1e-6, y_max - y_min)

    for r_idx, (y, ring) in enumerate(sections):
        v_coord = ((y - y_min) / y_span) * uv_v_scale
        for i in range(ring_len + 1):
            x, z = ring[i % ring_len]
            positions.append((x, y, z))
            uvs.append((i / ring_len, v_coord))

    stride = ring_len + 1
    for r in range(n_rings - 1):
        for i in range(ring_len):
            a = r * stride + i
            b = r * stride + i + 1
            c = (r + 1) * stride + i + 1
            d = (r + 1) * stride + i
            # Outward winding (CCW viewed from outside for +Y loft with ring going CCW in XZ)
            triangles.append((a, d, c))
            triangles.append((a, c, b))

    if cap_bottom:
        y0, ring0 = sections[0]
        cx = sum(p[0] for p in ring0) / ring_len
        cz = sum(p[1] for p in ring0) / ring_len
        c_idx = len(positions)
        positions.append((cx, y0, cz))
        uvs.append((0.5, 0.5))
        base = len(positions)
        for i in range(ring_len):
            x, z = ring0[i]
            positions.append((x, y0, z))
            uvs.append((0.5 + 0.4 * math.cos(2 * math.pi * i / ring_len), 0.5 + 0.4 * math.sin(2 * math.pi * i / ring_len)))
        for i in range(ring_len):
            triangles.append((c_idx, base + i, base + (i + 1) % ring_len))

    if cap_top:
        y1, ring1 = sections[-1]
        cx = sum(p[0] for p in ring1) / ring_len
        cz = sum(p[1] for p in ring1) / ring_len
        c_idx = len(positions)
        positions.append((cx, y1, cz))
        uvs.append((0.5, 0.5))
        base = len(positions)
        for i in range(ring_len):
            x, z = ring1[i]
            positions.append((x, y1, z))
            uvs.append((0.5 + 0.4 * math.cos(2 * math.pi * i / ring_len), 0.5 + 0.4 * math.sin(2 * math.pi * i / ring_len)))
        for i in range(ring_len):
            triangles.append((c_idx, base + (i + 1) % ring_len, base + i))

    return MeshPart(name, positions, uvs, triangles, material, smooth_angle_deg)


def make_loft_z(
    name: str,
    material: str,
    sections: Sequence[tuple[float, Sequence[tuple[float, float]]]],
    cap_back: bool = True,
    cap_front: bool = True,
    smooth_angle_deg: float = 38.0,
) -> MeshPart:
    """Loft a closed cross-section along +Z. Each section is (z, [(x, y), ...])."""
    n_rings = len(sections)
    ring_len = len(sections[0][1])
    positions: list[tuple[float, float, float]] = []
    uvs: list[tuple[float, float]] = []
    triangles: list[tuple[int, int, int]] = []

    z_min = sections[0][0]
    z_max = sections[-1][0]
    z_span = max(1e-6, z_max - z_min)

    for z, ring in sections:
        v_coord = (z - z_min) / z_span
        for i in range(ring_len + 1):
            x, y = ring[i % ring_len]
            positions.append((x, y, z))
            uvs.append((i / ring_len, v_coord))

    stride = ring_len + 1
    for r in range(n_rings - 1):
        for i in range(ring_len):
            a = r * stride + i
            b = r * stride + i + 1
            c = (r + 1) * stride + i + 1
            d = (r + 1) * stride + i
            triangles.append((a, b, c))
            triangles.append((a, c, d))

    if cap_back:
        z0, ring0 = sections[0]
        cx = sum(p[0] for p in ring0) / ring_len
        cy = sum(p[1] for p in ring0) / ring_len
        c_idx = len(positions)
        positions.append((cx, cy, z0))
        uvs.append((0.5, 0.5))
        base = len(positions)
        for i in range(ring_len):
            x, y = ring0[i]
            positions.append((x, y, z0))
            uvs.append((0.5 + 0.45 * x / max(1e-5, abs(x) + 0.3), 0.5 + 0.45 * y / max(1e-5, abs(y) + 0.3)))
        for i in range(ring_len):
            triangles.append((c_idx, base + (i + 1) % ring_len, base + i))

    if cap_front:
        z1, ring1 = sections[-1]
        cx = sum(p[0] for p in ring1) / ring_len
        cy = sum(p[1] for p in ring1) / ring_len
        c_idx = len(positions)
        positions.append((cx, cy, z1))
        uvs.append((0.5, 0.5))
        base = len(positions)
        for i in range(ring_len):
            x, y = ring1[i]
            positions.append((x, y, z1))
            uvs.append((0.5 + 0.45 * x / max(1e-5, abs(x) + 0.3), 0.5 + 0.45 * y / max(1e-5, abs(y) + 0.3)))
        for i in range(ring_len):
            triangles.append((c_idx, base + i, base + (i + 1) % ring_len))

    return MeshPart(name, positions, uvs, triangles, material, smooth_angle_deg)


def make_box(
    name: str,
    material: str,
    cx: float,
    cy: float,
    cz: float,
    sx: float,
    sy: float,
    sz: float,
    bevel: float = 0.0,
) -> MeshPart:
    """Create a box (optionally chamfered along X/Y/Z) centered at (cx, cy, cz)."""
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    if bevel <= 1e-6:
        verts = [
            (cx - hx, cy - hy, cz - hz),
            (cx + hx, cy - hy, cz - hz),
            (cx + hx, cy + hy, cz - hz),
            (cx - hx, cy + hy, cz - hz),
            (cx - hx, cy - hy, cz + hz),
            (cx + hx, cy - hy, cz + hz),
            (cx + hx, cy + hy, cz + hz),
            (cx - hx, cy + hy, cz + hz),
        ]
        faces = [
            (0, 3, 2, 1),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (2, 3, 7, 6),
            (1, 2, 6, 5),
            (3, 0, 4, 7),
        ]
        positions, uvs, triangles = [], [], []
        for f in faces:
            base = len(positions)
            for idx, uv in zip(f, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
                positions.append(verts[idx])
                uvs.append(uv)
            triangles.append((base, base + 1, base + 2))
            triangles.append((base, base + 2, base + 3))
        return MeshPart(name, positions, uvs, triangles, material, smooth_angle_deg=20.0)

    b = min(bevel, hx * 0.35, hy * 0.35, hz * 0.35)
    # 4-ring loft along Y with chamfered rectangular section in XZ
    def rect_ring(rx: float, rz: float, rb: float) -> list[tuple[float, float]]:
        return [
            (cx + rx, cz - rz + rb),
            (cx + rx, cz + rz - rb),
            (cx + rx - rb, cz + rz),
            (cx - rx + rb, cz + rz),
            (cx - rx, cz + rz - rb),
            (cx - rx, cz - rz + rb),
            (cx - rx + rb, cz - rz),
            (cx + rx - rb, cz - rz),
        ]

    sections = [
        (cy - hy, rect_ring(hx - b, hz - b, b * 0.5)),
        (cy - hy + b, rect_ring(hx, hz, b)),
        (cy + hy - b, rect_ring(hx, hz, b)),
        (cy + hy, rect_ring(hx - b, hz - b, b * 0.5)),
    ]
    return make_loft_y(name, material, sections, cap_bottom=True, cap_top=True, smooth_angle_deg=35.0)


def make_sphere(
    name: str,
    material: str,
    cx: float,
    cy: float,
    cz: float,
    rx: float,
    ry: float,
    rz: float,
    segs: int = 10,
    rings: int = 6,
) -> MeshPart:
    positions: list[tuple[float, float, float]] = []
    uvs: list[tuple[float, float]] = []
    triangles: list[tuple[int, int, int]] = []
    for r in range(rings + 1):
        phi = math.pi * r / rings
        sp, cp = math.sin(phi), math.cos(phi)
        for s in range(segs + 1):
            theta = 2.0 * math.pi * s / segs
            x = cx + rx * sp * math.cos(theta)
            y = cy + ry * cp
            z = cz + rz * sp * math.sin(theta)
            positions.append((x, y, z))
            uvs.append((s / segs, r / rings))
    stride = segs + 1
    for r in range(rings):
        for s in range(segs):
            a = r * stride + s
            b = a + 1
            c = (r + 1) * stride + s + 1
            d = (r + 1) * stride + s
            if r > 0:
                triangles.append((a, b, c))
            if r < rings - 1:
                triangles.append((a, c, d))
    return MeshPart(name, positions, uvs, triangles, material, smooth_angle_deg=60.0)


def make_extruded_profile_x(
    name: str,
    material: str,
    outline_yz: Sequence[tuple[float, float]],
    half_thickness_fn: Callable[[float, float], float],
    smooth_angle_deg: float = 30.0,
) -> MeshPart:
    """Create a symmetric 3D blade/plate in YZ extruded along ±X with variable thickness."""
    n = len(outline_yz)
    ys = [p[0] for p in outline_yz]
    zs = [p[1] for p in outline_yz]
    y_min, y_max = min(ys), max(ys)
    z_min, z_max = min(zs), max(zs)
    y_span = max(1e-5, y_max - y_min)
    z_span = max(1e-5, z_max - z_min)
    cy = sum(ys) / n
    cz = sum(zs) / n
    ct = half_thickness_fn(cy, cz)

    positions: list[tuple[float, float, float]] = []
    uvs: list[tuple[float, float]] = []
    triangles: list[tuple[int, int, int]] = []

    # +X side center & perimeter
    c_pos = 0
    positions.append((ct, cy, cz))
    uvs.append(((cz - z_min) / z_span, (cy - y_min) / y_span))
    p_pos_start = len(positions)
    for y, z in outline_yz:
        t = half_thickness_fn(y, z)
        positions.append((t, y, z))
        uvs.append(((z - z_min) / z_span, (y - y_min) / y_span))

    # -X side center & perimeter
    c_neg = len(positions)
    positions.append((-ct, cy, cz))
    uvs.append(((cz - z_min) / z_span, (cy - y_min) / y_span))
    p_neg_start = len(positions)
    for y, z in outline_yz:
        t = half_thickness_fn(y, z)
        positions.append((-t, y, z))
        uvs.append(((z - z_min) / z_span, (y - y_min) / y_span))

    # Determine 2D winding of outline_yz
    area = 0.0
    for i in range(n):
        y0, z0 = outline_yz[i]
        y1, z1 = outline_yz[(i + 1) % n]
        area += y0 * z1 - y1 * z0
    ccw = area > 0.0

    for i in range(n):
        ni = (i + 1) % n
        if ccw:
            triangles.append((c_pos, p_pos_start + i, p_pos_start + ni))
            triangles.append((c_neg, p_neg_start + ni, p_neg_start + i))
            # Edge rim
            a, b = p_pos_start + i, p_pos_start + ni
            c, d = p_neg_start + ni, p_neg_start + i
            triangles.append((a, d, c))
            triangles.append((a, c, b))
        else:
            triangles.append((c_pos, p_pos_start + ni, p_pos_start + i))
            triangles.append((c_neg, p_neg_start + i, p_neg_start + ni))
            a, b = p_pos_start + ni, p_pos_start + i
            c, d = p_neg_start + i, p_neg_start + ni
            triangles.append((a, d, c))
            triangles.append((a, c, b))

    return MeshPart(name, positions, uvs, triangles, material, smooth_angle_deg)


def make_blade_y(
    name: str,
    material: str,
    y_start: float,
    y_end: float,
    half_width_fn: Callable[[float], float],
    half_thick_fn: Callable[[float], float],
    fuller_depth_fn: Callable[[float], float] | None = None,
    steps: int = 14,
) -> MeshPart:
    """Double-edged sword/dagger blade along +Y with edges along ±Z and optional central fuller."""
    sections: list[tuple[float, list[tuple[float, float]]]] = []
    for s in range(steps + 1):
        t = s / steps
        y = y_start + (y_end - y_start) * t
        hw = max(0.0008, half_width_fn(t))
        ht = max(0.0005, half_thick_fn(t))
        fd = fuller_depth_fn(t) if fuller_depth_fn else 0.0
        center_x = max(0.0004, ht - fd)
        shoulder_z = hw * 0.36
        shoulder_x = ht * 0.92
        # 8-point hexagonal/fullered diamond cross section (CCW in XZ: +X -> +Z -> -X -> -Z)
        ring = [
            (center_x, 0.0),
            (shoulder_x, shoulder_z),
            (0.0003, hw),
            (-shoulder_x, shoulder_z),
            (-center_x, 0.0),
            (-shoulder_x, -shoulder_z),
            (-0.0003, -hw),
            (shoulder_x, -shoulder_z),
        ]
        sections.append((y, ring))
    return make_loft_y(name, material, sections, cap_bottom=True, cap_top=True, smooth_angle_deg=24.0)


# ---------------------------------------------------------------------------
# Procedural PBR Texture Generators (faithful to official Black Plague cards)
# ---------------------------------------------------------------------------

def _noise_grid(w: int, h: int, seed: int, scale: int = 16) -> np.ndarray:
    rng = np.random.default_rng(seed)
    gw = max(2, w // scale)
    gh = max(2, h // scale)
    small = rng.random((gh, gw), dtype=np.float32)
    img = Image.fromarray((small * 255).astype(np.uint8), mode="L").resize((w, h), Image.Resampling.BILINEAR)
    return np.asarray(img, dtype=np.float32) / 255.0


def _fbm(w: int, h: int, seed: int) -> np.ndarray:
    n1 = _noise_grid(w, h, seed, 32)
    n2 = _noise_grid(w, h, seed + 17, 12)
    n3 = _noise_grid(w, h, seed + 41, 4)
    return 0.55 * n1 + 0.30 * n2 + 0.15 * n3


def _hex_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _encode_jpeg(img: Image.Image, quality: int = 88) -> bytes:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue()


def _encode_mr_png(img: Image.Image) -> bytes:
    small = img.resize((128, 128), Image.Resampling.BILINEAR) if img.size[0] > 128 else img
    pal = small.quantize(colors=64, method=Image.Quantize.MEDIANCUT)
    buf = io.BytesIO()
    pal.save(buf, format="PNG", optimize=True, compress_level=9)
    return buf.getvalue()


@dataclass
class PBRMaterialDef:
    name: str
    base_color_bytes: bytes
    mr_bytes: bytes  # glTF metallicRoughnessTexture: G=roughness, B=metallic
    base_color_mime: str = "image/jpeg"
    metallic_factor: float = 1.0
    roughness_factor: float = 1.0
    double_sided: bool = False


def make_steel_material(
    name: str,
    base_hex: str = "#8a98a4",
    dark_hex: str = "#47515a",
    rough_base: float = 0.34,
    metallic: float = 0.88,
    seed: int = 101,
    size: int = 256,
) -> PBRMaterialDef:
    n = _fbm(size, size, seed)
    # Vertical brushing / forging scratches
    streak = _noise_grid(size, size, seed + 99, 2)
    streak = np.mean(streak.reshape(size, size // 4, 4), axis=2).repeat(4, axis=1)
    blend = np.clip(0.65 * n + 0.35 * streak, 0.0, 1.0)
    c_hi = np.array(_hex_rgb(base_hex), dtype=np.float32)
    c_lo = np.array(_hex_rgb(dark_hex), dtype=np.float32)
    rgb = c_lo[None, None, :] * (1.0 - blend[:, :, None]) + c_hi[None, None, :] * blend[:, :, None]
    # Add dark battle pockmarks
    pits = (n < 0.24).astype(np.float32) * 0.28
    rgb = np.clip(rgb * (1.0 - pits[:, :, None]), 0, 255).astype(np.uint8)

    rough = np.clip(rough_base + (0.5 - blend) * 0.25 + pits * 0.4, 0.12, 0.92)
    met = np.clip(metallic - pits * 0.35, 0.2, 1.0)
    mr = np.zeros((size, size, 3), dtype=np.uint8)
    mr[:, :, 1] = (rough * 255).astype(np.uint8)
    mr[:, :, 2] = (met * 255).astype(np.uint8)
    return PBRMaterialDef(name, _encode_jpeg(Image.fromarray(rgb)), _encode_mr_png(Image.fromarray(mr)))


def make_bronze_material(name: str, seed: int = 202, size: int = 128) -> PBRMaterialDef:
    return make_steel_material(
        name, base_hex="#c69352", dark_hex="#684522", rough_base=0.34, metallic=0.86, seed=seed, size=size
    )


def make_wood_material(
    name: str,
    light_hex: str = "#8a5d3b",
    dark_hex: str = "#472b19",
    planks: int = 0,
    seed: int = 303,
    size: int = 256,
) -> PBRMaterialDef:
    y = np.linspace(0, 1, size, dtype=np.float32)[:, None]
    x = np.linspace(0, 1, size, dtype=np.float32)[None, :]
    n = _fbm(size, size, seed)
    grain = 0.5 + 0.5 * np.sin((x * 26.0 + n * 4.5) * math.pi)
    val = np.clip(0.55 * grain + 0.45 * n, 0.0, 1.0)
    c_hi = np.array(_hex_rgb(light_hex), dtype=np.float32)
    c_lo = np.array(_hex_rgb(dark_hex), dtype=np.float32)
    rgb = c_lo[None, None, :] * (1.0 - val[:, :, None]) + c_hi[None, None, :] * val[:, :, None]

    if planks > 0:
        for p in range(1, planks):
            px = int(p * size / planks)
            rgb[:, max(0, px - 2) : min(size, px + 2), :] *= 0.32
        # Slight per-plank tint shift
        rng = np.random.default_rng(seed + 7)
        for p in range(planks):
            x0 = int(p * size / planks)
            x1 = int((p + 1) * size / planks)
            rgb[:, x0:x1, :] *= rng.uniform(0.86, 1.12)

    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    rough = np.clip(0.76 + (1.0 - val) * 0.18, 0.55, 0.96)
    mr = np.zeros((size, size, 3), dtype=np.uint8)
    mr[:, :, 1] = (rough * 255).astype(np.uint8)
    mr[:, :, 2] = 0
    return PBRMaterialDef(name, _encode_jpeg(Image.fromarray(rgb)), _encode_mr_png(Image.fromarray(mr)))


def make_leather_wrap_material(
    name: str,
    base_hex: str = "#3c3732",
    crease_hex: str = "#1c1916",
    stripe_hex: str | None = None,
    cross_straps: bool = False,
    wrap_bands: int = 10,
    seed: int = 404,
    size: int = 256,
) -> PBRMaterialDef:
    n = _fbm(size, size, seed)
    c_hi = np.array(_hex_rgb(base_hex), dtype=np.float32)
    c_lo = np.array(_hex_rgb(crease_hex), dtype=np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    # Spiral wrap shading
    phase = (yy * wrap_bands + xx * 0.85) % 1.0
    band = np.sin(phase * math.pi)
    seam = (phase < 0.10).astype(np.float32)
    val = np.clip(0.65 * band + 0.35 * n - seam * 0.45, 0.0, 1.0)
    rgb = c_lo[None, None, :] * (1.0 - val[:, :, None]) + c_hi[None, None, :] * val[:, :, None]

    if cross_straps and stripe_hex:
        sc = np.array(_hex_rgb(stripe_hex), dtype=np.float32)
        d1 = np.abs(((yy * 4.5 + xx * 2.0) % 1.0) - 0.5) < 0.11
        d2 = np.abs(((yy * 4.5 - xx * 2.0) % 1.0) - 0.5) < 0.11
        mask = (d1 | d2).astype(np.float32)
        rgb = rgb * (1.0 - mask[:, :, None]) + sc[None, None, :] * (0.85 + 0.15 * n[:, :, None]) * mask[:, :, None]

    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    rough = np.clip(0.72 + (1.0 - val) * 0.22, 0.50, 0.95)
    mr = np.zeros((size, size, 3), dtype=np.uint8)
    mr[:, :, 1] = (rough * 255).astype(np.uint8)
    mr[:, :, 2] = 0
    return PBRMaterialDef(name, _encode_jpeg(Image.fromarray(rgb)), _encode_mr_png(Image.fromarray(mr)))


def make_quilted_leather_material(name: str, seed: int = 505, size: int = 256) -> PBRMaterialDef:
    """Diamond-quilted padded brown leather faithful to leather-armor.webp."""
    n = _fbm(size, size, seed)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    # Diamond quilt cells
    u = (xx * 7.0 + yy * 7.0) % 1.0
    v = (xx * 7.0 - yy * 7.0) % 1.0
    dist_edge = np.minimum(np.minimum(u, 1.0 - u), np.minimum(v, 1.0 - v))
    puff = np.clip(dist_edge * 3.4, 0.0, 1.0) ** 0.55
    c_hi = np.array(_hex_rgb("#9a603c"), dtype=np.float32)
    c_lo = np.array(_hex_rgb("#3e2214"), dtype=np.float32)
    val = np.clip(0.72 * puff + 0.28 * n, 0.0, 1.0)
    rgb = c_lo[None, None, :] * (1.0 - val[:, :, None]) + c_hi[None, None, :] * val[:, :, None]
    # Stitching line along diamond valleys
    stitch = (dist_edge < 0.035).astype(np.float32)
    rgb = rgb * (1.0 - stitch[:, :, None] * 0.55)
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    rough = np.clip(0.66 + (1.0 - puff) * 0.26, 0.45, 0.94)
    mr = np.zeros((size, size, 3), dtype=np.uint8)
    mr[:, :, 1] = (rough * 255).astype(np.uint8)
    mr[:, :, 2] = 0
    return PBRMaterialDef(name, _encode_jpeg(Image.fromarray(rgb)), _encode_mr_png(Image.fromarray(mr)))


def make_chainmail_material(name: str, seed: int = 606, size: int = 256) -> PBRMaterialDef:
    """Interlocking dark steel rings faithful to chainmail-armor.webp."""
    n = _fbm(size, size, seed)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    cell = 10.0
    row = np.floor(yy / (cell * 0.72))
    ox = (xx + (row % 2) * (cell * 0.5)) % cell - cell * 0.5
    oy = (yy % (cell * 0.72)) - cell * 0.36
    r = np.sqrt(ox * ox + oy * oy)
    ring = ((r > cell * 0.22) & (r < cell * 0.43)).astype(np.float32)
    highlight = np.clip(1.0 - np.abs(r - cell * 0.32) / (cell * 0.12), 0.0, 1.0) * ring

    c_ring = np.array(_hex_rgb("#7c767e"), dtype=np.float32)
    c_gap = np.array(_hex_rgb("#262228"), dtype=np.float32)
    rgb = c_gap[None, None, :] * (1.0 - ring[:, :, None]) + c_ring[None, None, :] * (
        0.55 + 0.45 * highlight[:, :, None]
    ) * ring[:, :, None]
    rgb *= 0.85 + 0.25 * n[:, :, None]
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)

    rough = np.clip(0.88 - ring * 0.48 + (0.5 - n) * 0.12, 0.26, 0.95)
    met = np.clip(0.15 + ring * 0.72, 0.1, 0.92)
    mr = np.zeros((size, size, 3), dtype=np.uint8)
    mr[:, :, 1] = (rough * 255).astype(np.uint8)
    mr[:, :, 2] = (met * 255).astype(np.uint8)
    return PBRMaterialDef(name, _encode_jpeg(Image.fromarray(rgb)), _encode_mr_png(Image.fromarray(mr)))


def make_ornate_plate_material(name: str, seed: int = 707, size: int = 256) -> PBRMaterialDef:
    """Polished dark plate steel with embossed filigree scrolls faithful to plate-armor.webp."""
    n = _fbm(size, size, seed)
    img = Image.new("L", (size, size), 115)
    draw = ImageDraw.Draw(img)
    # Draw ornamental baroque scroll filigree pattern
    for row in range(4):
        for col in range(4):
            cx = int((col + 0.5) * size / 4)
            cy = int((row + 0.5) * size / 4)
            r = size // 11
            draw.arc([cx - r, cy - r, cx + r, cy + r], 20, 280, fill=235, width=4)
            draw.arc([cx - r // 2, cy - r // 2, cx + r // 2, cy + r // 2], 140, 350, fill=220, width=3)
            draw.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=245)
    img = img.filter(ImageFilter.GaussianBlur(radius=0.8))
    filigree = np.asarray(img, dtype=np.float32) / 255.0

    c_dark = np.array(_hex_rgb("#3f4952"), dtype=np.float32)
    c_mid = np.array(_hex_rgb("#73818d"), dtype=np.float32)
    c_hi = np.array(_hex_rgb("#bcc8d2"), dtype=np.float32)
    val = np.clip(0.55 * filigree + 0.45 * n, 0.0, 1.0)
    rgb = np.where(
        val[:, :, None] < 0.55,
        c_dark * (1.0 - val[:, :, None] / 0.55) + c_mid * (val[:, :, None] / 0.55),
        c_mid * (1.0 - (val[:, :, None] - 0.55) / 0.45) + c_hi * ((val[:, :, None] - 0.55) / 0.45),
    )
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    rough = np.clip(0.36 - (filigree - 0.45) * 0.22 + (0.5 - n) * 0.14, 0.16, 0.65)
    met = np.clip(0.88 + (filigree - 0.45) * 0.08, 0.75, 0.98)
    mr = np.zeros((size, size, 3), dtype=np.uint8)
    mr[:, :, 1] = (rough * 255).astype(np.uint8)
    mr[:, :, 2] = (met * 255).astype(np.uint8)
    return PBRMaterialDef(name, _encode_jpeg(Image.fromarray(rgb)), _encode_mr_png(Image.fromarray(mr)))


# ---------------------------------------------------------------------------
# The 10 Equipment Builders (Faithful to Official Black Plague Cards)
# ---------------------------------------------------------------------------

def build_espada_longa() -> tuple[list[MeshPart], dict[str, PBRMaterialDef]]:
    """great-sword.webp — ~1.25m two-handed greatsword, curved guard, dark leather grip, bronze pommel."""
    mats = {
        "steel_blade": make_steel_material("Steel_GreatSword", "#9aa9b4", "#54606b", 0.28, 0.90, seed=11),
        "steel_guard": make_steel_material("Steel_Guard", "#7b8892", "#3d464e", 0.36, 0.86, seed=12),
        "leather_grip": make_leather_wrap_material("Leather_DarkWrap", "#353e47", "#191e23", wrap_bands=14, seed=13),
        "bronze_pommel": make_bronze_material("Bronze_Pommel", seed=14),
    }
    parts: list[MeshPart] = []

    # 1. Bronze rounded pommel (-0.27 to -0.20)
    pommel_secs = [
        (-0.270, _ellipse_ring(0.008, 0.009, 12)),
        (-0.262, _ellipse_ring(0.022, 0.025, 12)),
        (-0.244, _ellipse_ring(0.025, 0.028, 12)),
        (-0.224, _ellipse_ring(0.015, 0.017, 12)),
        (-0.208, _ellipse_ring(0.021, 0.024, 12)),
        (-0.200, _ellipse_ring(0.014, 0.017, 12)),
    ]
    parts.append(make_loft_y("Pommel", "bronze_pommel", pommel_secs, smooth_angle_deg=55.0))

    # 2. Long two-handed wrapped dark leather grip (-0.20 to +0.09, origin at y=0)
    grip_secs = [
        (-0.200, _ellipse_ring(0.013, 0.017, 12)),
        (-0.140, _ellipse_ring(0.014, 0.019, 12)),
        (-0.072, _ellipse_ring(0.016, 0.022, 12)),
        (-0.060, _ellipse_ring(0.019, 0.025, 12)),  # Central riser ring
        (-0.048, _ellipse_ring(0.016, 0.022, 12)),
        (0.020, _ellipse_ring(0.016, 0.023, 12)),
        (0.090, _ellipse_ring(0.017, 0.025, 12)),
    ]
    parts.append(make_loft_y("Grip", "leather_grip", grip_secs, smooth_angle_deg=50.0))

    # 3. Gently curved crossguard along Z (y = +0.09 to +0.15, span ±0.125m in Z)
    guard_secs = []
    for i in range(11):
        t = (i / 10.0) * 2.0 - 1.0  # -1 to +1 along Z
        z = t * 0.125
        # Smooth upward curve toward blade (+Y) at tips
        y_center = 0.108 + 0.032 * (t * t)
        rx = 0.016 - 0.008 * abs(t)
        ry = 0.018 - 0.008 * abs(t) + (0.012 if abs(t) < 0.22 else 0.0)
        if abs(t) > 0.88:
            ry *= 1.35
        ring = [
            (rx, y_center - ry * 0.7),
            (rx * 0.75, y_center + ry),
            (-rx * 0.75, y_center + ry),
            (-rx, y_center - ry * 0.7),
        ]
        guard_secs.append((z, ring))
    parts.append(make_loft_z("Crossguard", "steel_guard", guard_secs, smooth_angle_deg=30.0))

    # 4. Long straight steel blade with fuller (+0.115 to +0.980 -> total 1.25m)
    def hw(t: float) -> float:
        if t < 0.84:
            return 0.034 * (1.0 - 0.30 * (t / 0.84))
        u = (t - 0.84) / 0.16
        return 0.034 * 0.70 * max(0.02, 1.0 - u * u)

    def ht(t: float) -> float:
        return 0.0072 * (1.0 - 0.65 * t)

    def fuller(t: float) -> float:
        if t < 0.03 or t > 0.78:
            return 0.0
        return 0.0026 * math.sin(math.pi * (t - 0.03) / 0.75)

    parts.append(make_blade_y("Blade", "steel_blade", 0.115, 0.980, hw, ht, fuller, steps=16))
    return parts, mats


def build_espada() -> tuple[list[MeshPart], dict[str, PBRMaterialDef]]:
    """sword.webp — ~0.92m 1H medieval sword, straight twisted guard, dark leather grip, faceted steel pommel."""
    mats = {
        "steel_blade": make_steel_material("Steel_Sword", "#98a6b2", "#525e69", 0.28, 0.90, seed=21),
        "steel_guard": make_steel_material("Steel_SwordGuard", "#7f8d98", "#414b54", 0.36, 0.86, seed=22),
        "leather_grip": make_leather_wrap_material("Leather_SwordGrip", "#52493f", "#241f1a", wrap_bands=10, seed=23),
    }
    parts: list[MeshPart] = []

    # 1. Faceted steel pear/octagonal pommel (-0.20 to -0.135)
    pommel_secs = [
        (-0.200, _ellipse_ring(0.005, 0.005, 8)),
        (-0.192, _ellipse_ring(0.017, 0.020, 8)),
        (-0.172, _ellipse_ring(0.022, 0.025, 8)),
        (-0.150, _ellipse_ring(0.015, 0.018, 8)),
        (-0.136, _ellipse_ring(0.014, 0.017, 8)),
    ]
    parts.append(make_loft_y("Pommel", "steel_guard", pommel_secs, smooth_angle_deg=24.0))

    # 2. Dark leather wrapped 1H grip (-0.136 to +0.064, origin at y=0)
    grip_secs = [
        (-0.136, _ellipse_ring(0.013, 0.017, 12)),
        (-0.070, _ellipse_ring(0.014, 0.019, 12)),
        (0.000, _ellipse_ring(0.015, 0.021, 12)),
        (0.064, _ellipse_ring(0.017, 0.024, 12)),
    ]
    parts.append(make_loft_y("Grip", "leather_grip", grip_secs, smooth_angle_deg=50.0))

    # 3. Straight twisted crossguard along Z (y = +0.064 to +0.092, span ±0.105m)
    guard_secs = []
    for i in range(13):
        t = (i / 12.0) * 2.0 - 1.0
        z = t * 0.105
        # Twist arms outside central block
        twist = (abs(t) - 0.25) * 4.2 if abs(t) > 0.25 else 0.0
        rx = 0.015 if abs(t) < 0.25 else (0.009 if abs(t) < 0.85 else 0.012)
        ry = 0.014 if abs(t) < 0.25 else (0.008 if abs(t) < 0.85 else 0.012)
        ct, st = math.cos(twist), math.sin(twist)
        base_pts = [(rx, -ry), (rx, ry), (-rx, ry), (-rx, -ry)]
        ring = [(x * ct - y * st, 0.078 + x * st + y * ct) for x, y in base_pts]
        guard_secs.append((z, ring))
    parts.append(make_loft_z("Crossguard", "steel_guard", guard_secs, smooth_angle_deg=28.0))

    # 4. 1H steel blade (+0.088 to +0.720 -> total 0.92m)
    def hw(t: float) -> float:
        if t < 0.80:
            return 0.030 * (1.0 - 0.32 * (t / 0.80))
        u = (t - 0.80) / 0.20
        return 0.030 * 0.68 * max(0.02, 1.0 - u * u)

    def ht(t: float) -> float:
        return 0.0064 * (1.0 - 0.62 * t)

    def fuller(t: float) -> float:
        if t < 0.04 or t > 0.55:
            return 0.0
        return 0.0018 * math.sin(math.pi * (t - 0.04) / 0.51)

    parts.append(make_blade_y("Blade", "steel_blade", 0.088, 0.720, hw, ht, fuller, steps=14))
    return parts, mats


def build_espada_curta() -> tuple[list[MeshPart], dict[str, PBRMaterialDef]]:
    """short-sword.webp — ~0.68m short sword, compact bilobed guard, red grip with light cross straps, disc pommel."""
    mats = {
        "steel_blade": make_steel_material("Steel_ShortSword", "#929ea8", "#505a63", 0.30, 0.89, seed=31),
        "steel_guard": make_steel_material("Steel_ShortGuard", "#8a96a0", "#4b555e", 0.34, 0.86, seed=32),
        "red_grip": make_leather_wrap_material(
            "Leather_RedCrossStraps", "#6d201c", "#340d0b", stripe_hex="#dfd0b4", cross_straps=True, wrap_bands=8, seed=33
        ),
    }
    parts: list[MeshPart] = []

    # 1. Circular disc (wheel) pommel (-0.170 to -0.106)
    pommel_secs = [
        (-0.012, _ellipse_ring(0.016, 0.016, 14)),
        (-0.008, _ellipse_ring(0.028, 0.028, 14)),
        (0.008, _ellipse_ring(0.028, 0.028, 14)),
        (0.012, _ellipse_ring(0.016, 0.016, 14)),
    ]
    # Wheel pommel sits in YZ plane (flat faces along ±X)
    # Build via custom loft along X around y = -0.138
    p_pos, p_uv, p_tri = [], [], []
    # Use sphere flattened along X + collar
    parts.append(make_sphere("Pommel_Disc", "steel_guard", 0.0, -0.138, 0.0, 0.013, 0.030, 0.030, segs=14, rings=8))
    parts.append(
        make_loft_y(
            "Pommel_Collar",
            "steel_guard",
            [(-0.114, _ellipse_ring(0.015, 0.017, 10)), (-0.100, _ellipse_ring(0.016, 0.019, 10))],
        )
    )

    # 2. Red leather grip with light cross-straps (-0.102 to +0.052, origin at y=0)
    grip_secs = [
        (-0.102, _ellipse_ring(0.013, 0.016, 12)),
        (-0.025, _ellipse_ring(0.014, 0.018, 12)),
        (0.052, _ellipse_ring(0.015, 0.019, 12)),
    ]
    parts.append(make_loft_y("Grip", "red_grip", grip_secs, smooth_angle_deg=50.0))

    # 3. Compact guard with bilobed rounded centerpiece (as in short-sword.webp)
    parts.append(make_box("Guard_Bar", "steel_guard", 0.0, 0.068, 0.0, 0.018, 0.016, 0.162, bevel=0.003))
    parts.append(make_sphere("Guard_Lobe_Pos", "steel_guard", 0.0, 0.072, 0.018, 0.017, 0.022, 0.022, segs=10, rings=6))
    parts.append(make_sphere("Guard_Lobe_Neg", "steel_guard", 0.0, 0.072, -0.018, 0.017, 0.022, 0.022, segs=10, rings=6))

    # 4. Short steel blade (+0.080 to +0.510 -> total 0.68m)
    def hw(t: float) -> float:
        if t < 0.78:
            return 0.025 * (1.0 - 0.25 * (t / 0.78))
        u = (t - 0.78) / 0.22
        return 0.025 * 0.75 * max(0.02, 1.0 - u * u)

    def ht(t: float) -> float:
        return 0.0056 * (1.0 - 0.60 * t)

    def fuller(t: float) -> float:
        if t < 0.04 or t > 0.72:
            return 0.0
        return 0.0018 * math.sin(math.pi * (t - 0.04) / 0.68)

    parts.append(make_blade_y("Blade", "steel_blade", 0.080, 0.510, hw, ht, fuller, steps=12))
    return parts, mats


def build_adaga() -> tuple[list[MeshPart], dict[str, PBRMaterialDef]]:
    """dagger.webp — ~0.40m dagger, wide blade with central groove, pointed curved guard, red grip with steel center ring."""
    mats = {
        "steel_blade": make_steel_material("Steel_Dagger", "#95a3ae", "#4d5963", 0.28, 0.90, seed=41),
        "steel_hilt": make_steel_material("Steel_DaggerHilt", "#85929d", "#454f59", 0.34, 0.87, seed=42),
        "red_leather": make_leather_wrap_material("Leather_DaggerRed", "#6f1a1a", "#320909", wrap_bands=6, seed=43),
    }
    parts: list[MeshPart] = []

    # 1. Conical steel pommel (-0.125 to -0.082)
    pommel_secs = [
        (-0.125, _ellipse_ring(0.006, 0.007, 10)),
        (-0.114, _ellipse_ring(0.015, 0.018, 10)),
        (-0.100, _ellipse_ring(0.013, 0.015, 10)),
        (-0.086, _ellipse_ring(0.015, 0.018, 10)),
        (-0.082, _ellipse_ring(0.012, 0.014, 10)),
    ]
    parts.append(make_loft_y("Pommel", "steel_hilt", pommel_secs, smooth_angle_deg=35.0))

    # 2. Red leather grip (-0.082 to +0.046) with central steel ring at y = -0.018
    parts.append(
        make_loft_y(
            "Grip_Lower",
            "red_leather",
            [(-0.082, _ellipse_ring(0.011, 0.014, 10)), (-0.025, _ellipse_ring(0.012, 0.015, 10))],
        )
    )
    parts.append(
        make_loft_y(
            "Grip_SteelRing",
            "steel_hilt",
            [
                (-0.028, _ellipse_ring(0.014, 0.017, 10)),
                (-0.018, _ellipse_ring(0.017, 0.021, 10)),
                (-0.008, _ellipse_ring(0.014, 0.017, 10)),
            ],
            smooth_angle_deg=30.0,
        )
    )
    parts.append(
        make_loft_y(
            "Grip_Upper",
            "red_leather",
            [(-0.010, _ellipse_ring(0.012, 0.015, 10)), (0.046, _ellipse_ring(0.013, 0.017, 10))],
        )
    )

    # 3. Pointed curved steel guard along Z (y = +0.046 to +0.082, span ±0.068m)
    guard_secs = []
    for i in range(11):
        t = (i / 10.0) * 2.0 - 1.0
        z = t * 0.068
        y_c = 0.056 + 0.022 * (t * t)
        rx = 0.014 if abs(t) < 0.25 else (0.007 if abs(t) < 0.82 else (0.011 if abs(t) < 0.92 else 0.002))
        ry = 0.014 if abs(t) < 0.25 else (0.007 if abs(t) < 0.82 else (0.011 if abs(t) < 0.92 else 0.002))
        guard_secs.append((z, [(rx, y_c - ry), (rx, y_c + ry), (-rx, y_c + ry), (-rx, y_c - ry)]))
    parts.append(make_loft_z("Crossguard", "steel_hilt", guard_secs, smooth_angle_deg=30.0))

    # 4. Wide sharp blade with pronounced central groove (+0.064 to +0.275 -> total 0.40m)
    def hw(t: float) -> float:
        if t < 0.70:
            return 0.024 * (1.0 - 0.30 * (t / 0.70))
        u = (t - 0.70) / 0.30
        return 0.024 * 0.70 * max(0.02, 1.0 - u * u)

    def ht(t: float) -> float:
        return 0.0052 * (1.0 - 0.65 * t)

    def fuller(t: float) -> float:
        if t < 0.04 or t > 0.48:
            return 0.0
        return 0.0022 * math.sin(math.pi * (t - 0.04) / 0.44)

    parts.append(make_blade_y("Blade", "steel_blade", 0.064, 0.275, hw, ht, fuller, steps=12))
    return parts, mats


def build_machado() -> tuple[list[MeshPart], dict[str, PBRMaterialDef]]:
    """axe.webp — ~0.82m single-blade curved battle axe, curved wood haft, riveted metal side langet."""
    mats = {
        "wood_haft": make_wood_material("Wood_AxeHaft", "#91623d", "#4d2f1a", seed=51),
        "steel_head": make_steel_material("Steel_AxeHead", "#8f9ea8", "#48545e", 0.32, 0.89, seed=52),
        "steel_rivet": make_steel_material("Steel_AxeRivet", "#a6b3bc", "#5a656e", 0.30, 0.90, seed=53),
    }
    parts: list[MeshPart] = []

    # 1. Gently curved wooden haft (-0.24 to +0.55 -> total ~0.82m with blade)
    haft_secs = []
    for i in range(13):
        t = i / 12.0
        y = -0.240 + 0.790 * t
        # Gentle S-curve in Z: butt sweeps slightly -Z, grip centered at (0,0,0), head straightens
        z_off = -0.024 * ((1.0 - t) ** 2) + 0.010 * math.sin(t * math.pi)
        # Keep grip near y=0 centered at z=0
        z_off -= -0.024 * ((1.0 - 0.304) ** 2) + 0.010 * math.sin(0.304 * math.pi)
        rx = 0.015 + 0.004 * (t ** 1.5)
        rz = 0.020 + 0.006 * (t ** 1.5) + (0.006 if 0.65 < t < 0.88 else 0.0)
        haft_secs.append((y, _ellipse_ring(rx, rz, 12, z_off=z_off)))
    parts.append(make_loft_y("Haft", "wood_haft", haft_secs, smooth_angle_deg=50.0))

    # 2. Metal eye/socket wrapping top of haft (+0.475 to +0.565)
    parts.append(make_box("Head_Socket", "steel_head", 0.0, 0.520, 0.006, 0.044, 0.092, 0.062, bevel=0.005))
    # Socket rivet on both sides
    parts.append(make_sphere("Socket_Rivet_P", "steel_rivet", 0.023, 0.525, 0.006, 0.005, 0.007, 0.007, segs=8, rings=5))
    parts.append(make_sphere("Socket_Rivet_N", "steel_rivet", -0.023, 0.525, 0.006, 0.005, 0.007, 0.007, segs=8, rings=5))

    # 3. Lateral metal reinforcement strap (langet) on +Z face with 3 rivets
    parts.append(make_box("Langet_Plate", "steel_head", 0.0, 0.415, 0.032, 0.028, 0.130, 0.012, bevel=0.003))
    for idx, ry in enumerate([0.365, 0.412, 0.455]):
        parts.append(make_sphere(f"Langet_Rivet_{idx}", "steel_rivet", 0.0, ry, 0.040, 0.006, 0.006, 0.005, segs=8, rings=5))

    # 4. Curved bearded axe blade projecting toward +Z (from z=0.025 to z=0.225, y=0.33 to y=0.58)
    blade_outline_yz = [
        (0.555, 0.028),
        (0.562, 0.095),
        (0.580, 0.185),  # Upper horn
        (0.545, 0.212),
        (0.490, 0.224),  # Center cutting edge (+Z)
        (0.430, 0.214),
        (0.375, 0.185),
        (0.335, 0.135),  # Bearded lower tip
        (0.355, 0.088),
        (0.415, 0.105),  # Inner cutout arch
        (0.465, 0.078),
        (0.480, 0.028),
    ]

    def blade_half_thick(y: float, z: float) -> float:
        # Thick near socket (z=0.03 -> 0.016m), tapering cleanly to sharp cutting edge (z=0.22 -> 0.0012m)
        u = max(0.0, min(1.0, (z - 0.028) / 0.196))
        return 0.016 * ((1.0 - u) ** 1.35) + 0.0012

    parts.append(make_extruded_profile_x("Blade", "steel_head", blade_outline_yz, blade_half_thick, smooth_angle_deg=26.0))
    return parts, mats


def build_martelo() -> tuple[list[MeshPart], dict[str, PBRMaterialDef]]:
    """hammer.webp — ~0.75m warhammer, massive weathered iron head, wood haft with light beige cloth grip wrap."""
    mats = {
        "wood_haft": make_wood_material("Wood_HammerHaft", "#7a4c30", "#3d2214", seed=61),
        "cloth_wrap": make_leather_wrap_material("Cloth_BeigeWrap", "#dcd1b2", "#8d7e5f", wrap_bands=6, seed=62),
        "iron_head": make_steel_material("Iron_HammerHead", "#6d7782", "#353c43", 0.44, 0.84, seed=63),
    }
    parts: list[MeshPart] = []

    # 1. Straight sturdy wooden haft (-0.20 to +0.55 -> total 0.75m, protruding slightly above head)
    haft_secs = [
        (-0.200, _ellipse_ring(0.019, 0.023, 12)),
        (-0.115, _ellipse_ring(0.016, 0.020, 12)),
        (0.115, _ellipse_ring(0.016, 0.020, 12)),
        (0.410, _ellipse_ring(0.018, 0.022, 12)),
        (0.550, _ellipse_ring(0.016, 0.020, 12)),
    ]
    parts.append(make_loft_y("Haft", "wood_haft", haft_secs, smooth_angle_deg=50.0))

    # 2. Light beige cloth/bandage grip wrap centered at origin (-0.11 to +0.11)
    wrap_secs = []
    for i in range(13):
        t = i / 12.0
        y = -0.110 + 0.220 * t
        bulge = 0.0028 * abs(math.sin(t * 5.0 * math.pi))
        wrap_secs.append((y, _ellipse_ring(0.0195 + bulge, 0.0235 + bulge, 12)))
    parts.append(make_loft_y("Cloth_Grip", "cloth_wrap", wrap_secs, smooth_angle_deg=45.0))

    # 3. Massive rectangular weathered grey iron head (+0.405 to +0.528, Z ±0.108m, X ±0.048m)
    parts.append(make_box("Hammer_Head", "iron_head", 0.0, 0.466, 0.0, 0.096, 0.122, 0.216, bevel=0.012))
    # Slightly raised striking caps on +Z and -Z faces
    parts.append(make_box("Strike_Face_Front", "iron_head", 0.0, 0.466, 0.108, 0.078, 0.102, 0.014, bevel=0.004))
    parts.append(make_box("Strike_Face_Back", "iron_head", 0.0, 0.466, -0.108, 0.078, 0.102, 0.014, bevel=0.004))
    return parts, mats


def build_escudo() -> tuple[list[MeshPart], dict[str, PBRMaterialDef]]:
    """shield.webp — ~0.62m round wooden plank shield, riveted steel rim, central steel boss, rear handle at origin."""
    mats = {
        "wood_planks": make_wood_material("Wood_ShieldPlanks", "#8f6347", "#4d2f1e", planks=7, seed=71),
        "steel_rim": make_steel_material("Steel_ShieldRim", "#7d8b96", "#39424a", 0.34, 0.88, seed=72),
        "steel_boss": make_steel_material("Steel_ShieldBoss", "#8c9aa6", "#3a434c", 0.28, 0.91, seed=73),
        "leather_strap": make_leather_wrap_material("Leather_ShieldStrap", "#4a3020", "#24150c", wrap_bands=4, seed=74),
    }
    parts: list[MeshPart] = []

    # 1. Round wooden plank disc (diameter 0.62m -> radius 0.308m, front facing +Z, slightly domed)
    n_seg = 24
    wood_secs = [
        (0.034, _ellipse_ring(0.296, 0.296, n_seg)),
        (0.056, _ellipse_ring(0.296, 0.296, n_seg)),
        (0.062, _ellipse_ring(0.278, 0.278, n_seg)),
    ]
    parts.append(make_loft_z("Wood_Body", "wood_planks", wood_secs, cap_back=True, cap_front=True, smooth_angle_deg=35.0))

    # 2. Outer steel rim ring (radius 0.276m to 0.312m, z = 0.030 to 0.068)
    # Build torus-like rectangular ring around Z axis
    rim_pos, rim_uv, rim_tri = [], [], []
    profile = [
        (0.276, 0.066),
        (0.308, 0.066),
        (0.312, 0.058),
        (0.312, 0.036),
        (0.306, 0.030),
        (0.286, 0.030),
        (0.286, 0.056),
        (0.276, 0.058),
    ]
    plen = len(profile)
    for i in range(n_seg + 1):
        ang = 2.0 * math.pi * i / n_seg
        ca, sa = math.cos(ang), math.sin(ang)
        for j, (rad, zz) in enumerate(profile):
            rim_pos.append((rad * ca, rad * sa, zz))
            rim_uv.append((i / n_seg * 4.0, j / plen))
    for i in range(n_seg):
        for j in range(plen):
            nj = (j + 1) % plen
            a = i * plen + j
            b = i * plen + nj
            c = (i + 1) * plen + nj
            d = (i + 1) * plen + j
            rim_tri.append((a, b, c))
            rim_tri.append((a, c, d))
    parts.append(MeshPart("Steel_Rim", rim_pos, rim_uv, rim_tri, "steel_rim", smooth_angle_deg=30.0))

    # 16 rim rivets on front (+Z)
    for k in range(16):
        ang = 2.0 * math.pi * k / 16.0
        rx = 0.294 * math.cos(ang)
        ry = 0.294 * math.sin(ang)
        parts.append(make_sphere(f"Rim_Rivet_{k}", "steel_boss", rx, ry, 0.068, 0.007, 0.007, 0.005, segs=6, rings=4))

    # 3. Central steel boss (flange + dome + 4 rivets)
    boss_secs = [
        (0.060, _ellipse_ring(0.112, 0.112, 20)),
        (0.072, _ellipse_ring(0.106, 0.106, 20)),
        (0.074, _ellipse_ring(0.066, 0.066, 20)),
        (0.098, _ellipse_ring(0.058, 0.058, 20)),
        (0.118, _ellipse_ring(0.036, 0.036, 20)),
        (0.126, _ellipse_ring(0.010, 0.010, 20)),
    ]
    parts.append(make_loft_z("Steel_Boss", "steel_boss", boss_secs, cap_back=False, cap_front=True, smooth_angle_deg=48.0))
    for k in range(4):
        ang = math.pi * 0.5 * k
        parts.append(
            make_sphere(
                f"Boss_Rivet_{k}",
                "steel_rim",
                0.088 * math.cos(ang),
                0.088 * math.sin(ang),
                0.074,
                0.008,
                0.008,
                0.006,
                segs=6,
                rings=4,
            )
        )

    # 4. Rear wooden battens + rear inner handle centered at (0, 0, 0)
    parts.append(make_box("Rear_Batten_Top", "wood_planks", 0.0, 0.135, 0.022, 0.44, 0.042, 0.020, bevel=0.003))
    parts.append(make_box("Rear_Batten_Bot", "wood_planks", 0.0, -0.135, 0.022, 0.44, 0.042, 0.020, bevel=0.003))
    # Handle grip bar right at (0, 0, 0)
    parts.append(make_box("Handle_Grip", "leather_strap", 0.0, 0.0, 0.0, 0.026, 0.150, 0.024, bevel=0.005))
    parts.append(make_box("Handle_Post_Top", "steel_rim", 0.0, 0.075, 0.018, 0.028, 0.024, 0.036, bevel=0.003))
    parts.append(make_box("Handle_Post_Bot", "steel_rim", 0.0, -0.075, 0.018, 0.028, 0.024, 0.036, bevel=0.003))
    return parts, mats


def _make_torso_shell(
    name: str,
    material: str,
    levels: Sequence[tuple[float, float, float, float]],
    n_seg: int = 18,
) -> MeshPart:
    """Build an anatomical torso shell along Y. Each level is (y, rx, rz_front, rz_back)."""
    sections = []
    for y, rx, rzf, rzb in levels:
        ring = []
        for i in range(n_seg):
            ang = 2.0 * math.pi * i / n_seg
            ca, sa = math.cos(ang), math.sin(ang)
            rz = rzf if sa >= 0 else rzb
            ring.append((rx * ca, rz * sa))
        sections.append((y, ring))
    return make_loft_y(name, material, sections, cap_bottom=True, cap_top=True, smooth_angle_deg=55.0)


def _make_sleeve(
    name: str,
    material: str,
    side: int,  # +1 right, -1 left
    y_top: float,
    x_start: float,
    length: float,
    r_start: float,
    r_end: float,
    droop: float = 0.09,
) -> MeshPart:
    """Angled short sleeve projecting outward along ±X and downward along -Y."""
    n_seg = 12
    n_rings = 6
    positions, uvs, triangles = [], [], []
    for r in range(n_rings):
        t = r / (n_rings - 1)
        cx = side * (x_start + length * t)
        cy = y_top - droop * t
        rad = r_start * (1.0 - t) + r_end * t
        # Tilt plane perpendicular to sleeve axis
        ax = side * length
        ay = -droop
        al = math.sqrt(ax * ax + ay * ay)
        tx, ty = ax / al, ay / al
        nx, ny = -ty * side, tx * side
        for i in range(n_seg + 1):
            ang = 2.0 * math.pi * i / n_seg
            ca, sa = math.cos(ang), math.sin(ang)
            px = cx + nx * (rad * ca)
            py = cy + ny * (rad * ca)
            pz = rad * 0.92 * sa
            positions.append((px, py, pz))
            uvs.append((i / n_seg, t))
    stride = n_seg + 1
    for r in range(n_rings - 1):
        for i in range(n_seg):
            a = r * stride + i
            b = a + 1
            c = (r + 1) * stride + i + 1
            d = (r + 1) * stride + i
            if side > 0:
                triangles.append((a, b, c))
                triangles.append((a, c, d))
            else:
                triangles.append((a, c, b))
                triangles.append((a, d, c))
    return MeshPart(name, positions, uvs, triangles, material, smooth_angle_deg=55.0)


def build_armadura_de_couro() -> tuple[list[MeshPart], dict[str, PBRMaterialDef]]:
    """leather-armor.webp — quilted brown leather gambeson, light grey chest strap & cuffs, 4 black buckle straps."""
    mats = {
        "quilted": make_quilted_leather_material("Leather_Quilted", seed=81),
        "trim_grey": make_leather_wrap_material("Leather_GreyTrim", "#b5aba0", "#696159", wrap_bands=4, seed=82),
        "strap_black": make_leather_wrap_material("Leather_BlackStrap", "#242426", "#0d0d0f", wrap_bands=3, seed=83),
        "buckle_steel": make_steel_material("Steel_Buckle", "#a6b1ba", "#525b63", 0.30, 0.88, seed=84),
    }
    parts: list[MeshPart] = []

    # 1. Quilted torso centered at (0, 0, 0) (height 0.56m: -0.28 to +0.28)
    torso_levels = [
        (-0.280, 0.195, 0.132, 0.120),
        (-0.180, 0.192, 0.138, 0.125),
        (-0.040, 0.205, 0.148, 0.132),
        (0.110, 0.228, 0.155, 0.136),
        (0.225, 0.205, 0.135, 0.122),
        (0.280, 0.115, 0.095, 0.092),
    ]
    parts.append(_make_torso_shell("Torso_Quilted", "quilted", torso_levels, n_seg=20))

    # 2. Short quilted sleeves + light grey cuffs
    for side, tag in [(1, "R"), (-1, "L")]:
        parts.append(_make_sleeve(f"Sleeve_{tag}", "quilted", side, 0.165, 0.185, 0.145, 0.098, 0.082, droop=0.105))
        parts.append(_make_sleeve(f"Cuff_{tag}", "trim_grey", side, 0.068, 0.312, 0.032, 0.088, 0.086, droop=0.022))
        parts.append(_make_sleeve(f"Shoulder_Trim_{tag}", "trim_grey", side, 0.185, 0.175, 0.036, 0.104, 0.102, droop=0.025))

    # 3. Collar trim + light grey horizontal chest band
    parts.append(
        _make_torso_shell(
            "Collar_Trim",
            "trim_grey",
            [(0.258, 0.122, 0.102, 0.098), (0.282, 0.118, 0.098, 0.094)],
            n_seg=16,
        )
    )
    parts.append(make_box("Chest_Band", "trim_grey", 0.0, 0.145, 0.150, 0.330, 0.038, 0.022, bevel=0.005))

    # 4. Central vertical seam strip + 4 black leather buckle straps on front (+Z)
    parts.append(make_box("Front_Seam", "trim_grey", 0.0, 0.0, 0.152, 0.024, 0.520, 0.014, bevel=0.004))
    for idx, by in enumerate([0.215, 0.055, -0.075, -0.195]):
        parts.append(make_box(f"Strap_{idx}", "strap_black", 0.0, by, 0.162, 0.148, 0.024, 0.012, bevel=0.003))
        parts.append(make_box(f"Buckle_{idx}", "buckle_steel", 0.014, by, 0.169, 0.032, 0.030, 0.009, bevel=0.002))

    return parts, mats


def build_cota_de_malha() -> tuple[list[MeshPart], dict[str, PBRMaterialDef]]:
    """chainmail-armor.webp — dark mail hauberk, cream trim, brown leather/bronze pauldrons, dual steel waist belt."""
    mats = {
        "chainmail": make_chainmail_material("Metal_Chainmail", seed=91),
        "cream_trim": make_leather_wrap_material("Cloth_CreamTrim", "#dfd0b0", "#9c8a6b", wrap_bands=4, seed=92),
        "brown_pauldron": make_steel_material("Bronze_Pauldron", "#825540", "#3d241a", 0.42, 0.65, seed=93),
        "steel_belt": make_steel_material("Steel_WaistBelt", "#92a2ae", "#4a5661", 0.30, 0.90, seed=94),
        "leather_strap": make_leather_wrap_material("Leather_BrownStrap", "#6b3d24", "#331a0d", wrap_bands=4, seed=95),
    }
    parts: list[MeshPart] = []

    # 1. Longer mail hauberk torso (-0.34 to +0.30 -> 0.64m height, centered near origin)
    torso_levels = [
        (-0.340, 0.245, 0.148, 0.135),  # Flared skirt bottom
        (-0.180, 0.215, 0.142, 0.130),
        (-0.020, 0.195, 0.138, 0.125),  # Waist
        (0.130, 0.222, 0.152, 0.135),  # Chest
        (0.245, 0.205, 0.135, 0.122),
        (0.300, 0.115, 0.095, 0.092),
    ]
    parts.append(_make_torso_shell("Hauberk_Mail", "chainmail", torso_levels, n_seg=20))

    # 2. Mail sleeves + cream cuffs
    for side, tag in [(1, "R"), (-1, "L")]:
        parts.append(_make_sleeve(f"Sleeve_{tag}", "chainmail", side, 0.180, 0.180, 0.145, 0.096, 0.082, droop=0.105))
        parts.append(_make_sleeve(f"Cuff_{tag}", "cream_trim", side, 0.080, 0.308, 0.036, 0.088, 0.086, droop=0.024))

    # 3. Brown metallic gorget + rounded shoulder pauldrons + front discs
    parts.append(
        _make_torso_shell(
            "Gorget_Collar",
            "brown_pauldron",
            [(0.205, 0.175, 0.158, 0.142), (0.268, 0.152, 0.132, 0.122), (0.312, 0.116, 0.098, 0.095)],
            n_seg=18,
        )
    )
    for side, tag in [(1, "R"), (-1, "L")]:
        parts.append(
            make_sphere(f"Pauldron_{tag}", "brown_pauldron", side * 0.225, 0.235, 0.010, 0.115, 0.085, 0.110, segs=12, rings=7)
        )
        parts.append(
            make_sphere(f"Besagew_{tag}", "brown_pauldron", side * 0.145, 0.200, 0.132, 0.045, 0.045, 0.018, segs=10, rings=5)
        )
        parts.append(make_box(f"Tie_Ribbon_{tag}", "cream_trim", side * 0.145, 0.155, 0.150, 0.014, 0.090, 0.008, bevel=0.002))

    # 4. Cream front trim & bottom hem trim
    parts.append(make_box("Front_Trim_L", "cream_trim", -0.022, -0.045, 0.148, 0.024, 0.540, 0.014, bevel=0.003))
    parts.append(make_box("Front_Trim_R", "cream_trim", 0.022, -0.045, 0.148, 0.024, 0.540, 0.014, bevel=0.003))
    parts.append(
        _make_torso_shell(
            "Bottom_Hem",
            "cream_trim",
            [(-0.345, 0.252, 0.154, 0.140), (-0.315, 0.244, 0.150, 0.138)],
            n_seg=20,
        )
    )

    # 5. Dual segmented steel waist belt + brown leather buckle straps
    parts.append(
        _make_torso_shell(
            "Steel_Belt_Upper",
            "steel_belt",
            [(-0.018, 0.204, 0.148, 0.134), (0.020, 0.208, 0.150, 0.136)],
            n_seg=20,
        )
    )
    parts.append(
        _make_torso_shell(
            "Steel_Belt_Lower",
            "steel_belt",
            [(-0.068, 0.210, 0.150, 0.136), (-0.028, 0.206, 0.148, 0.134)],
            n_seg=20,
        )
    )
    for idx, by in enumerate([0.145, 0.072, 0.002, -0.048, -0.142, -0.235]):
        parts.append(make_box(f"Strap_{idx}", "leather_strap", 0.0, by, 0.156, 0.136, 0.022, 0.012, bevel=0.003))
        parts.append(make_box(f"Buckle_{idx}", "steel_belt", -0.005, by, 0.163, 0.032, 0.028, 0.009, bevel=0.002))

    return parts, mats


def build_armadura_de_placas() -> tuple[list[MeshPart], dict[str, PBRMaterialDef]]:
    """plate-armor.webp — articulated polished steel cuirass, ornate filigree pauldrons, laminated arm lames, gorget."""
    mats = {
        "plate_steel": make_steel_material("Steel_Plate", "#8e9ca8", "#414c56", 0.24, 0.92, seed=101),
        "plate_ornate": make_ornate_plate_material("Steel_PlateOrnate", seed=102),
        "plate_dark": make_steel_material("Steel_PlateDark", "#5a6670", "#262d33", 0.34, 0.88, seed=103),
    }
    parts: list[MeshPart] = []

    # 1. Sculpted steel cuirass with pronounced central chest ridge (-0.28 to +0.24)
    cuirass_levels = [
        (-0.180, 0.182, 0.140, 0.125),  # Narrow waist
        (-0.060, 0.195, 0.158, 0.132),
        (0.080, 0.226, 0.168, 0.140),  # Broad chest
        (0.195, 0.212, 0.142, 0.128),
        (0.240, 0.135, 0.108, 0.102),
    ]
    parts.append(_make_torso_shell("Cuirass_Core", "plate_steel", cuirass_levels, n_seg=22))

    # Articulated V-chevron plackart plates on lower chest/abdomen
    for idx, (y0, y1, rx, rzf) in enumerate([(-0.190, -0.105, 0.192, 0.156), (-0.110, -0.020, 0.204, 0.168)]):
        parts.append(
            _make_torso_shell(
                f"Plackart_Segment_{idx}",
                "plate_steel",
                [(y0, rx, rzf, 0.128), (y1, rx + 0.008, rzf + 0.008, 0.132)],
                n_seg=20,
            )
        )

    # Central chest clasp medallion
    parts.append(make_sphere("Chest_Medallion", "plate_ornate", 0.0, 0.095, 0.172, 0.026, 0.026, 0.012, segs=10, rings=6))

    # 2. Flared ornamental fauld / waist skirt (-0.31 to -0.17)
    parts.append(
        _make_torso_shell(
            "Fauld_Skirt",
            "plate_ornate",
            [(-0.310, 0.242, 0.168, 0.152), (-0.240, 0.222, 0.158, 0.144), (-0.170, 0.188, 0.144, 0.130)],
            n_seg=22,
        )
    )

    # 3. High standing gorget with rolled rope rim & rivets (+0.22 to +0.32)
    parts.append(
        _make_torso_shell(
            "Gorget",
            "plate_dark",
            [(0.210, 0.168, 0.145, 0.135), (0.265, 0.125, 0.112, 0.108), (0.315, 0.105, 0.098, 0.096)],
            n_seg=18,
        )
    )
    parts.append(
        _make_torso_shell(
            "Gorget_Rim",
            "plate_steel",
            [(0.305, 0.112, 0.104, 0.102), (0.322, 0.110, 0.102, 0.100)],
            n_seg=18,
        )
    )

    # 4. Ornate embossed pauldrons + 4 articulated laminated arm lames per side
    for side, tag in [(1, "R"), (-1, "L")]:
        parts.append(
            make_sphere(f"Pauldron_Main_{tag}", "plate_ornate", side * 0.215, 0.175, 0.025, 0.115, 0.105, 0.125, segs=14, rings=8)
        )
        # 4 articulated overlapping arm lames descending outward/downward
        for k in range(4):
            u = k / 3.0
            parts.append(
                _make_sleeve(
                    f"Arm_Lame_{tag}_{k}",
                    "plate_steel" if k % 2 == 0 else "plate_dark",
                    side,
                    0.125 - 0.042 * k,
                    0.220 + 0.028 * k,
                    0.044,
                    0.095 - 0.008 * k,
                    0.090 - 0.008 * k,
                    droop=0.032,
                )
            )
            # Rivets along lame edge
            parts.append(
                make_sphere(
                    f"Lame_Rivet_{tag}_{k}",
                    "plate_steel",
                    side * (0.245 + 0.028 * k),
                    0.105 - 0.042 * k,
                    0.088 - 0.008 * k,
                    0.007,
                    0.007,
                    0.007,
                    segs=6,
                    rings=4,
                )
            )

    return parts, mats


EQUIPMENT_BUILDERS: dict[str, Callable[[], tuple[list[MeshPart], dict[str, PBRMaterialDef]]]] = {
    "espada-longa": build_espada_longa,
    "espada": build_espada,
    "espada-curta": build_espada_curta,
    "adaga": build_adaga,
    "machado": build_machado,
    "martelo": build_martelo,
    "escudo": build_escudo,
    "armadura-de-couro": build_armadura_de_couro,
    "cota-de-malha": build_cota_de_malha,
    "armadura-de-placas": build_armadura_de_placas,
}


# ---------------------------------------------------------------------------
# Normal Calculation & Standalone glTF 2.0 (.glb) Binary Exporter
# ---------------------------------------------------------------------------

def _compute_part_arrays(part: MeshPart) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Compute crease-aware vertex normals, expanding split vertices where face angles exceed smooth_angle_deg."""
    pos = np.asarray(part.positions, dtype=np.float32)
    uv = np.asarray(part.uvs, dtype=np.float32)
    tris = np.asarray(part.triangles, dtype=np.uint32)

    v0 = pos[tris[:, 0]]
    v1 = pos[tris[:, 1]]
    v2 = pos[tris[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    fn_len = np.linalg.norm(fn, axis=1, keepdims=True)
    fn_unit = np.where(fn_len > 1e-12, fn / np.maximum(fn_len, 1e-12), np.array([[0.0, 1.0, 0.0]], dtype=np.float32))

    cos_thresh = math.cos(math.radians(part.smooth_angle_deg))

    # Build adjacency from vertex index to incident face indices
    adj: list[list[int]] = [[] for _ in range(len(pos))]
    for f_idx, (a, b, c) in enumerate(tris):
        adj[a].append(f_idx)
        adj[b].append(f_idx)
        adj[c].append(f_idx)

    out_pos = np.empty((len(tris) * 3, 3), dtype=np.float32)
    out_nrm = np.empty((len(tris) * 3, 3), dtype=np.float32)
    out_uv = np.empty((len(tris) * 3, 2), dtype=np.float32)
    out_idx = np.arange(len(tris) * 3, dtype=np.uint32)

    k = 0
    for f_idx, (a, b, c) in enumerate(tris):
        n_f = fn_unit[f_idx]
        for vi in (a, b, c):
            acc = np.zeros(3, dtype=np.float32)
            for nb in adj[vi]:
                if float(np.dot(n_f, fn_unit[nb])) >= cos_thresh:
                    acc += fn[nb]
            al = float(np.linalg.norm(acc))
            out_nrm[k] = acc / al if al > 1e-12 else n_f
            out_pos[k] = pos[vi]
            out_uv[k] = uv[vi]
            k += 1

    # Deduplicate identical (pos, normal, uv) vertices to keep GLB compact
    quant = np.concatenate(
        [
            np.round(out_pos * 10000.0).astype(np.int32),
            np.round(out_nrm * 1000.0).astype(np.int32),
            np.round(out_uv * 2000.0).astype(np.int32),
        ],
        axis=1,
    )
    _, unique_idx, inv_idx = np.unique(quant, axis=0, return_index=True, return_inverse=True)
    order = np.argsort(unique_idx)
    remap = np.empty_like(order)
    remap[order] = np.arange(len(order))
    final_unique = unique_idx[order]
    final_indices = remap[inv_idx].astype(np.uint32)

    return out_pos[final_unique], out_nrm[final_unique], out_uv[final_unique], final_indices


def export_glb_standalone(
    asset_id: str,
    parts: list[MeshPart],
    materials: dict[str, PBRMaterialDef],
    output_path: str,
) -> dict[str, object]:
    """Write a spec-compliant glTF 2.0 binary (.glb) with embedded PBR PNG textures."""
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    bin_chunks: list[bytes] = []
    bin_offset = 0

    def append_bin(data: bytes) -> tuple[int, int]:
        nonlocal bin_offset
        pad = (4 - (len(data) % 4)) % 4
        padded = data + (b"\x00" * pad)
        off = bin_offset
        bin_chunks.append(padded)
        bin_offset += len(padded)
        return off, len(data)

    buffer_views: list[dict] = []
    accessors: list[dict] = []
    images: list[dict] = []
    textures: list[dict] = []
    gltf_materials: list[dict] = []
    mat_index_map: dict[str, int] = {}

    samplers = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]

    for mat_key, mdef in materials.items():
        # BaseColor JPEG/PNG
        bc_off, bc_len = append_bin(mdef.base_color_bytes)
        bc_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": bc_off, "byteLength": bc_len})
        bc_img = len(images)
        images.append({"bufferView": bc_bv, "mimeType": mdef.base_color_mime, "name": f"{mdef.name}_BaseColor"})
        bc_tex = len(textures)
        textures.append({"sampler": 0, "source": bc_img})

        # MetallicRoughness PNG
        mr_off, mr_len = append_bin(mdef.mr_bytes)
        mr_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": mr_off, "byteLength": mr_len})
        mr_img = len(images)
        images.append({"bufferView": mr_bv, "mimeType": "image/png", "name": f"{mdef.name}_MR"})
        mr_tex = len(textures)
        textures.append({"sampler": 0, "source": mr_img})

        mat_index_map[mat_key] = len(gltf_materials)
        gltf_materials.append(
            {
                "name": mdef.name,
                "doubleSided": mdef.double_sided,
                "pbrMetallicRoughness": {
                    "baseColorTexture": {"index": bc_tex},
                    "metallicRoughnessTexture": {"index": mr_tex},
                    "metallicFactor": mdef.metallic_factor,
                    "roughnessFactor": mdef.roughness_factor,
                },
            }
        )

    # Group parts by material into primitives of a single clean mesh
    grouped: dict[str, list[MeshPart]] = {}
    for p in parts:
        grouped.setdefault(p.material, []).append(p)

    primitives: list[dict] = []
    total_tris = 0
    g_min = np.array([math.inf, math.inf, math.inf], dtype=np.float64)
    g_max = np.array([-math.inf, -math.inf, -math.inf], dtype=np.float64)

    for mat_key, mat_parts in grouped.items():
        all_pos, all_nrm, all_uv, all_idx = [], [], [], []
        v_off = 0
        for p in mat_parts:
            pos, nrm, uv, idx = _compute_part_arrays(p)
            all_pos.append(pos)
            all_nrm.append(nrm)
            all_uv.append(uv)
            all_idx.append(idx + v_off)
            v_off += len(pos)

        pos_arr = np.concatenate(all_pos, axis=0).astype("<f4")
        nrm_arr = np.concatenate(all_nrm, axis=0).astype("<f4")
        uv_arr = np.concatenate(all_uv, axis=0).astype("<f4")
        idx_arr = np.concatenate(all_idx, axis=0)
        total_tris += len(idx_arr) // 3

        p_min = pos_arr.min(axis=0).astype(float)
        p_max = pos_arr.max(axis=0).astype(float)
        g_min = np.minimum(g_min, p_min)
        g_max = np.maximum(g_max, p_max)

        # Indices (uint16 if possible for compact size)
        if len(pos_arr) < 65535:
            idx_bytes = idx_arr.astype("<u2").tobytes()
            idx_comp = 5123  # UNSIGNED_SHORT
        else:
            idx_bytes = idx_arr.astype("<u4").tobytes()
            idx_comp = 5125  # UNSIGNED_INT

        pos_off, pos_len = append_bin(pos_arr.tobytes())
        pos_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": pos_off, "byteLength": pos_len, "target": 34962})
        pos_acc = len(accessors)
        accessors.append(
            {
                "bufferView": pos_bv,
                "componentType": 5126,
                "count": len(pos_arr),
                "type": "VEC3",
                "min": [round(float(x), 6) for x in p_min],
                "max": [round(float(x), 6) for x in p_max],
            }
        )

        nrm_off, nrm_len = append_bin(nrm_arr.tobytes())
        nrm_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": nrm_off, "byteLength": nrm_len, "target": 34962})
        nrm_acc = len(accessors)
        accessors.append({"bufferView": nrm_bv, "componentType": 5126, "count": len(nrm_arr), "type": "VEC3"})

        uv_off, uv_len = append_bin(uv_arr.tobytes())
        uv_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": uv_off, "byteLength": uv_len, "target": 34962})
        uv_acc = len(accessors)
        accessors.append({"bufferView": uv_bv, "componentType": 5126, "count": len(uv_arr), "type": "VEC2"})

        idx_off, idx_len = append_bin(idx_bytes)
        idx_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": idx_off, "byteLength": idx_len, "target": 34963})
        idx_acc = len(accessors)
        accessors.append({"bufferView": idx_bv, "componentType": idx_comp, "count": len(idx_arr), "type": "SCALAR"})

        primitives.append(
            {
                "attributes": {"POSITION": pos_acc, "NORMAL": nrm_acc, "TEXCOORD_0": uv_acc},
                "indices": idx_acc,
                "material": mat_index_map[mat_key],
            }
        )

    bin_blob = b"".join(bin_chunks)
    gltf = {
        "asset": {"version": "2.0", "generator": "vigilia-blender-equipment/build_melee_and_defense.py"},
        "scene": 0,
        "scenes": [{"name": asset_id, "nodes": [0]}],
        "nodes": [{"name": asset_id, "mesh": 0}],
        "meshes": [{"name": asset_id, "primitives": primitives}],
        "materials": gltf_materials,
        "textures": textures,
        "images": images,
        "samplers": samplers,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_blob)}],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_pad = (4 - (len(json_bytes) % 4)) % 4
    json_chunk = json_bytes + (b" " * json_pad)

    total_len = 12 + 8 + len(json_chunk) + 8 + len(bin_blob)
    header = struct.pack("<4sII", b"glTF", 2, total_len)
    c_json = struct.pack("<II", len(json_chunk), 0x4E4F534A) + json_chunk
    c_bin = struct.pack("<II", len(bin_blob), 0x004E4942) + bin_blob

    with open(output_path, "wb") as f:
        f.write(header)
        f.write(c_json)
        f.write(c_bin)

    dims = g_max - g_min
    return {
        "id": asset_id,
        "bytes": total_len,
        "tris": total_tris,
        "min": [round(float(v), 4) for v in g_min],
        "max": [round(float(v), 4) for v in g_max],
        "dim": [round(float(v), 4) for v in dims],
    }


def export_glb_blender(
    asset_id: str,
    parts: list[MeshPart],
    materials: dict[str, PBRMaterialDef],
    output_path: str,
) -> dict[str, object]:
    """Build mesh in Blender (bpy + tools/blender-kit/style_kit.py) and export GLB with packed PBR textures."""
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    reset_scene()

    tmp_dir = os.path.join(os.path.dirname(output_path), ".tmp_tex")
    os.makedirs(tmp_dir, exist_ok=True)

    bpy_mats: dict[str, object] = {}
    for mat_key, mdef in materials.items():
        mat = bpy.data.materials.new(name=mdef.name)
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")

        ext = "jpg" if mdef.base_color_mime == "image/jpeg" else "png"
        bc_path = os.path.join(tmp_dir, f"{asset_id}_{mdef.name}_bc.{ext}")
        mr_path = os.path.join(tmp_dir, f"{asset_id}_{mdef.name}_mr.png")
        with open(bc_path, "wb") as f:
            f.write(mdef.base_color_bytes)
        with open(mr_path, "wb") as f:
            f.write(mdef.mr_bytes)

        bc_img = bpy.data.images.load(bc_path)
        bc_img.pack()
        bc_node = nt.nodes.new("ShaderNodeTexImage")
        bc_node.image = bc_img
        nt.links.new(bc_node.outputs["Color"], bsdf.inputs["Base Color"])

        mr_img = bpy.data.images.load(mr_path)
        mr_img.colorspace_settings.name = "Non-Color"
        mr_img.pack()
        mr_node = nt.nodes.new("ShaderNodeTexImage")
        mr_node.image = mr_img
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(mr_node.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

        bpy_mats[mat_key] = mat

    created_objs = []
    for p in parts:
        mesh = bpy.data.meshes.new(f"{asset_id}_{p.name}")
        bm = bmesh.new()
        uv_layer = bm.loops.layers.uv.new("UVMap")
        # Convert glTF Y-up (x, y, z) -> Blender Z-up (x, -z, y)
        b_verts = [bm.verts.new((x, -z, y)) for (x, y, z) in p.positions]
        bm.verts.ensure_lookup_table()
        for a, b, c in p.triangles:
            try:
                f = bm.faces.new((b_verts[a], b_verts[b], b_verts[c]))
                for loop, vi in zip(f.loops, (a, b, c)):
                    loop[uv_layer].uv = p.uvs[vi]
            except ValueError:
                pass
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f"{asset_id}_{p.name}", mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.data.materials.append(bpy_mats[p.material])
        polish_mesh_normals(obj, auto_smooth_angle_deg=p.smooth_angle_deg)
        created_objs.append(obj)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in created_objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = created_objs[0]
    if len(created_objs) > 1:
        bpy.ops.object.join()
    asset = bpy.context.view_layer.objects.active
    asset.name = asset_id

    bpy.ops.export_scene.gltf(
        filepath=output_path,
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )

    for fn in os.listdir(tmp_dir):
        os.remove(os.path.join(tmp_dir, fn))
    os.rmdir(tmp_dir)

    return {"id": asset_id, "bytes": os.path.getsize(output_path), "mode": "blender"}


def main() -> None:
    targets = sys.argv[1:]
    if "--" in targets:
        targets = targets[targets.index("--") + 1 :]
    if not targets:
        targets = list(EQUIPMENT_BUILDERS.keys())

    mode = "blender" if HAS_BPY else "standalone-gltf"
    print(f"[build_melee_and_defense] Mode: {mode} | Output: {OUTPUT_DIR}")
    for asset_id in targets:
        if asset_id not in EQUIPMENT_BUILDERS:
            raise ValueError(f"Unknown equipment ID: {asset_id}")
        parts, mats = EQUIPMENT_BUILDERS[asset_id]()
        out_path = os.path.join(OUTPUT_DIR, f"{asset_id}.glb")
        if HAS_BPY:
            info = export_glb_blender(asset_id, parts, mats, out_path)
        else:
            info = export_glb_standalone(asset_id, parts, mats, out_path)
        kb = info["bytes"] / 1024.0
        print(f"  - {asset_id:20s} | {kb:6.1f} KB | {info}")


if __name__ == "__main__":
    main()
