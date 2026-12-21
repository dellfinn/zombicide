# Módulo Visual · Lobby Multiplayer (`apps/web/src/visual/lobby`)

Módulo encapsulado responsável pela entrada em salas privadas, preparação cooperativa de jogadores, seleção de personagem sem duplicação, escolha de cenário pelo host, banner de reconexão e adaptador de transporte Socket.IO alinhado ao contrato multiplayer (`C05`, `C12`).

## Responsabilidades

- Validar, normalizar e gerar códigos de sala (3 a 16 caracteres alfanuméricos) e links compartilháveis (`?sala=...`).
- Gerenciar a conexão Socket.IO via `createRoomClientAdapter`, com persistência de `sessionToken` por sala em storage injetável (com fallback em memória para testes Node).
- Emitir intenções tipadas e comandos com `commandId` único e `expectedRevision` sincronizado à revisão mais recente do servidor.
- Reconectar automaticamente com reenvio de `room:join` (reaproveitando `sessionToken`) e `room:request_sync`, exibindo `ReconnectBanner` sem descartar o estado local da interface.
- Renderizar `LobbyView` com estética medieval sombria em CSS Modules (`*.module.css`), sem CSS global nem regras de combate/negócio no cliente.

## Contratos Públicos (`index.ts`)

- **Componentes React**:
  - `LobbyView`
  - `ReconnectBanner`
  - `useLobbyRoom` (hook opcional com `useSyncExternalStore`)
- **Adaptador de rede e sessão**:
  - `createRoomClientAdapter`
  - `createBrowserSessionStorage`, `createMemorySessionStorage`, `readStoredSessionToken`, `writeStoredSessionToken`, `clearStoredSessionToken`, `getSessionTokenStorageKey`
- **Código de sala e URL**:
  - `validateRoomCode`, `normalizeRoomCode`, `generateRoomCode`, `buildShareableRoomUrl`, `parseRoomCodeFromSearch`
- **Regras puras de prontidão do lobby**:
  - `evaluateStartMatchEligibility`, `getCharacterOwnerSeat`, `isCharacterTakenByOther`, `resolveCharacterOptions`, `DEFAULT_CHARACTERS`, `DEFAULT_SCENARIOS`
- **Fixtures e mocks de desenvolvimento/teste**:
  - `createFakeSocket`, `createFixtureLobbyState`, `createFixtureSeats`
- **Tipos TypeScript**: todos os payloads de eventos e snapshots em `types.ts` (strict, sem `any`).

## Contrato de Eventos Socket.IO

### Produzidos (Cliente → Servidor)

- `room:join` `{ roomCode: string; playerName: string; sessionToken?: string }`
- `room:select_character` `{ roomCode: string; characterId: string }`
- `room:select_scenario` `{ roomCode: string; scenarioId: string }`
- `room:set_ready` `{ roomCode: string; ready: boolean }`
- `room:start_match` `{ roomCode: string }`
- `room:command` `{ roomCode: string; commandId: string; expectedRevision: number; payload: Record<string, unknown> }`
- `room:request_sync` `{ roomCode: string }`

### Consumidos (Servidor → Cliente)

- `room:session` `{ roomCode: string; playerId: string; sessionToken: string }`
- `room:lobby_state` `{ roomCode: string; hostPlayerId: string; scenarioId: string; started: boolean; seats: LobbySeat[]; availableCharacters: string[] }`
- `room:match_state` `{ roomCode: string; revision: number; state: unknown; lastEvent?: unknown }`
- `room:command_rejected` `{ commandId?: string; code: string; message: string; currentRevision?: number }`

## Dependências

- `react` (componentes e hook `useLobbyRoom`)
- `lucide-react` (ícones de UI)
- `socket.io-client` (transporte padrão quando nenhum `socket` customizado é injetado)

## Exemplo de Uso

```tsx
import { LobbyView, ReconnectBanner, useLobbyRoom } from "./visual/lobby";

export function LobbyScreen({ onPlayOffline }: { onPlayOffline: () => void }) {
  const { adapter, snapshot } = useLobbyRoom();

  if (snapshot.match) {
    return (
      <>
        <ReconnectBanner
          status={snapshot.status}
          roomCode={snapshot.roomCode}
          reconnectAttempt={snapshot.reconnectAttempt}
          isSyncing={snapshot.isSyncing}
          lastRejected={snapshot.lastRejected}
          onRequestSync={() => adapter.requestSync()}
          onDismissRejection={() => adapter.clearRejection()}
        />
        {/* Renderizar mesa 3D/HUD com snapshot.match */}
      </>
    );
  }

  return (
    <LobbyView
      snapshot={snapshot}
      onJoin={(input) => adapter.join(input)}
      onSelectCharacter={(id) => adapter.selectCharacter(id)}
      onSelectScenario={(id) => adapter.selectScenario(id)}
      onSetReady={(ready) => adapter.setReady(ready)}
      onStartMatch={() => adapter.startMatch()}
      onLeave={() => adapter.leave()}
      onRequestSync={() => adapter.requestSync()}
      onDismissRejection={() => adapter.clearRejection()}
      onPlayOffline={onPlayOffline}
    />
  );
}
```

## Como Testar

Na raiz da worktree:

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/lobby/tests/*.test.ts
npm run build -w @vigilia/web
```

## Limitações e Integração Pendente

- Este módulo não altera `apps/web/src/main.tsx` nem `apps/web/src/useRoom.ts` por isolamento de branch. A integração final conectará `useLobbyRoom` + `LobbyView` + `ReconnectBanner` no shell principal de `apps/web/src/main.tsx` e encaminhará `snapshot.match` para os módulos de tabuleiro/HUD.
- Os catálogos `DEFAULT_SCENARIOS` (0 a 4) e `DEFAULT_CHARACTERS` servem como fallback visual e podem ser substituídos pelas props `scenarios` e `characters` vindas da camada de integração.
