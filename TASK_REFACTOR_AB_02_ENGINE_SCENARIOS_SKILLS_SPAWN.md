# TASK_REFACTOR_AB_02 — Decomposição de Cenários, Skills de Personagens e Spawning no Motor

## 1. Contexto

- **Repositório:** `/Volumes/SSD/Projects/zombicide` (base `main` em `d2ed7d2`, working tree limpo).
- **Leia antes de alterar qualquer código:** `AGENTS.md`, `docs/MASTER_PROMPT.md` e os `README.md` de `packages/engine/scenarios/`, `packages/engine/characters/` e `packages/engine/spawning/`.
- **Objetivo da onda Tier A+B:** Zerar os arquivos restantes de maior retorno × menor risco no motor e no frontend em 5 frentes paralelas disjuntas, preparando o repositório para o merge limpo e ataque exclusivo ao **Tier C (`apps/web/src/GameTable3D.tsx`)** na etapa seguinte.
- **MCPs obrigatórios:** `@Git` para todas as operações Git locais (exceto `git_diff` se houver erro de external diff — usar `git diff --no-ext-diff`), `@codebase-memory-mcp` para rastrear chamadas/impacto e `@desktop-commander` para shell/arquivos.
- **Worktree dedicado:** Crie e trabalhe em um `git worktree` próprio na branch `feat/refactor-ab-02-engine-scenarios-skills-spawn` (nunca dê `git checkout` na árvore principal).

## 2. Contrato Compartilhado (Entre os 5 Agentes)

1. **Zero quebra de contrato público:** Todos os exports existentes de `packages/engine/scenarios/factory.ts`, `packages/engine/scenarios/index.ts`, `packages/engine/characters/internal/specialSkills.ts`, `packages/engine/characters/internal/combatModifiers.ts`, `packages/engine/characters/index.ts`, `packages/engine/spawning/spawnStep.ts` e `packages/engine/spawning/index.ts` devem ser preservados integralmente.
2. **Domínio puro:** `packages/engine/` não pode importar DOM, React, Three.js ou Socket.IO.
3. **Sem sobreposição entre frentes:**
   - **Agente 01:** `packages/engine/engine.ts`, `packages/engine/internal/`, `packages/engine/combat/`, `packages/engine/inventory/`.
   - **Agente 02 (você):** `packages/engine/scenarios/`, `packages/engine/characters/`, `packages/engine/spawning/`.
   - **Agente 03:** `apps/web/src/visual/studio/`.
   - **Agente 04:** `apps/web/src/visual/lobby/`.
   - **Agente 05:** `apps/web/src/visual/hud/`, `apps/web/src/GameSettingsModal.tsx`, `apps/web/src/settings/`, `apps/web/src/main.tsx`, `apps/web/src/app/`.
4. **Tier C intocado:** Nenhum agente altera `apps/web/src/GameTable3D.tsx`, `apps/server/`, `packages/engine/singleplayer/` ou `package.json`.
5. **Padrão de qualidade (`oxlint` + `oxfmt`):** Todo código entregue deve passar com **zero erros e zero warnings** em `npm run check` (`oxlint --deny-warnings --format=agent && oxfmt --check`).

## 3. Propriedade Exclusiva de Arquivos

### Permitido editar / criar

- `packages/engine/scenarios/factory.ts` e novos submódulos em `packages/engine/scenarios/internal/`
- `packages/engine/scenarios/tests/`
- `packages/engine/characters/internal/specialSkills.ts`, `packages/engine/characters/internal/combatModifiers.ts` e novos submódulos em `packages/engine/characters/internal/`
- `packages/engine/characters/tests/`
- `packages/engine/spawning/spawnStep.ts` e novos submódulos em `packages/engine/spawning/internal/`
- `packages/engine/spawning/tests/`

### PROIBIDO tocar

- `packages/engine/engine.ts`, `packages/engine/combat/**`, `packages/engine/inventory/**`, `packages/engine/singleplayer/**`, `packages/engine/missions/**`, `packages/engine/enemies/**`, `packages/engine/navigation/**`
- `packages/engine/scenarios/catalog.ts`, `packages/engine/scenarios/defaults.ts`, `packages/engine/scenarios/tiles.ts` (catálogos estáticos fora do escopo)
- Qualquer arquivo em `apps/web/**`, `apps/server/**` ou `package.json` raiz.

## 4. Requisitos Detalhados de Refatoração

### 4.1 `packages/engine/scenarios/factory.ts` (588 LOC → orquestrador enxuto + helpers)

- Extrair para `packages/engine/scenarios/internal/`:
  1. `participants.ts`: `createExtraSurvivorDefinition`, `resolveParticipants`.
  2. `vaultsAndDoors.ts`: `resolveColoredDoorId`, `attachVaultsAndColoredDoors`.
  3. `deckBuilder.ts`: `buildCompleteDeckEntries`.
- Manter `createPlayableMatch` em `factory.ts` como orquestrador limpo (<= 150 LOC se possível, delegando etapas de inicialização de mapa/entidades).

### 4.2 `packages/engine/characters/internal/specialSkills.ts` (575 LOC · 66 branches)

- Separar cada domínio de habilidade ativa em submódulo dedicado sob `packages/engine/characters/internal/skills/`:
  1. `movementSkills.ts`: `BLOODLUST_FREE_ACTION_MAP`, `resolveMovementSpecialSkill`.
  2. `crowdControlSkills.ts`: `resolveCrowdControlSpecialSkill`.
  3. `supportSkills.ts`: `resolveSupportSpecialSkill`.
  4. `doorSkills.ts`: `resolveDoorSpecialSkill`.
- Manter `specialSkills.ts` como dispatcher fino expondo `resolveSpecialSkillAction` (e re-exportando símbolos usados por testes internos).

### 4.3 `packages/engine/characters/internal/combatModifiers.ts` (404 LOC · 71 branches)

- Quebrar `applyCombatSkillToAccumulator` (164 LOC, alta densidade de branches) em resolvers coesos por categoria de modificador sob `packages/engine/characters/internal/modifiers/` (ex.: `accumulator.ts`, `offenseModifiers.ts`, `defenseAndHooks.ts`).
- Preservar `getSurvivorCombatModifiers`, `getSurvivorDefenseModifiers` e `resolveAfterAttackHook` via `combatModifiers.ts`.

### 4.4 `packages/engine/spawning/spawnStep.ts` (493 LOC)

- Extrair tipos/eventos (`SpawnStepState`, `SpawnStepOptions`, `SpawnStepEvent`, `SpawnStepResult`, `BuildingSpawn*`, etc.) para `packages/engine/spawning/internal/spawnTypes.ts`.
- Decompor `resolveSpawnSequence` (243 LOC) em helpers puros sob `packages/engine/spawning/internal/spawnSequence.ts` (compra de carta, tratamento de ativação extra, alocação de estoque por tipo preservando totais exatos de miniaturas).
- Manter `spawnStep.ts` re-exportando 100% dos tipos e funções (`resolveSpawnStep`, `resolveBuildingSpawn`).

### 4.5 Testes de Regressão

- Adicionar testes unitários cobrindo os novos submódulos de `scenarios/internal/`, `characters/internal/{skills,modifiers}/` e `spawning/internal/`, validando invariantes de contagem de cartas e reserva de miniaturas.

## 5. Verificação Obrigatória

Sempre prefixe comandos com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
npm run build -w @vigilia/engine
npm run check
node --test \
  packages/engine/scenarios/tests/bp05-catalog-setup.test.ts \
  packages/engine/scenarios/tests/scenarios.test.ts \
  packages/engine/characters/tests/characters.test.ts \
  packages/engine/characters/tests/integration-lifecycle.test.ts \
  packages/engine/characters/tests/internal-resolvers.test.ts \
  packages/engine/characters/tests/progression-and-trees.test.ts \
  packages/engine/characters/tests/regressions.test.ts \
  packages/engine/characters/tests/skills-glossary.test.ts \
  packages/engine/spawning/tests/black-plague-deck-and-spawn.test.ts \
  packages/engine/spawning/tests/bp03-integration.test.ts \
  packages/engine/spawning/tests/spawning.test.ts
```

Finalize commitando via `@Git` em Conventional Commits (ex.: `refactor(engine): decompose scenario factory, character skills/modifiers and spawnStep`), sem merge na `main` e sem push.
