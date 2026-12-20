#!/usr/bin/env python3
"""Headless Blender 5.3 optimizer for AI-generated 3D models targeting Three.js.

Normalizes height and pivot (centered X/Z, feet at Y=0 in glTF +Y-up space),
decimates high-poly meshes to match the archetype triangle budget while
preserving UVs/materials, caps texture resolution, and exports a compressed
.glb (Draco + WebP/JPEG).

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


def _extract_cli_args(argv: list[str]) -> list[str]:
    if "--" in argv:
        return argv[argv.index("--") + 1 :]
    return argv


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Otimiza um modelo 3D (.glb/.gltf/.obj/.fbx) no Blender 5.3 para Web/Three.js."
    )
    parser.add_argument("--input", required=True, help="Modelo de entrada (.glb/.gltf/.obj/.fbx).")
    parser.add_argument("--output", required=True, help="Arquivo .glb otimizado de saída.")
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
        "--report",
        default=None,
        help="Caminho opcional para salvar o relatório JSON de otimização.",
    )
    return parser


def _run_in_blender(args: argparse.Namespace) -> int:
    import bpy  # type: ignore[import-not-found]
    from mathutils import Vector  # type: ignore[import-not-found]

    input_path = os.path.abspath(args.input)
    output_path = os.path.abspath(args.output)
    if not os.path.isfile(input_path):
        print(f"ERRO: arquivo de entrada não encontrado: {input_path}", file=sys.stderr)
        return 2

    targets = resolve_archetype_targets(
        archetype=args.archetype,
        archetypes_path=DEFAULT_ARCHETYPES_PATH,
        target_height=args.target_height,
        max_tris=args.max_tris,
    )
    target_height: float = targets["target_height"]
    max_tris: int = targets["max_tris"]

    before_bytes = os.path.getsize(input_path)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    ext = os.path.splitext(input_path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=input_path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=input_path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=input_path)
    else:
        print(f"ERRO: formato de entrada não suportado: {ext}", file=sys.stderr)
        return 2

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
        print("ERRO: nenhuma malha (MESH) encontrada no arquivo de entrada.", file=sys.stderr)
        return 2

    # Ensure all imported meshes have evaluated modifiers cleanly applied only when safe.
    before_tris = count_tris(mesh_objs)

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

    # Decimate if above triangle budget (preserving UVs and materials).
    decimated = False
    if before_tris > max_tris:
        decimated = True
        ratio = max(0.02, min(1.0, float(max_tris) / float(before_tris)))
        for obj in mesh_objs:
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            mod = obj.modifiers.new(name="WebDecimate", type="DECIMATE")
            mod.decimate_type = "COLLAPSE"
            mod.ratio = ratio
            mod.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.context.view_layer.update()

    # Cap embedded texture resolution while keeping aspect ratio.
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

    # Recompute final stats in Blender Z-up space (mapped to glTF Y-up).
    after_tris = count_tris(mesh_objs)
    final_min, final_max = compute_world_bounds(mesh_objs)
    height_m = round(float(final_max.z - final_min.z), 4)
    min_y_m = round(float(final_min.z), 4)

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_draco_mesh_compression_enable=not args.no_draco,
        export_draco_mesh_compression_level=int(args.draco_level),
        export_image_format=args.image_format,
        export_image_quality=int(args.image_quality),
    )

    after_bytes = os.path.getsize(output_path)
    reduction_pct = (
        round((1.0 - (after_bytes / before_bytes)) * 100.0, 2) if before_bytes > 0 else 0.0
    )

    report = {
        "input": input_path,
        "output": output_path,
        "archetype": targets["archetype"],
        "target_height_m": target_height,
        "max_tris": max_tris,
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
    }

    if args.report:
        report_path = os.path.abspath(args.report)
        os.makedirs(os.path.dirname(report_path), exist_ok=True)
        with open(report_path, "w", encoding="utf-8") as f:
            json.dump(report, f, indent=2, ensure_ascii=False)

    print(f"OPTIMIZE_REPORT:{json.dumps(report, ensure_ascii=False)}", flush=True)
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
