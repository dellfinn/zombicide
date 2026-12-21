# TASK_OBJECTIVES_03_BLENDER_SPECIAL_RELICS — Modelagem 3D no Blender: Livro Negro (Quest 2) & Farol de Vigília

## Contexto

- Leia `AGENTS.md`, `tools/blender-kit/README.md`, `references/objectives/README.md` e abra a imagem de referência:
  - `references/objectives/ref-objectives-black-book-beacon.jpg`
- Use os MCPs disponíveis: `@Git` para todas as operações Git locais (crie e trabalhe em um **git worktree dedicado** na branch `feat/objectives-blender-special` — nunca faça `git checkout` na árvore principal) e `@desktop-commander` para executar o Blender em modo headless (`/Applications/Blender.app/Contents/MacOS/Blender --background`).
- **Preservar alterações locais não relacionadas** no repositório principal.
- **Diretriz de fidelidade:** reproduzir a silhueta, proporções, materiais e leitura isométrica de `references/objectives/ref-objectives-black-book-beacon.jpg` usando exclusivamente a paleta e utilitários de `tools/blender-kit/style_kit.py`. Como são modelos 3D procedurais, priorize silhueta icônica, bevels limpos, AO bem marcado e contraste imediato sobre piso escuro.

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
- **Padrão de escala:** `TILE_SIZE = 5.0`, orçamento máximo `MAX_TRIS_BY_CATEGORY["objective"] = 1600` (Livro Negro) e `MAX_TRIS_BY_CATEGORY["beacon"] = 1800` (Farol de Vigília).

## Exclusive File Ownership

- **Permitido criar/editar:**
  - `tools/blender-objectives/build_special_objectives.py`
  - `tools/blender-objectives/blend/objective_black_book.blend`
  - `tools/blender-objectives/blend/objective_beacon.blend`
  - `tools/blender-objectives/previews/objective_*`
  - `previews/pecas/objetivo-livro-negro.glb`
  - `previews/pecas/farol-vigilia.glb`
- **NÃO tocar em:**
  - `tools/blender-objectives/build_vaults.py`
  - `previews/pecas/cripta-*.glb`
  - `apps/web/**`
  - `packages/engine/**`
  - `tools/blender-kit/**` (apenas importe dele!)

## Requisitos Detalhados

1. **Importar obrigatoriamente de `tools/blender-kit/style_kit.py`:**
   - Usar `PALETTE`, `build_shared_materials()`, `apply_bevel`, `polish_mesh_normals`, `generate_consistent_uvs`, `bake_and_attach_ao`, `finalize_and_ground`, `export_glb`, `save_blend`, `render_and_compare`, `triangle_count`.
2. **Modelo 1 — O Livro Negro (`previews/pecas/objetivo-livro-negro.glb`):**
   - Grimório medieval volumoso (~0.62m × 0.48m × 0.16m) com leve inclinação dramática (como na referência `ref-objectives-black-book-beacon.jpg`, esquerda):
     - Capa grossa de couro escuro (`leather_grimoire`) com lombada nervurada.
     - Miolo de páginas envelhecidas (`parchment_aged`) recuado sob a capa.
     - Cantoneiras e dois fechos pesados de ferro forjado (`iron_forged`) com pequenos glifos emissivos carmesins (`crimson_rune`) nos fechos e fita marcadora carmesim saindo pela base.
   - **Não incluir o círculo rúnico do piso no GLB** (renderizado via shader `ObjectiveSealAura` pelo Agente 1).
3. **Modelo 2 — Farol de Vigília (`previews/pecas/farol-vigilia.glb`):**
   - Braseiro medieval de ferro forjado (~0.58m diâmetro × 0.68m altura, fiel à referência `ref-objectives-black-book-beacon.jpg`, direita):
     - Cesto circular com 8 hastes verticais pontiagudas tipo coroa (`iron_forged`), 2 cintas metálicas horizontais com rebites, 4 pés curvos robustos apoiados em `Z = 0` e 2 argolas laterais pendentes.
     - Leito interno de lenha carbonizada (`wood_charred`) e brasas incandescentes (`ember`) na base do cesto (a chama animada/luz dinâmica continua controlada pelo `ObjectiveBeacon3D.tsx`).
   - **Não incluir o círculo rúnico do piso no GLB**.
4. **Iteração e validação visual:**
   - Rodar `render_and_compare` contra `references/objectives/ref-objectives-black-book-beacon.jpg`, inspecionar visualmente `objective_black_book_compare.png` e `objective_beacon_compare.png` com `client:view_file` e refinar silhueta/proporção/contraste se necessário.
   - Validar orçamento de triângulos (`<= 1600` e `<= 1800`).

## Verificação Obrigatória

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
/Applications/Blender.app/Contents/MacOS/Blender --background --python tools/blender-objectives/build_special_objectives.py
```

- Confirmar saída sem erros, contagem de triângulos dentro do limite, GLBs válidos em `previews/pecas/objetivo-livro-negro.glb` e `previews/pecas/farol-vigilia.glb`, e inspeção visual dos `*_compare.png`.
- Commitar todas as alterações na branch `feat/objectives-blender-special` via `@Git` (Conventional Commits), sem merge automático na `main`.
