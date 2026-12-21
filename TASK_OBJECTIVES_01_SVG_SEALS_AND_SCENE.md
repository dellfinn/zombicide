# TASK_OBJECTIVES_01_SVG_SEALS_AND_SCENE — Selos Rúnicos SVG (≥ 90% Fidelidade) e Integração na Cena 3D

## Contexto

- Leia `AGENTS.md`, `references/objectives/README.md` e abra as imagens de referência:
  - `references/objectives/ref-objectives-red-blue-green.jpg`
  - `references/objectives/ref-objective-exit-zone.jpg`
  - `references/objectives/ref-objectives-vaults.jpg`
  - `references/objectives/ref-objectives-black-book-beacon.jpg`
- Use os MCPs disponíveis: `@Git` para todas as operações Git locais (crie e trabalhe em um **git worktree dedicado** na branch `feat/objectives-svg-seals` — nunca faça `git checkout` na árvore principal) e `@Playwright` (aba própria via `browser_tabs`, `http://localhost:5173` com `npm run dev`) para validar visualmente.
- **Preservar alterações locais não relacionadas** no repositório principal (não toque em `packages/engine/scenarios/catalog.ts`, `tiles.ts`, `Scenery.tsx`, `tileArchitecture.ts`).
- **Meta de fidelidade:** para todos os selos e emblemas feitos em SVG/shader no piso (Vermelho, Azul, Verde, Saída e anel base de Vaults/Livro Negro/Farol), a semelhança visual com as imagens de referência deve ser **no mínimo 90% idêntica**, acompanhando a linguagem visual do círculo rúnico de Spawn de Zumbi (`PortalAura.tsx` + `spawnSealConfig.ts`).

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
- **Caminhos de selos SVG/textura no piso (produzidos pelo Agente 1):**
  - `apps/web/public/assets/effects/objective-seal-red.svg`
  - `apps/web/public/assets/effects/objective-seal-blue.svg`
  - `apps/web/public/assets/effects/objective-seal-green.svg`
  - `apps/web/public/assets/effects/objective-seal-exit.svg`
  - `apps/web/public/assets/effects/objective-seal-ring-only.svg`
- **Padrão de escala:** `DEFAULT_TILE_SIZE = 5.0`, diâmetro seguro do selo respeitando `wallClearance` (mesma lógica de `computeSpawnSealMetrics` em `spawnSealConfig.ts`).

## Exclusive File Ownership

- **Permitido criar/editar:**
  - `apps/web/public/assets/effects/objective-seal-red.svg`
  - `apps/web/public/assets/effects/objective-seal-blue.svg`
  - `apps/web/public/assets/effects/objective-seal-green.svg`
  - `apps/web/public/assets/effects/objective-seal-exit.svg`
  - `apps/web/public/assets/effects/objective-seal-ring-only.svg`
  - `apps/web/src/visual/effects/objectiveSealConfig.ts`
  - `apps/web/src/visual/effects/ObjectiveSealAura.tsx`
  - `apps/web/src/visual/effects/ObjectiveBeacon3D.tsx`
  - `apps/web/src/visual/effects/CryptMarker3D.tsx`
  - `apps/web/src/visual/assets/assetManifest.ts`
  - `apps/web/src/visual/assets/assetRegistry.ts`
  - `apps/web/src/GameTable3D.tsx`
  - `apps/web/src/visual/effects/tests/objectiveSeal.test.ts`
- **NÃO tocar em:**
  - `tools/blender-objectives/**`
  - `previews/pecas/*.glb`
  - `packages/engine/**`
  - `apps/web/src/visual/effects/Scenery.tsx`, `tileArchitecture.ts`, `Dice*`

## Requisitos Detalhados

1. **SVGs de altíssima fidelidade (≥ 90% idênticos às referências):**
   - `objective-seal-red.svg`: círculo rúnico duplo com 4 pontas cardeais afiadas (estilo bússola gótica), runas medievais entre os anéis, e no centro um **selo de cera carmesim com borda irregular orgânica e um `X` chanfrado em relevo**, com gradientes/glow rubi-alaranjado (`#ff5a45`, `#c9382e`, `#ffd0a8`).
   - `objective-seal-blue.svg`: mesmo anel rúnico cardeal em azul-safira/ciano (`#58b8ff`, `#2c6ec9`, `#d9f4ff`) com **escudo medieval ornamentado e chave antiga vertical em relevo** no centro.
   - `objective-seal-green.svg`: mesmo anel rúnico cardeal em verde-esmeralda (`#56e88a`, `#288a4e`, `#dbffe6`) com **coroa medieval ornamentada acima de uma gema losangular facetada** no centro.
   - `objective-seal-exit.svg`: anel rúnico cardeal em dourado-marfim (`#f4c862`, `#ffdf8e`, `#c88a2e`) com **portal em arco de blocos de pedra + três chevrons direcionais de evacuação** no centro.
   - `objective-seal-ring-only.svg`: apenas o anel rúnico cardeal translúcido (branco/neutro para tingimento via shader em amarelo/violeta/carmesim/dourado) usado sob props 3D (Vaults, Livro Negro e Farol).
2. **`objectiveSealConfig.ts` e `ObjectiveSealAura.tsx`:**
   - Espelhar a arquitetura de `spawnSealConfig.ts` e `PortalAura.tsx`:
     - Carregamento cacheado de texturas SVG via `TextureLoader` (com `SRGBColorSpace`, `anisotropy: 8`).
     - Shader no piso com pulso suave (`breathe`), onda arcana no anel (`runeSweep`), `groundGlow` sobre as pedras, intensificação no hover/herói na zona (`uHighlight`), e `AdditiveBlending` + `polygonOffset`.
     - Emissor leve de faíscas ascendentes determinísticas (`Points`, sem `Math.random()`, usando sementes áureas) na paleta de cada tipo.
     - `pointLight` suave na cor do selo para destacar em cômodos escuros.
3. **Integração em `ObjectiveBeacon3D.tsx`, `CryptMarker3D.tsx`, `assetManifest.ts` e `GameTable3D.tsx`:**
   - Em `ObjectiveBeacon3D.tsx`:
     - Para tokens coletáveis padrão (`red`, `blue`, `green`): renderizar `ObjectiveSealAura` com o SVG correspondente (removendo o disco vermelho plano antigo e o anel `ringGeometry` genérico!).
     - Para `variant === 'exit'`: renderizar `ObjectiveSealAura` com `objective-seal-exit.svg` (substituindo o antigo letreiro 3D `EXIT>`).
     - Para `objectiveKind === 'black_book'` (`q2-black-book`) e `variant === 'beacon'`: renderizar `ObjectiveSealAura` (`ring-only`, cor carmesim ou dourada) sob o modelo GLB (`objetivo-livro-negro` / `farol-vigilia`), mantendo fallback procedural elegante caso o GLB ainda não esteja presente.
     - Manter hitbox clicável generosa, hover state e rótulo `<Html>` no hover.
   - Em `CryptMarker3D.tsx`:
     - Adicionar `ObjectiveSealAura` (`ring-only`, cor `'vault_yellow'` ou `'vault_violet'`) sob o alçapão 3D, combinando exatamente com `ref-objectives-vaults.jpg`.
   - Em `GameTable3D.tsx`:
     - Identificar `token.id === 'q2-black-book'` e passar `objectiveKind="black_book"` para `<ObjectiveBeacon3D />`.
4. **Testes de regressão (`objectiveSeal.test.ts`):**
   - Validar paletas de todos os tipos (`red`, `blue`, `green`, `exit`, `vault_yellow`, `vault_violet`, `black_book`, `beacon`), cálculo determinístico de métricas com `wallClearance`, geração determinística de faíscas e existência dos 5 arquivos SVG.

## Verificação Obrigatória

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
npx tsc --noEmit -p apps/web/tsconfig.json
npm --workspace=@vigilia/web exec -- vite build
node --test apps/web/src/visual/effects/tests/objectiveSeal.test.ts apps/web/src/visual/hud/tests/hud.test.ts
```

- Validar visualmente no `@Playwright` (`http://localhost:5173/`, aba própria) em Quest 1 (tokens de objetivo) e comparar screenshot com `references/objectives/ref-objectives-red-blue-green.jpg` usando `python3 tools/blender-kit/compare_visual.py scene`.
- Commitar todas as alterações na branch `feat/objectives-svg-seals` via `@Git` (Conventional Commits), sem merge automático na `main`.
