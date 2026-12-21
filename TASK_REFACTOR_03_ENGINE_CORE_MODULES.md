# TASK_REFACTOR_03 — Decomposição dos Módulos Core do Motor (`inventory`, `missions`, `characters`, `enemies`)

## Contexto

Leia `AGENTS.md` e `docs/MASTER_PROMPT.md` antes de alterar qualquer código.
Use os MCPs disponíveis: `@Git` para todas as operações Git locais, `@codebase-memory-mcp` para mapear símbolos e dependências e `@desktop-commander` para shell/arquivos.

- **Branch / Worktree obrigatório**: crie e trabalhe em um `git worktree` dedicado na branch `feat/refactor-engine-core-modules`. Nunca dê `git checkout` na árvore principal nem faça merge automático na `main`.
- **Por que esta refatoração existe**: quatro arquivos puros e estáveis do motor (`0` churn recente, `1` importador de produção cada via barrel `index.ts`, limpos no `git status`) acumulam funções gigantes de 225 a 750 linhas:
  1. `packages/engine/inventory/inventory.ts` (1.549L, 108 branches, 33 funções)
  2. `packages/engine/missions/missions.ts` (1.129L, `applyMissionCommand` ~750L, 106 branches)
  3. `packages/engine/characters/resolvers.ts` (1.090L, `resolveSpecialSkillAction` ~454L, `getSurvivorCombatModifiers` ~237L, 127 branches)
  4. `packages/engine/enemies/phase.ts` (958L, `resolveZombiesPhase` ~606L, 73 branches)
- Todos têm cobertura de testes automatizados (12 arquivos de teste, ~62 casos somados), tornando esta refatoração de altíssimo ganho em modularidade/testabilidade e risco mínimo.

## Contrato Compartilhado (5 Frentes Paralelas de Refatoração Tier 1 & 2)

Todas as 5 frentes operam com propriedade estritamente disjunta de arquivos:

- **Frente 01 (`feat/refactor-grimoire-bundle`)**: `apps/web/src/visual/grimoire/**` e `apps/web/src/main.tsx`.
- **Frente 02 (`feat/refactor-engine-singleplayer`)**: `packages/engine/singleplayer/solo.ts`, `debugSimulation.ts` e novos submódulos internos em `packages/engine/singleplayer/solo/**` e `packages/engine/singleplayer/debug/**`.
- **Frente 03 (`feat/refactor-engine-core-modules`)**: `packages/engine/inventory/**`, `packages/engine/missions/**`, `packages/engine/characters/**` e `packages/engine/enemies/**`.
- **Frente 04 (`feat/refactor-web-overlays-studio`)**: `apps/web/src/visual/ui/EventOverlays.tsx`, `apps/web/src/visual/ui/eventOverlays/**`, `apps/web/src/visual/studio/DebugStudio.tsx` e subcomponentes/hooks internos em `apps/web/src/visual/studio/{components,hooks}/**`.
- **Frente 05 (`feat/refactor-web-hud-css`)**: `apps/web/src/visual/hud/ActionBar.tsx`, `apps/web/src/visual/hud/actionBar/**`, `apps/web/src/visual/ui/uiKit.module.css` (+ parciais em `apps/web/src/visual/ui/styles/**`) e `apps/web/src/visual/ui/screenKit/screenKit.module.css` (+ parciais em `apps/web/src/visual/ui/screenKit/styles/**`).

**Regra de estabilidade de contratos**:

- Preservar 100% dos exports públicos dos barrels `packages/engine/inventory/index.ts`, `packages/engine/missions/index.ts`, `packages/engine/characters/index.ts` e `packages/engine/enemies/index.ts`, bem como dos arquivos fachada (`inventory.ts`, `missions.ts`, `resolvers.ts`, `phase.ts`).
- Regra arquitetural inviolável: zero DOM, React, Three.js ou Socket.IO. Preservar invariantes de conservação exata de cartas e miniaturas.

## Propriedade Exclusiva de Arquivos

**Permitido editar/criar:**

- `packages/engine/inventory/**`
- `packages/engine/missions/**`
- `packages/engine/characters/**`
- `packages/engine/enemies/**`

**NÃO tocar em:**

- `packages/engine/singleplayer/**` (Frente 02)
- `packages/engine/engine.ts`
- `apps/**`
- `package.json`, `package-lock.json`

## Requisitos Detalhados

1. **`packages/engine/inventory/inventory.ts` (1.549L)**:
   - Quebrar em submódulos internos coesos dentro de `packages/engine/inventory/internal/` (ex.: `slots.ts` para criação/capacidade/mãos/corpo, `search.ts` para busca/loot, `equip.ts` para equipar/desequipar/descartar, `trade.ts` para troca e reorganização `tradeAndReorganize`, `conservation.ts` para auditoria de conservação de cartas).
   - Manter `inventory.ts` como fachada re-exportando todas as funções públicas com assinatura inalterada.

2. **`packages/engine/missions/missions.ts` (1.129L)**:
   - Decompor `applyMissionCommand` (~750L) em handlers internos por tipo de comando/objetivo em `packages/engine/missions/internal/` (ex.: objetivos/fichas, faróis/beacons, escolta/carroça, saída e avaliação de vitória/derrota).
   - Preservar `createMissionState`, `evaluateMissionOutcome`, `applyMissionCommand` e `resetMissionState` com comportamento idêntico.

3. **`packages/engine/characters/resolvers.ts` (1.090L)**:
   - Separar em `packages/engine/characters/internal/`:
     - `combatModifiers.ts` (`getSurvivorCombatModifiers` e agregadores de bônus de dados/acerto/dano/alcance)
     - `freeActions.ts` (`getSurvivorFreeActions`, `canUseTypedFreeAction`, `consumeTypedFreeAction`)
     - `specialSkills.ts` (`resolveSpecialSkillAction` dividido por grupo de habilidade)
   - Manter `resolvers.ts` como fachada com todos os 9 exports preservados.

4. **`packages/engine/enemies/phase.ts` (958L)**:
   - Separar `resolveZombiesPhase` (~606L) em etapas claras dentro de `packages/engine/enemies/internal/`:
     - `pathfinding.ts` (`findAllShortestNextSteps`, `selectTiedNextStepsForZombie`, ruído/visão)
     - `activation.ts` (ataques de zumbis, prioridade, divisão/splits, ativações extras)
     - `movement.ts` (deslocamento e resolução de empates)
   - Manter `phase.ts` expondo `resolveZombiesPhase` com assinatura e determinismo idênticos.

5. **Testes de regressão**:
   - Garantir que todas as suítes existentes dos 4 pacotes passem sem regressão.
   - Adicionar testes unitários focados nos novos submódulos internos onde a lógica estava antes acoplada dentro das funções gigantes (ex.: `inventory/tests/internal-refactor.test.ts`, `enemies/tests/phase-submodules.test.ts`).

## Verificação Obrigatória

Sempre prefixar comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

1. Rodar todas as suítes dos 4 pacotes + testes de integração do motor:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   node --test packages/engine/inventory/tests/*.test.ts packages/engine/missions/tests/*.test.ts packages/engine/characters/tests/*.test.ts packages/engine/enemies/tests/*.test.ts packages/engine/singleplayer/tests/*.test.ts
   ```
2. Build completo:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npm run build
   ```
3. Commitar via `@Git` em Conventional Commits (ex.: `refactor(engine): modularize inventory, missions, characters and enemies phase`) na branch `feat/refactor-engine-core-modules`, sem merge na `main`.
