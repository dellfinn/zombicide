# TASK_INTERIOR_WALLS_02_DOORWAY — Parede Interna com Porta Gótica (Blender 5.3)

## Context

- Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de iniciar.
- Use um git worktree dedicado com branch própria `feat/interior-wall-doorway` (nunca faça `git checkout` na árvore principal).
- Preserve intactos todos os arquivos locais não relacionados (especialmente `.agents/skills/parallel-task-dispatcher/`).
- Referência visual obrigatória (inspecione antes de modelar): `references/interior-walls/interior_wall_doorway.jpg`.
- Use `@desktop-commander` para rodar `/Applications/Blender.app/Contents/MacOS/Blender --background --python ...`.
- Use `@Git` para commit final em Conventional Commits (sem merge automático na `main` e sem force push).

## Shared Contract (Idêntico para todos os 6 agentes)

- **Escala do tabuleiro:** `DEFAULT_TILE_SIZE = 5.0`, `DEFAULT_GRID_SIZE = 3` → **1 célula = `1.6667` m**.
- **Dimensões modulares (Blender Z-up → Three.js Y-up via `export_yup=True`):**
  - Base exatamente em `Z = 0` e centrada em XY (`finalize_and_ground`).
  - Comprimento (eixo X): **`1.667` m**.
  - Espessura (eixo Y): **`0.22` m** (soleira/rodapé até `0.28` m).
  - Altura cutaway (eixo Z): laterais **`0.62` m**, arco gótico da porta subindo até **`0.82` m**.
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

- `tools/blender-interior-walls/build_interior_wall_doorway.py`
- `tools/blender-interior-walls/blend/interior_wall_doorway.blend`
- `tools/blender-interior-walls/previews/ao/interior_wall_doorway_ao.png`
- `tools/blender-interior-walls/previews/interior_wall_doorway_34.png`
- `tools/blender-interior-walls/previews/interior_wall_doorway_iso.png`
- `apps/web/public/models/interior-walls/interior_wall_doorway.glb`

**Do NOT touch:**

- Arquivos de outros agentes (`straight`, `arch`, `corner`, `window`)
- Qualquer arquivo em `apps/web/src/` ou `packages/engine/`
- `tools/blender-outskirts/style_kit.py`

## Detailed Requirements

Modele `interior_wall_doorway` fiel à imagem `references/interior-walls/interior_wall_doorway.jpg`:

1. Duas alas laterais de pedra escura (`Mat_Outskirts_StoneDark` / `Mat_Outskirts_StoneMid`) com `Z = 0.62 m`, vigas de carvalho escuro (`Mat_Outskirts_WoodDark`) com travamento diagonal e argolas de ferro (`Mat_Outskirts_IronDark`).
2. Portal central com arco gótico ogival em aduelas de pedra (`Z` até `0.82 m`), pilastras laterais e degrau de soleira em pedra (`Z = 0.05 m`, `Y = 0.28 m`).
3. Porta pesada de carvalho escuro em arco encaixada no vão, com tábuas verticais, ferragens transversais de ferro (`Mat_Outskirts_IronDark`), rebites e aldrava/argola metálica.
4. Garanta `<= 1600` triângulos, base em `Z = 0`, `UVMap` + `UVMap_AO` e AO 1024px assado no Cycles.

## Verification Steps

1. Execute o script no Blender 5.3+:
   ```bash
   /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/blender-interior-walls/build_interior_wall_doorway.py
   ```
2. Inspecione visualmente `tools/blender-interior-walls/previews/interior_wall_doorway_34.png` e `_iso.png` comparando com `references/interior-walls/interior_wall_doorway.jpg`.
3. Confirme que `apps/web/public/models/interior-walls/interior_wall_doorway.glb` existe, tem tamanho > 10 KB e `tris <= 1600`.
4. Commit via `@Git` na branch `feat/interior-wall-doorway`: `feat(interior-walls): model interior_wall_doorway in Blender and export GLB`.
