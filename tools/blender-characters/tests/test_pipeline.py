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
    classify_rgb_bucket,
    compare_palette_stats,
    evaluate_animation_artifacts,
    evaluate_color_signature,
    validate_iteration_bounds,
)


class CharacterPipelineContractTests(unittest.TestCase):
    def test_archetypes_contract_is_complete_and_uses_bp_discovery(self) -> None:
        archetypes_path = os.path.join(TOOLS_DIR, "archetypes.json")
        with open(archetypes_path, "r", encoding="utf-8") as f:
            doc = json.load(f)

        self.assertEqual(doc["iterationPolicy"]["minIterations"], 5)
        self.assertEqual(doc["iterationPolicy"]["maxIterations"], 20)
        self.assertIn("officialReferenceDiscovery", doc)
        for key in ("humanoid_hero", "humanoid_zombie", "humanoid_brute", "winged_quad_arm"):
            self.assertIn(key, doc["archetypes"])
            arch = doc["archetypes"][key]
            self.assertGreaterEqual(len(arch["canonicalBones"]), 19)
            self.assertIn("repouso", arch["requiredClips"])
            self.assertIn("atacar", arch["requiredClips"])
            self.assertIn("morrer", arch["requiredClips"])

    def test_visual_specs_for_pilot_exist_and_reference_bp_assets(self) -> None:
        abom_path = os.path.join(TOOLS_DIR, "visual_specs", "abominacao.json")
        samson_path = os.path.join(TOOLS_DIR, "visual_specs", "samson.json")
        with open(abom_path, "r", encoding="utf-8") as f:
            abom = json.load(f)
        with open(samson_path, "r", encoding="utf-8") as f:
            samson = json.load(f)

        self.assertIn("mAbomination-BP.webp", abom["references"]["miniaturePath"])
        self.assertIn("fAbomination-BP.webp", abom["references"]["conceptPath"])
        self.assertGreaterEqual(len(abom["visualLandmarks"]), 5)
        self.assertIn("samson.webp", samson["references"]["conceptPath"])
        self.assertGreaterEqual(len(samson["visualLandmarks"]), 4)

    def test_iteration_bounds_enforce_5_to_20(self) -> None:
        self.assertEqual(MIN_ITERATIONS, 5)
        self.assertEqual(MAX_ITERATIONS, 20)
        self.assertFalse(validate_iteration_bounds(4))
        self.assertTrue(validate_iteration_bounds(5))
        self.assertTrue(validate_iteration_bounds(15))
        self.assertTrue(validate_iteration_bounds(20))
        self.assertFalse(validate_iteration_bounds(21))

    def test_color_bucket_classifier_distinguishes_blood_skin_orc_and_beard(self) -> None:
        self.assertEqual(classify_rgb_bucket(0.65, 0.08, 0.08), "crimson_blood")
        self.assertEqual(classify_rgb_bucket(0.82, 0.68, 0.56), "warm_skin_flesh")
        self.assertEqual(classify_rgb_bucket(0.45, 0.50, 0.40), "green_olive_undead")
        self.assertEqual(classify_rgb_bucket(0.86, 0.85, 0.84), "neutral_white_grey")
        self.assertEqual(classify_rgb_bucket(0.28, 0.34, 0.52), "slate_blue")

    def test_strict_color_signature_rejects_green_orc_without_blood(self) -> None:
        abom_checks = [
            {"bucket": "warm_skin_flesh", "minRatio": 0.18, "maxRatio": 0.85},
            {"bucket": "crimson_blood", "minRatio": 0.03, "maxRatio": 0.45},
            {"bucket": "green_olive_undead", "minRatio": 0.0, "maxRatio": 0.22},
        ]
        # Regression: generic green-grey orc with zero blood MUST FAIL
        orc_hist = {
            "warm_skin_flesh": 0.05,
            "crimson_blood": 0.0,
            "green_olive_undead": 0.62,
            "neutral_charcoal_iron": 0.23,
            "warm_brown_leather": 0.10,
        }
        sig_res = evaluate_color_signature(orc_hist, abom_checks)
        self.assertTrue(all(r["status"] == "FAIL" for r in sig_res))

        ref_stats = {
            "mean_luma": 0.42,
            "mean_sat": 0.32,
            "mean_r": 0.46,
            "mean_g": 0.36,
            "mean_b": 0.30,
            "color_hist": {
                "warm_skin_flesh": 0.48,
                "crimson_blood": 0.14,
                "green_olive_undead": 0.08,
                "neutral_charcoal_iron": 0.15,
                "warm_brown_leather": 0.15,
            },
        }
        orc_stats = {
            "mean_luma": 0.40,
            "mean_sat": 0.25,
            "mean_r": 0.42,
            "mean_g": 0.44,
            "mean_b": 0.34,
            "color_hist": orc_hist,
        }
        # Even though global mean RGB is close, strict palette comparison MUST return FAIL
        cmp = compare_palette_stats(ref_stats, orc_stats, signature_checks=abom_checks)
        self.assertEqual(cmp["palette_status"], "FAIL")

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


if __name__ == "__main__":
    unittest.main()
