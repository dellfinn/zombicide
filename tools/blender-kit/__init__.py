"""Shared Blender 5.x asset style kit, visual comparison & studio render tools.

Importable from any pipeline under tools/blender-* (outskirts, objectives,
interior-walls, props, etc.) so all 3D assets share one dark-medieval palette,
scale contract (TILE_SIZE = 5.0), bevel/normal/UV/AO bake workflow, glTF export
flags, and automated visual validation utilities.
"""

from .compare_visual import build_asset_comparison, build_scene_comparison

__all__ = [
    "build_asset_comparison",
    "build_scene_comparison",
]
