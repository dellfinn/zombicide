---
name: zombicide-char-01-spec-and-turnaround
description: Stage 0 and Stage 1 of the Zombicide 3D character pipeline. Defines the action matrix (shared vs. exclusive clips), selects the rig archetype and sockets from archetypes.json, sets polycount budgets, and prepares the concept art and A-pose turnaround reference before modeling begins.
---

# Stage 0 & 1: Action Matrix, Archetype Contract & Turnaround

## Objectives

1. **List every action the character/zombie/item must perform (Stage 0)** before creating any geometry.
2. **Separate shared actions from exclusive actions:**
   - Humanoid shared library (`archetypes.json -> sharedActionsLibrary`): `repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, plus hero shared actions `abrir`, `magia`, `beber_pocao`, `comer`, `buscar`.
   - Exclusive actions: e.g. `rugir` (Abomination), `voar` (winged boss), or weapon-specific attacks.
3. **Select the rig archetype** from `tools/blender-characters/archetypes.json`:
   - `humanoid_hero` (21-bone A-pose, `RightHand`/`LeftHand`/`Head`/`Spine2` sockets)
   - `humanoid_zombie` (21-bone A-pose, lighter poly budget `<= 10k` recommended)
   - `humanoid_brute` (21-bone brute A-pose with wider shoulder/hip clearance)
   - `winged_quad_arm` (extended custom skeleton with extra arms + wing chains)
4. **Lock Concept Art & Turnaround Reference (Stage 1):**
   - Save the authoritative board-game illustration to `references/characters/ref_<id>_concept.png` and `previews/pipeline/references/ref_<id>_concept.png`.
   - Document hidden areas (back of armor, rear cloak, underside of boots) explicitly so modeling stays consistent across iterations.
   - Extract key palette swatches from `tools/blender-characters/character_style_kit.py` (`CHARACTER_PALETTE`).

## Verification Gate

- Archetype key exists in `tools/blender-characters/archetypes.json`.
- Target height (meters), triangle budget, required sockets, and full clip list are written down.
- Reference image opens cleanly and is linked in the character spec.
