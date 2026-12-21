# TASK_LINT_05 — Limpeza de Oxlint + Oxfmt + tsrs em `apps/web` Atores 3D, Studio e Override `.mjs`

## Contexto

O projeto adotou a stack unificada `oxlint@1.98.0` + `oxfmt@0.83.0` + `tsrs@7.1.0` (commit `c5e8354` em `main`). Esta frente elimina os erros e warnings em `survivors/`, `enemies/`, `assets/`, `animations/`, `studio/` (exceto `StudioViewport3D.tsx`), arquivos de config de `apps/web/`, e adiciona o override de JS puro para `scripts/**/*.mjs` no `.oxlintrc.json` (eliminando ~1.500 warnings de ruído `no-unsafe-*` em scripts JS sem tipagem).

Regras obrigatórias do projeto:

- Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de alterar qualquer código.
- Use o MCP `@Git` para todas as operações Git locais (status, diff, log, stage, commit).
- **Trabalho paralelo via `git worktree` dedicado**: crie sua própria árvore e branch a partir de `main` antes de editar qualquer arquivo:
  ```bash
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  git worktree add .worktrees/lint-05-web-3d-actors-studio -b feat/lint-05-web-3d-actors-studio main
  ```
  Trabalhe exclusivamente dentro de `.worktrees/lint-05-web-3d-actors-studio`. Nunca faça `git checkout` na árvore principal nem toque em alterações locais não relacionadas da `main`.
- Prefixe todos os comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, deixe tudo commitado na branch `feat/lint-05-web-3d-actors-studio` seguindo Conventional Commits, sem merge automático na `main` e sem force push.

## Contrato Compartilhado (5 Frentes Paralelas)

1. **Zero mudança em rigging, sockets, animações ou catálogo de assets**: preserve nomes de bones, mapeamentos de GLB, offsets e assinaturas públicas.
2. **Performance em `useFrame`**: garanta 0 violações de `@react-three/no-new-in-loop` e `@react-three/no-clone-in-loop`.
3. **Sem supressões preguiçosas**: corrija a causa raiz em vez de espalhar `// oxlint-disable`.
4. **Arquivos fora desta onda (CRÍTICO — NÃO TOCAR)**:
   - `apps/web/src/visual/studio/StudioViewport3D.tsx` (alteração local não commitada na `main`!)
   - `apps/web/src/visual/equipment/**` (alterações locais não commitadas na `main`!)
   - `scripts/*.mjs` (vários arquivos locais não commitados na `main`!)
   - `previews/**`, `package.json`, `package-lock.json`, `AGENTS.md`, `.oxfmtrc.json`
5. **Formatação com `oxfmt`**: formate apenas os arquivos do seu escopo exclusivo.

## Posse Exclusiva de Arquivos (Agente 5)

### Permitido editar:

- `apps/web/src/visual/survivors/**`
- `apps/web/src/visual/enemies/**`
- `apps/web/src/visual/assets/**`
- `apps/web/src/visual/animations/**`
- `apps/web/src/visual/studio/**` **EXCETO** `apps/web/src/visual/studio/StudioViewport3D.tsx`
- `apps/web/vite.config.ts` (e outros arquivos TS/JS na raiz de `apps/web/`)
- `.oxlintrc.json` (**posse exclusiva do Agente 5** — somente para adicionar o override de `scripts/**/*.mjs`!)

### PROIBIDO tocar:

- `apps/web/src/visual/studio/StudioViewport3D.tsx`
- `apps/web/src/visual/equipment/**`
- `apps/web/src/visual/effects/**`, `board/**`, `navigation/**`, `camera/**` (posse do Agente 4)
- `apps/web/src/*.{ts,tsx}`, `audio/**`, `tests/**`, `visual/HtmlOverlay.tsx`, `visual/hud/**`, `visual/ui/**`, `visual/grimoire/**`, `visual/lobby/**`, `visual/home/**`, `visual/icons/**`, `visual/singleplayer/**` (posse do Agente 3)
- `packages/engine/**`, `apps/server/**`, `tests/**`, `scripts/**`, `.oxfmtrc.json`, `package.json`, `AGENTS.md`

## Requisitos Detalhados

Linha de base auditada no seu escopo: **~116 erros e ~300 warnings (~416 diagnósticos)** em `apps/web` + **~1.500 warnings de ruído JS puro** em `scripts/**/*.mjs`.

1. **Ajuste cirúrgico em `.oxlintrc.json`**: adicione um override específico para `["scripts/**/*.{js,mjs,cjs}"]` desabilitando apenas as regras _type-aware_ de `any` implícito que geram falsos positivos em JavaScript puro sem tipagem (`typescript/no-unsafe-member-access`, `typescript/no-unsafe-assignment`, `typescript/no-unsafe-call`, `typescript/no-unsafe-argument`, `typescript/no-unsafe-return`), mantendo `correctness`, `suspicious`, `perf` e `node` 100% ativos. Não relaxe nenhuma regra em arquivos `.ts`/`.tsx`!
2. Rode o diagnóstico inicial nos caminhos do seu escopo (excluindo `StudioViewport3D.tsx`):
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npx oxlint --format=agent apps/web/src/visual/survivors apps/web/src/visual/enemies apps/web/src/visual/assets apps/web/src/visual/animations apps/web/vite.config.ts $(find apps/web/src/visual/studio -type f \( -name '*.ts' -o -name '*.tsx' \) ! -name 'StudioViewport3D.tsx')
   ```
3. Aplique `npx oxlint --fix` apenas no seu escopo e corrija todos os erros e warnings visando **0 erros e < 25 warnings** (idealmente **0 warnings**).
4. Formate apenas os arquivos do seu escopo (incluindo `.oxlintrc.json`) com `npx oxfmt`.

## Passos de Verificação Obrigatórios

Execute dentro de `.worktrees/lint-05-web-3d-actors-studio` com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

1. Lint estrito no escopo (sem `StudioViewport3D.tsx`):
   ```bash
   npx oxlint --deny-warnings --format=agent apps/web/src/visual/survivors apps/web/src/visual/enemies apps/web/src/visual/assets apps/web/src/visual/animations apps/web/vite.config.ts $(find apps/web/src/visual/studio -type f \( -name '*.ts' -o -name '*.tsx' \) ! -name 'StudioViewport3D.tsx')
   ```
2. Verifique que o override de `scripts/**/*.mjs` no `.oxlintrc.json` reduziu os warnings de `scripts/` sem quebrar o schema (`npx oxlint scripts/cartoes.mjs`).
3. Formatação no escopo:
   ```bash
   npx oxfmt --check .oxlintrc.json apps/web/src/visual/survivors apps/web/src/visual/enemies apps/web/src/visual/assets apps/web/src/visual/animations apps/web/vite.config.ts $(find apps/web/src/visual/studio -type f \( -name '*.ts' -o -name '*.tsx' \) ! -name 'StudioViewport3D.tsx')
   ```
4. Build do frontend:
   ```bash
   npm run build -w @vigilia/web
   ```
5. Testes de regressão de modelos/equipamentos:
   ```bash
   node --test apps/web/src/tests/equippedModels.test.ts
   ```
6. Commit via `@Git` em `feat/lint-05-web-3d-actors-studio` com mensagem Conventional Commits (ex.: `refactor(web-actors): resolve oxlint diagnostics, oxfmt formatting and mjs override`).
