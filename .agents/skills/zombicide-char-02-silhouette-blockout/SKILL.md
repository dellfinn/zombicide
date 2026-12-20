---
name: zombicide-char-02-silhouette-blockout
description: Stage 2 of the Zombicide 3D character pipeline. Builds and validates the primary silhouette and proportions in neutral A-pose inside Blender 5.3, rendering Front, Side, Back, 3/4, and Isometric Game-Angle previews against the concept art across 5-to-10 iterations.
---

# Stage 2: Silhouette & Proportion Blockout (A-Pose)

## Objectives

1. **Always model in neutral A-pose** — never bake the dynamic illustration pose into the bind mesh.
2. **Coordinate contract:** `+Y` up, `+Z` forward in GLB export, origin centered in XZ between the soles (`min_y = 0.0`).
3. **Hybrid organic approach:** start from a clean parameterized humanoid/brute base mesh (or MakeHuman CC0 base with morph targets) rather than raw primitives, then block out major silhouette volumes (shoulder width, belly/chest mass, beard/hair volume, boots, gauntlets, wings/protrusions).
4. **Game-angle readability:** every character must read unmistakably at the orthographic isometric angle of `GameTable3D`. Exaggerate primary silhouette landmarks slightly (e.g., Samson's beard and heavy gauntlets; Abomination's massive hunched arms and shoulder spikes) so they read clearly on the board.

## Iterative Verification Gate (5–10 Iterations)

1. Render `front`, `side`, `back`, `34`, and `iso` views via `character_style_kit.render_camera_view`.
2. Compose the 4-panel comparison PNG (`Reference | Front | 3/4 | Iso`) via `compare_character.py turnaround`.
3. Inspect the PNG directly and verify:
   - Height matches `archetypes.json` (`heightRangeMeters`).
   - Head-to-body ratio, limb thickness, and silhouette landmarks match the reference.
   - Feet rest cleanly on `Z = 0` with zero floating or floor sinking.
4. Repeat refinements for **5 to 10 iterations** until silhouette readability passes in both `front` and `iso`.
