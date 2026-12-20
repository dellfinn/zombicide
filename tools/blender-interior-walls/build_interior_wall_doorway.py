"""Procedural Blender 5.3 builder for Zombicide Interior Wall: Gothic Doorway.

Usage:
    /Applications/Blender.app/Contents/MacOS/Blender --background \
        --python tools/blender-interior-walls/build_interior_wall_doorway.py
"""

from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STYLE_KIT_DIR = os.path.join(REPO_ROOT, "tools", "blender-outskirts")
if STYLE_KIT_DIR not in sys.path:
    sys.path.insert(0, STYLE_KIT_DIR)

import style_kit as sk  # noqa: E402

# Headless sandbox fallback: Metal GPU is unavailable to EEVEE in sandboxed runs,
# so switch preview renders to Cycles CPU while keeping style_kit.py unmodified.
_orig_setup_preview_rig = sk._setup_preview_rig


def _cycles_cpu_setup_preview_rig(asset: bpy.types.Object, size: int):
    center, dist, created = _orig_setup_preview_rig(asset, size)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    return center, dist, created


sk._setup_preview_rig = _cycles_cpu_setup_preview_rig

ASSET_ID = "interior_wall_doorway"
MAX_TRIS = 1600

WALL_LENGTH_X = 1.667
WALL_THICKNESS_Y = 0.22
THRESHOLD_Y = 0.28
WING_HEIGHT_Z = 0.62
ARCH_APEX_Z = 0.82

BLEND_PATH = os.path.join(REPO_ROOT, "tools", "blender-interior-walls", "blend", f"{ASSET_ID}.blend")
AO_PATH = os.path.join(REPO_ROOT, "tools", "blender-interior-walls", "previews", "ao", f"{ASSET_ID}_ao.png")
PREVIEW_34_PATH = os.path.join(REPO_ROOT, "tools", "blender-interior-walls", "previews", f"{ASSET_ID}_34.png")
PREVIEW_ISO_PATH = os.path.join(REPO_ROOT, "tools", "blender-interior-walls", "previews", f"{ASSET_ID}_iso.png")
GLB_PATH = os.path.join(REPO_ROOT, "apps", "web", "public", "models", "interior-walls", f"{ASSET_ID}.glb")


def add_box(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    bevel: float = 0.0,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    if bevel > 0.0:
        sk.apply_bevel(obj, width=bevel, segments=1)
    return obj


def add_ring(
    name: str,
    loc: tuple[float, float, float],
    major_r: float,
    minor_r: float,
    mat: bpy.types.Material,
    major_seg: int = 8,
    minor_seg: int = 4,
    rot_x: float = math.pi * 0.5,
) -> bpy.types.Object:
    """Create a low-poly iron ring (torus) aligned in the XZ plane by default."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()

    ring_verts: list[list[bmesh.types.BMVert]] = []
    for i in range(major_seg):
        theta = 2.0 * math.pi * i / major_seg
        ct, st = math.cos(theta), math.sin(theta)
        loop: list[bmesh.types.BMVert] = []
        for j in range(minor_seg):
            phi = 2.0 * math.pi * j / minor_seg
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            x = r * ct
            y = r * st
            z = minor_r * sp
            loop.append(bm.verts.new((x, y, z)))
        ring_verts.append(loop)

    for i in range(major_seg):
        ni = (i + 1) % major_seg
        for j in range(minor_seg):
            nj = (j + 1) % minor_seg
            bm.faces.new((
                ring_verts[i][j],
                ring_verts[ni][j],
                ring_verts[ni][nj],
                ring_verts[i][nj],
            ))

    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0.0, 0.0, 0.0), matrix=Matrix.Rotation(rot_x, 3, "X"))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.data.materials.append(mat)
    return obj


def add_extruded_xz_quad(
    name: str,
    pts_xz: list[tuple[float, float]],
    depth_y: float,
    mat: bpy.types.Material,
    y_center: float = 0.0,
    bevel: float = 0.0,
) -> bpy.types.Object:
    """Extrude a 2D polygon in the XZ plane along Y."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    hy = depth_y * 0.5
    front = [bm.verts.new((x, y_center - hy, z)) for x, z in pts_xz]
    back = [bm.verts.new((x, y_center + hy, z)) for x, z in pts_xz]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(pts_xz)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((front[i], back[i], back[ni], front[ni]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if bevel > 0.0:
        sk.apply_bevel(obj, width=bevel, segments=1)
    return obj


def pointed_arch_z(x: float, c_offset: float, radius: float, z_spring: float) -> float:
    """Height Z of a symmetric pointed gothic arch at horizontal coordinate x."""
    dx = abs(x) + c_offset
    val = max(0.0, radius * radius - dx * dx)
    return z_spring + math.sqrt(val)


def build_interior_wall_doorway(mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    parts: list[bpy.types.Object] = []

    half_len = WALL_LENGTH_X * 0.5  # 0.8335 m

    # ------------------------------------------------------------------
    # 1. BASE PLINTHS & CENTRAL STONE THRESHOLD STEP (Z=0..0.05, Y=0.28)
    # ------------------------------------------------------------------
    # Full-length low stone plinth under side wings (exact X = 1.667 m)
    parts.append(
        add_box(
            "Plinth_Full",
            (WALL_LENGTH_X, 0.25, 0.04),
            (0.0, 0.0, 0.02),
            mats["stone_dark"],
        )
    )
    # Raised stone threshold step at central doorway (Z = 0.05 m, Y = 0.28 m)
    parts.append(
        add_box(
            "Threshold_Step_Center",
            (0.66, THRESHOLD_Y, 0.05),
            (0.0, 0.0, 0.025),
            mats["stone_mid"],
        )
    )
    # Subtle side flagstone blocks on threshold edges for masonry rhythm
    for side, sign in (("L", -1.0), ("R", 1.0)):
        parts.append(
            add_box(
                f"Threshold_Flag_{side}",
                (0.24, 0.27, 0.044),
                (sign * 0.21, 0.0, 0.022),
                mats["stone_dark"],
            )
        )

    # ------------------------------------------------------------------
    # 2. TWO SIDE WINGS (Stone Masonry Z=0.62m + Timber Framing + Iron Rings)
    # ------------------------------------------------------------------
    # Each wing spans from x = 0.34 to x = 0.8335 (width = 0.4935 m)
    wing_x_inner = 0.335
    wing_x_outer = half_len
    wing_w = wing_x_outer - wing_x_inner
    wing_cx = (wing_x_inner + wing_x_outer) * 0.5

    for side, sign in (("L", -1.0), ("R", 1.0)):
        # Main stone masonry core (3 courses for subtle stone color variation & stepping)
        course_specs = [
            (0.04, 0.18, 0.215, "stone_dark"),
            (0.22, 0.19, 0.205, "stone_mid"),
            (0.41, 0.15, 0.215, "stone_dark"),
        ]
        for ci, (z0, ch, dy, mkey) in enumerate(course_specs):
            parts.append(
                add_box(
                    f"Wing_{side}_Course_{ci}",
                    (wing_w, dy, ch),
                    (sign * wing_cx, 0.0, z0 + ch * 0.5),
                    mats[mkey],
                )
            )

        # Cutaway top coping stones (reaching exact Z = 0.62 m)
        coping_specs = [
            (wing_x_inner + 0.11, 0.21, 0.22, 0.06, "stone_mid"),
            (wing_x_inner + 0.36, 0.26, 0.215, 0.06, "stone_dark"),
        ]
        for ki, (cx, cw, dy, ch, mkey) in enumerate(coping_specs):
            parts.append(
                add_box(
                    f"Wing_{side}_Coping_{ki}",
                    (cw, dy, ch),
                    (sign * cx, 0.0, WING_HEIGHT_Z - ch * 0.5),
                    mats[mkey],
                )
            )

        # End quoin stones at outer edge (X = ±0.8335) for crisp modular junction
        for qi, (z0, qh, mkey) in enumerate(((0.08, 0.16, "stone_mid"), (0.32, 0.18, "stone_dark"))):
            parts.append(
                add_box(
                    f"Wing_{side}_Quoin_{qi}",
                    (0.11, 0.22, qh),
                    (sign * (wing_x_outer - 0.055), 0.0, z0 + qh * 0.5),
                    mats[mkey],
                )
            )

        # Dark oak timber framing (through-depth so it shows identically on both -Y and +Y faces)
        timber_y = 0.242
        # Top & bottom horizontal rails
        parts.append(
            add_box(
                f"Timber_{side}_RailTop",
                (wing_w - 0.01, timber_y, 0.05),
                (sign * wing_cx, 0.0, 0.51),
                mats["wood_dark"],
            )
        )
        parts.append(
            add_box(
                f"Timber_{side}_RailBot",
                (wing_w - 0.01, timber_y, 0.05),
                (sign * wing_cx, 0.0, 0.15),
                mats["wood_dark"],
            )
        )
        # Inner vertical post (bordering gothic arch) & mid vertical post
        post_inner_x = wing_x_inner + 0.035
        post_mid_x = wing_x_inner + 0.255
        parts.append(
            add_box(
                f"Timber_{side}_PostInner",
                (0.052, timber_y + 0.008, 0.57),
                (sign * post_inner_x, 0.0, 0.04 + 0.285),
                mats["wood_dark"],
            )
        )
        parts.append(
            add_box(
                f"Timber_{side}_PostMid",
                (0.052, timber_y + 0.008, 0.56),
                (sign * post_mid_x, 0.0, 0.04 + 0.28),
                mats["wood_dark"],
            )
        )
        # Diagonal timber brace in outer bay (from bottom-mid up to top-outer, matching reference)
        brace_x0, brace_z0 = sign * (post_mid_x + 0.02), 0.17
        brace_x1, brace_z1 = sign * (wing_x_outer - 0.03), 0.49
        bx_mid = (brace_x0 + brace_x1) * 0.5
        bz_mid = (brace_z0 + brace_z1) * 0.5
        dx = brace_x1 - brace_x0
        dz = brace_z1 - brace_z0
        brace_len = math.hypot(dx, dz)
        brace_angle_y = -math.atan2(dz, dx)
        parts.append(
            add_box(
                f"Timber_{side}_BraceDiag",
                (brace_len, 0.236, 0.042),
                (bx_mid, 0.0, bz_mid),
                mats["wood_dark"],
                rot=(0.0, brace_angle_y, 0.0),
            )
        )

        # Iron mooring/torch rings on stone bay between inner and mid timber posts (both faces)
        ring_x = sign * ((post_inner_x + post_mid_x) * 0.5)
        ring_z = 0.34
        # Single through-depth iron plate protruding on both faces
        parts.append(
            add_box(
                f"IronPlate_{side}",
                (0.058, 0.246, 0.072),
                (ring_x, 0.0, ring_z + 0.012),
                mats["iron_dark"],
            )
        )
        for face_name, fsign in (("F", -1.0), ("B", 1.0)):
            parts.append(
                add_ring(
                    f"IronRing_{side}_{face_name}",
                    (ring_x, fsign * 0.132, ring_z - 0.014),
                    major_r=0.030,
                    minor_r=0.007,
                    mat=mats["iron_dark"],
                    major_seg=8,
                    minor_seg=4,
                )
            )

    # ------------------------------------------------------------------
    # 3. CENTRAL GOTHIC PORTAL (Pilasters + Pointed Arch Voussoirs up to Z=0.82)
    # ------------------------------------------------------------------
    # Arch geometry parameters (ogival pointed arch)
    # Door opening half-width w_in = 0.22 m (total width 0.44 m), springing at z_spring = 0.44 m
    z_spring = 0.44
    w_in = 0.22
    h_in = 0.27  # inner apex at Z = 0.71 m
    c_arch = (h_in * h_in - w_in * w_in) / (2.0 * w_in)  # ~0.05568 m
    r_in = w_in + c_arch  # ~0.27568 m
    r_trim = r_in + 0.042  # inner recessed arch molding
    r_out = r_in + 0.110  # outer voussoir extrados -> apex at Z = 0.8216 m -> clamp to 0.82

    # Verify apex height and calibrate r_out so apex is exact ARCH_APEX_Z (0.82 m)
    target_h_out = ARCH_APEX_Z - z_spring  # 0.38 m
    r_out = math.hypot(c_arch, target_h_out)  # ~0.38406 m

    # Side pilasters / door jambs
    for side, sign in (("L", -1.0), ("R", 1.0)):
        # Pilaster base block (resting on threshold Z=0.05)
        parts.append(
            add_box(
                f"Pilaster_Base_{side}",
                (0.125, 0.265, 0.07),
                (sign * 0.275, 0.0, 0.05 + 0.035),
                mats["stone_dark"],
            )
        )
        # Pilaster shaft
        parts.append(
            add_box(
                f"Pilaster_Shaft_{side}",
                (0.105, 0.245, 0.30),
                (sign * 0.275, 0.0, 0.12 + 0.15),
                mats["stone_mid"],
            )
        )
        # Inner recessed jamb rib
        parts.append(
            add_box(
                f"Pilaster_InnerJamb_{side}",
                (0.042, 0.205, 0.39),
                (sign * 0.232, 0.0, 0.05 + 0.195),
                mats["stone_dark"],
            )
        )
        # Pilaster capital / impost block (at springing line Z=0.42..0.46)
        parts.append(
            add_box(
                f"Pilaster_Capital_{side}",
                (0.135, 0.272, 0.048),
                (sign * 0.278, 0.0, 0.436),
                mats["stone_mid"],
            )
        )

    # Pointed Gothic Arch: radial voussoirs (5 per side) + central pointed keystone
    a_apex_out = math.atan2(target_h_out, c_arch)  # angle from springing to apex on outer arc
    a_apex_in = math.atan2(h_in, c_arch)

    n_side_voussoirs = 5
    # Leave a small wedge at the apex for the keystone
    apex_gap = 0.11  # radians on each side of apex
    for side, sign in (("L", -1.0), ("R", 1.0)):
        # Center of arc is on the OPPOSITE side: cx = -sign * c_arch
        cx = -sign * c_arch
        for i in range(n_side_voussoirs):
            t0 = i / n_side_voussoirs
            t1 = (i + 1) / n_side_voussoirs
            a0 = t0 * (a_apex_out - apex_gap)
            a1 = t1 * (a_apex_out - apex_gap)
            # Slight mortar gap between voussoirs
            gap = 0.012
            aa0 = a0 + (gap if i > 0 else 0.0)
            aa1 = a1 - gap

            # Alternate radius slightly for organic medieval stone blocks (never exceeding ARCH_APEX_Z)
            r_o = r_out + (0.008 if i % 2 == 0 else -0.005)
            depth_v = 0.258 if i % 2 == 0 else 0.246
            mat_v = mats["stone_mid"] if i % 2 == 0 else mats["stone_dark"]

            p0 = (cx + sign * r_trim * math.cos(aa0), z_spring + r_trim * math.sin(aa0))
            p1 = (cx + sign * r_trim * math.cos(aa1), z_spring + r_trim * math.sin(aa1))
            p2 = (cx + sign * r_o * math.cos(aa1), min(ARCH_APEX_Z, z_spring + r_o * math.sin(aa1)))
            p3 = (cx + sign * r_o * math.cos(aa0), min(ARCH_APEX_Z, z_spring + r_o * math.sin(aa0)))
            pts = [p0, p1, p2, p3] if sign > 0 else [p1, p0, p3, p2]
            parts.append(
                add_extruded_xz_quad(
                    f"Arch_Voussoir_{side}_{i}",
                    pts,
                    depth_y=depth_v,
                    mat=mat_v,
                )
            )

        # Inner recessed pointed archivolt trim (4 segments per side)
        n_trim = 4
        for i in range(n_trim):
            a0 = (i / n_trim) * a_apex_in
            a1 = ((i + 1) / n_trim) * a_apex_in
            p0 = (cx + sign * r_in * math.cos(a0), z_spring + r_in * math.sin(a0))
            p1 = (cx + sign * r_in * math.cos(a1), z_spring + r_in * math.sin(a1))
            p2 = (cx + sign * (r_trim + 0.006) * math.cos(a1), z_spring + (r_trim + 0.006) * math.sin(a1))
            p3 = (cx + sign * (r_trim + 0.006) * math.cos(a0), z_spring + (r_trim + 0.006) * math.sin(a0))
            pts = [p0, p1, p2, p3] if sign > 0 else [p1, p0, p3, p2]
            parts.append(
                add_extruded_xz_quad(
                    f"Arch_InnerTrim_{side}_{i}",
                    pts,
                    depth_y=0.205,
                    mat=mats["stone_dark"],
                )
            )

    # Central pointed Gothic Keystone (hits exact Z = ARCH_APEX_Z = 0.82 m)
    a_k = a_apex_out - apex_gap
    kx_in = -c_arch + r_trim * math.cos(a_k)
    kz_in = z_spring + r_trim * math.sin(a_k)
    kx_out = -c_arch + (r_out + 0.006) * math.cos(a_k)
    kz_out = min(ARCH_APEX_Z - 0.01, z_spring + (r_out + 0.006) * math.sin(a_k))
    keystone_pts = [
        (-kx_in, kz_in),
        (0.0, z_spring + math.sqrt(max(0.0, r_trim * r_trim - c_arch * c_arch))),
        (kx_in, kz_in),
        (kx_out, kz_out),
        (0.0, ARCH_APEX_Z),
        (-kx_out, kz_out),
    ]
    parts.append(
        add_extruded_xz_quad(
            "Arch_Keystone",
            keystone_pts,
            depth_y=0.268,
            mat=mats["stone_mid"],
        )
    )

    # ------------------------------------------------------------------
    # 4. HEAVY ARCHED DARK OAK DOOR (Vertical Planks + Iron Straps + Rivets + Ring)
    # ------------------------------------------------------------------
    # 5 vertical arched-top oak planks recessed inside the gothic opening
    n_planks = 5
    door_w = w_in * 2.0 + 0.01  # slight tuck into jambs so zero light leaks
    plank_w = door_w / n_planks
    door_z0 = 0.05
    plank_gap = 0.005

    for pi in range(n_planks):
        x0 = -door_w * 0.5 + pi * plank_w + plank_gap * 0.5
        x1 = -door_w * 0.5 + (pi + 1) * plank_w - plank_gap * 0.5
        xm = (x0 + x1) * 0.5
        z_top_0 = pointed_arch_z(x0, c_arch, r_in + 0.012, z_spring)
        z_top_m = pointed_arch_z(xm, c_arch, r_in + 0.012, z_spring)
        z_top_1 = pointed_arch_z(x1, c_arch, r_in + 0.012, z_spring)
        # Subtle thickness variation per plank for handcrafted timber relief
        p_depth = 0.095 if pi % 2 == 0 else 0.088
        plank_pts = [
            (x0, door_z0),
            (x1, door_z0),
            (x1, z_top_1),
            (xm, z_top_m),
            (x0, z_top_0),
        ]
        parts.append(
            add_extruded_xz_quad(
                f"Door_Plank_{pi}",
                plank_pts,
                depth_y=p_depth,
                mat=mats["wood_dark"],
            )
        )

    # Solid dark backing core inside door seams so no gaps can show through
    backing_pts = [
        (-w_in, door_z0),
        (w_in, door_z0),
        (w_in, z_spring),
        (w_in * 0.55, pointed_arch_z(w_in * 0.55, c_arch, r_in + 0.005, z_spring)),
        (0.0, pointed_arch_z(0.0, c_arch, r_in + 0.005, z_spring)),
        (-w_in * 0.55, pointed_arch_z(-w_in * 0.55, c_arch, r_in + 0.005, z_spring)),
        (-w_in, z_spring),
    ]
    parts.append(
        add_extruded_xz_quad(
            "Door_CoreBacking",
            backing_pts,
            depth_y=0.072,
            mat=mats["wood_charred"],
        )
    )

    # Iron transverse hinge straps (2 horizontal bars, through-depth so visible both sides)
    strap_z_list = (0.19, 0.43)
    for si, sz in enumerate(strap_z_list):
        parts.append(
            add_box(
                f"Door_IronStrap_{si}",
                (w_in * 2.0 - 0.01, 0.114, 0.036),
                (0.0, 0.0, sz),
                mats["iron_dark"],
            )
        )
        # Central diamond ornamental iron plate on each strap (matching reference)
        parts.append(
            add_box(
                f"Door_IronDiamond_{si}",
                (0.068, 0.118, 0.068),
                (0.0, 0.0, sz),
                mats["iron_dark"],
                rot=(0.0, math.radians(45.0), 0.0),
            )
        )
        # Iron rivets along each strap
        for ri, rx in enumerate((-0.16, -0.08, 0.08, 0.16)):
            parts.append(
                add_box(
                    f"Door_Rivet_{si}_{ri}",
                    (0.016, 0.126, 0.016),
                    (rx, 0.0, sz),
                    mats["iron_dark"],
                )
            )

    # Heavy iron door lockplate + hanging knocker ring (on right side of door, both faces)
    lock_x = 0.125
    lock_z = 0.305
    parts.append(
        add_box(
            "Door_LockPlate",
            (0.064, 0.122, 0.088),
            (lock_x, 0.0, lock_z + 0.01),
            mats["iron_dark"],
        )
    )
    for face_name, fsign in (("F", -1.0), ("B", 1.0)):
        parts.append(
            add_ring(
                f"Door_KnockerRing_{face_name}",
                (lock_x, fsign * 0.068, lock_z - 0.014),
                major_r=0.032,
                minor_r=0.0075,
                mat=mats["iron_dark"],
                major_seg=8,
                minor_seg=4,
            )
        )

    return sk.finalize_and_ground(parts, ASSET_ID)


def get_dims(asset: bpy.types.Object) -> tuple[float, float, float]:
    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    dx = max(v.x for v in bbox) - min(v.x for v in bbox)
    dy = max(v.y for v in bbox) - min(v.y for v in bbox)
    dz = max(v.z for v in bbox) - min(v.z for v in bbox)
    return (round(dx, 4), round(dy, 4), round(dz, 4))


def main() -> None:
    sk.reset_scene()
    mats = sk.build_shared_materials()
    asset = build_interior_wall_doorway(mats)

    # Mandatory Blender pipeline from Shared Contract
    sk.polish_mesh_normals(asset, merge_dist=0.0005, auto_smooth_angle_deg=30.0)
    uv0, uv1 = sk.generate_consistent_uvs(asset, texel_scale=1.0, ao_uv_name="UVMap_AO", ao_margin=0.018)
    sk.bake_and_attach_ao(
        asset,
        ao_output_png=AO_PATH,
        resolution=1024,
        samples=24,
        distance=0.85,
        gamma=1.40,
        ao_uv_name="UVMap_AO",
        ao_strength=0.85,
    )

    # Contract validations
    tris = sk.triangle_count(asset)
    bbox = [asset.matrix_world @ Vector(c) for c in asset.bound_box]
    min_z = min(v.z for v in bbox)
    dims = get_dims(asset)
    mat_names = sorted({slot.material.name for slot in asset.material_slots if slot.material})

    print(f"[{ASSET_ID}] tris={tris} (budget<={MAX_TRIS}) dims_xyz={dims} min_z={min_z:.6f}")
    print(f"[{ASSET_ID}] uvs=({uv0}, {uv1}) materials={mat_names}")

    assert tris <= MAX_TRIS, f"{ASSET_ID} exceeded triangle budget: {tris} > {MAX_TRIS}"
    assert abs(min_z) < 1e-4, f"{ASSET_ID} not grounded at Z=0: min_z={min_z}"
    assert all(m.startswith("Mat_Outskirts_") for m in mat_names), f"Invalid material names: {mat_names}"
    assert abs(dims[0] - WALL_LENGTH_X) < 0.01, f"Unexpected X length: {dims[0]}"
    assert dims[1] <= THRESHOLD_Y + 0.01, f"Unexpected Y thickness: {dims[1]}"
    assert abs(dims[2] - ARCH_APEX_Z) < 0.015, f"Unexpected Z height: {dims[2]}"

    sk.save_blend(BLEND_PATH)
    sk.export_glb(asset, GLB_PATH)
    sk.render_preview(asset, PREVIEW_34_PATH, size=512)
    sk.render_preview_iso(asset, PREVIEW_ISO_PATH, size=512)

    glb_size = os.path.getsize(GLB_PATH)
    print(f"[{ASSET_ID}] GLB exported: {GLB_PATH} ({glb_size} bytes)")
    assert glb_size > 10_000, f"GLB unexpectedly small: {glb_size} bytes"


if __name__ == "__main__":
    main()
