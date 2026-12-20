---
name: zombicide-char-04-lookdev-and-textures
description: Stage 4 and Stage 5 of the Zombicide 3D character pipeline. Applies the shared dark medieval color palette (character_style_kit.py), PBR materials, Cycles Ambient Occlusion bake, and dirt/blood/wear layers, validating 8-bucket color signatures and L1 histogram distance against official concept art across 5-to-20 iterations.
---

# Stage 4 & 5: Color Blocking, 8-Bucket Color Signature, PBR Textures & Blood

## Objectives

1. **Color Blocking (Stage 4):** assign base albedo colors from `CHARACTER_PALETTE` in `tools/blender-characters/character_style_kit.py` strictly matching the character's official concept art (`f*-BP.webp` or `clean/survivors/black-plague/*.webp`).
2. **PBR Materials, Dirt, Blood & AO (Stage 5):**
   - Use `create_weathered_pbr_material` (or painted PBR maps) for distinct surface response: matte skin/cloth (`roughness 0.72–0.92`), worn leather (`0.55–0.75`), forged iron/steel (`metallic 0.75–0.90`, `roughness 0.35–0.55`), and glossy fresh blood (`roughness 0.18–0.32`) vs. matte dried blood (`0.70–0.85`).
   - Bake Cycles Ambient Occlusion onto `UVMap_AO` and wire `glTF Material Output -> Occlusion`.
   - **Lighting Rule:** never bake directional scene lighting into albedo textures. Lighting belongs to the neutral studio rig (`setup_character_studio_rig`) and the Three.js tabletop scene.

## Iterative Verification Gate (5–20 Iterations)

1. Render Front, 3/4, and Isometric Game-Angle views under the standardized studio rig.
2. Run `audit_character.py --visual-spec tools/blender-characters/visual_specs/<id>.json` to evaluate:
   - **8-bucket Color Signature (`colorSignatureChecks`):** verifies mandatory hues (e.g., `warm_skin_flesh`, `crimson_blood`, `neutral_white_grey`, `slate_blue`) and caps forbidden drift (e.g., `green_olive_undead <= 22%` to catch generic green-orc skin).
   - **L1 Color Histogram Distance (`hist_distance <= 0.48`)** plus `luma_delta`, `sat_delta`, `rgb_distance`.
3. Any failed color signature check strictly returns `FAIL` — global RGB averages never override missing blood or wrong base hues.
4. Iterate **5 to 20 times** adjusting albedo value, saturation, roughness contrast, and dirt/blood masks until all color signatures and visual checks pass.
