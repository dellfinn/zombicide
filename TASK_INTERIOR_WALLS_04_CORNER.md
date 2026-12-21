# TASK_INTERIOR_WALLS_04_CORNER — Canto Interno em L com Pilar e Lanterna (Blender 5.3)

## Context

- Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de iniciar.
- Use um git worktree dedicado com branch própria `feat/interior-wall-corner` (nunca faça `git checkout` na árvore principal).
- Preserve intactos todos os arquivos locais não relacionados (especialmente `.agents/skills/parallel-task-dispatcher/`).
- Referência visual obrigatória (inspecione antes de modelar): `references/interior-walls/interior_wall_corner.jpg`.
- Use `@desktop-commander` para rodar `/Applications/Blender.app/Contents/MacOS/Blender --background --python ...`.
- Use `@Git` para commit final em Conventional Commits (sem merge automático na `main` e sem force push).

## Shared Contract (Idêntico para todos os 6 agentes)

- **Escala do tabuleiro:** `DEFAULT_TILE_SIZE = 5.0`, `DEFAULT_GRID_SIZE = 3` → **1 célula = `1.6667` m**.
- **Dimensões modulares (Blender Z-up → Three.js Y-up via `export_yup=True`):**
  - Base exatamente em `Z = 0`.
  - Pilar de canto posicionado no vértice `(0, 0, 0)` (`0.28 x 0.28 m`, altura `0.66 m`), com dois braços curtos em 90° ao longo de `+X` e `+Y` (`0.42 m` de comprimento a partir do centro, espessura `0.22 m`, altura cutaway `0.62 m`) para sobrepor e arrematar perfeitamente as junções de canto sem frestas.
  - **Importante sobre pivô:** NÃO centralize o bounding box em XY no centro da peça em L — mantenha o **centro do pilar de canto exatamente em `(0, 0, 0)`** e base em `Z = 0` para que o Agente 6 posicione o canto diretamente no vértice da grade!
  - Orçamento: **`<= 1600` triângulos** por peça.
- **Materiais obrigatórios:** importe `tools/blender-outskirts/style_kit.py` (`build_shared_materials()`) e use exclusivamente os nomes `Mat_Outskirts_*`.
- **Pipeline Blender obrigatório:** join + manter pivô do pilar em `(0, 0)` e base em `Z = 0` → `polish_mesh_normals` → `generate_consistent_uvs(asset, texel_scale=1.0)` → `bake_and_attach_ao(asset, ao_png, resolution=1024, samples=24)` → `save_blend` → `export_glb` → `render_preview` (`_34.png`) + `render_preview_iso` (`_iso.png`).
- **Tabela de caminhos reservados:**
  - Agente 1: `apps/web/public/models/interior-walls/interior_wall_straight.glb`
  - Agente 2: `apps/web/public/models/interior-walls/interior_wall_doorway.glb`
  - Agente 3: `apps/web/public/models/interior-walls/interior_wall_arch.glb`
  - Agente 4: `apps/web/public/models/interior-walls/interior_wall_corner.glb`
  - Agente 5: `apps/web/public/models/interior-walls/interior_wall_window.glb`
  - Agente 6: `apps/web/src/visual/board/modular/interiorWallLayout.ts`, `InteriorWallLayer.tsx`, `ModularFloorRenderer.tsx`, `tests/interior-wall-layout.test.ts`

## Exclusive File Ownership

**Allowed to edit/create:**

- `tools/blender-interior-walls/build_interior_wall_corner.py`
- `tools/blender-interior-walls/blend/interior_wall_corner.blend`
- `tools/blender-interior-walls/previews/ao/interior_wall_corner_ao.png`
- `tools/blender-interior-walls/previews/interior_wall_corner_34.png`
- `tools/blender-interior-walls/previews/interior_wall_corner_iso.png`
- `apps/web/public/models/interior-walls/interior_wall_corner.glb`

**Do NOT touch:**

- Arquivos de outros agentes (`straight`, `doorway`, `arch`, `window`)
- Qualquer arquivo em `apps/web/src/` ou `packages/engine/`
- `tools/blender-outskirts/style_kit.py`

## Detailed Requirements

Modele `interior_wall_corner` fiel à imagem `references/interior-walls/interior_wall_corner.jpg`:

1. Pilar de canto reforçado em pedra esculpida (`0.28 x 0.28 x 0.66 m`, `Mat_Outskirts_StoneMid` / `Mat_Outskirts_StoneDark`) cintado com duas faixas de ferro rebitado (`Mat_Outskirts_IronDark`).
2. Dois braços em 90° (`+X` e `+Y`, `0.42 m` do centro, espessura `0.22 m`, altura `0.62 m`) com alvenaria de pedra acima, lambris de madeira escura (`Mat_Outskirts_WoodDark`) com ferragens na metade inferior e viga superior de madeira acompanhando o corte cutaway.
3. Suporte curvo de ferro preso ao pilar interno segurando uma pequena lamparina medieval de ferro (`Mat_Outskirts_IronDark`, com núcleo sutil `Mat_Outskirts_Ember` opcional).
4. Garanta `<= 1600` triângulos, pivô do pilar em `(0, 0, 0)`, base em `Z = 0`, `UVMap` + `UVMap_AO` e AO 1024px assado no Cycles.

## Verification Steps

1. Execute o script no Blender 5.3+:
   ```bash
   /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/blender-interior-walls/build_interior_wall_corner.py
   ```
2. Inspecione visualmente `tools/blender-interior-walls/previews/interior_wall_corner_34.png` e `_iso.png` comparando com `references/interior-walls/interior_wall_corner.jpg`.
3. Confirme que `apps/web/public/models/interior-walls/interior_wall_corner.glb` existe, tem tamanho > 10 KB e `tris <= 1600`.
4. Commit via `@Git` na branch `feat/interior-wall-corner`: `feat(interior-walls): model interior_wall_corner in Blender and export GLB`.
