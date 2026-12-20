---
name: zombicide-char-06-animations-and-qa
description: Stage 7 of the Zombicide 3D character pipeline. Applies shared animation libraries (idle, walk, run, attack, hit, death, drink, eat, open, cast), renders 5-frame contact sheets per clip, runs automated animation artifact checks (grounding, bbox stability, loop seam, motion), and validates live in Debug Studio 3D via Playwright across 5-to-20 iterations.
---

# Stage 7: Shared Animations, Artifact Detection & Live Debug Studio QA

## Objectives

1. **Apply Shared Actions First:** retarget the archetype's shared clips (`repouso`, `andar`, `correr`, `atacar`, `dano`, `morrer`, plus hero actions `abrir`, `magia`, `beber_pocao`, `comer`, `buscar`) into an animation-only GLB (`previews/animacoes/<id>.glb`) with zero duplicate meshes or textures.
2. **Author Exclusive Clips Only When Needed:** add signature moves (e.g., heavy two-handed warhammer slam, Abomination roar, winged flight) while keeping canonical bone names intact.
3. **Automated Frame-by-Frame Artifact Detection:**
   - Run `tools/blender-characters/audit_character.py --visual-spec tools/blender-characters/visual_specs/<id>.json` to sample 5 keyframes (`0%`, `25%`, `50%`, `75%`, `100%`) per clip and build horizontal contact sheets (`_anim_<clip>_sheet.png`).
   - Verify every automated check passes:
     - **Motion check (`maxMotionDelta`):** catches frozen/unlinked clips.
     - **Grounding (`groundingMinZ` / `groundingMaxZ`):** catches sinking feet or floating cycles.
     - **Skinning stability (`bboxExplosionRatio`):** catches stray vertices or limb explosions.
     - **Loop continuity (`loopSeamDelta`):** catches jarring snaps between frame `0%` and `100%` on looping clips.
4. **Visual Inspection & 5–20 Iteration Loop:** open every generated contact sheet PNG and inspect for subtle clipping, twisted wrists, or awkward silhouettes. Iterate **5 to 20 times** until all clips pass both automated metrics and visual review.
5. **Live Debug Studio 3D + Playwright Proof:**
   - Update `previews/pipeline/pilot_manifest.json`.
   - Open `http://localhost:5173/debug/studio?modelo=<id>&aba=pipeline` in a dedicated Playwright tab (`browser_tabs`).
   - Confirm zero console errors, verify live 3D playback of every clip, and inspect color signatures + visual landmarks + animation strips.
