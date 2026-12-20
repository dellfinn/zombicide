---
name: zombicide-char-03-detail-and-topology
description: Stage 3 of the Zombicide 3D character pipeline. Adds facial features, hair/beard, layered medieval clothing, armor, and detachable weapons while enforcing deformation-ready topology, triangle budgets, and clean UVMap + UVMap_AO unwrapping.
---

# Stage 3: Details, Deformation Topology & UV Unwrapping

## Objectives

1. **Secondary & Tertiary Details:** sculpt/model eyes, brow, jaw/teeth, beard/hair clumps, leather straps, buckles, armor plates, torn cloth, ropes, and scars strictly grounded in `references/characters/ref_<id>_concept.png`.
2. **Separate Swappable Gear:** keep weapons (`Martelo`, `Espada`, `Arco`, `Escudo`, etc.) as separate objects or cleanly named presentation nodes so the Three.js equipment system can hide them and attach runtime items to `RightHand`/`LeftHand`.
3. **Deformation-Ready Topology:**
   - Maintain clean edge loops around shoulders, elbows, wrists, hips, knees, ankles, and neck so animations bend without collapsing.
   - Remove doubles, non-manifold stray triangles, and inverted normals.
   - Respect `polyBudget` in `tools/blender-characters/archetypes.json` (`recommendedMaxTris` vs. `hardCeilingTris`).
4. **Consistent UV Unwrapping:**
   - Create `UVMap` (primary PBR texture coordinates with uniform texel density) and `UVMap_AO` (non-overlapping packed islands for Cycles AO baking).

## Verification Gate

- Run `collect_mesh_and_rig_telemetry` in `character_style_kit.py`:
  - `triangleCount` within budget.
  - At least one valid UV layer (`UVMap`).
  - Zero disconnected floating debris in studio front/back/side renders.
- Iterate **5–10 times** if silhouette details, seams, or polycount fail review.
