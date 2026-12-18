# TASK_VISUAL_06_HUD — Agente 06: HUD, Ficha, Inventário, Combate e Log

- **Branch dedicada**: `feat/visual-hud`
- **Worktree exclusivo**: `/Volumes/SSD/Projects/zombicide/.worktrees/visual-hud`
- **Diretório exclusivo**: `apps/web/src/visual/hud/`
- **Cartões relacionados**: `C03`, `C07`, `C08`, `C11`, `C13` (`docs/casos.md`)

## 1. Contexto e Regras Obrigatórias

Leia antes de codar:
- `AGENTS.md`
- `p1.md` (Master Prompt Gráfico)
- `apps/web/README.md`
- `packages/engine/view/index.ts` e `packages/engine/view/types.ts` (`CharacterSheetViewModel`, `BoardViewModel`, `ActionAvailability`, `EquippedItemView`, `explainCommandRejection`)
- `packages/engine/missions/types.ts` (`MissionStatus`, `MissionObjective`)

### MCPs e Ambiente Local
- **Git (`@Git`)**: use sempre o MCP `@Git` com `repo_path="/Volumes/SSD/Projects/zombicide/.worktrees/visual-hud"`. Faça commits pequenos em Conventional Commits nessa branch. Não faça `force push` nem merge na `main`.
- **Node/npm**: prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Playwright (`@Playwright`)**: conectado via CDP (`127.0.0.1:9222`) com `--caps=vision`. Caso abra o navegador com `npm run dev` ativo, abra uma aba própria (`browser_tabs`).
- **Testes**: `apps/web/package.json` não possui script `test` (não o edite). Use `node --test` (Node 26) e `npm run build -w @vigilia/web`.

## 2. Propriedade Exclusiva de Arquivos

- **Permitido criar/editar**: exclusivamente arquivos dentro de `apps/web/src/visual/hud/` (`index.ts`, `types.ts`, `README.md`, componentes React, CSS Modules `*.module.css`, formatadores puros, fixtures e `tests/*.test.ts`).
- **Proibido editar**: `apps/web/src/main.tsx`, `apps/web/src/style.css`, `apps/web/src/Board.tsx`, `apps/web/src/Mission.tsx`, `apps/web/package.json`, `apps/web/src/visual/{board,camera,survivors,navigation,enemies,lobby,effects}/`, `packages/engine/`, `apps/server/`, arquivos da raiz.

## 3. Requisitos Detalhados

Desenvolver a interface de HUD e ficha do jogador em React 19 + TypeScript strict + CSS Modules (usando ícones `lucide-react` já instalado), com temática medieval sombria (madeira envelhecida, pergaminho, metais escurecidos, alto contraste e responsividade desktop/mobile):

- **Exports obrigatórios em `index.ts`**:
  - `GameHudLayout` (container overlay que não bloqueia pointer events fora dos painéis — `pointer-events: none` no wrapper e `pointer-events: auto` nos painéis)
  - `CharacterSheetPanel` — consome `CharacterSheetViewModel` de `packages/engine/view/`: nome, vida (`current/max`), ações restantes, XP, nível de perigo (azul/amarelo/laranja/vermelho), pressão (`C13`), habilidades desbloqueadas, slots de mãos, armadura e mochila, além de alternância suave entre sobreviventes sem perder o mapa (`C03`).
  - `ActionBar` — botões para mover, buscar, equipar/reorganizar, trocar, atacar, abrir porta, acender farol/interagir e encerrar turno, exibindo exatamente o estado `enabled`/`disabledReason` vindo de `ActionAvailability` e emitindo callbacks tipados de intenção (`HudActionIntent`).
  - `CombatResultBanner` — exibe o resultado determinístico de ataque confirmado pelo servidor (dados rolados, limiar, acertos, dano aplicado, inimigos eliminados, XP ganho).
  - `MissionStatusHud` — exibe rodada atual, fase (`players | enemies | spawn | ended`), jogador ativo, objetivos/faróis acesos e tela/banner de vitória ou derrota (`C11`, `C13`).
  - `EventLogPanel` — histórico cronológico pesquisável/rolável de eventos da partida e mensagens de recusa traduzidas via `explainCommandRejection`.
- **Regras invariantes**:
  - Nunca autorizar comandos localmente nem calcular combate/inventário na UI.
  - Garantir acessibilidade (atributos `aria-label`, `aria-live` para recusas/combate, foco por teclado, textos longos sem quebrar o layout).
  - Sem `any`, sem CSS global fora de `*.module.css`.

## 4. Critérios de Aceite e Verificação

1. Criar testes unitários puros em `apps/web/src/visual/hud/tests/hud.test.ts` cobrindo:
   - Formatação de `CharacterSheetViewModel` ao alternar entre dois sobreviventes (equipamentos, vida, ações, pressão e habilidades).
   - Mapeamento de `ActionAvailability` e exibição de `disabledReason` / `explainCommandRejection`.
   - Ordenação, limite e filtragem do `EventLogPanel` e resumo de `MissionStatusHud` (em andamento, vitória e derrota).
2. Documentar tudo em `apps/web/src/visual/hud/README.md`.
3. Executar e reportar saída real:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   cd /Volumes/SSD/Projects/zombicide/.worktrees/visual-hud
   node --test apps/web/src/visual/hud/tests/*.test.ts
   npm run build -w @vigilia/web
   ```
4. Commitar na branch `feat/visual-hud` usando o MCP `@Git` e deixar a árvore limpa.
