# TASK_REFACTOR_AB_04 — Decomposição do `LobbyView.tsx` e do `roomClientAdapter.ts`

## 1. Contexto

- **Repositório:** `/Volumes/SSD/Projects/zombicide` (base `main` em `d2ed7d2`, working tree limpo).
- **Leia antes de alterar qualquer código:** `AGENTS.md`, `docs/MASTER_PROMPT.md` e `apps/web/src/visual/lobby/README.md` (se existir).
- **Objetivo da onda Tier A+B:** Zerar os arquivos restantes de maior retorno × menor risco no motor e no frontend em 5 frentes paralelas disjuntas, preparando o repositório para o merge limpo e ataque exclusivo ao **Tier C (`apps/web/src/GameTable3D.tsx`)** na etapa seguinte.
- **MCPs obrigatórios:** `@Git` para Git local, `@codebase-memory-mcp` para rastrear chamadas/impacto, `@desktop-commander` para shell/arquivos e `@Playwright` (em aba própria via `browser_tabs`, com `npm run dev` ativo em `http://localhost:5173`) para validação visual do Lobby.
- **Worktree dedicado:** Crie e trabalhe em um `git worktree` próprio na branch `feat/refactor-ab-04-web-lobby-and-adapter` (nunca dê `git checkout` na árvore principal).

## 2. Contrato Compartilhado (Entre os 5 Agentes)

1. **Zero quebra de contrato público:** Preservar integralmente todos os exports de `apps/web/src/visual/lobby/index.ts`, `LobbyView.tsx` (`LobbyView`, `LobbyViewProps`) e `roomClientAdapter.ts` (`createRoomClientAdapter` e tipos).
2. **Sem alteração no protocolo Socket.IO:** Manter idênticos todos os nomes de eventos, payloads de `join`, `selectCharacter`, `selectScenario`, `setReady`, `startMatch`, `sendCommand` e `requestSync`.
3. **Sem sobreposição entre frentes:**
   - **Agente 01:** `packages/engine/engine.ts`, `packages/engine/internal/`, `packages/engine/combat/`, `packages/engine/inventory/`.
   - **Agente 02:** `packages/engine/scenarios/`, `packages/engine/characters/`, `packages/engine/spawning/`.
   - **Agente 03:** `apps/web/src/visual/studio/`.
   - **Agente 04 (você):** `apps/web/src/visual/lobby/`.
   - **Agente 05:** `apps/web/src/visual/hud/`, `apps/web/src/GameSettingsModal.tsx`, `apps/web/src/settings/`, `apps/web/src/main.tsx`, `apps/web/src/app/`.
4. **Tier C intocado:** Nenhum agente altera `apps/web/src/GameTable3D.tsx`, `apps/web/src/main.tsx`, `apps/server/`, `packages/engine/` ou `package.json`.
5. **Padrão de qualidade (`oxlint` + `oxfmt`):** Todo código entregue deve passar com **zero erros e zero warnings** em `npm run check`.

## 3. Propriedade Exclusiva de Arquivos

### Permitido editar / criar

- `apps/web/src/visual/lobby/LobbyView.tsx`
- `apps/web/src/visual/lobby/roomClientAdapter.ts`
- Novos submódulos em `apps/web/src/visual/lobby/components/`, `apps/web/src/visual/lobby/helpers/` e `apps/web/src/visual/lobby/adapter/`
- `apps/web/src/visual/lobby/tests/` (expandir ou adicionar testes de regressão)

### PROIBIDO tocar

- `apps/web/src/main.tsx`, `apps/web/src/GameTable3D.tsx`, `apps/web/src/visual/studio/**`, `apps/web/src/visual/hud/**`
- `apps/server/**`, `packages/engine/**` ou `package.json`.

## 4. Requisitos Detalhados de Refatoração

### 4.1 `apps/web/src/visual/lobby/LobbyView.tsx` (790 LOC → tela composta por subcomponentes)

- Extrair helpers puros para `apps/web/src/visual/lobby/helpers/lobbyUrl.ts`:
  - `detectInitialRoomCode`, `resolveDefaultShareBaseUrl`.
- Extrair subcomponentes coesos sob `apps/web/src/visual/lobby/components/` (usando `React.memo` onde relevante para isolar re-renders do chat e toggles de prontidão):
  1. `LobbyEntryCard.tsx`: modo criar/entrar em sala, código de sala, nome do jogador e submit.
  2. `LobbyShareBar.tsx`: exibição do código da sala e botão de copiar link de convite (`handleCopyShareLink`).
  3. `LobbyScenarioSelector.tsx`: seleção e preview de cenário.
  4. `LobbySeatGrid.tsx`: lista de assentos, escolha de herói e status de prontidão.
  5. `LobbyChatPanel.tsx`: estado local e lista/envio de mensagens do chat sem causar re-render do restante do Lobby.
- Manter `LobbyView.tsx` como container coordenador enxuto (~120–180 LOC), preservando 100% das classes de `LobbyView.module.css` e acessibilidade.

### 4.2 `apps/web/src/visual/lobby/roomClientAdapter.ts` (533 LOC → adapter modular)

- Extrair para `apps/web/src/visual/lobby/adapter/`:
  1. `eventGuards.ts`: `isObjectRecord`, `isRoomSessionEvent`, `isRoomLobbyStateEvent`, `isRoomMatchStateEvent`, `isRoomCommandRejectedEvent`, `emitJoinPayload`.
  2. `defaultSocket.ts`: `createDefaultSocket`.
  3. `socketHandlers.ts`: fábrica tipada de handlers de conexão/desconexão/reconexão e eventos de sala (`handleConnect`, `handleDisconnect`, `handleConnectError`, `handleReconnectAttempt`, `handleSession`, `handleLobbyState`, `handleMatchState`, `handleCommandRejected`), mantendo `bindSocket`/`unbindSocket` limpos e sem leak de listeners.
- Manter `createRoomClientAdapter` em `roomClientAdapter.ts` enxuto e com API pública idêntica.

### 4.3 Testes de Regressão e Validação Visual

- Adicionar testes unitários em `apps/web/src/visual/lobby/tests/` para:
  - `eventGuards.ts` (payloads válidos, inválidos e malformados).
  - `lobbyUrl.ts` (`detectInitialRoomCode`, `resolveDefaultShareBaseUrl`).
  - Ciclo completo do `roomClientAdapter` (connect, session, lobbyState, matchState, commandRejected, reconnect e `dispose` removendo listeners).
- Validar visualmente a tela de Lobby em `http://localhost:5173` via `@Playwright` em aba própria (`browser_tabs`), conferindo entrada em sala/UI sem erros de console.

## 5. Verificação Obrigatória

Sempre prefixe comandos com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
npm run build -w @vigilia/web
npm run check
node --test apps/web/src/visual/lobby/tests/lobby.test.ts
```

_(Inclua no `node --test` quaisquer novos arquivos `.test.ts` criados em `apps/web/src/visual/lobby/tests/`.)_

Finalize commitando via `@Git` em Conventional Commits (ex.: `refactor(web-lobby): split LobbyView components and modularize roomClientAdapter`), sem merge na `main` e sem push.
