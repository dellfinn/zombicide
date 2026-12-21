# Prompts Paralelos — Limpeza Oxlint + Oxfmt + tsrs (Meta: < 300 alertas no monorepo)

### Task 01 - Lint & Format Cleanup: Engine Core

````markdown
@Git @desktop-commander @codebase-memory-mcp

Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_LINT_01_ENGINE_CORE.md no root do repositório. Crie e trabalhe exclusivamente no git worktree dedicado `.worktrees/lint-01-engine-core` (branch `feat/lint-01-engine-core`), respeite estritamente a posse exclusiva de arquivos do Agente 1 sem tocar em `packages/engine/singleplayer/` nem em arquivos fora do escopo, preserve todos os contratos públicos e comportamento determinístico do motor, valide com `oxlint --deny-warnings`, `oxfmt --check`, `node --test` e `tsc`, e deixe tudo commitado via @Git em Conventional Commits sem merge na main.
````

### Task 02 - Lint & Format Cleanup: Singleplayer, Server & Tests

````markdown
@Git @desktop-commander @codebase-memory-mcp

Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_LINT_02_SINGLEPLAYER_SERVER_TESTS.md no root do repositório. Crie e trabalhe exclusivamente no git worktree dedicado `.worktrees/lint-02-singleplayer-server-tests` (branch `feat/lint-02-singleplayer-server-tests`), corrija os 9 erros reais de TypeScript (`objectives.test.ts` e `tests/audio.spec.ts`) e todos os diagnósticos do escopo do Agente 2 (`packages/engine/singleplayer`, `apps/server`, `tests`, `playwright.config.ts`), valide com `oxlint --deny-warnings`, `oxfmt --check`, `npm run build -w @vigilia/engine`, `npm run build -w @vigilia/server` e `node --test`, e deixe tudo commitado via @Git em Conventional Commits sem merge na main.
````

### Task 03 - Lint & Format Cleanup: Web UI, HUD & App Root

````markdown
@Git @desktop-commander @codebase-memory-mcp

Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_LINT_03_WEB_UI_HUD.md no root do repositório. Crie e trabalhe exclusivamente no git worktree dedicado `.worktrees/lint-03-web-ui-hud` (branch `feat/lint-03-web-ui-hud`), respeite estritamente a posse exclusiva de arquivos do Agente 3 (UI, HUD, grimoire, lobby, home, audio, singleplayer visual e arquivos raiz de `apps/web/src/`) sem tocar nas pastas 3D dos Agentes 4 e 5 nem em `equipment/`, corrija as violações de React 19/React Compiler, acessibilidade e tipagem sem alterar layout visual, valide com `oxlint --deny-warnings`, `oxfmt --check`, `npm run build -w @vigilia/web` e `node --test`, e deixe tudo commitado via @Git em Conventional Commits sem merge na main.
````

### Task 04 - Lint & Format Cleanup: Web 3D World (Effects, Board, Navigation, Camera)

````markdown
@Git @desktop-commander @codebase-memory-mcp

Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_LINT_04_WEB_3D_WORLD.md no root do repositório. Crie e trabalhe exclusivamente no git worktree dedicado `.worktrees/lint-04-web-3d-world` (branch `feat/lint-04-web-3d-world`), respeite estritamente a posse exclusiva de arquivos do Agente 4 (`apps/web/src/visual/{effects,board,navigation,camera}`), preserve toda a matemática 3D e comportamento visual garantindo 0 violações de `@react-three/*` em loops de frame, valide com `oxlint --deny-warnings`, `oxfmt --check`, `npm run build -w @vigilia/web` e `node --test`, e deixe tudo commitado via @Git em Conventional Commits sem merge na main.
````

### Task 05 - Lint & Format Cleanup: Web 3D Actors, Studio & MJS Override

````markdown
@Git @desktop-commander @codebase-memory-mcp

Leia o AGENTS.md, o docs/MASTER_PROMPT.md e execute integralmente a task descrita em TASK_LINT_05_WEB_3D_ACTORS_STUDIO.md no root do repositório. Crie e trabalhe exclusivamente no git worktree dedicado `.worktrees/lint-05-web-3d-actors-studio` (branch `feat/lint-05-web-3d-actors-studio`), respeite estritamente a posse exclusiva de arquivos do Agente 5 (`survivors`, `enemies`, `assets`, `animations`, `studio` EXCETO `StudioViewport3D.tsx`, `apps/web/vite.config.ts` e o override de `scripts/**/*.mjs` em `.oxlintrc.json`), NUNCA toque em `StudioViewport3D.tsx` nem em `equipment/**`, valide com `oxlint --deny-warnings`, `oxfmt --check`, `npm run build -w @vigilia/web` e `node --test`, e deixe tudo commitado via @Git em Conventional Commits sem merge na main.
````
