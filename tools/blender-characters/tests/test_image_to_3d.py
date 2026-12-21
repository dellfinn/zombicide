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
    load_hf_token,
    resolve_provider_chain,
)
from optimize_for_web import BLENDER_BIN, resolve_archetype_targets
from autorig_character import compute_inverse_distance_weights
from colab_batch_helper import resolve_character_profile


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

    def test_load_hf_token_reads_dotenv_quoted_and_unquoted(self) -> None:
        prev = os.environ.pop("HF_TOKEN", None)
        try:
            with tempfile.TemporaryDirectory() as tmpdir:
                env_path = os.path.join(tmpdir, ".env")
                with open(env_path, "w", encoding="utf-8") as f:
                    f.write("# comment\nOTHER=1\nHF_TOKEN=hf_unquoted_abc\n")
                self.assertEqual(load_hf_token(None, repo_root=tmpdir), "hf_unquoted_abc")

                with open(env_path, "w", encoding="utf-8") as f:
                    f.write('export HF_TOKEN="hf_quoted_xyz"\n')
                self.assertEqual(load_hf_token(None, repo_root=tmpdir), "hf_quoted_xyz")

                self.assertEqual(load_hf_token("hf_explicit", repo_root=tmpdir), "hf_explicit")

                os.environ["HF_TOKEN"] = "hf_from_env"
                self.assertEqual(load_hf_token(None, repo_root=tmpdir), "hf_from_env")
        finally:
            if prev is not None:
                os.environ["HF_TOKEN"] = prev
            else:
                os.environ.pop("HF_TOKEN", None)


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
                    "--no-preserve-head-detail",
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

    def test_blender_headless_sobel_normal_map_generation(self) -> None:
        if not os.path.isfile(BLENDER_BIN):
            self.skipTest(f"Blender not installed at {BLENDER_BIN}")

        with tempfile.TemporaryDirectory() as tmpdir:
            raw_glb = os.path.join(tmpdir, "textured_raw.glb")
            opt_glb = os.path.join(tmpdir, "textured_norm.glb")
            report_json = os.path.join(tmpdir, "norm_report.json")

            create_textured_expr = (
                "import bpy, numpy as np; "
                "bpy.ops.wm.read_factory_settings(use_empty=True); "
                "bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.8, location=(0,0,0.8)); "
                "obj = bpy.context.active_object; "
                "img = bpy.data.images.new('TestAlbedo', width=32, height=32, alpha=False); "
                "yy, xx = np.mgrid[0:32, 0:32].astype(np.float32); "
                "pat = 0.5 + 0.4 * np.sin(xx * 0.6) * np.cos(yy * 0.6); "
                "rgba = np.ones((32, 32, 4), dtype=np.float32); "
                "rgba[..., 0] = pat; rgba[..., 1] = pat * 0.8; rgba[..., 2] = pat * 0.6; "
                "img.pixels.foreach_set(rgba.ravel()); img.pack(); "
                "mat = bpy.data.materials.new('TexMat'); mat.use_nodes = True; "
                "bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); "
                "tex = mat.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = img; "
                "mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color']); "
                "obj.data.materials.append(mat); "
                f"bpy.ops.export_scene.gltf(filepath={raw_glb!r}, export_format='GLB', export_draco_mesh_compression_enable=False)"
            )
            subprocess.check_call(
                [BLENDER_BIN, "--background", "--python-expr", create_textured_expr],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )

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
                    "humanoid_hero",
                    "--normal-map-strength",
                    "0.55",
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
            with open(report_json, "r", encoding="utf-8") as f:
                report = json.load(f)
            self.assertEqual(report["generated_normal_maps"], 1)
            self.assertAlmostEqual(report["normal_map_strength"], 0.55, places=3)

            glb_json = read_glb_json_chunk(opt_glb)
            materials = glb_json.get("materials", [])
            self.assertTrue(materials, "Exported GLB must contain at least one material")
            self.assertIn("normalTexture", materials[0], "Material must contain generated normalTexture")


class AutoRigCharacterTests(unittest.TestCase):
    def test_inverse_distance_weights_normalized_and_capped(self) -> None:
        weights = compute_inverse_distance_weights(
            [("BoneA", 0.1), ("BoneB", 0.2), ("BoneC", 0.5), ("BoneD", 0.8), ("BoneE", 1.2)],
            max_influences=4,
        )
        self.assertEqual(len(weights), 4)
        self.assertAlmostEqual(sum(w for _, w in weights), 1.0, places=6)
        self.assertEqual(weights[0][0], "BoneA")
        self.assertGreater(weights[0][1], weights[1][1])

    def test_blender_headless_autorig_binds_to_canonical_abomination_armature(self) -> None:
        template_rig = os.path.join(REPO_ROOT, "previews", "inimigos", "abominacao.glb")
        if not os.path.isfile(BLENDER_BIN) or not os.path.isfile(template_rig):
            self.skipTest("Blender or canonical template rig not available")

        with tempfile.TemporaryDirectory() as tmpdir:
            static_glb = os.path.join(tmpdir, "static_dummy.glb")
            rigged_glb = os.path.join(tmpdir, "rigged_dummy.glb")
            report_json = os.path.join(tmpdir, "rig_report.json")

            create_expr = (
                "import bpy; "
                "bpy.ops.wm.read_factory_settings(use_empty=True); "
                "bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.8, location=(0,0,1)); "
                "bpy.context.active_object.scale = (0.7, 0.45, 1.5); "
                "bpy.ops.object.transform_apply(scale=True); "
                f"bpy.ops.export_scene.gltf(filepath={static_glb!r}, export_format='GLB', export_draco_mesh_compression_enable=False)"
            )
            subprocess.check_call(
                [BLENDER_BIN, "--background", "--python-expr", create_expr],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )

            rig_script = os.path.join(TOOLS_DIR, "autorig_character.py")
            completed = subprocess.run(
                [
                    sys.executable,
                    rig_script,
                    "--input",
                    static_glb,
                    "--template-rig",
                    template_rig,
                    "--output",
                    rigged_glb,
                    "--archetype",
                    "humanoid_brute",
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
                msg=f"autorig_character.py failed:\nSTDOUT:\n{completed.stdout}\nSTDERR:\n{completed.stderr}",
            )
            glb_json = read_glb_json_chunk(rigged_glb)
            self.assertIn("KHR_draco_mesh_compression", glb_json.get("extensionsUsed", []))
            self.assertTrue(glb_json.get("skins"), "Exported GLB must contain skins")

            with open(report_json, "r", encoding="utf-8") as f:
                report = json.load(f)
            self.assertEqual(report["bone_count"], 19)
            self.assertEqual(report["missing_canonical_bones"], [])
            self.assertEqual(report["unweighted_after"], 0)
            self.assertLessEqual(report["max_influences_observed"], 4)


class ColabPipelineTests(unittest.TestCase):
    def test_colab_notebook_is_valid_json_and_python_syntax(self) -> None:
        import ast

        nb_path = os.path.join(TOOLS_DIR, "colab", "zombicide_batch_3d_colab.ipynb")
        self.assertTrue(os.path.isfile(nb_path), f"Notebook ausente: {nb_path}")
        with open(nb_path, "r", encoding="utf-8") as f:
            nb = json.load(f)

        self.assertEqual(nb["nbformat"], 4)
        self.assertGreaterEqual(len(nb["cells"]), 6)

        all_code_sources = []
        for idx, cell in enumerate(nb["cells"]):
            if cell["cell_type"] != "code":
                continue
            lines = []
            for line in cell["source"]:
                stripped = line.lstrip()
                if stripped.startswith(("!", "%")):
                    lines.append("\n")
                else:
                    lines.append(line)
            source = "".join(lines)
            all_code_sources.append(source)
            try:
                ast.parse(source)
            except SyntaxError as exc:
                self.fail(f"Erro de sintaxe na célula {idx} do notebook: {exc}")

        combined = "\n".join(all_code_sources)
        for token in (
            "AUTO_BY_ARCHETYPE",
            "BALANCED_L4",
            "HERO_HIGH",
            "MAX_A100",
            "octree_resolution",
            "num_inference_steps",
            "OutOfMemoryError",
            "_textured.obj",
            "mesh_inpaint_processor",
            "-std=c++17",
            "_ZBC_TRIMESH_FALLBACK",
            "_ZBC_DINO_KEY_REMAP",
            "spandrel",
            "trust_remote_code=True",
            "face_count=target_count",
        ):
            self.assertIn(token, combined, f"Token esperado ausente no notebook Colab: {token}")
        self.assertNotIn("pip install -q -r requirements.txt", combined)

    def test_resolve_character_profile_maps_bp_cast(self) -> None:
        samson = resolve_character_profile("samson_front.png")
        self.assertEqual(samson["id"], "samson")
        self.assertEqual(samson["archetype"], "humanoid_hero")
        self.assertEqual(samson["templateRig"], "previews/herois/samson.glb")
        self.assertEqual(samson["qualityTier"], "high")
        self.assertEqual(samson["recommendedMaxTris"], 28000)

        abom = resolve_character_profile("abominacao_3d_ref.png")
        self.assertEqual(abom["id"], "abominacao")
        self.assertEqual(abom["archetype"], "humanoid_brute")
        self.assertEqual(abom["templateRig"], "previews/inimigos/abominacao.glb")
        self.assertEqual(abom["qualityTier"], "high")
        self.assertEqual(abom["recommendedMaxTris"], 28000)

        necro = resolve_character_profile("necromante_raw.glb")
        self.assertEqual(necro["id"], "necromante")
        self.assertEqual(necro["archetype"], "humanoid_zombie")
        self.assertEqual(necro["templateRig"], "previews/inimigos/necromante.glb")
        self.assertEqual(necro["qualityTier"], "high")
        self.assertEqual(necro["recommendedMaxTris"], 28000)

        lerdo = resolve_character_profile("lerdo_raw.glb")
        self.assertEqual(lerdo["id"], "lerdo")
        self.assertEqual(lerdo["qualityTier"], "balanced")
        self.assertEqual(lerdo["recommendedMaxTris"], 16000)

        corredor = resolve_character_profile("corredor_front.png")
        self.assertEqual(corredor["id"], "corredor")
        self.assertEqual(corredor["qualityTier"], "balanced")
        self.assertEqual(corredor["recommendedMaxTris"], 16000)

        baldric = resolve_character_profile("baldric.png")
        self.assertEqual(baldric["id"], "baldric")
        self.assertEqual(baldric["templateRig"], "previews/herois/baldric.glb")

        custom = resolve_character_profile("custom_boss_raw.glb")
        self.assertEqual(custom["id"], "custom_boss")
        self.assertIsNone(custom["templateRig"])
        self.assertEqual(custom["qualityTier"], "high")
        self.assertEqual(custom["recommendedMaxTris"], 28000)

    def test_colab_pack_and_import_end_to_end_blender(self) -> None:
        import zipfile

        template_rig = os.path.join(REPO_ROOT, "previews", "inimigos", "abominacao.glb")
        if not os.path.isfile(BLENDER_BIN) or not os.path.isfile(template_rig):
            self.skipTest("Blender or canonical template rig not available")

        helper_script = os.path.join(TOOLS_DIR, "colab_batch_helper.py")
        with tempfile.TemporaryDirectory() as tmpdir:
            # 1. Test `pack`
            in_dir = os.path.join(tmpdir, "inputs")
            os.makedirs(in_dir)
            for name in ("samson_front.png", "samson_back.png", "abominacao_3d_ref.png"):
                with open(os.path.join(in_dir, name), "wb") as f:
                    f.write(b"fake-png-bytes")
            pack_zip = os.path.join(tmpdir, "inputs.zip")
            res_pack = subprocess.run(
                [sys.executable, helper_script, "pack", "--inputs-dir", in_dir, "--out-zip", pack_zip],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(res_pack.returncode, 0, msg=res_pack.stderr)
            with zipfile.ZipFile(pack_zip, "r") as zf:
                names = set(zf.namelist())
                self.assertIn("batch_manifest.json", names)
                self.assertIn("samson_front.png", names)
                self.assertIn("abominacao_3d_ref.png", names)
                self.assertNotIn("samson_back.png", names)
                manifest = json.loads(zf.read("batch_manifest.json").decode("utf-8"))
                self.assertEqual(manifest["schemaVersion"], "1.1.0")
                self.assertTrue(manifest["items"])
                for item in manifest["items"]:
                    self.assertIn("qualityTier", item)
                    self.assertIn(item["qualityTier"], ("high", "balanced"))

            # 2. Test `import` with a synthetic GLB inside a Colab output ZIP
            raw_glb = os.path.join(tmpdir, "abominacao_raw.glb")
            create_expr = (
                "import bpy; "
                "bpy.ops.wm.read_factory_settings(use_empty=True); "
                "bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=10, radius=0.8, location=(0,0,1)); "
                "bpy.context.active_object.scale = (0.7, 0.45, 1.5); "
                "bpy.ops.object.transform_apply(scale=True); "
                f"bpy.ops.export_scene.gltf(filepath={raw_glb!r}, export_format='GLB', export_draco_mesh_compression_enable=False)"
            )
            subprocess.check_call(
                [BLENDER_BIN, "--background", "--python-expr", create_expr],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            out_zip = os.path.join(tmpdir, "outputs.zip")
            with zipfile.ZipFile(out_zip, "w") as zf:
                zf.write(raw_glb, arcname="abominacao_raw.glb")
                # Also write a _shape.glb that should be skipped when _raw.glb exists
                zf.write(raw_glb, arcname="abominacao_shape.glb")

            imp_dir = os.path.join(tmpdir, "imported")
            res_imp = subprocess.run(
                [
                    sys.executable,
                    helper_script,
                    "import",
                    "--zip",
                    out_zip,
                    "--out-dir",
                    imp_dir,
                    "--skip-render",
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(res_imp.returncode, 0, msg=f"STDOUT:\n{res_imp.stdout}\nSTDERR:\n{res_imp.stderr}")
            hq_path = os.path.join(imp_dir, "abominacao_colab_hq.glb")
            rig_path = os.path.join(imp_dir, "abominacao_colab_rigged.glb")
            sum_path = os.path.join(imp_dir, "colab_import_summary.json")
            self.assertTrue(os.path.isfile(hq_path))
            self.assertTrue(os.path.isfile(rig_path))
            self.assertTrue(os.path.isfile(sum_path))

            glb_json = read_glb_json_chunk(rig_path)
            self.assertIn("KHR_draco_mesh_compression", glb_json.get("extensionsUsed", []))
            self.assertTrue(glb_json.get("skins"))


if __name__ == "__main__":
    unittest.main()
