# TASK_REFACTOR_05 — Decomposição de `ActionBar.tsx` e Modularização de `uiKit.module.css` / `screenKit.module.css`

## Contexto

Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de alterar qualquer código.
Use os MCPs disponíveis: `@Git` para todas as operações Git locais, `@codebase-memory-mcp` para mapear consumidores de classes e símbolos, `@desktop-commander` para shell/arquivos e `@Playwright` (em aba própria via `browser_tabs`, porta 9222) para validar visualmente em `http://localhost:5173`.

- **Branch / Worktree obrigatório**: crie e trabalhe em um `git worktree` dedicado na branch `feat/refactor-web-hud-css`. Nunca dê `git checkout` na árvore principal nem faça merge automático na `main`.
- **Por que esta refatoração existe (Tier 2)**:
  1. `apps/web/src/visual/hud/ActionBar.tsx` tem **1.008 linhas** (componente principal com ~793L e 46 branches) no HUD inferior da partida, com apenas 1 importador de produção e limpo no `git status`.
  2. `apps/web/src/visual/ui/uiKit.module.css` (2.060 linhas, 6 importadores) e `apps/web/src/visual/ui/screenKit/screenKit.module.css` (1.068 linhas, 7 importadores) são folhas CSS monolíticas difíceis de navegar e manter.

## Contrato Compartilhado (5 Frentes Paralelas de Refatoração Tier 1 & 2)

Todas as 5 frentes operam com propriedade estritamente disjunta de arquivos:

- **Frente 01 (`feat/refactor-grimoire-bundle`)**: `apps/web/src/visual/grimoire/**` e `apps/web/src/main.tsx`.
- **Frente 02 (`feat/refactor-engine-singleplayer`)**: `packages/engine/singleplayer/solo.ts`, `debugSimulation.ts` e novos submódulos internos em `packages/engine/singleplayer/solo/**` e `packages/engine/singleplayer/debug/**`.
- **Frente 03 (`feat/refactor-engine-core-modules`)**: `packages/engine/inventory/**`, `packages/engine/missions/**`, `packages/engine/characters/**` e `packages/engine/enemies/**`.
- **Frente 04 (`feat/refactor-web-overlays-studio`)**: `apps/web/src/visual/ui/EventOverlays.tsx`, `apps/web/src/visual/ui/eventOverlays/**`, `apps/web/src/visual/studio/DebugStudio.tsx` e subcomponentes/hooks internos em `apps/web/src/visual/studio/{components,hooks}/**`.
- **Frente 05 (`feat/refactor-web-hud-css`)**: `apps/web/src/visual/hud/ActionBar.tsx`, `apps/web/src/visual/hud/actionBar/**`, `apps/web/src/visual/ui/uiKit.module.css` (+ parciais em `apps/web/src/visual/ui/styles/**`) e `apps/web/src/visual/ui/screenKit/screenKit.module.css` (+ parciais em `apps/web/src/visual/ui/screenKit/styles/**`).

**Regra de estabilidade de contratos**:

- `ActionBar` deve preservar 100% da sua assinatura de props, atalhos de teclado, `aria-label`s, `data-testid`s e estética dark medieval.
- **Invariante crítico de CSS Modules**: TODOS os nomes de classes exportados por `uiKit.module.css` e `screenKit.module.css` devem continuar existindo exatamente com os mesmos nomes e na mesma ordem de cascata (via `@import` de parciais CSS dentro dos respectivos `.module.css`), garantindo **zero alteração** nos 6–7 arquivos consumidores fora do escopo.

## Propriedade Exclusiva de Arquivos

**Permitido editar/criar:**

- `apps/web/src/visual/hud/ActionBar.tsx`
- `apps/web/src/visual/hud/actionBar/**` (novos subcomponentes e helpers puros)
- `apps/web/src/visual/hud/tests/actionbar-refactor.test.ts` (novos testes unitários)
- `apps/web/src/visual/ui/uiKit.module.css`
- `apps/web/src/visual/ui/styles/**` (novos parciais CSS importados por `uiKit.module.css`)
- `apps/web/src/visual/ui/screenKit/screenKit.module.css`
- `apps/web/src/visual/ui/screenKit/styles/**` (novos parciais CSS importados por `screenKit.module.css`)
- `apps/web/src/visual/ui/tests/css-modules-contract.test.ts` (teste de regressão garantindo preservação de 100% dos seletores de classe)

**NÃO tocar em:**

- `apps/web/src/main.tsx` (Frente 01)
- `apps/web/src/visual/grimoire/**` (Frente 01)
- `apps/web/src/visual/ui/EventOverlays.tsx` e `apps/web/src/visual/ui/eventOverlays/**` (Frente 04)
- `apps/web/src/visual/studio/**` (Frente 04)
- `apps/web/src/GameTable3D.tsx`, `apps/web/src/visual/effects/**`, `apps/web/src/visual/enemies/**`
- `packages/engine/**`, `apps/server/**`

## Requisitos Detalhados

1. **Decompor `apps/web/src/visual/hud/ActionBar.tsx` (1.008L)**:
   - Extrair helpers puros (`resolveEquipmentStats`, formatadores de atributos/alcance/dano, agrupamento de ações) para `apps/web/src/visual/hud/actionBar/helpers.ts`.
   - Extrair ícones SVG inline repetidos (ex.: `HandshakeIcon` e similares) para `apps/web/src/visual/hud/actionBar/icons.tsx`.
   - Extrair subcomponentes coesos e memoizados (`React.memo` quando apropriado):
     - `actionBar/EquipmentSlotsSection.tsx` (mãos, corpo, slots equipados e tooltips)
     - `actionBar/TacticalActionsSection.tsx` (botões principais de ação, movimento, busca, troca, encerrar turno)
     - `actionBar/SkillsSection.tsx` (habilidades especiais / ativáveis do sobrevivente)
   - Manter `ActionBar.tsx` como orquestrador enxuto (idealmente < 250 linhas) consumindo `ActionBar.module.css`.

2. **Modularizar `uiKit.module.css` (2.060L) e `screenKit.module.css` (1.068L)**:
   - Antes de dividir, levantar a lista completa de seletores de classe (`.className`) de cada arquivo para usar como baseline no teste de contrato.
   - Dividir `uiKit.module.css` em parciais temáticos em `apps/web/src/visual/ui/styles/` (ex.: `tokens.css`, `buttons.css`, `panels.css`, `modals.css`, `badges.css`, `lists.css`, `tooltips.css`), importados via `@import './styles/...';` na ordem exata original dentro de `uiKit.module.css` (respeitando o comportamento de CSS Modules do Vite/PostCSS — verifique no `npm run build -w @vigilia/web` que todas as classes continuam sendo hasheadas e exportadas no objeto `styles`).
   - Aplicar a mesma estratégia em `screenKit.module.css` com parciais em `apps/web/src/visual/ui/screenKit/styles/`.
   - **Atenção Vite CSS Modules**: validar via build e Playwright que `@import` em `.module.css` preserva o escopo local das classes no bundle final do Vite. Caso algum parcial precise de extensão `.module.css` ou ajuste de import para o Vite escopar corretamente, aplicar o padrão validado pelo build.

3. **Testes de regressão**:
   - Criar `apps/web/src/visual/hud/tests/actionbar-refactor.test.ts` testando `resolveEquipmentStats` e helpers extraídos.
   - Criar `apps/web/src/visual/ui/tests/css-modules-contract.test.ts` verificando que todos os seletores de classe usados pelos consumidores de `uiKit.module.css` e `screenKit.module.css` continuam presentes nos arquivos/parciais.

## Verificação Obrigatória

Sempre prefixar comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

1. Testes unitários do HUD e UI Kit:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   node --test apps/web/src/visual/hud/tests/*.test.ts apps/web/src/visual/ui/tests/*.test.ts
   ```
2. Build completo:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npm run build -w @vigilia/web
   npm run build
   ```
3. Validação visual via `@Playwright` em aba dedicada (`browser_tabs`) com `npm run dev` ativo em `http://localhost:5173`: inspecionar HomeScreen (`screenKit`), SinglePlayerSetup (`uiKit`), iniciar partida solo e validar a `ActionBar` na mesa 3D sem quebras visuais nem erros de console, capturando screenshots.
4. Commitar via `@Git` em Conventional Commits (ex.: `refactor(web): decompose ActionBar and modularize uiKit/screenKit CSS`) na branch `feat/refactor-web-hud-css`, sem merge na `main`.
