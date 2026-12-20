#!/usr/bin/env python3
"""Unit & Blender 5.3 integration tests for the free Image-to-3D pipeline."""

from __future__ import annotations

import json
import os
import struct
import subprocess
import sys
import tempfile
import unittest

TOOLS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
REPO_ROOT = os.path.abspath(os.path.join(TOOLS_DIR, "..", ".."))
if TOOLS_DIR not in sys.path:
    sys.path.insert(0, TOOLS_DIR)

from generate_image_to_3d import (
    PROVIDERS,
    build_parser as build_gen_parser,
    build_plan,
    extract_glb_path,
    resolve_provider_chain,
)
from optimize_for_web import BLENDER_BIN, resolve_archetype_targets


def read_glb_json_chunk(glb_path: str) -> dict:
    with open(glb_path, "rb") as f:
        data = f.read()
    if len(data) < 20 or data[:4] != b"glTF":
        raise AssertionError(f"Arquivo não é um GLB válido: {glb_path}")
    chunk_len, chunk_type = struct.unpack_from("<II", data, 12)
    if chunk_type != 0x4E4F534A:  # 'JSON'
        raise AssertionError(f"Primeiro chunk do GLB não é JSON: {chunk_type:#x}")
    return json.loads(data[20 : 20 + chunk_len].decode("utf-8"))


class GenerateImageTo3DTests(unittest.TestCase):
    def test_provider_registry_contains_verified_spaces(self) -> None:
        self.assertEqual(PROVIDERS["hunyuan3d-2.1"]["space"], "tencent/Hunyuan3D-2.1")
        self.assertEqual(PROVIDERS["hunyuan3d-2mv"]["space"], "tencent/Hunyuan3D-2mv")
        self.assertEqual(PROVIDERS["hunyuan3d-2"]["space"], "tencent/Hunyuan3D-2")
        self.assertEqual(PROVIDERS["trellis2"]["space"], "microsoft/TRELLIS.2")

    def test_extract_glb_path_prefers_textured_glb(self) -> None:
        sample = (
            {"value": "/tmp/model_shape.glb"},
            {"path": "/tmp/model_textured.glb"},
            "<div>ok</div>",
        )
        self.assertEqual(extract_glb_path(sample), "/tmp/model_textured.glb")

        nested = [{"url": "https://example.com/out/mesh.glb?download=1"}]
        self.assertEqual(extract_glb_path(nested), "https://example.com/out/mesh.glb?download=1")
        self.assertIsNone(extract_glb_path({"status": "done", "files": []}))

    def test_fallback_chain_and_dry_run_plan(self) -> None:
        self.assertEqual(resolve_provider_chain("trellis2", False), ["trellis2"])
        chain = resolve_provider_chain("trellis2", True)
        self.assertEqual(chain[0], "trellis2")
        self.assertIn("hunyuan3d-2.1", chain)
        self.assertEqual(len(chain), len(set(chain)))

        parser = build_gen_parser()
        args = parser.parse_args(
            [
                "--provider",
                "hunyuan3d-2mv",
                "--fallback",
                "--image",
                "concept.webp",
                "--out",
                "out.glb",
                "--dry-run",
            ]
        )
        plan = build_plan(args)
        self.assertEqual(plan["provider"], "hunyuan3d-2mv")
        self.assertEqual(plan["steps"], 5)
        self.assertEqual(plan["endpoint"], "/generation_all")
        self.assertEqual(plan["out"], "out.glb")
        self.assertEqual(plan["images"], {"image": "concept.webp"})


class OptimizeForWebTests(unittest.TestCase):
    def test_resolve_archetype_targets(self) -> None:
        brute = resolve_archetype_targets("humanoid_brute")
        self.assertAlmostEqual(brute["target_height"], 2.275, places=3)
        self.assertEqual(brute["max_tris"], 20000)

        zombie = resolve_archetype_targets("humanoid_zombie")
        self.assertAlmostEqual(zombie["target_height"], 1.75, places=3)
        self.assertEqual(zombie["max_tris"], 10000)

        hero = resolve_archetype_targets("humanoid_hero")
        self.assertAlmostEqual(hero["target_height"], 1.675, places=3)
        self.assertEqual(hero["max_tris"], 25000)

        custom = resolve_archetype_targets("humanoid_zombie", target_height=1.9, max_tris=4500)
        self.assertAlmostEqual(custom["target_height"], 1.9, places=3)
        self.assertEqual(custom["max_tris"], 4500)

    def test_blender_headless_decimation_grounding_and_draco_export(self) -> None:
        if not os.path.isfile(BLENDER_BIN):
            self.skipTest(f"Blender not installed at {BLENDER_BIN}")

        with tempfile.TemporaryDirectory() as tmpdir:
            raw_glb = os.path.join(tmpdir, "raw_highpoly.glb")
            opt_glb = os.path.join(tmpdir, "opt_web.glb")
            report_json = os.path.join(tmpdir, "report.json")

            create_raw_expr = (
                "import bpy; "
                "bpy.ops.wm.read_factory_settings(use_empty=True); "
                "bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6, radius=2.1, location=(3.0, -2.0, 5.0)); "
                "obj = bpy.context.active_object; "
                "bpy.ops.object.mode_set(mode='EDIT'); "
                "bpy.ops.uv.smart_project(); "
                "bpy.ops.object.mode_set(mode='OBJECT'); "
                f"bpy.ops.export_scene.gltf(filepath={raw_glb!r}, export_format='GLB', export_draco_mesh_compression_enable=False)"
            )
            subprocess.check_call(
                [BLENDER_BIN, "--background", "--python-expr", create_raw_expr],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            self.assertTrue(os.path.isfile(raw_glb))

            opt_script = os.path.join(TOOLS_DIR, "optimize_for_web.py")
            completed = subprocess.run(
                [
                    sys.executable,
                    opt_script,
                    "--input",
                    raw_glb,
                    "--output",
                    opt_glb,
                    "--archetype",
                    "humanoid_zombie",
                    "--max-tris",
                    "3000",
                    "--target-height",
                    "1.75",
                    "--report",
                    report_json,
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(
                completed.returncode,
                0,
                msg=f"optimize_for_web.py failed:\nSTDOUT:\n{completed.stdout}\nSTDERR:\n{completed.stderr}",
            )
            self.assertTrue(os.path.isfile(opt_glb))
            self.assertTrue(os.path.isfile(report_json))

            glb_json = read_glb_json_chunk(opt_glb)
            self.assertIn("KHR_draco_mesh_compression", glb_json.get("extensionsUsed", []))

            with open(report_json, "r", encoding="utf-8") as f:
                report = json.load(f)

            self.assertGreater(report["before_tris"], 10000)
            self.assertLessEqual(report["after_tris"], 3200)
            self.assertAlmostEqual(report["height_m"], 1.75, delta=0.03)
            self.assertAlmostEqual(report["min_y_m"], 0.0, delta=0.02)
            self.assertTrue(report["draco"])
            self.assertLess(report["after_bytes"], report["before_bytes"])


if __name__ == "__main__":
    unittest.main()
