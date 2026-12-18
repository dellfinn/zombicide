# Motor de regras (`@vigilia/engine`)

Motor puro em TypeScript (sem DOM, React, Three.js, Socket.IO ou banco de dados), determinístico e com estado serializável em JSON.

## Como testar e verificar tipos

```sh
npm test -w packages/engine
npm run build -w packages/engine
```

Com Deno:

```sh
deno test --no-config packages/engine/engine.test.ts packages/engine/navigation/tests/ packages/engine/inventory/tests/ packages/engine/combat/tests/ packages/engine/enemies/tests/ packages/engine/spawning/tests/
```

## Módulos implementados

| Módulo | Cartão | Responsabilidade |
|---|---|---|
| `engine.ts` | Entrega A (`C05/C06`) | Estado principal da partida (`createGame`, `join`, `leave`, `act`, `snapshot`), controle de turno, fase, revisão monotônica, idempotência (`commandId`) e integração direta com `navigation/`. |
| [`navigation/`](navigation/README.md) | `C06` | Grafo de zonas, conexões, movimentação, portões/paredes, pathfinding (BFS/Dijkstra) e linha de visão. |
| [`equipment/`](equipment/README.md) | `C07` | Definições estáticas (`ItemDefinition`), exemplares únicos (`ItemInstance`) e baralho imutável com pilha de descarte. |
| [`inventory/`](inventory/README.md) | `C07` | Busca, equipamento (mãos/armadura), desequipamento, descarte, trocas atômicas e checagem de conservação de exemplares. |
| [`random/`](random/README.md) | `C08` | Aleatoriedade injetável (`RandomSource`), PRNG determinístico (`createSeededRandom`) e rolagem de dados (`rollDice`). |
| [`combat/`](combat/README.md) | `C08` | Resolução de ataques consumindo `navigation/` (alcance/visão) e `random/`, sem consumir sorteio em alvos inválidos e devolvendo inimigos derrotados uma única vez à reserva. |
| [`enemies/`](enemies/README.md) | `C09` | Ativação determinística da horda consumindo `navigation/findShortestPath`, com desempate pelo menor `ZoneId`. |
| [`spawning/`](spawning/README.md) | `C10` | Controle de estoque finito por tipo de inimigo, políticas de esgotamento e conservação de miniaturas. |

## Contrato principal (`engine.ts`)

- `createGame(random?, options?)`: cria partida com baralho embaralhado (24 cartas), reserva de 12 inimigos, grafo (`options.graph` ou grade 3×3 padrão `z0`–`z8`), `startZoneId` e `actionsPerTurn` (padrão `3`).
- `join(game, id)`: adiciona até 4 participantes, distribui 2 cartas e registra a entidade em `game.navigation.entities[id]`.
- `leave(game, id)`: devolve a mão ao fim do baralho, remove a entidade de `navigation` e passa a vez restaurando ações se era o jogador ativo.
- `act(game, id, command)`: valida fase, jogador ativo, `revision` e idempotência por `commandId`. Aceita `draw`, `move`, `open_door` e `end`. Cada comando aceito incrementa `revision` uma única vez; qualquer recusa preserva o estado intacto.
- `snapshot(game)`: retorna cópia profunda serializável sem expor a ordem do `deck` (inclui `remaining`).
