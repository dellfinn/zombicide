---
name: zombicide-char-03-detail-and-topology
description: Stage 3 of the Zombicide 3D character pipeline. Adds facial features, hair/beard, layered medieval clothing, armor, and detachable weapons while enforcing blocking visual landmarks from visual_specs/<id>.json, deformation-ready topology, triangle budgets, and clean UVMap + UVMap_AO unwrapping across 5-to-20 iterations.
---

# Stage 3: Details, Visual Landmarks, Deformation Topology & UVs

## Objectives

1. **Satisfy Every Critical Visual Landmark:** sculpt/model every required landmark in `tools/blender-characters/visual_specs/<id>.json` (e.g., executioner hood, hangman's noose rope, asymmetric forearm bone protrusions, torn loincloth, ankle wraps; or Samson's voluminous white beard, dark forged-iron apron, bare muscular arms, and heavy gauntlets). Never substitute generic fantasy tropes (like symmetric orc spikes or clean shorts).
2. **Separate Swappable Gear:** keep weapons (`Martelo`, `Espada`, `Arco`, `Escudo`, etc.) as separate objects or cleanly named presentation nodes so the Three.js equipment system can hide them and attach runtime items to `RightHand`/`LeftHand`.
3. **Deformation-Ready Topology:** clean edge loops around shoulders, elbows, wrists, hips, knees, ankles, and neck; respect `polyBudget` in `archetypes.json`.
4. **Consistent UV Unwrapping:** create `UVMap` and `UVMap_AO` (non-overlapping packed islands for Cycles AO baking).

## Verification Gate (5–20 Iterations)

- Run `audit_character.py --visual-spec tools/blender-characters/visual_specs/<id>.json`:
  - `triangleCount` within budget and at least one valid UV layer.
  - **Every critical landmark in `visualLandmarks` visually confirmed `PASS`** on the 5-panel comparison PNG. Any `FAIL` landmark strictly blocks Stage 3.
- Iterate **5 to 20 times** until all landmarks, details, and topology pass.
