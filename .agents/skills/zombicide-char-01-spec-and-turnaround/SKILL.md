---
name: zombicide-char-01-spec-and-turnaround
description: Stage 0, Stage 1, and Stage 1B of the Zombicide 3D character pipeline. Defines the action matrix (shared vs. exclusive clips), selects the rig archetype and sockets from archetypes.json, auto-discovers official Black Plague (-BP) concept art and 3D miniature sculpts, generates synthetic A-pose miniature & colored turnarounds via Nano Banana when no official miniature exists, and writes the strict visual_specs/<id>.json contract before modeling begins.
---

# Stage 0, 1 & 1B: Action Matrix, Official `-BP` References & Synthetic Turnaround

## Objectives

1. **List every action the character/zombie/item must perform (Stage 0)** before creating any geometry.
2. **Separate shared actions from exclusive actions:**
   - Humanoid shared library (`archetypes.json -> sharedActionsLibrary`): `repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, plus hero shared actions `abrir`, `magia`, `beber_pocao`, `comer`, `buscar`.
   - Exclusive actions: e.g. `rugir` (Abomination), `voar` (winged boss), or weapon-specific attacks.
3. **Select the rig archetype** from `tools/blender-characters/archetypes.json`:
   - `humanoid_hero`, `humanoid_zombie`, `humanoid_brute`, or `winged_quad_arm`.
4. **Discover Official Black Plague (`-BP`) References (Stage 1):**
   - Search `references/cards/zombies/` for `m*-BP*.webp` (official 3D miniature sculpt) and `f*-BP*.webp` (official illustration).
   - Search `references/cards/clean/survivors/black-plague/*.webp` for clean transparent survivor cutouts.
   - Copy active references to `previews/pipeline/references/`.
5. **Stage 1B — Synthetic `-BP` Miniature & A-Pose Turnaround (Nano Banana):**
   - Whenever a character lacks an official `m*-BP.webp` miniature (all survivors like Samson and custom bosses), generate two clean orthographic 3-view sheets (Front, Side Profile, Back) in neutral symmetrical A-pose with empty hands via Nano Banana (`image_gen:generate_image`) grounded in the official concept art:
     1. `previews/pipeline/references/synth_<id>_miniature_turnaround.jpg` (matte grey unpainted resin tabletop miniature style matching `mAbomination-BP.webp`).
     2. `previews/pipeline/references/synth_<id>_apose_turnaround.jpg` (clean colored dark-medieval PBR turnaround for Stages 4–5).
   - Keep official `references/cards/` files untouched; prefix generated references with `synth_` and visually verify every critical landmark against the official concept before proceeding to Stage 2.
6. **Author `tools/blender-characters/visual_specs/<id>.json`:**
   - Declare `colorSignatureChecks` (required & forbidden 8-bucket ratios).
   - Declare `silhouetteChecks.maxWaistToShoulderRatio`.
   - Declare every critical `visualLandmarks` item that MUST pass before approval.

## Verification Gate

- Archetype key exists in `tools/blender-characters/archetypes.json`.
- `visual_specs/<id>.json` exists with official `-BP` miniature (or verified Stage 1B `synth_<id>_miniature_turnaround.jpg`), clean concept art, color signature checks, and blocking visual landmarks.
