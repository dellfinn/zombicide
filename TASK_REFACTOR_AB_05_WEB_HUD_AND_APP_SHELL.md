# TASK_REFACTOR_AB_05 — Decomposição de Helpers/Sheet do HUD, `GameSettingsModal.tsx` e App Shell (`main.tsx`)

## 1. Contexto

- **Repositório:** `/Volumes/SSD/Projects/zombicide` (base `main` em `d2ed7d2`, working tree limpo).
- **Leia antes de alterar qualquer código:** `AGENTS.md`, `docs/MASTER_PROMPT.md` e `apps/web/src/visual/hud/README.md` (se existir).
- **Objetivo da onda Tier A+B:** Zerar os arquivos restantes de maior retorno × menor risco no motor e no frontend em 5 frentes paralelas disjuntas, preparando o repositório para o merge limpo e ataque exclusivo ao **Tier C (`apps/web/src/GameTable3D.tsx`)** na etapa seguinte.
- **MCPs obrigatórios:** `@Git` para Git local, `@codebase-memory-mcp` para rastrear chamadas/impacto, `@desktop-commander` para shell/arquivos e `@Playwright` (em aba própria via `browser_tabs`, com `npm run dev` ativo em `http://localhost:5173`) para validação visual do HUD, ficha de personagem e modal de configurações.
- **Worktree dedicado:** Crie e trabalhe em um `git worktree` próprio na branch `feat/refactor-ab-05-web-hud-and-app-shell` (nunca dê `git checkout` na árvore principal).

## 2. Contrato Compartilhado (Entre os 5 Agentes)

1. **Zero quebra de contrato público (atenção ao fan-in alto):** `itemDetails.ts` (8 importers) e `formatters.ts` (7 importers) são amplamente consumidos pelo HUD e por `GameTable3D.tsx`. Preserve **100% dos exports** (nomes, tipos e assinaturas) em `itemDetails.ts`, `formatters.ts`, `CharacterSheetPanel.tsx`, `hud/index.ts` e `GameSettingsModal.tsx`.
2. **Sem sobreposição entre frentes:**
   - **Agente 01:** `packages/engine/engine.ts`, `packages/engine/internal/`, `packages/engine/combat/`, `packages/engine/inventory/`.
   - **Agente 02:** `packages/engine/scenarios/`, `packages/engine/characters/`, `packages/engine/spawning/`.
   - **Agente 03:** `apps/web/src/visual/studio/`.
   - **Agente 04:** `apps/web/src/visual/lobby/`.
   - **Agente 05 (você):** `apps/web/src/visual/hud/`, `apps/web/src/GameSettingsModal.tsx`, `apps/web/src/settings/`, `apps/web/src/main.tsx`, `apps/web/src/app/`.
3. **Tier C intocado:** Nenhum agente altera `apps/web/src/GameTable3D.tsx`, `apps/web/src/visual/studio/`, `apps/web/src/visual/lobby/`, `apps/server/`, `packages/engine/` ou `package.json`.
4. **Padrão de qualidade (`oxlint` + `oxfmt`):** Todo código entregue deve passar com **zero erros e zero warnings** em `npm run check`.

## 3. Propriedade Exclusiva de Arquivos

### Permitido editar / criar

- `apps/web/src/visual/hud/itemDetails.ts` e novos submódulos em `apps/web/src/visual/hud/details/`
- `apps/web/src/visual/hud/formatters.ts` e novos submódulos em `apps/web/src/visual/hud/formatters/`
- `apps/web/src/visual/hud/CharacterSheetPanel.tsx` e novos subcomponentes em `apps/web/src/visual/hud/sheet/`
- `apps/web/src/GameSettingsModal.tsx` e novos subcomponentes em `apps/web/src/settings/`
- `apps/web/src/main.tsx` e novos submódulos em `apps/web/src/app/`
- Testes de regressão em `apps/web/src/visual/hud/tests/` e novos testes focados em `apps/web/src/tests/` (ex.: `appShell.test.ts`, mantendo `screens-and-settings.test.ts` e `gameSettings.test.ts` verdes)

### PROIBIDO tocar

- `apps/web/src/GameTable3D.tsx`
- `apps/web/src/visual/studio/**`, `apps/web/src/visual/lobby/**`, `apps/web/src/visual/equipment/**`, `apps/web/src/visual/grimoire/**`
- `apps/web/src/visual/hud/equipmentCardCatalog.ts` (catálogo estático fora do escopo)
- Qualquer arquivo em `packages/engine/**`, `apps/server/**` ou `package.json`.

## 4. Requisitos Detalhados de Refatoração

### 4.1 `apps/web/src/visual/hud/itemDetails.ts` (716 LOC · 78 branches → barrel + 4 submódulos)

- Separar sob `apps/web/src/visual/hud/details/`:
  1. `types.ts`: todos os tipos/interfaces (`ItemSlotLocation`, `EnchantmentKind`, `ItemWeaponStats`, `ItemDetailTag`, `ItemDetailInfo`, `InventoryActionOption`, `ComputeItemActionsOptions`, `ItemActionModel`, `InventoryDragSource`, `InventoryDropTarget`).
  2. `itemInfo.ts`: `BACKPACK_ONLY_IDS`, `ENCHANTMENT_IDS`, `formatRange`, `getSlotLabelPt`, `resolveItemDetails`, `formatItemSummaryText`.
  3. `itemActions.ts`: `computeItemActions` (211 LOC, quebrar em helpers por contexto de slot/ação).
  4. `inventoryDrop.ts`: `canItemFitSlot`, `resolveInventoryDropAction`.
- Manter `itemDetails.ts` re-exportando 100% dos símbolos.

### 4.2 `apps/web/src/visual/hud/formatters.ts` (622 LOC → barrel + 4 submódulos)

- Separar sob `apps/web/src/visual/hud/formatters/`:
  1. `labels.ts`: mapas de rótulos PT-BR (`DEFAULT_REJECTION_MESSAGES`, `DANGER_LEVEL_MAP`, `PHASE_LABELS`, `MISSION_STATUS_LABELS`, `EVENT_CATEGORY_LABELS`, `ENEMY_TYPE_LABELS`, `normalizeSearchText`, `resolveRejectionMessage`).
  2. `characterSheetFormatter.ts`: `selectSurvivorSheet`, `formatCharacterSheet`.
  3. `actionBarMapper.ts`: `findActionAvailability`, `mapActionBarItems` (208 LOC), `createHudActionIntent`.
  4. `missionAndLogFormatters.ts`: `formatCombatResult`, `formatQuestRequirementPt`, `formatMissionStatus`, `formatEventLog`.
- Manter `formatters.ts` re-exportando 100% dos símbolos.

### 4.3 `apps/web/src/visual/hud/CharacterSheetPanel.tsx` (498 LOC)

- Extrair `EquipmentCard` (e helpers `XP_TICKS`, `WOUND_HOLES`, `dangerRank`, `getTickZoneClass`) e a trilha de XP/ferimentos para subcomponentes coesos em `apps/web/src/visual/hud/sheet/`, preservando exatamente as classes de `CharacterSheetPanel.module.css` e o comportamento de drag-and-drop.

### 4.4 `apps/web/src/GameSettingsModal.tsx` (447 LOC)

- Extrair o conteúdo das abas do modal (gráficos/áudio, controles/atalhos, cenário/partida) para subcomponentes em `apps/web/src/settings/`, mantendo `GameSettingsModal` como container acessível (fechamento por `Escape`, foco e props idênticas).

### 4.5 `apps/web/src/main.tsx` (507 LOC · 31 hooks)

- Extrair para `apps/web/src/app/`:
  1. `viewMode.ts`: `ViewMode`, `detectInitialMode` e sincronização `popstate`/URL.
  2. `lobbySocketFactory.ts`: `createLobbySocket`.
  3. `LazyScreenFallback.tsx`: `LazyScreenFallback`.
- Manter `main.tsx` limpo e previsível sem alterar os imports lazy de `GrimoireScreen` e `DebugStudio` nem o contrato de props passadas para `GameTable3D` ou `LobbyView`.

### 4.6 Testes de Regressão e Validação Visual

- Adicionar testes unitários cobrindo `details/inventoryDrop.ts`, `formatters/actionBarMapper.ts`, `formatters/missionAndLogFormatters.ts` e `app/viewMode.ts`.
- Validar visualmente em `http://localhost:5173` com `@Playwright` em aba própria (`browser_tabs`): abertura do jogo, ficha do personagem, modal de configurações e ausência de erros no console.

## 5. Verificação Obrigatória

Sempre prefixe comandos com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
npm run build -w @vigilia/web
npm run check
node --test \
  apps/web/src/visual/hud/tests/action-shortcuts.test.ts \
  apps/web/src/visual/hud/tests/actionbar-refactor.test.ts \
  apps/web/src/visual/hud/tests/hud.test.ts \
  apps/web/src/visual/hud/tests/item-details.test.ts \
  apps/web/src/visual/hud/tests/trade-modal.test.ts \
  apps/web/src/tests/gameSettings.test.ts \
  apps/web/src/tests/screens-and-settings.test.ts
```

_(Inclua também quaisquer novos arquivos `.test.ts` criados na frente.)_

Finalize commitando via `@Git` em Conventional Commits (ex.: `refactor(web-hud): decompose itemDetails, formatters, CharacterSheetPanel, settings modal and app shell`), sem merge na `main` e sem push.
