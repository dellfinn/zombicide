---
name: zombicide-image-to-3d
description: Generates free high-detail organic 3D models (.glb) from clean concept images via Hugging Face ZeroGPU Spaces (Hunyuan3D-2.1, Hunyuan3D-2mv, Hunyuan3D-2, Microsoft TRELLIS.2), optimizes them headlessly with Blender 5.3 (archetype height/pivot grounding, triangle decimation, texture cap, Draco + WebP compression), and serves them in Three.js via the local DRACOLoader.
---

# Zombicide Free Image-to-3D → Blender → Three.js

Use this skill when generating new organic 3D miniatures, monsters, or survivors for Zombicide instead of sculpting complex anatomy purely in code.

## Quick Commands

```bash
# Check live Hugging Face ZeroGPU Space availability
npm run 3d:check-spaces

# Generate raw .glb from a single clean image (with automatic Space fallback)
npm run 3d:generate -- --provider hunyuan3d-2.1 --fallback \
  --image <path/to/clean-concept.webp> \
  --out previews/pipeline/generated/<id>_raw.glb

# Multi-view generation (better back/side fidelity)
npm run 3d:generate -- --provider hunyuan3d-2mv \
  --front <front.png> --back <back.png> --left <left.png> --right <right.png> \
  --out previews/pipeline/generated/<id>_raw.glb

# Optimize any raw .glb/.obj/.fbx for Three.js with Blender 5.3 (head/eye detail protected + Draco + WebP)
npm run 3d:optimize -- \
  --input previews/pipeline/generated/<id>_raw.glb \
  --output previews/pipeline/generated/<id>_hq.glb \
  --archetype humanoid_brute \
  --max-tris 28000 \
  --max-texture-size 2048

# Auto-rig locally reusing the project's canonical armature (no Mixamo account required)
npm run 3d:rig -- \
  --input previews/pipeline/generated/<id>_hq.glb \
  --template-rig previews/<herois|inimigos>/<template>.glb \
  --output previews/pipeline/generated/<id>_rigged.glb \
  --archetype humanoid_brute \
  --max-texture-size 2048

# Batch generation via Google Colab L4/A100 (default: AUTO_BY_ARCHETYPE on L4, ~3.0-3.5 units / 18 chars)
npm run 3d:colab-pack
# -> Upload previews/pipeline/colab_export/zombicide_inputs_batch.zip to tools/blender-characters/colab/zombicide_batch_3d_colab.ipynb
# Import applies per-tier tris (28k high / 16k balanced), auto Sobel normal map (0.55), auto-rig & turntable
npm run 3d:colab-import -- --zip ~/Downloads/zombicide_outputs_batch.zip

# Optional local Blender 5.3 face/eye/teeth/normal-map polish
npm run 3d:refine-face -- \
  --input previews/pipeline/generated/<id>_rigged.glb \
  --output previews/pipeline/generated/<id>_refined_rigged.glb

# Full end-to-end pipeline (writes to previews/pipeline/generated/ by default)
npm run 3d:pipeline -- --id <id> --archetype <archetype> --fallback \
  --image <path/to/clean-concept.webp>
```

See [PROMPTS_IMAGE_TO_3D.md](../../../tools/blender-characters/PROMPTS_IMAGE_TO_3D.md) for copy-paste-ready Nano Banana prompts and anti-artifact checklist, and [colab/README.md](../../../tools/blender-characters/colab/README.md) for the Google Colab batch workflow.

## Best Practices

1. **Clean input images dramatically boost quality:** full-body pose, plain white/neutral background, no logos or watermarks, clear silhouette (A-pose with arms separated from torso).
2. **Choose the right provider:**
   - `hunyuan3d-2.1` (default): balanced shape + PBR textures (`HF_TOKEN` auto-loaded from `.env`).
   - `hunyuan3d-2mv`: fast Turbo multi-view (`steps=5`).
   - `trellis2`: Microsoft TRELLIS.2 (`resolution=1024`, min `decimation_target=100000`).
   - `hunyuan3d-2`: fallback classic Hunyuan3D Space.
3. **ZeroGPU quota:** free HF accounts get **300 s/day** rolling quota (`HF_TOKEN` is loaded automatically from `.env`, mode `600`, gitignored). Never print or commit `HF_TOKEN`.
4. **Never overwrite active `previews/` GLBs blindly:** `apps/web/src/visual/assets/tests/assets.test.ts` guards the 106 active manifest entries. Generate into `previews/pipeline/generated/` first, run `3d:rig` + `audit_character.py`, inspect visually (including face close-up and animation sheets), and promote deliberately.
5. **Auto-rigging:** prefer `npm run 3d:rig` (local Blender 5.3 canonical skeleton transfer with Bone Heat + capsule-distance fallback, capped at 4 influences/vertex) over Mixamo whenever updating existing Zombicide characters. Only use Mixamo (free Adobe ID, no official API) when importing brand-new animations not yet in `previews/animacoes/`.
6. **Three.js playback:** `apps/web/src/visual/assets/assetLoader.ts` already attaches a local `DRACOLoader` pointing at `/draco/`, served and bundled by `vigilia-draco-decoders` in `apps/web/vite.config.ts`.
