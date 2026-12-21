# Multiplayer Autoritativo (`apps/server/src`)

Módulos puros e adaptador Socket.IO para salas isoladas, sessões persistentes com reconexão, lobby completo, serialização/idempotência de comandos e persistência/retomada de partidas (`C05` e `C12`).

## Arquitetura

- **`types.ts`**: tipos estritos do contrato de mensagens Cliente ↔ Servidor, visão pública sanitizada (`PublicMatchState`), eventos de domínio e códigos de recusa.
- **`sessionManager.ts`**: identidade persistente (`playerId`, `sessionToken`) desacoplada de `socket.id`, assinatura HMAC-SHA256 para reconexão após reinício do servidor, controle de presença (`connected`, `lastSeenAt`) e expiração por TTL configurável (`pruneExpiredRooms`).
- **`commandDispatcher.ts`**: despacho autoritativo de comandos do motor (`end_turn`, `complete_enemy_phase`, `advance_round`, `search`, `equip`, `unequip`, `discard`, `trade`, `finish_match`), validação de `expectedRevision` (`STALE_REVISION`), idempotência/conflito por `commandId` (`COMMAND_ID_CONFLICT`), filtragem de dados privados (`toPublicMatchState` remove `deck.drawPile` e nunca expõe `sessionToken`) e integração com `MatchPersistenceStore` (`FileMatchStore` / `InMemoryMatchStore`).
- **`roomManager.ts`**: gerenciamento de salas com código validado (`/^[a-z0-9-]{3,32}$/i`), isolamento rigoroso por sala, fila serializada por sala (sem race condition de revisão), ciclo de lobby (anfitrião, seleção exclusiva de personagem, seleção de cenário `0`–`4`, prontidão e início único) e recuperação transparente do store em disco após reinício ou despejo por TTL.
- **`socketBridge.ts`**: `attachMultiplayerHandlers(io, roomManager)` — acoplável em `apps/server/server.ts` em uma única linha.

## Contrato de Mensagens Multiplayer

### Cliente → Servidor

| Evento                  | Payload                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| `room:join`             | `{ roomCode: string; playerName: string; sessionToken?: string }`                                     |
| `room:select_character` | `{ roomCode: string; characterId: string }`                                                           |
| `room:select_scenario`  | `{ roomCode: string; scenarioId: string }`                                                            |
| `room:set_ready`        | `{ roomCode: string; ready: boolean }`                                                                |
| `room:start_match`      | `{ roomCode: string }`                                                                                |
| `room:command`          | `{ roomCode: string; commandId: string; expectedRevision: number; payload: Record<string, unknown> }` |
| `room:request_sync`     | `{ roomCode: string }`                                                                                |

### Servidor → Cliente

| Evento                  | Payload                                                                       | Destinatário                                                                      |
| ----------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `room:session`          | `{ roomCode, playerId, sessionToken }`                                        | Somente o socket que entrou                                                       |
| `room:lobby_state`      | `{ roomCode, hostPlayerId, scenarioId, started, seats, availableCharacters }` | Sala (`mp:<roomCode>`) ou solicitante em `room:request_sync`                      |
| `room:match_state`      | `{ roomCode, revision, state, lastEvent? }`                                   | Sala (`mp:<roomCode>`) ou solicitante em replay idempotente / `room:request_sync` |
| `room:command_rejected` | `{ commandId?, code, message, currentRevision? }`                             | Somente o socket solicitante                                                      |

## Comandos suportados em `room:command`

- `{ type: 'end_turn' }` (alias `'end'`): encerra o turno do jogador ativo.
- `{ type: 'search', preferSlot?: 'hands' | 'backpack' }` (alias `'draw'`): busca carta no baralho usando o RNG rastreável da sala.
- `{ type: 'equip', instanceId: string, targetSlot?: 'hands' | 'armor' }`
- `{ type: 'unequip', instanceId: string }`
- `{ type: 'discard', instanceId: string }`
- `{ type: 'trade', targetPlayerId: string, offerInstanceIds?: string[], requestInstanceIds?: string[] }`
- `{ type: 'complete_enemy_phase' }`
- `{ type: 'advance_round' }`
- `{ type: 'finish_match', outcome?: 'victory' | 'defeat' }`

## Integração em `apps/server/server.ts`

```ts
import { FileMatchStore } from "./persistence.ts";
import { RoomManager, attachMultiplayerHandlers } from "./src/index.ts";

const roomManager = new RoomManager({
  store: new FileMatchStore("./data/matches"),
});
attachMultiplayerHandlers(io, roomManager);
```

## Validação local

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/server/src/tests/*.test.ts
npm run build -w @vigilia/server
```
