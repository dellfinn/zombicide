---
name: zombicide-char-02-silhouette-blockout
description: Stage 2 of the Zombicide 3D character pipeline. Builds and validates the primary silhouette and proportions in neutral A-pose inside Blender 5.3 against both concept art and official Black Plague 3D miniatures (m*-BP.webp), checking 5-band silhouette ratios across 5-to-20 iterations.
---

# Stage 2: Silhouette & Proportion Blockout (A-Pose)

## Objectives

1. **Always model in neutral A-pose** — never bake the dynamic illustration pose into the bind mesh.
2. **Use the official 3D miniature (`m*-BP.webp`) as volume ground truth** whenever available in `references/cards/zombies/`. Match the exact anatomical extremes (e.g., Abomination's ultra-narrow skeletal waist vs. massive hunched arms, executioner hood, torn loincloth).
3. **Coordinate contract:** `+Y` up, `+Z` forward in GLB export, origin centered in XZ between the soles (`min_y = 0.0`).
4. **Game-angle readability:** every character must read unmistakably at the orthographic isometric angle of `GameTable3D`.

## Iterative Verification Gate (5–20 Iterations)

1. Render `front`, `side`, `back`, `34`, and `iso` views via `character_style_kit.render_camera_view`.
2. Compose the 5-panel comparison PNG (`Concept | Official Miniature -BP | Front | 3/4 | Iso`) via `compare_character.py turnaround --miniature ...`.
3. Inspect both the PNG and the **5-band vertical silhouette metrics** (`head`, `shoulders`, `waist`, `hips`, `feet`, `waist_to_shoulder_ratio`):
   - Height matches `archetypes.json` (`heightRangeMeters`).
   - `waist_to_shoulder_ratio <= visual_specs/<id>.json -> silhouetteChecks.maxWaistToShoulderRatio`.
   - Feet rest cleanly on `Z = 0` with zero floating or floor sinking.
4. Repeat refinements for **5 to 20 iterations** until silhouette readability and proportion ratios pass strictly against both concept and `-BP` miniature.
