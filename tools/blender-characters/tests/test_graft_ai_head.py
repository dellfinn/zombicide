"""Unit tests for pure math & CLI helpers in graft_ai_head.py (runs without bpy)."""

from __future__ import annotations

import os
import sys
import unittest

SCRIPT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import graft_ai_head as gh  # noqa: E402


class TestGraftAiHead(unittest.TestCase):
    def test_parse_vec3_valid_and_invalid(self) -> None:
        self.assertEqual(gh.parse_vec3("0.1, -0.2, 0.3"), (0.1, -0.2, 0.3))
        with self.assertRaises(ValueError):
            gh.parse_vec3("0.1, 0.2")

    def test_neck_blend_weights_smooth_and_normalized(self) -> None:
        # Well above head bone -> 100% Head
        hw, nw = gh.compute_neck_blend_weights(1.65, neck_z=1.44, head_z=1.50)
        self.assertAlmostEqual(hw, 1.0, places=5)
        self.assertAlmostEqual(nw, 0.0, places=5)

        # Well below neck bone -> 100% Neck
        hw, nw = gh.compute_neck_blend_weights(1.38, neck_z=1.44, head_z=1.50)
        self.assertAlmostEqual(hw, 0.0, places=5)
        self.assertAlmostEqual(nw, 1.0, places=5)

        # Midpoint -> 50/50 normalized
        hw, nw = gh.compute_neck_blend_weights(1.47, neck_z=1.44, head_z=1.50)
        self.assertAlmostEqual(hw + nw, 1.0, places=5)
        self.assertAlmostEqual(hw, 0.5, places=3)

    def test_head_alignment_preserves_crown_height_and_centers_xy(self) -> None:
        body_bounds = {
            "x_min": -0.10,
            "x_max": 0.10,
            "y_min": -0.12,
            "y_max": 0.08,
            "z_min": 1.46,
            "z_max": 1.74,
        }
        ai_bounds = {
            "x_min": -0.50,
            "x_max": 0.50,
            "y_min": -0.50,
            "y_max": 0.50,
            "z_min": -0.70,
            "z_max": 0.70,
        }
        align = gh.compute_head_alignment(body_bounds, ai_bounds, scale_multiplier=1.0)
        sc = align["scale"]
        tx, ty, tz = align["translation"]

        # Height ratio is 0.28/1.40 = 0.20, width ratio is 0.20/1.00 = 0.20 -> exact 0.20
        self.assertAlmostEqual(sc, 0.20, places=4)
        # Crown aligns to body_bounds["z_max"] (1.74)
        self.assertAlmostEqual(ai_bounds["z_max"] * sc + tz, 1.74, places=4)
        # X center aligns to 0.0, Y center aligns to -0.02
        self.assertAlmostEqual(0.0 * sc + tx, 0.0, places=4)
        self.assertAlmostEqual(0.0 * sc + ty, -0.02, places=4)

    def test_cli_parser_defaults(self) -> None:
        args = gh.build_parser().parse_args(
            ["--body-input", "body.glb", "--head-input", "head.glb", "--output", "out.glb"]
        )
        self.assertEqual(args.head_scale, 1.0)
        self.assertEqual(args.head_max_tris, 10000)
        self.assertEqual(args.target_max_tris, 28500)
        self.assertAlmostEqual(args.max_metallic, 0.48)


if __name__ == "__main__":
    unittest.main()
