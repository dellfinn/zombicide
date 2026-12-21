# TASK_INTERIOR_WALLS_03_ARCH — Parede Interna com Arco Aberto (Blender 5.3)

## Context

- Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de iniciar.
- Use um git worktree dedicado com branch própria `feat/interior-wall-arch` (nunca faça `git checkout` na árvore principal).
- Preserve intactos todos os arquivos locais não relacionados (especialmente `.agents/skills/parallel-task-dispatcher/`).
- Referência visual obrigatória (inspecione antes de modelar): `references/interior-walls/interior_wall_arch.jpg`.
- Use `@desktop-commander` para rodar `/Applications/Blender.app/Contents/MacOS/Blender --background --python ...`.
- Use `@Git` para commit final em Conventional Commits (sem merge automático na `main` e sem force push).

## Shared Contract (Idêntico para todos os 6 agentes)

- **Escala do tabuleiro:** `DEFAULT_TILE_SIZE = 5.0`, `DEFAULT_GRID_SIZE = 3` → **1 célula = `1.6667` m**.
- **Dimensões modulares (Blender Z-up → Three.js Y-up via `export_yup=True`):**
  - Base exatamente em `Z = 0` e centrada em XY (`finalize_and_ground`).
  - Comprimento (eixo X): **`1.667` m**.
  - Espessura (eixo Y): **`0.22` m** (pilastras até `0.26` m).
  - Altura cutaway (eixo Z): laterais **`0.62` m**, arco ogival central aberto subindo até **`0.82` m** (vão livre interno `>= 0.72 m` de largura).
  - Orçamento: **`<= 1600` triângulos** por peça.
- **Materiais obrigatórios:** importe `tools/blender-outskirts/style_kit.py` (`build_shared_materials()`) e use exclusivamente os nomes `Mat_Outskirts_*` (incluindo `Mat_Outskirts_Ember` na chama da tocha lateral).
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

- `tools/blender-interior-walls/build_interior_wall_arch.py`
- `tools/blender-interior-walls/blend/interior_wall_arch.blend`
- `tools/blender-interior-walls/previews/ao/interior_wall_arch_ao.png`
- `tools/blender-interior-walls/previews/interior_wall_arch_34.png`
- `tools/blender-interior-walls/previews/interior_wall_arch_iso.png`
- `apps/web/public/models/interior-walls/interior_wall_arch.glb`

**Do NOT touch:**

- Arquivos de outros agentes (`straight`, `doorway`, `corner`, `window`)
- Qualquer arquivo em `apps/web/src/` ou `packages/engine/`
- `tools/blender-outskirts/style_kit.py`

## Detailed Requirements

Modele `interior_wall_arch` fiel à imagem `references/interior-walls/interior_wall_arch.jpg`:

1. Passagem aberta em arco gótico ogival (`vão livre >= 0.72 m` de largura, `0.68 m` de altura livre) com aduelas esculpidas e pedra-chave central (`Mat_Outskirts_StoneMid` / `Mat_Outskirts_StoneDark`).
2. Pilastras laterais robustas com capitel e base, ligadas a trechos laterais de parede de alvenaria escalonada (`Z = 0.62 m` nas extremidades para encaixe com as paredes retas).
3. Pequenos blocos de entulho/pedras soltas discretos junto à base lateral (sem invadir o vão central de passagem).
4. Arandela de tocha em ferro forjado (`Mat_Outskirts_IronDark`) fixada à esquerda do arco com brasa/chama emissiva (`Mat_Outskirts_Ember`).
5. Garanta `<= 1600` triângulos, base em `Z = 0`, `UVMap` + `UVMap_AO` e AO 1024px assado no Cycles.

## Verification Steps

1. Execute o script no Blender 5.3+:
   ```bash
   /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/blender-interior-walls/build_interior_wall_arch.py
   ```
2. Inspecione visualmente `tools/blender-interior-walls/previews/interior_wall_arch_34.png` e `_iso.png` comparando com `references/interior-walls/interior_wall_arch.jpg`.
3. Confirme que `apps/web/public/models/interior-walls/interior_wall_arch.glb` existe, tem tamanho > 10 KB e `tris <= 1600`.
4. Commit via `@Git` na branch `feat/interior-wall-arch`: `feat(interior-walls): model interior_wall_arch in Blender and export GLB`.
