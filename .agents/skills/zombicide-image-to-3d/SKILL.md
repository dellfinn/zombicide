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

# Optimize any raw .glb/.obj/.fbx for Three.js with Blender 5.3 (Draco + WebP)
npm run 3d:optimize -- \
  --input previews/pipeline/generated/<id>_raw.glb \
  --output previews/pipeline/generated/<id>_web.glb \
  --archetype humanoid_brute

# Full end-to-end pipeline (writes to previews/pipeline/generated/ by default)
npm run 3d:pipeline -- --id <id> --archetype <archetype> --fallback \
  --image <path/to/clean-concept.webp>
```

## Best Practices

1. **Clean input images dramatically boost quality:** full-body pose, plain white/neutral background, no logos or watermarks, clear silhouette (A-pose if you plan to auto-rig in Mixamo).
2. **Choose the right provider:**
   - `hunyuan3d-2.1` (default): balanced shape + PBR textures, single or multi-view.
   - `hunyuan3d-2mv`: fast Turbo multi-view (`steps=5`).
   - `trellis2`: Microsoft TRELLIS.2 (`resolution=1024`), great fine geometry and PBR channels.
   - `hunyuan3d-2`: fallback classic Hunyuan3D Space.
3. **ZeroGPU quota:** export a free Hugging Face read token (`export HF_TOKEN=hf_...`) when hitting anonymous ZeroGPU limits.
4. **Never overwrite active `previews/` GLBs blindly:** `apps/web/src/visual/assets/tests/assets.test.ts` guards the 106 active manifest entries. Generate into `previews/pipeline/generated/` first, inspect visually, and promote deliberately.
5. **Auto-rigging (optional):** for characters that need skeletal animations (`Walk`, `Run`, `Attack`), upload the normalized `.glb` (or OBJ export) in A-pose to **Adobe Mixamo** (free), download the rigged animations, and run `npm run 3d:optimize` afterward if needed.
6. **Three.js playback:** `apps/web/src/visual/assets/assetLoader.ts` already attaches a local `DRACOLoader` pointing at `/draco/`, served and bundled by `vigilia-draco-decoders` in `apps/web/vite.config.ts`.
