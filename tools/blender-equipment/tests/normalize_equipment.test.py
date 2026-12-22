"""Unit tests for tools/blender-equipment/normalize_equipment.py pure helpers."""

from __future__ import annotations

import os
import sys
import unittest

SCRIPT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import normalize_equipment as ne  # noqa: E402


class NormalizeEquipmentUnitTests(unittest.TestCase):
    def test_manifest_contains_all_31_equipment_items_with_specs(self) -> None:
        items = ne.load_equipment_manifest()
        self.assertEqual(len(items), 31)
        for item in items:
            spec = ne.resolve_equipment_spec(item)
            self.assertGreater(spec["target_length_m"], 0.0)
            self.assertIn(spec["pivot"], {"grip_y", "bow_riser", "shield_rear", "tail_y", "center"})
            self.assertIn(spec["scale_axis"], {"y", "max_xy", "max"})

    def test_torch_spec_enables_separate_flame_node(self) -> None:
        items = {it["id"]: it for it in ne.load_equipment_manifest()}
        torch_spec = ne.resolve_equipment_spec(items["tocha"])
        self.assertTrue(torch_spec["torch_flame"])
        self.assertEqual(torch_spec["pivot"], "grip_y")

    def test_compute_scale_factor_modes(self) -> None:
        self.assertAlmostEqual(ne.compute_scale_factor(0.4, 2.0, 0.2, 1.28, "y"), 0.64)
        self.assertAlmostEqual(ne.compute_scale_factor(1.8, 2.0, 0.3, 0.64, "max_xy"), 0.32)
        self.assertAlmostEqual(ne.compute_scale_factor(2.0, 1.6, 1.0, 0.72, "max"), 0.36)
        with self.assertRaises(ValueError):
            ne.compute_scale_factor(0.0, 0.0, 0.0, 1.0, "y")

    def test_select_small_island_faces_keeps_largest_and_drops_noise(self) -> None:
        self.assertEqual(ne.select_small_island_faces([1000, 1, 2], 0.005), [1, 2])
        self.assertEqual(ne.select_small_island_faces([500, 400], 0.01), [])
        self.assertEqual(ne.select_small_island_faces([100], 0.5), [])

    def test_compute_pivot_offset_grip_y_centers_on_handle_not_blade(self) -> None:
        # Simulate an axe with handle at x=0, blade projecting to x=+0.5 near top (z=1.0).
        verts = [
            (-0.02, -0.02, 0.0),
            (0.02, 0.02, 0.0),
            (-0.02, -0.02, 0.25),
            (0.02, 0.02, 0.25),
            (-0.02, -0.02, 1.0),
            (0.50, 0.02, 1.0),
        ]
        dx, dy, dz = ne.compute_pivot_offset_blender(verts, "grip_y", grip_frac=0.25)
        self.assertAlmostEqual(dx, 0.0, places=4)
        self.assertAlmostEqual(dy, 0.0, places=4)
        self.assertAlmostEqual(dz, -0.25, places=4)

    def test_compute_pivot_offset_bow_riser_picks_wood_side_leaving_string_negative_x(self) -> None:
        verts = [
            (-0.20, 0.0, 0.50),  # bowstring on -X
            (0.05, 0.0, 0.50),   # wooden riser on +X
            (0.0, 0.0, 0.0),
            (0.0, 0.0, 1.0),
        ]
        dx, dy, dz = ne.compute_pivot_offset_blender(verts, "bow_riser", grip_frac=0.5)
        self.assertAlmostEqual(dx, -0.05, places=4)
        self.assertAlmostEqual(dz, -0.50, places=4)

    def test_compute_pivot_offset_tail_y_and_shield_rear(self) -> None:
        verts = [(-0.01, -0.01, 0.10), (0.01, 0.01, 0.88)]
        dx, dy, dz = ne.compute_pivot_offset_blender(verts, "tail_y")
        self.assertAlmostEqual(dz, -0.10, places=4)

        # Shield: rear in Blender is +Y (glTF -Z)
        shield_verts = [(-0.32, -0.08, -0.32), (0.32, 0.02, 0.32)]
        sx, sy, sz = ne.compute_pivot_offset_blender(shield_verts, "shield_rear")
        self.assertAlmostEqual(sx, 0.0, places=4)
        self.assertAlmostEqual(sz, 0.0, places=4)
        # Rear y=0.02 minus 0.01 -> shifted by -0.01 so glTF minZ stays near -0.01
        self.assertAlmostEqual(sy, -0.01, places=4)


if __name__ == "__main__":
    unittest.main()
