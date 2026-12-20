---
name: zombicide-char-00-pipeline-orchestrator
description: Master orchestrator for creating, auditing, and shipping 3D characters, zombies, and bosses for Zombicide using the standardized 8-stage Blender 5.3 + ffmpeg + Debug Studio 3D pipeline. Enforces official Black Plague (-BP) reference and 3D miniature grounding, 5-to-20 iteration visual verification, 8-bucket color signature checks, 5-band silhouette verification, blocking visual landmarks, archetype contracts, animation artifact detection, and live Three.js validation.
---

# Zombicide 3D Character Pipeline Orchestrator

Use this skill whenever the user asks to create, remodel, retexture, rig, animate, or audit a 3D survivor, zombie, abomination, or boss for Zombicide.

## Core Rules

1. **Auto-discover official Black Plague (`-BP`) references — or synthesize via Stage 1B (Nano Banana):**
   - **3D Miniature Sculpts (silhouette & volume truth):** `references/cards/zombies/m*-BP*.webp` (official) or `previews/pipeline/references/synth_<id>_miniature_turnaround.jpg` (generated in Stage 1B via Nano Banana when no official miniature exists).
   - **Clean Concept & Colored A-Pose Turnaround:** `references/cards/zombies/f*-BP*.webp`, `references/cards/clean/survivors/black-plague/*.webp`, and optional `previews/pipeline/references/synth_<id>_apose_turnaround.jpg`.
   - Always copy active references to `previews/pipeline/references/` and define `tools/blender-characters/visual_specs/<id>.json`.
2. **Follow all 8 stages (0–7) in order** using the specialized sub-skills:
   - **Stage 0, 1 & 1B:** `zombicide-char-01-spec-and-turnaround`
   - **Stage 2:** `zombicide-char-02-silhouette-blockout`
   - **Stage 3:** `zombicide-char-03-detail-and-topology`
   - **Stage 4 & 5:** `zombicide-char-04-lookdev-and-textures`
   - **Stage 6:** `zombicide-char-05-rig-and-sockets`
   - **Stage 7:** `zombicide-char-06-animations-and-qa`
3. **Calibrated Per-Stage Iteration Policy (5–20 global cap):**
   - Stage 2 (Silhouette): `5–15` · Stage 3 (Details/Landmarks): `5–15` · Stages 4–5 (Lookdev/Colors): `5–10` · Stages 6–7 (Rig/Animations): `3–10`.
   - Use Blender MCP live viewport snapshots (`blender_viewport_snapshot`) for fast interactive refinement when Blender is open, and headless `audit_character.py` as the reproducible CI/Debug Studio gate.
4. **Anti-False-Positive Rule:** Global RGB averages or bounding-box height NEVER approve a character on their own. Any failure in **8-bucket color signatures**, **5-band silhouette waist-to-shoulder ratio**, or **critical visual landmarks** strictly fails the gate (`FAIL`).
5. **Archetype Contracts (`tools/blender-characters/archetypes.json`):** Every actor MUST belong to a declared archetype (`humanoid_hero`, `humanoid_zombie`, `humanoid_brute`, or `winged_quad_arm`) with canonical bone names, sockets, polycount budgets, and shared action lists.
6. **Debug Studio 3D Integration:** Publish every character's QA report, 4/5-panel turnaround comparison, color signature checks, visual landmarks, and 5-frame animation contact sheets to `previews/pipeline/<id>/` and update `previews/pipeline/pilot_manifest.json` so the user can inspect everything live at:
   `http://localhost:5173/debug/studio?modelo=<id>&aba=pipeline`

## Canonical Commands

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
# Run headless Blender 5.3 strict audit + 5-20 iterations + animation contact sheets
/Applications/Blender.app/Contents/MacOS/Blender --background \
  --python tools/blender-characters/audit_character.py -- \
  --id <id> --label "<Label>" --archetype <archetype> \
  --model previews/<dir>/<id>.glb --anim previews/animacoes/<id>.glb \
  --visual-spec tools/blender-characters/visual_specs/<id>.json \
  --out-dir previews/pipeline/<id> --iterations 5
```

## Acceptance Checklist

- [ ] Official `-BP` miniature (when available) + clean concept art registered in `visual_specs/<id>.json` and copied to `previews/pipeline/references/`.
- [ ] All 8 stage gates evaluated (`PASS` on all critical visual landmarks, 8-bucket color signature, and 5-band silhouette; zero unresolved `FAIL`).
- [ ] Minimum 5 iterations (up to 20) logged with 4/5-panel visual comparisons (`_iter_XX_compare.png`).
- [ ] Every animation clip has a 5-frame contact sheet (`_anim_<clip>_sheet.png`) and passes automated artifact checks (non-frozen motion, grounding, bbox stability, loop seam).
- [ ] Verified live in Playwright on `http://localhost:5173/debug/studio?modelo=<id>&aba=pipeline` with zero console errors.
