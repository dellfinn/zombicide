# Motor de Navegação (`packages/engine/navigation`)

Módulo independente e puro em TypeScript para grafo de zonas, movimentação de entidades, portas/paredes, pathfinding (BFS/Dijkstra), linha de visão e validação determinística de comandos. Funciona inteiramente em memória, sem dependências de DOM, pixels, React, Three.js, Socket.IO, rede, acesso a arquivos ou aleatoriedade.

> **Controle de revisão:** este módulo não mantém um segundo contador de revisão. O motor principal (`packages/engine/engine.ts`) permanece como única fonte de verdade de `game.revision`, validando `command.revision === game.revision` antes de delegar comandos e incrementando `revision` apenas quando o resultado retornar `ok: true`.

## Arquivos principais

| Arquivo          | Responsabilidade                                                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`       | Exportação pública única (contratos, códigos de erro e funções).                                                                                      |
| `types.ts`       | Contratos do domínio (`Zone`, `Connection`, `Door`, `NavigationGraph`, `MovingEntity`, `NavigationState`, comandos, resultados, políticas e eventos). |
| `errors.ts`      | Códigos de erro estáveis (`NAVIGATION_ERROR_CODES`) e `NavigationError`.                                                                              |
| `graph.ts`       | `createGraph`, `validateGraph`, `getZone`, `getZonesByTile`, `getDoor`, `serializeGraph`, `deserializeGraph`.                                         |
| `connections.ts` | `getNeighbors`, `getAccessibleZones`, `getConnection`, `getConnectionsForZone`, `invertDirection`.                                                    |
| `validation.ts`  | `validateCommandContext` (comando duplicado, turno ativo, entidade e controlador).                                                                    |
| `movement.ts`    | `createNavigationState`, `getMovementCost`, `canMove`, `moveEntity`, `traceMultiZoneMove` (parada imediata ao entrar em zona com zumbi).              |
| `doors.ts`       | `getDoorConnections`, `canOpenDoor`, `openDoor`.                                                                                                      |
| `pathfinding.ts` | `findShortestPath` (BFS para custos uniformes, Dijkstra para pesos variados) e `getDistance`.                                                         |
| `visibility.ts`  | `hasLineOfSight` e `evaluateLineOfSight` (LoS ortogonal por padrão, limite 1 zona em prédios e bloqueio total em Vaults).                             |
| `fixtures/`      | Mapas sintéticos em memória (`simple-map.ts`, `blocked-map.ts`, `complex-map.ts`).                                                                    |
| `tests/`         | Suíte unitária, de regressão (Black Plague) e teste de aceite executável do PR 1 (`acceptance-c06.test.ts`).                                          |

## Contratos públicos

- **Grafo**: `createGraph(input)`, `validateGraph(input)`, `getZone(graph, id)`, `getZonesByTile(graph, tileId)`, `getDoor(graph, id)`, `serializeGraph(graph)`, `deserializeGraph(json)`.
- **Conexões**: `getNeighbors(graph, zoneId)`, `getAccessibleZones(graph, zoneId, options?)`, `getConnection(graph, from, to)`, `getConnectionsForZone(graph, zoneId)`.
- **Movimentação**: `createNavigationState(input)`, `getMovementCost(state, entity, conn, policy?)`, `canMove(state, cmd, options?)`, `moveEntity(state, cmd, options?)`, `traceMultiZoneMove(board, fromZoneId, pathZoneIds, occupiedByZombieZoneIds)`.
- **Portas**: `canOpenDoor(state, cmd, options?)`, `openDoor(state, cmd, options?)`.
- **Pathfinding**: `findShortestPath(graph, from, to, options?)`, `getDistance(graph, from, to, options?)`.
- **Visibilidade**: `hasLineOfSight(graph, from, to, options?)` (default `requireStraightDirection: true`, limite de 1 zona em prédios e bloqueio total em Vaults), `evaluateLineOfSight(graph, from, to, options?)`, `isBuildingZone(zone)`, `isVaultZone(zone)`.

### Códigos de erro estáveis (`NAVIGATION_ERROR_CODES`)

`INVALID_ZONE`, `INVALID_ENTITY`, `INVALID_PLAYER`, `INVALID_DOOR`, `INVALID_CONNECTION`, `DUPLICATE_ID`, `NOT_ADJACENT`, `PATH_BLOCKED`, `DOOR_CLOSED`, `DOOR_ALREADY_OPEN`, `DOOR_LOCKED`, `INSUFFICIENT_ACTIONS`, `DUPLICATE_COMMAND`, `UNREACHABLE_DESTINATION`, `SAME_ZONE`, `INCONSISTENT_GRAPH`.

## Invariantes

1. **Imutabilidade**: nenhuma função muta `NavigationGraph`, `NavigationState` ou a entrada original; comandos rejeitados retornam o estado anterior intacto e `costApplied: 0`.
2. **Revisão única**: não existe contador de revisão interno; cabe ao motor principal incrementar `game.revision` somente após `result.ok === true`.
3. **Determinismo**: zonas, conexões, vizinhos e empates de pathfinding são ordenados lexicograficamente por ID (`a < b`).
4. **Peça != Zona**: múltiplas `Zone` podem compartilhar o mesmo `tileId`.
5. **Passagem != Visibilidade**: `connection.passage` e `connection.visibility` são independentes (ex.: grade bloqueia passagem mas permite visão; escada pode permitir passagem sem visão).
6. **Fonte única por ligação bidirecional**: uma conexão com `bidirectional: true` é consultada igualmente em `(A, B)` e `(B, A)`; `openDoor` atualiza `Door` e todas as `Connection` vinculadas nos dois sentidos, emitindo `DOOR_OPENED` e `CONNECTION_CHANGED`.
7. **Serializável em JSON**: todo o estado usa apenas objetos simples e arrays (`serializeGraph` / `deserializeGraph`).

## Exemplo rápido (antes e depois)

```ts
import { createGraph, createNavigationState, moveEntity, openDoor } from "./index.ts";
import { createSimpleMapInput } from "./fixtures/simple-map.ts";

const graph = createGraph(createSimpleMapInput());
const s0 = createNavigationState({
  graph,
  activePlayerId: "p1",
  entities: [{ id: "hero", zoneId: "A", actionsRemaining: 3, controllerId: "p1" }],
});

// Antes: hero em A, actionsRemaining = 3, door-bc = closed
const r1 = moveEntity(s0, { entityId: "hero", targetZoneId: "B", playerId: "p1" });
// Depois: ok = true, costApplied = 1, hero em B, actionsRemaining = 2
// Evento: { type: 'ENTITY_MOVED', entityId: 'hero', playerId: 'p1', fromZoneId: 'A', toZoneId: 'B', cost: 1 }

// Tentativa bloqueada (portão fechado B-C)
const rBlocked = moveEntity(r1.state, { entityId: "hero", targetZoneId: "C", playerId: "p1" });
// Resultado: ok = false, errorCode = 'DOOR_CLOSED', costApplied = 0, estado inalterado

// Abrir portão B-C
const r2 = openDoor(r1.state, { entityId: "hero", doorId: "door-bc", playerId: "p1" });
// Depois: ok = true, costApplied = 1, actionsRemaining = 1, door-bc = open, conn-bc.passage = 'open', conn-bc.visibility = 'clear'
// Eventos: DOOR_OPENED + CONNECTION_CHANGED
```

## Proposta de contrato para integração (Entrega A · C05/C06)

Para ligar `packages/engine/navigation/` ao motor principal (`packages/engine/engine.ts`) no próximo PR sem duplicar lógica:

1. **Estado no motor principal**: `Game` passa a armazenar `navigation: NavigationState` (ou compor `graph` + `entities` + `processedCommandIds`), mantendo `game.revision` e `game.active` no `engine.ts`.
2. **Comandos em `act(game, playerId, command)`**:
   - Validar primeiro `playerId === game.active` e `command.revision === game.revision`.
   - `{ type: 'move', entityId, targetZoneId, commandId?, revision }` delega para `moveEntity(game.navigation, { commandId, entityId, targetZoneId, playerId })`.
   - `{ type: 'open_door', entityId, doorId, commandId?, revision }` delega para `openDoor(game.navigation, { commandId, entityId, doorId, playerId })`.
3. **Commit atômico**:
   - Se `result.ok === false`: preservar `game` intacto (sem incrementar `game.revision`, sem consumir saldo e sem acionar RNG) e retornar/propagar `result.errorCode` e `result.events`.
   - Se `result.ok === true`: aplicar `game.navigation = result.state`, incrementar `game.revision++` uma única vez e expor os eventos de domínio confirmados.
4. **Serialização**: `snapshot(game)` inclui `navigation` serializável sem expor o baralho oculto (`deck`).

## Rastreabilidade de regras (manual de referência)

| ID      | Página | Fonte disponível                                     | Decisão do projeto                                                            | Pré-condição                                                      | Comando                                  | Efeito                                                                                                                   | Exceção                                                                                                                                                                    | Teste                                                              | Responsável | Status  |
| ------- | ------ | ---------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------- | ------- |
| C06-Z01 | 9–11   | `docs/MASTER_PROMPT.md` + `docs/colaboracao-c06.md`  | Zonas por ID estável, múltiplas zonas por `tileId`, grafo serializável        | IDs únicos e referências válidas                                  | `createGraph` / `validateGraph`          | Cria grafo determinístico e serializável                                                                                 | `DUPLICATE_ID`, `INVALID_ZONE`, `INVALID_DOOR`, `INCONSISTENT_GRAPH`                                                                                                       | `graph.test.ts`, `acceptance-c06.test.ts`                          | Kaique      | testado |
| C06-M01 | 9–11   | `docs/MASTER_PROMPT.md` + `docs/colaboracao-c06.md`  | Movimento adjacente com custo configurável e imutabilidade                    | Turno ativo, controlador válido, conexão aberta, saldo suficiente | `moveEntity`                             | Atualiza `zoneId`, deduz custo exato, emite `ENTITY_MOVED`                                                               | `INVALID_ENTITY`, `INVALID_PLAYER`, `INVALID_ZONE`, `SAME_ZONE`, `NOT_ADJACENT`, `PATH_BLOCKED`, `DOOR_CLOSED`, `DOOR_LOCKED`, `INSUFFICIENT_ACTIONS`, `DUPLICATE_COMMAND` | `movement.test.ts`, `validation.test.ts`, `acceptance-c06.test.ts` | Kaique      | testado |
| C06-D01 | 18–22  | `docs/MASTER_PROMPT.md` + `docs/colaboracao-c06.md`  | Portão fechado bloqueia passagem e visão; abertura atualiza ambos os sentidos | Entidade adjacente à porta fechada, saldo suficiente              | `openDoor`                               | Abre `Door` e conexões vinculadas (`passage: 'open'`, `visibility: 'clear'`), emite `DOOR_OPENED` e `CONNECTION_CHANGED` | `INVALID_DOOR`, `NOT_ADJACENT`, `DOOR_ALREADY_OPEN`, `DOOR_LOCKED`, `INSUFFICIENT_ACTIONS`                                                                                 | `doors.test.ts`, `acceptance-c06.test.ts`                          | Kaique      | testado |
| C06-V01 | 9–11   | `docs/MASTER_PROMPT.md` + `docs/colaboracao-c06.md`  | Passagem e visibilidade independentes; parede bloqueia ambas                  | Zonas existentes no grafo                                         | `hasLineOfSight` / `evaluateLineOfSight` | Calcula linha de visão (com alcance máximo, linha reta e zonas bloqueadas opcionais)                                     | Retorna `visible: false` com motivo em `blockedBy`                                                                                                                         | `visibility.test.ts`, `acceptance-c06.test.ts`                     | Kaique      | testado |
| C06-P01 | 23–31  | `docs/MASTER_PROMPT.md` + `docs/casos.md` (base C09) | Pathfinding determinístico (BFS/Dijkstra) com desempate pelo menor ID         | Zonas existentes no grafo                                         | `findShortestPath` / `getDistance`       | Retorna menor caminho e custo respeitando ciclos, portas e bloqueios                                                     | Destino isolado/inexistente retorna `reachable: false` / `null`                                                                                                            | `pathfinding.test.ts`, `acceptance-c06.test.ts`                    | Kaique      | testado |

## Como executar os testes

Na raiz do repositório (Node + npm workspaces):

```sh
npm test
npm run build
```

Somente no pacote `@vigilia/engine`:

```sh
npm test -w packages/engine
npm run build -w packages/engine
```

Com Deno (checagem adicional):

```sh
deno test --no-config packages/engine/navigation/tests/
deno check --no-config packages/engine/navigation/index.ts
```

## Limitações atuais

- Não acoplado a `packages/engine/engine.ts` (reservado para a Entrega A · `C05/C06`).
- Não implementa cartas, equipamentos, habilidades, ruído ou combate (regras futuras entram via `MovementCostPolicy`, `DoorOpenPolicy` e `LineOfSightOptions`).
- Não implementa ativação completa da horda (C09); fornece a base determinística de `findShortestPath` / `getDistance`.
