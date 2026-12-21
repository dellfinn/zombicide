# TASK_LINT_03 — Limpeza de Oxlint + Oxfmt + tsrs em `apps/web` (UI, HUD, Grimoire, Lobby, Audio e App Root)

## Contexto

O projeto adotou a stack unificada `oxlint@1.98.0` + `oxfmt@0.83.0` + `tsrs@7.1.0` (commit `c5e8354` em `main`). Esta frente elimina os erros e warnings de React 19 / React Compiler, acessibilidade (`jsx-a11y`), tipagem e formatação na camada de interface, HUD, grimoire, lobby, áudio e arquivos raiz de `apps/web/src/`.

Regras obrigatórias do projeto:

- Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de alterar qualquer código.
- Use o MCP `@Git` para todas as operações Git locais (status, diff, log, stage, commit).
- **Trabalho paralelo via `git worktree` dedicado**: crie sua própria árvore e branch a partir de `main` antes de editar qualquer arquivo:
  ```bash
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  git worktree add .worktrees/lint-03-web-ui-hud -b feat/lint-03-web-ui-hud main
  ```
  Trabalhe exclusivamente dentro de `.worktrees/lint-03-web-ui-hud`. Nunca faça `git checkout` na árvore principal nem toque em alterações locais não relacionadas da `main`.
- Prefixe todos os comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, deixe tudo commitado na branch `feat/lint-03-web-ui-hud` seguindo Conventional Commits, sem merge automático na `main` e sem force push.

## Contrato Compartilhado (5 Frentes Paralelas)

1. **Zero mudança de contratos públicos e layout visual**: preserve props públicas de componentes, classes CSS, textos PT-BR, comportamento do HUD e testes existentes.
2. **Sem regressões de React 19**: ao corrigir `react/set-state-in-effect`, `react/refs`, `react/immutability`, `react/exhaustive-effect-dependencies` e `react-hooks/exhaustive-deps`, garanta que nenhum efeito entre em loop infinito nem perca sincronização de estado.
3. **Sem supressões preguiçosas**: corrija a causa raiz em vez de espalhar `// oxlint-disable`.
4. **Arquivos fora desta onda (não tocar em nenhuma frente)**:
   - `apps/web/src/visual/equipment/**`
   - `apps/web/src/visual/studio/StudioViewport3D.tsx`
   - `scripts/*.mjs`
   - `previews/**`
   - `package.json`, `package-lock.json`, `AGENTS.md`, `.oxfmtrc.json`
   - `.oxlintrc.json` (posse exclusiva da Task 05)
5. **Formatação com `oxfmt`**: formate apenas os arquivos do seu escopo exclusivo.

## Posse Exclusiva de Arquivos (Agente 3)

### Permitido editar:

- Todos os arquivos diretamente em `apps/web/src/*.{ts,tsx}` (como `GameTable3D.tsx`, `main.tsx`, `GameSettingsModal.tsx`, `Collection.tsx`, `Mission.tsx`, `Board.tsx`, `useRoom.ts`, `navigation.ts`, `gameSettings.ts`, `uiKitPreview.tsx`, `AppErrorBoundary.tsx`, `localParty.ts`, `devLogger.ts`, `Portrait.tsx`, `vinishZombiePreview.tsx`, `necromancerPreview.tsx`, `blackPlagueParty.ts`)
- `apps/web/src/audio/**`
- `apps/web/src/tests/**`
- `apps/web/src/visual/HtmlOverlay.tsx`
- `apps/web/src/visual/hud/**`
- `apps/web/src/visual/ui/**`
- `apps/web/src/visual/grimoire/**`
- `apps/web/src/visual/lobby/**`
- `apps/web/src/visual/home/**`
- `apps/web/src/visual/icons/**`
- `apps/web/src/visual/singleplayer/**`

### PROIBIDO tocar:

- `apps/web/src/visual/effects/**`, `board/**`, `navigation/**`, `camera/**` (posse do Agente 4)
- `apps/web/src/visual/survivors/**`, `enemies/**`, `assets/**`, `animations/**`, `studio/**`, `apps/web/vite.config.ts` (posse do Agente 5)
- `apps/web/src/visual/equipment/**` (alterações locais em andamento na `main`)
- `packages/engine/**`, `apps/server/**`, `tests/**`, `scripts/**`, `.oxlintrc.json`, `.oxfmtrc.json`, `package.json`, `AGENTS.md`

## Requisitos Detalhados

Linha de base auditada no seu escopo: **~200 erros e ~600 warnings (~800 diagnósticos)**.

1. Rode o diagnóstico inicial nos caminhos do seu escopo:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npx oxlint --format=agent apps/web/src/*.ts apps/web/src/*.tsx apps/web/src/audio apps/web/src/tests apps/web/src/visual/HtmlOverlay.tsx apps/web/src/visual/hud apps/web/src/visual/ui apps/web/src/visual/grimoire apps/web/src/visual/lobby apps/web/src/visual/home apps/web/src/visual/icons apps/web/src/visual/singleplayer
   ```
2. Aplique `npx oxlint --fix` apenas no seu escopo e revise o diff.
3. Corrija todos os erros e reduza os warnings a **0 erros e < 40 warnings** (idealmente **0 warnings**), com foco em:
   - Regras de React 19 / React Compiler (`react/set-state-in-effect`, `react/refs`, `react/immutability`, `react/purity`, `react/use-memo`, `react/exhaustive-effect-dependencies`, `react-hooks/exhaustive-deps`, `react/no-array-index-key`).
   - Acessibilidade (`jsx-a11y/prefer-tag-over-role`: usar `<button type="button">` ou tag semântica adequada preservando o estilo CSS).
   - Promises soltas (`typescript/no-floating-promises`), `no-unsafe-*`, `strict-boolean-expressions`, `consistent-return`, `no-array-sort`.
4. Formate apenas os arquivos do seu escopo com `npx oxfmt`.

## Passos de Verificação Obrigatórios

Execute dentro de `.worktrees/lint-03-web-ui-hud` com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

1. Lint estrito no escopo:
   ```bash
   npx oxlint --deny-warnings --format=agent apps/web/src/*.ts apps/web/src/*.tsx apps/web/src/audio apps/web/src/tests apps/web/src/visual/HtmlOverlay.tsx apps/web/src/visual/hud apps/web/src/visual/ui apps/web/src/visual/grimoire apps/web/src/visual/lobby apps/web/src/visual/home apps/web/src/visual/icons apps/web/src/visual/singleplayer
   ```
2. Formatação no escopo:
   ```bash
   npx oxfmt --check apps/web/src/*.ts apps/web/src/*.tsx apps/web/src/audio apps/web/src/tests apps/web/src/visual/HtmlOverlay.tsx apps/web/src/visual/hud apps/web/src/visual/ui apps/web/src/visual/grimoire apps/web/src/visual/lobby apps/web/src/visual/home apps/web/src/visual/icons apps/web/src/visual/singleplayer
   ```
3. Build do frontend:
   ```bash
   npm run build -w @vigilia/web
   ```
4. Testes unitários de `apps/web`:
   ```bash
   node --test apps/web/src/tests/audio.test.ts apps/web/src/tests/boardEvents.test.ts apps/web/src/tests/equippedModels.test.ts apps/web/src/tests/navigation.test.ts apps/web/src/tests/roomLight.test.ts apps/web/src/tests/gameSettings.test.ts
   ```
5. Commit via `@Git` em `feat/lint-03-web-ui-hud` com mensagem Conventional Commits (ex.: `refactor(web-ui): resolve oxlint diagnostics and oxfmt formatting in HUD, UI and app root`).
