---
name: zombicide-char-02-silhouette-blockout
description: Stage 2 of the Zombicide 3D character pipeline. Builds and validates the primary silhouette and proportions in neutral A-pose inside Blender 5.3 against concept art and official (-BP) or Stage 1B synthetic miniatures, checking 5-band silhouette ratios across 5-to-15 iterations (20 hard cap).
---

# Stage 2: Silhouette & Proportion Blockout (A-Pose)

## Objectives

1. **Always model in neutral A-pose** — never bake the dynamic illustration pose into the bind mesh.
2. **Use the 3D miniature reference as volume ground truth:** official `references/cards/zombies/m*-BP*.webp` when available, or the verified Stage 1B Nano Banana sheet (`previews/pipeline/references/synth_<id>_miniature_turnaround.jpg`) for survivors and custom bosses.
3. **Coordinate contract:** `+Y` up, `+Z` forward in GLB export, origin centered in XZ between the soles (`min_y = 0.0`).
4. **Game-angle readability:** every character must read unmistakably at the orthographic isometric angle of `GameTable3D`.

## Iterative Verification Gate (5–15 Iterations; Hard Cap 20)

1. Use Blender MCP live viewport snapshots (`blender_viewport_snapshot`) for rapid proportion adjustments, then render `front`, `side`, `back`, `34`, and `iso` views via `character_style_kit.render_camera_view`.
2. Compose the 5-panel comparison PNG (`Concept | Miniature -BP / Synth | Front | 3/4 | Iso`) via `compare_character.py turnaround --miniature ...`.
3. Inspect both the PNG and the **5-band vertical silhouette metrics** (`head`, `shoulders`, `waist`, `hips`, `feet`, `waist_to_shoulder_ratio`):
   - Height matches `archetypes.json` (`heightRangeMeters`).
   - `waist_to_shoulder_ratio <= visual_specs/<id>.json -> silhouetteChecks.maxWaistToShoulderRatio`.
   - Feet rest cleanly on `Z = 0` with zero floating or floor sinking.
4. Iterate **5 to 15 times** (up to 20 max) until silhouette readability and proportion ratios pass strictly.
