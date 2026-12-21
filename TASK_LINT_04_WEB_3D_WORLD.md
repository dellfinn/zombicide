# TASK_LINT_04 — Limpeza de Oxlint + Oxfmt + tsrs em `apps/web` Cena 3D (`effects`, `board`, `navigation`, `camera`)

## Contexto

O projeto adotou a stack unificada `oxlint@1.98.0` + `oxfmt@0.83.0` + `tsrs@7.1.0` (commit `c5e8354` em `main`). Esta frente elimina os erros e warnings de tipagem, performance Three.js/R3F, React 19 e formatação nos módulos de cena 3D do tabuleiro, iluminação/efeitos, navegação e câmera.

Regras obrigatórias do projeto:

- Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de alterar qualquer código.
- Use o MCP `@Git` para todas as operações Git locais (status, diff, log, stage, commit).
- **Trabalho paralelo via `git worktree` dedicado**: crie sua própria árvore e branch a partir de `main` antes de editar qualquer arquivo:
  ```bash
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  git worktree add .worktrees/lint-04-web-3d-world -b feat/lint-04-web-3d-world main
  ```
  Trabalhe exclusivamente dentro de `.worktrees/lint-04-web-3d-world`. Nunca faça `git checkout` na árvore principal nem toque em alterações locais não relacionadas da `main`.
- Prefixe todos os comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, deixe tudo commitado na branch `feat/lint-04-web-3d-world` seguindo Conventional Commits, sem merge automático na `main` e sem force push.

## Contrato Compartilhado (5 Frentes Paralelas)

1. **Zero mudança visual ou matemática 3D**: preserve coordenadas, escalas (`TILE_SIZE = 5.0`), shaders, iluminação, câmeras, raycasting e assinaturas públicas dos componentes.
2. **Performance em `useFrame`**: garanta 0 violações de `@react-three/no-new-in-loop` e `@react-three/no-clone-in-loop` (nunca aloque `new THREE.Vector3()` ou `.clone()` dentro do loop de frame).
3. **Sem supressões preguiçosas**: corrija a causa raiz em vez de espalhar `// oxlint-disable`.
4. **Arquivos fora desta onda (não tocar em nenhuma frente)**:
   - `apps/web/src/visual/equipment/**`
   - `apps/web/src/visual/studio/StudioViewport3D.tsx`
   - `scripts/*.mjs`
   - `previews/**`
   - `package.json`, `package-lock.json`, `AGENTS.md`, `.oxfmtrc.json`
   - `.oxlintrc.json` (posse exclusiva da Task 05)
5. **Formatação com `oxfmt`**: formate apenas os arquivos do seu escopo exclusivo.

## Posse Exclusiva de Arquivos (Agente 4)

### Permitido editar:

- `apps/web/src/visual/effects/**`
- `apps/web/src/visual/board/**`
- `apps/web/src/visual/navigation/**`
- `apps/web/src/visual/camera/**`

### PROIBIDO tocar:

- `apps/web/src/*.{ts,tsx}`, `audio/**`, `tests/**`, `visual/HtmlOverlay.tsx`, `visual/hud/**`, `visual/ui/**`, `visual/grimoire/**`, `visual/lobby/**`, `visual/home/**`, `visual/icons/**`, `visual/singleplayer/**` (posse do Agente 3)
- `apps/web/src/visual/survivors/**`, `enemies/**`, `assets/**`, `animations/**`, `studio/**`, `apps/web/vite.config.ts` (posse do Agente 5)
- `apps/web/src/visual/equipment/**` (alterações locais em andamento na `main`)
- `packages/engine/**`, `apps/server/**`, `tests/**`, `scripts/**`, `.oxlintrc.json`, `.oxfmtrc.json`, `package.json`, `AGENTS.md`

## Requisitos Detalhados

Linha de base auditada no seu escopo: **170 erros e 420 warnings (590 diagnósticos)**, sendo:

- `apps/web/src/visual/effects`: 80 erros, 170 warnings
- `apps/web/src/visual/board`: 45 erros, 117 warnings
- `apps/web/src/visual/navigation`: 26 erros, 102 warnings
- `apps/web/src/visual/camera`: 19 erros, 31 warnings

1. Rode o diagnóstico inicial nos caminhos do seu escopo:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npx oxlint --format=agent apps/web/src/visual/effects apps/web/src/visual/board apps/web/src/visual/navigation apps/web/src/visual/camera
   ```
2. Aplique `npx oxlint --fix` apenas no seu escopo e revise o diff.
3. Corrija todos os erros e reduza os warnings a **0 erros e < 30 warnings** (idealmente **0 warnings**), priorizando:
   - Regras de React 19 / hooks / refs / immutability em componentes R3F.
   - `typescript/no-floating-promises`, `no-unsafe-type-assertion`, `no-unsafe-*`, `strict-boolean-expressions`, `consistent-return`, `unicorn/no-array-sort`.
   - Complexidade (`max-lines-per-function`, `max-depth`) onde for seguro extrair helpers puros sem alterar matemática de cena.
4. Formate todos os arquivos do seu escopo com `npx oxfmt`.

## Passos de Verificação Obrigatórios

Execute dentro de `.worktrees/lint-04-web-3d-world` com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

1. Lint estrito no escopo:
   ```bash
   npx oxlint --deny-warnings --format=agent apps/web/src/visual/effects apps/web/src/visual/board apps/web/src/visual/navigation apps/web/src/visual/camera
   ```
2. Formatação no escopo:
   ```bash
   npx oxfmt --check apps/web/src/visual/effects apps/web/src/visual/board apps/web/src/visual/navigation apps/web/src/visual/camera
   ```
3. Build do frontend:
   ```bash
   npm run build -w @vigilia/web
   ```
4. Testes unitários relacionados:
   ```bash
   node --test apps/web/src/tests/boardEvents.test.ts apps/web/src/tests/navigation.test.ts apps/web/src/tests/roomLight.test.ts
   ```
5. Commit via `@Git` em `feat/lint-04-web-3d-world` com mensagem Conventional Commits (ex.: `refactor(web-3d): resolve oxlint diagnostics and oxfmt formatting in effects, board, navigation and camera`).
