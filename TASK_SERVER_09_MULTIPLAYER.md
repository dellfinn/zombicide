# TASK_SERVER_09_MULTIPLAYER — Agente 09: Salas, Sessões Persistentes e Dispatcher Autoritativo

- **Branch dedicada**: `feat/server-multiplayer`
- **Worktree exclusivo**: `/Volumes/SSD/Projects/zombicide/.worktrees/server-multiplayer`
- **Diretório exclusivo**: `apps/server/src/`
- **Cartões relacionados**: `C05`, `C12` (`docs/casos.md` — Entrega B + integração de persistência)

## 1. Contexto e Regras Obrigatórias

Leia antes de codar:
- `AGENTS.md`
- `docs/MASTER_PROMPT.md`
- `apps/server/README.md`
- `apps/server/server.ts` e `apps/server/persistence.ts` (referência de leitura; **não editar esses arquivos existentes** nesta task para manter zero conflito no merge)
- `packages/engine/engine.ts`, `packages/engine/turns/index.ts`, `packages/engine/persistence/index.ts`, `packages/engine/navigation/index.ts`

### MCPs e Ambiente Local
- **Git (`@Git`)**: use sempre o MCP `@Git` com `repo_path="/Volumes/SSD/Projects/zombicide/.worktrees/server-multiplayer"`. Faça commits pequenos em Conventional Commits nessa branch. Não faça `force push` nem merge na `main`.
- **Node/npm**: prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Testes**: use `node --test apps/server/src/tests/*.test.ts` (Node 26) e `npm run build -w @vigilia/server`. *(Nota: `npm test` via `tsx` pode falhar com `listen EPERM` no sandbox; `node --test` e `deno test` funcionam direto.)*

## 2. Contrato de Mensagens Multiplayer (Alinhado com TASK_VISUAL_07_LOBBY)

Implementar os módulos puros e o adaptador Socket.IO para este contrato exato:
- **Cliente → Servidor**:
  - `room:join` `{ roomCode: string; playerName: string; sessionToken?: string }`
  - `room:select_character` `{ roomCode: string; characterId: string }`
  - `room:select_scenario` `{ roomCode: string; scenarioId: string }`
  - `room:set_ready` `{ roomCode: string; ready: boolean }`
  - `room:start_match` `{ roomCode: string }`
  - `room:command` `{ roomCode: string; commandId: string; expectedRevision: number; payload: Record<string, unknown> }`
  - `room:request_sync` `{ roomCode: string }`
- **Servidor → Cliente**:
  - `room:session` `{ roomCode: string; playerId: string; sessionToken: string }`
  - `room:lobby_state` `{ roomCode: string; hostPlayerId: string; scenarioId: string; started: boolean; seats: LobbySeat[]; availableCharacters: string[] }`
  - `room:match_state` `{ roomCode: string; revision: number; state: unknown; lastEvent?: unknown }`
  - `room:command_rejected` `{ commandId?: string; code: string; message: string; currentRevision?: number }`

## 3. Propriedade Exclusiva de Arquivos

- **Permitido criar/editar**: exclusivamente arquivos dentro de `apps/server/src/` (`index.ts`, `types.ts`, `README.md`, `sessionManager.ts`, `roomManager.ts`, `commandDispatcher.ts`, `socketBridge.ts`, `tests/*.test.ts`).
- **Proibido editar**: `apps/server/server.ts`, `apps/server/persistence.ts`, `apps/server/index.ts`, `apps/server/package.json`, `packages/engine/`, `apps/web/`, arquivos da raiz.

## 4. Requisitos Detalhados

- **`sessionManager.ts`**:
  - Identidade persistente (`playerId`, `sessionToken`) independente de `socket.id`.
  - Reconexão com o mesmo `sessionToken` recupera o mesmo assento/personagem/mão sem redistribuir cartas.
  - Controle de presença (`connected: boolean`, `lastSeenAt`) sem destruir imediatamente a sala quando todos desconectam (TTL configurável + recuperação do disco).
- **`roomManager.ts`**:
  - Criação/entrada de sala validando código (`/^[a-z0-9-]{3,32}$/i`), isolamento rigoroso entre salas.
  - Lobby completo: host, seleção única de personagem, seleção de cenário (`0`–`4`), prontidão e início único (`started: true`, chamadas repetidas são idempotentes ou rejeitadas sem reembaralhar).
  - Serialização estrita de comandos por sala: checagem de `expectedRevision` (rejeição limpa com `STALE_REVISION`), idempotência por `commandId` (mesmo `commandId` + mesmo payload retorna último estado sem duplicar efeito; mesmo `commandId` + payload diferente rejeita com `COMMAND_ID_CONFLICT`).
  - Validação de turno/controlador: comando fora do turno nunca altera a revisão.
- **`commandDispatcher.ts` + persistência (`C12`)**:
  - Integra `FilePersistenceStore` (de `apps/server/persistence.ts`) ou store injetável para salvar snapshot após cada transição válida e restaurar a sala após reinício do servidor preservando revisão, turno, pilhas e reservas.
  - Filtra dados públicos/privados antes do envio (nunca vazar baralho futuro nem `sessionToken` de outros jogadores).
- **`socketBridge.ts`**:
  - Função `attachMultiplayerHandlers(io, roomManager)` pronta para ser plugada em `apps/server/server.ts` em 1 linha durante o merge final.
- **Sem `any`**, sem expor stack traces internos em `room:command_rejected`.

## 5. Critérios de Aceite e Verificação

1. Criar testes em `apps/server/src/tests/multiplayer.test.ts` cobrindo:
   - Dois jogadores entram na mesma sala, escolhem personagens, marcam pronto e iniciam partida única; ambos recebem mesma rodada e jogador ativo.
   - Terceira sala totalmente isolada não recebe eventos.
   - Comando fora de turno, revisão obsoleta (`expectedRevision`), `commandId` duplicado idempotente e conflito de `commandId` com payload diferente.
   - Desconexão + reconexão com `sessionToken` preserva assento e mão sem redistribuir cartas.
   - Reinício de instância do `RoomManager` sobre o mesmo store restaura exatamente a revisão, rodada e estado da partida (`C12`).
2. Documentar tudo em `apps/server/src/README.md`.
3. Executar e reportar saída real:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   cd /Volumes/SSD/Projects/zombicide/.worktrees/server-multiplayer
   node --test apps/server/src/tests/*.test.ts
   npm run build -w @vigilia/server
   ```
4. Commitar na branch `feat/server-multiplayer` usando o MCP `@Git` e deixar a árvore limpa.
