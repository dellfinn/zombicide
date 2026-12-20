#!/usr/bin/env python3
"""Strict visual comparison, color-cluster verification & animation QA for 3D characters.

Uses only Python stdlib + ffmpeg (zero PIL/numpy dependency).
Upgrades over basic RGB averaging:
  1. 8-bucket Color-Cluster / Accent Signature (catches missing crimson blood, wrong
     green-orc skin, missing white beard, missing slate-blue pants, etc.).
  2. 5-band Vertical Silhouette Profile (checks waist-to-shoulder ratio & proportions).
  3. 4-panel or 5-panel Turnaround Comparison (Concept | [Official BP Miniature] | Front | 3/4 | Iso).
  4. 5-frame Animation Contact Sheet with automated artifact detection.
  5. Iteration Policy: MIN_ITERATIONS = 5, MAX_ITERATIONS = 20.
"""

from __future__ import annotations

import argparse
import colorsys
import json
import math
import os
import shutil
import subprocess
import sys
from typing import Any, Sequence


MIN_ITERATIONS = 5
MAX_ITERATIONS = 20

COLOR_BUCKETS = (
    "neutral_white_grey",
    "neutral_charcoal_iron",
    "crimson_blood",
    "warm_skin_flesh",
    "warm_brown_leather",
    "green_olive_undead",
    "slate_blue",
    "other_accent",
)


def find_ffmpeg() -> str:
    for candidate in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", shutil.which("ffmpeg")):
        if candidate and os.path.isfile(candidate):
            return candidate
    raise RuntimeError("ffmpeg not found in PATH or /opt/homebrew/bin/ffmpeg")


def _decode_rgb_grid(image_path: str, width: int = 128, height: int = 128) -> bytes:
    ffmpeg = find_ffmpeg()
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
    return raw


def _estimate_backdrop_rgb(raw: bytes, width: int, height: int) -> tuple[float, float, float]:
    corners = [
        (0, 0),
        (width - 1, 0),
        (0, height - 1),
        (width - 1, height - 1),
        (2, 2),
        (width - 3, 2),
    ]
    r_sum = g_sum = b_sum = 0.0
    for x, y in corners:
        idx = (y * width + x) * 3
        r_sum += raw[idx] / 255.0
        g_sum += raw[idx + 1] / 255.0
        b_sum += raw[idx + 2] / 255.0
    n = len(corners)
    return (r_sum / n, g_sum / n, b_sum / n)


def classify_rgb_bucket(r: float, g: float, b: float) -> str:
    """Classify a foreground sRGB pixel [0..1] into a semantic dark-medieval color bucket."""
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    h_deg = h * 360.0

    # Low-saturation neutrals (white/grey beard, bone highlights, charcoal/forged iron)
    if s < 0.16:
        if v >= 0.48:
            return "neutral_white_grey"
        return "neutral_charcoal_iron"

    # Crimson / dried or fresh blood (red hues with clear redness over green/blue)
    if (h_deg <= 16.0 or h_deg >= 338.0) and s >= 0.34 and v >= 0.10 and (r - g) >= 0.10:
        return "crimson_blood"

    # Slate blue / blue-grey cloth (Samson's pants, steel reflections)
    if 190.0 <= h_deg <= 258.0 and s >= 0.14:
        return "slate_blue"

    # Green / olive / sickly green-grey undead skin (catches green-orc drift!)
    if 52.0 <= h_deg <= 165.0 and s >= 0.12:
        return "green_olive_undead"

    # Warm skin / pale necrotic beige vs. darker warm brown leather/hair
    if 14.0 <= h_deg < 52.0:
        if v >= 0.44 and s <= 0.62:
            return "warm_skin_flesh"
        return "warm_brown_leather"

    return "other_accent"


def sample_foreground_rgb_stats(
    image_path: str,
    width: int = 128,
    height: int = 128,
    bg_threshold: float = 0.085,
) -> dict[str, Any]:
    """Compute foreground-masked luma/sat/RGB stats + 8-bucket color histogram + 5-band silhouette."""
    raw = _decode_rgb_grid(image_path, width=width, height=height)
    bg_r, bg_g, bg_b = _estimate_backdrop_rgb(raw, width, height)

    lumas: list[float] = []
    sats: list[float] = []
    r_sum = g_sum = b_sum = 0.0
    buckets = {k: 0 for k in COLOR_BUCKETS}
    fg_pixels: list[tuple[int, int]] = []
    total = width * height

    for y in range(height):
        for x in range(width):
            idx = (y * width + x) * 3
            r = raw[idx] / 255.0
            g = raw[idx + 1] / 255.0
            b = raw[idx + 2] / 255.0
            dist_bg = math.sqrt((r - bg_r) ** 2 + (g - bg_g) ** 2 + (b - bg_b) ** 2)
            if dist_bg < bg_threshold:
                continue
            luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
            mx = max(r, g, b)
            mn = min(r, g, b)
            sat = 0.0 if mx == 0.0 else (mx - mn) / mx
            lumas.append(luma)
            sats.append(sat)
            r_sum += r
            g_sum += g
            b_sum += b
            buckets[classify_rgb_bucket(r, g, b)] += 1
            fg_pixels.append((x, y))

    fg_count = len(fg_pixels)
    if fg_count < int(total * 0.02):
        lumas.clear()
        sats.clear()
        r_sum = g_sum = b_sum = 0.0
        buckets = {k: 0 for k in COLOR_BUCKETS}
        fg_pixels.clear()
        for y in range(height):
            for x in range(width):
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
                buckets[classify_rgb_bucket(r, g, b)] += 1
                fg_pixels.append((x, y))
        fg_count = len(fg_pixels)

    mean_luma = sum(lumas) / fg_count
    mean_sat = sum(sats) / fg_count
    var_luma = sum((v - mean_luma) ** 2 for v in lumas) / fg_count
    color_hist = {k: round(buckets[k] / fg_count, 4) for k in COLOR_BUCKETS}

    # 5-band vertical silhouette profile (top=head -> bottom=feet)
    ys = [p[1] for p in fg_pixels]
    min_y, max_y = min(ys), max(ys)
    span_y = max(1, max_y - min_y)
    band_spans: list[float] = []
    for band in range(5):
        y0 = min_y + int(span_y * (band / 5.0))
        y1 = min_y + int(span_y * ((band + 1) / 5.0))
        band_xs = [x for x, y in fg_pixels if y0 <= y <= y1]
        if band_xs:
            band_spans.append(round((max(band_xs) - min(band_xs) + 1) / width, 4))
        else:
            band_spans.append(0.0)

    shoulder_w = max(band_spans[1], 0.001)
    waist_w = band_spans[2]
    waist_to_shoulder = round(waist_w / shoulder_w, 3)

    return {
        "foreground_ratio": round(fg_count / total, 4),
        "mean_luma": round(mean_luma, 4),
        "std_luma": round(math.sqrt(var_luma), 4),
        "mean_sat": round(mean_sat, 4),
        "mean_r": round(r_sum / fg_count, 4),
        "mean_g": round(g_sum / fg_count, 4),
        "mean_b": round(b_sum / fg_count, 4),
        "color_hist": color_hist,
        "silhouette_bands": {
            "head": band_spans[0],
            "shoulders": band_spans[1],
            "waist": band_spans[2],
            "hips": band_spans[3],
            "feet": band_spans[4],
            "waist_to_shoulder_ratio": waist_to_shoulder,
        },
    }


def evaluate_color_signature(
    cand_hist: dict[str, float],
    signature_checks: Sequence[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Verify mandatory character color buckets (e.g., crimson blood, white beard, no green orc skin)."""
    results: list[dict[str, Any]] = []
    for chk in signature_checks:
        bucket = chk["bucket"]
        actual = float(cand_hist.get(bucket, 0.0))
        min_r = float(chk.get("minRatio", 0.0))
        max_r = float(chk.get("maxRatio", 1.0))
        ok = min_r <= actual <= max_r
        results.append({
            "bucket": bucket,
            "label": chk.get("label", bucket),
            "actualRatio": round(actual, 4),
            "minRatio": min_r,
            "maxRatio": max_r,
            "status": "PASS" if ok else "FAIL",
        })
    return results


def compare_palette_stats(
    ref_stats: dict[str, Any],
    cand_stats: dict[str, Any],
    signature_checks: Sequence[dict[str, Any]] | None = None,
    max_luma_delta: float = 0.16,
    max_sat_delta: float = 0.22,
    max_rgb_dist: float = 0.20,
    max_hist_dist: float = 0.48,
) -> dict[str, Any]:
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

    ref_hist = ref_stats.get("color_hist", {})
    cand_hist = cand_stats.get("color_hist", {})
    if ref_hist and cand_hist:
        hist_l1 = round(
            0.5 * sum(abs(float(ref_hist.get(k, 0.0)) - float(cand_hist.get(k, 0.0))) for k in COLOR_BUCKETS),
            4,
        )
    else:
        hist_l1 = 0.0

    sig_results = evaluate_color_signature(cand_hist, signature_checks or [])
    sig_ok = all(r["status"] == "PASS" for r in sig_results)

    basic_ok = (
        abs(luma_delta) <= max_luma_delta
        and abs(sat_delta) <= max_sat_delta
        and rgb_dist <= max_rgb_dist
        and hist_l1 <= max_hist_dist
    )

    if not sig_ok or hist_l1 > max_hist_dist:
        status = "FAIL"
    elif basic_ok:
        status = "PASS"
    else:
        status = "ADJUST_NEEDED"

    return {
        "ref": ref_stats,
        "candidate": cand_stats,
        "luma_delta": luma_delta,
        "sat_delta": sat_delta,
        "rgb_distance": rgb_dist,
        "hist_distance": hist_l1,
        "signature_checks": sig_results,
        "palette_status": status,
    }


def compute_image_mad(image_a: str, image_b: str, width: int = 96, height: int = 96) -> float:
    raw_a = _decode_rgb_grid(image_a, width=width, height=height)
    raw_b = _decode_rgb_grid(image_b, width=width, height=height)
    n = width * height * 3
    total_diff = 0
    for i in range(n):
        total_diff += abs(raw_a[i] - raw_b[i])
    return round(total_diff / (n * 255.0), 5)


def build_turnaround_comparison(
    ref_path: str,
    front_path: str,
    render34_path: str,
    iso_path: str,
    out_png: str,
    label: str = "",
    miniature_path: str | None = None,
    signature_checks: Sequence[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compose 4- or 5-panel PNG (Concept | [Miniature BP] | Front | 3/4 | Iso) + strict metrics."""
    ffmpeg = find_ffmpeg()
    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)

    panel_paths = [ref_path]
    panel_names = ["reference_concept"]
    if miniature_path and os.path.isfile(miniature_path):
        panel_paths.append(miniature_path)
        panel_names.append("official_miniature_bp")
    panel_paths.extend([front_path, render34_path, iso_path])
    panel_names.extend(["render_front", "render_3_4", "render_iso_game_angle"])

    inputs: list[str] = []
    filters: list[str] = []
    labels: list[str] = []
    for idx, p in enumerate(panel_paths):
        inputs.extend(["-i", p])
        filters.append(
            f"[{idx}:v]scale=400:400:force_original_aspect_ratio=decrease,"
            f"pad=400:400:(ow-iw)/2:(oh-ih)/2:color=#11161d[p{idx}]"
        )
        labels.append(f"[p{idx}]")

    filter_complex = ";".join(filters) + f";{''.join(labels)}hstack=inputs={len(panel_paths)}[out]"
    subprocess.check_call(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            *inputs,
            "-filter_complex",
            filter_complex,
            "-map",
            "[out]",
            "-frames:v",
            "1",
            out_png,
        ]
    )

    ref_stats = sample_foreground_rgb_stats(ref_path)
    front_stats = sample_foreground_rgb_stats(front_path)
    r34_stats = sample_foreground_rgb_stats(render34_path)
    iso_stats = sample_foreground_rgb_stats(iso_path)

    metrics = {
        "mode": f"character_{len(panel_paths)}panel_turnaround",
        "label": label,
        "output_png": out_png,
        "panels": panel_names,
        "front_vs_ref": compare_palette_stats(ref_stats, front_stats, signature_checks=signature_checks),
        "r34_vs_ref": compare_palette_stats(ref_stats, r34_stats, signature_checks=signature_checks),
        "iso_vs_ref": compare_palette_stats(ref_stats, iso_stats, signature_checks=signature_checks),
    }

    metrics_path = os.path.splitext(out_png)[0] + "_metrics.json"
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)
    return metrics


def evaluate_animation_artifacts(
    clip_name: str,
    is_loop: bool,
    frame_diffs: Sequence[float],
    loop_seam_delta: float,
    grounding_min_z: float,
    grounding_max_z: float,
    bbox_explosion_ratio: float,
    thresholds: dict[str, float] | None = None,
) -> dict[str, Any]:
    th = thresholds or {}
    max_pen = float(th.get("maxFloorPenetrationMeters", 0.08))
    max_float = float(th.get("maxFloatingMeters", 0.12))
    max_bbox = float(th.get("maxBboxExplosionRatio", 2.35))
    max_seam = float(th.get("maxLoopSeamDelta", 0.09))
    min_motion = float(th.get("minMotionDelta", 0.002))

    max_motion = max(frame_diffs) if frame_diffs else 0.0
    mean_motion = round(sum(frame_diffs) / len(frame_diffs), 5) if frame_diffs else 0.0

    issues: list[str] = []
    warnings: list[str] = []

    if max_motion < min_motion:
        issues.append(f"Clipe congelado ou sem movimento detectável (max_delta={max_motion:.5f} < {min_motion})")

    is_death = clip_name.strip().lower() in ("morrer", "death", "dead")
    if not is_death:
        if grounding_min_z < -max_pen:
            warnings.append(f"Pés atravessam o piso (min_z={grounding_min_z:.3f}m < -{max_pen:.2f}m)")
        if grounding_max_z > max_float:
            warnings.append(f"Personagem flutua acima do piso (max_min_z={grounding_max_z:.3f}m > {max_float:.2f}m)")

    if bbox_explosion_ratio > max_bbox:
        issues.append(
            f"Explosão de bounding box detectada ({bbox_explosion_ratio:.2f}x > {max_bbox:.2f}x — possível artefato de skinning)"
        )

    if is_loop and loop_seam_delta > max_seam:
        warnings.append(
            f"Tranco potencial no loop (delta início↔fim={loop_seam_delta:.4f} > {max_seam:.3f})"
        )

    status = "FAIL" if issues else ("WARN" if warnings else "PASS")
    return {
        "clip": clip_name,
        "isLoop": is_loop,
        "status": status,
        "maxMotionDelta": round(max_motion, 5),
        "meanMotionDelta": mean_motion,
        "loopSeamDelta": round(loop_seam_delta, 5),
        "groundingMinZ": round(grounding_min_z, 4),
        "groundingMaxZ": round(grounding_max_z, 4),
        "bboxExplosionRatio": round(bbox_explosion_ratio, 3),
        "issues": issues,
        "warnings": warnings,
    }


def build_animation_contact_sheet(
    frame_paths: Sequence[str],
    out_png: str,
    clip_name: str,
    is_loop: bool = False,
    grounding_min_z: float = 0.0,
    grounding_max_z: float = 0.0,
    bbox_explosion_ratio: float = 1.0,
    thresholds: dict[str, float] | None = None,
) -> dict[str, Any]:
    if len(frame_paths) < 2:
        raise ValueError("Need at least 2 frames to build an animation contact sheet.")

    ffmpeg = find_ffmpeg()
    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)

    inputs: list[str] = []
    filters: list[str] = []
    labels: list[str] = []
    for idx, fpath in enumerate(frame_paths):
        inputs.extend(["-i", fpath])
        filters.append(
            f"[{idx}:v]scale=320:320:force_original_aspect_ratio=decrease,"
            f"pad=320:320:(ow-iw)/2:(oh-ih)/2:color=#11161d[f{idx}]"
        )
        labels.append(f"[f{idx}]")

    filter_complex = ";".join(filters) + f";{''.join(labels)}hstack=inputs={len(frame_paths)}[out]"
    subprocess.check_call(
        [
            ffmpeg,
            "-y",
            "-v",
            "error",
            *inputs,
            "-filter_complex",
            filter_complex,
            "-map",
            "[out]",
            "-frames:v",
            "1",
            out_png,
        ]
    )

    frame_diffs = [
        compute_image_mad(frame_paths[i], frame_paths[i + 1])
        for i in range(len(frame_paths) - 1)
    ]
    loop_seam_delta = compute_image_mad(frame_paths[0], frame_paths[-1])

    report = evaluate_animation_artifacts(
        clip_name=clip_name,
        is_loop=is_loop,
        frame_diffs=frame_diffs,
        loop_seam_delta=loop_seam_delta,
        grounding_min_z=grounding_min_z,
        grounding_max_z=grounding_max_z,
        bbox_explosion_ratio=bbox_explosion_ratio,
        thresholds=thresholds,
    )
    report["contactSheetPng"] = out_png
    report["frameCount"] = len(frame_paths)
    report["frameDeltas"] = frame_diffs

    metrics_path = os.path.splitext(out_png)[0] + "_metrics.json"
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    return report


def validate_iteration_bounds(iteration: int, min_iter: int = MIN_ITERATIONS, max_iter: int = MAX_ITERATIONS) -> bool:
    return min_iter <= iteration <= max_iter


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Character 3D strict visual & animation QA comparator")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_turn = sub.add_parser("turnaround", help="Build 4- or 5-panel turnaround comparison")
    p_turn.add_argument("--ref", required=True)
    p_turn.add_argument("--miniature", default=None)
    p_turn.add_argument("--front", required=True)
    p_turn.add_argument("--render34", required=True)
    p_turn.add_argument("--iso", required=True)
    p_turn.add_argument("--out", required=True)
    p_turn.add_argument("--label", default="")

    p_anim = sub.add_parser("anim-sheet", help="Build animation contact sheet + artifact checks")
    p_anim.add_argument("--frames", nargs="+", required=True)
    p_anim.add_argument("--out", required=True)
    p_anim.add_argument("--clip", required=True)
    p_anim.add_argument("--loop", action="store_true")
    p_anim.add_argument("--min-z", type=float, default=0.0)
    p_anim.add_argument("--max-z", type=float, default=0.0)
    p_anim.add_argument("--bbox-ratio", type=float, default=1.0)

    args = parser.parse_args(argv)
    if args.cmd == "turnaround":
        res = build_turnaround_comparison(
            args.ref,
            args.front,
            args.render34,
            args.iso,
            args.out,
            label=args.label,
            miniature_path=args.miniature,
        )
    else:
        res = build_animation_contact_sheet(
            args.frames,
            args.out,
            clip_name=args.clip,
            is_loop=args.loop,
            grounding_min_z=args.min_z,
            grounding_max_z=args.max_z,
            bbox_explosion_ratio=args.bbox_ratio,
        )
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
