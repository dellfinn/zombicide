# Motor de regras (`@vigilia/engine`)

Motor puro em TypeScript (sem dependências gráficas, DOM ou rede), determinístico e com estado serializável em JSON.

## Como testar e verificar tipos

```sh
npm test -w packages/engine
npm run build -w packages/engine
```

Na raiz do repositório:

```sh
npm test
npm run build
```

## Estrutura de módulos

| Módulo | Responsabilidade |
|---|---|
| `engine.ts` | Estado da partida (`createGame`, `snapshot`, `join`, `leave`, `act`), controle de turno, saldo de ações e revisão monotônica. |
| `board/` | Modelo de dados (`Board`, `Tile`, `Zone`, `Connection`, `Obstacle`), fábrica imutável (`createBoard`) e validação de integridade (`validateBoard`). |
| `graph/` | Lista de adjacência determinística (`buildAdjacencyList`, `getAdjacentZoneIds`) e busca de menor caminho / alcance (`findShortestPath`, `findReachableZones`). |
| `obstacles/` | Regras de portões (`openDoor`, `closeDoor`) e bloqueio de movimento/visão (`blocksMovement`, `blocksSight`, `getConnectionEffectiveState`). |
| `movement/` | Validação e execução de deslocamento e abertura de portões (`validateMove`, `moveEntity`, `validateOpenDoor`, `openDoorForEntity`, `listAccessibleDestinations`). |
| `visibility/` | Linha de visão e zonas visíveis (`hasLineOfSight`, `checkVisibility`, `getVisibleZoneIds`). |
| `navigation/` | Módulo independente de navegação, portas, pathfinding (BFS/Dijkstra), visibilidade, eventos de domínio e políticas configuráveis (ver [`navigation/README.md`](navigation/README.md)). |
| `fixtures/` | Tabuleiros de referência em memória (`createC06SampleBoard`, `createDefaultGameBoard`). |

## Contrato principal (`engine.ts`)

- `createGame(random?, options?)`: cria partida com baralho embaralhado (24 cartas, 4 de cada item), reserva de 12 inimigos, tabuleiro (`options.board` ou grade 3×3 padrão `z0`–`z8`), `startZoneId` e `actionsPerTurn` (padrão `3`).
- `join(game, id)`: adiciona até 4 participantes, distribui 2 cartas e posiciona a entidade em `startZoneId` (única fonte de verdade para ocupação: `board.zones[].occupants`).
- `leave(game, id)`: devolve a mão ao fim do baralho, remove o participante do tabuleiro e, se era o ativo, passa a vez e restaura `actionsRemaining`.
- `act(game, id, command)`: valida jogador ativo e `command.revision === game.revision`. Cada comando aceito incrementa `revision` em `+1`; qualquer recusa lança erro preservando o estado intacto.
  - `{ type: 'draw', revision }`: compra 1 carta (uma vez por turno).
  - `{ type: 'move', to, revision }`: valida saldo de ações, existência da zona, adjacência e passagem desbloqueada; move a entidade e consome `1` ação.
  - `{ type: 'open_door', targetZoneId?, connectionId?, revision }`: valida saldo de ações e portão fechado adjacente; abre o portão nos dois sentidos (liberando movimento e visão) e consome `1` ação.
  - `{ type: 'end', revision }`: passa a vez, restaura `actionsRemaining` e posiciona 1 inimigo nos portões `0, 2, 8, 6` em ciclo até esgotar a reserva.
- `snapshot(game)`: retorna cópia profunda serializável sem expor a ordem do `deck` (inclui `remaining`).

## Regras de conectividade e obstáculos (C06)

- **Peças e zonas**: uma peça física (`Tile`) possui coordenadas e rotação separadas da conectividade lógica e pode conter múltiplas zonas (`zoneIds`).
- **Fonte única de verdade**: o estado de bloqueio de uma conexão com obstáculo reside exclusivamente no `Obstacle` correspondente em `board.obstacles`.
- **Portões**: quando fechados, bloqueiam movimento e visão; ao abrir, liberam passagem e visão em ambos os sentidos.
- **Paredes**: continuam bloqueando movimento e visão em ambos os sentidos.
- **Determinismo**: adjacências e empates de menor caminho (BFS) ordenam destinos por `ZoneId` em ordem crescente lexicográfica.
