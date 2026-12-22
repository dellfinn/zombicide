#!/usr/bin/env python3
"""Headless Blender 5.3 extractor for Hand-BMC caches + automated grip validation.

Eliminates manual `/tmp/` cache preparation by extracting directly from hero &
equipment GLBs:
  - /tmp/hero_hand_verts.json   (rest-space hand vertices + bone weights in glTF Y-up)
  - /tmp/hero_hand_edges.json   (hand mesh edges for stretch/distortion validation)
  - /tmp/hero_15bone_defs.json  (15-bone hand hierarchy local TRS for build-15bone-hand-poses.mjs)
  - /tmp/equip_meshes.json      (exact triangle meshes for SDF grip validation)

With `--validate`, immediately executes `node scripts/validate-hand-grip.mjs` and
propagates its exit code so any AI or CI gate gets deterministic PASS/FAIL output.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from typing import Any

BLENDER_BIN = "/Applications/Blender.app/Contents/MacOS/Blender"
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))

DEFAULT_HEROES = ["baldric", "ann", "silas", "nelly", "samson", "clovis"]
DEFAULT_EQUIPMENTS = ["grimorio-azul", "espada", "arco-curto", "adaga", "martelo"]
DIGITS = ("Index", "Middle", "Ring", "Pinky", "Thumb")

DEFAULT_VERT_CACHE = "/tmp/hero_hand_verts.json"
DEFAULT_EDGE_CACHE = "/tmp/hero_hand_edges.json"
DEFAULT_DEFS_CACHE = "/tmp/hero_15bone_defs.json"
DEFAULT_EQUIP_CACHE = "/tmp/equip_meshes.json"


def _extract_cli_args(argv: list[str]) -> list[str]:
    if "--" in argv:
        return argv[argv.index("--") + 1 :]
    return argv


def parse_csv_list(raw: str) -> list[str]:
    return [item.strip() for item in raw.split(",") if item.strip()]


def blender_to_gltf_vec3(v: tuple[float, float, float]) -> list[float]:
    """Convert Blender Z-up (+Y back, +Z up) coordinates to glTF Y-up (+Y up, +Z front)."""
    return [round(float(v[0]), 6), round(float(v[2]), 6), round(float(-v[1]), 6)]


def classify_hand_side(bone_names: list[str]) -> str | None:
    """Return 'left' or 'right' if any weight belongs to a hand/finger/lowerarm bone."""
    has_left = False
    has_right = False
    for name in bone_names:
        low = name.lower()
        if any(k in low for k in ("hand", "finger", "thumb", "index", "middle", "ring", "pinky", "lowerarm")):
            if low.startswith("left"):
                has_left = True
            elif low.startswith("right"):
                has_right = True
    if has_left and not has_right:
        return "left"
    if has_right and not has_left:
        return "right"
    return None


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Extrai caches Hand-BMC via Blender 5.3 e opcionalmente executa validate-hand-grip.mjs."
    )
    parser.add_argument(
        "--heroes",
        default=",".join(DEFAULT_HEROES),
        help="Lista CSV de heróis em previews/herois/ (padrão: os 6 heróis).",
    )
    parser.add_argument(
        "--equipments",
        default=",".join(DEFAULT_EQUIPMENTS),
        help="Lista CSV de equipamentos em previews/equipamentos/.",
    )
    parser.add_argument("--heroes-dir", default=os.path.join(REPO_ROOT, "previews", "herois"))
    parser.add_argument("--equip-dir", default=os.path.join(REPO_ROOT, "previews", "equipamentos"))
    parser.add_argument("--vert-cache", default=DEFAULT_VERT_CACHE)
    parser.add_argument("--edge-cache", default=DEFAULT_EDGE_CACHE)
    parser.add_argument("--defs-cache", default=DEFAULT_DEFS_CACHE)
    parser.add_argument("--equip-cache", default=DEFAULT_EQUIP_CACHE)
    parser.add_argument(
        "--validate",
        action="store_true",
        help="Executa `node scripts/validate-hand-grip.mjs` após extrair os caches.",
    )
    parser.add_argument(
        "--validate-json",
        action="store_true",
        help="Repassa `--json` para `validate-hand-grip.mjs`.",
    )
    return parser


def _run_in_blender(args: argparse.Namespace) -> int:
    import bpy  # type: ignore[import-not-found]
    from mathutils import Matrix  # type: ignore[import-not-found]

    heroes = parse_csv_list(args.heroes)
    equipments = parse_csv_list(args.equipments)

    vert_cache: dict[str, dict[str, list[dict[str, Any]]]] = {}
    edge_cache: dict[str, dict[str, list[Any]]] = {}
    defs_cache: dict[str, dict[str, dict[str, Any]]] = {}

    for hero in heroes:
        glb_path = os.path.join(os.path.abspath(args.heroes_dir), f"{hero}.glb")
        if not os.path.isfile(glb_path):
            print(f"[extract-hands] Aviso: GLB ausente: {glb_path}", file=sys.stderr)
            continue

        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=glb_path)

        armature = next((o for o in bpy.context.scene.objects if o.type == "ARMATURE"), None)
        meshes = [
            o
            for o in bpy.context.scene.objects
            if o.type == "MESH" and o.name not in ("Base", "Icosphere")
        ]

        hero_verts: dict[str, list[dict[str, Any]]] = {"left": [], "right": []}
        hero_edges: dict[str, list[Any]] = {"left": [], "right": []}

        for m in meshes:
            vg_names = {vg.index: vg.name for vg in m.vertex_groups}
            mw = m.matrix_world
            v_side: dict[int, str] = {}
            v_info: dict[int, tuple[list[float], dict[str, float]]] = {}

            for v in m.data.vertices:
                wmap: dict[str, float] = {}
                for g in v.groups:
                    if g.weight > 1e-4:
                        bname = vg_names.get(g.group)
                        if bname:
                            wmap[bname] = round(float(g.weight), 5)
                if not wmap:
                    continue
                side = classify_hand_side(list(wmap.keys()))
                if side is None:
                    continue
                # Include vertices with meaningful hand/finger influence (skip pure elbow/upper-forearm)
                hand_w = sum(
                    val
                    for bn, val in wmap.items()
                    if any(k in bn.lower() for k in ("hand", "finger", "thumb", "index", "middle", "ring", "pinky"))
                )
                if hand_w < 0.05:
                    continue
                wco = mw @ v.co
                pt = blender_to_gltf_vec3((wco.x, wco.y, wco.z))
                hero_verts[side].append({"p": pt, "w": wmap})
                v_side[v.index] = side
                v_info[v.index] = (pt, wmap)

            for e in m.data.edges:
                i0, i1 = int(e.vertices[0]), int(e.vertices[1])
                s0 = v_side.get(i0)
                if s0 is None or s0 != v_side.get(i1):
                    continue
                p0, w0 = v_info[i0]
                p1, w1 = v_info[i1]
                dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
                rest_len = (dx * dx + dy * dy + dz * dz) ** 0.5
                if rest_len > 1e-5:
                    hero_edges[s0].append([p0, p1, round(rest_len, 6), w0, w1])

        vert_cache[hero] = hero_verts
        edge_cache[hero] = hero_edges

        # Extract 15-bone hand definitions from the glTF JSON chunk directly for exact node TRS
        with open(glb_path, "rb") as f:
            raw = f.read()
        jlen = int.from_bytes(raw[12:16], "little")
        gltf = json.loads(raw[20 : 20 + jlen].decode("utf-8"))
        nodes = gltf.get("nodes", [])
        parent_by_idx: dict[int, str] = {}
        for p_idx, n in enumerate(nodes):
            pname = n.get("name", "")
            for c_idx in n.get("children", []):
                parent_by_idx[int(c_idx)] = pname
        hero_defs: dict[str, dict[str, Any]] = {}
        for idx, n in enumerate(nodes):
            name = n.get("name", "")
            if any(
                name.startswith(f"{side}Hand{d}")
                for side in ("Left", "Right")
                for d in DIGITS
            ):
                hero_defs[name] = {
                    "parent": parent_by_idx.get(idx, f"{'Left' if name.startswith('Left') else 'Right'}Hand"),
                    "translation": n.get("translation", [0.0, 0.0, 0.0]),
                    "rotation": n.get("rotation", [0.0, 0.0, 0.0, 1.0]),
                }
        defs_cache[hero] = hero_defs
        _ = armature, Matrix

    equip_cache: dict[str, dict[str, Any]] = {}
    for eq_id in equipments:
        eq_path = os.path.join(os.path.abspath(args.equip_dir), f"{eq_id}.glb")
        if not os.path.isfile(eq_path):
            print(f"[extract-hands] Aviso: equipamento ausente: {eq_path}", file=sys.stderr)
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=eq_path)
        verts_out: list[list[float]] = []
        tris_out: list[list[int]] = []
        for obj in bpy.context.scene.objects:
            if obj.type != "MESH":
                continue
            mw = obj.matrix_world
            base_idx = len(verts_out)
            me = obj.data
            me.calc_loop_triangles()
            for v in me.vertices:
                wco = mw @ v.co
                verts_out.append(blender_to_gltf_vec3((wco.x, wco.y, wco.z)))
            for tri in me.loop_triangles:
                tris_out.append(
                    [
                        base_idx + int(tri.vertices[0]),
                        base_idx + int(tri.vertices[1]),
                        base_idx + int(tri.vertices[2]),
                    ]
                )
        equip_cache[eq_id] = {"verts": verts_out, "tris": tris_out}

    for path_out, payload in (
        (args.vert_cache, vert_cache),
        (args.edge_cache, edge_cache),
        (args.defs_cache, defs_cache),
        (args.equip_cache, equip_cache),
    ):
        os.makedirs(os.path.dirname(os.path.abspath(path_out)), exist_ok=True)
        with open(path_out, "w", encoding="utf-8") as f:
            json.dump(payload, f)

    summary = {
        "heroes_extracted": sorted(vert_cache.keys()),
        "equipments_extracted": sorted(equip_cache.keys()),
        "vert_cache": args.vert_cache,
        "edge_cache": args.edge_cache,
        "defs_cache": args.defs_cache,
        "equip_cache": args.equip_cache,
    }
    print(f"HAND_CACHES_EXTRACTED:{json.dumps(summary, ensure_ascii=False)}", flush=True)
    return 0


def main(argv: list[str] | None = None) -> int:
    raw_argv = _extract_cli_args(sys.argv[1:] if argv is None else argv)
    try:
        import bpy  # noqa: F401  # type: ignore[import-not-found]
        inside_blender = True
    except ImportError:
        inside_blender = False

    if not inside_blender:
        parser = build_parser()
        args = parser.parse_args(raw_argv)
        if not os.path.isfile(BLENDER_BIN):
            print(f"ERRO: Blender não encontrado em {BLENDER_BIN}", file=sys.stderr)
            return 2
        # Strip host-only validation flags before invoking Blender
        blender_args = [a for a in raw_argv if a not in ("--validate", "--validate-json")]
        cmd = [
            BLENDER_BIN,
            "--background",
            "--python",
            os.path.abspath(__file__),
            "--",
            *blender_args,
        ]
        completed = subprocess.run(cmd, check=False)
        if completed.returncode != 0:
            return completed.returncode
        if args.validate:
            val_script = os.path.join(REPO_ROOT, "scripts", "validate-hand-grip.mjs")
            node_cmd = ["node", val_script]
            if args.validate_json:
                node_cmd.append("--json")
            env = dict(os.environ)
            env["PATH"] = f"/opt/homebrew/bin:/usr/local/bin:{env.get('PATH', '')}"
            val_res = subprocess.run(node_cmd, cwd=REPO_ROOT, env=env, check=False)
            return val_res.returncode
        return 0

    parser = build_parser()
    args = parser.parse_args(raw_argv)
    return _run_in_blender(args)


if __name__ == "__main__":
    sys.exit(main())
