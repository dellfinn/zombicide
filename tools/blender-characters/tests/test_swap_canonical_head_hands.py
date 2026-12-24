import os
import sys
import unittest

SCRIPT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import optimize_for_web
import refine_post_ai
import swap_canonical_head_hands as swap


class TestSwapCanonicalHeadHands(unittest.TestCase):
    def test_srgb_linear_roundtrip(self) -> None:
        for v in (0.0, 0.02, 0.04045, 0.25, 0.5, 0.74, 1.0):
            lin = swap._srgb_to_linear_ch(v)
            back = swap._linear_to_srgb_ch(lin)
            self.assertAlmostEqual(back, v, places=5)

    def test_parse_vec3_valid_and_invalid(self) -> None:
        self.assertEqual(swap._parse_vec3("0.74, 0.53, 0.42"), (0.74, 0.53, 0.42))
        with self.assertRaises(ValueError):
            swap._parse_vec3("0.5,0.5")

    def test_optimize_for_web_recalc_normals_defaults_false(self) -> None:
        parser = optimize_for_web.build_parser()
        args = parser.parse_args(["--input", "in.glb", "--output", "out.glb"])
        self.assertFalse(args.recalc_normals)
        args_on = parser.parse_args(["--input", "in.glb", "--output", "out.glb", "--recalc-normals"])
        self.assertTrue(args_on.recalc_normals)

    def test_refine_post_ai_chains_swap_and_strict_validate(self) -> None:
        parser = refine_post_ai.build_parser()
        args = parser.parse_args(
            [
                "--id",
                "ann",
                "--input",
                "previews/pipeline/backup_legacy_glbs/herois_pre_refine/ann.glb",
                "--template-rig",
                "previews/pipeline/backup_legacy_glbs/herois/ann.glb",
                "--skip-face-refine",
                "--swap-head-hands",
                "--hand-style",
                "gauntlet",
                "--strict-validate",
                "--anim-glb",
                "previews/animacoes/ann.glb",
                "--target-height",
                "1.76",
            ]
        )
        plan = refine_post_ai.build_refinement_plan(args)
        stages = [s["stage"] for s in plan["steps"]]
        self.assertEqual(stages, ["optimize", "autorig", "swap_head_hands", "strict_validate"])
        swap_step = plan["steps"][2]
        self.assertIn("--body-input", swap_step["cmd"])
        self.assertIn("--donor-glb", swap_step["cmd"])
        self.assertIn("gauntlet", swap_step["cmd"])
        strict_step = plan["steps"][3]
        self.assertIn("--model", strict_step["cmd"])
        self.assertIn("--anim", strict_step["cmd"])
        self.assertIn("--target-height", strict_step["cmd"])
        self.assertTrue(plan["final_output"].endswith("ann_refined_swapped.glb"))


if __name__ == "__main__":
    unittest.main()
