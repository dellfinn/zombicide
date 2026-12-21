# TASK_INTERIOR_WALLS_05_WINDOW — Parede Interna com Janela Gradeada (Blender 5.3)

## Context

- Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de iniciar.
- Use um git worktree dedicado com branch própria `feat/interior-wall-window` (nunca faça `git checkout` na árvore principal).
- Preserve intactos todos os arquivos locais não relacionados (especialmente `.agents/skills/parallel-task-dispatcher/`).
- Referência visual obrigatória (inspecione antes de modelar): `references/interior-walls/interior_wall_window.jpg`.
- Use `@desktop-commander` para rodar `/Applications/Blender.app/Contents/MacOS/Blender --background --python ...`.
- Use `@Git` para commit final em Conventional Commits (sem merge automático na `main` e sem force push).

## Shared Contract (Idêntico para todos os 6 agentes)

- **Escala do tabuleiro:** `DEFAULT_TILE_SIZE = 5.0`, `DEFAULT_GRID_SIZE = 3` → **1 célula = `1.6667` m**.
- **Dimensões modulares (Blender Z-up → Three.js Y-up via `export_yup=True`):**
  - Base exatamente em `Z = 0` e centrada em XY (`finalize_and_ground`).
  - Comprimento (eixo X): **`1.667` m**.
  - Espessura (eixo Y): **`0.22` m** (peitoril e rodapé até `0.26` m).
  - Altura cutaway (eixo Z): **`0.62` m** (com viga lintel de madeira sobre o arco da janela e topo levemente desgastado/escalonado nas pontas mantendo encaixe limpo).
  - Orçamento: **`<= 1600` triângulos** por peça.
- **Materiais obrigatórios:** importe `tools/blender-outskirts/style_kit.py` (`build_shared_materials()`) e use exclusivamente os nomes `Mat_Outskirts_*`.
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

- `tools/blender-interior-walls/build_interior_wall_window.py`
- `tools/blender-interior-walls/blend/interior_wall_window.blend`
- `tools/blender-interior-walls/previews/ao/interior_wall_window_ao.png`
- `tools/blender-interior-walls/previews/interior_wall_window_34.png`
- `tools/blender-interior-walls/previews/interior_wall_window_iso.png`
- `apps/web/public/models/interior-walls/interior_wall_window.glb`

**Do NOT touch:**

- Arquivos de outros agentes (`straight`, `doorway`, `arch`, `corner`)
- Qualquer arquivo em `apps/web/src/` ou `packages/engine/`
- `tools/blender-outskirts/style_kit.py`

## Detailed Requirements

Modele `interior_wall_window` fiel à imagem `references/interior-walls/interior_wall_window.jpg`:

1. Corpo de alvenaria de pedra escura (`Mat_Outskirts_StoneDark` / `Mat_Outskirts_StoneMid` / toques de `Mat_Outskirts_StoneMoss`) com plinto moldurado na base (`Y = 0.26 m`, `Z = 0.11 m`).
2. Vão central vazado em arco gótico com peitoril de pedra chanfrado (`Mat_Outskirts_StoneMid`) e moldura interna rebaixada.
3. Grade de ferro enferrujado (`Mat_Outskirts_IronDark`) com barras verticais pontiagudas, travessa horizontal e arcos góticos no topo do vão.
4. Viga lintel horizontal de carvalho escuro (`Mat_Outskirts_WoodDark`) com duas mãos-francesas diagonais acima da janela.
5. Garanta `<= 1600` triângulos, base em `Z = 0`, `UVMap` + `UVMap_AO` e AO 1024px assado no Cycles.

## Verification Steps

1. Execute o script no Blender 5.3+:
   ```bash
   /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/blender-interior-walls/build_interior_wall_window.py
   ```
2. Inspecione visualmente `tools/blender-interior-walls/previews/interior_wall_window_34.png` e `_iso.png` comparando com `references/interior-walls/interior_wall_window.jpg`.
3. Confirme que `apps/web/public/models/interior-walls/interior_wall_window.glb` existe, tem tamanho > 10 KB e `tris <= 1600`.
4. Commit via `@Git` na branch `feat/interior-wall-window`: `feat(interior-walls): model interior_wall_window in Blender and export GLB`.
