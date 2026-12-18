# TASK_VISUAL_07_LOBBY — Agente 07: Lobby Multiplayer e Adaptador de Sala

- **Branch dedicada**: `feat/visual-lobby`
- **Worktree exclusivo**: `/Volumes/SSD/Projects/zombicide/.worktrees/visual-lobby`
- **Diretório exclusivo**: `apps/web/src/visual/lobby/`
- **Cartões relacionados**: `C05`, `C12` (`docs/casos.md`)

## 1. Contexto e Regras Obrigatórias

Leia antes de codar:
- `AGENTS.md`
- `p1.md` (Master Prompt Gráfico)
- `apps/web/README.md`
- `apps/web/src/useRoom.ts` (apenas como referência do cliente Socket.IO atual; **não editar**)

### MCPs e Ambiente Local
- **Git (`@Git`)**: use sempre o MCP `@Git` com `repo_path="/Volumes/SSD/Projects/zombicide/.worktrees/visual-lobby"`. Faça commits pequenos em Conventional Commits nessa branch. Não faça `force push` nem merge na `main`.
- **Node/npm**: prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Playwright (`@Playwright`)**: conectado via CDP (`127.0.0.1:9222`) com `--caps=vision`. Caso abra o navegador com `npm run dev` ativo, abra uma aba própria (`browser_tabs`).
- **Testes**: `apps/web/package.json` não possui script `test` (não o edite). Use `node --test` (Node 26) e `npm run build -w @vigilia/web`.

## 2. Contrato de Mensagens Multiplayer (Alinhado com TASK_SERVER_09_MULTIPLAYER)

O cliente (`RoomClientAdapter`) e o servidor (`apps/server/src/`) devem usar exatamente este contrato de eventos Socket.IO:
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

- **Permitido criar/editar**: exclusivamente arquivos dentro de `apps/web/src/visual/lobby/` (`index.ts`, `types.ts`, `README.md`, componentes React, CSS Modules `*.module.css`, `roomClientAdapter.ts`, persistência de `sessionToken`, fixtures e `tests/*.test.ts`).
- **Proibido editar**: `apps/web/src/main.tsx`, `apps/web/src/useRoom.ts`, `apps/web/src/style.css`, `apps/web/src/Board.tsx`, `apps/web/src/Mission.tsx`, `apps/web/package.json`, `apps/web/src/visual/{board,camera,survivors,navigation,enemies,hud,effects}/`, `packages/engine/`, `apps/server/`, arquivos da raiz.

## 4. Requisitos Detalhados

- **Exports obrigatórios em `index.ts`**: `LobbyView`, `ReconnectBanner`, `createRoomClientAdapter`, `validateRoomCode`, `buildShareableRoomUrl`, `parseRoomCodeFromSearch` e contratos TypeScript.
- **Funcionalidades do `LobbyView`**:
  - Criar sala privada (geração de código amigável de 3–16 caracteres alfanuméricos) ou entrar por código / link compartilhável (`?sala=...`).
  - Lista de assentos/jogadores conectados (mostrando quem é host, personagem escolhido, status conectado/desconectado e indicador "Pronto").
  - Seleção de personagem sem permitir duplicação visual (mostrando quem já escolheu).
  - Seleção de cenário (0 a 4) controlada pelo host.
  - Botão "Iniciar Partida" habilitado apenas quando os requisitos mínimos de prontidão forem atendidos (início único, sem duplo clique).
  - Modo offline/local opcional (callback para testar o tabuleiro sem servidor).
- **`RoomClientAdapter` + `ReconnectBanner`**:
  - Gerencia `sessionToken` por sala em storage injetável (com fallback em memória para testes Node), gera `commandId` determinístico/único e envia `expectedRevision` em cada comando.
  - Reconexão automática com `room:request_sync` quando o socket cai e volta, exibindo `ReconnectBanner` sem perder o estado local de UI.
- **Sem `any`**, sem CSS global fora de `*.module.css`.

## 5. Critérios de Aceite e Verificação

1. Criar testes unitários puros em `apps/web/src/visual/lobby/tests/lobby.test.ts` cobrindo:
   - Validação de código de sala, parsing/montagem de URL `?sala=...` e normalização.
   - `RoomClientAdapter` com socket fake/mock: `join`, persistência/reuso de `sessionToken`, envio de `room:command` com `commandId` + `expectedRevision`, tratamento de `room:command_rejected` e `room:request_sync` na reconexão.
   - Regras puras de habilitação do botão "Iniciar Partida" (host, assentos prontos, personagens únicos).
2. Documentar tudo em `apps/web/src/visual/lobby/README.md`.
3. Executar e reportar saída real:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   cd /Volumes/SSD/Projects/zombicide/.worktrees/visual-lobby
   node --test apps/web/src/visual/lobby/tests/*.test.ts
   npm run build -w @vigilia/web
   ```
4. Commitar na branch `feat/visual-lobby` usando o MCP `@Git` e deixar a árvore limpa.
