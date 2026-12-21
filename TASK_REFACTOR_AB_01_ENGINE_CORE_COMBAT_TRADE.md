# TASK_REFACTOR_AB_01 — Decomposição do Core do Motor (`engine.ts`, `zone-combat.ts` e `trade.ts`)

## 1. Contexto

- **Repositório:** `/Volumes/SSD/Projects/zombicide` (base `main` em `d2ed7d2`, working tree limpo).
- **Leia antes de alterar qualquer código:** `AGENTS.md`, `docs/MASTER_PROMPT.md` e os `README.md` de `packages/engine/`, `packages/engine/combat/` e `packages/engine/inventory/`.
- **Objetivo da onda Tier A+B:** Zerar os arquivos restantes de maior retorno × menor risco no motor e no frontend em 5 frentes paralelas disjuntas, preparando o repositório para o merge limpo e ataque exclusivo ao **Tier C (`apps/web/src/GameTable3D.tsx`)** na etapa seguinte.
- **MCPs obrigatórios:** `@Git` para todas as operações Git locais (exceto `git_diff` se houver erro de external diff — usar `git diff --no-ext-diff`), `@codebase-memory-mcp` para rastrear chamadas/impacto e `@desktop-commander` para shell/arquivos.
- **Worktree dedicado:** Crie e trabalhe em um `git worktree` próprio na branch `feat/refactor-ab-01-engine-core-combat-trade` (nunca dê `git checkout` na árvore principal).

## 2. Contrato Compartilhado (Entre os 5 Agentes)

1. **Zero quebra de contrato público:** Todos os exports existentes de `packages/engine/engine.ts`, `packages/engine/combat/zone-combat.ts`, `packages/engine/combat/index.ts`, `packages/engine/inventory/internal/trade.ts` e `packages/engine/inventory/index.ts` devem ser preservados integralmente (mesmos nomes, assinaturas e tipos).
2. **Domínio puro:** `packages/engine/` não pode importar DOM, React, Three.js ou Socket.IO.
3. **Sem sobreposição entre frentes:**
   - **Agente 01 (você):** `packages/engine/engine.ts`, `packages/engine/internal/`, `packages/engine/combat/`, `packages/engine/inventory/`.
   - **Agente 02:** `packages/engine/scenarios/`, `packages/engine/characters/`, `packages/engine/spawning/`.
   - **Agente 03:** `apps/web/src/visual/studio/`.
   - **Agente 04:** `apps/web/src/visual/lobby/`.
   - **Agente 05:** `apps/web/src/visual/hud/`, `apps/web/src/GameSettingsModal.tsx`, `apps/web/src/settings/`, `apps/web/src/main.tsx`, `apps/web/src/app/`.
4. **Tier C intocado:** Nenhum agente altera `apps/web/src/GameTable3D.tsx`, `apps/server/`, `packages/engine/singleplayer/` ou `package.json`.
5. **Padrão de qualidade (`oxlint` + `oxfmt`):** Todo código entregue deve passar com **zero erros e zero warnings** em `npm run check` (`oxlint --deny-warnings --format=agent && oxfmt --check`).

## 3. Propriedade Exclusiva de Arquivos

### Permitido editar / criar

- `packages/engine/engine.ts` (transformar em fachada/barrel limpa)
- `packages/engine/internal/` (novos submódulos de `engine.ts`)
- `packages/engine/engine.test.ts`
- `packages/engine/combat/zone-combat.ts` e novos submódulos em `packages/engine/combat/` (ex.: `weaponProfiles.ts`, `targeting.ts`, `zoneAttackHelpers.ts`)
- `packages/engine/combat/tests/` (novos testes de regressão)
- `packages/engine/inventory/internal/trade.ts` e novos submódulos em `packages/engine/inventory/internal/` (ex.: `reorganize.ts`, `tradeTransfer.ts`)
- `packages/engine/inventory/tests/` (novos testes de regressão)

### PROIBIDO tocar

- `packages/engine/scenarios/**`, `packages/engine/characters/**`, `packages/engine/spawning/**`, `packages/engine/singleplayer/**`, `packages/engine/missions/**`, `packages/engine/enemies/**`, `packages/engine/navigation/**`
- Qualquer arquivo em `apps/web/**`, `apps/server/**` ou `package.json` raiz.

## 4. Requisitos Detalhados de Refatoração

### 4.1 `packages/engine/engine.ts` (861 LOC → fachada + 2 submódulos)

- Hoje o arquivo mistura duas gerações distintas de API:
  1. **Motor clássico** (linhas ~37–455): `arsenal`, `supply`, `capacity`, `defaultActionsPerTurn`, `DEFAULT_GAME_SETTINGS`, `createDefaultGridGraph`, `createGame`, `snapshot`, `getPlayerZoneId`, `getPlayerActionsRemaining`, `getPlayerAccessibleDestinations`, `join`, `leave`, `finishTurnTransition`, `maybeAutoEndTurn`, `act` e seus tipos.
  2. **Adaptador Black Plague Multiplayer** (linhas ~461–840): `BlackPlagueSeat*`, `BlackPlagueMultiplayer*`, `findActiveSeat`, `createBlackPlagueGame`, `joinBlackPlagueGame`, `leaveBlackPlagueGame`, `dispatchBlackPlagueCommand`, `snapshotBlackPlagueGame`, `serializeBlackPlagueGame`, `deserializeBlackPlagueGame`.
- Extrair para `packages/engine/internal/classicEngine.ts` e `packages/engine/internal/blackPlagueMultiplayer.ts`.
- Manter `packages/engine/engine.ts` como barrel re-exportando 100% dos símbolos públicos sem alterar o comportamento.

### 4.2 `packages/engine/combat/zone-combat.ts` (757 LOC → 3–4 submódulos coesos)

- Separar:
  1. `packages/engine/combat/weaponProfiles.ts`: `DEFAULT_MIN_DAMAGE_BY_CATEGORY`, `DEFAULT_XP_BY_CATEGORY`, `BLACK_PLAGUE_WEAPON_PROFILES` (~225 LOC) e `resolveActiveWeaponMode`.
  2. `packages/engine/combat/targeting.ts`: `getZombieTargetingPriority`, `sortEnemiesByTargetingPriority` e validação/seleção de alvos.
  3. `packages/engine/combat/zone-combat.ts`: manter `calculateAttackDice`, `rejectZoneAttack` e quebrar `resolveCombatAttack` (323 LOC) em helpers puros e legíveis (validação de ataque/alcance, rolagem/hits, resolução de fogo amigo, aplicação de dano/mortes/XP).
- Preservar todos os exports de `zone-combat.ts` e `packages/engine/combat/index.ts`.

### 4.3 `packages/engine/inventory/internal/trade.ts` (692 LOC → 2–3 submódulos coesos)

- Separar:
  1. `packages/engine/inventory/internal/reorganize.ts`: `WorkingInventory`, `findInWorking`, `validateFinalWorkingInventory`, `applyReorganizeOperations`, `reorganizeInventory`.
  2. `packages/engine/inventory/internal/tradeTransfer.ts`: `removeItemsById`, `placeIncomingItems`, `spillOverflowFromBackpack`, `tradeItems` e helpers de `tradeAndReorganize`.
  3. `packages/engine/inventory/internal/trade.ts`: re-exportar tudo para manter compatibilidade total com `packages/engine/inventory/index.ts` e testes existentes.
- Preservar rigorosamente a invariante de unicidade de cartas (pilha + mãos + equipados + mochila + descarte).

### 4.4 Testes de Regressão

- Adicionar testes unitários focados cobrindo:
  - Contratos re-exportados de `engine.ts` (clássico + Black Plague MP + serialização/deserialização).
  - Novos submódulos puros de `combat/` (`weaponProfiles`, `targeting`, `resolveCombatAttack` com fogo amigo e prioridade de alvo).
  - Novos submódulos puros de `inventory/internal/` (`reorganizeInventory`, `tradeItems`, `tradeAndReorganize` com overflow de mochila preservando contagem total de cartas).

## 5. Verificação Obrigatória

Sempre prefixe comandos com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`:

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
npm run build -w @vigilia/engine
npm run check
node --test packages/engine/engine.test.ts \
  packages/engine/combat/tests/bp02-combat-unit.test.ts \
  packages/engine/combat/tests/bp02-regressions-integration.test.ts \
  packages/engine/combat/tests/combat.test.ts \
  packages/engine/inventory/tests/black-plague-inventory.test.ts \
  packages/engine/inventory/tests/bp01-integration.test.ts \
  packages/engine/inventory/tests/internal-refactor.test.ts \
  packages/engine/inventory/tests/inventory.test.ts
```

Finalize commitando via `@Git` em Conventional Commits (ex.: `refactor(engine): split engine.ts, zone-combat and inventory trade into focused modules`), sem merge na `main` e sem push.
