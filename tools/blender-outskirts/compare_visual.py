#!/usr/bin/env python3
"""Backward-compatible shim delegating to tools/blender-kit/compare_visual.py."""

from __future__ import annotations

import os
import sys

_KIT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "blender-kit"))
if _KIT_DIR not in sys.path:
    sys.path.insert(0, _KIT_DIR)

from compare_visual import *  # noqa: F401, F403
from compare_visual import main

if __name__ == "__main__":
    sys.exit(main())
