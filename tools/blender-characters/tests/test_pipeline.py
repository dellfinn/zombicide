#!/usr/bin/env python3
"""Unit & regression tests for the Zombicide 3D Character Pipeline tools."""

from __future__ import annotations

import json
import os
import sys
import unittest

TOOLS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if TOOLS_DIR not in sys.path:
    sys.path.insert(0, TOOLS_DIR)

from compare_character import (
    MAX_ITERATIONS,
    MIN_ITERATIONS,
    compare_palette_stats,
    evaluate_animation_artifacts,
    validate_iteration_bounds,
)


class CharacterPipelineContractTests(unittest.TestCase):
    def test_archetypes_contract_is_complete(self) -> None:
        archetypes_path = os.path.join(TOOLS_DIR, "archetypes.json")
        with open(archetypes_path, "r", encoding="utf-8") as f:
            doc = json.load(f)

        self.assertEqual(doc["iterationPolicy"]["minIterations"], 5)
        self.assertEqual(doc["iterationPolicy"]["maxIterations"], 10)
        for key in ("humanoid_hero", "humanoid_zombie", "humanoid_brute", "winged_quad_arm"):
            self.assertIn(key, doc["archetypes"])
            arch = doc["archetypes"][key]
            self.assertGreaterEqual(len(arch["canonicalBones"]), 19)
            self.assertIn("repouso", arch["requiredClips"])
            self.assertIn("atacar", arch["requiredClips"])
            self.assertIn("morrer", arch["requiredClips"])

    def test_iteration_bounds_enforce_5_to_10(self) -> None:
        self.assertEqual(MIN_ITERATIONS, 5)
        self.assertEqual(MAX_ITERATIONS, 10)
        self.assertFalse(validate_iteration_bounds(4))
        self.assertTrue(validate_iteration_bounds(5))
        self.assertTrue(validate_iteration_bounds(10))
        self.assertFalse(validate_iteration_bounds(11))

    def test_animation_artifact_detector_catches_frozen_clip_and_bbox_explosion(self) -> None:
        frozen = evaluate_animation_artifacts(
            clip_name="andar",
            is_loop=True,
            frame_diffs=[0.0, 0.0, 0.0, 0.0],
            loop_seam_delta=0.0,
            grounding_min_z=0.0,
            grounding_max_z=0.0,
            bbox_explosion_ratio=1.0,
        )
        self.assertEqual(frozen["status"], "FAIL")
        self.assertTrue(any("congelado" in msg.lower() for msg in frozen["issues"]))

        exploded = evaluate_animation_artifacts(
            clip_name="atacar",
            is_loop=False,
            frame_diffs=[0.04, 0.06, 0.05, 0.03],
            loop_seam_delta=0.04,
            grounding_min_z=-0.01,
            grounding_max_z=0.02,
            bbox_explosion_ratio=3.2,
        )
        self.assertEqual(exploded["status"], "FAIL")
        self.assertTrue(any("bounding box" in msg.lower() for msg in exploded["issues"]))

    def test_animation_artifact_detector_warns_on_loop_seam_and_grounding(self) -> None:
        seam_warn = evaluate_animation_artifacts(
            clip_name="correr",
            is_loop=True,
            frame_diffs=[0.03, 0.04, 0.03, 0.04],
            loop_seam_delta=0.14,
            grounding_min_z=-0.01,
            grounding_max_z=0.02,
            bbox_explosion_ratio=1.15,
        )
        self.assertEqual(seam_warn["status"], "WARN")
        self.assertTrue(any("loop" in msg.lower() for msg in seam_warn["warnings"]))

        clean_pass = evaluate_animation_artifacts(
            clip_name="repouso",
            is_loop=True,
            frame_diffs=[0.01, 0.012, 0.011, 0.009],
            loop_seam_delta=0.015,
            grounding_min_z=-0.01,
            grounding_max_z=0.01,
            bbox_explosion_ratio=1.05,
        )
        self.assertEqual(clean_pass["status"], "PASS")
        self.assertEqual(clean_pass["issues"], [])
        self.assertEqual(clean_pass["warnings"], [])

    def test_palette_comparison_pass_and_adjust(self) -> None:
        ref = {"mean_luma": 0.35, "mean_sat": 0.30, "mean_r": 0.40, "mean_g": 0.33, "mean_b": 0.28}
        close = {"mean_luma": 0.38, "mean_sat": 0.28, "mean_r": 0.42, "mean_g": 0.35, "mean_b": 0.30}
        far = {"mean_luma": 0.85, "mean_sat": 0.80, "mean_r": 0.90, "mean_g": 0.10, "mean_b": 0.10}

        self.assertEqual(compare_palette_stats(ref, close)["palette_status"], "PASS")
        self.assertEqual(compare_palette_stats(ref, far)["palette_status"], "ADJUST_NEEDED")


if __name__ == "__main__":
    unittest.main()
