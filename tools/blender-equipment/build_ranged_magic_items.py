#!/usr/bin/env python3
"""Independent 3D equipment generator for Task 02 (Ranged, Magic & Items — Black Plague).

Generates 16 independent, PBR-textured glTF 2.0 (.glb) equipment assets in
`previews/equipamentos/` faithful to the official cards in
`references/cards/clean/equipment/`:

  1. arco-curto.glb             (ranged/short-bow.webp)
  2. arco-longo.glb             (ranged/longbow.webp)
  3. besta.glb                  (ranged/crossbow.webp)
  4. besta-de-mao.glb           (ranged/hand-crossbow.webp — twin parallel bolts)
  5. besta-de-repeticao.glb     (ranged/repeating-crossbow.webp — angled magazine + lever)
  6. besta-orc.glb              (mixed/orcish-crossbow.webp — riveted steel + twin melee blades)
  7. pergaminho-feitico.glb     (spells/*.webp — red runes, crimson skull wax seal, ornate case)
  8. pergaminho-encantamento.glb(enchantments/*.webp — roller finials, purple cords & pendants)
  9. pergaminho.glb             (backward-compatible enchantment scroll)
 10. tocha.glb                  (items/torch.webp — Cabo node + separate emissive Chama node)
 11. bilis-de-dragao.glb        (items/dragon-bile.webp — fluted beige ceramic jar + hemp rope)
 12. flecha.glb                 (items/plenty-of-arrows.webp — origin at tail, tip +Y)
 13. virote.glb                 (items/plenty-of-bolts.webp — origin at tail, tip +Y)
 14. agua.glb                   (items/water.webp — stitched leather waterskin + rope strap)
 15. carne-seca.glb             (items/salted-meat.webp — folded cloth + cured meat strips)
 16. macas.glb                  (items/apples.webp — wicker basket + green/red apples)

Dual-mode execution:
  - Blender CLI: `blender --background --python tools/blender-equipment/build_ranged_magic_items.py`
    (imports `tools/blender-kit/style_kit.py` and exports via Blender's glTF exporter)
  - Standalone Python 3: `python3 tools/blender-equipment/build_ranged_magic_items.py`
    (runs the exact same procedural geometry & PBR texture pipeline and writes
    standards-compliant glTF 2.0 `.glb` files with embedded PNG textures)
"""

from __future__ import annotations

import json
import math
import os
import struct
import sys
import zlib
from dataclasses import dataclass, field
from typing import Callable, Sequence

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
KIT_DIR = os.path.join(REPO_ROOT, "tools", "blender-kit")
OUT_DIR = os.path.join(REPO_ROOT, "previews", "equipamentos")

try:
    import bpy  # type: ignore

    HAS_BPY = True
    if KIT_DIR not in sys.path:
        sys.path.insert(0, KIT_DIR)
    import style_kit  # type: ignore
except ImportError:
    HAS_BPY = False
    bpy = None
    style_kit = None


# ---------------------------------------------------------------------------
# Vector math helpers (glTF Y-up convention: +X right, +Y up/main, +Z front)
# ---------------------------------------------------------------------------

Vec3 = tuple[float, float, float]
Vec2 = tuple[float, float]


def v_add(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def v_sub(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def v_scale(a: Vec3, s: float) -> Vec3:
    return (a[0] * s, a[1] * s, a[2] * s)


def v_dot(a: Vec3, b: Vec3) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def v_cross(a: Vec3, b: Vec3) -> Vec3:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def v_len(a: Vec3) -> float:
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def v_norm(a: Vec3) -> Vec3:
    l = v_len(a)
    if l < 1e-9:
        return (0.0, 1.0, 0.0)
    return (a[0] / l, a[1] / l, a[2] / l)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def v_lerp(a: Vec3, b: Vec3, t: float) -> Vec3:
    return (lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t))


def catmull_rom(pts: Sequence[Vec3], samples: int) -> list[Vec3]:
    """Sample a smooth Catmull-Rom spline through control points."""
    if len(pts) < 2:
        return list(pts)
    ext = [pts[0]] + list(pts) + [pts[-1]]
    out: list[Vec3] = []
    segs = len(pts) - 1
    for i in range(samples):
        u = (i / max(1, samples - 1)) * segs
        idx = min(int(u), segs - 1)
        t = u - idx
        p0, p1, p2, p3 = ext[idx], ext[idx + 1], ext[idx + 2], ext[idx + 3]
        t2 = t * t
        t3 = t2 * t
        c = []
        for k in range(3):
            val = 0.5 * (
                (2.0 * p1[k])
                + (-p0[k] + p2[k]) * t
                + (2.0 * p0[k] - 5.0 * p1[k] + 4.0 * p2[k] - p3[k]) * t2
                + (-p0[k] + 3.0 * p1[k] - 3.0 * p2[k] + p3[k]) * t3
            )
            c.append(val)
        out.append((c[0], c[1], c[2]))
    return out


def rot_x(v: Vec3, rad: float) -> Vec3:
    c, s = math.cos(rad), math.sin(rad)
    return (v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c)


def rot_y(v: Vec3, rad: float) -> Vec3:
    c, s = math.cos(rad), math.sin(rad)
    return (v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c)


def rot_z(v: Vec3, rad: float) -> Vec3:
    c, s = math.cos(rad), math.sin(rad)
    return (v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2])


# ---------------------------------------------------------------------------
# Minimal PNG writer (pure stdlib zlib — zero external dependencies)
# ---------------------------------------------------------------------------


def encode_png_rgb(width: int, height: int, rgb_bytes: bytes) -> bytes:
    """Encode raw RGB888 bytes into a valid PNG image."""
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    stride = width * 3
    for y in range(height):
        raw.append(0)  # filter type 0 (None)
        raw.extend(rgb_bytes[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=6)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", idat)
        + chunk(b"IEND", b"")
    )


def hex_to_rgb255(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def hex_to_linear_rgb(hex_color: str) -> tuple[float, float, float]:
    def s2l(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = hex_to_rgb255(hex_color)
    return (s2l(r / 255.0), s2l(g / 255.0), s2l(b / 255.0))


def _hash2(x: int, y: int, seed: int = 0) -> float:
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def _value_noise(x: float, y: float, seed: int = 0) -> float:
    ix, iy = int(math.floor(x)), int(math.floor(y))
    fx, fy = x - ix, y - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    a = _hash2(ix, iy, seed)
    b = _hash2(ix + 1, iy, seed)
    c = _hash2(ix, iy + 1, seed)
    d = _hash2(ix + 1, iy + 1, seed)
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy)


def make_procedural_texture(
    base_hex: str,
    accent_hex: str | None = None,
    pattern: str = "wood",
    size: int = 128,
    seed: int = 7,
) -> bytes:
    """Generate a compact procedural PBR albedo PNG tailored to the material."""
    br, bg, bb = hex_to_rgb255(base_hex)
    ar, ag, ab = hex_to_rgb255(accent_hex) if accent_hex else (int(br * 0.7), int(bg * 0.7), int(bb * 0.7))
    buf = bytearray(size * size * 3)
    inv = 1.0 / size

    for py in range(size):
        v = py * inv
        for px in range(size):
            u = px * inv
            n1 = _value_noise(u * 10.0, v * 10.0, seed)
            n2 = _value_noise(u * 26.0, v * 26.0, seed + 13)
            grain = 0.65 * n1 + 0.35 * n2

            if pattern == "wood":
                streak = 0.5 + 0.5 * math.sin((u * 22.0 + n1 * 2.5) * math.pi)
                t = 0.55 * streak + 0.45 * grain
                r = lerp(ar, br, t)
                g = lerp(ag, bg, t)
                b = lerp(ab, bb, t)
            elif pattern == "metal":
                scratch = _value_noise(u * 34.0, v * 8.0, seed + 5)
                t = 0.5 * grain + 0.5 * scratch
                r = lerp(ar, br, t)
                g = lerp(ag, bg, t)
                b = lerp(ab, bb, t)
            elif pattern == "ceramic":
                flute = 0.5 + 0.5 * math.cos(u * 16.0 * 2.0 * math.pi)
                speckle = _value_noise(u * 40.0, v * 40.0, seed + 9)
                t = 0.45 * flute + 0.35 * grain + 0.20 * speckle
                r = lerp(ar, br, t)
                g = lerp(ag, bg, t)
                b = lerp(ab, bb, t)
            elif pattern == "rope":
                twist = 0.5 + 0.5 * math.sin((u * 14.0 + v * 14.0) * math.pi)
                t = 0.65 * twist + 0.35 * grain
                r = lerp(ar, br, t)
                g = lerp(ag, bg, t)
                b = lerp(ab, bb, t)
            elif pattern == "spell_parchment":
                # Aged parchment with dark-red arcane rune strokes
                edge_darken = 1.0 - 0.32 * max(abs(u - 0.5), abs(v - 0.5)) * 2.0
                stain = 0.72 + 0.28 * grain
                r = br * stain * edge_darken
                g = bg * stain * edge_darken
                b = bb * stain * edge_darken
                # Crisp crimson arcane glyph bands
                in_rune_zone = 0.18 < u < 0.82 and 0.16 < v < 0.78
                if in_rune_zone:
                    ru = (u - 0.18) / 0.64
                    rv = (v - 0.16) / 0.62
                    # Bold geometric rune strokes reminiscent of Black Plague spell cards
                    stroke = (
                        (abs(rv - 0.28) < 0.045 and 0.15 < ru < 0.75)
                        or (abs(ru - 0.35) < 0.04 and 0.12 < rv < 0.55)
                        or (abs(ru - 0.62) < 0.04 and 0.28 < rv < 0.80)
                        or (abs(rv - 0.62) < 0.045 and 0.20 < ru < 0.68)
                        or (abs((ru - 0.45) + (rv - 0.50) * 0.7) < 0.035 and 0.30 < rv < 0.75)
                    )
                    if stroke:
                        r, g, b = ar, ag, ab
            elif pattern == "enchant_parchment":
                edge_darken = 1.0 - 0.25 * max(abs(u - 0.5), abs(v - 0.5)) * 2.0
                stain = 0.76 + 0.24 * grain
                r = br * stain * edge_darken
                g = bg * stain * edge_darken
                b = bb * stain * edge_darken
                # Fine inked horizontal script lines
                if 0.14 < u < 0.86 and 0.14 < v < 0.84:
                    line_pos = (v * 14.0) % 1.0
                    word_gap = _value_noise(u * 28.0, math.floor(v * 14.0) * 3.1, seed + 21)
                    if line_pos < 0.28 and word_gap > 0.36:
                        r, g, b = ar, ag, ab
            elif pattern == "flame":
                # Bright white-yellow core transitioning to orange-red tips
                heat = max(0.0, min(1.0, 1.0 - v * 0.9 + (n1 - 0.5) * 0.25))
                if heat > 0.65:
                    t = (heat - 0.65) / 0.35
                    r = lerp(255, 255, t)
                    g = lerp(200, 248, t)
                    b = lerp(60, 210, t)
                else:
                    t = heat / 0.65
                    r = lerp(ar, br, t)
                    g = lerp(ag, bg, t)
                    b = lerp(ab, bb, t)
            elif pattern == "wicker":
                weave = 0.5 + 0.5 * math.sin(u * 28.0 * math.pi) * math.cos(v * 12.0 * math.pi)
                t = 0.6 * weave + 0.4 * grain
                r = lerp(ar, br, t)
                g = lerp(ag, bg, t)
                b = lerp(ab, bb, t)
            elif pattern == "apple":
                blush = max(0.0, min(1.0, (u * 0.7 + v * 0.5 + (n1 - 0.5) * 0.45)))
                r = lerp(br, ar, blush)
                g = lerp(bg, ag, blush)
                b = lerp(bb, ab, blush)
            else:  # leather / cloth / meat
                t = 0.35 + 0.65 * grain
                r = lerp(ar, br, t)
                g = lerp(ag, bg, t)
                b = lerp(ab, bb, t)

            idx = (py * size + px) * 3
            buf[idx] = max(0, min(255, int(r)))
            buf[idx + 1] = max(0, min(255, int(g)))
            buf[idx + 2] = max(0, min(255, int(b)))

    return encode_png_rgb(size, size, bytes(buf))


# ---------------------------------------------------------------------------
# Procedural Mesh & Material Data Structures
# ---------------------------------------------------------------------------


@dataclass
class MaterialSpec:
    name: str
    base_hex: str
    accent_hex: str | None = None
    pattern: str = "leather"
    roughness: float = 0.78
    metallic: float = 0.0
    emissive_hex: str | None = None
    emissive_strength: float = 0.0
    double_sided: bool = False
    tex_size: int = 128
    seed: int = 7


@dataclass
class PrimitiveMesh:
    material: str
    positions: list[Vec3] = field(default_factory=list)
    normals: list[Vec3] = field(default_factory=list)
    uvs: list[Vec2] = field(default_factory=list)
    indices: list[int] = field(default_factory=list)

    def add_mesh(
        self,
        verts: Sequence[Vec3],
        tris: Sequence[tuple[int, int, int]],
        uvs: Sequence[Vec2] | None = None,
        smooth: bool = True,
    ) -> None:
        if smooth:
            base = len(self.positions)
            n_acc = [[0.0, 0.0, 0.0] for _ in verts]
            for i0, i1, i2 in tris:
                e1 = v_sub(verts[i1], verts[i0])
                e2 = v_sub(verts[i2], verts[i0])
                fn = v_cross(e1, e2)
                for idx in (i0, i1, i2):
                    n_acc[idx][0] += fn[0]
                    n_acc[idx][1] += fn[1]
                    n_acc[idx][2] += fn[2]
            for i, v in enumerate(verts):
                self.positions.append(v)
                self.normals.append(v_norm((n_acc[i][0], n_acc[i][1], n_acc[i][2])))
                if uvs is not None:
                    self.uvs.append(uvs[i])
                else:
                    self.uvs.append(((v[0] + v[2]) * 2.5 % 1.0, (v[1] * 2.5) % 1.0))
            for i0, i1, i2 in tris:
                self.indices.extend((base + i0, base + i1, base + i2))
        else:
            for i0, i1, i2 in tris:
                v0, v1, v2 = verts[i0], verts[i1], verts[i2]
                fn = v_norm(v_cross(v_sub(v1, v0), v_sub(v2, v0)))
                base = len(self.positions)
                for local_idx, v in ((i0, v0), (i1, v1), (i2, v2)):
                    self.positions.append(v)
                    self.normals.append(fn)
                    if uvs is not None:
                        self.uvs.append(uvs[local_idx])
                    else:
                        self.uvs.append(((v[0] + v[2]) * 2.5 % 1.0, (v[1] * 2.5) % 1.0))
                self.indices.extend((base, base + 1, base + 2))


class MeshPart:
    """One glTF node containing one or more material-grouped primitives."""

    def __init__(self, name: str) -> None:
        self.name = name
        self.primitives: dict[str, PrimitiveMesh] = {}

    def prim(self, material: str) -> PrimitiveMesh:
        if material not in self.primitives:
            self.primitives[material] = PrimitiveMesh(material=material)
        return self.primitives[material]

    # --- Reusable 3D geometry primitives ---

    def add_box(
        self,
        mat: str,
        center: Vec3,
        size: Vec3,
        rot_xyz: Vec3 = (0.0, 0.0, 0.0),
    ) -> None:
        hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
        raw = [
            (-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz),
            (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz),
        ]
        verts = []
        for p in raw:
            p = rot_x(p, rot_xyz[0])
            p = rot_y(p, rot_xyz[1])
            p = rot_z(p, rot_xyz[2])
            verts.append(v_add(p, center))
        tris = [
            (0, 2, 1), (0, 3, 2),  # -Z
            (4, 5, 6), (4, 6, 7),  # +Z
            (0, 1, 5), (0, 5, 4),  # -Y
            (2, 3, 7), (2, 7, 6),  # +Y
            (0, 4, 7), (0, 7, 3),  # -X
            (1, 2, 6), (1, 6, 5),  # +X
        ]
        uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)] * 2
        self.prim(mat).add_mesh(verts, tris, uvs=uvs, smooth=False)

    def add_tapered_box(
        self,
        mat: str,
        y0: float,
        y1: float,
        w0: float,
        h0: float,
        w1: float,
        h1: float,
        z0_off: float = 0.0,
        z1_off: float = 0.0,
        x0_off: float = 0.0,
        x1_off: float = 0.0,
    ) -> None:
        """Trapezoidal prism extruded along Y from y0 to y1."""
        verts = [
            (x0_off - w0 * 0.5, y0, z0_off - h0 * 0.5),
            (x0_off + w0 * 0.5, y0, z0_off - h0 * 0.5),
            (x0_off + w0 * 0.5, y0, z0_off + h0 * 0.5),
            (x0_off - w0 * 0.5, y0, z0_off + h0 * 0.5),
            (x1_off - w1 * 0.5, y1, z1_off - h1 * 0.5),
            (x1_off + w1 * 0.5, y1, z1_off - h1 * 0.5),
            (x1_off + w1 * 0.5, y1, z1_off + h1 * 0.5),
            (x1_off - w1 * 0.5, y1, z1_off + h1 * 0.5),
        ]
        tris = [
            (0, 1, 2), (0, 2, 3),  # y0 cap
            (4, 6, 5), (4, 7, 6),  # y1 cap
            (0, 4, 5), (0, 5, 1),  # -Z
            (1, 5, 6), (1, 6, 2),  # +X
            (2, 6, 7), (2, 7, 3),  # +Z
            (3, 7, 4), (3, 4, 0),  # -X
        ]
        uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 0.5), (0.0, 0.5),
               (0.0, 1.0), (1.0, 1.0), (1.0, 0.5), (0.0, 0.5)]
        self.prim(mat).add_mesh(verts, tris, uvs=uvs, smooth=False)

    def add_cylinder_between(
        self,
        mat: str,
        p0: Vec3,
        p1: Vec3,
        r0: float,
        r1: float | None = None,
        sides: int = 12,
        cap: bool = True,
    ) -> None:
        if r1 is None:
            r1 = r0
        axis = v_sub(p1, p0)
        length = v_len(axis)
        if length < 1e-6:
            return
        t = v_norm(axis)
        up = (0.0, 0.0, 1.0) if abs(t[2]) < 0.9 else (1.0, 0.0, 0.0)
        u_dir = v_norm(v_cross(up, t))
        v_dir = v_cross(t, u_dir)

        verts: list[Vec3] = []
        uvs: list[Vec2] = []
        tris: list[tuple[int, int, int]] = []
        for s in range(sides + 1):
            ang = (s / sides) * 2.0 * math.pi
            ca, sa = math.cos(ang), math.sin(ang)
            radial = v_add(v_scale(u_dir, ca), v_scale(v_dir, sa))
            verts.append(v_add(p0, v_scale(radial, r0)))
            uvs.append((s / sides, 0.0))
            verts.append(v_add(p1, v_scale(radial, r1)))
            uvs.append((s / sides, 1.0))

        for s in range(sides):
            i0 = s * 2
            i1 = i0 + 1
            i2 = i0 + 2
            i3 = i0 + 3
            tris.append((i0, i2, i3))
            tris.append((i0, i3, i1))

        if cap:
            c0 = len(verts)
            verts.append(p0)
            uvs.append((0.5, 0.5))
            c1 = len(verts)
            verts.append(p1)
            uvs.append((0.5, 0.5))
            for s in range(sides):
                tris.append((c0, (s + 1) * 2, s * 2))
                tris.append((c1, s * 2 + 1, (s + 1) * 2 + 1))

        self.prim(mat).add_mesh(verts, tris, uvs=uvs, smooth=True)

    def add_tube(
        self,
        mat: str,
        path: Sequence[Vec3],
        radii: Sequence[float] | Callable[[float], float],
        sides: int = 10,
        aspect_z: float = 1.0,
        cap_ends: bool = True,
    ) -> None:
        """Sweep a circular/elliptical tube along a 3D polyline."""
        n_pts = len(path)
        if n_pts < 2:
            return
        verts: list[Vec3] = []
        uvs: list[Vec2] = []
        tris: list[tuple[int, int, int]] = []

        prev_n: Vec3 | None = None
        for i, p in enumerate(path):
            frac = i / max(1, n_pts - 1)
            r = radii(frac) if callable(radii) else radii[i]
            if i == 0:
                tang = v_norm(v_sub(path[1], path[0]))
            elif i == n_pts - 1:
                tang = v_norm(v_sub(path[-1], path[-2]))
            else:
                tang = v_norm(v_sub(path[i + 1], path[i - 1]))

            if prev_n is None:
                ref = (0.0, 0.0, 1.0) if abs(tang[2]) < 0.85 else (1.0, 0.0, 0.0)
                n_vec = v_norm(v_cross(ref, tang))
            else:
                # Parallel transport frame to prevent twisting
                proj = v_sub(prev_n, v_scale(tang, v_dot(prev_n, tang)))
                n_vec = v_norm(proj) if v_len(proj) > 1e-6 else prev_n
            b_vec = v_norm(v_cross(tang, n_vec))
            prev_n = n_vec

            for s in range(sides + 1):
                ang = (s / sides) * 2.0 * math.pi
                ca, sa = math.cos(ang), math.sin(ang) * aspect_z
                offset = v_add(v_scale(n_vec, ca * r), v_scale(b_vec, sa * r))
                verts.append(v_add(p, offset))
                uvs.append((s / sides, frac))

        ring = sides + 1
        for i in range(n_pts - 1):
            for s in range(sides):
                a = i * ring + s
                b = (i + 1) * ring + s
                c = b + 1
                d = a + 1
                tris.append((a, b, c))
                tris.append((a, c, d))

        if cap_ends:
            c0 = len(verts)
            verts.append(path[0])
            uvs.append((0.5, 0.0))
            c1 = len(verts)
            verts.append(path[-1])
            uvs.append((0.5, 1.0))
            last_ring = (n_pts - 1) * ring
            for s in range(sides):
                tris.append((c0, s + 1, s))
                tris.append((c1, last_ring + s, last_ring + s + 1))

        self.prim(mat).add_mesh(verts, tris, uvs=uvs, smooth=True)

    def add_lathe(
        self,
        mat: str,
        profile_ry: Sequence[tuple[float, float]],
        sides: int = 20,
        offset: Vec3 = (0.0, 0.0, 0.0),
        flute_count: int = 0,
        flute_depth: float = 0.0,
        scale_xz: tuple[float, float] = (1.0, 1.0),
        cap_bottom: bool = True,
        cap_top: bool = True,
    ) -> None:
        """Revolve a (radius, y) profile around the Y axis, with optional ceramic fluting."""
        verts: list[Vec3] = []
        uvs: list[Vec2] = []
        tris: list[tuple[int, int, int]] = []
        n_prof = len(profile_ry)
        for i, (rad, y) in enumerate(profile_ry):
            v_coord = i / max(1, n_prof - 1)
            for s in range(sides + 1):
                ang = (s / sides) * 2.0 * math.pi
                r_mod = rad
                if flute_count > 0 and flute_depth > 0.0 and rad > 0.015:
                    # Smooth vertical ceramic ribs
                    flute = math.cos(ang * flute_count)
                    r_mod = rad * (1.0 + flute_depth * flute)
                x = math.cos(ang) * r_mod * scale_xz[0] + offset[0]
                z = math.sin(ang) * r_mod * scale_xz[1] + offset[2]
                verts.append((x, y + offset[1], z))
                uvs.append((s / sides, v_coord))

        ring = sides + 1
        for i in range(n_prof - 1):
            for s in range(sides):
                a = i * ring + s
                b = (i + 1) * ring + s
                c = b + 1
                d = a + 1
                tris.append((a, d, c))
                tris.append((a, c, b))

        if cap_bottom and profile_ry[0][0] > 1e-4:
            cb = len(verts)
            verts.append((offset[0], profile_ry[0][1] + offset[1], offset[2]))
            uvs.append((0.5, 0.0))
            for s in range(sides):
                tris.append((cb, s, s + 1))

        if cap_top and profile_ry[-1][0] > 1e-4:
            ct = len(verts)
            verts.append((offset[0], profile_ry[-1][1] + offset[1], offset[2]))
            uvs.append((0.5, 1.0))
            top_ring = (n_prof - 1) * ring
            for s in range(sides):
                tris.append((ct, top_ring + s + 1, top_ring + s))

        self.prim(mat).add_mesh(verts, tris, uvs=uvs, smooth=True)

    def add_sphere(
        self,
        mat: str,
        center: Vec3,
        rx: float,
        ry: float | None = None,
        rz: float | None = None,
        rings: int = 10,
        segs: int = 14,
    ) -> None:
        if ry is None:
            ry = rx
        if rz is None:
            rz = rx
        verts: list[Vec3] = []
        uvs: list[Vec2] = []
        tris: list[tuple[int, int, int]] = []
        for r_i in range(rings + 1):
            phi = (r_i / rings) * math.pi
            sp, cp = math.sin(phi), math.cos(phi)
            for s_i in range(segs + 1):
                theta = (s_i / segs) * 2.0 * math.pi
                st, ct = math.sin(theta), math.cos(theta)
                verts.append((
                    center[0] + rx * sp * ct,
                    center[1] + ry * cp,
                    center[2] + rz * sp * st,
                ))
                uvs.append((s_i / segs, r_i / rings))
        stride = segs + 1
        for r_i in range(rings):
            for s_i in range(segs):
                a = r_i * stride + s_i
                b = (r_i + 1) * stride + s_i
                tris.append((a, b, b + 1))
                tris.append((a, b + 1, a + 1))
        self.prim(mat).add_mesh(verts, tris, uvs=uvs, smooth=True)

    def add_sheet_grid(
        self,
        mat: str,
        grid: list[list[Vec3]],
        thickness: float = 0.0025,
    ) -> None:
        """Create a double-sided slightly thickened curved sheet (for parchment/cloth)."""
        rows = len(grid)
        cols = len(grid[0])
        verts: list[Vec3] = []
        uvs: list[Vec2] = []
        tris: list[tuple[int, int, int]] = []

        # Front face
        for r in range(rows):
            for c in range(cols):
                verts.append(grid[r][c])
                uvs.append((c / max(1, cols - 1), r / max(1, rows - 1)))

        # Back face offset along -Z (or local thickness)
        back_off = len(verts)
        for r in range(rows):
            for c in range(cols):
                p = grid[r][c]
                verts.append((p[0], p[1], p[2] - thickness))
                uvs.append((c / max(1, cols - 1), r / max(1, rows - 1)))

        for r in range(rows - 1):
            for c in range(cols - 1):
                a = r * cols + c
                b = a + 1
                d = (r + 1) * cols + c
                e = d + 1
                tris.append((a, b, e))
                tris.append((a, e, d))
                # Back
                ba, bb, bd, be = a + back_off, b + back_off, d + back_off, e + back_off
                tris.append((ba, be, bb))
                tris.append((ba, bd, be))

        self.prim(mat).add_mesh(verts, tris, uvs=uvs, smooth=True)

    def add_flat_blade(
        self,
        mat: str,
        outline_xy: Sequence[tuple[float, float]],
        z_center: float,
        thickness: float,
        x_offset: float = 0.0,
    ) -> None:
        """Extrude a convex/star polygon in XY with beveled ridge along Z (for melee blades)."""
        n = len(outline_xy)
        cx = sum(p[0] for p in outline_xy) / n + x_offset
        cy = sum(p[1] for p in outline_xy) / n
        verts: list[Vec3] = []
        uvs: list[Vec2] = []
        # Ridge centers front & back
        verts.append((cx, cy, z_center + thickness * 0.5))
        uvs.append((0.5, 0.5))
        verts.append((cx, cy, z_center - thickness * 0.5))
        uvs.append((0.5, 0.5))
        min_x = min(p[0] for p in outline_xy)
        max_x = max(p[0] for p in outline_xy)
        min_y = min(p[1] for p in outline_xy)
        max_y = max(p[1] for p in outline_xy)
        dx = max(1e-5, max_x - min_x)
        dy = max(1e-5, max_y - min_y)
        for px, py in outline_xy:
            verts.append((px + x_offset, py, z_center))
            uvs.append(((px - min_x) / dx, (py - min_y) / dy))
        tris: list[tuple[int, int, int]] = []
        for i in range(n):
            a = 2 + i
            b = 2 + ((i + 1) % n)
            tris.append((0, a, b))
            tris.append((1, b, a))
        self.prim(mat).add_mesh(verts, tris, uvs=uvs, smooth=False)


# ---------------------------------------------------------------------------
# Shared Equipment Materials (aligned with tools/blender-kit palette + cards)
# ---------------------------------------------------------------------------

MATERIALS: dict[str, MaterialSpec] = {
    "wood_dark": MaterialSpec("Mat_WoodDark", "#4a3728", "#2a1e14", "wood", roughness=0.82, seed=11),
    "wood_warm": MaterialSpec("Mat_WoodWarm", "#8c5b32", "#4e2f16", "wood", roughness=0.78, seed=17),
    "wood_longbow": MaterialSpec("Mat_WoodLongbow", "#a67542", "#623f1c", "wood", roughness=0.74, seed=23),
    "wood_charred": MaterialSpec("Mat_WoodCharred", "#2c2119", "#140f0c", "wood", roughness=0.92, seed=29),
    "leather_grip": MaterialSpec("Mat_LeatherGrip", "#5d6157", "#363832", "leather", roughness=0.84, seed=31),
    "leather_brown": MaterialSpec("Mat_LeatherBrown", "#7d4f2c", "#472a15", "leather", roughness=0.82, seed=37),
    "cord_light": MaterialSpec("Mat_CordLight", "#d8c497", "#9a8254", "rope", roughness=0.88, seed=41),
    "rope_hemp": MaterialSpec("Mat_RopeHemp", "#c9a66b", "#7d6033", "rope", roughness=0.90, seed=43),
    "steel_forged": MaterialSpec("Mat_SteelForged", "#8a98a4", "#3d4650", "metal", roughness=0.38, metallic=0.86, seed=47),
    "steel_dark": MaterialSpec("Mat_SteelDark", "#545d66", "#25292e", "metal", roughness=0.46, metallic=0.84, seed=53),
    "steel_orc": MaterialSpec("Mat_SteelOrc", "#6e7375", "#4c3526", "metal", roughness=0.56, metallic=0.78, seed=59),
    "bronze_ornate": MaterialSpec("Mat_BronzeOrnate", "#8b7444", "#3b2e19", "metal", roughness=0.42, metallic=0.82, seed=61),
    "horn_tip": MaterialSpec("Mat_HornTip", "#b69c72", "#695538", "wood", roughness=0.58, seed=67),
    "bolt_red": MaterialSpec("Mat_BoltRed", "#8c3228", "#4d1712", "wood", roughness=0.72, seed=71),
    "feather_cream": MaterialSpec("Mat_FeatherCream", "#e8d9b8", "#b39f79", "cloth", roughness=0.85, double_sided=True, seed=73),
    "parchment_spell": MaterialSpec("Mat_ParchmentSpell", "#dec48c", "#7a1414", "spell_parchment", roughness=0.86, tex_size=256, seed=79),
    "parchment_enchant": MaterialSpec("Mat_ParchmentEnchant", "#e2cca0", "#3a2d20", "enchant_parchment", roughness=0.86, tex_size=256, seed=83),
    "wax_crimson": MaterialSpec("Mat_WaxCrimson", "#b82420", "#630d0b", "leather", roughness=0.36, seed=89),
    "ribbon_tattered": MaterialSpec("Mat_RibbonTattered", "#8c8f4c", "#4b4e24", "cloth", roughness=0.88, double_sided=True, seed=97),
    "tassel_purple": MaterialSpec("Mat_TasselPurple", "#5c347a", "#2f1545", "cloth", roughness=0.78, seed=101),
    "cloth_pale": MaterialSpec("Mat_ClothPale", "#ded0b4", "#a39172", "cloth", roughness=0.90, seed=103),
    "ceramic_beige": MaterialSpec("Mat_CeramicBeige", "#c5b99e", "#766a54", "ceramic", roughness=0.76, tex_size=256, seed=107),
    "flame_emissive": MaterialSpec(
        "Mat_FlameEmissive", "#ff9e2c", "#d9320a", "flame",
        roughness=0.25, emissive_hex="#ff7a1a", emissive_strength=2.8, seed=109,
    ),
    "meat_cured": MaterialSpec("Mat_MeatCured", "#7c2e22", "#3e130d", "leather", roughness=0.68, seed=113),
    "wicker": MaterialSpec("Mat_Wicker", "#9c6736", "#593416", "wicker", roughness=0.88, seed=127),
    "apple_skin": MaterialSpec("Mat_AppleSkin", "#8fa63c", "#b83528", "apple", roughness=0.42, seed=131),
}


# ---------------------------------------------------------------------------
# 16 Equipment Builders (100% Independent Models Faithful to Official Cards)
# ---------------------------------------------------------------------------


def build_arco_curto() -> list[MeshPart]:
    """short-bow.webp: Compact recurve bow (~1.02m along ±Y, string at -X, origin at grip)."""
    part = MeshPart("Arco_curto")
    # S-curve recurve profile: grip at (0,0,0), limbs sweep back toward -X, recurve tips flick +X
    ctrl: list[Vec3] = [
        (-0.145, -0.515, 0.0),   # bottom recurve tip
        (-0.165, -0.455, 0.0),   # bottom nock bend
        (-0.115, -0.340, 0.0),   # bottom belly
        (-0.045, -0.180, 0.0),   # lower fade
        (0.004, -0.070, 0.0),    # lower grip
        (0.010, 0.000, 0.0),     # grip center (origin)
        (0.004, 0.070, 0.0),     # upper grip
        (-0.045, 0.180, 0.0),    # upper fade
        (-0.115, 0.340, 0.0),    # upper belly
        (-0.165, 0.455, 0.0),    # top nock bend
        (-0.145, 0.515, 0.0),    # top recurve tip
    ]
    pts = catmull_rom(ctrl, 36)
    part.add_tube(
        "wood_dark",
        pts,
        lambda t: 0.0165 - 0.0075 * abs(2.0 * t - 1.0) ** 1.3,
        sides=10,
        aspect_z=0.72,
    )
    # Stitched olive-grey leather grip around origin
    grip_pts = catmull_rom([(0.004, -0.072, 0.0), (0.011, 0.0, 0.0), (0.004, 0.072, 0.0)], 10)
    part.add_tube("leather_grip", grip_pts, lambda t: 0.0195 + 0.002 * math.sin(t * math.pi), sides=10, aspect_z=0.82)
    # Stitched tan lacing studs along front (+X) of grip
    for i in range(6):
        yy = lerp(-0.052, 0.052, i / 5.0)
        part.add_box("cord_light", (0.029, yy, 0.0), (0.006, 0.007, 0.018))

    # Cream cord bindings near both recurve tips (signature of short-bow.webp)
    for sign in (-1.0, 1.0):
        bind_pts = [
            (-0.140, sign * 0.395, 0.0),
            (-0.155, sign * 0.430, 0.0),
            (-0.162, sign * 0.455, 0.0),
        ]
        part.add_tube("cord_light", bind_pts, lambda _: 0.0125, sides=10, aspect_z=0.8)

    # Taut hemp bowstring on -X
    part.add_cylinder_between("cord_light", (-0.158, -0.462, 0.0), (-0.158, 0.462, 0.0), 0.0032, 0.0032, sides=8)
    return [part]


def build_arco_longo() -> list[MeshPart]:
    """longbow.webp: Tall traditional longbow (~1.46m along ±Y, string at -X, origin at grip)."""
    part = MeshPart("Arco_longo")
    ctrl: list[Vec3] = [
        (-0.225, -0.730, 0.0),
        (-0.170, -0.580, 0.0),
        (-0.088, -0.370, 0.0),
        (-0.022, -0.170, 0.0),
        (0.005, 0.000, 0.0),
        (-0.022, 0.170, 0.0),
        (-0.088, 0.370, 0.0),
        (-0.170, 0.580, 0.0),
        (-0.225, 0.730, 0.0),
    ]
    pts = catmull_rom(ctrl, 40)
    part.add_tube(
        "wood_longbow",
        pts,
        lambda t: 0.0175 - 0.0095 * abs(2.0 * t - 1.0) ** 1.4,
        sides=10,
        aspect_z=0.82,
    )
    # Stitched leather grip
    grip_pts = catmull_rom([(-0.002, -0.082, 0.0), (0.006, 0.0, 0.0), (-0.002, 0.082, 0.0)], 10)
    part.add_tube("leather_grip", grip_pts, lambda t: 0.021 + 0.002 * math.sin(t * math.pi), sides=10, aspect_z=0.85)
    for i in range(7):
        yy = lerp(-0.062, 0.062, i / 6.0)
        part.add_box("cord_light", (0.026, yy, 0.0), (0.005, 0.006, 0.019))

    # Carved bone/horn tip nocks
    for sign in (-1.0, 1.0):
        part.add_cylinder_between(
            "horn_tip",
            (-0.214, sign * 0.700, 0.0),
            (-0.238, sign * 0.745, 0.0),
            0.011,
            0.004,
            sides=8,
        )

    # Taut hemp bowstring on -X
    part.add_cylinder_between("cord_light", (-0.218, -0.715, 0.0), (-0.218, 0.715, 0.0), 0.0032, 0.0032, sides=8)
    return [part]


def _add_bolt_geometry(
    part: MeshPart,
    x_off: float,
    y_tail: float,
    y_tip: float,
    z_off: float,
    shaft_mat: str = "bolt_red",
    radius: float = 0.006,
    head_len: float = 0.055,
) -> None:
    """Helper to add a detailed bolt/arrow along +Y."""
    part.add_cylinder_between(shaft_mat, (x_off, y_tail, z_off), (x_off, y_tip - head_len, z_off), radius, radius, sides=8)
    # Whipping wraps near fletching
    part.add_cylinder_between("cord_light", (x_off, y_tail + 0.01, z_off), (x_off, y_tail + 0.025, z_off), radius * 1.25, radius * 1.25, sides=8)
    # 3-vane cream fletching
    fletch_len = min(0.11, (y_tip - y_tail) * 0.28)
    for k in range(3):
        ang = k * (2.0 * math.pi / 3.0) + 0.35
        dx = math.cos(ang) * (radius * 3.4)
        dz = math.sin(ang) * (radius * 3.4)
        p0 = (x_off, y_tail + 0.018, z_off)
        p1 = (x_off + dx, y_tail + 0.028, z_off + dz)
        p2 = (x_off + dx * 0.85, y_tail + 0.018 + fletch_len, z_off + dz * 0.85)
        p3 = (x_off, y_tail + 0.018 + fletch_len, z_off)
        part.prim("feather_cream").add_mesh([p0, p1, p2, p3], [(0, 1, 2), (0, 2, 3), (0, 2, 1), (0, 3, 2)], smooth=False)
    # Forged steel broadhead/bodkin tip
    part.add_cylinder_between("steel_forged", (x_off, y_tip - head_len, z_off), (x_off, y_tip - head_len * 0.65, z_off), radius * 1.85, radius * 1.4, sides=4)
    part.add_cylinder_between("steel_forged", (x_off, y_tip - head_len * 0.65, z_off), (x_off, y_tip, z_off), radius * 1.4, 0.001, sides=4)


def build_besta() -> list[MeshPart]:
    """crossbow.webp: Classic crossbow (origin at rear grip, firing +Y, steel prod & stirrup)."""
    part = MeshPart("Besta")
    # Tapered brown wooden stock (rear grip at y=0, extends -0.22 to +0.46)
    part.add_tapered_box("wood_warm", -0.22, 0.04, 0.032, 0.036, 0.056, 0.058, z0_off=-0.008, z1_off=0.0)
    part.add_tapered_box("wood_warm", 0.04, 0.45, 0.056, 0.058, 0.068, 0.062, z0_off=0.0, z1_off=0.002)
    # Front steel cheek brackets & nut housing
    part.add_box("steel_forged", (0.0, 0.39, 0.002), (0.086, 0.11, 0.046))
    part.add_box("steel_forged", (0.0, 0.12, 0.032), (0.030, 0.040, 0.022))  # string nut
    # Curved steel prod along ±X
    prod_ctrl: list[Vec3] = [
        (-0.395, 0.255, 0.006),
        (-0.270, 0.360, 0.006),
        (-0.110, 0.415, 0.006),
        (0.000, 0.425, 0.006),
        (0.110, 0.415, 0.006),
        (0.270, 0.360, 0.006),
        (0.395, 0.255, 0.006),
    ]
    part.add_tube("steel_forged", catmull_rom(prod_ctrl, 28), lambda t: 0.017 - 0.007 * abs(2.0 * t - 1.0), sides=8, aspect_z=0.55)
    # Cord lashings binding prod to front block
    for sx in (-1.0, 1.0):
        part.add_cylinder_between("cord_light", (sx * 0.045, 0.41, 0.006), (sx * 0.095, 0.405, 0.006), 0.021, 0.019, sides=10)
    # Front steel stirrup loop (+Y beyond nose)
    stirrup_pts = catmull_rom([
        (-0.032, 0.45, 0.0), (-0.068, 0.51, -0.006), (-0.045, 0.575, -0.008),
        (0.045, 0.575, -0.008), (0.068, 0.51, -0.006), (0.032, 0.45, 0.0),
    ], 18)
    part.add_tube("steel_forged", stirrup_pts, lambda _: 0.0085, sides=8)
    # Bottom steel trigger lever (tickler)
    part.add_cylinder_between("steel_forged", (0.0, 0.08, -0.032), (0.0, -0.14, -0.082), 0.008, 0.006, sides=8)
    # Drawn bowstring across nut
    part.add_cylinder_between("cord_light", (-0.390, 0.258, 0.028), (0.0, 0.135, 0.034), 0.0038, 0.0038, sides=8)
    part.add_cylinder_between("cord_light", (0.390, 0.258, 0.028), (0.0, 0.135, 0.034), 0.0038, 0.0038, sides=8)
    # Single loaded bolt
    _add_bolt_geometry(part, 0.0, 0.135, 0.495, 0.038, shaft_mat="bolt_red", radius=0.006, head_len=0.052)
    return [part]


def build_besta_de_mao() -> list[MeshPart]:
    """hand-crossbow.webp: Compact one-handed crossbow with TWO parallel bolts & bottom trigger."""
    part = MeshPart("Besta_de_mao")
    # Compact pistol-like wooden stock
    part.add_tapered_box("wood_dark", -0.145, 0.03, 0.026, 0.032, 0.058, 0.048, z0_off=-0.012, z1_off=0.0)
    part.add_tapered_box("wood_dark", 0.03, 0.305, 0.058, 0.048, 0.072, 0.052, z0_off=0.0, z1_off=0.0)
    # Riveted steel front housing & twin-barrel upper guide rails
    part.add_box("steel_forged", (0.0, 0.275, 0.004), (0.084, 0.082, 0.058))
    part.add_box("steel_forged", (0.0, 0.155, 0.028), (0.074, 0.220, 0.012))  # wide double-track deck
    # Twin front bolt guide arches (signature of hand-crossbow.webp)
    for sx in (-0.019, 0.019):
        part.add_box("steel_forged", (sx, 0.295, 0.042), (0.026, 0.020, 0.022))
        part.add_box("steel_forged", (sx, 0.055, 0.038), (0.020, 0.026, 0.020))  # twin rear nuts
    # Compact curved wooden prod
    prod_ctrl: list[Vec3] = [
        (-0.255, 0.165, 0.004),
        (-0.175, 0.240, 0.004),
        (-0.075, 0.275, 0.004),
        (0.000, 0.282, 0.004),
        (0.075, 0.275, 0.004),
        (0.175, 0.240, 0.004),
        (0.255, 0.165, 0.004),
    ]
    part.add_tube("wood_warm", catmull_rom(prod_ctrl, 24), lambda t: 0.014 - 0.005 * abs(2.0 * t - 1.0), sides=8, aspect_z=0.65)
    # Tan cord wraps at prod tips
    for sx in (-1.0, 1.0):
        part.add_cylinder_between("cord_light", (sx * 0.228, 0.188, 0.004), (sx * 0.255, 0.165, 0.004), 0.011, 0.010, sides=8)
    # Bottom metallic trigger lever with rounded pommel
    part.add_cylinder_between("steel_forged", (0.0, 0.04, -0.026), (0.0, -0.115, -0.056), 0.007, 0.006, sides=8)
    part.add_sphere("steel_forged", (0.0, -0.120, -0.058), 0.011, 0.011, 0.011, rings=6, segs=10)
    # Drawn bowstring across twin nuts
    part.add_cylinder_between("cord_light", (-0.252, 0.168, 0.036), (-0.019, 0.058, 0.038), 0.0032, 0.0032, sides=8)
    part.add_cylinder_between("cord_light", (-0.019, 0.058, 0.038), (0.019, 0.058, 0.038), 0.0032, 0.0032, sides=8)
    part.add_cylinder_between("cord_light", (0.019, 0.058, 0.038), (0.252, 0.168, 0.036), 0.0032, 0.0032, sides=8)
    # TWO PARALLEL BOLTS (100% faithful to hand-crossbow.webp!)
    _add_bolt_geometry(part, -0.019, 0.058, 0.365, 0.041, shaft_mat="steel_dark", radius=0.0052, head_len=0.048)
    _add_bolt_geometry(part, 0.019, 0.058, 0.365, 0.041, shaft_mat="steel_dark", radius=0.0052, head_len=0.048)
    return [part]


def build_besta_de_repeticao() -> list[MeshPart]:
    """repeating-crossbow.webp: Dark wood body, angled upper magazine & metallic cocking lever."""
    part = MeshPart("Besta_de_repeticao")
    # Dark wood main body
    part.add_tapered_box("wood_dark", -0.24, 0.02, 0.034, 0.038, 0.064, 0.058, z0_off=-0.004, z1_off=0.0)
    part.add_tapered_box("wood_dark", 0.02, 0.50, 0.064, 0.058, 0.082, 0.064, z0_off=0.0, z1_off=0.0)
    # Tan cloth/leather wrapped rear grip
    part.add_tapered_box("cord_light", -0.245, -0.11, 0.038, 0.042, 0.048, 0.046, z0_off=-0.004, z1_off=-0.002)
    # Prominent ANGLED UPPER MAGAZINE BOX (tall at front y=0.45, sloping down toward rear y=0.06)
    part.add_tapered_box("wood_dark", 0.06, 0.45, 0.062, 0.065, 0.072, 0.135, z0_off=0.055, z1_off=0.095)
    # Top lid lip of magazine
    part.add_tapered_box("wood_charred", 0.05, 0.46, 0.074, 0.014, 0.084, 0.016, z0_off=0.092, z1_off=0.164)
    # Front cap with twin rivets
    part.add_box("wood_charred", (0.0, 0.51, 0.012), (0.058, 0.042, 0.050))
    # ANGLED U-SHAPED METALLIC COCKING LEVER + wooden crossbar handle (signature of card!)
    for sx in (-0.042, 0.042):
        part.add_cylinder_between("steel_forged", (sx, 0.13, 0.015), (sx, 0.02, 0.195), 0.009, 0.008, sides=8)
    part.add_cylinder_between("wood_warm", (-0.056, 0.02, 0.195), (0.056, 0.02, 0.195), 0.015, 0.015, sides=10)
    # Curved dark-wood prod lashed with thick cream rope coils
    prod_ctrl: list[Vec3] = [
        (-0.435, 0.275, 0.004),
        (-0.300, 0.390, 0.004),
        (-0.120, 0.455, 0.004),
        (0.000, 0.465, 0.004),
        (0.120, 0.455, 0.004),
        (0.300, 0.390, 0.004),
        (0.435, 0.275, 0.004),
    ]
    part.add_tube("wood_dark", catmull_rom(prod_ctrl, 28), lambda t: 0.022 - 0.009 * abs(2.0 * t - 1.0), sides=8, aspect_z=0.7)
    for sx in (-1.0, 1.0):
        part.add_cylinder_between("rope_hemp", (sx * 0.052, 0.452, 0.004), (sx * 0.128, 0.440, 0.004), 0.032, 0.029, sides=10)
        part.add_cylinder_between("cord_light", (sx * 0.395, 0.312, 0.004), (sx * 0.435, 0.275, 0.004), 0.013, 0.012, sides=8)
    # Bowstring passing through side slot
    part.add_cylinder_between("cord_light", (-0.430, 0.280, 0.028), (0.0, 0.220, 0.042), 0.004, 0.004, sides=8)
    part.add_cylinder_between("cord_light", (0.430, 0.280, 0.028), (0.0, 0.220, 0.042), 0.004, 0.004, sides=8)
    return [part]


def build_besta_orc() -> list[MeshPart]:
    """orcish-crossbow.webp: Riveted steel plates, thick rope wraps & TWIN front melee blades."""
    part = MeshPart("Besta_orc")
    # Heavy brutal wooden core
    part.add_tapered_box("wood_dark", -0.25, 0.04, 0.048, 0.052, 0.072, 0.068)
    part.add_tapered_box("wood_dark", 0.04, 0.48, 0.072, 0.068, 0.092, 0.078)
    # Riveted weathered steel armor plates sheathing stock & sides
    part.add_tapered_box("steel_orc", -0.255, 0.04, 0.054, 0.058, 0.078, 0.074)
    part.add_box("steel_orc", (0.0, 0.28, 0.005), (0.104, 0.34, 0.076))
    part.add_box("steel_dark", (0.0, 0.08, 0.046), (0.098, 0.055, 0.030))  # raised armored bridge
    # Visible steel rivets along top stock
    for yy in (-0.21, -0.13, -0.05, 0.22, 0.36):
        for sx in (-0.022, 0.022):
            part.add_sphere("steel_forged", (sx, yy, 0.040), 0.007, 0.007, 0.005, rings=5, segs=8)
    # Heavy curved dark-wood prod + thick braided rope coils on limbs
    prod_ctrl: list[Vec3] = [
        (-0.460, 0.300, 0.005),
        (-0.310, 0.415, 0.005),
        (-0.130, 0.465, 0.005),
        (0.000, 0.472, 0.005),
        (0.130, 0.465, 0.005),
        (0.310, 0.415, 0.005),
        (0.460, 0.300, 0.005),
    ]
    part.add_tube("wood_dark", catmull_rom(prod_ctrl, 26), lambda t: 0.025 - 0.008 * abs(2.0 * t - 1.0), sides=8, aspect_z=0.75)
    for sx in (-1.0, 1.0):
        part.add_cylinder_between("rope_hemp", (sx * 0.065, 0.462, 0.005), (sx * 0.175, 0.445, 0.005), 0.036, 0.033, sides=10)
        part.add_cylinder_between("rope_hemp", (sx * 0.375, 0.360, 0.005), (sx * 0.455, 0.305, 0.005), 0.022, 0.020, sides=8)
    # Thick twisted orc bowstring
    part.add_cylinder_between("rope_hemp", (-0.455, 0.305, 0.038), (0.0, 0.165, 0.048), 0.009, 0.009, sides=8)
    part.add_cylinder_between("rope_hemp", (0.455, 0.305, 0.038), (0.0, 0.165, 0.048), 0.009, 0.009, sides=8)
    # Rear steel trigger bar
    part.add_cylinder_between("steel_orc", (0.0, 0.04, -0.038), (0.0, -0.18, -0.088), 0.009, 0.007, sides=8)
    # Loaded bolt
    _add_bolt_geometry(part, 0.0, 0.165, 0.525, 0.048, shaft_mat="wood_warm", radius=0.007, head_len=0.055)
    # TWIN FRONT MELEE BLADES protruding past nose (+Y = 0.44 -> 0.72) — signature of orcish-crossbow.webp!
    blade_profile_left = [
        (-0.020, 0.42), (-0.082, 0.44), (-0.095, 0.55), (-0.045, 0.715), (-0.014, 0.62), (-0.012, 0.45),
    ]
    blade_profile_right = [(-x, y) for (x, y) in reversed(blade_profile_left)]
    part.add_flat_blade("steel_orc", blade_profile_left, z_center=-0.022, thickness=0.016)
    part.add_flat_blade("steel_orc", blade_profile_right, z_center=-0.022, thickness=0.016)
    return [part]


def build_pergaminho_feitico() -> list[MeshPart]:
    """spells/*.webp: Aged unrolled scroll with crimson runes, skull wax seal, tattered ribbon & ornate bronze case."""
    part = MeshPart("Pergaminho_feitico")
    # Unrolled wavy parchment sheet centered vertically around grip (origin 0,0,0; axis +Y)
    rows, cols = 10, 8
    grid: list[list[Vec3]] = []
    for r in range(rows):
        v = r / (rows - 1)
        y = lerp(-0.06, 0.24, v)
        wave_z = 0.012 * math.sin(v * math.pi * 1.6)
        width = lerp(0.185, 0.210, v)
        row_pts: list[Vec3] = []
        for c in range(cols):
            u = c / (cols - 1)
            x = (u - 0.5) * width
            curl_z = 0.008 * math.cos((u - 0.5) * math.pi)
            row_pts.append((x, y, wave_z + curl_z))
        grid.append(row_pts)
    part.add_sheet_grid("parchment_spell", grid, thickness=0.003)

    # Rolled top parchment curl
    part.add_cylinder_between("parchment_spell", (-0.112, 0.245, 0.016), (0.112, 0.245, 0.016), 0.024, 0.024, sides=14)
    # Ornate cylindrical bronze/iron scroll case behind top curl (faithful to fireball.webp!)
    part.add_cylinder_between("bronze_ornate", (-0.125, 0.288, -0.022), (0.125, 0.288, -0.022), 0.032, 0.032, sides=14)
    for sx in (-0.118, 0.0, 0.118):
        part.add_cylinder_between("steel_dark", (sx - 0.012, 0.288, -0.022), (sx + 0.012, 0.288, -0.022), 0.036, 0.036, sides=14)
    # Hanging chain rings on left end of case
    for k in range(3):
        part.add_sphere("steel_dark", (-0.138, 0.265 - k * 0.020, -0.022), 0.008, 0.011, 0.005, rings=6, segs=8)

    # Prominent CRIMSON WAX SEAL with raised skull relief on lower-right corner
    seal_c = (0.042, 0.010, 0.018)
    part.add_cylinder_between("wax_crimson", (seal_c[0], seal_c[1], seal_c[2] - 0.005), (seal_c[0], seal_c[1], seal_c[2] + 0.009), 0.028, 0.024, sides=14)
    # Sculpted skull boss on the wax seal (cranium + jaw)
    part.add_sphere("wax_crimson", (seal_c[0], seal_c[1] + 0.004, seal_c[2] + 0.012), 0.013, 0.014, 0.008, rings=6, segs=10)
    part.add_box("wax_crimson", (seal_c[0], seal_c[1] - 0.008, seal_c[2] + 0.011), (0.014, 0.010, 0.008))
    # Tattered ribbon hanging below the wax seal
    rib_grid: list[list[Vec3]] = []
    for r in range(5):
        v = r / 4.0
        ry = lerp(0.005, -0.105, v)
        rx_c = seal_c[0] - 0.022 * v
        rz_c = seal_c[2] + 0.004 + 0.008 * math.sin(v * math.pi)
        rw = lerp(0.024, 0.034, v)
        rib_grid.append([(rx_c - rw * 0.5, ry, rz_c), (rx_c + rw * 0.5, ry, rz_c)])
    part.add_sheet_grid("ribbon_tattered", rib_grid, thickness=0.002)
    return [part]


def build_pergaminho_encantamento(node_name: str = "Pergaminho_encantamento") -> list[MeshPart]:
    """enchantments/*.webp: Unrolled parchment scroll on metallic-capped roller with purple cords & pendants."""
    part = MeshPart(node_name)
    # Unrolled parchment sheet with inked script lines
    rows, cols = 10, 8
    grid: list[list[Vec3]] = []
    for r in range(rows):
        v = r / (rows - 1)
        y = lerp(-0.04, 0.24, v)
        wave_z = 0.010 * math.sin(v * math.pi * 1.4)
        row_pts: list[Vec3] = []
        for c in range(cols):
            u = c / (cols - 1)
            x = (u - 0.5) * 0.205
            curl_z = 0.006 * math.cos((u - 0.5) * math.pi)
            row_pts.append((x, y, wave_z + curl_z))
        grid.append(row_pts)
    part.add_sheet_grid("parchment_enchant", grid, thickness=0.003)

    # Top roller with rounded metallic finials (faithful to healing.webp!)
    part.add_cylinder_between("parchment_enchant", (-0.110, 0.245, 0.014), (0.110, 0.245, 0.014), 0.028, 0.028, sides=14)
    for sx in (-1.0, 1.0):
        part.add_cylinder_between("steel_forged", (sx * 0.110, 0.245, 0.014), (sx * 0.128, 0.245, 0.014), 0.034, 0.026, sides=14)
        part.add_sphere("steel_forged", (sx * 0.132, 0.245, 0.014), 0.014, 0.014, 0.014, rings=6, segs=10)
    # Bottom rolled parchment edge
    part.add_cylinder_between("parchment_enchant", (-0.108, -0.045, 0.016), (0.108, -0.045, 0.016), 0.020, 0.020, sides=12)

    # Two PURPLE CORDS with sculpted bulbous PURPLE TASSELS/PENDANTS
    for sx in (-1.0, 1.0):
        cord_path = catmull_rom([
            (sx * 0.136, 0.240, 0.014),
            (sx * 0.165, 0.155, 0.024),
            (sx * 0.140, 0.065, 0.032),
            (sx * 0.155, -0.025, 0.026),
        ], 14)
        part.add_tube("tassel_purple", cord_path, lambda _: 0.0055, sides=6)
        # Bulbous purple pendant / tassel
        pendant_profile = [
            (0.002, -0.095), (0.010, -0.078), (0.022, -0.056), (0.024, -0.038), (0.011, -0.022), (0.005, -0.015),
        ]
        part.add_lathe("tassel_purple", pendant_profile, sides=12, offset=(sx * 0.155, 0.0, 0.026))
    return [part]


def build_tocha() -> list[MeshPart]:
    """torch.webp: Dark wood handle (`Cabo` node) with cloth wrap + separate emissive `Chama` node."""
    cabo = MeshPart("Cabo")
    # Tapered dark wood shaft (origin at grip y=0, bottom at -0.22, top wrap at +0.44)
    cabo.add_cylinder_between("wood_dark", (0.0, -0.22, 0.0), (0.0, 0.28, 0.0), 0.018, 0.026, sides=12)
    # Spiral cloth/leather binding rings below torch head
    for i in range(4):
        yy = 0.24 + i * 0.022
        cabo.add_cylinder_between("leather_brown", (0.0, yy, 0.0), (0.0, yy + 0.016, 0.0), 0.030 + i * 0.002, 0.031 + i * 0.002, sides=12)
    # Flared charred oil-soaked cloth torch head
    head_profile = [
        (0.030, 0.31), (0.044, 0.35), (0.054, 0.41), (0.052, 0.47), (0.036, 0.50), (0.010, 0.51),
    ]
    cabo.add_lathe("wood_charred", head_profile, sides=14)

    # SEPARATE EMISSIVE FLAME NODE (`Chama`)
    chama = MeshPart("Chama")
    # Main licking flame tongue
    flame_ctrl: list[Vec3] = [
        (0.000, 0.450, 0.000),
        (0.012, 0.515, 0.008),
        (-0.008, 0.585, -0.005),
        (0.014, 0.650, 0.006),
        (0.002, 0.705, 0.000),
    ]
    chama.add_tube(
        "flame_emissive",
        catmull_rom(flame_ctrl, 16),
        lambda t: 0.062 * math.sin(t * math.pi) ** 0.75 * (1.0 - 0.35 * t) + 0.002,
        sides=12,
    )
    # Secondary side flame licks + floating ember sparks
    for sx, sz, h in ((-0.035, 0.020, 0.59), (0.036, -0.018, 0.57), (0.010, 0.038, 0.56)):
        lick = [(sx * 0.5, 0.47, sz * 0.5), (sx, (0.47 + h) * 0.5, sz), (sx * 0.7, h, sz * 0.7)]
        chama.add_tube("flame_emissive", catmull_rom(lick, 10), lambda t: 0.026 * (1.0 - t) + 0.002, sides=8)
    chama.add_sphere("flame_emissive", (-0.048, 0.645, 0.012), 0.009, 0.014, 0.009, rings=5, segs=8)
    chama.add_sphere("flame_emissive", (0.038, 0.685, -0.010), 0.008, 0.013, 0.008, rings=5, segs=8)
    return [cabo, chama]


def build_bilis_de_dragao() -> list[MeshPart]:
    """dragon-bile.webp: Bulbous FLUTED beige/grey ceramic jar wrapped in hemp rope & cloth-sealed neck."""
    part = MeshPart("Bilis_de_dragao")
    # Bulbous ceramic body with 16 vertical ribs/flutes (origin at base y=0, total height ~0.25m)
    jar_profile = [
        (0.018, 0.000),
        (0.048, 0.016),
        (0.072, 0.042),
        (0.084, 0.076),
        (0.082, 0.110),
        (0.066, 0.136),
        (0.038, 0.150),
    ]
    part.add_lathe("ceramic_beige", jar_profile, sides=32, flute_count=16, flute_depth=0.065)

    # Flared pale-cream cloth skirt at the shoulder
    cloth_skirt = [
        (0.056, 0.144),
        (0.046, 0.154),
        (0.030, 0.162),
    ]
    part.add_lathe("cloth_pale", cloth_skirt, sides=16, flute_count=8, flute_depth=0.08)

    # Tall cylindrical neck wrapped in dense golden-tan hemp rope coils + pale cloth stopper
    part.add_cylinder_between("cloth_pale", (0.0, 0.150, 0.0), (0.0, 0.252, 0.0), 0.027, 0.025, sides=14)
    # 7 stacked hemp rope coils around lower neck
    for i in range(7):
        yy = 0.156 + i * 0.0085
        r_coil = 0.032 - i * 0.0005
        ring_pts = [
            (math.cos(a) * r_coil, yy, math.sin(a) * r_coil)
            for a in [k * 2.0 * math.pi / 18.0 for k in range(19)]
        ]
        part.add_tube("rope_hemp", ring_pts, lambda _: 0.0052, sides=6, cap_ends=False)
    # 2 upper rope coils securing the cloth seal near top
    for yy in (0.228, 0.238):
        ring_pts = [
            (math.cos(a) * 0.029, yy, math.sin(a) * 0.029)
            for a in [k * 2.0 * math.pi / 16.0 for k in range(17)]
        ]
        part.add_tube("rope_hemp", ring_pts, lambda _: 0.0046, sides=6, cap_ends=False)
    # Flared cloth stopper rim at top
    part.add_cylinder_between("cloth_pale", (0.0, 0.244, 0.0), (0.0, 0.256, 0.0), 0.026, 0.030, sides=12)

    # Diagonal hemp ropes hugging the fluted belly + front knot (signature of dragon-bile.webp!)
    for phase in (0.0, math.pi):
        strap_pts = []
        for k in range(21):
            ang = phase + (k / 20.0) * math.pi * 1.45
            yy = 0.078 + 0.056 * math.sin(ang * 1.2)
            rr = 0.087 * math.sqrt(max(0.18, 1.0 - ((yy - 0.082) / 0.084) ** 2)) + 0.004
            strap_pts.append((math.cos(ang) * rr, yy, math.sin(ang) * rr))
        part.add_tube("rope_hemp", strap_pts, lambda _: 0.0055, sides=6)
    # Front rope knot
    part.add_sphere("rope_hemp", (-0.032, 0.108, 0.080), 0.013, 0.011, 0.010, rings=6, segs=8)
    return [part]


def build_flecha() -> list[MeshPart]:
    """plenty-of-arrows.webp: Individual arrow (origin at tail/nock y=0, tip at +Y ~0.70m)."""
    part = MeshPart("Flecha")
    _add_bolt_geometry(part, 0.0, 0.0, 0.70, 0.0, shaft_mat="wood_dark", radius=0.0048, head_len=0.068)
    return [part]


def build_virote() -> list[MeshPart]:
    """plenty-of-bolts.webp: Individual crossbow bolt (origin at tail/nock y=0, tip at +Y ~0.43m)."""
    part = MeshPart("Virote")
    _add_bolt_geometry(part, 0.0, 0.0, 0.43, 0.0, shaft_mat="wood_dark", radius=0.0064, head_len=0.062)
    return [part]


def build_agua() -> list[MeshPart]:
    """water.webp: Stitched brown leather waterskin with hemp carrying strap & cork stopper."""
    part = MeshPart("Agua")
    # Pear-shaped flat-backed leather pouch (origin at base y=0, height ~0.235m)
    skin_profile = [
        (0.015, 0.000),
        (0.062, 0.018),
        (0.084, 0.052),
        (0.076, 0.095),
        (0.056, 0.145),
        (0.032, 0.185),
        (0.022, 0.205),
    ]
    part.add_lathe("leather_brown", skin_profile, sides=20, scale_xz=(1.0, 0.56))
    # Shoulder eyelet flaps
    for sx in (-1.0, 1.0):
        part.add_box("leather_brown", (sx * 0.044, 0.172, 0.0), (0.026, 0.030, 0.012))
    # Center stitched lacing on front (+Z)
    for i in range(5):
        yy = lerp(0.045, 0.155, i / 4.0)
        zz = lerp(0.046, 0.030, i / 4.0)
        part.add_box("cord_light", (0.0, yy, zz), (0.024, 0.006, 0.006))
    # Cork/wood stopper in neck
    part.add_cylinder_between("wood_charred", (0.0, 0.202, 0.0), (0.0, 0.232, 0.0), 0.016, 0.019, sides=10)
    # Braided hemp carrying strap looping around the pouch
    strap_ctrl: list[Vec3] = [
        (-0.050, 0.172, 0.0),
        (-0.092, 0.105, -0.010),
        (-0.088, 0.010, -0.008),
        (0.000, -0.012, 0.000),
        (0.088, 0.010, 0.008),
        (0.092, 0.105, 0.010),
        (0.050, 0.172, 0.0),
    ]
    part.add_tube("rope_hemp", catmull_rom(strap_ctrl, 24), lambda _: 0.0065, sides=6)
    return [part]


def build_carne_seca() -> list[MeshPart]:
    """salted-meat.webp: Folded pale-cream butcher cloth open on top with stacked cured meat strips."""
    part = MeshPart("Carne_seca")
    # Open folded butcher cloth cradle (origin at base y=0, height ~0.09m, span ~0.22m)
    rows, cols = 8, 8
    grid: list[list[Vec3]] = []
    for r in range(rows):
        v = r / (rows - 1)
        z = (v - 0.5) * 0.175
        row_pts: list[Vec3] = []
        for c in range(cols):
            u = c / (cols - 1)
            x = (u - 0.5) * 0.215
            dist = max(abs(u - 0.5) * 2.0, abs(v - 0.5) * 2.0)
            y = 0.006 + (0.048 * (dist ** 2.2)) + 0.006 * math.sin(u * 9.0 + v * 7.0)
            row_pts.append((x, y, z))
        grid.append(row_pts)
    part.add_sheet_grid("cloth_pale", grid, thickness=0.004)
    # 6 stacked reddish-brown cured salted meat strips
    strips = [
        ((-0.010, 0.024, -0.025), (0.140, 0.014, 0.036), (0.05, 0.18, 0.04)),
        ((0.012, 0.032, 0.022), (0.135, 0.014, 0.034), (-0.06, -0.22, -0.05)),
        ((-0.018, 0.044, 0.015), (0.145, 0.013, 0.032), (0.08, 0.28, 0.06)),
        ((0.018, 0.052, -0.018), (0.138, 0.014, 0.035), (-0.04, -0.15, 0.08)),
        ((0.005, 0.066, 0.002), (0.128, 0.013, 0.030), (0.05, 0.35, -0.06)),
        ((0.020, 0.078, -0.012), (0.115, 0.012, 0.028), (-0.05, -0.12, 0.05)),
    ]
    for center, size, rot in strips:
        part.add_box("meat_cured", center, size, rot_xyz=rot)
    return [part]


def build_macas() -> list[MeshPart]:
    """apples.webp: Woven wicker basket overflowing with green/red apples + 2 side apples."""
    part = MeshPart("Macas")
    # Woven wicker basket (origin at base y=0, radius ~0.095m, height ~0.072m)
    basket_profile = [
        (0.052, 0.000),
        (0.068, 0.018),
        (0.084, 0.042),
        (0.094, 0.068),
        (0.088, 0.072),
        (0.076, 0.042),
        (0.050, 0.010),
    ]
    part.add_lathe("wicker", basket_profile, sides=22)
    # Braided top rim torus
    rim_pts = [
        (math.cos(a) * 0.093, 0.069, math.sin(a) * 0.093)
        for a in [k * 2.0 * math.pi / 24.0 for k in range(25)]
    ]
    part.add_tube("wicker", rim_pts, lambda _: 0.0085, sides=6, cap_ends=False)

    # Apples piled in basket + 2 resting beside basket
    apples = [
        (-0.042, 0.076, 0.024, 0.027),
        (0.006, 0.082, 0.032, 0.028),
        (0.048, 0.074, 0.018, 0.026),
        (-0.032, 0.080, -0.028, 0.027),
        (0.024, 0.084, -0.026, 0.028),
        (-0.006, 0.096, -0.004, 0.027),
        # Two foreground apples beside basket
        (0.088, 0.025, 0.072, 0.026),
        (0.118, 0.025, 0.036, 0.025),
    ]
    for ax, ay, az, ar in apples:
        part.add_sphere("apple_skin", (ax, ay, az), ar, ar * 0.90, ar, rings=8, segs=12)
        part.add_cylinder_between("wood_dark", (ax, ay + ar * 0.80, az), (ax + 0.004, ay + ar * 1.15, az), 0.0022, 0.0018, sides=5)
    return [part]


# ---------------------------------------------------------------------------
# glTF 2.0 Binary (.glb) Serializer (Standalone Pure-Python Mode)
# ---------------------------------------------------------------------------


def _pad4(data: bytes | bytearray, pad_byte: bytes = b"\x00") -> bytes:
    rem = len(data) % 4
    if rem == 0:
        return bytes(data)
    return bytes(data) + pad_byte * (4 - rem)


def export_parts_to_glb_standalone(parts: Sequence[MeshPart], output_path: str) -> None:
    """Serialize MeshParts + embedded procedural PNG textures into a valid glTF 2.0 GLB."""
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    bin_buf = bytearray()
    buffer_views: list[dict] = []
    accessors: list[dict] = []
    images: list[dict] = []
    textures: list[dict] = []
    materials_json: list[dict] = []
    meshes_json: list[dict] = []
    nodes_json: list[dict] = []

    def append_buffer_view(raw: bytes, target: int | None = None) -> int:
        # Align to 4-byte boundary
        while len(bin_buf) % 4 != 0:
            bin_buf.append(0)
        offset = len(bin_buf)
        bin_buf.extend(raw)
        bv: dict = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw)}
        if target is not None:
            bv["target"] = target
        buffer_views.append(bv)
        return len(buffer_views) - 1

    # Collect unique materials used in this asset
    used_mats: list[str] = []
    for p in parts:
        for m_name in p.primitives:
            if m_name not in used_mats:
                used_mats.append(m_name)

    mat_index: dict[str, int] = {}
    for m_name in used_mats:
        spec = MATERIALS[m_name]
        png_bytes = make_procedural_texture(
            spec.base_hex,
            spec.accent_hex,
            pattern=spec.pattern,
            size=spec.tex_size,
            seed=spec.seed,
        )
        img_bv = append_buffer_view(png_bytes)
        img_idx = len(images)
        images.append({"bufferView": img_bv, "mimeType": "image/png", "name": f"Tex_{spec.name}"})
        tex_idx = len(textures)
        textures.append({"sampler": 0, "source": img_idx})

        mat_obj: dict = {
            "name": spec.name,
            "pbrMetallicRoughness": {
                "baseColorTexture": {"index": tex_idx},
                "metallicFactor": spec.metallic,
                "roughnessFactor": spec.roughness,
            },
            "doubleSided": spec.double_sided,
        }
        if spec.emissive_hex and spec.emissive_strength > 0.0:
            er, eg, eb = hex_to_linear_rgb(spec.emissive_hex)
            mat_obj["emissiveTexture"] = {"index": tex_idx}
            mat_obj["emissiveFactor"] = [
                min(1.0, er * spec.emissive_strength),
                min(1.0, eg * spec.emissive_strength),
                min(1.0, eb * spec.emissive_strength),
            ]
        mat_index[m_name] = len(materials_json)
        materials_json.append(mat_obj)

    for part in parts:
        prim_list: list[dict] = []
        for m_name, prim in part.primitives.items():
            if not prim.positions or not prim.indices:
                continue
            pos_raw = bytearray()
            nrm_raw = bytearray()
            uv_raw = bytearray()
            min_p = [1e9, 1e9, 1e9]
            max_p = [-1e9, -1e9, -1e9]
            for (x, y, z), (nx, ny, nz), (u, v) in zip(prim.positions, prim.normals, prim.uvs):
                pos_raw.extend(struct.pack("<fff", x, y, z))
                nrm_raw.extend(struct.pack("<fff", nx, ny, nz))
                uv_raw.extend(struct.pack("<ff", u, v))
                min_p[0] = min(min_p[0], x); max_p[0] = max(max_p[0], x)
                min_p[1] = min(min_p[1], y); max_p[1] = max(max_p[1], y)
                min_p[2] = min(min_p[2], z); max_p[2] = max(max_p[2], z)

            use_u32 = len(prim.positions) > 65535
            idx_fmt = "<I" if use_u32 else "<H"
            idx_comp = 5125 if use_u32 else 5123
            idx_raw = bytearray()
            for idx in prim.indices:
                idx_raw.extend(struct.pack(idx_fmt, idx))

            pos_bv = append_buffer_view(bytes(pos_raw), target=34962)
            nrm_bv = append_buffer_view(bytes(nrm_raw), target=34962)
            uv_bv = append_buffer_view(bytes(uv_raw), target=34962)
            idx_bv = append_buffer_view(bytes(idx_raw), target=34963)

            pos_acc = len(accessors)
            accessors.append({
                "bufferView": pos_bv,
                "componentType": 5126,
                "count": len(prim.positions),
                "type": "VEC3",
                "min": [round(v, 6) for v in min_p],
                "max": [round(v, 6) for v in max_p],
            })
            nrm_acc = len(accessors)
            accessors.append({
                "bufferView": nrm_bv,
                "componentType": 5126,
                "count": len(prim.normals),
                "type": "VEC3",
            })
            uv_acc = len(accessors)
            accessors.append({
                "bufferView": uv_bv,
                "componentType": 5126,
                "count": len(prim.uvs),
                "type": "VEC2",
            })
            idx_acc = len(accessors)
            accessors.append({
                "bufferView": idx_bv,
                "componentType": idx_comp,
                "count": len(prim.indices),
                "type": "SCALAR",
            })

            prim_list.append({
                "attributes": {"POSITION": pos_acc, "NORMAL": nrm_acc, "TEXCOORD_0": uv_acc},
                "indices": idx_acc,
                "material": mat_index[m_name],
            })

        mesh_idx = len(meshes_json)
        meshes_json.append({"name": part.name, "primitives": prim_list})
        nodes_json.append({"name": part.name, "mesh": mesh_idx})

    bin_padded = _pad4(bin_buf, b"\x00")
    gltf = {
        "asset": {"version": "2.0", "generator": "vigilia-equipment-builder-task02"},
        "scene": 0,
        "scenes": [{"name": "Scene", "nodes": list(range(len(nodes_json)))}],
        "nodes": nodes_json,
        "meshes": meshes_json,
        "materials": materials_json,
        "textures": textures,
        "images": images,
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_padded)}],
    }

    json_bytes = _pad4(json.dumps(gltf, separators=(",", ":")).encode("utf-8"), b" ")
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_padded)
    header = struct.pack("<4sII", b"glTF", 2, total_len)
    chunk_json = struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes
    chunk_bin = struct.pack("<II", len(bin_padded), 0x004E4942) + bin_padded

    with open(output_path, "wb") as fh:
        fh.write(header + chunk_json + chunk_bin)


# ---------------------------------------------------------------------------
# Blender CLI Exporter (uses tools/blender-kit/style_kit.py when bpy exists)
# ---------------------------------------------------------------------------


def export_parts_via_blender(parts: Sequence[MeshPart], output_path: str) -> None:
    """Build Blender objects from MeshParts and export via style_kit.export_glb_objects."""
    assert HAS_BPY and bpy is not None and style_kit is not None
    style_kit.reset_scene()
    created_objs = []
    mat_cache: dict[str, object] = {}

    for part in parts:
        mesh = bpy.data.meshes.new(part.name)
        obj = bpy.data.objects.new(part.name, mesh)
        bpy.context.scene.collection.objects.link(obj)

        all_verts: list[tuple[float, float, float]] = []
        all_faces: list[tuple[int, int, int]] = []
        face_mats: list[int] = []
        all_uvs: list[tuple[float, float]] = []

        for m_name, prim in part.primitives.items():
            if m_name not in mat_cache:
                spec = MATERIALS[m_name]
                bmat = style_kit.get_or_create_material(
                    spec.name,
                    spec.base_hex,
                    roughness=spec.roughness,
                    metallic=spec.metallic,
                    emission_hex=spec.emissive_hex,
                    emission_strength=spec.emissive_strength,
                    bump_strength=0.14 if spec.emissive_hex is None else 0.0,
                )
                mat_cache[m_name] = bmat
            if mat_cache[m_name] not in list(mesh.materials):
                mesh.materials.append(mat_cache[m_name])
            m_slot = list(mesh.materials).index(mat_cache[m_name])

            base = len(all_verts)
            # Convert glTF Y-up (x, y, z) -> Blender Z-up (x, -z, y) so export_yup=True matches identically
            for x, y, z in prim.positions:
                all_verts.append((x, -z, y))
            for i in range(0, len(prim.indices), 3):
                i0, i1, i2 = prim.indices[i], prim.indices[i + 1], prim.indices[i + 2]
                all_faces.append((base + i0, base + i1, base + i2))
                face_mats.append(m_slot)
                all_uvs.extend((prim.uvs[i0], prim.uvs[i1], prim.uvs[i2]))

        mesh.from_pydata(all_verts, [], all_faces)
        for poly, m_slot in zip(mesh.polygons, face_mats):
            poly.material_index = m_slot
            poly.use_smooth = True
        uv_layer = mesh.uv_layers.new(name="UVMap")
        for idx, uv in enumerate(all_uvs):
            uv_layer.data[idx].uv = uv
        mesh.update()
        created_objs.append(obj)

    style_kit.export_glb_objects(created_objs, output_path)


# ---------------------------------------------------------------------------
# Catalog & Main Entrypoint
# ---------------------------------------------------------------------------

ASSET_BUILDERS: list[tuple[str, Callable[[], list[MeshPart]]]] = [
    ("arco-curto", build_arco_curto),
    ("arco-longo", build_arco_longo),
    ("besta", build_besta),
    ("besta-de-mao", build_besta_de_mao),
    ("besta-de-repeticao", build_besta_de_repeticao),
    ("besta-orc", build_besta_orc),
    ("pergaminho-feitico", build_pergaminho_feitico),
    ("pergaminho-encantamento", lambda: build_pergaminho_encantamento("Pergaminho_encantamento")),
    ("pergaminho", lambda: build_pergaminho_encantamento("Pergaminho")),
    ("tocha", build_tocha),
    ("bilis-de-dragao", build_bilis_de_dragao),
    ("flecha", build_flecha),
    ("virote", build_virote),
    ("agua", build_agua),
    ("carne-seca", build_carne_seca),
    ("macas", build_macas),
]


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    mode = "blender-cli" if HAS_BPY else "standalone-python"
    print(f"[build_ranged_magic_items] mode={mode} out_dir={OUT_DIR}")
    for asset_id, builder in ASSET_BUILDERS:
        parts = builder()
        out_path = os.path.join(OUT_DIR, f"{asset_id}.glb")
        if HAS_BPY:
            export_parts_via_blender(parts, out_path)
        else:
            export_parts_to_glb_standalone(parts, out_path)
        size_kb = os.path.getsize(out_path) / 1024.0
        nodes = [p.name for p in parts]
        print(f"  ✓ {asset_id + '.glb':28s} {size_kb:6.1f} KB  nodes={nodes}")


if __name__ == "__main__":
    main()
