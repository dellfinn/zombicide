#!/usr/bin/env python3
"""Visual side-by-side comparison & quantitative image metrics for outskirts assets.

Uses only Python stdlib + ffmpeg (zero PIL/numpy dependency) so it works identically
inside macOS sandbox, desktop-commander, and Blender headless scripts.

CLI usage:
  # 3-panel Blender asset comparison (Reference Crop | 3/4 Render | Iso Game-Angle Render)
  python3 tools/blender-outskirts/compare_visual.py asset \
    --ref references/outskirts/crop_houses.png \
    --render34 tools/blender-outskirts/previews/outskirts_house_ruin_a_34.png \
    --render-iso tools/blender-outskirts/previews/outskirts_house_ruin_a_iso.png \
    --out tools/blender-outskirts/previews/outskirts_house_ruin_a_iter_01_compare.png \
    --label "house_ruin_a | iter 01/10 | 1840 tris"

  # 2-panel live Three.js atmosphere comparison (Reference Full | Live Playwright Screenshot)
  python3 tools/blender-outskirts/compare_visual.py scene \
    --ref references/outskirts/crop_atmosphere.png \
    --live apps/web/src/visual/effects/iterations/iter_01_live.png \
    --out apps/web/src/visual/effects/iterations/iter_01_compare.png
"""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
from typing import Any


def _find_ffmpeg() -> str:
    for candidate in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", shutil.which("ffmpeg")):
        if candidate and os.path.isfile(candidate):
            return candidate
    raise RuntimeError("ffmpeg not found in PATH or /opt/homebrew/bin/ffmpeg")


def _sample_rgb_stats(image_path: str, width: int = 128, height: int = 128, border_only: bool = False) -> dict[str, float]:
    """Decode image to small RGB grid via ffmpeg and compute luminance/saturation/color stats."""
    ffmpeg = _find_ffmpeg()
    cmd = [
        ffmpeg,
        "-v",
        "error",
        "-i",
        image_path,
        "-vf",
        f"scale={width}:{height}:flags=area",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-",
    ]
    raw = subprocess.check_output(cmd)
    expected = width * height * 3
    if len(raw) < expected:
        raise RuntimeError(f"Unexpected RGB buffer size for {image_path}: {len(raw)} < {expected}")

    lumas: list[float] = []
    sats: list[float] = []
    r_sum = g_sum = b_sum = 0.0
    n = 0

    for y in range(height):
        for x in range(width):
            if border_only:
                # Ignore central board region (approx middle 44% width x 58% height)
                if (0.28 * width <= x <= 0.72 * width) and (0.20 * height <= y <= 0.78 * height):
                    continue
            idx = (y * width + x) * 3
            r = raw[idx] / 255.0
            g = raw[idx + 1] / 255.0
            b = raw[idx + 2] / 255.0
            luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
            mx = max(r, g, b)
            mn = min(r, g, b)
            sat = 0.0 if mx == 0.0 else (mx - mn) / mx
            lumas.append(luma)
            sats.append(sat)
            r_sum += r
            g_sum += g
            b_sum += b
            n += 1

    mean_luma = sum(lumas) / n
    mean_sat = sum(sats) / n
    var_luma = sum((v - mean_luma) ** 2 for v in lumas) / n
    return {
        "mean_luma": round(mean_luma, 4),
        "std_luma": round(math.sqrt(var_luma), 4),
        "mean_sat": round(mean_sat, 4),
        "mean_r": round(r_sum / n, 4),
        "mean_g": round(g_sum / n, 4),
        "mean_b": round(b_sum / n, 4),
    }


def _compare_stats(ref_stats: dict[str, float], cand_stats: dict[str, float]) -> dict[str, Any]:
    luma_delta = round(cand_stats["mean_luma"] - ref_stats["mean_luma"], 4)
    sat_delta = round(cand_stats["mean_sat"] - ref_stats["mean_sat"], 4)
    rgb_dist = round(
        math.sqrt(
            (cand_stats["mean_r"] - ref_stats["mean_r"]) ** 2
            + (cand_stats["mean_g"] - ref_stats["mean_g"]) ** 2
            + (cand_stats["mean_b"] - ref_stats["mean_b"]) ** 2
        ),
        4,
    )
    # Dark medieval palette check: avoid overly bright or overly saturated outputs
    palette_ok = abs(luma_delta) <= 0.14 and abs(sat_delta) <= 0.22 and rgb_dist <= 0.20
    return {
        "ref": ref_stats,
        "candidate": cand_stats,
        "luma_delta": luma_delta,
        "sat_delta": sat_delta,
        "rgb_distance": rgb_dist,
        "palette_status": "PASS" if palette_ok else "ADJUST_NEEDED",
    }


def build_asset_comparison(
    ref_path: str,
    render34_path: str,
    render_iso_path: str,
    out_png: str,
    label: str = "",
) -> dict[str, Any]:
    """Compose 3-panel side-by-side PNG (Ref | 3/4 | Isometric) and compute metrics JSON."""
    ffmpeg = _find_ffmpeg()
    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)

    # Normalize all 3 panels to 512x512 (pad ref with dark bg to preserve aspect) and hstack
    filter_complex = (
        "[0:v]scale=512:512:force_original_aspect_ratio=decrease,"
        "pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#0e1217[ref];"
        "[1:v]scale=512:512:force_original_aspect_ratio=decrease,"
        "pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#0e1217[r34];"
        "[2:v]scale=512:512:force_original_aspect_ratio=decrease,"
        "pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#0e1217[riso];"
        "[ref][r34][riso]hstack=inputs=3[out]"
    )
    subprocess.check_call(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-i",
            ref_path,
            "-i",
            render34_path,
            "-i",
            render_iso_path,
            "-filter_complex",
            filter_complex,
            "-map",
            "[out]",
            "-frames:v",
            "1",
            out_png,
        ]
    )

    ref_stats = _sample_rgb_stats(ref_path)
    iso_stats = _sample_rgb_stats(render_iso_path)
    r34_stats = _sample_rgb_stats(render34_path)
    metrics = {
        "mode": "asset_3panel",
        "label": label,
        "output_png": out_png,
        "panels": ["reference_crop", "render_3_4", "render_iso_game_angle"],
        "iso_vs_ref": _compare_stats(ref_stats, iso_stats),
        "r34_vs_ref": _compare_stats(ref_stats, r34_stats),
    }

    metrics_path = os.path.splitext(out_png)[0] + "_metrics.json"
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)
    return metrics


def build_scene_comparison(
    ref_path: str,
    live_path: str,
    out_png: str,
    label: str = "",
) -> dict[str, Any]:
    """Compose 2-panel side-by-side PNG (Reference Full | Live Game) + border atmosphere metrics."""
    ffmpeg = _find_ffmpeg()
    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)

    filter_complex = (
        "[0:v]scale=960:540:force_original_aspect_ratio=decrease,"
        "pad=960:540:(ow-iw)/2:(oh-ih)/2:color=#0b0f14[ref];"
        "[1:v]scale=960:540:force_original_aspect_ratio=decrease,"
        "pad=960:540:(ow-iw)/2:(oh-ih)/2:color=#0b0f14[live];"
        "[ref][live]hstack=inputs=2[out]"
    )
    subprocess.check_call(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-i",
            ref_path,
            "-i",
            live_path,
            "-filter_complex",
            filter_complex,
            "-map",
            "[out]",
            "-frames:v",
            "1",
            out_png,
        ]
    )

    ref_border = _sample_rgb_stats(ref_path, width=160, height=90, border_only=True)
    live_border = _sample_rgb_stats(live_path, width=160, height=90, border_only=True)
    ref_full = _sample_rgb_stats(ref_path, width=160, height=90, border_only=False)
    live_full = _sample_rgb_stats(live_path, width=160, height=90, border_only=False)

    metrics = {
        "mode": "scene_2panel",
        "label": label,
        "output_png": out_png,
        "panels": ["reference_atmosphere", "live_game_screenshot"],
        "outskirts_border_vs_ref": _compare_stats(ref_border, live_border),
        "full_frame_vs_ref": _compare_stats(ref_full, live_full),
    }

    metrics_path = os.path.splitext(out_png)[0] + "_metrics.json"
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)
    return metrics


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Outskirts visual comparison generator")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_asset = sub.add_parser("asset", help="Build 3-panel Blender asset comparison")
    p_asset.add_argument("--ref", required=True)
    p_asset.add_argument("--render34", required=True)
    p_asset.add_argument("--render-iso", required=True)
    p_asset.add_argument("--out", required=True)
    p_asset.add_argument("--label", default="")

    p_scene = sub.add_parser("scene", help="Build 2-panel live scene comparison")
    p_scene.add_argument("--ref", required=True)
    p_scene.add_argument("--live", required=True)
    p_scene.add_argument("--out", required=True)
    p_scene.add_argument("--label", default="")

    args = parser.parse_args(argv)
    if args.cmd == "asset":
        res = build_asset_comparison(args.ref, args.render34, args.render_iso, args.out, args.label)
    else:
        res = build_scene_comparison(args.ref, args.live, args.out, args.label)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
