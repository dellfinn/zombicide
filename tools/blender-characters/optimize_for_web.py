#!/usr/bin/env python3
"""Headless Blender 5.3 optimizer and safe compressor for 3D models targeting Three.js.

Two modes:
1. Full mode (default for static pre-rig meshes): normalizes height and pivot
   (centered X/Z, feet at Y=0 in glTF +Y-up space), decimates high-poly meshes
   to match the archetype triangle budget while preserving UVs/materials, caps
   texture resolution, and exports a compressed .glb (Draco + WebP/JPEG).
2. Safe compress-only mode (`--compress-only`, or automatic when an `Armature`
   is detected): preserves 100% of rig/skin weights, animations, calibrated
   pivot, scale, and geometry topology — applies only texture capping + Draco +
   WebP/JPEG with `export_apply=False`, `export_skins=True`, `export_animations=True`.

Supports single-file (`--input`/`--output`) and batch directory (`--input-dir`
with `--output-dir` or `--in-place`) execution in a single Blender session.
Can be invoked either directly with `python3` (automatically delegates to
Blender 5.3 headless) or inside Blender via `--background --python`.
Pure helper functions are importable without `bpy`.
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
DEFAULT_ARCHETYPES_PATH = os.path.join(SCRIPT_DIR, "archetypes.json")
DEFAULT_MAX_TRIS = 25000
DEFAULT_TARGET_HEIGHT = 1.75


def resolve_archetype_targets(
    archetype: str | None,
    archetypes_path: str = DEFAULT_ARCHETYPES_PATH,
    target_height: float | None = None,
    max_tris: int | None = None,
) -> dict[str, Any]:
    """Resolve target height (meters) and triangle budget from archetypes.json."""
    resolved_height = target_height
    resolved_max_tris = max_tris
    matched_archetype = None

    if archetype:
        with open(archetypes_path, "r", encoding="utf-8") as f:
            doc = json.load(f)
        archetypes = doc.get("archetypes", {})
        if archetype not in archetypes:
            valid = ", ".join(sorted(archetypes.keys()))
            raise ValueError(f"Arquétipo desconhecido '{archetype}'. Válidos: {valid}")
        spec = archetypes[archetype]
        matched_archetype = archetype
        if resolved_height is None:
            h_min, h_max = spec["heightRangeMeters"]
            resolved_height = round((float(h_min) + float(h_max)) / 2.0, 4)
        if resolved_max_tris is None:
            resolved_max_tris = int(spec["polyBudget"]["recommendedMaxTris"])

    if resolved_height is None:
        resolved_height = DEFAULT_TARGET_HEIGHT
    if resolved_max_tris is None:
        resolved_max_tris = DEFAULT_MAX_TRIS

    if resolved_height <= 0:
        raise ValueError(f"target_height deve ser > 0, recebido: {resolved_height}")
    if resolved_max_tris <= 0:
        raise ValueError(f"max_tris deve ser > 0, recebido: {resolved_max_tris}")

    return {
        "archetype": matched_archetype,
        "target_height": float(resolved_height),
        "max_tris": int(resolved_max_tris),
    }


def is_protected_detail_vertex(
    x: float,
    z: float,
    min_z: float,
    total_h: float,
    total_w: float,
    preserve_head: bool = True,
    preserve_hands: bool = True,
) -> bool:
    """Pure helper: classify whether a vertex lies in head/face or A-pose hand/finger zones."""
    if total_h <= 1e-6 or total_w <= 1e-6:
        return False
    z_rel = (z - min_z) / total_h
    x_rel = abs(x) / total_w
    if preserve_head and z_rel >= 0.78 and x_rel <= 0.25:
        return True
    if preserve_hands and 0.30 <= z_rel <= 0.68 and x_rel >= 0.30:
        return True
    return False


def select_small_island_faces(island_face_counts: list[int], min_ratio: float) -> list[int]:
    """Pure helper: return indices of disconnected islands smaller than min_ratio of total faces."""
    if min_ratio <= 0.0 or len(island_face_counts) <= 1:
        return []
    total = sum(island_face_counts)
    if total <= 0:
        return []
    largest_idx = max(range(len(island_face_counts)), key=lambda i: island_face_counts[i])
    return [
        i
        for i, count in enumerate(island_face_counts)
        if i != largest_idx and (count / total) < min_ratio
    ]


def smooth_luma_grid(luma: Any, passes: int = 1) -> Any:
    """Pure helper: apply a lightweight 3x3 box-blur pass to suppress painterly noise before Sobel."""
    import numpy as np  # type: ignore[import-not-found]

    out = np.asarray(luma, dtype=np.float32)
    for _ in range(max(0, int(passes))):
        out = (
            out
            + np.roll(out, 1, axis=0)
            + np.roll(out, -1, axis=0)
            + np.roll(out, 1, axis=1)
            + np.roll(out, -1, axis=1)
            + np.roll(np.roll(out, 1, axis=0), 1, axis=1)
            + np.roll(np.roll(out, 1, axis=0), -1, axis=1)
            + np.roll(np.roll(out, -1, axis=0), 1, axis=1)
            + np.roll(np.roll(out, -1, axis=0), -1, axis=1)
        ) / 9.0
    return out


def should_use_safe_compress_mode(
    compress_only: bool,
    has_armature: bool,
    force_destructive_rig: bool = False,
) -> tuple[bool, bool]:
    """Pure helper: decide whether to run non-destructive compress-only mode.

    Returns `(safe_compress, auto_protected_armature)`.
    - If `compress_only` is True, always runs safe mode.
    - If `has_armature` is True and `force_destructive_rig` is False, automatically
      switches to safe mode to avoid corrupting bone weights, skinning, or animations.
    """
    if compress_only:
        return True, False
    if has_armature and not force_destructive_rig:
        return True, True
    return False, False


def resolve_io_pairs(args: argparse.Namespace) -> list[tuple[str, str]]:
    """Pure helper: resolve (input_path, output_path) pairs from single-file or batch CLI args."""
    has_single = bool(getattr(args, "input", None))
    has_dir = bool(getattr(args, "input_dir", None))
    if has_single == has_dir:
        raise ValueError("Informe exatamente um de --input ou --input-dir.")

    in_place = bool(getattr(args, "in_place", False))
    if has_single:
        in_path = os.path.abspath(args.input)
        if in_place:
            out_path = in_path
        elif getattr(args, "output", None):
            out_path = os.path.abspath(args.output)
        else:
            raise ValueError("Informe --output ou --in-place ao usar --input.")
        return [(in_path, out_path)]

    in_dir = os.path.abspath(args.input_dir)
    if not os.path.isdir(in_dir):
        raise FileNotFoundError(f"Diretório de entrada não encontrado: {in_dir}")
    out_dir_arg = getattr(args, "output_dir", None)
    if not in_place and not out_dir_arg:
        raise ValueError("Informe --output-dir ou --in-place ao usar --input-dir.")
    out_dir = in_dir if in_place else os.path.abspath(out_dir_arg)

    pairs: list[tuple[str, str]] = []
    for entry in sorted(os.listdir(in_dir)):
        if entry.startswith(".") or entry.endswith(".tmp.glb"):
            continue
        ext = os.path.splitext(entry)[1].lower()
        if ext not in (".glb", ".gltf"):
            continue
        src = os.path.join(in_dir, entry)
        if not os.path.isfile(src):
            continue
        dst_name = entry if ext == ".glb" else f"{os.path.splitext(entry)[0]}.glb"
        pairs.append((src, os.path.join(out_dir, dst_name)))
    return pairs


def _extract_cli_args(argv: list[str]) -> list[str]:
    if "--" in argv:
        return argv[argv.index("--") + 1 :]
    return argv


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Otimiza ou comprime com segurança modelos 3D (.glb/.gltf/.obj/.fbx) no Blender 5.3 para Web/Three.js."
    )
    parser.add_argument("--input", default=None, help="Modelo de entrada (.glb/.gltf/.obj/.fbx).")
    parser.add_argument("--output", default=None, help="Arquivo .glb otimizado de saída.")
    parser.add_argument(
        "--input-dir",
        default=None,
        help="Diretório com arquivos .glb/.gltf para processar em lote na mesma sessão do Blender.",
    )
    parser.add_argument(
        "--output-dir",
        default=None,
        help="Diretório de saída para --input-dir (omitir se usar --in-place).",
    )
    parser.add_argument(
        "--in-place",
        action="store_true",
        help="Sobrescreve o(s) arquivo(s) de entrada atomicamente via arquivo temporário.",
    )
    parser.add_argument(
        "--compress-only",
        action="store_true",
        help="Modo seguro não-destrutivo: preserva rig/animações, pivô, escala e topologia; aplica apenas Draco + WebP + teto de textura.",
    )
    parser.add_argument(
        "--force-destructive-rig",
        action="store_true",
        help="Permite rodar reescala/Decimate/export_apply=True mesmo quando uma Armature é detectada (use apenas se souber o que está fazendo).",
    )
    parser.add_argument(
        "--archetype",
        default=None,
        help="Arquétipo em tools/blender-characters/archetypes.json (define altura e tris).",
    )
    parser.add_argument(
        "--target-height",
        type=float,
        default=None,
        help="Altura alvo em metros (sobrescreve o ponto médio do arquétipo).",
    )
    parser.add_argument(
        "--max-tris",
        type=int,
        default=None,
        help="Orçamento máximo de triângulos (sobrescreve recommendedMaxTris do arquétipo).",
    )
    parser.add_argument(
        "--rotate-y",
        type=float,
        default=0.0,
        help="Rotação horizontal em graus no eixo Y do glTF (mapeado para Z no Blender).",
    )
    parser.add_argument(
        "--max-texture-size",
        type=int,
        default=1024,
        help="Dimensão máxima de textura em pixels (padrão: 1024).",
    )
    parser.add_argument(
        "--image-format",
        choices=["WEBP", "JPEG", "AUTO"],
        default="WEBP",
        help="Formato de compressão de texturas no glTF (padrão: WEBP).",
    )
    parser.add_argument(
        "--image-quality",
        type=int,
        default=85,
        help="Qualidade de compressão de imagem 0-100 (padrão: 85).",
    )
    parser.add_argument(
        "--draco-level",
        type=int,
        default=6,
        help="Nível de compressão Draco 0-10 (padrão: 6).",
    )
    parser.add_argument(
        "--no-draco",
        action="store_true",
        help="Desativa compressão de malha Draco na exportação.",
    )
    parser.add_argument(
        "--flat-shading",
        action="store_true",
        help="Mantém sombreamento plano (por padrão aplica smooth shading para malhas orgânicas).",
    )
    parser.add_argument(
        "--no-preserve-head-detail",
        action="store_true",
        help="Desativa a proteção de densidade de vértices na região da cabeça/olhos durante a decimação.",
    )
    parser.add_argument(
        "--no-preserve-hand-detail",
        action="store_true",
        help="Desativa a proteção de densidade de vértices nas mãos/dedos durante a decimação.",
    )
    parser.add_argument(
        "--no-clean-mesh",
        action="store_true",
        help="Desativa limpeza bmesh (merge-by-distance e remoção de ilhas) antes da decimação.",
    )
    parser.add_argument(
        "--recalc-normals",
        action="store_true",
        help="Força bmesh.ops.recalc_face_normals (DESATIVADO por padrão: em malhas não-manifold de IA pode inverter faces finas e abrir buracos no Three.js FrontSide).",
    )
    parser.add_argument(
        "--remove-small-islands-ratio",
        type=float,
        default=0.0015,
        help="Remove ilhas desconectadas menores que esta fração do total de faces (padrão: 0.0015; 0 desativa).",
    )
    parser.add_argument(
        "--normal-map-strength",
        type=float,
        default=0.0,
        help="Força do Normal Map Sobel gerado automaticamente a partir do albedo quando o material ainda não possui Normal Map (ex.: 0.55; 0 desativa).",
    )
    parser.add_argument(
        "--normal-map-smooth",
        type=int,
        default=1,
        help="Passadas de suavização 3x3 antes do Sobel para evitar ruído de pincelada (padrão: 1).",
    )
    parser.add_argument(
        "--report",
        default=None,
        help="Caminho opcional para salvar o relatório JSON de otimização.",
    )
    return parser


def _reset_scene_for_import() -> None:
    import bpy  # type: ignore[import-not-found]

    if bpy.app.background:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        return

    # In GUI / MCP timer contexts, read_factory_settings drops active VIEW_3D context.
    # Purging datablocks keeps the window/area context intact for glTF import/export.
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for store in (
        bpy.data.meshes,
        bpy.data.armatures,
        bpy.data.actions,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.textures,
        bpy.data.cameras,
        bpy.data.lights,
    ):
        for item in list(store):
            if getattr(item, "name", "") in ("Render Result", "Viewer Node"):
                continue
            try:
                store.remove(item)
            except RuntimeError:
                pass


def _get_view3d_override_kwargs() -> dict[str, Any]:
    import bpy  # type: ignore[import-not-found]

    wm = getattr(bpy.context, "window_manager", None)
    if wm is None:
        return {}
    for win in wm.windows:
        for area in win.screen.areas:
            if area.type == "VIEW_3D":
                region = next((r for r in area.regions if r.type == "WINDOW"), None)
                if region is not None:
                    return {
                        "window": win,
                        "screen": win.screen,
                        "area": area,
                        "region": region,
                    }
    return {}


def _process_single_file(
    args: argparse.Namespace,
    input_path: str,
    output_path: str,
) -> dict[str, Any]:
    import contextlib
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]

    if not os.path.isfile(input_path):
        raise FileNotFoundError(f"Arquivo de entrada não encontrado: {input_path}")

    before_bytes = os.path.getsize(input_path)

    _reset_scene_for_import()
    override_kwargs = _get_view3d_override_kwargs()
    ctx_mgr = (
        bpy.context.temp_override(**override_kwargs)
        if override_kwargs
        else contextlib.nullcontext()
    )
    ext = os.path.splitext(input_path)[1].lower()
    with ctx_mgr:
        if ext in (".glb", ".gltf"):
            bpy.ops.import_scene.gltf(filepath=input_path)
        elif ext == ".obj":
            bpy.ops.wm.obj_import(filepath=input_path)
        elif ext == ".fbx":
            bpy.ops.import_scene.fbx(filepath=input_path)
        else:
            raise ValueError(f"Formato de entrada não suportado: {ext}")

    def get_mesh_objects() -> list[Any]:
        return [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]

    def get_root_objects() -> list[Any]:
        return [obj for obj in bpy.context.scene.objects if obj.parent is None]

    def count_tris(mesh_objs: list[Any]) -> int:
        depsgraph = bpy.context.evaluated_depsgraph_get()
        total = 0
        for obj in mesh_objs:
            eval_obj = obj.evaluated_get(depsgraph)
            mesh = eval_obj.to_mesh()
            try:
                mesh.calc_loop_triangles()
                total += len(mesh.loop_triangles)
            finally:
                eval_obj.to_mesh_clear()
        return total

    def compute_world_bounds(mesh_objs: list[Any]) -> tuple[Vector, Vector]:
        depsgraph = bpy.context.evaluated_depsgraph_get()
        min_v = Vector((float("inf"), float("inf"), float("inf")))
        max_v = Vector((float("-inf"), float("-inf"), float("-inf")))
        found = False
        for obj in mesh_objs:
            eval_obj = obj.evaluated_get(depsgraph)
            mesh = eval_obj.to_mesh()
            try:
                mat = obj.matrix_world
                for vert in mesh.vertices:
                    co = mat @ vert.co
                    found = True
                    min_v.x = min(min_v.x, co.x)
                    min_v.y = min(min_v.y, co.y)
                    min_v.z = min(min_v.z, co.z)
                    max_v.x = max(max_v.x, co.x)
                    max_v.y = max(max_v.y, co.y)
                    max_v.z = max(max_v.z, co.z)
            finally:
                eval_obj.to_mesh_clear()
        if not found:
            raise RuntimeError("Nenhum vértice encontrado nas malhas importadas.")
        return min_v, max_v

    mesh_objs = get_mesh_objects()
    if not mesh_objs:
        raise RuntimeError(f"Nenhuma malha (MESH) encontrada em {input_path}.")

    has_armature = any(obj.type == "ARMATURE" for obj in bpy.context.scene.objects)
    safe_compress, auto_protected = should_use_safe_compress_mode(
        compress_only=bool(args.compress_only),
        has_armature=has_armature,
        force_destructive_rig=bool(args.force_destructive_rig),
    )
    if auto_protected:
        print(
            f"AVISO: Armature detectada em {os.path.basename(input_path)} — ativando modo seguro (--compress-only) automaticamente para preservar rig, pesos e animações.",
            file=sys.stderr,
        )

    before_tris = count_tris(mesh_objs)

    targets: dict[str, Any] = {
        "archetype": None,
        "target_height": None,
        "max_tris": None,
    }
    clean_mesh = False
    removed_small_islands = 0
    removed_island_faces = 0
    preserve_head_detail = False
    preserve_hand_detail = False
    decimated = False
    generated_normal_maps = 0
    normal_map_strength = 0.0
    normal_map_smooth = 0

    if not safe_compress:
        targets = resolve_archetype_targets(
            archetype=args.archetype,
            archetypes_path=DEFAULT_ARCHETYPES_PATH,
            target_height=args.target_height,
            max_tris=args.max_tris,
        )
        target_height: float = targets["target_height"]
        max_tris: int = targets["max_tris"]

        # Rotate around Blender Z axis (maps to glTF +Y yaw).
        if abs(args.rotate_y) > 1e-6:
            rad = math.radians(args.rotate_y)
            for root in get_root_objects():
                root.rotation_mode = "XYZ"
                root.rotation_euler.z += rad
            bpy.context.view_layer.update()

        # Apply rotation/scale via uniform transform around world origin before grounding.
        min_v, max_v = compute_world_bounds(mesh_objs)
        current_height = max_v.z - min_v.z
        if current_height <= 1e-6:
            raise RuntimeError(f"Altura inválida da malha importada: {current_height}")

        scale_factor = target_height / current_height
        for root in get_root_objects():
            root.location = root.location * scale_factor
            root.scale = root.scale * scale_factor
        bpy.context.view_layer.update()

        # Ground min Z = 0 and center X/Y at origin (glTF: centered X/Z, feet at Y=0).
        min_v, max_v = compute_world_bounds(mesh_objs)
        center_x = (min_v.x + max_v.x) * 0.5
        center_y = (min_v.y + max_v.y) * 0.5
        offset = Vector((-center_x, -center_y, -min_v.z))
        for root in get_root_objects():
            root.location = root.location + offset
        bpy.context.view_layer.update()

        # Optional mesh cleanup before decimation (fixes non-manifold seams, stray floating AI islands, and normals).
        clean_mesh = not args.no_clean_mesh
        small_island_ratio = max(0.0, float(args.remove_small_islands_ratio))
        if clean_mesh:
            import bmesh  # type: ignore[import-not-found]

            for obj in mesh_objs:
                bm = bmesh.new()
                try:
                    bm.from_mesh(obj.data)
                    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002)
                    if small_island_ratio > 0.0 and len(bm.faces) > 0:
                        bm.faces.ensure_lookup_table()
                        visited: set[int] = set()
                        islands: list[list[Any]] = []
                        for face in bm.faces:
                            if face.index in visited:
                                continue
                            comp: list[Any] = []
                            stack = [face]
                            visited.add(face.index)
                            while stack:
                                cur = stack.pop()
                                comp.append(cur)
                                for edge in cur.edges:
                                    for adj in edge.link_faces:
                                        if adj.index not in visited:
                                            visited.add(adj.index)
                                            stack.append(adj)
                            islands.append(comp)
                        drop_indices = select_small_island_faces(
                            [len(c) for c in islands], small_island_ratio
                        )
                        if drop_indices:
                            drop_faces = [f for idx in drop_indices for f in islands[idx]]
                            removed_small_islands += len(drop_indices)
                            removed_island_faces += len(drop_faces)
                            bmesh.ops.delete(bm, geom=drop_faces, context="FACES")
                    if getattr(args, "recalc_normals", False):
                        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
                    bm.to_mesh(obj.data)
                    obj.data.update()
                finally:
                    bm.free()

        # Decimate if above triangle budget (preserving UVs, materials, head/eyes, and A-pose hands/fingers).
        preserve_head_detail = not args.no_preserve_head_detail
        preserve_hand_detail = not args.no_preserve_hand_detail
        preserve_any_detail = preserve_head_detail or preserve_hand_detail
        if before_tris > max_tris:
            decimated = True
            pre_min, pre_max = compute_world_bounds(mesh_objs)
            total_h = max(1e-4, float(pre_max.z - pre_min.z))
            total_w = max(1e-4, float(pre_max.x - pre_min.x))
            pre_min_z = float(pre_min.z)

            total_verts = 0
            protected_verts = 0
            if preserve_any_detail:
                for obj in mesh_objs:
                    mat = obj.matrix_world
                    for v in obj.data.vertices:
                        total_verts += 1
                        wco = mat @ v.co
                        if is_protected_detail_vertex(
                            wco.x,
                            wco.z,
                            pre_min_z,
                            total_h,
                            total_w,
                            preserve_head=preserve_head_detail,
                            preserve_hands=preserve_hand_detail,
                        ):
                            protected_verts += 1

            est_protected_tris = before_tris * (
                float(protected_verts) / float(max(1, total_verts))
            )
            use_detail_group = (
                preserve_any_detail
                and protected_verts > 0
                and total_verts > protected_verts
                and est_protected_tris < (max_tris * 0.55)
            )
            if use_detail_group:
                est_body_tris = max(1.0, float(before_tris) - est_protected_tris)
                ratio = max(
                    0.05, min(1.0, (float(max_tris) - est_protected_tris) / est_body_tris)
                )
            else:
                ratio = max(0.02, min(1.0, float(max_tris) / float(before_tris)))

            for obj in mesh_objs:
                protect_vg = None
                if use_detail_group:
                    mat = obj.matrix_world
                    detail_indices = [
                        v.index
                        for v in obj.data.vertices
                        if is_protected_detail_vertex(
                            (mat @ v.co).x,
                            (mat @ v.co).z,
                            pre_min_z,
                            total_h,
                            total_w,
                            preserve_head=preserve_head_detail,
                            preserve_hands=preserve_hand_detail,
                        )
                    ]
                    if 0 < len(detail_indices) < len(obj.data.vertices):
                        protect_vg = obj.vertex_groups.new(name="_DetailProtect")
                        protect_vg.add(detail_indices, 1.0, "REPLACE")

                bpy.ops.object.select_all(action="DESELECT")
                obj.select_set(True)
                bpy.context.view_layer.objects.active = obj
                mod = obj.modifiers.new(name="WebDecimate", type="DECIMATE")
                mod.decimate_type = "COLLAPSE"
                mod.ratio = ratio
                mod.use_collapse_triangulate = True
                if protect_vg is not None:
                    mod.vertex_group = protect_vg.name
                    mod.invert_vertex_group = True
                bpy.ops.object.modifier_apply(modifier=mod.name)

                if protect_vg is not None:
                    vg_ref = obj.vertex_groups.get("_DetailProtect")
                    if vg_ref is not None:
                        obj.vertex_groups.remove(vg_ref)
            bpy.context.view_layer.update()

        # Apply smooth shading by default for organic sculpts (reduces faceted look after decimation).
        if not args.flat_shading:
            for obj in mesh_objs:
                mesh = obj.data
                if mesh and len(mesh.polygons) > 0:
                    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
                    mesh.update()

    # Cap embedded texture resolution while keeping aspect ratio (safe in both modes).
    resized_textures = 0
    max_tex = int(args.max_texture_size)
    if max_tex > 0:
        for img in bpy.data.images:
            if img.name in ("Render Result", "Viewer Node"):
                continue
            w, h = img.size[0], img.size[1]
            if w <= 0 or h <= 0:
                continue
            if w > max_tex or h > max_tex:
                scale = float(max_tex) / float(max(w, h))
                new_w = max(1, int(round(w * scale)))
                new_h = max(1, int(round(h * scale)))
                img.scale(new_w, new_h)
                try:
                    img.pack()
                except RuntimeError:
                    pass
                resized_textures += 1

    if not safe_compress:

        def _find_base_color_image(sock: Any, hops: int = 2) -> Any:
            if sock is None or not sock.is_linked or hops < 0:
                return None
            from_node = sock.links[0].from_node
            if from_node.type == "TEX_IMAGE" and from_node.image is not None:
                return from_node.image
            if from_node.type in ("MIX", "MIX_RGB", "HUE_SAT", "BRIGHTCONTRAST"):
                for inp in from_node.inputs:
                    if inp.is_linked and inp.type == "RGBA":
                        found = _find_base_color_image(inp, hops - 1)
                        if found is not None:
                            return found
            return None

        def _generate_sobel_normal_maps(strength: float, smooth_passes: int = 1) -> int:
            import numpy as np  # type: ignore[import-not-found]

            created_count = 0
            for mat in bpy.data.materials:
                if not (mat.use_nodes and mat.node_tree):
                    continue
                nodes = mat.node_tree.nodes
                links = mat.node_tree.links
                bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf is None:
                    continue
                normal_input = bsdf.inputs.get("Normal")
                base_input = bsdf.inputs.get("Base Color")
                if normal_input is None or base_input is None or normal_input.is_linked:
                    continue
                src_img = _find_base_color_image(base_input)
                if src_img is None or src_img.name in ("Render Result", "Viewer Node"):
                    continue
                w, h = int(src_img.size[0]), int(src_img.size[1])
                if w <= 1 or h <= 1:
                    continue

                px = np.array(src_img.pixels[:], dtype=np.float32).reshape((h, w, 4))
                rgb = px[..., :3]
                luma = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
                if smooth_passes > 0:
                    luma = smooth_luma_grid(luma, passes=smooth_passes)

                gx = (np.roll(luma, -1, axis=1) - np.roll(luma, 1, axis=1)) * 2.5
                gy = (np.roll(luma, -1, axis=0) - np.roll(luma, 1, axis=0)) * 2.5
                nx = -gx * 2.2
                ny = -gy * 2.2
                nz = np.ones_like(luma)
                length = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6

                norm_rgba = np.ones((h, w, 4), dtype=np.float32)
                norm_rgba[..., 0] = np.clip((nx / length) * 0.5 + 0.5, 0.0, 1.0)
                norm_rgba[..., 1] = np.clip((ny / length) * 0.5 + 0.5, 0.0, 1.0)
                norm_rgba[..., 2] = np.clip((nz / length) * 0.5 + 0.5, 0.0, 1.0)

                nrm_img_name = f"_SobelNorm_{created_count}"
                nrm_img = bpy.data.images.new(nrm_img_name, width=w, height=h, alpha=False)
                nrm_img.colorspace_settings.name = "Non-Color"
                nrm_img.pixels.foreach_set(norm_rgba.ravel())
                nrm_img.pack()

                tex_node = nodes.new(type="ShaderNodeTexImage")
                tex_node.name = f"_SobelNormTex_{created_count}"
                tex_node.image = nrm_img
                nrm_node = nodes.new(type="ShaderNodeNormalMap")
                nrm_node.name = f"_SobelNormMap_{created_count}"
                nrm_node.inputs["Strength"].default_value = float(strength)

                links.new(tex_node.outputs["Color"], nrm_node.inputs["Color"])
                links.new(nrm_node.outputs["Normal"], normal_input)
                created_count += 1
            return created_count

        normal_map_strength = float(args.normal_map_strength)
        normal_map_smooth = max(0, int(args.normal_map_smooth))
        generated_normal_maps = (
            _generate_sobel_normal_maps(normal_map_strength, smooth_passes=normal_map_smooth)
            if normal_map_strength > 0.0
            else 0
        )

    # Recompute final stats in Blender Z-up space (mapped to glTF Y-up).
    after_tris = count_tris(mesh_objs)
    final_min, final_max = compute_world_bounds(mesh_objs)
    height_m = round(float(final_max.z - final_min.z), 4)
    min_y_m = round(float(final_min.z), 4)

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    atomic_replace = os.path.abspath(output_path) == os.path.abspath(input_path)
    export_target = f"{output_path}.tmp.glb" if atomic_replace else output_path
    try:
        export_ctx = (
            bpy.context.temp_override(**override_kwargs)
            if override_kwargs
            else contextlib.nullcontext()
        )
        with export_ctx:
            bpy.ops.export_scene.gltf(
                filepath=export_target,
                export_format="GLB",
                export_yup=True,
                export_apply=not safe_compress,
                export_animations=True,
                export_skins=True,
                export_draco_mesh_compression_enable=not args.no_draco,
                export_draco_mesh_compression_level=int(args.draco_level),
                export_image_format=args.image_format,
                export_image_quality=int(args.image_quality),
            )
        if atomic_replace:
            os.replace(export_target, output_path)
    except Exception:
        if atomic_replace and os.path.exists(export_target):
            try:
                os.remove(export_target)
            except OSError:
                pass
        raise

    after_bytes = os.path.getsize(output_path)
    reduction_pct = (
        round((1.0 - (after_bytes / before_bytes)) * 100.0, 2) if before_bytes > 0 else 0.0
    )

    return {
        "input": input_path,
        "output": output_path,
        "mode": "compress-only" if safe_compress else "full",
        "has_armature": has_armature,
        "auto_protected_armature": auto_protected,
        "archetype": targets["archetype"],
        "target_height_m": targets["target_height"],
        "max_tris": targets["max_tris"],
        "before_tris": before_tris,
        "after_tris": after_tris,
        "decimated": decimated,
        "before_bytes": before_bytes,
        "after_bytes": after_bytes,
        "reduction_pct": reduction_pct,
        "height_m": height_m,
        "min_y_m": min_y_m,
        "resized_textures": resized_textures,
        "draco": not args.no_draco,
        "draco_level": int(args.draco_level),
        "image_format": args.image_format,
        "image_quality": int(args.image_quality),
        "preserve_head_detail": preserve_head_detail,
        "preserve_hand_detail": preserve_hand_detail,
        "clean_mesh": clean_mesh,
        "removed_small_islands": removed_small_islands,
        "removed_island_faces": removed_island_faces,
        "generated_normal_maps": generated_normal_maps,
        "normal_map_strength": normal_map_strength,
        "normal_map_smooth": normal_map_smooth,
    }


def _run_in_blender(args: argparse.Namespace) -> int:
    try:
        pairs = resolve_io_pairs(args)
    except (ValueError, FileNotFoundError) as exc:
        print(f"ERRO: {exc}", file=sys.stderr)
        return 2

    if not pairs:
        print("AVISO: nenhum arquivo .glb/.gltf encontrado para processar.", file=sys.stderr)
        return 0

    reports: list[dict[str, Any]] = []
    for input_path, output_path in pairs:
        try:
            report = _process_single_file(args, input_path, output_path)
        except Exception as exc:
            print(f"ERRO ao processar {input_path}: {exc}", file=sys.stderr)
            return 2
        reports.append(report)
        print(f"OPTIMIZE_REPORT:{json.dumps(report, ensure_ascii=False)}", flush=True)

    if args.report:
        report_path = os.path.abspath(args.report)
        os.makedirs(os.path.dirname(report_path), exist_ok=True)
        payload: Any = reports[0] if len(reports) == 1 and args.input else reports
        with open(report_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)

    return 0


def main(argv: list[str] | None = None) -> int:
    raw_argv = _extract_cli_args(sys.argv[1:] if argv is None else argv)

    # Check whether we are already running inside Blender.
    try:
        import bpy  # noqa: F401  # type: ignore[import-not-found]
        inside_blender = True
    except ImportError:
        inside_blender = False

    if not inside_blender:
        if not os.path.isfile(BLENDER_BIN):
            print(f"ERRO: Blender não encontrado em {BLENDER_BIN}", file=sys.stderr)
            return 2
        cmd = [
            BLENDER_BIN,
            "--background",
            "--python",
            os.path.abspath(__file__),
            "--",
            *raw_argv,
        ]
        completed = subprocess.run(cmd, check=False)
        return completed.returncode

    parser = build_parser()
    args = parser.parse_args(raw_argv)
    return _run_in_blender(args)


if __name__ == "__main__":
    sys.exit(main())
