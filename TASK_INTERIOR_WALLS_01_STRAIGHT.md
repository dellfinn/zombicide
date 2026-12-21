# TASK_INTERIOR_WALLS_01_STRAIGHT — Parede Interna Reta Modular (Blender 5.3)

## Context

- Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de iniciar.
- Use um git worktree dedicado com branch própria `feat/interior-wall-straight` (nunca faça `git checkout` na árvore principal).
- Preserve intactos todos os arquivos locais não relacionados (especialmente `.agents/skills/parallel-task-dispatcher/`).
- Referência visual obrigatória (inspecione antes de modelar): `references/interior-walls/interior_wall_straight.jpg`.
- Use `@desktop-commander` para rodar `/Applications/Blender.app/Contents/MacOS/Blender --background --python ...` (o sandbox padrão não alcança `/Applications/Blender.app`).
- Use `@Git` para commit final em Conventional Commits (sem merge automático na `main` e sem force push).

## Shared Contract (Idêntico para todos os 6 agentes)

- **Escala do tabuleiro:** `DEFAULT_TILE_SIZE = 5.0`, `DEFAULT_GRID_SIZE = 3` → **1 célula = `1.6667` m**.
- **Dimensões modulares (Blender Z-up → Three.js Y-up via `export_yup=True`):**
  - Base exatamente em `Z = 0` e centrada em XY (`finalize_and_ground`).
  - Comprimento (eixo X): **`1.667` m** (para `straight`, `doorway`, `arch`, `window`).
  - Espessura (eixo Y): **`0.22` m** (rodapé/plinto `0.26` m).
  - Altura cutaway (eixo Z): **`0.62` m** (`straight`, `corner`, `window`) e pico até **`0.82` m** (`doorway`, `arch`), mantendo total legibilidade isométrica das miniaturas.
  - Orçamento: **`<= 1600` triângulos** por peça.
- **Materiais obrigatórios:** importe `tools/blender-outskirts/style_kit.py` (`build_shared_materials()`) e use exclusivamente os nomes `Mat_Outskirts_*` (`Mat_Outskirts_StoneDark`, `Mat_Outskirts_StoneMid`, `Mat_Outskirts_StoneMoss`, `Mat_Outskirts_WoodDark`, `Mat_Outskirts_WoodCharred`, `Mat_Outskirts_IronDark`, `Mat_Outskirts_Ember`) para compatibilidade direta com `applyOutskirtsThemeMaterials`.
- **Pipeline Blender obrigatório:** `finalize_and_ground` → `polish_mesh_normals` → `generate_consistent_uvs(asset, texel_scale=1.0)` → `bake_and_attach_ao(asset, ao_png, resolution=1024, samples=24)` → `save_blend` → `export_glb` → `render_preview` (`_34.png`) + `render_preview_iso` (`_iso.png`).
- **Tabela de caminhos reservados:**
  - Agente 1: `apps/web/public/models/interior-walls/interior_wall_straight.glb`
  - Agente 2: `apps/web/public/models/interior-walls/interior_wall_doorway.glb`
  - Agente 3: `apps/web/public/models/interior-walls/interior_wall_arch.glb`
  - Agente 4: `apps/web/public/models/interior-walls/interior_wall_corner.glb`
  - Agente 5: `apps/web/public/models/interior-walls/interior_wall_window.glb`
  - Agente 6: `apps/web/src/visual/board/modular/interiorWallLayout.ts`, `InteriorWallLayer.tsx`, `ModularFloorRenderer.tsx`, `tests/interior-wall-layout.test.ts`

## Exclusive File Ownership

**Allowed to edit/create:**

- `tools/blender-interior-walls/build_interior_wall_straight.py`
- `tools/blender-interior-walls/blend/interior_wall_straight.blend`
- `tools/blender-interior-walls/previews/ao/interior_wall_straight_ao.png`
- `tools/blender-interior-walls/previews/interior_wall_straight_34.png`
- `tools/blender-interior-walls/previews/interior_wall_straight_iso.png`
- `apps/web/public/models/interior-walls/interior_wall_straight.glb`

**Do NOT touch:**

- Arquivos de outros agentes (`doorway`, `arch`, `corner`, `window`)
- Qualquer arquivo em `apps/web/src/` ou `packages/engine/`
- `tools/blender-outskirts/style_kit.py`

## Detailed Requirements

Modele `interior_wall_straight` fiel à imagem `references/interior-walls/interior_wall_straight.jpg`:

1. Corpo de alvenaria de pedra escura (`Mat_Outskirts_StoneDark` + blocos de destaque `Mat_Outskirts_StoneMid` e leve musgo `Mat_Outskirts_StoneMoss` na base) com `X = 1.667 m`, `Y = 0.22 m`, `Z = 0.62 m`.
2. Plinto/rodapé de pedra chanfrado (`Y = 0.26 m`, `Z = 0.11 m`) com juntas entre blocos.
3. Topo cutaway limpo em pedra chanfrada escura com faixa central nivelada para leitura isométrica.
4. Duas vigas verticais de carvalho escuro (`Mat_Outskirts_WoodDark`) com mãos-francesas diagonais no topo e cintas de ferro rebitado (`Mat_Outskirts_IronDark`).
5. Suporte de tocha de ferro forjado central (apagado, `Mat_Outskirts_IronDark`) fixado na face frontal.
6. Garanta `<= 1600` triângulos, base em `Z = 0`, `UVMap` + `UVMap_AO` e AO 1024px assado no Cycles.

## Verification Steps

1. Execute o script no Blender 5.3+ e valide saída sem erros:
   ```bash
   /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/blender-interior-walls/build_interior_wall_straight.py
   ```
2. Inspecione visualmente `tools/blender-interior-walls/previews/interior_wall_straight_34.png` e `_iso.png` comparando com `references/interior-walls/interior_wall_straight.jpg`.
3. Confirme que `apps/web/public/models/interior-walls/interior_wall_straight.glb` existe, tem tamanho > 10 KB, `tris <= 1600` e `dims ≈ 1.667 x 0.26 x 0.62`.
4. Commit via `@Git` na branch `feat/interior-wall-straight`: `feat(interior-walls): model interior_wall_straight in Blender and export GLB`.
