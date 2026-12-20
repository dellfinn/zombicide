"""Backward-compatible shim delegating to tools/blender-kit/style_kit.py."""

from __future__ import annotations

import os
import sys

_KIT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "blender-kit"))
if _KIT_DIR not in sys.path:
    sys.path.insert(0, _KIT_DIR)

from style_kit import *  # noqa: F401, F403
