# TASK_REFACTOR_04 — Split de `EventOverlays.tsx` e Decomposição de `DebugStudio.tsx`

## Contexto

Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de alterar qualquer código.
Use os MCPs disponíveis: `@Git` para todas as operações Git locais, `@codebase-memory-mcp` para rastrear símbolos e impacto, `@desktop-commander` para shell/arquivos e `@Playwright` (em aba própria via `browser_tabs`, porta 9222) para validar visualmente em `http://localhost:5173`.

- **Branch / Worktree obrigatório**: crie e trabalhe em um `git worktree` dedicado na branch `feat/refactor-web-overlays-studio`. Nunca dê `git checkout` na árvore principal nem faça merge automático na `main`.
- **Por que esta refatoração existe**:
  1. `apps/web/src/visual/ui/EventOverlays.tsx` (982 linhas) empilha 6 overlays públicos independentes (`SpawnCardOverlay`, `ExtraActivationBanner`, `NecromancerSpawnOverlay`, `SearchRevealOverlay`, `CombatDiceOverlay`, `ArmorRollOverlay`) mais o componente `Die3D` (266 linhas) em um único arquivo, com apenas 1 importador de produção.
  2. `apps/web/src/visual/studio/DebugStudio.tsx` (925 linhas) concentra **48 hooks React** em um único componente de 862 linhas. É uma tela interna de inspeção/debug (fora da partida principal), com risco mínimo e grande benefício em manutenibilidade e redução de re-renders.

## Contrato Compartilhado (5 Frentes Paralelas de Refatoração Tier 1 & 2)

Todas as 5 frentes operam com propriedade estritamente disjunta de arquivos:

- **Frente 01 (`feat/refactor-grimoire-bundle`)**: `apps/web/src/visual/grimoire/**` e `apps/web/src/main.tsx`.
- **Frente 02 (`feat/refactor-engine-singleplayer`)**: `packages/engine/singleplayer/solo.ts`, `debugSimulation.ts` e novos submódulos internos em `packages/engine/singleplayer/solo/**` e `packages/engine/singleplayer/debug/**`.
- **Frente 03 (`feat/refactor-engine-core-modules`)**: `packages/engine/inventory/**`, `packages/engine/missions/**`, `packages/engine/characters/**` e `packages/engine/enemies/**`.
- **Frente 04 (`feat/refactor-web-overlays-studio`)**: `apps/web/src/visual/ui/EventOverlays.tsx`, `apps/web/src/visual/ui/eventOverlays/**`, `apps/web/src/visual/studio/DebugStudio.tsx` e subcomponentes/hooks internos em `apps/web/src/visual/studio/{components,hooks}/**`.
- **Frente 05 (`feat/refactor-web-hud-css`)**: `apps/web/src/visual/hud/ActionBar.tsx`, `apps/web/src/visual/hud/actionBar/**`, `apps/web/src/visual/ui/uiKit.module.css` (+ parciais em `apps/web/src/visual/ui/styles/**`) e `apps/web/src/visual/ui/screenKit/screenKit.module.css` (+ parciais em `apps/web/src/visual/ui/screenKit/styles/**`).

**Regra de estabilidade de contratos**:

- `apps/web/src/visual/ui/EventOverlays.tsx` deve continuar exportando exatamente todos os 6 componentes e todos os tipos/interfaces públicos atuais (re-exportando de `./eventOverlays`).
- `apps/web/src/visual/studio/DebugStudio.tsx` deve continuar exportando `DebugStudio`, `DebugStudioProps`, `StudioLoadoutPreset` e `STUDIO_LOADOUT_PRESETS` (para manter compatibilidade com `apps/web/src/visual/studio/index.ts` e `main.tsx`).

## Propriedade Exclusiva de Arquivos

**Permitido editar/criar:**

- `apps/web/src/visual/ui/EventOverlays.tsx` (virar fachada de re-export)
- `apps/web/src/visual/ui/eventOverlays/**` (novos arquivos de componentes e tipos)
- `apps/web/src/visual/ui/tests/eventOverlays.test.ts` (novos testes unitários de regressão)
- `apps/web/src/visual/studio/DebugStudio.tsx`
- `apps/web/src/visual/studio/components/**` (novos subcomponentes)
- `apps/web/src/visual/studio/hooks/**` (novos hooks de estado/controle)
- `apps/web/src/visual/studio/tests/debugStudioRefactor.test.ts` (novos testes unitários de regressão)

**NÃO tocar em:**

- `apps/web/src/main.tsx` (Frente 01)
- `apps/web/src/visual/ui/uiKit.module.css` e `apps/web/src/visual/ui/screenKit/**` (Frente 05)
- `apps/web/src/visual/hud/**` (Frente 05)
- `apps/web/src/visual/grimoire/**` (Frente 01)
- `apps/web/src/GameTable3D.tsx`, `apps/web/src/visual/effects/**`, `apps/web/src/visual/enemies/**`
- `packages/engine/**`, `apps/server/**`

## Requisitos Detalhados

1. **Fatiar `apps/web/src/visual/ui/EventOverlays.tsx` (982L)**:
   - Criar `apps/web/src/visual/ui/eventOverlays/` com arquivos dedicados:
     - `types.ts` (tipos compartilhados `SpawnCardSilhouetteKind`, `SpawnCardData` e interfaces de props)
     - `Die3D.tsx` (componente 3D de dado + helpers de face/animação)
     - `SpawnCardOverlay.tsx`
     - `ExtraActivationBanner.tsx`
     - `NecromancerSpawnOverlay.tsx`
     - `SearchRevealOverlay.tsx`
     - `CombatDiceOverlay.tsx`
     - `ArmorRollOverlay.tsx`
     - `index.ts` (barrel interno)
   - Transformar `EventOverlays.tsx` em um re-export limpo de `./eventOverlays`, preservando 100% das classes CSS (`EventOverlays.module.css`), comportamento de fechamento/timer e props.

2. **Decompor `apps/web/src/visual/studio/DebugStudio.tsx` (925L, 48 hooks)**:
   - Extrair estado e lógica de controle para hooks dedicados em `apps/web/src/visual/studio/hooks/` (ex.: `useStudioSelection.ts`, `useStudioLoadout.ts`, `useStudioAnimationState.ts`).
   - Extrair a UI em subcomponentes em `apps/web/src/visual/studio/components/` (ex.: `StudioModelSidebar.tsx`, `StudioViewport.tsx`, `StudioInspectorPanel.tsx`, `StudioLoadoutBar.tsx`).
   - Isolar re-renders: alterar controles de iluminação/animação ou filtros de busca na sidebar não deve recriar o palco 3D nem recarregar o GLB do modelo ativo.
   - Preservar `STUDIO_LOADOUT_PRESETS`, `DebugStudioProps` e 100% do visual usando o `DebugStudio.module.css` existente (sem alterá-lo desnecessariamente).

3. **Testes de regressão**:
   - Garantir que todas as suítes existentes de `studio` e `ui` continuem passando.
   - Adicionar testes de regressão cobrindo exports/helpers de `eventOverlays` e presets/hooks puros do `DebugStudio`.

## Verificação Obrigatória

Sempre prefixar comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

1. Testes unitários:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   node --test apps/web/src/visual/studio/tests/*.test.ts apps/web/src/visual/ui/tests/*.test.ts
   ```
2. Build do frontend e monorepo:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npm run build -w @vigilia/web
   npm run build
   ```
3. Validação visual via `@Playwright` em aba dedicada (`browser_tabs`) com `npm run dev` ativo em `http://localhost:5173`: abrir o Debug Studio (`/?studio=1`), alternar modelos/presets/stances, confirmar zero erros de console e capturar screenshot.
4. Commitar via `@Git` em Conventional Commits (ex.: `refactor(web): split EventOverlays and decompose DebugStudio`) na branch `feat/refactor-web-overlays-studio`, sem merge na `main`.
