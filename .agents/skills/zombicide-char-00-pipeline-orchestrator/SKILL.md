---
name: zombicide-char-00-pipeline-orchestrator
description: Master orchestrator for creating, auditing, and shipping 3D characters, zombies, and bosses for Zombicide using the standardized 8-stage Blender 5.3 + ffmpeg + Debug Studio 3D pipeline. Enforces concept-art grounding at every stage, 5-to-10 iteration visual verification, archetype contracts, animation artifact detection, and live Three.js validation.
---

# Zombicide 3D Character Pipeline Orchestrator

Use this skill whenever the user asks to create, remodel, retexture, rig, animate, or audit a 3D survivor, zombie, abomination, or boss for Zombicide.

## Core Rules

1. **Always ground in the concept art reference** stored in `references/characters/` and `previews/pipeline/references/`. Never guess silhouettes, colors, or proportions without side-by-side comparison.
2. **Follow all 8 stages (0–7) in order** using the specialized sub-skills:
   - **Stage 0 & 1:** `zombicide-char-01-spec-and-turnaround`
   - **Stage 2:** `zombicide-char-02-silhouette-blockout`
   - **Stage 3:** `zombicide-char-03-detail-and-topology`
   - **Stage 4 & 5:** `zombicide-char-04-lookdev-and-textures`
   - **Stage 6:** `zombicide-char-05-rig-and-sockets`
   - **Stage 7:** `zombicide-char-06-animations-and-qa`
3. **Mandatory 5-to-10 Iteration Policy:** Whenever a visual, palette, topology, rig, or animation gate is not yet `PASS`, iterate **at least 5 times and at most 10 times**, saving numbered comparison PNGs (`iter_01`..`iter_10`) and `_metrics.json` on each pass. Never stop on iteration 1 if defects remain.
4. **Archetype Contracts (`tools/blender-characters/archetypes.json`):** Every actor MUST belong to a declared archetype (`humanoid_hero`, `humanoid_zombie`, `humanoid_brute`, or `winged_quad_arm`) with canonical bone names, sockets, polycount budgets, and shared action lists.
5. **Debug Studio 3D Integration:** Publish every character's QA report, 4-panel turnaround comparison, and 5-frame animation contact sheets to `previews/pipeline/<id>/` and update `previews/pipeline/pilot_manifest.json` so the user can inspect everything live at:
   `http://localhost:5173/debug/studio?modelo=<id>&aba=pipeline`

## Canonical Commands

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
# Run headless Blender 5.3 audit + 5-10 iterations + animation contact sheets
/Applications/Blender.app/Contents/MacOS/Blender --background \
  --python tools/blender-characters/audit_character.py -- \
  --id <id> --label "<Label>" --archetype <archetype> \
  --model previews/<dir>/<id>.glb --anim previews/animacoes/<id>.glb \
  --ref references/characters/ref_<id>_concept.png \
  --ref-web /previews/pipeline/references/ref_<id>_concept.png \
  --out-dir previews/pipeline/<id> --iterations 5
```

## Acceptance Checklist

- [ ] Reference art preserved in `references/characters/` and `previews/pipeline/references/`.
- [ ] All 8 stage gates evaluated (`PASS` or documented `WARN` with rationale; zero unresolved `FAIL`).
- [ ] Minimum 5 iterations logged with visual comparisons (`_iter_XX_compare.png`).
- [ ] Every animation clip has a 5-frame contact sheet (`_anim_<clip>_sheet.png`) and passes automated artifact checks (non-frozen motion, grounding, bbox stability, loop seam).
- [ ] Verified live in Playwright on `http://localhost:5173/debug/studio?modelo=<id>&aba=pipeline` with zero console errors.
