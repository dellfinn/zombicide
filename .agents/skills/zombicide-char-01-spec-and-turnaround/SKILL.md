---
name: zombicide-char-01-spec-and-turnaround
description: Stage 0 and Stage 1 of the Zombicide 3D character pipeline. Defines the action matrix (shared vs. exclusive clips), selects the rig archetype and sockets from archetypes.json, auto-discovers official Black Plague (-BP) concept art and 3D miniature sculpts, and writes the strict visual_specs/<id>.json contract before modeling begins.
---

# Stage 0 & 1: Action Matrix, Archetype Contract & Official `-BP` References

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
5. **Author `tools/blender-characters/visual_specs/<id>.json`:**
   - Declare `colorSignatureChecks` (required & forbidden 8-bucket ratios, e.g. `crimson_blood >= 3%`, `green_olive_undead <= 22%`, `neutral_white_grey >= 6%`).
   - Declare `silhouetteChecks.maxWaistToShoulderRatio`.
   - Declare every critical `visualLandmarks` item (hood, noose rope, protruding forearm bones, ragged loincloth, white beard, iron apron, slate-blue pants, etc.) that MUST be verified before approval.

## Verification Gate

- Archetype key exists in `tools/blender-characters/archetypes.json`.
- `visual_specs/<id>.json` exists with official `-BP` miniature (when applicable), clean concept art, color signature checks, and blocking visual landmarks.
