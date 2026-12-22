#!/usr/bin/env python3
"""Visual QA renderer for normalized equipment GLBs in staging.

Generates in `previews/pipeline/generated/equipment_ready/qa/`:
  (a) `qa_isolated_part1.png` and `qa_isolated_part2.png`:
      All 31 isolated items (Front + 3/4 views) with name, size in KB, and
      bounding-box dimensions in meters.
  (b) `qa_handfit_samson.png` and `qa_handfit_silas.png`:
      Real hand-attachment proof mounting 9 representative items
      (`espada-curta`, `espada-longa`, `machado`, `martelo`, `escudo`,
       `arco-longo`, `besta-orc`, `grimorio`, `tocha`) onto Samson (1.37 m)
      and Silas (1.92 m) using the exact socket/transform math from
      `apps/web/src/visual/equipment/attachmentConfig.ts` and `attachEquipment.ts`,
      reading the exact glTF node hierarchy directly from each hero GLB to match
      Three.js GLTFLoader with zero Blender bone-roll distortion.
"""

from __future__ import annotations

import json
import os
import struct
import subprocess
import sys
from typing import Any

BLENDER_BIN = "/Applications/Blender.app/Contents/MacOS/Blender"
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
READY_DIR = os.path.join(REPO_ROOT, "previews", "pipeline", "generated", "equipment_ready")
HEROES_DIR = os.path.join(REPO_ROOT, "previews", "herois")
QA_DIR = os.path.join(READY_DIR, "qa")
TMP_DIR = os.path.join(QA_DIR, "_frames")

HANDFIT_ITEMS = [
    "espada-curta",
    "espada-longa",
    "machado",
    "martelo",
    "escudo",
    "arco-longo",
    "besta-orc",
    "grimorio",
    "tocha",
]

# Exact attachment configs mirrored from apps/web/src/visual/equipment/attachmentConfig.ts
HERO_SCALES = {
    "samson": 0.78,
    "silas": 1.02,
}

PRESENTATION_NODES = {
    "samson": {"Martelo"},
    "silas": {"Espada", "Arco", "Aljava"},
}

ATTACHMENT_CONFIGS: dict[str, dict[str, Any]] = {
    "espada-curta": {"boneName": "RightHand", "positionOffset": (0.005, 0.025, 0.005), "rotationOffset": (0.82, -0.1, 1.9), "scale": 1.0},
    "espada-longa": {"boneName": "RightHand", "positionOffset": (0.0, 0.028, 0.006), "rotationOffset": (0.76, 0.04, 1.92), "scale": 1.0},
    "machado": {"boneName": "RightHand", "positionOffset": (0.005, 0.025, 0.005), "rotationOffset": (0.82, -0.1, 1.9), "scale": 1.0},
    "martelo": {"boneName": "RightHand", "positionOffset": (0.0, 0.028, 0.006), "rotationOffset": (0.76, 0.04, 1.92), "scale": 1.0},
    "escudo": {"boneName": "LeftHand", "positionOffset": (-0.012, 0.028, 0.02), "rotationOffset": (-2.46, 0.85, -1.26), "scale": 1.0},
    "arco-longo": {"boneName": "LeftHand", "positionOffset": (0.0, 0.03, 0.008), "rotationOffset": (2.42, -0.3, -0.84), "scale": 1.0},
    "besta-orc": {"boneName": "RightHand", "positionOffset": (0.0, 0.025, 0.008), "rotationOffset": (1.05, -0.62, 2.05), "scale": 1.0},
    "grimorio": {"boneName": "LeftHand", "positionOffset": (0.0, 0.035, 0.015), "rotationOffset": (0.7, -0.16, -1.96), "scale": 0.92},
    "tocha": {"boneName": "LeftHand", "positionOffset": (0.0, 0.028, 0.006), "rotationOffset": (0.7, -0.16, -1.96), "scale": 1.0},
}


def _configure_render_scene(res_x: int, res_y: int, samples: int = 16) -> tuple[Any, Any]:
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 3
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("QAWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.14, 0.16, 0.20, 1.0)
        bg.inputs[1].default_value = 1.15

    lights = [
        ("Key", "AREA", (2.6, -3.2, 3.4), 220.0, 2.0, (1.0, 0.97, 0.92)),
        ("Fill", "AREA", (-2.8, -2.5, 2.0), 110.0, 2.5, (0.85, 0.92, 1.0)),
        ("Rim", "AREA", (0.2, 3.2, 2.8), 160.0, 2.0, (0.95, 0.95, 1.0)),
    ]
    for name, ltype, loc, energy, size, color in lights:
        ld = bpy.data.lights.new(name, type=ltype)
        ld.energy = energy
        ld.color = color
        if ltype == "AREA":
            ld.size = size
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        direction = (0.0 - loc[0], 0.0 - loc[1], 0.5 - loc[2])
        lo.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lo)

    cd = bpy.data.cameras.new("QACam")
    co = bpy.data.objects.new("QACam", cd)
    scene.collection.objects.link(co)
    scene.camera = co
    return scene, co


def _look_at(cam: Any, pos: tuple[float, float, float], target: tuple[float, float, float]) -> None:
    from mathutils import Vector  # type: ignore[import-not-found]

    cam.location = Vector(pos)
    direction = Vector(target) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def _world_bounds_meshes(objs: list[Any]) -> tuple[Any, Any]:
    from mathutils import Vector  # type: ignore[import-not-found]

    mn = Vector((float("inf"), float("inf"), float("inf")))
    mx = Vector((float("-inf"), float("-inf"), float("-inf")))
    for obj in objs:
        if obj.type != "MESH" or obj.hide_render:
            continue
        for v in obj.data.vertices:
            w = obj.matrix_world @ v.co
            mn.x = min(mn.x, w.x)
            mn.y = min(mn.y, w.y)
            mn.z = min(mn.z, w.z)
            mx.x = max(mx.x, w.x)
            mx.y = max(mx.y, w.y)
            mx.z = max(mx.z, w.z)
    return mn, mx


def _render_isolated_items(report_items: list[dict[str, Any]]) -> None:
    import bpy  # type: ignore[import-not-found]

    for item in report_items:
        item_id = item["id"]
        glb_path = os.path.join(READY_DIR, f"{item_id}.glb")
        scene, cam = _configure_render_scene(300, 300, samples=16)
        bpy.ops.import_scene.gltf(filepath=glb_path)
        meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        mn, mx = _world_bounds_meshes(meshes)
        center = (mn + mx) * 0.5
        size = mx - mn
        max_dim = max(size.x, size.y, size.z, 0.1)

        cam.data.type = "ORTHO"
        cam.data.ortho_scale = max_dim * 1.28

        dist = max_dim * 3.0
        _look_at(cam, (center.x, center.y - dist, center.z), (center.x, center.y, center.z))
        scene.render.filepath = os.path.join(TMP_DIR, f"iso_{item_id}_front.png")
        bpy.ops.render.render(write_still=True)

        cam.data.ortho_scale = max_dim * 1.38
        _look_at(
            cam,
            (center.x + dist * 0.65, center.y - dist * 0.72, center.z + dist * 0.38),
            (center.x, center.y, center.z),
        )
        scene.render.filepath = os.path.join(TMP_DIR, f"iso_{item_id}_34.png")
        bpy.ops.render.render(write_still=True)


def _compute_gltf_node_world_matrix(glb_path: str, target_names: list[str]) -> tuple[Any | None, str]:
    """Read exact node world matrix directly from the hero GLB JSON (glTF +Y up space),
    matching Three.js GLTFLoader / socketOrientation.test.ts without Blender bone-roll distortion.
    """
    from mathutils import Matrix, Quaternion, Vector  # type: ignore[import-not-found]

    with open(glb_path, "rb") as f:
        data = f.read()
    json_len = struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20 : 20 + json_len].decode("utf-8"))

    nodes = gltf.get("nodes", [])
    local_mats: list[Any] = []
    for n in nodes:
        if "matrix" in n:
            m_arr = n["matrix"]
            m = Matrix((
                (m_arr[0], m_arr[4], m_arr[8], m_arr[12]),
                (m_arr[1], m_arr[5], m_arr[9], m_arr[13]),
                (m_arr[2], m_arr[6], m_arr[10], m_arr[14]),
                (m_arr[3], m_arr[7], m_arr[11], m_arr[15]),
            ))
        else:
            t = n.get("translation", [0.0, 0.0, 0.0])
            r = n.get("rotation", [0.0, 0.0, 0.0, 1.0])
            s = n.get("scale", [1.0, 1.0, 1.0])
            q = Quaternion((r[3], r[0], r[1], r[2]))
            m = (
                Matrix.Translation(Vector(t))
                @ q.to_matrix().to_4x4()
                @ Matrix.Diagonal((s[0], s[1], s[2], 1.0))
            )
        local_mats.append(m)

    world_mats: dict[int, Any] = {}

    def walk(idx: int, parent_m: Any) -> None:
        wm = parent_m @ local_mats[idx]
        world_mats[idx] = wm
        for c_idx in nodes[idx].get("children", []):
            walk(c_idx, wm)

    scene_idx = gltf.get("scene", 0)
    for root_idx in gltf.get("scenes", [{}])[scene_idx].get("nodes", []):
        walk(root_idx, Matrix.Identity(4))

    for target in target_names:
        for idx, n in enumerate(nodes):
            if n.get("name") == target and idx in world_mats:
                return world_mats[idx], n["name"]
        lower = target.lower()
        for idx, n in enumerate(nodes):
            name = n.get("name", "")
            if (name.lower() == lower or name.lower().endswith(lower)) and idx in world_mats:
                return world_mats[idx], name
    return None, ""


def _render_handfit_hero(hero_id: str) -> None:
    import bpy  # type: ignore[import-not-found]
    from mathutils import Euler, Matrix  # type: ignore[import-not-found]

    hero_glb = os.path.join(HEROES_DIR, f"{hero_id}.glb")
    hero_scale = HERO_SCALES[hero_id]
    hide_names = PRESENTATION_NODES.get(hero_id, set())

    # Conversion glTF (+Y up, +Z fwd) <-> Blender (+Z up, -Y fwd)
    C = Matrix((
        (1.0, 0.0, 0.0, 0.0),
        (0.0, 0.0, -1.0, 0.0),
        (0.0, 1.0, 0.0, 0.0),
        (0.0, 0.0, 0.0, 1.0),
    ))
    C_inv = C.transposed()

    for equip_id in HANDFIT_ITEMS:
        cfg = ATTACHMENT_CONFIGS[equip_id]
        scene, cam = _configure_render_scene(380, 460, samples=16)

        bpy.ops.import_scene.gltf(filepath=hero_glb)
        hero_objs = list(bpy.context.scene.objects)
        for obj in hero_objs:
            if obj.name in hide_names:
                obj.hide_viewport = True
                obj.hide_render = True
        bpy.context.view_layer.update()

        bone_name = cfg["boneName"]
        pref_socket = (
            "RightHandSocket"
            if bone_name == "RightHand"
            else ("LeftHandSocket" if bone_name == "LeftHand" else None)
        )
        candidates = [c for c in [pref_socket, bone_name] if c]
        m_bone_g, matched_name = _compute_gltf_node_world_matrix(hero_glb, candidates)
        if m_bone_g is None:
            raise RuntimeError(f"{hero_id}: osso/socket {bone_name} nao encontrado no GLB")

        using_palm_socket = pref_socket is not None and matched_name.lower().endswith(pref_socket.lower())
        is_left = using_palm_socket and bone_name == "LeftHand"

        _, _, bone_scale_g = m_bone_g.decompose()
        sx = abs(bone_scale_g.x) if abs(bone_scale_g.x) > 1e-5 else 1.0
        sy = abs(bone_scale_g.y) if abs(bone_scale_g.y) > 1e-5 else 1.0
        sz = abs(bone_scale_g.z) if abs(bone_scale_g.z) > 1e-5 else 1.0

        palm_x = (-0.02 if is_left else 0.02) if using_palm_socket else 0.0
        palm_y = -0.004 if using_palm_socket else 0.0
        palm_z = -0.002 if using_palm_socket else 0.0
        off_scale = 0.15 if using_palm_socket else 1.0
        px, py, pz = cfg["positionOffset"]
        rx, ry, rz = cfg["rotationOffset"]
        final_scale = cfg["scale"] * hero_scale

        m_holder_g = Matrix.Translation((
            (palm_x + px * off_scale) / sx,
            (palm_y + py * off_scale) / sy,
            (palm_z + pz * off_scale) / sz,
        )) @ Matrix.Diagonal((1.0 / sx, 1.0 / sy, 1.0 / sz, 1.0))

        m_pivot_g = (
            Euler((rx, ry, rz), "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((final_scale, final_scale, final_scale, 1.0))
        )

        m_equip_g = m_bone_g @ m_holder_g @ m_pivot_g
        m_equip_b = C @ m_equip_g @ C_inv

        before_set = set(bpy.context.scene.objects)
        equip_glb = os.path.join(READY_DIR, f"{equip_id}.glb")
        bpy.ops.import_scene.gltf(filepath=equip_glb)
        equip_objs = [o for o in bpy.context.scene.objects if o not in before_set]
        equip_roots = [o for o in equip_objs if o.parent is None]
        for r in equip_roots:
            r.matrix_world = m_equip_b @ r.matrix_world
        bpy.context.view_layer.update()

        visible_meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and not o.hide_render]
        mn, mx = _world_bounds_meshes(visible_meshes)
        center = (mn + mx) * 0.5
        height = max(mx.z - mn.z, 1.2)
        width = max(mx.x - mn.x, 0.8)

        cam.data.type = "PERSP"
        cam.data.lens = 55.0
        dist = max(height * 1.65, width * 1.85)
        side_x = -0.35 * dist if bone_name == "RightHand" else 0.35 * dist
        _look_at(
            cam,
            (center.x + side_x, center.y - dist * 0.95, center.z + height * 0.14),
            (center.x, center.y, center.z),
        )
        scene.render.filepath = os.path.join(TMP_DIR, f"fit_{hero_id}_{equip_id}.png")
        bpy.ops.render.render(write_still=True)


def _load_font(size: int) -> Any:
    from PIL import ImageFont  # type: ignore[import-not-found]

    for font_path in [
        "/System/Library/Fonts/Helvetica.ttc",
        "/System/Library/Fonts/SFNS.ttf",
        "/Library/Fonts/Arial.ttf",
    ]:
        if os.path.isfile(font_path):
            try:
                return ImageFont.truetype(font_path, size)
            except OSError:
                pass
    return ImageFont.load_default()


def _compose_sheets(report_items: list[dict[str, Any]], handfit_only: bool = False) -> None:
    from PIL import Image, ImageDraw  # type: ignore[import-not-found]

    font_title = _load_font(18)
    font_label = _load_font(14)
    font_sub = _load_font(12)

    if not handfit_only:
        def make_isolated_sheet(items: list[dict[str, Any]], title: str, out_path: str) -> None:
            cols = 4
            rows = (len(items) + cols - 1) // cols
            cell_w, cell_h = 620, 355
            header_h = 48
            canvas = Image.new("RGB", (cols * cell_w, header_h + rows * cell_h), (18, 20, 26))
            draw = ImageDraw.Draw(canvas)
            draw.text((16, 13), title, fill=(245, 225, 175), font=font_title)

            for i, it in enumerate(items):
                r, c = divmod(i, cols)
                x0, y0 = c * cell_w, header_h + r * cell_h
                f_img = Image.open(os.path.join(TMP_DIR, f"iso_{it['id']}_front.png"))
                t_img = Image.open(os.path.join(TMP_DIR, f"iso_{it['id']}_34.png"))
                canvas.paste(f_img, (x0 + 8, y0 + 48))
                canvas.paste(t_img, (x0 + 312, y0 + 48))
                sz = it["bounds_gltf"]["size"]
                line1 = f"{it['id']} ({it['name']}) — {it['after_kb']:.1f} KB | {it['after_tris']} tris"
                line2 = f"alvo={it['target_length_m']:.2f}m | bounds=({sz[0]:.2f} x {sz[1]:.2f} x {sz[2]:.2f})m  [Frente | 3/4]"
                draw.text((x0 + 10, y0 + 6), line1, fill=(240, 244, 252), font=font_label)
                draw.text((x0 + 10, y0 + 25), line2, fill=(165, 185, 210), font=font_sub)
                draw.rectangle([x0 + 1, y0 + 1, x0 + cell_w - 2, y0 + cell_h - 2], outline=(52, 58, 72))

            canvas.save(out_path)
            print(f"SAVED_QA_SHEET:{out_path}", flush=True)

        make_isolated_sheet(
            report_items[:16],
            "QA Visual — 31 Equipamentos Normalizados (Parte 1/2: 1–16) | PBR glTF 2.0 + Sobel 0.55 + WebP + Draco 6",
            os.path.join(QA_DIR, "qa_isolated_part1.png"),
        )
        make_isolated_sheet(
            report_items[16:],
            "QA Visual — 31 Equipamentos Normalizados (Parte 2/2: 17–31) | PBR glTF 2.0 + Sobel 0.55 + WebP + Draco 6",
            os.path.join(QA_DIR, "qa_isolated_part2.png"),
        )

    for hero_id, label in [("samson", "Samson (1,37 m | scale=0.78)"), ("silas", "Silas (1,92 m | scale=1.02)")]:
        cols, rows = 3, 3
        cell_w, cell_h = 396, 498
        header_h = 48
        canvas = Image.new("RGB", (cols * cell_w, header_h + rows * cell_h), (18, 20, 26))
        draw = ImageDraw.Draw(canvas)
        draw.text(
            (16, 13),
            f"QA Prova de Encaixe Real na Mão — {label} | Transforms reais de attachmentConfig.ts",
            fill=(245, 225, 175),
            font=font_title,
        )
        for i, eq_id in enumerate(HANDFIT_ITEMS):
            r, c = divmod(i, cols)
            x0, y0 = c * cell_w, header_h + r * cell_h
            im = Image.open(os.path.join(TMP_DIR, f"fit_{hero_id}_{eq_id}.png"))
            canvas.paste(im, (x0 + 8, y0 + 30))
            bone = ATTACHMENT_CONFIGS[eq_id]["boneName"]
            draw.text((x0 + 10, y0 + 8), f"{eq_id}  [{bone}]", fill=(235, 240, 250), font=font_label)
            draw.rectangle([x0 + 1, y0 + 1, x0 + cell_w - 2, y0 + cell_h - 2], outline=(52, 58, 72))
        out_path = os.path.join(QA_DIR, f"qa_handfit_{hero_id}.png")
        canvas.save(out_path)
        print(f"SAVED_QA_SHEET:{out_path}", flush=True)


def main() -> int:
    os.makedirs(TMP_DIR, exist_ok=True)
    handfit_only = "--handfit-only" in sys.argv
    report_path = os.path.join(READY_DIR, "normalization_report.json")
    with open(report_path, "r", encoding="utf-8") as f:
        report = json.load(f)
    items = report["items"]

    try:
        import bpy  # noqa: F401  # type: ignore[import-not-found]
        inside_blender = True
    except ImportError:
        inside_blender = False

    if not inside_blender:
        cmd = [BLENDER_BIN, "--background", "--python", os.path.abspath(__file__)]
        if handfit_only:
            cmd.extend(["--", "--handfit-only"])
        rc = subprocess.run(cmd, check=False).returncode
        if rc != 0:
            return rc
        _compose_sheets(items, handfit_only=False)  # Always re-compose all 4 sheets with crisp Helvetica font
        return 0

    if not handfit_only:
        _render_isolated_items(items)
    _render_handfit_hero("samson")
    _render_handfit_hero("silas")
    print("DONE_BLENDER_QA_RENDERS", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
