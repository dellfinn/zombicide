---
name: zombicide-char-04-lookdev-and-textures
description: Stage 4 and Stage 5 of the Zombicide 3D character pipeline. Applies the shared dark medieval color palette (character_style_kit.py), PBR materials, Cycles Ambient Occlusion bake, and dirt/blood/wear layers, validating foreground-masked color metrics against the concept art across 5-to-10 iterations.
---

# Stage 4 & 5: Color Blocking, PBR Textures, Weathering & Blood

## Objectives

1. **Color Blocking (Stage 4):** assign base albedo colors strictly from `CHARACTER_PALETTE` in `tools/blender-characters/character_style_kit.py` so survivors, zombies, and outskirts scenery share one cohesive dark-medieval palette.
2. **PBR Materials, Dirt, Blood & AO (Stage 5):**
   - Use `create_weathered_pbr_material` (or painted PBR maps) for distinct surface response: matte skin/cloth (`roughness 0.72–0.92`), worn leather (`0.55–0.75`), forged iron/steel (`metallic 0.75–0.90`, `roughness 0.35–0.55`), and glossy fresh blood (`roughness 0.18–0.32`) vs. matte dried blood (`0.70–0.85`).
   - Bake Cycles Ambient Occlusion onto `UVMap_AO` and wire `glTF Material Output -> Occlusion` so crevices pop in Three.js.
   - **Lighting Rule:** never bake directional scene lighting into albedo textures. Lighting belongs to the neutral studio rig (`setup_character_studio_rig`) and the Three.js tabletop scene.

## Iterative Verification Gate (5–10 Iterations)

1. Render Front, 3/4, and Isometric Game-Angle views under the standardized studio rig.
2. Run `python3 tools/blender-characters/compare_character.py turnaround` to generate the 4-panel PNG and foreground-masked metrics JSON (`luma_delta`, `sat_delta`, `rgb_distance`).
3. Verify `palette_status == "PASS"` and visually inspect grime/blood placement against `ref_<id>_concept.png`.
4. Iterate **5 to 10 times** adjusting albedo value, saturation, roughness contrast, and dirt/blood masks until the 4-panel comparison passes.
