# TASK_OBJECTIVES_02_BLENDER_VAULTS — Modelagem 3D no Blender: Alçapões de Vault (Amarelo & Violeta)

## Contexto

- Leia `AGENTS.md`, `tools/blender-kit/README.md`, `references/objectives/README.md` e abra a imagem de referência:
  - `references/objectives/ref-objectives-vaults.jpg`
- Use os MCPs disponíveis: `@Git` para todas as operações Git locais (crie e trabalhe em um **git worktree dedicado** na branch `feat/objectives-blender-vaults` — nunca faça `git checkout` na árvore principal) e `@desktop-commander` para executar o Blender em modo headless (`/Applications/Blender.app/Contents/MacOS/Blender --background`).
- **Preservar alterações locais não relacionadas** no repositório principal.
- **Diretriz de fidelidade:** reproduzir a silhueta, proporções, materiais e leitura isométrica de `references/objectives/ref-objectives-vaults.jpg` seguindo 100% a paleta e padrões de `tools/blender-kit/style_kit.py`. Como são modelos 3D procedurais, priorize silhueta forte, bevels limpos, AO bem marcado e leitura imediata na câmera isométrica do jogo.

## Shared Contract (Contrato Compartilhado entre Agentes 1, 2 e 3)

- **Kit Blender compartilhado:** `tools/blender-kit/` (`style_kit.py`, `compare_visual.py`, `render_studio_compare.py`).
- **Referências visuais:** `references/objectives/`:
  - `ref-objectives-red-blue-green.jpg` (Objetivo Vermelho/Oculto, Azul, Verde)
  - `ref-objective-exit-zone.jpg` (Zona de Saída dourada)
  - `ref-objectives-vaults.jpg` (Vault Amarelo e Vault Violeta)
  - `ref-objectives-black-book-beacon.jpg` (Livro Negro Quest 2 e Farol de Vigília)
- **Caminhos de assets GLB (produzidos pelos Agentes 2 e 3, consumidos pelo Agente 1 via `assetManifest.ts` com fallback gracioso):**
  - Agente 2 (`Vaults`):
    - `previews/pecas/cripta-amarela-fechada.glb` (objetos articulados `Alcapao_E` e `Alcapao_D` preservados)
    - `previews/pecas/cripta-violeta-fechada.glb` (objetos articulados `Alcapao_E` e `Alcapao_D` preservados)
  - Agente 3 (`Livro Negro` e `Farol de Vigília`):
    - `previews/pecas/objetivo-livro-negro.glb` (manifest ID: `'objetivo-livro-negro'`, `path: 'pecas/objetivo-livro-negro.glb'`, `scale: 0.9`, `yOffset: 0.14`)
    - `previews/pecas/farol-vigilia.glb` (manifest ID: `'farol-vigilia'`, `path: 'pecas/farol-vigilia.glb'`, `scale: 0.9`, `yOffset: 0.02`)
- **Padrão de escala:** `TILE_SIZE = 5.0`, orçamento máximo `MAX_TRIS_BY_CATEGORY["vault"] = 1800` triângulos por modelo.

## Exclusive File Ownership

- **Permitido criar/editar:**
  - `tools/blender-objectives/build_vaults.py`
  - `tools/blender-objectives/blend/vault_yellow.blend`
  - `tools/blender-objectives/blend/vault_violet.blend`
  - `tools/blender-objectives/previews/vault_*`
  - `previews/pecas/cripta-amarela-fechada.glb`
  - `previews/pecas/cripta-violeta-fechada.glb`
- **NÃO tocar em:**
  - `tools/blender-objectives/build_special_objectives.py`
  - `previews/pecas/objetivo-livro-negro.glb`, `previews/pecas/farol-vigilia.glb`
  - `apps/web/**`
  - `packages/engine/**`
  - `tools/blender-kit/**` (apenas importe dele!)

## Requisitos Detalhados

1. **Importar obrigatoriamente de `tools/blender-kit/style_kit.py`:**
   - Usar `PALETTE`, `build_shared_materials()`, `apply_bevel`, `polish_mesh_normals`, `generate_consistent_uvs`, `bake_and_attach_ao`, `export_glb_objects`, `save_blend`, `render_and_compare`, `total_triangle_count`.
2. **Hierarquia obrigatória para animação de abertura (`CryptMarker3D.tsx`):**
   - **NÃO** junte as folhas do alçapão na moldura! Exporte com `export_glb_objects([frame, leaf_left, leaf_right], out_path)` contendo exatamente:
     - `Moldura_Cripta`: moldura quadrada de blocos de pedra chanfrados assentada em `Z = 0` (~1.05m × 1.05m × 0.10m).
     - `Alcapao_E`: folha esquerda com pivô na dobradiça esquerda (para rotacionar limpo até `-1.9 rad` no eixo Y do Three.js / eixo de dobradiça correspondente).
     - `Alcapao_D`: folha direita com pivô na dobradiça direita (para rotacionar limpo até `+1.9 rad`).
   - **Não incluir o anel rúnico luminoso na malha do GLB** (o anel no piso será renderizado via shader `ObjectiveSealAura` pelo Agente 1).
3. **Design específico de cada Vault (fiel a `ref-objectives-vaults.jpg`):**
   - **Vault Amarelo (`cripta-amarela-fechada.glb`):** moldura de blocos de pedra rústica (`stone_mid` / `stone_dark`), folhas de madeira quente em tábuas marcadas (`wood_warm`), tiras transversais de ferro forjado (`iron_forged`) com rebites e argola central de ferro.
   - **Vault Violeta (`cripta-violeta-fechada.glb`):** moldura de pedra escura arroxeada (`violet_stone`), folhas ornamentadas com relevo gótico em ferro escuro (`iron_dark`), losango central arcano com gema emissiva sutil (`violet_rune`).
4. **Iteração e validação visual:**
   - Rodar `render_and_compare` contra `references/objectives/ref-objectives-vaults.jpg`, inspecionar visualmente os PNGs gerados (`vault_yellow_compare.png` e `vault_violet_compare.png`) com `client:view_file` e refinar se houver qualquer defeito de proporção, normal ou contraste.
   - Verificar `total_triangle_count <= 1800` para cada Vault.

## Verificação Obrigatória

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
/Applications/Blender.app/Contents/MacOS/Blender --background --python tools/blender-objectives/build_vaults.py
```

- Confirmar saída sem erros, contagem de triângulos `<= 1800`, presença dos objetos `Alcapao_E` e `Alcapao_D` nos GLBs, e inspeção visual dos `*_compare.png` gerados.
- Commitar todas as alterações na branch `feat/objectives-blender-vaults` via `@Git` (Conventional Commits), sem merge automático na `main`.
