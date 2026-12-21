# TASK_LINT_01 — Limpeza de Oxlint + Oxfmt + tsrs em `packages/engine` (Core & Domínio)

## Contexto

O projeto adotou a stack unificada `oxlint@1.98.0` + `oxfmt@0.83.0` + `tsrs@7.1.0` (commit `c5e8354` em `main`). Esta frente elimina os erros e warnings de lint, tipagem e formatação em todos os módulos core de `packages/engine/` (exceto `packages/engine/singleplayer/`), mantendo 100% do comportamento determinístico do motor intacto.

Regras obrigatórias do projeto:

- Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de alterar qualquer código.
- Use o MCP `@Git` para todas as operações Git locais (status, diff, log, stage, commit).
- **Trabalho paralelo via `git worktree` dedicado**: crie sua própria árvore e branch a partir de `main` antes de editar qualquer arquivo:
  ```bash
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  git worktree add .worktrees/lint-01-engine-core -b feat/lint-01-engine-core main
  ```
  Trabalhe exclusivamente dentro de `.worktrees/lint-01-engine-core`. Nunca faça `git checkout` na árvore principal nem toque em alterações locais não relacionadas da `main`.
- Prefixe todos os comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, deixe tudo commitado na branch `feat/lint-01-engine-core` seguindo Conventional Commits, sem merge automático na `main` e sem force push.

## Contrato Compartilhado (5 Frentes Paralelas)

1. **Zero mudança de contratos públicos**: preserve todos os nomes de exports, assinaturas públicas, tipos exportados, IDs de cartas/peças/inimigos e comportamento determinístico para não quebrar as frentes irmãs (`apps/web`, `apps/server`, `packages/engine/singleplayer`, `tests`).
2. **Pureza de `packages/engine`**: mantenha zero imports de React, Three.js, `@react-three/*`, Socket.IO e zero globals de DOM (`window`, `document`, `localStorage`, `requestAnimationFrame`).
3. **Sem supressões preguiçosas**: corrija a causa raiz em vez de espalhar `// oxlint-disable`. Só use supressão pontual com justificativa técnica quando uma regra estrutural (ex.: `max-lines` em catálogo de dados estático ou função orquestradora legítima) não puder ser refatorada sem risco de regressão.
4. **Arquivos fora desta onda (não tocar em nenhuma frente)**:
   - `apps/web/src/visual/equipment/**`
   - `apps/web/src/visual/studio/StudioViewport3D.tsx`
   - `scripts/*.mjs`
   - `previews/**`
   - `package.json`, `package-lock.json`, `AGENTS.md`, `.oxfmtrc.json`
   - `.oxlintrc.json` (posse exclusiva da Task 05)
5. **Formatação com `oxfmt`**: formate apenas os arquivos do seu escopo exclusivo (`npx oxfmt <seus arquivos>`).

## Posse Exclusiva de Arquivos (Agente 1)

### Permitido editar:

- `packages/engine/engine.ts`
- `packages/engine/engine.test.ts`
- `packages/engine/benchmark/**`
- `packages/engine/board/**`
- `packages/engine/characters/**`
- `packages/engine/combat/**`
- `packages/engine/enemies/**`
- `packages/engine/equipment/**`
- `packages/engine/inventory/**`
- `packages/engine/missions/**`
- `packages/engine/navigation/**`
- `packages/engine/persistence/**`
- `packages/engine/random/**`
- `packages/engine/scenarios/**`
- `packages/engine/spawning/**`
- `packages/engine/turns/**`
- `packages/engine/view/**`

### PROIBIDO tocar:

- `packages/engine/singleplayer/**` (posse do Agente 2)
- `apps/server/**` e `tests/**` (posse do Agente 2)
- `apps/web/**` (posse dos Agentes 3, 4 e 5)
- `.oxlintrc.json`, `.oxfmtrc.json`, `package.json`, `AGENTS.md`, `scripts/**`

## Requisitos Detalhados

Linha de base auditada no seu escopo: **258 erros e 316 warnings (574 diagnósticos)**.

1. Rode o diagnóstico inicial focado apenas no seu escopo:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npx oxlint --format=agent packages/engine/engine.ts packages/engine/engine.test.ts packages/engine/benchmark packages/engine/board packages/engine/characters packages/engine/combat packages/engine/enemies packages/engine/equipment packages/engine/inventory packages/engine/missions packages/engine/navigation packages/engine/persistence packages/engine/random packages/engine/scenarios packages/engine/spawning packages/engine/turns packages/engine/view
   ```
2. Aplique auto-fixes seguros (`npx oxlint --fix ...`) apenas nos caminhos do seu escopo e revise o diff.
3. Corrija todos os erros e reduza os warnings do seu escopo a **0 erros e < 20 warnings** (idealmente **0 warnings**), priorizando:
   - `typescript/no-floating-promises`: adicione `await` ou `void` onde intencional (inclusive em chamadas `test(...)` de `node:test`).
   - `unicorn/no-array-sort`: substitua `.sort(...)` por `.toSorted(...)` onde não houver dependência de mutação in-place (ou faça cópia explícita).
   - `typescript/consistent-return`, `typescript/no-unsafe-type-assertion`, `typescript/no-unnecessary-type-assertion`.
   - `typescript/strict-boolean-expressions`, `typescript/no-confusing-void-expression`, `typescript/no-unsafe-*`.
   - Complexidade (`max-depth`, `max-lines-per-function`, `max-lines`): extraia helpers puros coesos quando seguro, sem quebrar exportações ou testes.
4. Formate todos os arquivos editados no seu escopo com `npx oxfmt`.

## Passos de Verificação Obrigatórios

Execute dentro de `.worktrees/lint-01-engine-core` com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

1. Lint estrito no escopo:
   ```bash
   npx oxlint --deny-warnings --format=agent packages/engine/engine.ts packages/engine/engine.test.ts packages/engine/benchmark packages/engine/board packages/engine/characters packages/engine/combat packages/engine/enemies packages/engine/equipment packages/engine/inventory packages/engine/missions packages/engine/navigation packages/engine/persistence packages/engine/random packages/engine/scenarios packages/engine/spawning packages/engine/turns packages/engine/view
   ```
2. Formatação no escopo:
   ```bash
   npx oxfmt --check packages/engine/engine.ts packages/engine/engine.test.ts packages/engine/benchmark packages/engine/board packages/engine/characters packages/engine/combat packages/engine/enemies packages/engine/equipment packages/engine/inventory packages/engine/missions packages/engine/navigation packages/engine/persistence packages/engine/random packages/engine/scenarios packages/engine/spawning packages/engine/turns packages/engine/view
   ```
3. Testes de regressão do motor (usando `node --test`, já que `tsx` pode dar EPERM no sandbox):
   ```bash
   node --test packages/engine/engine.test.ts packages/engine/navigation/tests/*.test.ts packages/engine/board/tests/*.test.ts packages/engine/view/tests/*.test.ts packages/engine/benchmark/tests/*.test.ts packages/engine/inventory/tests/*.test.ts packages/engine/combat/tests/*.test.ts packages/engine/enemies/tests/*.test.ts packages/engine/spawning/tests/*.test.ts packages/engine/characters/tests/*.test.ts packages/engine/missions/tests/*.test.ts packages/engine/turns/tests/*.test.ts packages/engine/persistence/tests/*.test.ts
   ```
4. Confirme que não introduziu erros de tipo com `npx tsc -p packages/engine/tsconfig.json` (os 2 erros pré-existentes em `singleplayer/tests/objectives.test.ts` pertencem à Task 02).
5. Commit via `@Git` em `feat/lint-01-engine-core` com mensagem Conventional Commits (ex.: `refactor(engine): resolve oxlint errors, warnings and oxfmt formatting in core modules`).
