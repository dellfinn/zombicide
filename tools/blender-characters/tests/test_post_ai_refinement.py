#!/usr/bin/env python3
"""Unit & headless Blender 5.3 integration tests for the post-AI 3D refinement pipeline."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest

TOOLS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
REPO_ROOT = os.path.abspath(os.path.join(TOOLS_DIR, "..", ".."))
if TOOLS_DIR not in sys.path:
    sys.path.insert(0, TOOLS_DIR)

from optimize_for_web import (
    BLENDER_BIN,
    is_protected_detail_vertex,
    select_small_island_faces,
    smooth_luma_grid,
)
from autorig_character import (
    compute_hand_fit_delta,
    is_distal_arm_bone,
    should_strip_arm_bleed,
)
from refine_character_face import (
    build_parser as build_face_parser,
    delight_face_albedo_rgb,
)
from extract_hand_caches import (
    blender_to_gltf_vec3,
    classify_hand_side,
    parse_csv_list,
)
from refine_post_ai import (
    build_parser as build_refine_parser,
    build_refinement_plan,
)


class PostAIOptimizeHelpersTests(unittest.TestCase):
    def test_is_protected_detail_vertex_protects_head_and_hands(self) -> None:
        # Head region (top 22%, centered X)
        self.assertTrue(is_protected_detail_vertex(0.05, 1.55, 0.0, 1.70, 1.0))
        # A-pose hand region (mid height, lateral X)
        self.assertTrue(is_protected_detail_vertex(0.42, 0.85, 0.0, 1.70, 1.0))
        self.assertTrue(is_protected_detail_vertex(-0.38, 0.78, 0.0, 1.70, 1.0))
        # Center torso and legs should NOT be protected
        self.assertFalse(is_protected_detail_vertex(0.05, 0.85, 0.0, 1.70, 1.0))
        self.assertFalse(is_protected_detail_vertex(0.10, 0.25, 0.0, 1.70, 1.0))
        # Opt-out flags respected
        self.assertFalse(
            is_protected_detail_vertex(0.42, 0.85, 0.0, 1.70, 1.0, preserve_hands=False)
        )
        self.assertFalse(
            is_protected_detail_vertex(0.05, 1.55, 0.0, 1.70, 1.0, preserve_head=False)
        )

    def test_select_small_island_faces_drops_tiny_stray_fragments(self) -> None:
        self.assertEqual(select_small_island_faces([10000, 5, 3, 250], 0.0015), [1, 2])
        self.assertEqual(select_small_island_faces([500], 0.01), [])
        self.assertEqual(select_small_island_faces([10000, 5], 0.0), [])

    def test_smooth_luma_grid_suppresses_spike_and_preserves_flat(self) -> None:
        try:
            import numpy as np  # type: ignore[import-not-found]
        except ImportError:
            self.skipTest("numpy not installed in host python")

        flat = np.full((8, 8), 0.5, dtype=np.float32)
        smoothed_flat = smooth_luma_grid(flat, passes=2)
        self.assertTrue(np.allclose(smoothed_flat, 0.5, atol=1e-5))

        spike = np.zeros((7, 7), dtype=np.float32)
        spike[3, 3] = 1.0
        smoothed_spike = smooth_luma_grid(spike, passes=1)
        self.assertLess(float(smoothed_spike[3, 3]), 0.2)
        self.assertGreater(float(smoothed_spike[3, 4]), 0.05)


class PostAIAutoRigHelpersTests(unittest.TestCase):
    def test_compute_hand_fit_delta_clamps_to_max_shift(self) -> None:
        delta = compute_hand_fit_delta((0.40, 0.0, 0.90), (0.48, 0.02, 0.86), max_shift=0.22)
        self.assertAlmostEqual(delta[0], 0.08, places=5)
        self.assertAlmostEqual(delta[1], 0.02, places=5)
        self.assertAlmostEqual(delta[2], -0.04, places=5)

        clamped = compute_hand_fit_delta((0.0, 0.0, 0.0), (1.0, 0.0, 0.0), max_shift=0.20)
        self.assertAlmostEqual(clamped[0], 0.20, places=5)
        self.assertAlmostEqual(clamped[1], 0.0, places=5)

    def test_is_distal_arm_bone_classification(self) -> None:
        for bone in ("LeftLowerArm", "RightHand", "LeftHandIndex1", "RightHandThumb3", "LeftHandSocket"):
            self.assertTrue(is_distal_arm_bone(bone), bone)
        for bone in ("Hips", "Spine", "Spine2", "Head", "LeftUpLeg", "RightUpperArm"):
            self.assertFalse(is_distal_arm_bone(bone), bone)

    def test_should_strip_arm_bleed_protects_capes_and_skirts_only(self) -> None:
        # Skirt/cape vertex near torso centerline, closer to spine/legs than distal arm
        self.assertTrue(
            should_strip_arm_bleed(
                vertex_x=0.12,
                vertex_z=0.55,
                torso_half_width=0.22,
                z_min=0.0,
                total_h=1.70,
                dist_to_arm=0.35,
                dist_to_torso=0.14,
            )
        )
        # Actual hand/forearm vertex outside torso half-width must NOT be stripped
        self.assertFalse(
            should_strip_arm_bleed(
                vertex_x=0.45,
                vertex_z=0.85,
                torso_half_width=0.22,
                z_min=0.0,
                total_h=1.70,
                dist_to_arm=0.04,
                dist_to_torso=0.42,
            )
        )
        # Head/neck region above 72% height must NOT be stripped
        self.assertFalse(
            should_strip_arm_bleed(
                vertex_x=0.05,
                vertex_z=1.50,
                torso_half_width=0.22,
                z_min=0.0,
                total_h=1.70,
                dist_to_arm=0.40,
                dist_to_torso=0.10,
            )
        )


class PostAIFaceAndHandCacheTests(unittest.TestCase):
    def test_delight_face_albedo_rgb_lifts_dark_masked_shadows_only(self) -> None:
        try:
            import numpy as np  # type: ignore[import-not-found]
        except ImportError:
            self.skipTest("numpy not installed in host python")

        rgb = np.array(
            [
                [[0.04, 0.03, 0.02], [0.75, 0.65, 0.55]],
                [[0.04, 0.03, 0.02], [0.10, 0.08, 0.07]],
            ],
            dtype=np.float32,
        )
        mask = np.array([[1.0, 1.0], [0.0, 1.0]], dtype=np.float32)
        out = delight_face_albedo_rgb(rgb, mask, shadow_threshold=0.22, lift_strength=0.50)

        # Dark masked pixel lifted significantly
        self.assertGreater(float(out[0, 0, 0]), float(rgb[0, 0, 0]) + 0.05)
        # Bright highlight pixel untouched
        self.assertAlmostEqual(float(out[0, 1, 0]), float(rgb[0, 1, 0]), places=5)
        # Unmasked dark pixel untouched
        self.assertAlmostEqual(float(out[1, 0, 0]), float(rgb[1, 0, 0]), places=5)

    def test_face_parser_supports_hero_mode(self) -> None:
        parser = build_face_parser()
        default_args = parser.parse_args(["--input", "a.glb", "--output", "b.glb"])
        self.assertEqual(default_args.mode, "abomination")

        hero_args = parser.parse_args(
            ["--input", "a.glb", "--output", "b.glb", "--mode", "hero", "--shadow-lift", "0.55"]
        )
        self.assertEqual(hero_args.mode, "hero")
        self.assertAlmostEqual(hero_args.shadow_lift, 0.55, places=4)

    def test_extract_hand_caches_helpers(self) -> None:
        self.assertEqual(blender_to_gltf_vec3((1.0, 2.0, 3.0)), [1.0, 3.0, -2.0])
        self.assertEqual(classify_hand_side(["LeftHand", "LeftHandIndex1"]), "left")
        self.assertEqual(classify_hand_side(["RightHandSocket"]), "right")
        self.assertIsNone(classify_hand_side(["Spine", "Head"]))
        self.assertEqual(parse_csv_list("samson, clovis , , ann"), ["samson", "clovis", "ann"])

    def test_refine_post_ai_plan_and_dry_run(self) -> None:
        parser = build_refine_parser()
        args = parser.parse_args(
            [
                "--id",
                "samson",
                "--input",
                "raw.glb",
                "--template-rig",
                "previews/herois/samson.glb",
                "--out-dir",
                "out",
                "--archetype",
                "humanoid_hero",
                "--face-mode",
                "hero",
                "--validate-hands",
                "--dry-run",
            ]
        )
        plan = build_refinement_plan(args)
        stage_names = [s["stage"] for s in plan["steps"]]
        self.assertEqual(stage_names, ["optimize", "autorig", "refine_face", "validate_hands"])
        self.assertIn("--mode", plan["steps"][2]["cmd"])
        self.assertIn("hero", plan["steps"][2]["cmd"])


class PostAIBlenderIntegrationTests(unittest.TestCase):
    def test_blender_optimize_removes_tiny_floating_island_and_protects_hands(self) -> None:
        if not os.path.isfile(BLENDER_BIN):
            self.skipTest(f"Blender not installed at {BLENDER_BIN}")

        with tempfile.TemporaryDirectory() as tmpdir:
            raw_glb = os.path.join(tmpdir, "with_stray.glb")
            opt_glb = os.path.join(tmpdir, "cleaned.glb")
            report_json = os.path.join(tmpdir, "opt_report.json")

            create_expr = (
                "import bpy; "
                "bpy.ops.wm.read_factory_settings(use_empty=True); "
                "bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=24, radius=0.8, location=(0, 0, 0.8)); "
                "main = bpy.context.active_object; "
                "bpy.ops.mesh.primitive_cube_add(size=0.05, location=(1.2, 0.0, 1.5)); "
                "stray = bpy.context.active_object; "
                "bpy.ops.object.select_all(action='DESELECT'); "
                "main.select_set(True); stray.select_set(True); "
                "bpy.context.view_layer.objects.active = main; "
                "bpy.ops.object.join(); "
                f"bpy.ops.export_scene.gltf(filepath={raw_glb!r}, export_format='GLB', export_draco_mesh_compression_enable=False)"
            )
            subprocess.check_call(
                [BLENDER_BIN, "--background", "--python-expr", create_expr],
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
                    "--remove-small-islands-ratio",
                    "0.05",
                    "--report",
                    report_json,
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(completed.returncode, 0, msg=f"{completed.stdout}\n{completed.stderr}")
            with open(report_json, "r", encoding="utf-8") as f:
                report = json.load(f)
            self.assertGreaterEqual(report["removed_small_islands"], 1)
            self.assertGreaterEqual(report["removed_island_faces"], 6)
            self.assertTrue(report["preserve_hand_detail"])
            self.assertEqual(report["normal_map_smooth"], 1)

    def test_blender_autorig_reports_hand_fit_and_bleed_cleanup_fields(self) -> None:
        template_rig = os.path.join(REPO_ROOT, "previews", "herois", "samson.glb")
        if not os.path.isfile(BLENDER_BIN) or not os.path.isfile(template_rig):
            self.skipTest("Blender or hero template rig not available")

        with tempfile.TemporaryDirectory() as tmpdir:
            static_glb = os.path.join(tmpdir, "hero_dummy.glb")
            rigged_glb = os.path.join(tmpdir, "hero_rigged.glb")
            report_json = os.path.join(tmpdir, "rig_report.json")

            create_expr = (
                "import bpy; "
                "bpy.ops.wm.read_factory_settings(use_empty=True); "
                "bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.5, location=(0, 0, 0.85)); "
                "bpy.context.active_object.scale = (1.1, 0.45, 1.7); "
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
                    "humanoid_hero",
                    "--report",
                    report_json,
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(completed.returncode, 0, msg=f"{completed.stdout}\n{completed.stderr}")
            with open(report_json, "r", encoding="utf-8") as f:
                report = json.load(f)
            self.assertIn("armature_fitted", report)
            self.assertIn("hand_fit_deltas", report)
            self.assertIn("weight_bleed_cleaned_verts", report)
            self.assertEqual(report["unweighted_after"], 0)
            self.assertLessEqual(report["max_influences_observed"], 4)

    def test_blender_refine_face_hero_mode_delights_and_updates_normal_map(self) -> None:
        if not os.path.isfile(BLENDER_BIN):
            self.skipTest(f"Blender not installed at {BLENDER_BIN}")

        with tempfile.TemporaryDirectory() as tmpdir:
            in_glb = os.path.join(tmpdir, "hero_dark_face.glb")
            out_glb = os.path.join(tmpdir, "hero_delighted.glb")
            report_json = os.path.join(tmpdir, "face_report.json")

            create_expr = (
                "import bpy, numpy as np; "
                "bpy.ops.wm.read_factory_settings(use_empty=True); "
                "bpy.ops.object.armature_add(location=(0, 0, 0)); "
                "arm = bpy.context.active_object; "
                "bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.4, location=(0, 0, 0.85)); "
                "obj = bpy.context.active_object; "
                "obj.scale = (0.7, 0.6, 2.0); bpy.ops.object.transform_apply(scale=True); "
                "img = bpy.data.images.new('HeroAlbedo', width=32, height=32, alpha=False); "
                "rgba = np.ones((32, 32, 4), dtype=np.float32); "
                "rgba[..., :3] = 0.05; "
                "img.pixels.foreach_set(rgba.ravel()); img.pack(); "
                "mat = bpy.data.materials.new('HeroMat'); mat.use_nodes = True; "
                "bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); "
                "tex = mat.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = img; "
                "mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color']); "
                "obj.data.materials.append(mat); "
                "vg = obj.vertex_groups.new(name='Bone'); vg.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE'); "
                "mod = obj.modifiers.new('Armature', 'ARMATURE'); mod.object = arm; obj.parent = arm; "
                f"bpy.ops.export_scene.gltf(filepath={in_glb!r}, export_format='GLB', export_skins=True, export_draco_mesh_compression_enable=False)"
            )
            subprocess.check_call(
                [BLENDER_BIN, "--background", "--python-expr", create_expr],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )

            face_script = os.path.join(TOOLS_DIR, "refine_character_face.py")
            completed = subprocess.run(
                [
                    sys.executable,
                    face_script,
                    "--input",
                    in_glb,
                    "--output",
                    out_glb,
                    "--mode",
                    "hero",
                    "--report",
                    report_json,
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(completed.returncode, 0, msg=f"{completed.stdout}\n{completed.stderr}")
            with open(report_json, "r", encoding="utf-8") as f:
                report = json.load(f)
            self.assertEqual(report["mode"], "hero")
            self.assertTrue(report["hero_refine"]["delighted"])
            self.assertTrue(report["hero_refine"]["normal_map_updated"])
            self.assertGreater(report["hero_refine"]["face_uv_hits"], 0)


if __name__ == "__main__":
    unittest.main()
