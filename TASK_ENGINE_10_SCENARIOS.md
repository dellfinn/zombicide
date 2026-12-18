# TASK_ENGINE_10_SCENARIOS — Agente 10: Catálogo de Cenários Jogáveis e Fábrica de Partida

- **Branch dedicada**: `feat/engine-scenarios`
- **Worktree exclusivo**: `/Volumes/SSD/Projects/zombicide/.worktrees/engine-scenarios`
- **Diretório exclusivo**: `packages/engine/scenarios/`
- **Cartões relacionados**: `C01`, `C04`, `C11`, `C13` (`docs/casos.md`)

## 1. Contexto e Regras Obrigatórias

Leia antes de codar:
- `AGENTS.md`
- `docs/MASTER_PROMPT.md`
- `packages/engine/README.md`
- `packages/engine/board/index.ts` e `packages/engine/board/types.ts`
- `packages/engine/navigation/index.ts`
- `packages/engine/missions/index.ts` e `packages/engine/missions/scenarios.ts`
- `packages/engine/characters/index.ts`, `packages/engine/inventory/index.ts`, `packages/engine/spawning/index.ts`

### MCPs e Ambiente Local
- **Git (`@Git`)**: use sempre o MCP `@Git` com `repo_path="/Volumes/SSD/Projects/zombicide/.worktrees/engine-scenarios"`. Faça commits pequenos em Conventional Commits nessa branch. Não faça `force push` nem merge na `main`.
- **Node/npm**: prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Testes**: use `node --test packages/engine/scenarios/tests/*.test.ts` (Node 26) e `deno test --no-config packages/engine/scenarios/tests/scenarios.test.ts` + `npm run build -w @vigilia/engine`.

## 2. Propriedade Exclusiva de Arquivos

- **Permitido criar/editar**: exclusivamente arquivos dentro de `packages/engine/scenarios/` (`index.ts`, `types.ts`, `README.md`, definições de tiles e cenários, `factory.ts`, `tests/scenarios.test.ts`).
- **Proibido editar**: `packages/engine/engine.ts`, `packages/engine/package.json`, `packages/engine/README.md`, demais pastas em `packages/engine/{navigation,board,view,turns,inventory,combat,enemies,spawning,characters,missions,persistence,benchmark}/`, `apps/web/`, `apps/server/`, arquivos da raiz.

## 3. Requisitos Detalhados

Construir o catálogo puro e determinístico de cenários jogáveis prontos para ligar `packages/engine` ao servidor (`TASK_SERVER_09`) e ao tabuleiro 3D (`TASK_VISUAL_01..08`):

- **Exports obrigatórios em `index.ts`**:
  - `SCENARIO_CATALOG` (cenários `0` a `4`, incluindo os 3 cenários oficiais do protótipo ligados a `missions/scenarios.ts`: Cenário 1 Farol + Saída `C11`, Cenário 2 Escolta da Carroça `C13`, Cenário 3 Manter Dois Faróis `C13`, mais Cenário 0 tutorial enxuto e Cenário 4 completo com 6 peças `1R, 2R, 3R, 5R, 6R, 8R` conforme tabela de `apps/web/README.md`).
  - `getScenarioSpec(scenarioId)` e `listScenarioSummaries()`.
  - `createPlayableMatch(input: CreatePlayableMatchInput): PlayableMatchState` — função 100% pura e determinística (com PRNG injetável/seed) que:
    1. Monta o tabuleiro modular usando `assembleBoardGraph` de `packages/engine/board/` (garantindo `mismatches.length === 0` e grafo válido via `validateGraph`).
    2. Instancia o estado de missão correspondente (`createMissionState`), sobreviventes iniciais (separando `playerId` de `characterId`), posições iniciais válidas no grafo, portas, faróis, zonas de spawn, reservas de miniaturas por tipo e baralhos embaralhados uma única vez (sem duplicar exemplares).
    3. Retorna um snapshot serializável pronto para o servidor (`apps/server/src/`) e para projeção via `packages/engine/view/` (`projectBoardView` e `projectCharacterSheet`).
- **Invariantes obrigatórias**:
  - Domínio 100% puro (sem DOM, React, Three.js, Socket.IO, acesso a arquivos ou `Math.random()`).
  - Todo cenário do catálogo passa por `validateGraph`, `mismatches.length === 0` e `validateMissionDefinition`.
  - Mesmo `seed` + mesmos inputs produzem exatamente o mesmo `PlayableMatchState`.
  - Soma de cartas (pilha + mãos + equipados + descarte) e de miniaturas (campo + reserva) é constante e verificada.
- **Sem `any`**, sem estado global mutável.

## 4. Critérios de Aceite e Verificação

1. Criar testes em `packages/engine/scenarios/tests/scenarios.test.ts` cobrindo:
   - Todos os cenários `0` a `4` montam sem `mismatches`, passam em `validateGraph` e `validateMissionDefinition`.
   - Determinismo completo de `createPlayableMatch` com a mesma `seed`.
   - Conservação exata dos totais de cartas e reservas de inimigos por tipo.
   - Compatibilidade direta das saídas com `projectBoardView` / `projectCharacterSheet` (de `packages/engine/view/`).
2. Documentar tudo em `packages/engine/scenarios/README.md`.
3. Executar e reportar saída real:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   cd /Volumes/SSD/Projects/zombicide/.worktrees/engine-scenarios
   node --test packages/engine/scenarios/tests/*.test.ts
   deno test --no-config packages/engine/scenarios/tests/scenarios.test.ts
   npm run build -w @vigilia/engine
   ```
4. Commitar na branch `feat/engine-scenarios` usando o MCP `@Git` e deixar a árvore limpa.
