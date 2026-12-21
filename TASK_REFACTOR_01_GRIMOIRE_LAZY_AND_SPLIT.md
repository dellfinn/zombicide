# TASK_REFACTOR_01 — Lazy-Loading do Grimório, Split de Catálogos e Decomposição de `GrimoireScreen.tsx`

## Contexto

Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de alterar qualquer código.
Use os MCPs disponíveis: `@Git` para todas as operações Git locais, `@codebase-memory-mcp` para rastrear símbolos e impacto, `@desktop-commander` para shell/arquivos e `@Playwright` (em aba própria via `browser_tabs`, porta 9222) para validar visualmente em `http://localhost:5173`.

- **Branch / Worktree obrigatório**: crie e trabalhe em um `git worktree` dedicado na branch `feat/refactor-grimoire-bundle`. Nunca dê `git checkout` na árvore principal nem faça merge automático na `main`.
- **Por que esta refatoração existe**: hoje `apps/web/src/main.tsx` importa `GrimoireScreen` estaticamente, puxando ~547 KB de catálogos de dados (`survivorCardCatalog.ts` com 11.786L / 286 KB, `enemyCardCatalog.ts` com 2.876L / 112 KB e `unifiedExpansionCatalog.ts` com 2.456L / 149 KB) diretamente no bundle inicial de boot. Além disso, `GrimoireScreen.tsx` concentra 1.131 linhas e 24 hooks em um único componente, causando re-renders desnecessários entre abas e filtros.
- **Alterações locais não relacionadas**: preserve integralmente quaisquer arquivos modificados fora do escopo (especialmente `GameTable3D.tsx`, `boardScale.ts`, `tileArchitecture.ts`, `visual/enemies/*`, `packages/engine/singleplayer/index.ts`, `tacticalClickPlan.ts`).

## Contrato Compartilhado (5 Frentes Paralelas de Refatoração Tier 1 & 2)

Todas as 5 frentes operam com propriedade estritamente disjunta de arquivos:

- **Frente 01 (`feat/refactor-grimoire-bundle`)**: `apps/web/src/visual/grimoire/**` e `apps/web/src/main.tsx` (exclusivamente lazy-load de `GrimoireScreen` e `DebugStudio`).
- **Frente 02 (`feat/refactor-engine-singleplayer`)**: `packages/engine/singleplayer/solo.ts`, `debugSimulation.ts` e novos submódulos internos em `packages/engine/singleplayer/solo/**` e `packages/engine/singleplayer/debug/**` (sem tocar em `index.ts`).
- **Frente 03 (`feat/refactor-engine-core-modules`)**: `packages/engine/inventory/**`, `packages/engine/missions/**`, `packages/engine/characters/**` e `packages/engine/enemies/**`.
- **Frente 04 (`feat/refactor-web-overlays-studio`)**: `apps/web/src/visual/ui/EventOverlays.tsx`, `apps/web/src/visual/ui/eventOverlays/**`, `apps/web/src/visual/studio/DebugStudio.tsx` e subcomponentes/hooks internos em `apps/web/src/visual/studio/{components,hooks}/**`.
- **Frente 05 (`feat/refactor-web-hud-css`)**: `apps/web/src/visual/hud/ActionBar.tsx`, `apps/web/src/visual/hud/actionBar/**`, `apps/web/src/visual/ui/uiKit.module.css` (+ parciais em `apps/web/src/visual/ui/styles/**`) e `apps/web/src/visual/ui/screenKit/screenKit.module.css` (+ parciais em `apps/web/src/visual/ui/screenKit/styles/**`).

**Regra de estabilidade de contratos**:

- `apps/web/src/visual/grimoire/index.ts` deve continuar exportando `GrimoireScreen`, `GrimoireScreenProps` e todos os helpers/catálogos usados por testes existentes (`apps/web/src/visual/grimoire/tests/grimoire.test.ts`).
- `apps/web/src/main.tsx` deve carregar `GrimoireScreen` via `React.lazy(() => import('./visual/grimoire/GrimoireScreen').then(m => ({ default: m.GrimoireScreen })))` (e opcionalmente `DebugStudio` via `React.lazy(() => import('./visual/studio/DebugStudio').then(m => ({ default: m.DebugStudio })))`, mantendo `buildStudioUrl`, `isDebugStudioPath` e `parseStudioModelIdFromSearch` leves).

## Propriedade Exclusiva de Arquivos

**Permitido editar/criar:**

- `apps/web/src/main.tsx` (apenas para lazy-loading de `GrimoireScreen` e `DebugStudio` com `<Suspense>`)
- `apps/web/src/visual/grimoire/**` (refatoração de `GrimoireScreen.tsx`, `grimoireData.ts`, `index.ts`, criação de `tabs/**`, `components/**`, `catalogLoader.ts` e novos testes em `apps/web/src/visual/grimoire/tests/**`)

**NÃO tocar em:**

- `packages/engine/**`
- `apps/server/**`
- `apps/web/src/GameTable3D.tsx`
- `apps/web/src/visual/ui/**`
- `apps/web/src/visual/hud/**`
- `apps/web/src/visual/studio/**`
- `apps/web/src/visual/effects/**`
- `apps/web/src/visual/enemies/**`
- `package.json`, `package-lock.json`

## Requisitos Detalhados

1. **Retirar catálogos gigantes do chunk inicial de boot**:
   - No `apps/web/src/main.tsx`, substituir o import estático de `GrimoireScreen` (e `DebugStudio`, importando os utilitários leves de URL diretamente de `./visual/studio/studioUrl` ou arquivo dedicado já existente) por `React.lazy` envolvido em `<Suspense fallback={...}>` coerente com o tema medieval escuro do app.
   - Dentro de `apps/web/src/visual/grimoire/`, introduzir carregamento sob demanda (via dynamic `import()`) para os catálogos pesados (`survivorCardCatalog.ts`, `enemyCardCatalog.ts`, `unifiedExpansionCatalog.ts`) por aba ativa, com cache em memória para evitar recarregamento ao alternar abas.
   - Preservar os exports síncronos existentes em `grimoireData.ts` e `grimoire/index.ts` para não quebrar testes ou importações legadas, mas garantir que `GrimoireScreen.tsx` não importe estaticamente os 3 catálogos gigantes juntos no primeiro paint.

2. **Decompor `GrimoireScreen.tsx` (1.131L, 24 hooks)**:
   - Quebrar o componente monolítico em subcomponentes coesos dentro de `apps/web/src/visual/grimoire/tabs/` (ex.: `SurvivorsTab.tsx`, `BestiaryTab.tsx`, `EquipmentTab.tsx`, `ExpansionsTab.tsx`, `RulesTab.tsx`) e `apps/web/src/visual/grimoire/components/` (ex.: barra de busca/filtros, modal/detalhe de carta).
   - Manter o estado de filtro local dentro de cada aba (ou isolado por aba) para que digitar na busca de Sobreviventes não re-renderize o Bestiário ou o catálogo de Equipamentos.
   - Preservar 100% do visual, classes CSS (`GrimoireScreen.module.css`), atalhos, contadores e navegação (`onBackHome`, `onOpenLegacy2D`).

3. **Testes de regressão e evidência de bundle**:
   - Manter passando `apps/web/src/visual/grimoire/tests/grimoire.test.ts`.
   - Adicionar testes de regressão em `apps/web/src/visual/grimoire/tests/grimoire-lazy-loader.test.ts` validando o loader sob demanda, cache e integridade das contagens dos catálogos.
   - Comparar o output de `npm run build -w @vigilia/web` antes e depois, confirmando que o chunk principal (`index-*.js`) reduziu significativamente e que os catálogos do Grimório foram emitidos em chunks separados.

## Verificação Obrigatória

Sempre prefixar comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

1. Testes unitários do Grimório:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   node --test apps/web/src/visual/grimoire/tests/*.test.ts
   ```
2. Build completo do frontend e monorepo:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npm run build -w @vigilia/web
   npm run build
   ```
3. Validação visual via `@Playwright` em aba dedicada (`browser_tabs`) com `npm run dev` ativo em `http://localhost:5173`: abrir o Grimório, navegar por todas as abas (Sobreviventes, Bestiário, Equipamentos, Expansões, Regras), testar filtro de busca, verificar zero erros de console e capturar screenshot.
4. Commitar via `@Git` em Conventional Commits (ex.: `perf(grimoire): lazy-load grimoire catalogs and split GrimoireScreen tabs`) na branch `feat/refactor-grimoire-bundle`, sem merge na `main`.
