# TASK_LINT_02 — Limpeza de Oxlint + Oxfmt + tsrs em `singleplayer`, `apps/server` e `tests/`

## Contexto

O projeto adotou a stack unificada `oxlint@1.98.0` + `oxfmt@0.83.0` + `tsrs@7.1.0` (commit `c5e8354` em `main`). Esta frente elimina os erros e warnings em `packages/engine/singleplayer/`, `apps/server/`, `tests/` e `playwright.config.ts` — incluindo os **9 erros reais de compilação TypeScript (`tsrs`)** já detectados no repositório.

Regras obrigatórias do projeto:

- Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de alterar qualquer código.
- Use o MCP `@Git` para todas as operações Git locais (status, diff, log, stage, commit).
- **Trabalho paralelo via `git worktree` dedicado**: crie sua própria árvore e branch a partir de `main` antes de editar qualquer arquivo:
  ```bash
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  git worktree add .worktrees/lint-02-singleplayer-server-tests -b feat/lint-02-singleplayer-server-tests main
  ```
  Trabalhe exclusivamente dentro de `.worktrees/lint-02-singleplayer-server-tests`. Nunca faça `git checkout` na árvore principal nem toque em alterações locais não relacionadas da `main`.
- Prefixe todos os comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, deixe tudo commitado na branch `feat/lint-02-singleplayer-server-tests` seguindo Conventional Commits, sem merge automático na `main` e sem force push.

## Contrato Compartilhado (5 Frentes Paralelas)

1. **Zero mudança de contratos públicos**: preserve todos os nomes de exports, assinaturas públicas, eventos Socket.IO, schemas de persistência e comportamento determinístico.
2. **Pureza de `packages/engine/singleplayer`**: mantenha zero imports de React, Three.js, `@react-three/*`, Socket.IO e zero globals de DOM.
3. **Sem supressões preguiçosas**: corrija a causa raiz em vez de espalhar `// oxlint-disable`. Só use supressão pontual com justificativa técnica quando uma regra estrutural não puder ser refatorada sem risco de regressão.
4. **Arquivos fora desta onda (não tocar em nenhuma frente)**:
   - `apps/web/src/visual/equipment/**`
   - `apps/web/src/visual/studio/StudioViewport3D.tsx`
   - `scripts/*.mjs`
   - `previews/**`
   - `package.json`, `package-lock.json`, `AGENTS.md`, `.oxfmtrc.json`
   - `.oxlintrc.json` (posse exclusiva da Task 05)
5. **Formatação com `oxfmt`**: formate apenas os arquivos do seu escopo exclusivo.

## Posse Exclusiva de Arquivos (Agente 2)

### Permitido editar:

- `packages/engine/singleplayer/**`
- `apps/server/**`
- `tests/**`
- `playwright.config.ts`

### PROIBIDO tocar:

- Qualquer outro diretório de `packages/engine/**` fora de `singleplayer/` (posse do Agente 1)
- `apps/web/**` (posse dos Agentes 3, 4 e 5)
- `.oxlintrc.json`, `.oxfmtrc.json`, `package.json`, `AGENTS.md`, `scripts/**`

## Requisitos Detalhados

Linha de base auditada no seu escopo: **194 erros e 416 warnings (610 diagnósticos)**, sendo:

- `packages/engine/singleplayer`: 118 erros, 226 warnings (inclui 2 erros reais de compilação `TS2322` e `TS2769` em `packages/engine/singleplayer/tests/objectives.test.ts` linhas 202 e 313!).
- `apps/server`: 30 erros, 112 warnings.
- `tests`: 46 erros, 73 warnings (inclui 7 erros reais de compilação `TS2352` em `tests/audio.spec.ts`!).
- `playwright.config.ts`: 0 erros, 5 warnings.

1. Rode o diagnóstico inicial no seu escopo:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npx oxlint --format=agent packages/engine/singleplayer apps/server tests playwright.config.ts
   ```
2. **Prioridade máxima — corrigir os 9 erros reais de TypeScript**:
   - `packages/engine/singleplayer/tests/objectives.test.ts`: corrigir o tipo `VisibilityState` (linha ~202) e o guard para `ObjectiveTokenState | undefined` (linha ~313) para `npm run build -w @vigilia/engine` voltar a passar 100% verde!
   - `tests/audio.spec.ts`: tipar corretamente a extensão de `Window` (ou usar `unknown` intermediário / interface declarada) eliminando os 7 erros `TS2352`.
3. Aplique auto-fixes seguros (`npx oxlint --fix`) apenas nos caminhos do seu escopo e corrija todos os erros e warnings restantes mirando **0 erros e < 20 warnings** (idealmente **0 warnings**).
4. Formate todos os arquivos do seu escopo com `npx oxfmt`.

## Passos de Verificação Obrigatórios

Execute dentro de `.worktrees/lint-02-singleplayer-server-tests` com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

1. Lint estrito no escopo:
   ```bash
   npx oxlint --deny-warnings --format=agent packages/engine/singleplayer apps/server tests playwright.config.ts
   ```
2. Formatação no escopo:
   ```bash
   npx oxfmt --check packages/engine/singleplayer apps/server tests playwright.config.ts
   ```
3. Build completo do motor e servidor (ambos devem passar com exit code 0!):
   ```bash
   npm run build -w @vigilia/engine && npm run build -w @vigilia/server
   ```
4. Testes de regressão via `node --test`:
   ```bash
   node --test packages/engine/singleplayer/tests/*.test.ts apps/server/server.test.ts apps/server/persistence.test.ts
   ```
5. Commit via `@Git` em `feat/lint-02-singleplayer-server-tests` com mensagem Conventional Commits (ex.: `fix(lint): resolve tsrs type errors, oxlint diagnostics and formatting in singleplayer, server and tests`).
