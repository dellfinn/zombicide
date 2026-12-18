# Motor de Navegação (`packages/engine/navigation`)

Módulo independente e puro em TypeScript para grafo de zonas, movimentação de entidades, portas/paredes, pathfinding (BFS/Dijkstra), linha de visão e validação determinística de comandos. Funciona inteiramente em memória, sem dependências de DOM, React, Three.js, Socket.IO, rede ou banco de dados.

## Arquivos principais

| Arquivo | Responsabilidade |
|---|---|
| `index.ts` | Exportação pública única (contratos, erros e funções). |
| `types.ts` | Contratos do domínio (`Zone`, `Connection`, `Door`, `NavigationGraph`, `MovingEntity`, `NavigationState`, comandos, resultados, políticas e eventos). |
| `errors.ts` | Códigos de erro estáveis (`NAVIGATION_ERROR_CODES`) e `NavigationError`. |
| `graph.ts` | `createGraph`, `validateGraph`, `getZone`, `getZonesByTile`, `getDoor`, `serializeGraph`, `deserializeGraph`. |
| `connections.ts` | `getNeighbors`, `getAccessibleZones`, `getConnection`, `getConnectionsForZone`, `invertDirection`. |
| `validation.ts` | `validateCommandContext` (revisão, comando duplicado, turno ativo, entidade e controlador). |
| `movement.ts` | `createNavigationState`, `getMovementCost`, `canMove`, `moveEntity`. |
| `doors.ts` | `getDoorConnections`, `canOpenDoor`, `openDoor`. |
| `pathfinding.ts` | `findShortestPath` (BFS para custos uniformes, Dijkstra para pesos variados) e `getDistance`. |
| `visibility.ts` | `hasLineOfSight` e `evaluateLineOfSight` (visibilidade desacoplada de passagem). |
| `fixtures/` | Mapas sintéticos em memória (`simple-map.ts`, `blocked-map.ts`, `complex-map.ts`). |
| `tests/` | Suíte de testes unitários cobrindo todos os incrementos. |

## Contratos públicos

- **Grafo**: `createGraph(input)`, `validateGraph(input)`, `getZone(graph, id)`, `getZonesByTile(graph, tileId)`, `getDoor(graph, id)`, `serializeGraph(graph)`, `deserializeGraph(json)`.
- **Conexões**: `getNeighbors(graph, zoneId)`, `getAccessibleZones(graph, zoneId, options?)`, `getConnection(graph, from, to)`, `getConnectionsForZone(graph, zoneId)`.
- **Movimentação**: `createNavigationState(input)`, `getMovementCost(state, entity, conn, policy?)`, `canMove(state, cmd, options?)`, `moveEntity(state, cmd, options?)`.
- **Portas**: `canOpenDoor(state, cmd, options?)`, `openDoor(state, cmd, options?)`.
- **Pathfinding**: `findShortestPath(graph, from, to, options?)`, `getDistance(graph, from, to, options?)`.
- **Visibilidade**: `hasLineOfSight(graph, from, to, options?)`, `evaluateLineOfSight(graph, from, to, options?)`.

## Invariantes

1. **Imutabilidade**: nenhuma função muta `NavigationGraph` ou `NavigationState`; comandos rejeitados retornam o estado anterior intacto e `costApplied: 0`.
2. **Revisão monotônica**: somente comandos aceitos incrementam `revision` em `+1`; comandos com `expectedRevision !== state.revision` falham com `STALE_REVISION`.
3. **Determinismo**: zonas, conexões, vizinhos e empates de pathfinding são ordenados lexicograficamente por ID (`a < b`).
4. **Peça != Zona**: múltiplas `Zone` podem compartilhar o mesmo `tileId`.
5. **Passagem != Visibilidade**: `connection.passage` e `connection.visibility` são independentes (ex.: grade bloqueia passagem mas permite visão; escada pode permitir passagem sem visão).
6. **Consistência de portas**: `openDoor` atualiza o estado da `Door` e todas as `Connection` vinculadas em ambos os sentidos, emitindo `DOOR_OPENED` e `CONNECTION_CHANGED`.
7. **Serializável em JSON**: todo o estado usa apenas objetos simples e arrays (`JSON.stringify` / `JSON.parse`).

## Exemplo rápido

```ts
import { createGraph, createNavigationState, moveEntity, openDoor } from './index.ts'
import { createSimpleMapInput } from './fixtures/simple-map.ts'

const graph = createGraph(createSimpleMapInput())
const s0 = createNavigationState({
  graph,
  activePlayerId: 'p1',
  revision: 0,
  entities: [{ id: 'hero', zoneId: 'A', actionsRemaining: 3, controllerId: 'p1' }],
})

// Entrada: mover A -> B
const r1 = moveEntity(s0, { entityId: 'hero', targetZoneId: 'B', playerId: 'p1', expectedRevision: 0 })
// Saída: { ok: true, costApplied: 1, state: { revision: 1, entities: { hero: { zoneId: 'B', actionsRemaining: 2 } } }, events: [{ type: 'ENTITY_MOVED', ... }] }

// Entrada: abrir portão B-C
const r2 = openDoor(r1.state, { entityId: 'hero', doorId: 'door-bc', playerId: 'p1', expectedRevision: 1 })
// Saída: { ok: true, costApplied: 1, events: [{ type: 'DOOR_OPENED', ... }, { type: 'CONNECTION_CHANGED', ... }] }
```

## Dependências

Nenhuma dependência externa de runtime. Usa apenas APIs padrão do TypeScript/ES2022 (`structuredClone`, `JSON`) e `node:test` + `node:assert/strict` nos testes.

## Como executar os testes

Com npm workspaces (Node + tsx):

```sh
npm test -w packages/engine
npm run build -w packages/engine
```

Com Deno (ambiente local sem `node_modules`):

```sh
deno test --no-config packages/engine/navigation/tests/
deno check --no-config packages/engine/navigation/index.ts
```

## Limitações atuais

- Não implementa cartas, equipamentos, habilidades ou combate (regras adicionais entram via `MovementCostPolicy` e `DoorOpenPolicy`).
- Não implementa IA completa de inimigos (fornece apenas a base determinística de `findShortestPath` / `getDistance`).
- Não gerencia ciclo de turno completo ou baralho (responsabilidade do motor principal `engine.ts`).

## Pontos de integração futura

- **Motor principal (`packages/engine/engine.ts`)**: delegar comandos `move` e `open_door` para `moveEntity` e `openDoor`, mantendo `game.revision` como fonte oficial de revisão e repassando `NavigationEvent[]` para o servidor/frontend.
- **IA da horda (C09)**: consumir `findShortestPath` com desempate determinístico pelo menor ID de zona.
- **Equipamentos/Habilidades (C07/C08)**: injetar `MovementCostPolicy`, `DoorOpenPolicy` e `LineOfSightOptions` sem alterar o núcleo de navegação.
- **Frontend (`apps/web`)**: consumir `getAccessibleZones`, `evaluateLineOfSight` e os eventos `ENTITY_MOVED` / `DOOR_OPENED` / `CONNECTION_CHANGED`.
