# TASK_REFACTOR_02 — Decomposição de `packages/engine/singleplayer/solo.ts` e `debugSimulation.ts`

## Contexto

Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `packages/engine/README.md` (se existir) antes de alterar qualquer código.
Use os MCPs disponíveis: `@Git` para todas as operações Git locais, `@codebase-memory-mcp` para rastrear chamadas/símbolos e `@desktop-commander` para shell/arquivos.

- **Branch / Worktree obrigatório**: crie e trabalhe em um `git worktree` dedicado na branch `feat/refactor-engine-singleplayer`. Nunca dê `git checkout` na árvore principal nem faça merge automático na `main`.
- **Por que esta refatoração existe**: `packages/engine/singleplayer/solo.ts` tem **5.090 linhas** (174 KB), com a função `dispatchSoloCommand` concentrando **~3.286 linhas, 350 branches e 21 `case`s** em um único bloco monolítico. Ao lado dele, `debugSimulation.ts` tem **2.027 linhas** (67 KB) com funções de 186–278 linhas e lógica duplicada. Ambos são código 100% puro (sem DOM, React, Three.js ou Socket.IO) e contam com uma rede forte de 6 arquivos de teste (~55 casos).
- **Alterações locais não relacionadas**: **NÃO** toque em `packages/engine/singleplayer/index.ts`, `packages/engine/singleplayer/tacticalClickPlan.ts` nem `packages/engine/singleplayer/tests/objectives.test.ts` (arquivos com alterações locais pendentes fora do escopo).

## Contrato Compartilhado (5 Frentes Paralelas de Refatoração Tier 1 & 2)

Todas as 5 frentes operam com propriedade estritamente disjunta de arquivos:

- **Frente 01 (`feat/refactor-grimoire-bundle`)**: `apps/web/src/visual/grimoire/**` e `apps/web/src/main.tsx`.
- **Frente 02 (`feat/refactor-engine-singleplayer`)**: `packages/engine/singleplayer/solo.ts`, `debugSimulation.ts` e novos submódulos internos em `packages/engine/singleplayer/solo/**` e `packages/engine/singleplayer/debug/**`.
- **Frente 03 (`feat/refactor-engine-core-modules`)**: `packages/engine/inventory/**`, `packages/engine/missions/**`, `packages/engine/characters/**` e `packages/engine/enemies/**`.
- **Frente 04 (`feat/refactor-web-overlays-studio`)**: `apps/web/src/visual/ui/EventOverlays.tsx`, `apps/web/src/visual/ui/eventOverlays/**`, `apps/web/src/visual/studio/DebugStudio.tsx` e subcomponentes/hooks internos em `apps/web/src/visual/studio/{components,hooks}/**`.
- **Frente 05 (`feat/refactor-web-hud-css`)**: `apps/web/src/visual/hud/ActionBar.tsx`, `apps/web/src/visual/hud/actionBar/**`, `apps/web/src/visual/ui/uiKit.module.css` (+ parciais em `apps/web/src/visual/ui/styles/**`) e `apps/web/src/visual/ui/screenKit/screenKit.module.css` (+ parciais em `apps/web/src/visual/ui/screenKit/styles/**`).

**Regra de estabilidade de contratos**:

- Todos os exports públicos atuais de `packages/engine/singleplayer/solo.ts` e `packages/engine/singleplayer/debugSimulation.ts` devem permanecer idênticos em nome, tipo e semântica, funcionando como fachadas estáveis para `packages/engine/singleplayer/index.ts` e consumidores externos.
- Regra arquitetural inviolável: zero imports de DOM, React, Three.js ou Socket.IO em `packages/engine/**`. Preserve invariantes de conservação de cartas/miniaturas, determinismo de seed e revisão monotônica.

## Propriedade Exclusiva de Arquivos

**Permitido editar/criar:**

- `packages/engine/singleplayer/solo.ts`
- `packages/engine/singleplayer/debugSimulation.ts`
- `packages/engine/singleplayer/solo/**` (novos submódulos internos)
- `packages/engine/singleplayer/debug/**` (novos submódulos internos)
- `packages/engine/singleplayer/tests/solo-refactor.test.ts` (novos testes unitários focados nos submódulos extraídos)

**NÃO tocar em:**

- `packages/engine/singleplayer/index.ts`
- `packages/engine/singleplayer/tacticalClickPlan.ts`
- `packages/engine/singleplayer/tests/objectives.test.ts`
- `packages/engine/inventory/**`, `packages/engine/missions/**`, `packages/engine/characters/**`, `packages/engine/enemies/**` (Frente 03)
- `apps/**`
- `package.json`, `package-lock.json`

## Requisitos Detalhados

1. **Decompor `packages/engine/singleplayer/solo.ts` (5.090L)**:
   - Extrair helpers puros de domínio para `packages/engine/singleplayer/solo/`:
     - `solo/weapons.ts`: `resolveItemDef`, `toWeaponProfile`, `getEquippedWeaponProfiles`, `getBestDoorOpener`, `computeAttackModifiers`, `computeDamageReduction`, `resolveArmorSave`.
     - `solo/queries.ts`: `highestDangerLevel`, `getActiveParticipant`, `hasFreeMoveAvailable`, `getMovementCostForZone`, `getAdjacentClosedDoors`, `canSurvivorSearch`, `getValidAttackTargetIds`, `getActivatableSkills`, `collectBuildingComponent`.
     - `solo/stateSync.ts`: `syncNavigationEntities`, `syncMissionSurvivors`, `addNoise`, `spawnEnemyWave`, `applyHordeDecisions`.
     - `solo/handlers/`: separar os blocos de `dispatchSoloCommand` por domínio de ação:
       - `movementHandlers.ts` (movimento, portas, sprint, charge, jump, shove)
       - `combatHandlers.ts` (melee, ranged, magic, combat, bloodlust, armor/dano)
       - `inventoryHandlers.ts` (search, equip, unequip, trade, discard, reorganize)
       - `skillHandlers.ts` (enchantment, taunt, loud, medic, born_leader, lock_it_down e skills ativáveis)
       - `turnAndZombieHandlers.ts` (passar turno, fase dos zumbis, spawn, encerramento de rodada)
   - Manter `solo.ts` enxuto (idealmente < 400 linhas) como fachada que expõe `createSoloMatch`, `dispatchSoloCommand`, `serializeSoloMatch`, `deserializeSoloMatch` e re-exporta os tipos e helpers públicos já esperados.
   - Garantir que todas as referências internas preservem a extensão `.ts` nos imports relativos compatível com Node 26 `--test` e TypeScript do projeto.

2. **Modularizar `packages/engine/singleplayer/debugSimulation.ts` (2.027L)**:
   - Dividir em submódulos internos em `packages/engine/singleplayer/debug/` (ex.: `debug/zombieActivation.ts`, `debug/spawnStep.ts`, `debug/roundRunner.ts`, `debug/fixtures.ts`), reaproveitando helpers de `solo/` quando idênticos em vez de duplicar lógica.
   - Manter `debugSimulation.ts` como fachada com todos os 28 exports preservados.

3. **Testes de regressão**:
   - Todos os 6 arquivos existentes em `packages/engine/singleplayer/tests/*.test.ts` devem passar 100% sem modificação de contratos.
   - Criar `packages/engine/singleplayer/tests/solo-refactor.test.ts` testando diretamente os submódulos extraídos (cálculo de movimento, portas, combate, skills especiais, conservação de inventário e fase de zumbis).

## Verificação Obrigatória

Sempre prefixar comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

1. Rodar todos os testes do singleplayer:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   node --test packages/engine/singleplayer/tests/*.test.ts
   ```
2. Rodar testes do motor em geral para garantir zero impacto colateral:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   node --test packages/engine/engine.test.ts packages/engine/combat/tests/*.test.ts
   ```
3. Build completo:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npm run build
   ```
4. Commitar via `@Git` em Conventional Commits (ex.: `refactor(engine): decompose solo.ts and debugSimulation.ts into domain modules`) na branch `feat/refactor-engine-singleplayer`, sem merge na `main`.
